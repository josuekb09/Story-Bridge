import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { auth, fixtureStore, serverFor, storyRow } from './helpers/account-fixture.js';
import { createFileAccountStore } from '../server/file-account-store.js';
import { createSupabaseStore } from '../server/supabase-store.js';

// Synthetic stories and people. The reactions live in memory, with the same methods as the real stores.
function withReactions(store = fixtureStore()) {
  const saved = new Map(), calls = { access: 0, reactions: 0 };
  return Object.assign(store, {
    saved, calls,
    async listAccess(ids) { calls.access++; return [...store.rows.values()].filter(row => ids.includes(row.id)); },
    async listReactions(ids) { calls.reactions++; return [...saved.values()].filter(row => ids.includes(row.post_id)); },
    async addReaction(post_id, user_id, kind) { saved.set([post_id, user_id, kind].join(), { post_id, user_id, kind }); return true; },
    async removeReaction(post_id, user_id, kind) { saved.delete([post_id, user_id, kind].join()); return true; },
    async listObjectAccess() { return [{ id: 'berlin-statue', access: 'Community only' }]; },
  });
}
async function site(t, store = withReactions()) {
  const { base, server } = await serverFor(store);
  t.after(() => new Promise(resolve => server.close(resolve)));
  const call = async (method, url, user) => {
    const response = await fetch(base + url, { method, headers: user ? auth(user) : {} });
    const text = await response.text();
    return { status: response.status, text, headers: response.headers, body: /^[[{]/.test(text) ? JSON.parse(text) : null };
  };
  const add = (id, changes = {}) => store.rows.set(id, { ...storyRow(id, 'author', 'shared', 'public'), access: 'Public', moderation_status: 'approved', ...changes });
  return { store, add, call, read: (ids, user) => call('GET', `/api/reactions?ids=${ids}`, user), react: (id, kind, user, method = 'PUT') => call(method, `/api/stories/${id}/reactions/${kind}`, user) };
}
const counts = (thanks = 0, learned = 0, my_culture = 0) => ({ thanks, learned, my_culture });

test('reactions are counted once for each kind and person, and can be undone', async t => {
  const { add, read, react } = await site(t);
  add('one');
  assert.deepEqual((await read('one')).body, { available: true, reactions: { one: { counts: counts(), mine: [] } }, comments: {} });
  for (const [kind, user] of [['thanks', 'ana'], ['thanks', 'ana'], ['my_culture', 'ana'], ['thanks', 'ben']]) assert.equal((await react('one', kind, user)).status, 204);
  assert.deepEqual((await read('one', 'ana')).body.reactions.one, { counts: counts(2, 0, 1), mine: ['thanks', 'my_culture'] });
  assert.deepEqual((await read('one')).body.reactions.one, { counts: counts(2, 0, 1), mine: [] }, 'counts need no account');
  assert.equal((await react('one', 'thanks', 'ana', 'DELETE')).status, 204);
  assert.equal((await react('one', 'thanks', 'ana', 'DELETE')).status, 204, 'undoing twice is harmless');
  assert.deepEqual((await read('one', 'ana')).body.reactions.one, { counts: counts(1, 0, 1), mine: ['my_culture'] }, "another person's reaction stays");
});

test('reacting needs an account and a known kind, and changes nothing otherwise', async t => {
  const { store, add, read, react } = await site(t);
  add('one');
  assert.equal((await react('one', 'thanks')).status, 401);
  assert.equal((await react('one', 'thanks', undefined, 'DELETE')).status, 401);
  assert.equal((await react('one', 'angry', 'ana')).status, 400);
  assert.equal((await react('missing', 'thanks', 'ana')).status, 404);
  for (const ids of ['', 'a b', '../one', Array.from({ length: 25 }, (_, at) => `s${at}`).join()]) assert.equal((await read(ids)).status, 400, ids);
  assert.equal(store.saved.size, 0);
});

test('counts and reacting follow exactly the rule for opening the story', async t => {
  const { store, add, call, read, react } = await site(t);
  const states = {
    open: {}, draft: { status: 'draft', visibility: 'private' }, privateShared: { visibility: 'private' }, withdrawn: { status: 'withdrawn' },
    pending: { status: 'draft', visibility: 'private', moderation_status: 'pending_review' }, /* a post waiting for review */ members: { access: 'Community only' }, object: { object_id: 'berlin-statue' },
  };
  for (const [id, changes] of Object.entries(states)) { add(id, changes); await store.addReaction(id, 'someone', 'learned'); }
  const ids = Object.keys(states), seen = {};
  for (const user of [undefined, 'reader', 'author']) {
    const { reactions } = (await read(ids.join(), user)).body;
    seen[user] = Object.keys(reactions);
    for (const id of ids) {
      const opens = (await call('GET', `/api/stories/${id}`, user)).status === 200;
      assert.equal(Object.hasOwn(reactions, id), opens, `${id} for ${user}`);
      if (user) for (const method of ['PUT', 'DELETE']) assert.equal((await react(id, 'thanks', user, method)).status, opens ? 204 : 404, `${method} ${id} for ${user}`);
    }
  }
  add('odd', { moderation_status: 'pending_review' }); // shared and still pending: never happens, and stays closed
  assert.deepEqual((await read('odd', 'reader')).body.reactions, {});
  assert.equal((await react('odd', 'thanks', 'reader')).status, 404);
  assert.deepEqual([seen[undefined], seen.reader, seen.author.length], [['open'], ['open', 'members', 'object'], ids.length]);
});

test('no answer says who reacted', async t => {
  const { add, read, react } = await site(t);
  add('one'); await react('one', 'thanks', 'secret-person');
  for (const user of [undefined, 'ana', 'author']) {
    const answer = await read('one', user);
    assert.ok(!answer.text.includes('secret-person') && !/user_id|created_at/.test(answer.text));
    assert.equal(answer.headers.get('cache-control'), 'private, no-store');
  }
});

test('a whole feed page costs one query for reactions and one for access', async t => {
  const { store, add, read } = await site(t);
  const ids = Array.from({ length: 24 }, (_, at) => `s${at}`);
  for (const id of ids) add(id);
  assert.equal(Object.keys((await read(ids.join())).body.reactions).length, 24);
  assert.deepEqual(store.calls, { access: 1, reactions: 1 });
});

test('reactions have a limit for each account', async t => {
  const { add, react } = await site(t);
  add('one');
  const statuses = [];
  for (let at = 0; at < 121; at++) statuses.push((await react('one', 'thanks', 'ana', at % 2 ? 'DELETE' : 'PUT')).status);
  assert.deepEqual([statuses.filter(status => status === 204).length, statuses.at(-1)], [120, 429]);
  assert.equal((await react('one', 'thanks', 'ben')).status, 204, 'other people are not affected');
});

test('reactions do not use up the limit for saving stories', async t => {
  let general = 0;
  const store = withReactions(), { base, server } = await serverFor(store, { routeOptions: { rateLimit: (_req, _res, next) => { general++; next(); } } });
  t.after(() => new Promise(resolve => server.close(resolve)));
  store.rows.set('one', { ...storyRow('one', 'author', 'shared', 'public'), access: 'Public', moderation_status: 'approved' });
  assert.equal((await fetch(`${base}/api/stories/one/reactions/thanks`, { method: 'PUT', headers: auth('ana') })).status, 204);
  assert.equal(general, 0);
});

test('without the table, or with the database down, reactions are off and stories still open', async t => {
  const { store, add, call, read, react } = await site(t);
  add('one');
  const off = { available: false, reactions: {} };
  Object.assign(store, { listReactions: async () => null, addReaction: async () => false });
  assert.deepEqual((await read('one')).body, off);
  assert.equal((await react('one', 'thanks', 'ana')).status, 503);
  assert.equal((await call('GET', '/api/stories/one')).status, 200);
  for (const method of ['listReactions', 'addReaction', 'listAccess']) store[method] = async () => { throw new Error('storage-unavailable'); };
  const down = await read('one');
  assert.deepEqual([down.status, down.body], [200, off]);
  assert.equal((await react('one', 'thanks', 'ana')).status, 503);
  assert.equal((await call('GET', '/api/stories/one')).status, 200);
  assert.equal((await call('GET', '/api/stories')).status, 200);
});

// A PostgREST stand-in that records each query and answers from a function.
function fakeClient(answer) {
  const queries = [];
  const from = table => {
    const query = { table, steps: [] }; queries.push(query);
    const chain = new Proxy({}, { get: (_target, name) => name === 'then' ? (resolve, reject) => Promise.resolve(answer(query)).then(resolve, reject) : (...args) => { query.steps.push([name, ...args]); return chain; } });
    return chain;
  };
  return { queries, from, storage: { from: () => ({ remove: async () => ({ error: null }) }) }, auth: { admin: { deleteUser: async id => { queries.push({ deletedUser: id }); return { error: null }; } } } };
}
const supabase = client => createSupabaseStore({ url: 'https://example.supabase.co', secretKey: 'fake', bucket: 'b' }, client);

test('Supabase: counts are complete past 1,000 rows, a missing table is not an error, an outage is', async () => {
  const all = Array.from({ length: 1500 }, (_, at) => ({ post_id: 'one', user_id: `u${at}`, kind: 'thanks' }));
  const client = fakeClient(query => { const [, first, last] = query.steps.find(([name]) => name === 'range'); return { data: all.slice(first, last + 1), error: null }; });
  assert.equal((await supabase(client).listReactions(['one', 'two'])).length, 1500);
  assert.equal(client.queries.length, 2);
  assert.deepEqual(client.queries[0].steps.find(([name]) => name === 'in'), ['in', 'post_id', ['one', 'two']]);
  const missing = supabase(fakeClient(() => ({ data: null, error: { code: 'PGRST205' } })));
  assert.deepEqual([await missing.listReactions(['one']), await missing.addReaction('one', 'u', 'thanks'), await missing.removeReaction('one', 'u', 'thanks')], [null, false, false]);
  const down = supabase(fakeClient(() => ({ data: null, error: { code: '57P01' } })));
  await assert.rejects(down.listReactions(['one']), /storage-unavailable/);
  await assert.rejects(down.addReaction('one', 'u', 'thanks'), /storage-unavailable/);
});

test('Supabase: deleting an account deletes its reactions, with or without the table', async () => {
  for (const error of [null, { code: 'PGRST205' }]) {
    const client = fakeClient(query => query.table === 'reactions' ? { data: null, error } : { data: query.steps[0][0] === 'select' && query.table === 'stories' ? [] : null, error: null });
    assert.equal(await supabase(client).deleteAccount('ana'), true);
    assert.deepEqual(client.queries.find(query => query.table === 'reactions').steps, [['delete'], ['eq', 'user_id', 'ana']]);
    assert.ok(client.queries.some(query => query.deletedUser === 'ana'));
  }
  const sql = fs.readFileSync('supabase/migrations/202611090007_social_layer.sql', 'utf8').split('create table if not exists public.reactions')[1].split(');')[0];
  assert.match(sql, /post_id uuid not null references public\.stories\(id\) on delete cascade/);
  assert.match(sql, /user_id uuid not null references auth\.users\(id\) on delete cascade/);
});

test('file store: deleting a story or an account also removes its reactions', async t => {
  fs.mkdirSync('.test-data', { recursive: true });
  const directory = fs.mkdtempSync(path.join('.test-data', 'reactions-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const store = createFileAccountStore(directory);
  const { id: _id, ...row } = storyRow('x', 'author', 'shared', 'public');
  const first = (await store.create(row)).id, second = (await store.create({ ...row, owner_user_id: 'ben' })).id, both = [first, second];
  for (const id of both) for (const user of ['ana', 'ben', 'ben']) await store.addReaction(id, user, 'thanks');
  assert.equal((await store.listReactions(both)).length, 4, 'the same reaction is stored once');
  assert.deepEqual((await store.listAccess(both)).map(item => item.id).sort(), [...both].sort());
  await store.removeReaction(second, 'ben', 'thanks');
  await store.deleteStory(first, 'author');
  assert.deepEqual((await store.listReactions(both)).map(item => [item.post_id, item.user_id]), [[second, 'ana']]);
  await store.addReaction(second, 'ben', 'learned');
  await store.deleteAccount('ana');
  assert.deepEqual((await store.listReactions(both)).map(item => item.user_id), ['ben']);
  await store.deleteAccount('ben');
  assert.deepEqual(await store.listReactions(both), []);
});
