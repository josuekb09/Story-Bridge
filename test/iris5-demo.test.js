// IRIS 5 trial site (server/iris5/demo.js) and the finished sharing rules. Offline: fake provider in code only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { createDemo, DAY, clientAddress } from '../server/iris5/demo.js';
import { createSignedStore } from '../server/iris5/store.js';
import { createSignedService, CONSENT_VERSION } from '../server/iris5/service.js';
import { createSignedReader, changedPassages, exampleStory, EXAMPLE_VIDEO } from '../server/iris5/reader.js';
import { createSignedApp } from '../server/iris5/app.js';
import { seedReader, readerOwner } from './fixtures/iris5-reader.js';

const box = (type, ...contents) => { const body = Buffer.concat(contents), header = Buffer.alloc(8); header.writeUInt32BE(body.length + 8); header.write(type, 4); return Buffer.concat([header, body]); };
function video(seconds = 2, salt = '') {
  const mdhd = Buffer.alloc(24), hdlr = Buffer.alloc(12); mdhd.writeUInt32BE(1000, 12); mdhd.writeUInt32BE(seconds * 1000, 16); hdlr.write('vide', 8);
  return Buffer.concat([box('ftyp', Buffer.from('isom0000')), box('moov', box('trak', box('mdia', box('mdhd', mdhd), box('hdlr', hdlr)))), box('mdat', Buffer.from(`synthetic frame bytes ${salt}`))]);
}
const token = name => crypto.createHash('sha256').update(name).digest('hex');
const consent = { 'x-iris-consent': CONSENT_VERSION };
const result = { status: 'completed', text: 'Synthetic one. Synthetic two.', segments: [{ start: 0, end: 1, text: 'Synthetic one.' }, { start: 1, end: 2, text: 'Synthetic two.' }] };

async function folder() {
  const parent = path.resolve('_tmp/iris5/demo/tests'); await fs.mkdir(parent, { recursive: true });
  return fs.mkdtemp(path.join(parent, 'case-'));
}
function fakeProvider(remoteFiles = []) {
  const counts = { upload: 0, recognize: 0, remove: 0, files: 0 };
  const run = async (task, payload) => {
    if (task in counts) counts[task]++;
    if (task === 'upload') return { id: `file_${counts.upload}` };
    if (task === 'file') return { status: 'ready', duration_sec: 2, mime_type: 'video/mp4' };
    if (task === 'recognize') return { id: `job_${counts.recognize}` };
    if (task === 'translation') return structuredClone(result);
    if (task === 'remove') { counts.removed = [...(counts.removed || []), payload.id]; return { deleted: true }; }
    if (task === 'files') return { data: remoteFiles, has_more: false };
    if (task === 'cancel') return {};
    throw new Error('UNEXPECTED_TASK');
  };
  return { run, counts };
}
async function site(t, { env = {}, run, dir, now } = {}) {
  if (!dir) { dir = await folder(); const created = dir; t.after(() => fs.rm(created, { recursive: true, force: true })); }
  const dist = path.join(dir, 'dist'); await fs.mkdir(path.join(dist, 'assets'), { recursive: true });
  await fs.writeFile(path.join(dist, 'index.html'), '<!doctype html><html><head><title>t</title></head><body><div id="root"></div></body></html>');
  await fs.writeFile(path.join(dist, 'iris5.html'), '<!doctype html><html><head><title>t</title></head><body><div id="root"></div></body></html>');
  await fs.writeFile(path.join(dist, 'assets', 'app.js'), 'console.log(1)');
  // As on Render unless a test says otherwise: RENDER=true is set by Render at runtime.
  env = { RENDER: 'true', ...env };
  const demo = createDemo({ env, dist, dataDir: path.join(dir, 'state'), run, commit: 'abc123', now, sleep: async () => {} });
  await demo.start({ every: 3600_000 });
  // Port 0, every interface: the trial site is the one server that accepts outside visitors.
  const server = demo.app.listen(0, '0.0.0.0'); await new Promise(resolve => server.once('listening', resolve));
  const stop = async () => { await demo.close(); await new Promise(resolve => server.close(resolve)); };
  t.after(stop);
  const origin = `http://127.0.0.1:${server.address().port}`;
  async function call(method, resource, { body, owner, headers = {}, ip } = {}) {
    const form = body instanceof FormData;
    const response = await fetch(`${origin}${resource}`, { method, redirect: 'manual', headers: { ...(owner ? { 'x-owner-token': owner } : {}), ...(ip ? { 'cf-connecting-ip': ip } : {}), ...(body && !form ? { 'content-type': 'application/json' } : {}), ...headers }, ...(body ? { body: form ? body : JSON.stringify(body) } : {}) });
    const text = await response.text(); let data; try { data = JSON.parse(text); } catch { data = text; }
    return { status: response.status, data, headers: response.headers };
  }
  async function draft(owner, salt, ip = '203.0.113.7') {
    const form = new FormData(); form.append('video', new Blob([video(2, salt)]), 'clip.mp4');
    const created = await call('POST', '/api/iris5/drafts', { body: form, owner, headers: consent, ip });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    return created.data;
  }
  async function analyze(owner, id, ip = '203.0.113.7') {
    const started = await call('POST', `/api/iris5/drafts/${id}/analyze`, { owner, headers: consent, ip });
    await demo.service.idle();
    return { started, row: (await call('GET', `/api/iris5/drafts/${id}`, { owner })).data };
  }
  return { demo, call, draft, analyze, dir, origin, server, stop };
}

test('iris5 reader translations are off by default, on the server and in the config', async t => {
  const dir = await folder(); t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const store = createSignedStore({ data: path.join(dir, 'data'), videos: path.join(dir, 'videos') });
  const row = await seedReader(store);
  const calls = [];
  const reader = createSignedReader({ store, translate: async payload => { calls.push(payload); return { translation: 'x' }; } });
  const service = createSignedService({ store, run: () => assert.fail('no provider') });
  await service.approve(row.id, readerOwner, 1);
  const { publication } = await reader.share(row.id, readerOwner, { revision: 1, confirm: true, displayName: '', content: 'video_text' });
  await assert.rejects(reader.translation(row.id, { target: 'fr', version: publication.version }), { code: 'NOT_FOUND' });
  assert.equal((await reader.get(row.id, publication.version)).translations, false);
  const server = createSignedApp(service, { reader }).listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/iris5`;
  assert.equal((await (await fetch(`${base}/config`)).json()).translations, false);
  assert.equal((await fetch(`${base}/reading/${row.id}/translation`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ target: 'fr', version: publication.version }) })).status, 404);
  assert.equal(calls.length, 0);
});

test('iris5 video-only sharing needs no English, shows no text and survives a failed analysis', async t => {
  const dir = await folder(); t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const store = createSignedStore({ data: path.join(dir, 'data'), videos: path.join(dir, 'videos') });
  const row = await seedReader(store);
  await store.update(row.id, current => ({ ...current, phase: 'failed', errorCode: 'KEY_MISSING', edited: [], machine: [], revision: 0 }));
  const reader = createSignedReader({ store });
  await assert.rejects(reader.share(row.id, readerOwner, { confirm: true, displayName: '', content: 'video_text' }), { code: 'REVISION_CONFLICT' });
  await assert.rejects(reader.share(row.id, readerOwner, { confirm: true, displayName: '', content: 'subtitles' }), { code: 'INVALID_INPUT' });
  await assert.rejects(reader.share(row.id, readerOwner, { confirm: false, displayName: '', content: 'video' }), { code: 'INVALID_INPUT' });
  await assert.rejects(reader.share(row.id, 'd'.repeat(64), { confirm: true, displayName: '', content: 'video' }), { code: 'NOT_FOUND' });
  const { publication } = await reader.share(row.id, readerOwner, { confirm: true, displayName: 'Signer', content: 'video' });
  const view = await reader.get(row.id, publication.version);
  assert.equal(view.withText, false); assert.deepEqual(view.passages, []); assert.equal(view.changed, undefined);
  assert.ok(!JSON.stringify(view).includes('PRIVATE_MACHINE'));
  assert.equal((await reader.video(row.id, publication.version)).id, row.id);
  await reader.withdraw(row.id, readerOwner);
  await assert.rejects(reader.get(row.id, publication.version), { code: 'NOT_FOUND' });
});

test('iris5 video-only sharing of an approved story still never exposes the text', async t => {
  const dir = await folder(); t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const store = createSignedStore({ data: path.join(dir, 'data'), videos: path.join(dir, 'videos') });
  const row = await seedReader(store), service = createSignedService({ store, run: () => assert.fail('no provider') });
  await service.approve(row.id, readerOwner, 1);
  const reader = createSignedReader({ store, translations: true, translate: () => assert.fail('no translation of a video-only story') });
  const { publication } = await reader.share(row.id, readerOwner, { revision: 1, confirm: true, displayName: '', content: 'video' });
  const view = await reader.get(row.id, publication.version);
  assert.equal(view.withText, false); assert.deepEqual(view.passages, []);
  for (const text of ['Hello.', 'I want to share', 'PRIVATE_MACHINE']) assert.ok(!JSON.stringify(view).includes(text));
  await assert.rejects(reader.translation(row.id, { target: 'fr', version: publication.version }), { code: 'NOT_FOUND' });
});

test('iris5 reader counts the passages the storyteller changed from the machine proposal', async t => {
  const machine = [{ key: 'a', text: 'One.' }, { key: 'b', text: 'Two.' }, { key: 'c', text: 'Three.' }, { key: 'd', text: 'Four.' }];
  assert.deepEqual(changedPassages({ machine, edited: machine.map(part => ({ ...part, sourceKeys: [part.key] })) }), { changed: 0, proposed: 4 });
  // a kept, b corrected, c merged into b, d deleted.
  assert.deepEqual(changedPassages({ machine, edited: [{ sourceKeys: ['a'], text: 'One.' }, { sourceKeys: ['b', 'c'], text: 'Two. Three.' }] }), { changed: 3, proposed: 4 });
  const dir = await folder(); t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const store = createSignedStore({ data: path.join(dir, 'data'), videos: path.join(dir, 'videos') });
  const row = await seedReader(store), service = createSignedService({ store, run: () => assert.fail('no provider') }), reader = createSignedReader({ store });
  await service.approve(row.id, readerOwner, 1);
  const { publication } = await reader.share(row.id, readerOwner, { revision: 1, confirm: true, displayName: '', content: 'video_text' });
  const view = await reader.get(row.id, publication.version);
  assert.equal(view.withText, true); assert.equal(view.changed, 2); assert.equal(view.proposed, 2);
  assert.deepEqual(view.passages.map(part => part.text), ['Hello.', 'I want to share my story.']);
});

test('iris5 stored example is the real IRIS 5 result, labelled as an avatar, and needs no key', async t => {
  const data = JSON.parse(await fs.readFile('server/iris5/example/example.json', 'utf8'));
  const bytes = await fs.readFile(EXAMPLE_VIDEO);
  assert.ok(bytes.length < 8 * 1024 * 1024);
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), data.video.sha256);
  assert.equal(data.signer, 'avatar'); assert.equal(data.recognition.model, 'iris.5.glance');
  assert.equal(data.machine.map(part => part.text).join(' '), data.recognition.text);
  assert.equal(data.edited.map(part => part.text).join(' '), data.generation.script);
  assert.deepEqual(data.edited.map(({ start, end }) => [start, end]), data.machine.map(({ start, end }) => [start, end]));
  const story = exampleStory();
  assert.equal(story.signer, 'avatar'); assert.equal(story.withText, true); assert.equal(story.translations, false);
  assert.equal(story.proposed, data.machine.length); assert.equal(story.changed, changedPassages(data).changed);
  const s = await site(t, { env: {} });
  const answer = await s.call('GET', '/api/iris5/example');
  assert.equal(answer.status, 200); assert.equal(answer.data.signer, 'avatar'); assert.equal(answer.data.passages.length, data.edited.length);
  const clip = await fetch(`${s.origin}/api/iris5/example/video`);
  assert.equal(clip.status, 200); assert.equal(clip.headers.get('content-type'), 'video/mp4');
  assert.equal(Buffer.from(await clip.arrayBuffer()).length, bytes.length);
});

test('iris5 trial site without a key: start page, noindex, health, example, video-only sharing, no Story Bridge routes', async t => {
  const s = await site(t, { env: {} });
  const health = await s.call('GET', '/healthz');
  assert.deepEqual(health.data, { ok: true, commit: 'abc123', analysis: 'no_key' });
  assert.equal(health.headers.get('x-robots-tag'), 'noindex, nofollow');
  for (const address of ['/', '/stories', '/admin', '/iris5/unknown']) {
    const answer = await s.call('GET', address);
    assert.equal(answer.status, 302); assert.equal(answer.headers.get('location'), '/iris5/start');
  }
  for (const address of ['/iris5/start', '/iris5', '/iris5/example']) {
    const page = await s.call('GET', address);
    assert.equal(page.status, 200); assert.ok(page.data.includes('<meta name="robots" content="noindex, nofollow" />'));
    assert.equal(page.headers.get('x-robots-tag'), 'noindex, nofollow');
  }
  assert.equal((await s.call('GET', '/robots.txt')).data, 'User-agent: *\nDisallow: /\n');
  assert.equal((await s.call('GET', '/sw.js')).status, 302);
  assert.equal((await s.call('GET', '/assets/missing.js')).status, 404);
  for (const address of ['/api/stories', '/api/session', '/api/me', '/api/conversations', '/api/admin/stories']) assert.equal((await s.call('GET', address)).status, 404);
  const config = (await s.call('GET', '/api/iris5/config')).data;
  assert.equal(config.localOnly, false); assert.equal(config.translations, false);
  assert.deepEqual(config.trial, { retentionHours: 24, analysis: false, limits: { visitorDaily: 3, daily: 20, total: 80 } });
  const owner = token('no-key');
  const draft = await s.draft(owner, 'a');
  const { row } = await s.analyze(owner, draft.id);
  assert.equal(row.phase, 'failed'); assert.equal(row.errorCode, 'KEY_MISSING');
  const shared = await s.call('POST', `/api/iris5/drafts/${draft.id}/share`, { owner, body: { confirm: true, displayName: '', content: 'video' } });
  assert.equal(shared.status, 200);
  // Anyone with the link reads it, from any address; there is no public list.
  const reading = await s.call('GET', `/api/iris5/reading/${draft.id}/${shared.data.publication.version}`, { ip: '198.51.100.9' });
  assert.equal(reading.status, 200); assert.equal(reading.data.withText, false);
  assert.equal((await s.call('GET', `/api/iris5/reading/${draft.id}/${reading.data.version}/video`)).status, 200);
  assert.equal((await s.call('GET', `/api/iris5/reading/${draft.id}`)).status, 404);
  assert.equal((await s.call('GET', '/api/iris5/reading')).status, 404);
  assert.deepEqual((await s.call('GET', '/api/iris5/drafts', { owner: token('someone else') })).data, []);
  assert.equal((await s.call('GET', `/api/iris5/drafts/${draft.id}`, { owner: token('someone else') })).status, 404);
  // A foreign Origin is refused on the public site.
  assert.equal((await s.call('POST', `/api/iris5/drafts/${draft.id}/withdraw`, { owner, headers: { origin: 'https://evil.example' } })).status, 403);
});

test('iris5 trial site accepts an outside Host header; the local server still refuses it', async t => {
  const s = await site(t, { env: {} });
  const get = (port, host) => new Promise((resolve, reject) => http.get({ host: '127.0.0.1', port, path: '/api/iris5/config', headers: { host } }, res => { res.resume(); resolve(res.statusCode); }).on('error', reject));
  assert.equal(await get(s.server.address().port, 'iris5-trial.onrender.com'), 200);
  const dir = await folder(); t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const store = createSignedStore({ data: path.join(dir, 'data'), videos: path.join(dir, 'videos') });
  const local = createSignedApp(createSignedService({ store, run: () => assert.fail('no provider') })).listen(0, '127.0.0.1');
  await new Promise(resolve => local.once('listening', resolve)); t.after(() => new Promise(resolve => local.close(resolve)));
  assert.equal(await get(local.address().port, 'iris5-trial.onrender.com'), 403);
  const dev = await fs.readFile('scripts/iris5-dev.mjs', 'utf8');
  assert.ok(dev.includes("app.listen(3005, '127.0.0.1'")); assert.ok(!dev.includes("exposure: 'public'")); assert.ok(!dev.includes('0.0.0.0'));
});

test('iris5 trial site with a fake provider: analysis, approval, text sharing, and Sign-Speak file deleted at once', async t => {
  const provider = fakeProvider();
  const s = await site(t, { env: {}, run: provider.run });
  assert.equal((await s.call('GET', '/healthz')).data.analysis, 'available');
  const owner = token('fake');
  const draft = await s.draft(owner, 'a');
  const { row } = await s.analyze(owner, draft.id);
  assert.equal(row.phase, 'ready'); assert.equal(row.machineText, result.text);
  assert.equal(provider.counts.recognize, 1); assert.deepEqual(provider.counts.removed, ['file_1']);
  assert.equal((await s.call('POST', `/api/iris5/drafts/${draft.id}/approve`, { owner, body: { revision: row.revision } })).status, 200);
  const shared = await s.call('POST', `/api/iris5/drafts/${draft.id}/share`, { owner, body: { revision: row.revision, confirm: true, displayName: '', content: 'video_text' } });
  assert.equal(shared.status, 200);
  const reading = (await s.call('GET', `/api/iris5/reading/${draft.id}/${shared.data.publication.version}`)).data;
  assert.equal(reading.withText, true); assert.equal(reading.changed, 0); assert.equal(reading.proposed, 2); assert.equal(reading.translations, false);
  // Deleting the draft later does not ask Sign-Speak to delete the same file twice.
  await s.call('DELETE', `/api/iris5/drafts/${draft.id}`, { owner }); await s.demo.service.idle();
  assert.deepEqual(provider.counts.removed, ['file_1']);
  assert.equal((await s.call('GET', `/api/iris5/drafts/${draft.id}/deletion`, { owner })).data.remoteDeletion, 'requested');
});

test('iris5 trial site stops at 3 analyses a day per visitor, whatever the browser, then offers nothing to Sign-Speak', async t => {
  const provider = fakeProvider();
  const s = await site(t, { env: {}, run: provider.run });
  for (let index = 0; index < 4; index++) {
    const owner = token(`browser-${index}`), draft = await s.draft(owner, `v${index}`);
    const { started, row } = await s.analyze(owner, draft.id);
    assert.equal(started.status, 202);
    if (index < 3) assert.equal(row.phase, 'ready');
    else { assert.equal(row.phase, 'failed'); assert.equal(row.errorCode, 'VISITOR_LIMIT'); }
  }
  assert.equal(provider.counts.recognize, 3); assert.equal(provider.counts.upload, 3);
  // Another visitor still can.
  const other = token('other'), draft = await s.draft(other, 'x', '198.51.100.20');
  assert.equal((await s.analyze(other, draft.id, '198.51.100.20')).row.phase, 'ready');
});

test('iris5 trial site tells how many analyses are left, for this visitor today and for the site, and nothing else', async t => {
  const provider = fakeProvider();
  const s = await site(t, { env: { IRIS5_VISITOR_DAILY: '2', IRIS5_DAILY: '5', IRIS5_TOTAL: '9' }, run: provider.run });
  const ip = '203.0.113.50';
  const config = (await s.call('GET', '/api/iris5/config', { ip })).data;
  assert.deepEqual(config.left, { you: 2, site: 9 });
  const owner = token('left'), draft = await s.draft(owner, 'left', ip);
  assert.deepEqual(draft.left, { you: 2, site: 9 });
  await s.call('POST', `/api/iris5/drafts/${draft.id}/analyze`, { owner, headers: consent, ip }); await s.demo.service.idle();
  const after = (await s.call('GET', `/api/iris5/drafts/${draft.id}`, { owner, ip })).data;
  assert.equal(after.phase, 'ready'); assert.deepEqual(after.left, { you: 1, site: 8 });
  // Another visitor has their own count; the site's total is shared.
  assert.deepEqual((await s.call('GET', '/api/iris5/config', { ip: '203.0.113.51' })).data.left, { you: 2, site: 8 });
  // Only two numbers: no address, no hash, nothing that identifies the visitor.
  assert.deepEqual(Object.keys(after.left).sort(), ['site', 'you']);
  assert.ok(Object.values(after.left).every(Number.isInteger));
  for (const value of [JSON.stringify(config), JSON.stringify(after)]) {
    for (const secret of [ip, '203.0.113']) assert.ok(!value.includes(secret), secret);
    assert.doesNotMatch(value, /[a-f0-9]{32}/, 'no visitor hash');
  }
  // The local prototype says nothing about this.
  assert.equal(config.trial.analysis, true);
});

test('iris5 trial site daily and total limits come from the environment', async t => {
  for (const [env, code, allowed] of [[{ IRIS5_DAILY: '2', IRIS5_VISITOR_DAILY: '9' }, 'DAILY_LIMIT', 2], [{ IRIS5_TOTAL: '1' }, 'TOTAL_LIMIT', 1]]) {
    const provider = fakeProvider();
    const s = await site(t, { env, run: provider.run });
    for (let index = 0; index <= allowed; index++) {
      const owner = token(`${code}-${index}`), ip = `203.0.113.${index + 1}`, draft = await s.draft(owner, `${code}${index}`, ip);
      const { row } = await s.analyze(owner, draft.id, ip);
      assert.equal(row.errorCode ?? null, index < allowed ? null : code);
    }
    assert.equal(provider.counts.recognize, allowed);
  }
  const s = await site(t, { env: { IRIS5_VISITOR_DAILY: '0', IRIS5_DAILY: 'many' } });
  assert.deepEqual((await s.call('GET', '/api/iris5/config')).data.trial.limits, { visitorDaily: 0, daily: 20, total: 80 });
});

test('iris5 trial site deletes everything after 24 hours, here and at Sign-Speak', async t => {
  let clock = Date.parse('2026-12-30T10:00:00Z');
  const old = Math.floor((clock - DAY - 60_000) / 1000), fresh = Math.floor((clock - 60_000) / 1000);
  const provider = fakeProvider([{ id: 'file_orphan', purpose: 'input', created_at: old }, { id: 'file_recent', purpose: 'input', created_at: fresh }, { id: 'file_tune', purpose: 'fine_tune', created_at: old }]);
  const s = await site(t, { env: {}, run: provider.run, now: () => clock });
  assert.deepEqual(provider.counts.removed, ['file_orphan']);
  const owner = token('day'), draft = await s.draft(owner, 'day');
  const shared = await s.call('POST', `/api/iris5/drafts/${draft.id}/share`, { owner, body: { confirm: true, displayName: '', content: 'video' } });
  const reading = (await s.call('GET', `/api/iris5/reading/${draft.id}/${shared.data.publication.version}`)).data;
  const record = path.join(s.dir, 'state', 'data', `${draft.id}.json`), clip = path.join(s.dir, 'state', 'videos', `${draft.id}.video`);
  await fs.stat(record); await fs.stat(clip);
  // As after a failed analysis: the Sign-Speak file is kept for a retry until the 24-hour sweep.
  await s.demo.store.update(draft.id, current => ({ ...current, remote: { ...current.remote, fileId: 'file_kept' } }));
  await s.demo.sweep();
  assert.equal((await s.call('GET', `/api/iris5/reading/${draft.id}/${reading.version}`)).status, 200, 'not yet 24 hours');
  clock += DAY + 1000;
  await s.demo.sweep();
  assert.ok(provider.counts.removed.includes('file_kept'));
  await assert.rejects(fs.stat(record), { code: 'ENOENT' }); await assert.rejects(fs.stat(clip), { code: 'ENOENT' });
  assert.equal((await s.call('GET', `/api/iris5/reading/${draft.id}/${reading.version}`)).status, 404);
  assert.equal((await s.call('GET', `/api/iris5/reading/${draft.id}/${reading.version}/video`)).status, 404);
  assert.deepEqual((await s.call('GET', '/api/iris5/drafts', { owner })).data, []);
});

test('iris5 trial site restart erases visitor data and counters, asks Sign-Speak to delete, and keeps the example', async t => {
  const dir = await folder(); t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const provider = fakeProvider();
  const first = await site(t, { env: { IRIS5_VISITOR_DAILY: '1' }, run: provider.run, dir });
  const owner = token('restart'), draft = await first.draft(owner, 'r');
  await first.demo.store.update(draft.id, current => ({ ...current, remote: { ...current.remote, fileId: 'file_before_restart' } }));
  const shared = (await first.call('POST', `/api/iris5/drafts/${draft.id}/share`, { owner, body: { confirm: true, displayName: '', content: 'video' } })).data;
  const other = await first.draft(token('other'), 'o');
  assert.equal((await first.analyze(token('other'), other.id)).row.phase, 'ready');
  assert.equal((await first.analyze(owner, draft.id)).row.errorCode, 'VISITOR_LIMIT');
  await first.stop();
  const second = await site(t, { env: { IRIS5_VISITOR_DAILY: '1' }, run: provider.run, dir });
  assert.ok(provider.counts.removed.includes('file_before_restart'));
  assert.deepEqual(await fs.readdir(path.join(dir, 'state', 'data')), []);
  assert.deepEqual(await fs.readdir(path.join(dir, 'state', 'videos')), []);
  assert.equal((await second.call('GET', `/api/iris5/reading/${draft.id}/${shared.publication.version}`)).status, 404);
  assert.equal((await second.call('GET', '/api/iris5/example')).status, 200);
  const again = await second.draft(owner, 'after');
  assert.equal((await second.analyze(owner, again.id)).row.phase, 'ready', 'counters restart with the disk');
});

test('iris5 trial site code never loads the Story Bridge database, accounts or social routes', async () => {
  const seen = new Set();
  async function walk(file) {
    if (seen.has(file)) return; seen.add(file);
    const source = await fs.readFile(file, 'utf8');
    for (const [, target] of source.matchAll(/(?:^|\n)\s*(?:import|export)\s[^;'"]*?from\s+['"](\.{1,2}\/[^'"]+)['"]/g)) await walk(path.resolve(path.dirname(file), target));
    for (const [, target] of source.matchAll(/import\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g)) await walk(path.resolve(path.dirname(file), target));
  }
  await walk(path.resolve('scripts/iris5-demo.mjs'));
  const files = [...seen].map(file => path.relative(process.cwd(), file).replaceAll('\\', '/'));
  assert.ok(files.includes('server/iris5/demo.js'));
  for (const file of files) assert.ok(!/^server\/(index|start|dev|account-routes|supabase-store|file-account-store|store|conversations|messages|reactions|notifications|resilience|public-snapshot)\.js$/.test(file), file);
  const launcher = await fs.readFile('scripts/iris5-demo.mjs', 'utf8');
  assert.ok(!/['"`]\.env|parseEnv|dotenv/.test(launcher));
});

test('iris5 visitor address: CF-Connecting-IP on Render only, never X-Forwarded-For, never a header elsewhere', () => {
  const request = (headers, remoteAddress = '10.0.0.5') => ({ socket: { remoteAddress }, get: name => headers[name.toLowerCase()] });
  const render = clientAddress({ RENDER: 'true' }), local = clientAddress({});
  assert.equal(render(request({ 'cf-connecting-ip': '203.0.113.7', 'x-forwarded-for': '198.51.100.1, 10.0.0.9' })), '203.0.113.7');
  assert.equal(render(request({ 'cf-connecting-ip': '2001:DB8::1' })), '2001:db8::1');
  assert.equal(render(request({ 'cf-connecting-ip': 'not an address', 'x-forwarded-for': '198.51.100.1' })), 'socket:10.0.0.5');
  assert.equal(render(request({ 'x-forwarded-for': '198.51.100.1', 'true-client-ip': '198.51.100.2' })), 'socket:10.0.0.5');
  assert.equal(local(request({ 'cf-connecting-ip': '203.0.113.7', 'x-forwarded-for': '198.51.100.1' }, '::ffff:127.0.0.1')), '127.0.0.1');
});

test('iris5 two visitors behind the same Render proxy never share one limit', async t => {
  const provider = fakeProvider();
  const s = await site(t, { env: { IRIS5_VISITOR_DAILY: '1' }, run: provider.run });
  // Same socket (the proxy) and the same X-Forwarded-For last hop, as Render's load balancer forwards them.
  for (const [index, ip] of ['203.0.113.10', '198.51.100.20'].entries()) {
    const owner = token(`proxy-${index}`), draft = await s.draft(owner, `proxy${index}`, ip);
    const started = await s.call('POST', `/api/iris5/drafts/${draft.id}/analyze`, { owner, headers: { ...consent, 'x-forwarded-for': '10.1.1.1' }, ip });
    assert.equal(started.status, 202); await s.demo.service.idle();
    assert.equal((await s.call('GET', `/api/iris5/drafts/${draft.id}`, { owner })).data.phase, 'ready');
  }
  assert.equal(provider.counts.recognize, 2);
});

test('iris5 false address headers cannot bypass the visitor limit, on Render or elsewhere', async t => {
  for (const env of [{ RENDER: 'true' }, { RENDER: '' }]) {
    const provider = fakeProvider();
    const s = await site(t, { env: { ...env, IRIS5_VISITOR_DAILY: '1' }, run: provider.run });
    for (let index = 0; index < 3; index++) {
      const owner = token(`forge-${env.RENDER}-${index}`);
      // Cloudflare refuses a public request that brings its own CF-Connecting-IP, so on Render it stays the real one.
      const real = env.RENDER ? { 'cf-connecting-ip': '203.0.113.50' } : {};
      const forged = { 'x-forwarded-for': `198.51.100.${index + 1}`, 'true-client-ip': `198.51.100.${index + 1}`, 'x-real-ip': `198.51.100.${index + 1}`, ...(env.RENDER ? {} : { 'cf-connecting-ip': `198.51.100.${index + 1}` }) };
      const form = new FormData(); form.append('video', new Blob([video(2, `forge${env.RENDER}${index}`)]), 'clip.mp4');
      const created = await s.call('POST', '/api/iris5/drafts', { body: form, owner, headers: { ...consent, ...real, ...forged } });
      assert.equal(created.status, 201);
      await s.call('POST', `/api/iris5/drafts/${created.data.id}/analyze`, { owner, headers: { ...consent, ...real, ...forged } }); await s.demo.service.idle();
      const row = (await s.call('GET', `/api/iris5/drafts/${created.data.id}`, { owner })).data;
      assert.equal(row.errorCode ?? null, index === 0 ? null : 'VISITOR_LIMIT');
    }
    assert.equal(provider.counts.recognize, 1);
  }
});

test('iris5 example pairs show what IRIS 5 read; a visitor story never exposes machine text to readers', async t => {
  const { diffWords } = await import('../src/iris5/word-diff.js');
  const { left, right } = diffWords('Then we ask why people who sign should have the same place.', 'Then we asked why people who sign should not have the same place.');
  assert.deepEqual(left.filter(word => word.changed).map(word => word.text), ['ask']);
  assert.deepEqual(right.filter(word => word.changed).map(word => word.text), ['asked', 'not']);
  assert.equal(left.map(word => word.text).join(' '), 'Then we ask why people who sign should have the same place.');
  assert.deepEqual(diffWords('Same words.', 'same words').right.filter(word => word.changed), []);
  const data = JSON.parse(await fs.readFile('server/iris5/example/example.json', 'utf8'));
  const story = exampleStory();
  assert.equal(story.checkedBy, 'team'); assert.equal(story.highlight, 'm3');
  assert.deepEqual(story.pairs.map(pair => pair.read), data.machine.map(part => part.text));
  assert.deepEqual(story.pairs.map(pair => pair.says), data.edited.map(part => part.text));
  assert.ok(story.pairs.find(pair => pair.key === 'm3').read.includes('should have'));
  const dir = await folder(); t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const store = createSignedStore({ data: path.join(dir, 'data'), videos: path.join(dir, 'videos') });
  const row = await seedReader(store), service = createSignedService({ store, run: () => assert.fail('no provider') }), reader = createSignedReader({ store });
  await service.approve(row.id, readerOwner, 1);
  const { publication } = await reader.share(row.id, readerOwner, { revision: 1, confirm: true, displayName: '', content: 'video_text' });
  const view = await reader.get(row.id, publication.version);
  for (const key of ['pairs', 'highlight', 'checkedBy', 'machine', 'machineText']) assert.equal(view[key], undefined, key);
  assert.ok(!JSON.stringify(view).includes('PRIVATE_MACHINE'));
  // The author still has both.
  const own = await service.get(row.id, readerOwner);
  assert.ok(own.machine.every(part => part.text.startsWith('PRIVATE_MACHINE'))); assert.equal(own.edited[0].text, 'Hello.');
});

test('iris5 trial site without a key: nothing is marked sent, and deleting says nothing was sent to Sign-Speak', async t => {
  const s = await site(t);
  const owner = token('no-key-delete');
  const created = await s.draft(owner, 'nk');
  const { started, row } = await s.analyze(owner, created.id);
  assert.equal(started.data.phase, 'failed'); assert.equal(started.data.errorCode, 'KEY_MISSING'); assert.equal(row.active, false);
  const stored = await s.demo.store.read(created.id);
  assert.ok(!stored.remote.uploadSent); assert.ok(!stored.remote.uploadUnknown);
  assert.equal((await s.call('DELETE', `/api/iris5/drafts/${created.id}`, { owner })).status, 202);
  await s.demo.service.idle();
  assert.equal((await s.call('GET', `/api/iris5/drafts/${created.id}/deletion`, { owner })).data.remoteDeletion, 'not_sent');
});
