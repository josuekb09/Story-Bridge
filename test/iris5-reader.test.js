import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createSignedStore } from '../server/iris5/store.js';
import { createSignedService } from '../server/iris5/service.js';
import { createSignedReader } from '../server/iris5/reader.js';
import { createSignedApp } from '../server/iris5/app.js';
import { seedReader, readerOwner } from './fixtures/iris5-reader.js';
import { activePassage, captionsVtt } from '../src/iris5/reader-timing.js';

async function setup(t, translate) {
  const parent = path.resolve('_tmp/iris5/reader/tests'); await fs.mkdir(parent, { recursive: true });
  const dir = await fs.mkdtemp(path.join(parent, 'case-')); assert.equal(path.dirname(dir), parent);
  const store = createSignedStore({ data: path.join(dir, 'data'), videos: path.join(dir, 'videos') });
  const service = createSignedService({ store, run: () => assert.fail('No Sign-Speak call allowed') });
  const calls = [], run = async payload => { calls.push(payload); return translate ? translate(payload) : { translation: `SYNTHETIC_${payload.target} ${payload.text}` }; };
  const reader = createSignedReader({ store, translations: true, translate: run });
  const server = createSignedApp(service, { reader }).listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); await fs.rm(dir, { recursive: true, force: true }); });
  const row = await seedReader(store), id = row.id;
  async function call(method, resource, body, token = '') {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/iris5${resource}`, { method,
      headers: { ...(token ? { 'x-owner-token': token } : {}), ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    const text = await res.text(); let data; try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data, headers: res.headers };
  }
  const share = async () => { await service.approve(id, readerOwner, (await store.read(id)).revision); return reader.share(id, readerOwner, { revision: (await store.read(id)).revision, confirm: true, displayName: 'Test author' }); };
  return { store, service, reader, call, share, calls, run, id, row };
}

test('iris5 reader denies draft and merely approved story, text, translations and direct video', async t => {
  const s = await setup(t);
  for (const approved of [false, true]) {
    if (approved) await s.service.approve(s.id, readerOwner, 1);
    for (const suffix of ['', '/video', '/video?version=guessed', '/00000000-0000-4000-8000-000000000000', '/00000000-0000-4000-8000-000000000000/video']) assert.equal((await s.call('GET', `/reading/${s.id}${suffix}`)).status, 404);
    assert.equal((await s.call('POST', `/reading/${s.id}/translation`, { version: 'guessed', target: 'fr' })).status, 404);
  }
  assert.equal(s.calls.length, 0);
});
test('iris5 sharing needs the owner, current approval and explicit summary agreement', async t => {
  const s = await setup(t), body = { revision: 1, confirm: true, displayName: 'Name' };
  assert.equal((await s.call('POST', `/drafts/${s.id}/share`, body)).status, 401);
  assert.equal((await s.call('POST', `/drafts/${s.id}/share`, body, 'd'.repeat(64))).status, 404);
  assert.equal((await s.call('POST', `/drafts/${s.id}/share`, body, readerOwner)).status, 409);
  await s.service.approve(s.id, readerOwner, 1);
  assert.equal((await s.call('POST', `/drafts/${s.id}/share`, { ...body, confirm: false }, readerOwner)).status, 400);
  assert.equal((await s.call('POST', `/drafts/${s.id}/share`, { ...body, revision: 0 }, readerOwner)).status, 409);
  const shared = await s.call('POST', `/drafts/${s.id}/share`, body, readerOwner);
  assert.equal(shared.status, 200);
  const result = await s.call('GET', `/reading/${s.id}/${shared.data.publication.version}`);
  assert.equal(result.status, 200); assert.equal(result.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(result.data.passages.map(x => x.text), s.row.edited.map(x => x.text));
  assert.ok(!JSON.stringify(result.data).includes('PRIVATE_MACHINE'));
  for (const key of ['machine', 'machineText', 'ownerHash', 'remote', 'sourceKeys']) assert.ok(!JSON.stringify(result.data).includes(key));
  assert.equal((await s.call('GET', `/reading/${s.id}/${result.data.version}/video`)).status, 200);
  // Only the exact address of this share works: no version, or the old ?version= form, is not available.
  for (const suffix of ['', `/video?version=${result.data.version}`]) assert.equal((await s.call('GET', `/reading/${s.id}${suffix}`)).status, 404);
  assert.equal((await s.call('GET', `/drafts/${s.id}`, null, 'd'.repeat(64))).status, 404);
});
test('iris5 withdrawal immediately denies direct text, video, cached translation and old links after sharing again', async t => {
  const s = await setup(t), { publication } = await s.share();
  await s.reader.translation(s.id, { version: publication.version, target: 'fr' });
  assert.equal((await s.call('POST', `/drafts/${s.id}/withdraw`, {}, 'd'.repeat(64))).status, 404);
  await s.reader.withdraw(s.id, readerOwner);
  assert.equal((await s.call('GET', `/reading/${s.id}/${publication.version}`)).status, 404);
  assert.equal((await s.call('GET', `/reading/${s.id}/${publication.version}/video`)).status, 404);
  assert.equal((await s.call('POST', `/reading/${s.id}/translation`, { version: publication.version, target: 'fr' })).status, 404);
  await s.share(); assert.equal((await s.call('GET', `/reading/${s.id}/${publication.version}/video`)).status, 404);
});
test('iris5 every share has its own address: share, withdraw, share again leaves the first link dead forever', async t => {
  const s = await setup(t);
  const first = (await s.share()).publication;
  assert.equal((await s.call('GET', `/reading/${s.id}/${first.version}`)).status, 200);
  assert.equal((await s.call('GET', `/reading/${s.id}/${first.version}/video`)).status, 200);
  await s.reader.withdraw(s.id, readerOwner);
  const second = (await s.share()).publication;
  assert.notEqual(second.version, first.version);
  // The first address stays dead: page data, video and still image (inside the data) all answer 404.
  assert.equal((await s.call('GET', `/reading/${s.id}/${first.version}`)).status, 404);
  assert.equal((await s.call('GET', `/reading/${s.id}/${first.version}/video`)).status, 404);
  assert.equal((await s.call('POST', `/reading/${s.id}/translation`, { version: first.version, target: 'fr' })).status, 404);
  // The new address works, and an address without a version never does.
  const now = await s.call('GET', `/reading/${s.id}/${second.version}`);
  assert.equal(now.status, 200); assert.equal(now.data.version, second.version);
  assert.equal((await s.call('GET', `/reading/${s.id}/${second.version}/video`)).status, 200);
  assert.equal((await s.call('GET', `/reading/${s.id}`)).status, 404);
  // Withdrawn, then deleted: no address of this story works again.
  await s.reader.withdraw(s.id, readerOwner);
  assert.equal((await s.call('GET', `/reading/${s.id}/${second.version}`)).status, 404);
  const third = (await s.share()).publication;
  await s.service.remove(s.id, readerOwner); await s.service.idle();
  for (const version of [first.version, second.version, third.version]) {
    assert.equal((await s.call('GET', `/reading/${s.id}/${version}`)).status, 404);
    assert.equal((await s.call('GET', `/reading/${s.id}/${version}/video`)).status, 404);
  }
});
test('iris5 saved correction withdraws atomically, clears approval and cache, and needs both actions again', async t => {
  const s = await setup(t), { publication } = await s.share();
  await s.reader.translation(s.id, { version: publication.version, target: 'fr' });
  const changed = await s.service.edit(s.id, readerOwner, { revision: 1, segments: s.row.edited.map(p => ({ sourceKeys: p.sourceKeys, text: p.text + ' corrected' })) });
  assert.equal(changed.approvedAt, null); assert.equal(changed.publication, null); assert.deepEqual((await s.store.read(s.id)).readerTranslations, {});
  await assert.rejects(s.reader.get(s.id, publication.version), { code: 'NOT_FOUND' });
  await assert.rejects(s.reader.share(s.id, readerOwner, { revision: 2, displayName: '', confirm: true }), { code: 'REVISION_CONFLICT' });
  await s.service.approve(s.id, readerOwner, 2); await assert.rejects(s.reader.get(s.id, publication.version), { code: 'NOT_FOUND' });
  const next = await s.share(); await s.reader.translation(s.id, { version: next.publication.version, target: 'fr' });
  assert.equal(s.calls.length, 4); assert.ok(s.calls[2].text.endsWith(' corrected'));
});
test('iris5 translation preserves approved times, is cached durably and deduplicates parallel requests', async t => {
  const s = await setup(t), { publication } = await s.share(), body = { target: 'sw', version: publication.version };
  const [a, b] = await Promise.all([s.reader.translation(s.id, body), s.reader.translation(s.id, body)]);
  assert.deepEqual(a, b); assert.equal(s.calls.length, 2); assert.equal(a.automatic, true);
  assert.deepEqual(a.passages.map(({ start, end }) => [start, end]), [[.3, 1], [1, 2]]);
  assert.ok(s.calls.every(p => p.source === 'en' && !p.text.includes('PRIVATE_MACHINE')));
  const restarted = createSignedReader({ store: s.store, translations: true, translate: () => assert.fail('Cache must survive restart') });
  assert.deepEqual(await restarted.translation(s.id, body), a);
});
test('iris5 translation rejects visitor text, unsupported languages and stale versions without calls', async t => {
  const s = await setup(t), { publication } = await s.share();
  for (const body of [{ target: 'fr', version: publication.version, text: 'visitor text' }, { target: 'bad', version: publication.version }, { target: 'fr' }]) {
    assert.equal((await s.call('POST', `/reading/${s.id}/translation`, body)).status, 400);
  }
  assert.equal((await s.call('POST', `/reading/${s.id}/translation`, { target: 'fr', version: 'old' })).status, 404);
  assert.equal(s.calls.length, 0);
});
test('iris5 failed or empty translation returns only the approved original and never caches a partial result', async t => {
  let count = 0;
  const s = await setup(t, () => ++count % 2 ? { translation: 'SYNTHETIC' } : { translation: '' });
  const { publication } = await s.share(), body = { target: 'fr', version: publication.version };
  const answer = await s.reader.translation(s.id, body);
  assert.equal(answer.failed, true); assert.equal(answer.target, 'en'); assert.equal(answer.automatic, false);
  assert.deepEqual(answer.passages.map(p => p.text), s.row.edited.map(p => p.text));
  assert.deepEqual((await s.store.read(s.id)).readerTranslations, {});
  await s.reader.translation(s.id, body); assert.equal(count, 4);
});
test('iris5 withdrawal during translation suppresses late results and stops subsequent passage calls', async t => {
  let release, entered; const gate = new Promise(resolve => { entered = resolve; });
  const s = await setup(t, async () => { entered(); await new Promise(resolve => { release = resolve; }); return { translation: 'SYNTHETIC' }; });
  const { publication } = await s.share();
  const pending = s.reader.translation(s.id, { target: 'fr', version: publication.version });
  await gate; await s.reader.withdraw(s.id, readerOwner); release();
  await assert.rejects(pending, { code: 'NOT_FOUND' }); assert.equal(s.calls.length, 1);
  assert.deepEqual((await s.store.read(s.id)).readerTranslations, {});
});
test('iris5 deletion revokes reader access and removes video locally', async t => {
  const s = await setup(t), { publication } = await s.share();
  await s.service.remove(s.id, readerOwner); await s.service.idle();
  await assert.rejects(s.reader.get(s.id, publication.version), { code: 'NOT_FOUND' });
  await assert.rejects(s.reader.video(s.id, publication.version), { code: 'NOT_FOUND' });
  await assert.rejects(fs.stat(s.store.videoPath(s.id)), { code: 'ENOENT' });
});
test('iris5 reader refuses a mismatched approval fingerprint even if publication data remains', async t => {
  const s = await setup(t), { publication } = await s.share();
  await s.store.update(s.id, row => ({ ...row, edited: row.edited.map(p => ({ ...p, text: 'changed outside editor' })) }));
  await assert.rejects(s.reader.get(s.id, publication.version), { code: 'NOT_FOUND' });
});
test('iris5 current passage uses exact bounds, gaps, seeking and safe timed subtitles', () => {
  const parts = [{ start: .3, end: 1, text: '<script> & first\nline' }, { start: 1.2, end: 2, text: 'second' }];
  assert.deepEqual([0, .3, .999, 1, 1.2, 2, .5].map(time => activePassage(parts, time)), [-1, 0, 0, -1, 1, -1, 0]);
  const vtt = captionsVtt(parts);
  assert.ok(vtt.includes('00:00:00.300 --> 00:00:01.000'));
  assert.ok(vtt.includes('&lt;script&gt; &amp; first line')); assert.ok(!vtt.includes('<script>'));
});

test('iris5 a shared story carries its still image inside the story only, gone after withdrawal', async t => {
  const s = await setup(t);
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7), Buffer.from([0xff, 0xd9])]).toString('base64');
  await s.service.approve(s.id, readerOwner, 1);
  const body = { revision: 1, confirm: true, displayName: '', content: 'video' };
  for (const poster of ['not base64!', Buffer.from('GIF89a').toString('base64'), Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(40000)]).toString('base64'), 12])
    assert.equal((await s.call('POST', `/drafts/${s.id}/share`, { ...body, poster }, readerOwner)).status, 400);
  const shared = await s.call('POST', `/drafts/${s.id}/share`, { ...body, poster: jpeg }, readerOwner);
  assert.equal(shared.status, 200); assert.equal(shared.data.publication.poster, true);
  // The author's own view says only that there is one; it never repeats the bytes.
  assert.equal((await s.call('GET', `/drafts/${s.id}`, null, readerOwner)).data.publication.poster, true);
  const reading = await s.call('GET', `/reading/${s.id}/${shared.data.publication.version}`);
  assert.equal(reading.data.poster, jpeg);
  for (const suffix of ['/poster', `/poster?version=${reading.data.version}`, `/${reading.data.version}/poster`]) assert.equal((await s.call('GET', `/reading/${s.id}${suffix}`)).status, 404);
  await s.call('POST', `/drafts/${s.id}/withdraw`, {}, readerOwner);
  assert.equal((await s.call('GET', `/reading/${s.id}/${reading.data.version}`)).status, 404);
  assert.equal((await s.store.read(s.id)).publication, null);
  // Shared again without an image: none is left over from before.
  const again = await s.call('POST', `/drafts/${s.id}/share`, body, readerOwner);
  assert.equal((await s.call('GET', `/reading/${s.id}/${again.data.publication.version}`)).data.poster, null);
});

test('iris5 the stored example has a still image, and its spotlight speaks of text only', async t => {
  const s = await setup(t);
  const image = await s.call('GET', '/example/poster');
  assert.equal(image.status, 200); assert.equal(image.headers.get('content-type'), 'image/jpeg');
  const en = JSON.parse(await fs.readFile('src/locales/en.json', 'utf8')), fr = JSON.parse(await fs.readFile('src/locales/fr.json', 'utf8'));
  assert.match(en['iris.reader.spotlight'], /no text is shared until the storyteller has checked it/);
  assert.doesNotMatch(en['iris.reader.spotlight'], /nothing is shared/);
  assert.match(fr['iris.reader.spotlight'], /aucun texte n’est partagé/);
});

test('iris5 a passage under half a second with more than 3 words is flagged, never removed; one time format everywhere', async () => {
  const { doubtful, clock } = await import('../src/iris5/reader-timing.js');
  assert.equal(doubtful({ start: 1, end: 1.4, text: 'one two three four' }), true);
  assert.equal(doubtful({ start: 1, end: 1.4, text: 'one two three' }), false);
  assert.equal(doubtful({ start: 1, end: 1.5, text: 'one two three four' }), false);
  assert.equal(doubtful({ start: 1, end: 1.2, text: '  one   two  three   four  ' }), true);
  assert.equal(`${clock(.3)} – ${clock(1.87)}`, '0:00.30 – 0:01.87');
  assert.equal(clock(65.5), '1:05.50');
  // The author and the reader write times the same way, and the flag only adds a note.
  const review = await fs.readFile('src/iris5/SignedStoryReview.jsx', 'utf8'), reading = await fs.readFile('src/iris5/SignedStoryReader.jsx', 'utf8');
  for (const source of [review, reading]) assert.ok(source.includes("from './reader-timing.js'") && source.includes('clock(part.start)'));
  assert.ok(!reading.includes('toFixed(2)'));
  assert.ok(review.includes("doubtful(part) && <p className=\"iris-flag\""));
});

test('iris5 one honest retention text, the same in the banner, the consent and the delete dialog, in English and French', async () => {
  const en = JSON.parse(await fs.readFile('src/locales/en.json', 'utf8')), fr = JSON.parse(await fs.readFile('src/locales/fr.json', 'utf8'));
  assert.equal(en['iris.trial.retention'], 'We delete your video, text and link from this site after 24 hours (a server restart can delete them sooner) and we ask Sign-Speak to delete its copy. Sign-Speak says copies may remain up to 14 days and results up to 30 days. Deleting cannot undo training already done.');
  for (const [locale, facts] of [[en, ['24 hours', 'restart', '14 days', '30 days', 'training']], [fr, ['24 heures', 'redémarrage', '14 jours', '30 jours', 'entraînement']]]) {
    for (const fact of facts) assert.ok(locale['iris.trial.retention'].includes(fact), fact);
    for (const fact of facts.slice(2)) assert.ok(locale['iris.retention'].includes(fact), fact);
    // Never a claim that Sign-Speak deleted anything: only that deletion was asked for.
    for (const [key, value] of Object.entries(locale).filter(([key]) => key.startsWith('iris.'))) {
      assert.ok(!/here and at Sign-Speak|deleted at Sign-Speak|Sign-Speak accepted|ici et chez Sign-Speak|supprimé(e)?s? chez Sign-Speak|Sign-Speak a accepté/i.test(value), `${key}: ${value}`);
    }
    assert.equal(locale['iris.trial.retentionNotice'], undefined);
  }
  assert.match(en['iris.trial.deletion.requested'], /Deletion requested at Sign-Speak/);
  assert.match(fr['iris.trial.deletion.requested'], /Suppression demandée à Sign-Speak/);
  // One source: the banner, the consent and the delete dialog all show iris.retention (iris.trial.retention on the trial site).
  const page = await fs.readFile('src/iris5/SignedStoryPage.jsx', 'utf8');
  assert.ok(page.includes(`data-testid="iris-retention">{t('iris.retention')}`));
  assert.ok(page.includes(`id="iris-consent-retention" className="muted">{t('iris.retention')}`));
  assert.ok(page.includes(`<p>{t('iris.deleteHelp')}</p><p>{t('iris.retention')}</p><div className="actions">`));
  assert.ok((await fs.readFile('src/iris5/SignedStoryWelcome.jsx', 'utf8')).includes(`textFor(t, config)('iris.retention')`));
});
