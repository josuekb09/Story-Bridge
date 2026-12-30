import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { createCircuitBreaker, createTimedFetch, timeoutFor, PROBE_HEADER } from '../server/resilience.js';
import { createSupabaseStore } from '../server/supabase-store.js';
import { createPublicSnapshot } from '../server/public-snapshot.js';
import { mountAccountRoutes } from '../server/account-routes.js';

const config = { backend:'supabase', authMode:'account', account:true, url:'https://story-bridge-test.supabase.co', publishableKey:'sb_publishable_fake_local_test_key_123456', secretKey:'sb_secret_fake_local_test_key_123456', bucket:'story-bridge-audio', google:false, email:false };
const hang = (_url, init) => new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason)));
const tempDir = () => fs.mkdtempSync(path.join(fs.existsSync('_tmp') ? path.resolve('_tmp') : os.tmpdir(), 'snapshot-test-'));

test('timed fetch gives reads 3 s and uploads longer, and an open circuit fails instantly', async () => {
  assert.equal(timeoutFor('https://x.supabase.co/rest/v1/stories', 'GET'), 3000);
  assert.equal(timeoutFor('https://x.supabase.co/storage/v1/object/b/posts/k.webp', 'POST'), 30_000);
  const breaker = createCircuitBreaker({ openMs: 60_000 });
  const timed = createTimedFetch({ fetchImpl: hang, breaker, timeouts: { readMs: 80 } });
  let started = Date.now();
  await assert.rejects(timed('https://x.supabase.co/rest/v1/stories'), { code: 'timeout' });
  assert.ok(Date.now() - started < 5000); // the store never answers: only the deadline can end this
  assert.equal(breaker.isOpen(), true);
  started = Date.now();
  await assert.rejects(timed('https://x.supabase.co/rest/v1/stories'), { code: 'circuit-open' });
  assert.ok(Date.now() - started < 50, 'open circuit must not wait');
  // A health probe still reaches the upstream and closes the circuit when it answers.
  const recovered = createTimedFetch({ fetchImpl: async (_url, init) => { assert.equal(new Headers(init.headers).has(PROBE_HEADER), false); return new Response('[]'); }, breaker });
  assert.equal((await recovered('https://x.supabase.co/rest/v1/stories', { headers: { [PROBE_HEADER]: '1' } })).status, 200);
  assert.equal(breaker.isOpen(), false);
});

test('a hanging Supabase project makes store reads fail in about 3 s, then instantly', async () => {
  const store = createSupabaseStore(config, undefined, { fetchImpl: hang });
  let started = Date.now();
  await assert.rejects(store.listPublic());
  const first = Date.now() - started;
  assert.ok(first >= 2900 && first < 3500, `first failure took ${first} ms`);
  started = Date.now();
  await assert.rejects(store.get('any'));
  assert.ok(Date.now() - started < 100, 'later calls fail fast while the circuit is open');
  assert.deepEqual(await store.health(), { db: 'down', storage: 'down' });
});

function feedStore() {
  const rows = [
    { id: 'p1', owner_user_id: 'u1', status: 'shared', visibility: 'public', access: 'Public', title: 'First', original_language: 'isiZulu', text: 'Saved story one', created_at: '2026-12-01T10:00:00.000Z' },
    { id: 'p2', owner_user_id: 'u1', status: 'shared', visibility: 'public', access: 'Community only', title: 'Members', original_language: 'Sesotho', text: 'Members only', created_at: '2026-12-02T10:00:00.000Z' },
    { id: 'p3', owner_user_id: 'u2', status: 'draft', visibility: 'private', title: 'Draft', original_language: 'Shona', text: 'Private draft', created_at: '2026-12-03T10:00:00.000Z' },
  ];
  const media = [{ id: 'm1', post_id: 'p1', kind: 'image', storage_key: 'abc-key', alt_text: 'A bead necklace', credit: 'Owner', licence: 'CC BY', width: 800, height: 600, sha256: 'a'.repeat(64) }];
  const state = { down: false };
  const guard = value => { if (state.down) throw new Error('storage-unavailable'); return value; };
  return {
    state,
    async health() { return state.down ? { db: 'down', storage: 'down' } : { db: 'ok', storage: 'ok' }; },
    async listPublic() { return guard(rows.filter(row => row.status === 'shared' && row.visibility === 'public')); },
    async listObjectAccess() { return guard([]); },
    async get(id) { return guard(rows.find(row => row.id === id) || null); },
    async listPostMedia(id) { return guard(media.filter(item => item.post_id === id)); },
    async listPostMediaForPosts(ids) { return guard(media.filter(item => ids.includes(item.post_id))); },
    async profilesByUserIds() { return guard([{ user_id: 'u1', display_name: 'Nosihle' }]); },
    async profile() { return guard({ user_id: 'u1', display_name: 'Nosihle' }); },
    async getPostImage() { return guard({ buffer: Buffer.from('webp-bytes'), mime: 'image/webp' }); },
  };
}

async function serve(store, snapshot) {
  const app = express(); app.use(express.json());
  mountAccountRoutes(app, config, { store, snapshot, verify: async () => { throw new Error('invalid-token'); }, version: 'abc1234' });
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  return { base: `http://127.0.0.1:${server.address().port}`, close: () => new Promise(resolve => server.close(resolve)) };
}

test('when the database goes down, the feed, story, sitemap and photos come from the saved copy', async t => {
  const directory = tempDir(); t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const store = feedStore();
  const { base, close } = await serve(store, createPublicSnapshot({ directory })); t.after(close);

  const live = await fetch(`${base}/api/stories`);
  assert.equal(live.status, 200); assert.equal(live.headers.get('x-story-bridge-saved'), null);
  assert.deepEqual((await live.json()).map(post => post.id), ['p1'], 'members-only and drafts never enter the public feed');
  assert.equal((await fetch(`${base}/api/posts/p1/media/abc-key?variant=640`)).status, 200);
  const health = await (await fetch(`${base}/api/health`)).json();
  assert.deepEqual({ app: health.app, db: health.db, version: health.version }, { app: 'ok', db: 'ok', version: 'abc1234' });
  assert.doesNotMatch(JSON.stringify(health), /sb_secret|supabase\.co/);

  const saved = JSON.parse(fs.readFileSync(path.join(directory, 'feed.json'), 'utf8'));
  assert.deepEqual(saved.posts.map(post => post.id), ['p1']);
  assert.doesNotMatch(JSON.stringify(saved), /Members only|Private draft|u1|u2/);

  // The database goes down; a restarted server has only the copy on disk.
  store.state.down = true;
  const restarted = await serve(store, createPublicSnapshot({ directory })); t.after(restarted.close);
  const timed = Date.now();
  const list = await fetch(`${restarted.base}/api/stories`);
  assert.ok(Date.now() - timed < 2000, 'saved stories arrive in under 2 s');
  assert.equal(list.status, 200);
  assert.ok(list.headers.get('x-story-bridge-saved'));
  assert.equal(list.headers.get('cache-control'), 'no-store');
  assert.deepEqual((await list.json()).map(post => post.id), ['p1']);
  const detail = await fetch(`${restarted.base}/api/stories/p1`);
  assert.equal(detail.status, 200); assert.ok(detail.headers.get('x-story-bridge-saved'));
  assert.equal((await fetch(`${restarted.base}/api/stories/p3`)).status, 503, 'private stories are never served from the copy');
  assert.match(await (await fetch(`${restarted.base}/sitemap.xml`)).text(), /stories\/p1/);
  const photo = await fetch(`${restarted.base}/api/posts/p1/media/abc-key?variant=640`);
  assert.equal(photo.status, 200); assert.equal(Buffer.from(await photo.arrayBuffer()).toString(), 'webp-bytes');
  assert.equal((await fetch(`${restarted.base}/api/posts/p3/media/abc-key?variant=640`)).status, 503);
  const down = await fetch(`${restarted.base}/api/health`);
  assert.equal(down.status, 503); assert.equal((await down.json()).db, 'down');
});

test('with no saved copy and no database, the feed answers 503 quickly instead of hanging', async t => {
  const store = feedStore(); store.state.down = true;
  const { base, close } = await serve(store, createPublicSnapshot()); t.after(close);
  const started = Date.now();
  assert.equal((await fetch(`${base}/api/stories`)).status, 503);
  assert.ok(Date.now() - started < 5000); // the store never answers: only the deadline can end this
});

test('a slow database is cut off by the feed deadline and the saved copy is served', async t => {
  const store = feedStore();
  const snapshot = createPublicSnapshot();
  snapshot.save([{ id: 'saved-1', createdAt: '2026-12-01T00:00:00.000Z', images: [] }]);
  store.listPublic = () => new Promise(() => {});
  const app = express(); mountAccountRoutes(app, config, { store, snapshot, verify: async () => ({ id: 'x' }), feedDeadlineMs: 150 });
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve)); t.after(() => new Promise(resolve => server.close(resolve)));
  const started = Date.now();
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/stories`);
  assert.ok(Date.now() - started < 5000); // the store never answers: only the deadline can end this
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).map(post => post.id), ['saved-1']);
});

test('object access falls back to saved settings, and fails closed without them', async t => {
  const store = feedStore(); store.state.down = true;
  const empty = await serve(store, createPublicSnapshot()); t.after(empty.close);
  const closed = await (await fetch(`${empty.base}/api/objects`)).json();
  assert.ok(closed.objects.length > 0 && closed.objects.every(item => item.access === 'Community only'));
  assert.equal(closed.canManage, false);
  const snapshot = createPublicSnapshot();
  snapshot.save([], { objectAccess: [{ id: closed.objects[0].id, access: 'Community only' }] });
  const saved = await serve(store, snapshot); t.after(saved.close);
  const objects = (await (await fetch(`${saved.base}/api/objects`)).json()).objects;
  assert.equal(objects[0].access, 'Community only');
  assert.ok(objects.slice(1).every(item => item.access === 'Public'));
});

test('saved media copies of deleted posts and authors are removed when the feed changes', () => {
  const directory = tempDir();
  try {
    const snapshot = createPublicSnapshot({ directory });
    const keep = 'a'.repeat(64) + '-11111111-1111-4111-8111-111111111111';
    const gone = 'b'.repeat(64) + '-22222222-2222-4222-8222-222222222222';
    const post = id => ({ id, images: [{ url: `/api/stories/${id}/media/${id === 'p1' ? keep : gone}` }], authorAvatarUrl: `/api/stories/${id}/author-avatar?v=abcdef123456` });
    snapshot.save([post('p1'), post('p2')]);
    for (const [key, variant] of [[keep, ''], [keep, '640'], [gone, ''], [gone, '640'], ['avatar-p1-abcdef123456', ''], ['avatar-p2-abcdef123456', '']]) snapshot.writeMedia(key, variant, Buffer.from('x'));
    snapshot.save([post('p1')]);
    const left = fs.readdirSync(path.join(directory, 'media')).sort();
    assert.deepEqual(left, [`${keep}-640.webp`, `${keep}.webp`, 'avatar-p1-abcdef123456.webp'].sort());
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
});
