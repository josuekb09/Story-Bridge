import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { checkCases, EMBED_MODEL, estimate, fromCsv, makeSheets, planJobs, readRatings, TEXT_MODELS, toCsv } from '../scripts/nebius-bench-lib.mjs';

// Synthetic cases, invented words, invented prices, and a fake Nebius on this machine.
const LANGUAGES = ['English', 'French', 'Zulu', 'Swahili'];
const cases = { targets: ['en', 'fr'], passages: Array.from({ length: 12 }, (_, at) => ({ id: `p${at}`, language: LANGUAGES[at % 4], author: 'Test', permission: 'Synthetic', text: `Synthetic text ${at} with zorali.`, terms: ['zorali'] })), questions: Array.from({ length: 15 }, (_, at) => ({ q: `Where is number ${at % 12}?`, expect: `p${at % 12}` })) };
const prices = { models: Object.fromEntries([...TEXT_MODELS, EMBED_MODEL].map(model => [model, { in: 1, out: 2, source: 'invented', checked: '2026-01-01' }])) };

function run(args, env = {}) {
  return new Promise(resolve => {
    const child = spawn(process.execPath, ['scripts/nebius-bench.mjs', ...args], { env: { ...process.env, STORY_SKIP_DOTENV: '1', NEBIUS_API_KEY: '', ...env } });
    let out = ''; child.stdout.on('data', chunk => { out += chunk; }); child.stderr.on('data', chunk => { out += chunk; });
    child.on('exit', code => resolve({ code, out }));
  });
}
function folder(t, data = cases, list = prices) {
  fs.mkdirSync('.test-data', { recursive: true });
  const root = fs.mkdtempSync(path.join('.test-data', 'bench-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, 'cases.json'), JSON.stringify(data)); fs.writeFileSync(path.join(root, 'prices.json'), JSON.stringify(list));
  return { root, args: [`--dir=${root}`, `--work=${path.join(root, 'work')}`] };
}

test('the validator names each problem', () => {
  assert.deepEqual(checkCases(cases), []);
  const broken = structuredClone(cases);
  Object.assign(broken.passages[0], { permission: '' }); broken.passages[1].terms = ['Zorali']; broken.passages[2].id = 'p3'; broken.passages[4].text = 'PLACEHOLDER'; broken.questions[0].expect = 'nowhere'; broken.passages[5].targets = ['xx'];
  const said = checkCases(broken).join('\n');
  for (const part of [/p0: "permission"/, /"Zorali" is not in the text/, /p3: needs its own id/, /p4: "text"/, /expects "nowhere"/, /"xx" is not/]) assert.match(said, part);
  assert.match(checkCases({ passages: cases.passages.slice(0, 3), questions: [] }).join('\n'), /3 real passages[^]*3 source languages[^]*0 real search questions/);
});

test('the cases in the repository are marked placeholders, and nothing can be run with them', async () => {
  const real = JSON.parse(fs.readFileSync('docs/nebius/bench/cases.json', 'utf8'));
  if (!real.passages.some(item => item.placeholder)) return;
  const { code, out } = await run(['--yes']);
  assert.equal(code, 1); assert.match(out, /is a placeholder/);
});

test('the estimate covers every call and refuses a missing price', () => {
  const jobs = planJobs(cases), result = estimate(jobs, prices);
  assert.equal(jobs.filter(job => job.type === 'translate').length, 4 * 2 * (6 * 1 + 6 * 2));
  assert.equal(new Set(jobs.map(job => job.key)).size >= jobs.length - 3, true, 'only repeated questions share a key');
  assert.ok(result.total > 0); assert.deepEqual(result.missing, []);
  assert.deepEqual(estimate(jobs, { models: { ...prices.models, [EMBED_MODEL]: { in: null, out: 0 } } }).missing, [EMBED_MODEL]);
});

test('a sheet hides the models, survives a spreadsheet, and counts only named ratings', () => {
  assert.deepEqual(fromCsv(toCsv([['a', 'x,"y"\nz', '=1+1']])), [['a', 'x,"y"\nz', "'=1+1"]]);
  assert.deepEqual(fromCsv('a;b;c;d;e\r\n1;2;3;4;5'), [['a', 'b', 'c', 'd', 'e'], ['1', '2', '3', '4', '5']]);
  const answers = TEXT_MODELS.map(model => ({ type: 'translate', mode: 'locked', model, passage: 'p0', target: 'fr', translation: `Texte, "cité"` }));
  const { sheets, key } = makeSheets(cases, answers);
  for (const model of TEXT_MODELS) assert.ok(!sheets.fr.includes(model));
  const rows = fromCsv(sheets.fr); rows[1][4] = '3'; rows[1][6] = 'Speaker'; rows[2][4] = '2'; rows[3][4] = '7'; rows[3][6] = 'Speaker';
  const result = readRatings([toCsv(rows)], key);
  assert.equal(result.count, 1); assert.deepEqual(result.ignored, ['fr-2', 'fr-3']);
  assert.deepEqual([result.summary[0].model, result.summary[0].average], [key['fr-1'].model, 3]);
});

test('without --yes nothing is called; with it, results and sheets are written and a second run is free', async t => {
  let calls = 0;
  const server = http.createServer((req, res) => {
    calls++; let body = ''; req.on('data', chunk => { body += chunk; }).on('end', () => {
      res.setHeader('content-type', 'application/json');
      if (req.url.endsWith('/models')) return res.end(JSON.stringify({ data: [...TEXT_MODELS, EMBED_MODEL].map(id => ({ id })) }));
      const sent = JSON.parse(body);
      if (req.url.endsWith('/embeddings')) { const number = Number(/\d+/.exec(sent.input[0])?.[0] || 0); return res.end(JSON.stringify({ data: [{ index: 0, embedding: Array.from({ length: 12 }, (_, at) => at === number ? 1 : 0) }], usage: { prompt_tokens: 5, total_tokens: 5 } })); }
      const name = sent.response_format.json_schema.name, number = /text (\d+)/.exec(sent.messages.at(-1).content)[1];
      const answer = name === 'gist' ? { gist: `Gist ${number}` } : name === 'locked_translation' ? { translation: 'With zorali.', notes: [] } : { translation: 'With bread.' };
      res.end(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(answer) } }], usage: { prompt_tokens: 100, completion_tokens: 10, total_tokens: 110 } }));
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve)); t.after(() => server.close());
  const { root, args } = folder(t), env = { NEBIUS_API_KEY: 'fake-local-key', NEBIUS_BASE_URL: `http://127.0.0.1:${server.address().port}/v1/` };
  const asked = await run(args, env);
  assert.equal(asked.code, 2); assert.match(asked.out, /Estimated cost: about [\d.]+ USD[^]*Add --yes/); assert.equal(calls, 0);
  const priceless = folder(t, cases, { models: {} });
  assert.match((await run([...priceless.args, '--yes'], env)).out, /Add these prices/); assert.equal(calls, 0);
  const done = await run([...args, '--yes'], env);
  assert.equal(done.code, 0, done.out);
  const results = JSON.parse(fs.readFileSync(path.join(root, 'results.json'), 'utf8'));
  assert.deepEqual([results.models[0].plain, results.models[0].locked], [{ kept: 0, of: 18 }, { kept: 18, of: 18 }]);
  assert.deepEqual([results.search.original.top3, results.search.gist.top3], [15, 15]);
  assert.match(fs.readFileSync(path.join(root, 'results.md'), 'utf8'), /0% \(0\/18\) \| 100% \(18\/18\)/);
  assert.deepEqual(fs.readdirSync(path.join(root, 'work', 'sheets')).sort(), ['en.csv', 'fr.csv']);
  const before = calls; assert.equal((await run([...args, '--yes'], env)).code, 0); assert.equal(calls, before);
});
