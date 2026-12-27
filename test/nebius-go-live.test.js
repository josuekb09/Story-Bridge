import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { getTask, TASK_NAMES } from '../server/ai/providers.js';
import { goLive, limits, scorePairs, STORIES } from '../scripts/nebius-go-live-lib.mjs';

// A fake Nebius only: this proves that the check tells good answers from bad ones.
const KEY = ['fake', 'key', 'for', 'tests'].join('-'), env = { NEBIUS_API_KEY: KEY };
const MODELS = [...new Set(TASK_NAMES.map(task => getTask(task, {}).model))];
const vectorOf = text => /clock/.test(text) ? [0, 1] : [1, 0.1];
function fake({ status = 200, models = MODELS, answers = {}, vector = vectorOf } = {}) {
  const calls = [];
  const good = {
    locked_translation: { translation: 'Ma tante a marché vers Mirefu avec du zorali.', notes: [{ term: 'zorali', note: 'Un mot inventé.' }] },
    words_to_keep: { words: [{ term: 'zorali', kind: 'food', question: 'What should a reader know about zorali?' }] },
    story_bridge: { choice: 1, theme: 'Giving food', reason: 'In both, someone gives away the larger part.', quoteFrom: 'gave the larger half away', quoteTo: 'gave our visitor the bigger piece' },
  };
  return { calls, fetchImpl: async (url, request) => {
    const path = new URL(url).pathname; calls.push(path);
    if (status !== 200) return Response.json({ error: { message: `Bad key ${KEY}` } }, { status });
    if (path.endsWith('/models')) return Response.json({ object: 'list', data: models.map(id => ({ id, object: 'model' })) });
    const body = JSON.parse(request.body);
    if (path.endsWith('/embeddings')) return Response.json({ data: body.input.map((text, index) => ({ index, embedding: vector(text) })), usage: { prompt_tokens: 7, total_tokens: 7 } });
    const name = body.response_format.json_schema.name;
    return Response.json({ choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(answers[name] || good[name]) } }], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } });
  } };
}
async function run(options) { const lines = [], it = fake(options), result = await goLive({ env, fetchImpl: it.fetchImpl, say: line => lines.push(line) }); const text = lines.join('\n'); assert.ok(!text.includes(KEY), 'the key is never printed'); return { ...result, text, calls: it.calls }; }

test('go-live: six checks pass with good answers, and tokens are counted', async () => {
  const result = await run();
  assert.deepEqual([result.passed, result.failed], [6, 0], result.text);
  assert.equal(result.tokens, 15 * 3 + 7 * 2);
  assert.match(result.text, /both words kept/); assert.match(result.text, /two exact quotes/);
});

test('go-live: a refused key stops everything after one call', async () => {
  const result = await run({ status: 401 });
  assert.deepEqual([result.passed, result.failed, result.calls.length], [0, 1, 1]);
  assert.match(result.text, /refused the key/);
});

test('go-live: a bad answer fails its own check and nothing else', async () => {
  const cases = [
    [{ models: MODELS.slice(1) }, /FAIL {2}2\. Models: not offered/],
    [{ answers: { locked_translation: { translation: 'Ma tante a marché vers Mirefu avec du pain.', notes: [{ term: 'zorali', note: 'x' }] } } }, /FAIL {2}3\. .*lost: zorali/],
    [{ answers: { words_to_keep: { words: [{ term: 'elsewhere', kind: 'food', question: 'What is it?' }] } } }, /FAIL {2}4\. .*no usable word/],
    [{ answers: { story_bridge: { choice: 1, theme: 'Giving', reason: 'Both give.', quoteFrom: 'gave the bigger half away', quoteTo: 'gave our visitor the bigger piece' } } }, /FAIL {2}6\. .*no bridge was made/],
  ];
  for (const [options, expected] of cases) { const result = await run(options); assert.equal(result.failed, 1, result.text); assert.match(result.text, expected); }
  const low = await run({ vector: text => /clock/.test(text) ? [0, 1] : /storm/.test(text) ? [0.4, 1] : [1, 0.1] });
  assert.match(low.text, /FAIL {2}6\. .*under the limit/);
});

test('scores: only pairs the Bridge may link, closest first, and never members-only stories', async () => {
  const posts = [...STORIES, { ...STORIES[1], id: 'same-country' }, { ...STORIES[1], id: 'members', region: 'Senegal', access: 'Community only' }, { id: 'empty', text: '', originalLanguage: 'French' }];
  const { stories, pairs } = await scorePairs({ posts, env, fetchImpl: fake().fetchImpl });
  assert.equal(stories.length, 4); assert.equal(pairs.length, 5);
  assert.ok(pairs.every((pair, at) => !at || pairs[at - 1].score >= pair.score));
  assert.deepEqual(limits(pairs, [0.5])[0], { limit: 0.5, pairs: 2, stories: 3 });
});

test('both tools stop without a key, and without a yes', () => {
  const start = (file, key) => spawnSync(process.execPath, [file], { encoding: 'utf8', env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, STORY_SKIP_DOTENV: '1', NEBIUS_API_KEY: key, NEBIUS_BASE_URL: 'http://127.0.0.1:9/' } });
  for (const file of ['scripts/nebius-go-live.mjs', 'scripts/nebius-scores.mjs']) { const result = start(file, ''); assert.equal(result.status, 2); assert.match(result.stderr, /NEBIUS_API_KEY is not set/); }
  const result = start('scripts/nebius-go-live.mjs', KEY);
  assert.equal(result.status, 2); assert.match(result.stdout, /Nothing was sent/); assert.ok(!result.stdout.includes(KEY));
});
