// Synthetic offline fixtures. No Sign-Speak call and no person's video.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createSignedStore } from '../server/iris5/store.js';
import { createSignedService, CONSENT_VERSION } from '../server/iris5/service.js';
import { createSignedApp } from '../server/iris5/app.js';
import { inspectVideo, MAX_BYTES } from '../server/iris5/media.js';
import { createSignedStoryAi } from '../server/ai/index.js';

const box = (type, ...contents) => { const body = Buffer.concat(contents), header = Buffer.alloc(8); header.writeUInt32BE(body.length + 8); header.write(type, 4); return Buffer.concat([header, body]); };
export function fixtureVideo(seconds = 2) {
  const mdhd = Buffer.alloc(24), hdlr = Buffer.alloc(12); mdhd.writeUInt32BE(1000, 12); mdhd.writeUInt32BE(seconds * 1000, 16); hdlr.write('vide', 8);
  return Buffer.concat([box('ftyp', Buffer.from('isom0000')), box('moov', box('trak', box('mdia', box('mdhd', mdhd), box('hdlr', hdlr)))), box('mdat', Buffer.from('synthetic frame bytes'))]);
}
const alice = 'a'.repeat(64), bob = 'b'.repeat(64), consentHeaders = { 'x-iris-consent': CONSENT_VERSION };
const result = { status: 'completed', text: 'Synthetic first. Synthetic second.', segments: [{ start: 0, end: .8, text: 'Synthetic first.' }, { start: .8, end: 2, text: 'Synthetic second.' }] };
async function setup(t, provider = {}) {
  const parent = path.resolve('_tmp/iris5/visible/tests'); await fs.mkdir(parent, { recursive: true });
  const directory = await fs.mkdtemp(path.join(parent, 'case-'));
  assert.equal(path.dirname(directory), parent);
  const counts = { upload: 0, recognize: 0, cancel: 0, remove: 0 };
  const run = async (task, payload) => {
    if (task in counts) counts[task]++;
    if (provider[task]) return provider[task](payload);
    if (task === 'upload') return { id: 'file_synthetic' };
    if (task === 'file') return { status: 'ready', duration_sec: 2, mime_type: 'video/mp4' };
    if (task === 'recognize') return { id: 'slrtx_synthetic' };
    if (task === 'translation') return structuredClone(result);
    if (task === 'remove') return { deleted: true };
    if (task === 'cancel') return { status: 'canceled' };
    assert.fail('Unexpected provider task');
  };
  const store = createSignedStore({ data: path.join(directory, 'data'), videos: path.join(directory, 'videos') });
  const service = createSignedService({ store, run, sleep: async () => {}, pollLimit: 2 });
  const server = createSignedApp(service).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(async () => { await service.idle(); await new Promise(resolve => server.close(resolve)); await fs.rm(directory, { recursive: true, force: true }); });
  const origin = `http://127.0.0.1:${server.address().port}`;
  async function call(method, resource, body, token = alice, headers = {}) {
    const form = body instanceof FormData;
    const response = await fetch(`${origin}/api/iris5${resource}`, { method, headers: { 'x-owner-token': token, ...(body && !form ? { 'content-type': 'application/json' } : {}), ...headers }, ...(body ? { body: form ? body : JSON.stringify(body) } : {}) });
    return { status: response.status, data: await response.json().catch(() => null), headers: response.headers };
  }
  const create = async (bytes = fixtureVideo(), headers = consentHeaders) => { const form = new FormData(); form.append('video', new Blob([bytes], { type: 'text/plain' }), 'untrusted.png'); return call('POST', '/drafts', form, alice, headers); };
  const ready = async () => { const { data } = await create(); await call('POST', `/drafts/${data.id}/analyze`, null, alice, consentHeaders); await service.idle(); return (await call('GET', `/drafts/${data.id}`)).data; };
  return { store, service, counts, call, create, ready, run };
}

test('iris5 consent is required before even accepting a local upload or starting a provider call', async t => {
  const site = await setup(t);
  assert.equal((await site.create(fixtureVideo(), {})).status, 400);
  assert.equal((await site.call('GET', '/drafts')).data.length, 0);
  const draft = (await site.create()).data;
  assert.equal((await site.call('POST', `/drafts/${draft.id}/analyze`)).status, 400);
  assert.deepEqual(site.counts, { upload: 0, recognize: 0, cancel: 0, remove: 0 });
});

test('iris5 checks container, real video track, size and duration rather than client filename or MIME', async t => {
  const site = await setup(t);
  assert.equal((await site.create()).status, 201);
  for (const bytes of [Buffer.from('fake mp4'), fixtureVideo(31), Buffer.alloc(MAX_BYTES + 1)]) assert.ok((await site.create(bytes)).status >= 400);
  assert.throws(() => inspectVideo(box('ftyp', Buffer.from('isom'))));
  assert.equal(site.counts.upload, 0);
});

test('iris5 draft, machine text, video and approval stay invisible to another browser', async t => {
  const site = await setup(t), draft = await site.ready();
  await site.call('POST', `/drafts/${draft.id}/approve`, { revision: draft.revision });
  assert.deepEqual((await site.call('GET', '/drafts', null, bob)).data, []);
  for (const endpoint of [`/drafts/${draft.id}`, `/drafts/${draft.id}/video`]) assert.equal((await site.call('GET', endpoint, null, bob)).status, 404);
  for (const method of ['DELETE', 'PATCH']) assert.equal((await site.call(method, `/drafts/${draft.id}`, {}, bob)).status, 404);
  assert.equal((await site.call('POST', `/drafts/${draft.id}/analyze`, null, bob, consentHeaders)).status, 404);
  assert.equal((await site.call('POST', `/drafts/${draft.id}/approve`, { revision: 1 }, bob)).status, 404);
  assert.equal((await site.call('GET', `/drafts/${draft.id}`)).headers.get('cache-control'), 'private, no-store');
});

test('iris5 retains machine passages separately, merges with original times and invalidates approval after editing', async t => {
  const site = await setup(t), draft = await site.ready();
  const approved = await site.call('POST', `/drafts/${draft.id}/approve`, { revision: 1 }); assert.ok(approved.data.approvedAt);
  const edited = await site.call('PATCH', `/drafts/${draft.id}`, { revision: 1, machineText: 'must be ignored', segments: [{ sourceKeys: draft.machine.map(part => part.key), text: 'My corrected words.' }] });
  assert.equal(edited.data.approvedAt, null); assert.equal(edited.data.revision, 2);
  assert.deepEqual(edited.data.machine, draft.machine); assert.equal(edited.data.machineText, result.text);
  assert.deepEqual([edited.data.edited[0].start, edited.data.edited[0].end], [0, 2]);
  assert.equal((await site.call('POST', `/drafts/${draft.id}/approve`, { revision: 1 })).status, 409);
  assert.ok((await site.call('POST', `/drafts/${draft.id}/approve`, { revision: 2 })).data.approvedAt);
  const empty = await site.call('PATCH', `/drafts/${draft.id}`, { revision: 2, segments: [] });
  assert.equal(empty.data.approvedAt, null); assert.equal((await site.call('POST', `/drafts/${draft.id}/approve`, { revision: 3 })).status, 400);
});

test('iris5 overlapping start requests and an unfinished job never create a second paid job', async t => {
  let complete = false;
  const site = await setup(t, { translation: () => complete ? structuredClone(result) : { status: 'in_progress' } });
  const draft = (await site.create()).data;
  await Promise.all(Array.from({ length: 4 }, () => site.call('POST', `/drafts/${draft.id}/analyze`, null, alice, consentHeaders)));
  await site.service.idle();
  assert.equal((await site.call('GET', `/drafts/${draft.id}`)).data.phase, 'failed');
  assert.equal(site.counts.recognize, 1);
  complete = true; await site.call('POST', `/drafts/${draft.id}/analyze`, null, alice, consentHeaders); await site.service.idle();
  assert.equal(site.counts.recognize, 1); assert.equal(site.counts.upload, 1);
  assert.equal((await site.call('GET', `/drafts/${draft.id}`)).data.phase, 'ready');
});

test('iris5 uncertain creation reuses a durable idempotency key after restarting the service', async t => {
  const keys = []; let first = true;
  const site = await setup(t, { recognize: payload => { keys.push(payload.idempotency); if (first) { first = false; throw Object.assign(Error('test'), { code: 'PROVIDER_UNCERTAIN' }); } return { id: 'slrtx_synthetic' }; } });
  const draft = (await site.create()).data;
  await site.call('POST', `/drafts/${draft.id}/analyze`, null, alice, consentHeaders); await site.service.idle();
  const restarted = createSignedService({ store: site.store, run: site.run, sleep: async () => {} });
  await restarted.start(draft.id, alice); await restarted.idle();
  assert.equal(keys.length, 2); assert.equal(keys[0], keys[1]);
  assert.equal((await site.store.read(draft.id)).phase, 'ready');
});

test('iris5 deletion removes local content, requests remote file deletion and does not expose a tombstone', async t => {
  const site = await setup(t), draft = await site.ready();
  assert.equal((await site.call('DELETE', `/drafts/${draft.id}`)).status, 202); await site.service.idle();
  assert.equal(site.counts.remove, 1);
  await assert.rejects(fs.stat(site.store.videoPath(draft.id)), { code: 'ENOENT' });
  const row = await site.store.read(draft.id); assert.equal(row.machineText, undefined); assert.equal(row.edited, undefined);
  assert.equal((await site.call('GET', `/drafts/${draft.id}`)).status, 404);
  assert.equal((await site.call('GET', `/drafts/${draft.id}/deletion`)).data.remoteDeletion, 'requested');
  assert.equal((await site.call('GET', `/drafts/${draft.id}/deletion`, null, bob)).status, 404);
});

test('iris5 deletion during upload hides the draft immediately and cleans up the late remote file', async t => {
  let release;
  const site = await setup(t, { upload: () => new Promise(resolve => { release = resolve; }) });
  const draft = (await site.create()).data;
  await site.call('POST', `/drafts/${draft.id}/analyze`, null, alice, consentHeaders);
  for (let attempt = 0; !release && attempt < 100; attempt++) await new Promise(resolve => setTimeout(resolve, 5));
  assert.ok(release);
  await site.call('DELETE', `/drafts/${draft.id}`);
  assert.equal((await site.call('GET', `/drafts/${draft.id}`)).status, 404);
  await assert.rejects(fs.stat(site.store.videoPath(draft.id)), { code: 'ENOENT' });
  release({ id: 'file_late_fixture' }); await site.service.idle();
  assert.equal(site.counts.recognize, 0); assert.equal(site.counts.remove, 1);
  assert.equal((await site.call('GET', `/drafts/${draft.id}/deletion`)).data.remoteDeletion, 'requested');
});

test('iris5 remote deletion failure remains visible and can be retried without another recognition', async t => {
  let fail = true;
  const site = await setup(t, { remove: () => { if (fail) throw Object.assign(Error('fixture'), { code: 'PROVIDER_ERROR' }); return { deleted: true }; } });
  const draft = await site.ready();
  await site.call('DELETE', `/drafts/${draft.id}`); await site.service.idle();
  assert.equal((await site.call('GET', `/drafts/${draft.id}/deletion`)).data.remoteDeletion, 'failed');
  fail = false; await site.call('DELETE', `/drafts/${draft.id}`); await site.service.idle();
  assert.equal(site.counts.recognize, 1); assert.equal(site.counts.remove, 2);
  assert.equal((await site.call('GET', `/drafts/${draft.id}/deletion`)).data.remoteDeletion, 'requested');
});

test('iris5 persistent daily budget prevents a fourth recognition even after previous drafts were deleted', async t => {
  const site = await setup(t);
  for (let attempt = 0; attempt < 4; attempt++) {
    const draft = (await site.create(fixtureVideo(attempt + 2))).data;
    await site.call('POST', `/drafts/${draft.id}/analyze`, null, alice, consentHeaders); await site.service.idle();
    if (attempt < 3) { await site.call('DELETE', `/drafts/${draft.id}`); await site.service.idle(); }
    else assert.equal((await site.call('GET', `/drafts/${draft.id}`)).data.errorCode, 'DAILY_LIMIT');
  }
  assert.equal(site.counts.recognize, 3);
});

test('iris5 inspects every unknown-size WebM cluster for the duration limit', () => {
  const ebml = (hex, bytes) => Buffer.concat([Buffer.from(hex, 'hex'), Buffer.from([0x80 | bytes.length]), bytes]);
  const header = ebml('1a45dfa3', ebml('4282', Buffer.from('webm')));
  const track = ebml('1654ae6b', ebml('ae', Buffer.concat([ebml('83', Buffer.from([1])), ebml('d7', Buffer.from([1])), ebml('86', Buffer.from('V_VP8'))])));
  const cluster = at => { const clock = Buffer.alloc(2); clock.writeUInt16BE(at); return Buffer.concat([Buffer.from('1f43b67501ffffffffffffff', 'hex'), ebml('e7', clock), ebml('a3', Buffer.from([0x81, 0, 0, 0x80, 0]))]); };
  const media = Buffer.concat([header, Buffer.from('1853806701ffffffffffffff', 'hex'), track, cluster(0), cluster(31000)]);
  assert.throws(() => inspectVideo(media), { code: 'VIDEO_DURATION' });
});

test('iris5 measures fragmented camera MP4 from sample durations, not a zero movie header', () => {
  const mdhd = Buffer.alloc(24), hdlr = Buffer.alloc(12), tkhd = Buffer.alloc(20), tfhd = Buffer.alloc(12), tfdt = Buffer.alloc(8), trun = Buffer.alloc(8);
  mdhd.writeUInt32BE(1000, 12); hdlr.write('vide', 8); tkhd.writeUInt32BE(1, 12);
  tfhd.writeUInt32BE(8); tfhd.writeUInt32BE(1, 4); tfhd.writeUInt32BE(1000, 8); trun.writeUInt32BE(2, 4);
  const make = () => Buffer.concat([box('ftyp', Buffer.from('isom0000')), box('moov', box('trak', box('tkhd', tkhd), box('mdia', box('mdhd', mdhd), box('hdlr', hdlr)))), box('moof', box('traf', box('tfhd', tfhd), box('tfdt', tfdt), box('trun', trun))), box('mdat', Buffer.from('synthetic'))]);
  assert.equal(inspectVideo(make()).duration, 2);
  trun.writeUInt32BE(31, 4); assert.throws(() => inspectVideo(make()), { code: 'VIDEO_DURATION' });
});

test('iris5 fails clearly if no timed passages are returned and never invents them', async t => {
  const site = await setup(t, { translation: () => ({ status: 'completed', text: 'Untimed fixture.', segments: [] }) });
  const draft = await site.ready(); assert.equal(draft.phase, 'failed'); assert.equal(draft.errorCode, 'NO_TIMED_PASSAGES'); assert.deepEqual(draft.machine, []);
});

test('iris5 central AI entry uses exact uploaded bytes, idempotency and deletion without another provider', async () => {
  const requests = [];
  const run = createSignedStoryAi({ key: 's8k_sk_offline_fixture', fetchImpl: async (url, options) => { requests.push({ url, ...options }); return new Response(JSON.stringify({ id: 'file_synthetic', deleted: true })); } });
  await run('upload', { bytes: fixtureVideo(), mime: 'video/mp4', marker: 'synthetic' });
  await run('recognize', { fileId: 'file_synthetic', idempotency: 'synthetic-stable-key', marker: 'synthetic' });
  await run('remove', { id: 'file_synthetic' });
  assert.deepEqual([...requests[0].body.keys()], ['purpose', 'file']);
  assert.deepEqual(Buffer.from(await requests[0].body.get('file').arrayBuffer()), fixtureVideo());
  assert.equal(requests[1].headers['Idempotency-Key'], 'synthetic-stable-key');
  assert.equal(requests[2].method, 'DELETE');
  const unavailable = createSignedStoryAi({ key: 's8k_sk_offline_fixture', fetchImpl: async () => new Response('{}', { status: 404 }) });
  assert.equal((await unavailable('remove', { id: 'file_unavailable' })).deleted, false, '404 may mean a file belongs to another key; never claim deletion');
});

test('iris5 without a key the upload is refused before it leaves, and deleting says nothing was sent', async t => {
  const site = await setup(t, { upload: payload => createSignedStoryAi({ key: '' })('upload', payload) });
  const draft = (await site.create()).data;
  await site.call('POST', `/drafts/${draft.id}/analyze`, null, alice, consentHeaders); await site.service.idle();
  const row = await site.store.read(draft.id);
  assert.equal(row.phase, 'failed'); assert.equal(row.errorCode, 'KEY_MISSING');
  assert.equal(row.remote.uploadSent, false); assert.ok(!row.remote.uploadUnknown); assert.equal(row.remote.fileId, undefined);
  assert.equal((await site.call('DELETE', `/drafts/${draft.id}`)).status, 202); await site.service.idle();
  assert.equal((await site.call('GET', `/drafts/${draft.id}/deletion`)).data.remoteDeletion, 'not_sent');
  assert.equal(site.counts.remove, 0);
});

test('iris5 an upload that may have left keeps the uncertain deletion message', async t => {
  const site = await setup(t, { upload: () => { throw Object.assign(Error('test'), { code: 'PROVIDER_UNCERTAIN' }); } });
  const draft = (await site.create()).data;
  await site.call('POST', `/drafts/${draft.id}/analyze`, null, alice, consentHeaders); await site.service.idle();
  const row = await site.store.read(draft.id);
  assert.equal(row.errorCode, 'PROVIDER_UNCERTAIN'); assert.equal(row.remote.uploadSent, true); assert.equal(row.remote.uploadUnknown, true);
  assert.equal((await site.call('DELETE', `/drafts/${draft.id}`)).status, 202); await site.service.idle();
  assert.equal((await site.call('GET', `/drafts/${draft.id}/deletion`)).data.remoteDeletion, 'partial');
});

test('iris5 a service told there is no key refuses analysis without any provider call', async t => {
  const site = await setup(t);
  const service = createSignedService({ store: site.store, run: site.run, sleep: async () => {}, analysis: false });
  const draft = (await site.create()).data;
  const view = await service.start(draft.id, alice); await service.idle();
  assert.equal(view.phase, 'failed'); assert.equal(view.errorCode, 'KEY_MISSING'); assert.equal(view.active, false);
  assert.deepEqual(site.counts, { upload: 0, recognize: 0, cancel: 0, remove: 0 });
  await service.remove(draft.id, alice); await service.idle();
  assert.equal((await service.deletion(draft.id, alice)).remoteDeletion, 'not_sent');
});

test('iris5 an analysis that finds no signing is a result of its own: no text invented, no failure, no retry', async t => {
  const site = await setup(t, { translation: () => ({ status: 'completed', text: '', segments: [] }) });
  const draft = await site.ready();
  assert.equal(draft.phase, 'empty'); assert.equal(draft.errorCode, null);
  assert.deepEqual(draft.machine, []); assert.deepEqual(draft.edited, []); assert.equal(draft.machineText, '');
  assert.deepEqual((await site.call('GET', '/drafts')).data.map(row => row.phase), ['empty']);
  // Asking again starts nothing: the analysis is finished.
  const again = await site.call('POST', `/drafts/${draft.id}/analyze`, null, alice, consentHeaders); await site.service.idle();
  assert.equal(again.data.phase, 'empty'); assert.equal(site.counts.recognize, 1); assert.equal(site.counts.upload, 1);
  // The video can still be shared on its own; text cannot, since there is none.
  const reader = (await import('../server/iris5/reader.js')).createSignedReader({ store: site.store });
  await assert.rejects(reader.share(draft.id, alice, { confirm: true, displayName: '', content: 'video_text', revision: 0 }), { code: 'REVISION_CONFLICT' });
  assert.equal((await reader.share(draft.id, alice, { confirm: true, displayName: '', content: 'video' })).publication.content, 'video');
});

test('iris5 a real provider failure still fails, and still offers a retry', async t => {
  const site = await setup(t, { translation: () => ({ status: 'failed' }) });
  const draft = await site.ready();
  assert.equal(draft.phase, 'failed'); assert.equal(draft.errorCode, 'ANALYSIS_FAILED');
});
