import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { auth, fixtureStore, serverFor, storyRow } from './helpers/account-fixture.js';
import { nebiusTables } from './helpers/nebius-store.js';
import { createTokenBudget, dailyTokenBudget } from '../server/ai/budget.js';
import { createAi } from '../server/ai/index.js';
import { AppError, createNebius, retryWaitMs } from '../server/ai/nebius.js';
import { createFileAccountStore } from '../server/file-account-store.js';
import { createSupabaseStore } from '../server/supabase-store.js';
import { createStoryTranslator, splitText } from '../server/translate-story.js';
import { languageCode } from '../src/lib/language-code.js';

// Synthetic: every provider here is a fake and no request leaves this machine.
const KEY = ['not', 'a', 'real', 'key'].join('-');
const MODEL = 'Qwen/Qwen3-30B-A3B-Instruct-2507';
const nebiusEnv = { AI_PROVIDER: 'nebius', NEBIUS_API_KEY: KEY };
const reply = (value, extra = {}) => Response.json({ choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(value) } }], usage: { prompt_tokens: 40, completion_tokens: 10, total_tokens: 50 }, ...extra });
const code = expected => error => error instanceof AppError && error.code === expected;
const messages = [{ role: 'user', content: 'Synthetic story.' }];
const schema = { name: 'translation', schema: { type: 'object', properties: { translation: { type: 'string' } }, required: ['translation'], additionalProperties: false } };
const quiet = { log: () => {} };

// A fake Nebius that answers "[target] original text", and counts what it was asked.
function fakeAi({ env = nebiusEnv, fetchImpl } = {}) {
  const sent = [];
  const nebius = createNebius({ env, ...quiet, fetchImpl: fetchImpl || (async (_url, options) => {
    const body = JSON.parse(options.body), user = body.messages.at(-1).content;
    sent.push(user);
    return reply({ translation: `[${/Target language: (.+)/.exec(user)[1]}] ${user.split('Original story:\n')[1]}` });
  }) });
  return { ai: createAi({ env, nebius }), sent, nebius };
}
async function site(t, options = {}) {
  const store = nebiusTables(fixtureStore());
  const fake = fakeAi(options);
  const { base, server } = await serverFor(store, { routeOptions: { ai: fake.ai, ...options.routeOptions } });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const read = async (body, user) => {
    const response = await fetch(`${base}/api/read-translate`, { method: 'POST', headers: { 'content-type': 'application/json', ...(user ? auth(user) : {}) }, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json().catch(() => null) };
  };
  const add = (id, changes = {}) => { const row = { ...storyRow(id, 'author', 'shared', 'public'), original_language: 'English', text: 'Synthetic story text.', title: 'Synthetic title', access: 'Public', moderation_status: 'approved', ...changes }; store.rows.set(id, row); return row; };
  return { store, base, read, add, ...fake };
}

test('a reader gets a public story translated once, and the row says which model wrote it', async t => {
  const { store, read, add, sent } = await site(t);
  add('public-1');
  const first = await read({ storyId: 'public-1', target: 'fr' });
  assert.deepEqual(first, { status: 200, body: { translation: '[French] Synthetic story text.', provider: 'nebius', model: MODEL, detected: '' } });
  assert.deepEqual((await read({ storyId: 'public-1', field: 'text', target: 'fr' })).body, first.body);
  assert.equal(sent.length, 1, 'the second reader does not cost anything');
  const row = store.nebius.translations.get('public-1|text|fr');
  assert.equal(row.model, MODEL);
  assert.match(row.source_hash, /^[a-f0-9]{64}$/);
});

test('free text is refused, with or without a story id, and nothing is sent', async t => {
  const { read, add, sent } = await site(t);
  add('public-1');
  for (const body of [{ text: 'Translate my homework.', target: 'fr' }, { text: 'x', source: 'en', target: 'fr' }, { storyId: 'public-1', text: 'Something else.', target: 'fr' }, { storyId: '../public-1', target: 'fr' }, { storyId: ['public-1'], target: 'fr' }, {}]) assert.equal((await read(body)).status, 400, JSON.stringify(body));
  assert.equal((await read({ storyId: 'public-1', field: 'owner_user_id', target: 'fr' })).status, 400);
  assert.equal((await read({ storyId: 'public-1', field: 'translation', target: 'fr' })).status, 400, 'there is no author translation');
  assert.equal((await read({ storyId: 'public-1', target: 'xx' })).status, 400);
  assert.equal((await read({ storyId: 'missing', target: 'fr' })).status, 404);
  assert.equal(sent.length, 0);
});

test('a stranger cannot translate a private, pending, withdrawn or members-only story', async t => {
  const { read, add, sent } = await site(t);
  add('draft', { status: 'draft', visibility: 'private' });
  add('approved-private', { status: 'shared', visibility: 'private' });
  add('withdrawn', { status: 'withdrawn', visibility: 'private' });
  add('pending', { moderation_status: 'pending_review' });
  add('members', { access: 'Community only' });
  add('restricted-object', { object_id: 'object-1' });
  for (const id of ['draft', 'approved-private', 'withdrawn', 'pending']) {
    assert.equal((await read({ storyId: id, target: 'fr' })).status, 404, `${id}, signed out`);
    assert.equal((await read({ storyId: id, target: 'fr' }, 'someone-else')).status, 404, `${id}, another member`);
  }
  assert.equal((await read({ storyId: 'members', target: 'fr' })).status, 404);
  assert.equal(sent.length, 0, 'nothing was sent to any provider');
  assert.equal((await read({ storyId: 'members', target: 'fr' }, 'someone-else')).status, 200, 'a signed-in member may');
  assert.equal((await read({ storyId: 'draft', target: 'fr' }, 'author')).status, 200, 'the author may');
  assert.equal((await read({ storyId: 'draft', target: 'fr' })).status, 404, 'a saved translation is not a way in');
});

test('translating your own drafts has a limit for each account; public stories do not count', async t => {
  const { read, add, sent } = await site(t);
  add('public-1'); add('draft', { status: 'draft', visibility: 'private' });
  await read({ storyId: 'public-1', target: 'fr' }, 'author');
  const statuses = [];
  for (let index = 0; index < 31; index++) statuses.push((await read({ storyId: 'draft', target: 'fr' }, 'author')).status);
  assert.deepEqual([statuses.filter(status => status === 200).length, statuses.at(-1)], [30, 429]);
  assert.equal((await read({ storyId: 'public-1', target: 'fr' }, 'author')).status, 200);
  assert.equal(sent.length, 2);
});

test('a story tied to a members-only object follows that object', async t => {
  const { OBJECT_IDS } = await import('../src/object-records.js');
  const { store, read, add } = await site(t);
  add('object-story', { object_id: OBJECT_IDS[0] });
  store.listObjectAccess = async () => [{ id: OBJECT_IDS[0], access: 'Community only' }];
  assert.equal((await read({ storyId: 'object-story', target: 'fr' })).status, 404);
  assert.equal((await read({ storyId: 'object-story', target: 'fr' }, 'someone-else')).status, 200);
  store.listObjectAccess = async () => { throw new Error('down'); };
  assert.equal((await read({ storyId: 'object-story', target: 'fr' })).status, 503, 'unknown access fails closed');
});

test('the author\'s own translation is a separate text with its own language', async t => {
  const { read, add, sent, store } = await site(t);
  add('both', { translation: 'Texte de l’auteur.', translation_language: 'French' });
  assert.equal((await read({ storyId: 'both', field: 'translation', target: 'es' })).body.translation, '[Spanish] Texte de l’auteur.');
  assert.equal((await read({ storyId: 'both', field: 'text', target: 'es' })).body.translation, '[Spanish] Synthetic story text.');
  assert.match(sent[0], /Original language: French/);
  assert.deepEqual([...store.nebius.translations.keys()].sort(), ['both|text|es', 'both|translation|es']);
  assert.equal((await read({ storyId: 'both', field: 'translation', target: 'fr' })).body.provider, 'none');
});

test('a saved row is made again when the source text or title changes', async t => {
  const { store, add, read, sent } = await site(t);
  const row = add('edited');
  await read({ storyId: 'edited', target: 'fr' });
  const before = store.nebius.translations.get('edited|text|fr').source_hash;
  row.text = 'The author changed the story.';
  assert.equal((await read({ storyId: 'edited', target: 'fr' })).body.translation, '[French] The author changed the story.');
  assert.notEqual(store.nebius.translations.get('edited|text|fr').source_hash, before);
  row.title = 'New title';
  await read({ storyId: 'edited', target: 'fr' });
  assert.equal(sent.length, 3);
  // A fresh server has nothing in memory and trusts only a row whose hash still matches.
  const other = fakeAi();
  const translate = createStoryTranslator({ ai: other.ai, store });
  const story = { id: 'edited', title: 'New title', originalLanguage: 'English', text: 'The author changed the story.' };
  await translate({ story, field: 'text', target: 'fr' });
  assert.equal(other.sent.length, 0);
  store.nebius.translations.get('edited|text|fr').source_hash = 'stale';
  await createStoryTranslator({ ai: other.ai, store })({ story, field: 'text', target: 'fr' });
  assert.equal(other.sent.length, 1);
});

test('when the day\'s budget is spent the reader is told so, nothing is sent, and the story still opens', async t => {
  const { store, read, add, base, sent } = await site(t, { env: { ...nebiusEnv, NEBIUS_DAILY_TOKEN_BUDGET: '0' } });
  add('public-1');
  assert.deepEqual(await read({ storyId: 'public-1', target: 'fr' }), { status: 503, body: { error: 'Translation has reached its limit for today. Please try again tomorrow.', code: 'AI_BUDGET_SPENT' } });
  assert.equal((await fetch(`${base}/api/stories/public-1`)).status, 200);
  assert.equal(store.nebius.translations.size, 0); assert.equal(sent.length, 0);
});

test('after a restart a saved translation comes from the database and is not paid for again', async t => {
  const { store, read, add, sent } = await site(t);
  const row = add('public-1');
  assert.equal((await read({ storyId: 'public-1', target: 'fr' })).status, 200);
  assert.equal(sent.length, 1);
  // A new translator has an empty memory, as after the server restarts. Nebius works and would answer.
  const restarted = fakeAi(), translate = createStoryTranslator({ ai: restarted.ai, store });
  const story = { id: 'public-1', title: row.title, originalLanguage: row.original_language, text: row.text };
  assert.equal((await translate({ story, field: 'text', target: 'fr' })).translation, '[French] Synthetic story text.');
  assert.equal(restarted.sent.length, 0, 'nothing is sent to Nebius');
});

test('two readers asking at the same moment are paid for once', async t => {
  const { read, add, sent } = await site(t);
  add('busy');
  const answers = await Promise.all([1, 2, 3].map(() => read({ storyId: 'busy', target: 'fr' })));
  assert.ok(answers.every(item => item.status === 200));
  assert.equal(sent.length, 1);
});

test('without an answer from Nebius the reader gets a plain message, and the story still opens', async t => {
  const failed = { status: 502, body: { error: 'Translation is not available right now.' } };
  for (const options of [{ env: {} }, { env: { ...nebiusEnv, AI_PROVIDER: 'off' } }, { fetchImpl: async () => new Response('x', { status: 500 }) }]) {
    const { store, read, add, base, sent } = await site(t, options);
    add('public-1');
    assert.deepEqual(await read({ storyId: 'public-1', target: 'fr' }), failed);
    assert.equal((await fetch(`${base}/api/stories/public-1`)).status, 200);
    assert.equal(store.nebius.translations.size, 0); assert.equal(sent.length, 0);
  }
});

test('a saved translation is still shown when Nebius is down, but not for a story that has changed', async t => {
  const { store, read, add } = await site(t);
  const row = add('public-1'); await read({ storyId: 'public-1', target: 'fr' });
  const down = createStoryTranslator({ ai: fakeAi({ env: {} }).ai, store }), story = { id: 'public-1', title: row.title, originalLanguage: row.original_language, text: row.text };
  assert.equal((await down({ story, field: 'text', target: 'fr' })).translation, '[French] Synthetic story text.');
  await assert.rejects(down({ story: { ...story, text: 'The author removed a sentence.' }, field: 'text', target: 'fr' }), code('AI_OFF'));
});

test('reading works before the migration and when saving fails', async t => {
  const { store, read, add, sent } = await site(t);
  add('public-1');
  store.getStoryTranslation = async () => { throw new Error('storage-unavailable'); };
  store.saveStoryTranslation = async () => { throw new Error('storage-unavailable'); };
  const warn = console.warn; console.warn = () => {}; t.after(() => { console.warn = warn; });
  assert.equal((await read({ storyId: 'public-1', target: 'fr' })).status, 200);
  assert.equal((await read({ storyId: 'public-1', target: 'fr' })).status, 200);
  assert.equal(sent.length, 1, 'remembered in memory');
  const query = result => { const chain = new Proxy(() => chain, { get: (_target, key) => key === 'then' ? resolve => resolve(result) : () => chain }); return chain; };
  const missing = createSupabaseStore({ url: 'https://example.supabase.co', secretKey: 'fake', bucket: 'b' }, { from: () => query({ data: null, error: { code: 'PGRST205' } }) });
  assert.equal(await missing.getStoryTranslation('a', 'text', 'fr'), null);
  assert.equal(await missing.saveStoryTranslation({ story_id: 'a' }), false);
  assert.deepEqual(await missing.listKeeps(['a']), []);
  assert.equal(await missing.replaceKeeps('a', []), false);
  assert.equal(await missing.listEmbeddings(), null);
  assert.equal(await missing.saveEmbedding({}), false);
  assert.equal(await missing.getBridge('a'), null);
  assert.equal(await missing.saveBridge({}), false);
  assert.equal(await missing.setBridgeHidden('a', true), false);
  const down = createSupabaseStore({ url: 'https://example.supabase.co', secretKey: 'fake', bucket: 'b' }, { from: () => query({ data: null, error: { code: '57P01' } }) });
  await assert.rejects(down.listKeeps(['a']), /storage-unavailable/, 'an outage is not mistaken for a missing table');
});

test('during an outage only stories in the saved public feed can be translated', async t => {
  const saved = { id: 'saved-public', title: 'Saved', originalLanguage: 'English', text: 'Saved public story.' };
  const snapshot = { get: () => null, save: () => {}, find: id => id === saved.id ? saved : null };
  const { store, base } = await site(t, { routeOptions: { snapshot } });
  store.get = async () => { throw new Error('storage-unavailable'); };
  const ask = id => fetch(`${base}/api/read-translate`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ storyId: id, target: 'fr' }) });
  assert.equal((await ask('unknown')).status, 503);
  assert.equal((await (await ask('saved-public')).json()).translation, '[French] Saved public story.');
});

test('the file store keeps the same tables and deletes them with the story', async t => {
  fs.mkdirSync('.test-data', { recursive: true });
  const directory = fs.mkdtempSync(path.join('.test-data', 'nebius-tables-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const store = createFileAccountStore(directory);
  const one = await store.create({ owner_user_id: 'a' }), two = await store.create({ owner_user_id: 'b' });
  await store.saveStoryTranslation({ story_id: one.id, field: 'text', target: 'fr', source_hash: '1', translation: 'x' });
  await store.saveStoryTranslation({ story_id: one.id, field: 'text', target: 'fr', source_hash: '2', translation: 'y' });
  await store.saveStoryTranslation({ story_id: one.id, field: 'translation', target: 'fr', source_hash: '3', translation: 'z' });
  assert.equal((await store.getStoryTranslation(one.id, 'text', 'fr')).source_hash, '2');
  assert.equal((await store.getStoryTranslation(one.id, 'translation', 'fr')).source_hash, '3');
  await store.replaceKeeps(one.id, [{ term: 'b', kind: 'other', note: '' }, { term: 'a', kind: 'food', note: 'n' }]);
  await store.replaceKeeps(one.id, [{ term: 'a', kind: 'food', note: 'new' }]);
  assert.deepEqual((await store.listKeeps([one.id, two.id])).map(row => [row.term, row.note]), [['a', 'new']]);
  await store.saveEmbedding({ story_id: one.id, vector: [1, 2] });
  await store.saveBridge({ from_id: two.id, to_id: one.id, reason: 'r' });
  assert.equal(await store.setBridgeHidden(two.id, true), true);
  await store.saveBridge({ from_id: two.id, to_id: one.id, reason: 'new', hidden: false });
  assert.deepEqual([(await store.getBridge(two.id)).hidden, (await store.getBridge(two.id)).reason], [true, 'new']);
  assert.equal(await store.deleteStory(one.id, 'a'), true);
  assert.equal(await store.getStoryTranslation(one.id, 'text', 'fr'), null);
  assert.deepEqual([await store.listKeeps([one.id]), await store.listEmbeddings(), await store.getBridge(two.id)], [[], [], null]);
});

test('the file store can save while other requests are reading', async t => {
  fs.mkdirSync('.test-data', { recursive: true });
  const directory = fs.mkdtempSync(path.join('.test-data', 'store-race-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const store = createFileAccountStore(directory);
  await store.create({ owner_user_id: 'a' });
  let stop = false;
  const readers = Array.from({ length: 4 }, async () => { while (!stop) await store.listPublic(); });
  try { for (let index = 0; index < 20; index++) await store.create({ owner_user_id: 'a' }); }
  finally { stop = true; await Promise.all(readers); }
  assert.equal((await store.listMine('a')).length, 21);
});

test('long text is split at paragraphs and nothing is lost', async t => {
  const long = Array.from({ length: 60 }, (_, index) => `Paragraph ${index} ${'word '.repeat(30)}end.`).join('\n\n');
  const parts = splitText(long);
  assert.ok(parts.length > 1 && parts.every(part => part.length <= 5000));
  assert.equal(parts.join(''), long);
  assert.equal(splitText('x'.repeat(12_000)).join('').length, 12_000);
  assert.equal(splitText('😀'.repeat(4001), 5001).join(''), '😀'.repeat(4001));
  assert.ok(splitText('😀'.repeat(4001), 5001).every(part => !/^[\uDC00-\uDFFF]/.test(part)));
  const { read, add, sent } = await site(t);
  add('long', { text: long });
  const answer = (await read({ storyId: 'long', target: 'fr' })).body.translation;
  assert.equal(sent.length, parts.length);
  assert.equal(answer.replaceAll('[French] ', ''), long);
});

test('a language outside our list is passed to the model by the author\'s own name for it', async t => {
  const { read, add, sent } = await site(t);
  add('other', { original_language: 'Tetela' });
  await read({ storyId: 'other', target: 'fr' });
  assert.match(sent[0], /Original language: Tetela\n/);
  assert.deepEqual([languageCode('isiZulu'), languageCode('Zulu'), languageCode('Français'), languageCode('Tetela'), languageCode('')], ['zu', 'zu', 'fr', '', '']);
});

test('the daily budget stops calls before they are sent, counts what was used and resets at midnight UTC', async () => {
  assert.equal(dailyTokenBudget({}), 300_000);
  assert.equal(dailyTokenBudget({ NEBIUS_DAILY_TOKEN_BUDGET: '20000' }), 20_000);
  assert.equal(dailyTokenBudget({ NEBIUS_DAILY_TOKEN_BUDGET: 'lots' }), 300_000);
  let now = Date.parse('2026-12-27T23:59:00Z'), calls = 0;
  const env = { NEBIUS_API_KEY: KEY, NEBIUS_DAILY_TOKEN_BUDGET: '8100' };
  const budget = createTokenBudget({ env, clock: () => now });
  const nebius = createNebius({ env, budget, ...quiet, fetchImpl: async () => { calls++; return reply({ translation: 'x' }, { usage: { total_tokens: 200 } }); } });
  await nebius.complete({ task: 'translate', messages, schema });
  assert.equal(budget.usage().used, 200);
  await assert.rejects(nebius.complete({ task: 'translate', messages, schema }), code('AI_BUDGET_SPENT'));
  assert.equal(calls, 1);
  now += 2 * 60_000;
  await nebius.complete({ task: 'translate', messages, schema });
  assert.deepEqual([calls, budget.usage().used, budget.usage().day], [2, 200, '2026-12-28']);
});

test('calls made together cannot pass the budget together', async () => {
  let calls = 0;
  const env = { NEBIUS_API_KEY: KEY, NEBIUS_DAILY_TOKEN_BUDGET: '17000' };
  const nebius = createNebius({ env, ...quiet, fetchImpl: async () => { calls++; return reply({ translation: 'x' }); } });
  const results = await Promise.allSettled(Array.from({ length: 5 }, () => nebius.complete({ task: 'translate', messages, schema })));
  assert.equal(calls, 2);
  assert.equal(results.filter(item => item.reason?.code === 'AI_BUDGET_SPENT').length, 3);
});

test('a refused call costs nothing, an uncertain one is counted', async () => {
  const run = async status => { const nebius = createNebius({ env: { NEBIUS_API_KEY: KEY }, ...quiet, fetchImpl: async () => new Response('x', { status }) }); await nebius.complete({ task: 'translate', messages, schema }).catch(() => {}); return nebius.usage().used; };
  assert.equal(await run(429), 0);
  assert.equal(await run(401), 0);
  assert.ok(await run(500) > 0);
});

test('one retry when Nebius names a wait of at most ten seconds, and never more', async () => {
  const attempt = async (headers, then = () => reply({ translation: 'ok' })) => {
    let calls = 0; const waits = [];
    const nebius = createNebius({ env: { NEBIUS_API_KEY: KEY }, ...quiet, wait: async ms => { waits.push(ms); }, fetchImpl: async () => ++calls === 1 ? new Response('x', { status: 429, headers }) : then() });
    const result = await nebius.complete({ task: 'translate', messages, schema }).catch(error => error.code);
    return { calls, waits, result };
  };
  assert.deepEqual(await attempt({ 'retry-after': '3' }), { calls: 2, waits: [3000], result: { translation: 'ok' } });
  assert.deepEqual(await attempt({ 'retry-after': '11' }), { calls: 1, waits: [], result: 'AI_RATE_LIMITED' });
  assert.deepEqual(await attempt({}), { calls: 1, waits: [], result: 'AI_RATE_LIMITED' });
  assert.deepEqual(await attempt({ 'retry-after': '1' }, () => new Response('x', { status: 429, headers: { 'retry-after': '1' } })), { calls: 2, waits: [1000], result: 'AI_RATE_LIMITED' });
  const now = Date.parse('2026-12-27T10:00:00Z');
  const dated = value => ({ status: 429, headers: new Headers({ 'retry-after': value }) });
  assert.equal(retryWaitMs(dated('Sun, 27 Dec 2026 10:00:05 GMT'), now), 5000);
  assert.equal(retryWaitMs(dated('nonsense'), now), null);
  assert.equal(retryWaitMs({ status: 500, headers: new Headers({ 'retry-after': '1' }) }, now), null);
});

test('the usage line has counts and no story text or key', async () => {
  const lines = [];
  const nebius = createNebius({ env: { NEBIUS_API_KEY: KEY }, log: line => lines.push(line), fetchImpl: async () => reply({ translation: 'Secret answer' }) });
  await nebius.complete({ task: 'translate', messages: [{ role: 'user', content: 'Secret story' }], schema });
  const { ms, ...line } = JSON.parse(lines[0]);
  assert.deepEqual(line, { event: 'nebius_call', task: 'translate', model: MODEL, status: 'ok', tokensIn: 40, tokensOut: 10 });
  assert.equal(typeof ms, 'number');
  assert.doesNotMatch(lines.join(), /Secret|not-a-real-key/);
});

test('the browser names a story and never posts its text to our server', () => {
  const source = fs.readFileSync('src/components/ReadInMyLanguage.jsx', 'utf8');
  assert.match(source, /body: JSON\.stringify\(\{ storyId, field, target \}\)/);
  for (const page of ['FeedPage', 'StoryDetailPage']) assert.doesNotMatch(fs.readFileSync(`src/pages/${page}.jsx`, 'utf8'), /<ReadInMyLanguage text=/);
});
