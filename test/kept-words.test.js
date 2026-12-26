import test from 'node:test';
import assert from 'node:assert/strict';
import { auth, fixtureStore, serverFor, storyRow } from './helpers/account-fixture.js';
import { nebiusTables } from './helpers/nebius-store.js';
import { createAi, createDraftTranslation } from '../server/ai/index.js';
import { translateLocked } from '../server/ai/locked.js';
import { createNebius } from '../server/ai/nebius.js';
import { cleanSuggestions, KEEP_PROMPT, safeQuestion } from '../server/keeps.js';
import { createStoryTranslator, sourceHash } from '../server/translate-story.js';
import { checkKept, findTerm, validateKeeps } from '../src/lib/keeps.js';

// Synthetic words only: "zorali", "Mirefu" and the rest are invented for these tests.
const KEY = ['not', 'a', 'real', 'key'].join('-');
const env = { AI_PROVIDER: 'nebius', NEBIUS_API_KEY: KEY };
const reply = value => Response.json({ choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(value) } }], usage: { prompt_tokens: 5, completion_tokens: 5, total_tokens: 10 } });
const TEXT = 'We brought zorali to Mirefu.';
const legacyDown = { translate: async () => { throw new Error('legacy was called'); }, draft: async () => { throw new Error('legacy was called'); } };

function fake(answers, options = {}) {
  const sent = [];
  const fetchImpl = async (_url, request) => { const body = JSON.parse(request.body); sent.push(body); const next = answers[Math.min(sent.length - 1, answers.length - 1)]; return typeof next === 'number' ? new Response('x', { status: next }) : reply(next); };
  const ai = createAi({ env: options.env || env, legacy: options.legacy || legacyDown, warn: () => {}, nebius: createNebius({ env: options.env || env, fetchImpl, log: () => {} }) });
  return { ai, sent, lastUser: () => sent.at(-1).messages.at(-1).content };
}
async function site(t, answers, options) {
  const store = nebiusTables(fixtureStore()), it = fake(answers, options);
  const { base, server } = await serverFor(store, { routeOptions: { ai: it.ai } });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const call = async (method, path, body, user) => { const form = body instanceof FormData; const response = await fetch(base + path, { method, headers: { ...(form ? {} : { 'content-type': 'application/json' }), ...(user ? auth(user) : {}) }, body: form ? body : body && JSON.stringify(body) }); return { status: response.status, body: await response.json().catch(() => null) }; };
  const add = (id, changes = {}) => { const row = { ...storyRow(id, 'author'), original_language: 'English', text: TEXT, title: 'T', access: 'Public', moderation_status: 'approved', version_log: [], ...changes }; store.rows.set(id, row); return row; };
  return { store, call, add, ...it };
}

test('a kept word is found in code: capitals, accents and prefixes', () => {
  assert.equal(findTerm('They paid iZorali there.', 'zorali').length, 1, 'a prefix keeps the word');
  assert.equal(findTerm('ZORALI and zorali', 'Zorali').length, 2);
  assert.equal(findTerm('Caf\u0065\u0301', 'caf\u00e9').length, 1, 'composed and decomposed accents match');
  assert.equal(findTerm('cafe', 'caf\u00e9').length, 0, 'a lost accent is a changed word');
  assert.equal(findTerm("n’dolu", "n'dolu").length, 1);
  assert.equal(findTerm('He was brave.', 'Ra').length, 0, 'a short word must stand alone');
  assert.equal(findTerm('Ra rose.', 'Ra').length, 1);
  const text = 'İstanbul zorali'; const [[start, end]] = findTerm(text, 'zorali');
  assert.equal(text.slice(start, end), 'zorali', 'positions stay right after letters that grow in lower case');
  assert.deepEqual(checkKept('Nous avons apporté zorali.', ['zorali', 'Mirefu']), [{ term: 'zorali', ok: true }, { term: 'Mirefu', ok: false }]);
});

test('a list of kept words is checked by the server', () => {
  assert.deepEqual(validateKeeps([{ term: ' zorali ', kind: 'food', note: ' My note ' }, { term: 'zorali' }, { term: 'absent' }, { term: 'Mirefu', kind: 'made-up' }], TEXT), { keeps: [{ term: 'zorali', kind: 'food', note: 'My note' }, { term: 'Mirefu', kind: 'other', note: '' }] });
  for (const bad of ['x', [null], [{ term: 5 }], [{ term: '' }], [{ term: 'a'.repeat(81) }], [{ term: 'zorali', note: 'n'.repeat(281) }], Array.from({ length: 21 }, () => ({ term: 'zorali' }))]) assert.ok(validateKeeps(bad, TEXT).error, JSON.stringify(bad).slice(0, 60));
});

test('suggestions: only exact words of the story, at most eight, and never an explanation', () => {
  const words = [{ term: 'zorali', kind: 'food', question: 'What should a reader from outside know about zorali?' }, { term: 'Zorali', kind: 'food', question: 'x?' }, { term: 'mirefu', kind: 'place', question: 'x?' }, { term: 'Mirefu', kind: 'city', question: 'Mirefu is a holy town. Is it?' }, { term: 'zorali', kind: 'food', question: 'again?' }, null, { term: 7 }];
  assert.deepEqual(cleanSuggestions(words, TEXT), [{ term: 'zorali', kind: 'food', question: 'What should a reader from outside know about zorali?' }, { term: 'Mirefu', kind: 'other', question: '' }]);
  assert.equal(cleanSuggestions(Array.from({ length: 30 }, (_, index) => ({ term: `w${index}x` })), Array.from({ length: 30 }, (_, index) => `w${index}x`).join(' ')).length, 8);
  for (const bad of ['Zorali means dowry, right?', 'Why is zorali (a dish) served?', 'What is zorali, the wedding dish?', 'Is zorali a type of bread?', 'What does this traditional word say?', 'It is a dish.', 'What is zorali - the drink?', '']) assert.equal(safeQuestion(bad, 'zorali'), '', bad);
  assert.equal(safeQuestion('When do people say zorali?', 'zorali'), 'When do people say zorali?');
  assert.match(KEEP_PROMPT, /Never say, suggest or guess what a word means/);
});

test('suggest needs an account, sends nothing without one, and has no older provider', async t => {
  const { call, sent } = await site(t, [{ words: [{ term: 'zorali', kind: 'food', question: 'What should a reader know about zorali?' }, { term: 'invented', kind: 'food', question: 'x?' }] }]);
  const body = { text: TEXT, originalLanguage: 'English' };
  assert.equal((await call('POST', '/api/keeps/suggest', body)).status, 401);
  assert.equal(sent.length, 0);
  assert.deepEqual((await call('POST', '/api/keeps/suggest', body, 'author')).body, { suggestions: [{ term: 'zorali', kind: 'food', question: 'What should a reader know about zorali?' }] });
  for (const bad of [{ text: '', originalLanguage: 'x' }, { text: 'a'.repeat(12_001), originalLanguage: 'x' }, { text: 'a' }]) assert.equal((await call('POST', '/api/keeps/suggest', bad, 'author')).status, 400);
  assert.equal(sent.length, 1);
  const off = await site(t, [{ words: [] }], { env: {} });
  const answer = await off.call('POST', '/api/keeps/suggest', body, 'author');
  assert.deepEqual([answer.status, off.sent.length], [503, 0]);
  assert.match(answer.body.error, /You can add words yourself/);
});

test('one author cannot ask for suggestions without end', async t => {
  const { call } = await site(t, [{ words: [] }]);
  const statuses = [];
  for (let index = 0; index < 16; index++) statuses.push((await call('POST', '/api/keeps/suggest', { text: TEXT, originalLanguage: 'English' }, 'author')).status);
  assert.deepEqual([statuses.filter(status => status === 200).length, statuses.at(-1)], [15, 429]);
});

test('locked translation: one retry that names the lost words, then an honest answer', async () => {
  const keeps = [{ term: 'zorali', note: 'Author note' }, { term: 'Mirefu', note: '' }, { term: 'not in text', note: '' }];
  const good = fake([{ translation: 'Nous avons apporté zorali à Mirefu.', notes: [{ term: 'zorali', note: 'Note traduite' }, { term: 'Mirefu', note: 'invented by the model' }, { term: 'other', note: 'x' }] }]);
  const first = await translateLocked(good.ai, 'translate', { text: TEXT, source: 'en', target: 'fr', keeps });
  assert.equal(good.sent.length, 1);
  assert.deepEqual(first.kept, [{ term: 'zorali', ok: true }, { term: 'Mirefu', ok: true }]);
  assert.deepEqual(first.notes, [{ term: 'zorali', note: 'Note traduite' }], 'a note the author did not write is dropped');
  assert.match(good.lastUser(), /Words that must stay unchanged: \["zorali","Mirefu"\]/);

  const fixed = fake([{ translation: 'Nous avons apporté du pain à Mirefu.', notes: [] }, { translation: 'Nous avons apporté zorali à Mirefu.', notes: [] }]);
  assert.ok((await translateLocked(fixed.ai, 'translate', { text: TEXT, source: 'en', target: 'fr', keeps })).kept.every(item => item.ok));
  assert.equal(fixed.sent.length, 2);
  assert.match(fixed.lastUser(), /They must appear: \["zorali"\]/);

  const never = fake([{ translation: 'Nous avons apporté du pain à Mirefu.', notes: [] }]);
  const lost = await translateLocked(never.ai, 'translate', { text: TEXT, source: 'en', target: 'fr', keeps });
  assert.equal(never.sent.length, 2, 'one retry, never more');
  assert.deepEqual(lost.kept, [{ term: 'zorali', ok: false }, { term: 'Mirefu', ok: true }]);
  assert.match(lost.translation, /du pain/);

  const failing = fake([{ translation: 'Du pain.', notes: [] }, 500]);
  assert.equal((await translateLocked(failing.ai, 'translate', { text: TEXT, source: 'en', target: 'fr', keeps })).translation, 'Du pain.', 'a failed retry keeps the first answer and calls no other provider');
});

test('readers get the author\'s words and notes, and new words make a new translation', async () => {
  const store = nebiusTables(), it = fake([{ translation: 'Nous avons apporté zorali à Mirefu.', notes: [{ term: 'zorali', note: 'Note traduite' }] }]);
  const translate = createStoryTranslator({ ai: it.ai, store }), story = { id: 's', title: 'T', originalLanguage: 'English', text: TEXT };
  assert.equal((await translate({ story, field: 'text', target: 'fr' })).kept, undefined, 'a story without kept words is unchanged');
  await store.replaceKeeps('s', [{ term: 'zorali', kind: 'food', note: 'Author note' }]);
  const answer = await translate({ story, field: 'text', target: 'fr' });
  assert.deepEqual([answer.kept, answer.notes], [[{ term: 'zorali', ok: true }], [{ term: 'zorali', kind: 'food', original: 'Author note', note: 'Note traduite' }]]);
  assert.equal(it.sent.length, 2);
  assert.deepEqual(await createStoryTranslator({ ai: it.ai, store })({ story, field: 'text', target: 'fr' }), answer, 'the saved row gives the same answer');
  assert.equal(it.sent.length, 2);
  await store.replaceKeeps('s', [{ term: 'zorali', kind: 'food', note: 'A better note' }]);
  await translate({ story, field: 'text', target: 'fr' });
  assert.equal(it.sent.length, 3);
  assert.notEqual(sourceHash({ text: TEXT, keeps: [{ term: 'a' }] }), sourceHash({ text: TEXT }));
  store.listKeeps = async () => { throw new Error('storage-unavailable'); };
  await assert.rejects(translate({ story, field: 'text', target: 'es' }), /storage-unavailable/, 'kept words are never silently dropped');
});

test('an older provider\'s answer is checked for kept words too', async () => {
  const store = nebiusTables(), it = fake([500], { legacy: { translate: async () => ({ translation: 'Du pain à Mirefu.', provider: 'google', detected: '' }) } });
  await store.replaceKeeps('s', [{ term: 'zorali', kind: 'food', note: 'N' }, { term: 'Mirefu', kind: 'place', note: '' }]);
  const answer = await createStoryTranslator({ ai: it.ai, store })({ story: { id: 's', originalLanguage: 'English', text: TEXT }, field: 'text', target: 'fr' });
  assert.deepEqual([answer.provider, answer.kept], ['google', [{ term: 'zorali', ok: false }, { term: 'Mirefu', ok: true }]]);
  assert.equal(store.nebius.translations.size, 0);
});

test('Draft with AI keeps the same words and says which were lost', async () => {
  const it = fake([{ translation: 'Du pain à Mirefu.', notes: [] }]);
  const draft = createDraftTranslation(it.ai.complete);
  assert.deepEqual(await draft({ text: TEXT, originalLanguage: 'English', targetLanguage: 'French', keeps: [{ term: 'zorali' }, { term: 'Mirefu' }] }), { translation: 'Du pain à Mirefu.', kept: [{ term: 'zorali', ok: false }, { term: 'Mirefu', ok: true }] });
  assert.equal(await createDraftTranslation(fake([{ translation: 'Bonjour.' }]).ai.complete)({ text: TEXT, originalLanguage: 'English', targetLanguage: 'French' }), 'Bonjour.');
  await assert.rejects(draft({ text: TEXT, originalLanguage: 'English', targetLanguage: 'French', keeps: 'x' }), { code: 'INVALID_INPUT' });
});

test('kept words are saved with a story, follow its text, and only its author may change them', async t => {
  const { call, add, store } = await site(t, [{ words: [] }]);
  const form = new FormData();
  for (const [key, value] of Object.entries({ originalLanguage: 'English', title: 'T', kind: 'story', section: 'stories', trustLabel: 'Told by a community member', licence: 'All rights reserved', region: '', people: '', tags: '', sources: '[]', access: 'Public', text: TEXT, consentConfirmed: 'true', keeps: JSON.stringify([{ term: 'zorali', kind: 'food', note: 'Mine' }, { term: 'absent' }]) })) form.append(key, value);
  const made = await call('POST', '/api/stories', form, 'author');
  assert.equal(made.status, 201, JSON.stringify(made.body));
  assert.deepEqual(made.body.keeps, [{ term: 'zorali', kind: 'food', note: 'Mine' }]);
  form.set('keeps', '{'); assert.equal((await call('POST', '/api/stories', form, 'author')).status, 400);

  add('one');
  const url = '/api/stories/one', keeps = [{ term: 'zorali', kind: 'food', note: 'Mine' }, { term: 'Mirefu', kind: 'place', note: '' }];
  assert.equal((await call('PUT', url, { keeps }, 'someone-else')).status, 404, 'a stranger does not even learn that the draft exists');
  const saved = await call('PUT', url, { keeps }, 'author');
  assert.deepEqual(saved.body.keeps, keeps);
  assert.match(JSON.stringify(store.rows.get('one').version_log), /Kept words changed/);
  assert.deepEqual((await call('GET', url, undefined, 'author')).body.keeps, keeps);
  await call('PUT', url, { text: 'We walked to Mirefu.' }, 'author');
  assert.deepEqual((await store.listKeeps(['one'])).map(row => row.term), ['Mirefu'], 'removing a word from the story removes its keep');
  assert.equal((await call('PUT', url, { keeps: 'x' }, 'author')).status, 400);
  await call('PUT', url, { keeps: [] }, 'author');
  assert.equal((await call('GET', url, undefined, 'author')).body.keeps, undefined);

  store.replaceKeeps = async () => false;
  const unsaved = await call('PUT', url, { keeps: [{ term: 'Mirefu' }] }, 'author');
  assert.deepEqual([unsaved.status, unsaved.body.keepsSaved], [200, false], 'before the migration the author is told');
  store.listKeeps = async () => { throw new Error('down'); };
  assert.equal((await call('GET', url, undefined, 'author')).body.keepsUnavailable, true);
  assert.equal((await call('PUT', url, { keeps: [{ term: 'Mirefu' }] }, 'author')).status, 503);
});

test('an administrator sees the author\'s explanations before approving a post', async t => {
  const store = nebiusTables(fixtureStore()), { base, server } = await serverFor(store, { objectAdminId: 'admin' });
  t.after(() => new Promise(resolve => server.close(resolve)));
  store.rows.set('one', { ...storyRow('one', 'author'), text: TEXT, moderation_status: 'pending_review' });
  await store.replaceKeeps('one', [{ term: 'zorali', kind: 'food', note: 'Mine' }]);
  const posts = await (await fetch(`${base}/api/admin/posts/pending`, { headers: auth('admin') })).json();
  assert.deepEqual(posts[0].keeps, [{ term: 'zorali', kind: 'food', note: 'Mine' }]);
});

test('"I am not sure" keeps a story private, and no model is asked', async t => {
  const { call, add, store, sent } = await site(t, [{ words: [] }]);
  add('one');
  const share = extra => call('PUT', '/api/stories/one', { approve: true, visibility: 'public', requestedVisibility: 'public', access: 'Public', ...extra }, 'author');
  assert.equal((await share({ openToAnyone: 'not_sure' })).status, 400);
  assert.deepEqual([store.rows.get('one').status, store.rows.get('one').visibility], ['draft', 'private']);
  assert.equal((await share({ openToAnyone: 'maybe' })).status, 400);
  assert.equal((await share({ openToAnyone: 'not_sure', visibility: 'private', requestedVisibility: 'private' })).status, 200);
  assert.equal(store.rows.get('one').visibility, 'private');
  assert.equal((await share({ openToAnyone: 'yes' })).status, 200);
  assert.equal(store.rows.get('one').visibility, 'public');
  assert.equal(sent.length, 0);
});
