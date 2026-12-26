import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { activeProvider, DEFAULT_NEBIUS_BASE_URL, getTask, TASK_NAMES } from '../server/ai/providers.js';
import { AppError, createNebius } from '../server/ai/nebius.js';
import { createAi, createDraftTranslation } from '../server/ai/index.js';
import { mountReadTranslate } from '../server/read-translate.js';
import { TranslationDraftError } from '../server/translation-draft.js';

// Synthetic: every provider here is a fake, except in the last test.
const KEY = ['not', 'a', 'real', 'key'].join('-');
const MODEL = 'Qwen/Qwen3-30B-A3B-Instruct-2507';
const messages = [{ role: 'user', content: 'Synthetic story.' }];
const schema = { name: 'translation', schema: { type: 'object', properties: { translation: { type: 'string' } }, required: ['translation'], additionalProperties: false } };
const answer = (content, extra = {}) => Response.json({ id: 'x', object: 'chat.completion', choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content }, ...extra }] });
const code = expected => error => error instanceof AppError && error.code === expected;
const payload = { text: 'Synthetic story.', source: 'en', target: 'fr' };
const legacy = { translate: async () => ({ translation: 'legacy', provider: 'google', detected: '' }), draft: async () => ({ translation: 'legacy draft', provider: 'openai' }) };

test('registry maps translate and draft to Nebius, with an overridable address', () => {
  assert.deepEqual(TASK_NAMES, ['translate', 'draft']);
  for (const name of TASK_NAMES) {
    const task = getTask(name, {});
    assert.deepEqual([task.provider, task.model, task.baseURL], ['nebius', MODEL, DEFAULT_NEBIUS_BASE_URL]);
  }
  assert.equal(DEFAULT_NEBIUS_BASE_URL, 'https://api.tokenfactory.nebius.com/v1/');
  assert.equal(getTask('draft', { NEBIUS_BASE_URL: 'https://example.test/v1/' }).baseURL, 'https://example.test/v1/');
  assert.equal(getTask('unknown', {}), null);
  assert.equal(getTask('toString', {}), null);
});

test('the provider is legacy unless nebius is requested and has a key', () => {
  assert.equal(activeProvider({}), 'legacy');
  assert.equal(activeProvider({ NEBIUS_API_KEY: KEY }), 'legacy');
  assert.equal(activeProvider({ AI_PROVIDER: 'nebius' }), 'legacy');
  assert.equal(activeProvider({ AI_PROVIDER: 'nebuis', NEBIUS_API_KEY: KEY }), 'legacy');
  assert.equal(activeProvider({ AI_PROVIDER: 'nebius', NEBIUS_API_KEY: KEY }), 'nebius');
});

test('wrapper calls Token Factory with the model and schema, and returns parsed JSON', async () => {
  let request;
  const nebius = createNebius({ env: { NEBIUS_API_KEY: KEY }, fetchImpl: async (url, options) => { request = { url: String(url), headers: new Headers(options.headers), body: JSON.parse(options.body) }; return answer('{"translation":"Histoire"}'); } });
  assert.deepEqual(await nebius.complete({ task: 'translate', messages, schema }), { translation: 'Histoire' });
  assert.equal(request.url, 'https://api.tokenfactory.nebius.com/v1/chat/completions');
  assert.equal(request.headers.get('authorization'), `Bearer ${KEY}`);
  assert.equal(request.body.model, MODEL);
  assert.equal(request.body.response_format.type, 'json_schema');
  assert.deepEqual(request.body.response_format.json_schema.schema, schema.schema);
});

test('wrapper returns text when no schema is given', async () => {
  let body;
  const nebius = createNebius({ env: { NEBIUS_API_KEY: KEY }, fetchImpl: async (_url, options) => { body = JSON.parse(options.body); return answer(' Plain text. '); } });
  assert.equal(await nebius.complete({ task: 'draft', messages }), 'Plain text.');
  assert.equal(body.response_format, undefined);
});

test('a missing key fails before any request', async () => {
  let calls = 0;
  const nebius = createNebius({ env: { NEBIUS_API_KEY: '  ' }, fetchImpl: async () => { calls++; } });
  await assert.rejects(nebius.complete({ task: 'translate', messages, schema }), code('AI_KEY_MISSING'));
  await assert.rejects(nebius.complete({ task: 'nope', messages }), code('AI_UNKNOWN_TASK'));
  assert.equal(calls, 0);
});

test('provider failures become typed errors without provider detail, after one attempt', async () => {
  for (const [status, expected] of [[401, 'AI_AUTH'], [403, 'AI_AUTH'], [429, 'AI_RATE_LIMITED'], [404, 'AI_PROVIDER_ERROR'], [500, 'AI_PROVIDER_ERROR']]) {
    let calls = 0;
    const nebius = createNebius({ env: { NEBIUS_API_KEY: KEY }, fetchImpl: async () => { calls++; return Response.json({ error: { message: `secret detail ${KEY}` } }, { status }); } });
    await assert.rejects(nebius.complete({ task: 'translate', messages, schema }), error => {
      assert.equal(error.code, expected);
      assert.ok(error instanceof AppError);
      assert.doesNotMatch(`${error.message} ${error.stack} ${JSON.stringify(error)}`, /secret detail|not-a-real-key/);
      assert.equal(error.cause, undefined);
      return true;
    });
    assert.equal(calls, 1);
  }
  const offline = createNebius({ env: { NEBIUS_API_KEY: KEY }, fetchImpl: async () => { throw new TypeError('fetch failed'); } });
  await assert.rejects(offline.complete({ task: 'translate', messages }), code('AI_PROVIDER_ERROR'));
  const slow = createNebius({ env: { NEBIUS_API_KEY: KEY }, fetchImpl: async () => { throw Object.assign(new Error('timed out'), { name: 'AbortError' }); } });
  await assert.rejects(slow.complete({ task: 'translate', messages }), code('AI_TIMEOUT'));
});

test('unusable answers are rejected: bad JSON, missing field, empty, cut off, refused', async () => {
  const answers = [
    () => answer('not json'), () => answer('{"other":"x"}'), () => answer('null'), () => answer('["x"]'), () => answer(''),
    () => answer('{"translation":"half"}', { finish_reason: 'length' }),
    () => Response.json({ choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: null, refusal: 'no' } }] }),
    () => Response.json({ choices: [] }),
  ];
  for (const make of answers) {
    const nebius = createNebius({ env: { NEBIUS_API_KEY: KEY }, fetchImpl: async () => make() });
    await assert.rejects(nebius.complete({ task: 'translate', messages, schema }), code('AI_BAD_RESPONSE'));
  }
});

test('legacy is the default and never touches Nebius, even with a key', async () => {
  const nebius = { complete: async () => { throw new Error('must not be called'); } };
  const ai = createAi({ env: { NEBIUS_API_KEY: KEY }, nebius, legacy });
  assert.equal((await ai.complete('translate', payload)).provider, 'google');
  assert.equal((await ai.complete('draft', payload)).translation, 'legacy draft');
  await assert.rejects(ai.complete('unknown', payload), code('AI_UNKNOWN_TASK'));
});

test('nebius answers when requested, with full language names in the request', async () => {
  let sent;
  const nebius = { complete: async request => { sent = request; return { translation: ' Histoire ' }; } };
  const ai = createAi({ env: { AI_PROVIDER: 'nebius', NEBIUS_API_KEY: KEY }, nebius, legacy });
  assert.deepEqual(await ai.complete('translate', payload), { translation: 'Histoire', provider: 'nebius', detected: '' });
  assert.match(sent.messages[1].content, /Original language: English\nTarget language: French/);
  assert.match(sent.messages[1].content, /Synthetic story\./);
});

test('without a key the app falls back to legacy and warns once, without story text', async () => {
  const warnings = [];
  const ai = createAi({ env: { AI_PROVIDER: 'nebius' }, legacy, warn: line => warnings.push(line) });
  assert.equal((await ai.complete('translate', payload)).provider, 'google');
  assert.equal((await ai.complete('draft', payload)).provider, 'openai');
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /AI_KEY_MISSING/);
  assert.doesNotMatch(warnings[0], /Synthetic/);
});

test('any Nebius failure falls back, and an unconfigured fallback does not hide the cause', async () => {
  const nebius = createNebius({ env: { NEBIUS_API_KEY: KEY }, fetchImpl: async () => new Response('x', { status: 429 }) });
  const env = { AI_PROVIDER: 'nebius', NEBIUS_API_KEY: KEY };
  const ai = createAi({ env, nebius, legacy, warn: () => {} });
  assert.equal((await ai.complete('translate', payload)).provider, 'google');
  const unset = createAi({ env, nebius, warn: () => {}, legacy: { draft: async () => { throw new TranslationDraftError('AI_NOT_CONFIGURED', 503, 'not configured'); } } });
  await assert.rejects(unset.complete('draft', payload), code('AI_RATE_LIMITED'));
  await assert.rejects(createDraftTranslation(unset.complete)({ text: 'x', originalLanguage: 'English', targetLanguage: 'French' }), error => error instanceof TranslationDraftError && error.status === 503 && /temporarily unavailable/.test(error.publicMessage));
});

test('status says what is running and contains no key', () => {
  const on = createAi({ env: { AI_PROVIDER: 'nebius', NEBIUS_API_KEY: KEY }, legacy }).status();
  assert.equal(on.active, 'nebius');
  assert.deepEqual(on.tasks.map(item => [item.task, item.provider, item.model]), [['translate', 'Nebius Token Factory', MODEL], ['draft', 'Nebius Token Factory', MODEL]]);
  assert.doesNotMatch(JSON.stringify(on), new RegExp(KEY));
  const off = createAi({ env: { AI_PROVIDER: 'nebius' }, legacy }).status();
  assert.equal(off.active, 'legacy');
  assert.equal(off.tasks[1].available, false);
});

test('Read in route keeps its response shape and pays Nebius once for the same text', async () => {
  let calls = 0;
  const app = express(); app.use(express.json());
  mountReadTranslate(app, { translate: async () => { calls++; return { translation: 'Histoire', provider: 'nebius', detected: '' }; } });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  try {
    for (let index = 0; index < 2; index++) {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/api/read-translate`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
      assert.deepEqual(await response.json(), { translation: 'Histoire', provider: 'nebius', detected: '' });
    }
    assert.equal(calls, 1);
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test('no browser file imports server code or the openai package', () => {
  const files = fs.readdirSync('src', { recursive: true }).filter(file => /\.jsx?$/.test(file));
  assert.ok(files.length > 20);
  for (const file of files) assert.doesNotMatch(fs.readFileSync(path.join('src', file), 'utf8'), /(?:from|import)\s*\(?\s*['"](?:[^'"]*\/server\/|openai)/, file);
});

test('integration: Nebius Token Factory translates a sentence', { skip: process.env.NEBIUS_API_KEY ? false : 'NEBIUS_API_KEY is not set' }, async () => {
  const ai = createAi({ env: { ...process.env, AI_PROVIDER: 'nebius' }, legacy: { translate: async () => { throw new Error('Nebius did not answer, so the fallback was used.'); } } });
  const result = await ai.complete('translate', { text: 'My grandmother told this story by the fire.', source: 'en', target: 'fr' });
  assert.equal(result.provider, 'nebius');
  assert.match(result.translation, /grand-mère/i);
});
