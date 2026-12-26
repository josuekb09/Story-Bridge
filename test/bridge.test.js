import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { auth, fixtureStore, serverFor, storyRow } from './helpers/account-fixture.js';
import { nebiusTables } from './helpers/nebius-store.js';
import { createAi } from '../server/ai/index.js';
import { createNebius } from '../server/ai/nebius.js';
import { createBridges, fromElsewhere, isQuote, similarity, SIMILARITY_THRESHOLD } from '../server/bridge.js';

// Synthetic: invented stories and a fake Nebius. "warm" stories get one direction, others another.
const KEY = ['not', 'a', 'real', 'key'].join('-');
const env = { AI_PROVIDER: 'nebius', NEBIUS_API_KEY: KEY };
const FROM = 'We shared the warm bread with a stranger.', TO = 'Le voisin a donné son pain warm au voyageur.';
const good = { choice: 1, theme: 'Sharing food', reason: 'Both stories tell of bread given to a stranger.', quoteFrom: 'shared the warm bread', quoteTo: 'a donné son pain warm' };
const vectorOf = text => /warm/i.test(text) ? [1, 0.1, 0] : [0, 0, 1];

function fake(answers = [good], options = {}) {
  const chats = [], embedded = [];
  const fetchImpl = async (url, request) => {
    const body = JSON.parse(request.body);
    if (String(url).endsWith('/embeddings')) { embedded.push(...body.input); return Response.json({ data: body.input.map((text, index) => ({ index, embedding: vectorOf(text) })).reverse(), usage: { prompt_tokens: 5, total_tokens: 5 } }); }
    chats.push(body); const next = answers[Math.min(chats.length - 1, answers.length - 1)];
    return typeof next === 'number' ? new Response('x', { status: next }) : Response.json({ choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(next) } }], usage: { total_tokens: 9 } });
  };
  const ai = createAi({ env: options.env || env, warn: () => {}, nebius: createNebius({ env: options.env || env, fetchImpl, log: () => {} }) });
  return { ai, chats, embedded };
}
const post = (id, text, originalLanguage, extra = {}) => ({ id, text, title: '', originalLanguage, region: '', author: { name: 'Test' }, ...extra });
const quiet = t => { const warn = console.warn; console.warn = () => {}; t.after(() => { console.warn = warn; }); };

test('numbers and rules: similarity, elsewhere, exact quotes, one threshold', () => {
  assert.equal(similarity([1, 0], [2, 0]), 1); assert.equal(similarity([1, 0], [0, 1]), 0); assert.equal(similarity([1], [1, 2]), -1); assert.equal(similarity([0, 0], [1, 0]), -1);
  assert.ok(fromElsewhere(post('a', '', 'English'), post('b', '', 'Français')));
  assert.ok(!fromElsewhere(post('a', '', 'French'), post('b', '', 'Français')), 'two names of one language');
  assert.ok(fromElsewhere(post('a', '', 'English', { region: 'Accra, Ghana' }), post('b', '', 'English', { region: 'Lagos, Nigeria' })));
  assert.ok(!fromElsewhere(post('a', '', 'English', { region: 'Somewhere' }), post('b', '', 'English', { region: 'Lagos, Nigeria' })), 'an unknown country is not a different one');
  assert.ok(isQuote('shared the warm bread', FROM)); assert.ok(!isQuote('shared the Warm bread', FROM)); assert.ok(!isQuote('bread', FROM), 'too short to mean anything');
  assert.match(fs.readFileSync('server/bridge.js', 'utf8'), /NOT YET CALIBRATED[^]{0,300}export const SIMILARITY_THRESHOLD = /);
  assert.ok(SIMILARITY_THRESHOLD > 0 && SIMILARITY_THRESHOLD < 1);
});

test('a bridge is built once, saved and shown with quotes from both stories', async () => {
  const store = nebiusTables(), it = fake(), posts = [post('from', FROM, 'English'), post('to', TO, 'French', { title: 'Le pain' }), post('far', 'Cold rain fell.', 'Zulu'), post('same', 'Another warm story.', 'English')];
  const make = () => createBridges({ ai: it.ai, store, publicPosts: async () => posts });
  const bridges = make(), [first] = await Promise.all([bridges.bridgeFor('from'), bridges.bridgeFor('from')]);
  assert.equal(first.match.id, 'to'); assert.equal(first.match.quoteTo, 'a donné son pain warm');
  assert.equal(it.chats.length, 1, 'two visitors at once are paid for once');
  assert.doesNotMatch(it.chats[0].messages[1].content, /Cold rain|Another warm/, 'far texts and the same language are not candidates');
  assert.equal(it.embedded.length, 4);
  assert.equal((await make().bridgeFor('from')).match.id, 'to');
  assert.deepEqual([it.chats.length, it.embedded.length], [1, 4], 'a restarted server uses the saved rows');
  posts[0] = post('from', `${FROM} Then we slept.`, 'English');
  await make().bridgeFor('from');
  assert.deepEqual([it.chats.length, it.embedded.length], [2, 5], 'an edited story is compared again');
});

test('a quote that is not exact gets one retry, then no bridge', async () => {
  const posts = [post('from', FROM, 'English'), post('to', TO, 'French')], bad = { ...good, quoteTo: 'gave his warm bread' };
  const fixed = fake([bad, good]);
  assert.equal((await createBridges({ ai: fixed.ai, store: nebiusTables(), publicPosts: async () => posts }).bridgeFor('from')).match.id, 'to');
  assert.equal(fixed.chats.length, 2);
  const never = fake([bad]), store = nebiusTables(); let now = Date.now();
  const bridges = createBridges({ ai: never.ai, store, publicPosts: async () => posts, clock: () => now });
  assert.equal((await bridges.bridgeFor('from')).match, null);
  assert.equal((await bridges.bridgeFor('from')).match, null);
  assert.equal(never.chats.length, 2, 'no match is remembered');
  assert.equal(store.nebius.bridges.get('from').to_id, null);
  now += 8 * 24 * 60 * 60_000;
  await bridges.bridgeFor('from');
  assert.equal(never.chats.length, 4, 'and looked for again after a week');
  for (const answer of [{ ...good, choice: 0 }, { ...good, choice: 9 }]) { const it = fake([answer]); assert.equal((await createBridges({ ai: it.ai, store: nebiusTables(), publicPosts: async () => posts }).bridgeFor('from')).match, null); assert.equal(it.chats.length, 1); }
});

test('a story published later can become the match of one that had none', async () => {
  const it = fake([{ ...good, choice: 0 }, good]), store = nebiusTables(), posts = [post('from', FROM, 'English')];
  const bridges = createBridges({ ai: it.ai, store, publicPosts: async () => posts });
  assert.equal((await bridges.bridgeFor('from')).match, null);
  assert.deepEqual([it.chats.length, store.nebius.bridges.size], [0, 0], 'no candidates costs nothing and is not saved');
  posts.push(post('cool', 'Une autre histoire warm.', 'Swahili'));
  assert.equal((await bridges.bridgeFor('from')).match, null);
  await bridges.bridgeFor('from'); assert.equal(it.chats.length, 1, 'the same candidates are not asked about twice');
  posts.splice(1, 1, post('to', TO, 'French'));
  assert.equal((await bridges.bridgeFor('from')).match.id, 'to');
});

test('nothing close means no bridge and no question to the model', async () => {
  const it = fake(), posts = [post('from', FROM, 'English'), post('far', 'La pluie froide.', 'French')];
  assert.equal((await createBridges({ ai: it.ai, store: nebiusTables(), publicPosts: async () => posts }).bridgeFor('from')).match, null);
  assert.equal(it.chats.length, 0);
});

test('a bridge disappears as soon as the other story is no longer public', async () => {
  const it = fake(), store = nebiusTables(); let posts = [post('from', FROM, 'English'), post('to', TO, 'French')];
  const bridges = createBridges({ ai: it.ai, store, publicPosts: async () => posts });
  assert.ok((await bridges.bridgeFor('from')).match);
  posts = [posts[0]];
  assert.equal((await bridges.bridgeFor('from')).match, null);
});

test('a failure, a missing table, legacy mode or an outage all mean "no bridge", without spending', async t => {
  quiet(t);
  const posts = [post('from', FROM, 'English'), post('to', TO, 'French')], ask = async (it, store, publicPosts = async () => posts) => (await createBridges({ ai: it.ai, store, publicPosts }).bridgeFor('from')).match;
  const failing = fake([500]), store = nebiusTables(), bridges = createBridges({ ai: failing.ai, store, publicPosts: async () => posts });
  assert.equal((await bridges.bridgeFor('from')).match, null); await bridges.bridgeFor('from');
  assert.equal(failing.chats.length, 1, 'a failure is not repeated at once');
  assert.equal(store.nebius.bridges.size, 0, 'and not saved as "no match"');
  const before = fake(), old = nebiusTables(); old.listEmbeddings = async () => null; old.getBridge = async () => null;
  assert.equal(await ask(before, old), null); assert.equal(before.embedded.length, 0);
  const off = fake([good], { env: {} }); assert.equal(await ask(off, nebiusTables()), null); assert.equal(off.embedded.length, 0);
  assert.equal(await ask(fake(), nebiusTables(), async () => { throw new Error('down'); }), null);
});

test('building bridges cannot use up the day', async () => {
  const it = fake([{ ...good, choice: 0 }]), store = nebiusTables(), posts = Array.from({ length: 120 }, (_, index) => post(`p${index}`, `A warm story ${index}.`, index % 2 ? 'English' : 'French'));
  const bridges = createBridges({ ai: it.ai, store, publicPosts: async () => posts });
  for (const { id } of posts) await bridges.bridgeFor(id);
  assert.equal(it.chats.length, 100);
});

async function site(t, options) {
  const store = nebiusTables(fixtureStore()), it = fake([good], options);
  const add = (id, text, language, changes = {}) => store.rows.set(id, { ...storyRow(id, 'author', 'shared', 'public'), text, original_language: language, title: '', access: 'Public', moderation_status: 'approved', ...changes });
  const { base, server } = await serverFor(store, { objectAdminId: 'admin', routeOptions: { ai: it.ai } });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const call = async (method, path, body, user) => { const response = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(user ? auth(user) : {}) }, body: body && JSON.stringify(body) }); return { status: response.status, body: await response.json().catch(() => null) }; };
  return { store, add, call, ...it };
}

test('private, members-only, pending and restricted stories never reach Nebius, by either way in', async t => {
  const { OBJECT_IDS } = await import('../src/object-records.js');
  const { store, add, call, embedded, chats } = await site(t);
  store.listObjectAccess = async () => [{ id: OBJECT_IDS[0], access: 'Community only' }];
  add('from', FROM, 'English'); add('to', TO, 'French');
  const secret = ['draft', 'members', 'pending', 'object', 'withdrawn'];
  add('draft', 'SECRET warm draft', 'Zulu', { status: 'draft', visibility: 'private' }); add('members', 'SECRET warm members', 'Zulu', { access: 'Community only' });
  add('pending', 'SECRET warm pending', 'Zulu', { moderation_status: 'pending_review' }); add('object', 'SECRET warm object', 'Zulu', { object_id: OBJECT_IDS[0] }); add('withdrawn', 'SECRET warm withdrawn', 'Zulu', { status: 'withdrawn', visibility: 'private' });
  assert.equal((await call('GET', '/api/stories/from/bridge')).body.match.id, 'to');
  for (const id of secret) for (const user of [undefined, 'author', 'admin']) assert.equal((await call('GET', `/api/stories/${id}/bridge`, undefined, user)).body.match, null, id);
  assert.deepEqual((await call('POST', '/api/search/meaning', { q: 'warm bread' })).body.results.map(item => item.id).sort(), ['from', 'to']);
  assert.doesNotMatch(JSON.stringify([embedded, chats]), /SECRET/);
});

test('only an administrator can hide a bridge, and hiding survives a new version', async t => {
  const { store, add, call } = await site(t);
  add('from', FROM, 'English'); add('to', TO, 'French');
  const shown = await call('GET', '/api/stories/from/bridge', undefined, 'admin');
  assert.deepEqual([!!shown.body.match, shown.body.canHide], [true, true]);
  assert.equal((await call('GET', '/api/stories/from/bridge')).body.canHide, undefined);
  const url = '/api/admin/stories/from/bridge';
  assert.equal((await call('POST', url, { hidden: true })).status, 401);
  assert.equal((await call('POST', url, { hidden: true }, 'author')).status, 403);
  assert.equal((await call('POST', url, { hidden: 'yes' }, 'admin')).status, 400);
  assert.equal((await call('POST', url, { hidden: true }, 'admin')).status, 200);
  assert.deepEqual((await call('GET', '/api/stories/from/bridge')).body, { match: null });
  assert.deepEqual((await call('GET', '/api/stories/from/bridge', undefined, 'admin')).body, { match: null, canHide: true, hidden: true });
  store.rows.get('from').text = `${FROM} More.`;
  assert.equal((await call('GET', '/api/stories/from/bridge')).body.match, null);
  await call('POST', url, { hidden: false }, 'admin');
  assert.equal((await call('GET', '/api/stories/from/bridge')).body.match.id, 'to');
});

test('search by meaning: checked input, a limit, and off without Nebius', async t => {
  const { add, call, embedded } = await site(t);
  add('from', FROM, 'English');
  for (const body of [{}, { q: ' ' }, { q: 'a'.repeat(201) }, { q: ['x'] }]) assert.equal((await call('POST', '/api/search/meaning', body)).status, 400);
  assert.equal(embedded.length, 0);
  let last; for (let index = 0; index < 17; index++) last = await call('POST', '/api/search/meaning', { q: 'warm' });
  assert.equal(last.status, 429);
  const off = await site(t, { env: {} });
  assert.equal((await off.call('POST', '/api/search/meaning', { q: 'warm' })).status, 503);
  assert.equal(off.embedded.length, 0);
});
