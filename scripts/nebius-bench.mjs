// The bench: which model keeps words, which languages work, what similarity means "close".
// Reads docs/nebius/bench/cases.json. See docs/nebius/bench/README.md.
//   --check     list the problems in the cases; calls nothing
//   (nothing)   print the calls and the estimated cost, then stop; calls nothing
//   --yes       run it (needs NEBIUS_API_KEY, spends credit)
//   --ratings   read the filled rating sheets and write the averages; calls nothing
import '../server/env.js';
import fs from 'node:fs';
import path from 'node:path';
import { createTokenBudget } from '../server/ai/budget.js';
import { createAi } from '../server/ai/index.js';
import { createNebius } from '../server/ai/nebius.js';
import { getTask } from '../server/ai/providers.js';
import { similarity } from '../server/bridge.js';
import { checkKept } from '../src/lib/keeps.js';
import { languageCode } from '../src/lib/language-code.js';
import { checkCases, costOf, EMBED_MODEL, estimate, makeSheets, median, planJobs, readRatings, TEXT_MODELS } from './nebius-bench-lib.mjs';

const flags = new Set(process.argv.slice(2));
const value = name => process.argv.find(item => item.startsWith(`${name}=`))?.slice(name.length + 1);
const dir = path.resolve(value('--dir') || 'docs/nebius/bench'), work = path.resolve(value('--work') || '_tmp/nebius-bench');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const save = (file, data) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, typeof data === 'string' ? data : `${JSON.stringify(data, null, 2)}\n`); };
const stop = (message, code = 1) => { console.error(message); process.exit(code); };
const percent = (part, whole) => whole ? `${Math.round(100 * part / whole)}% (${part}/${whole})` : 'none';
const sheetsDir = path.join(work, 'sheets'), keyFile = path.join(work, 'key.json'), rawFile = path.join(work, 'raw.json');

if (flags.has('--ratings')) {
  if (!fs.existsSync(keyFile)) stop('There are no rating sheets yet. Run the bench first.');
  const result = readRatings(fs.readdirSync(sheetsDir).filter(name => name.endsWith('.csv')).map(name => fs.readFileSync(path.join(sheetsDir, name), 'utf8')), read(keyFile));
  if (result.ignored.length) console.log(`Not counted (a rating from 1 to 3 and a speaker's name are needed): ${result.ignored.join(', ')}`);
  if (!result.count) stop('No complete rating was found.');
  save(path.join(dir, 'ratings.json'), result);
  for (const row of result.summary) console.log(`${row.target}  ${row.model}  average ${row.average.toFixed(2)} from ${row.ratings} ratings by ${row.speakers.length} speaker(s), ${row.wrong} wrong`);
  process.exit(0);
}

const cases = read(path.join(dir, 'cases.json')), prices = read(path.join(dir, 'prices.json'));
const problems = checkCases(cases);
if (problems.length) stop(`The cases are not ready:\n${problems.map(item => `- ${item}`).join('\n')}`);
if (flags.has('--check')) { console.log('The cases are ready.'); process.exit(0); }

const jobs = planJobs(cases), raw = fs.existsSync(rawFile) ? read(rawFile) : {};
const left = jobs.filter(job => !raw[job.key]?.done), cost = estimate(left, prices);
console.log(`${cost.calls} calls to make${jobs.length > left.length ? `, ${jobs.length - left.length} already saved` : ''}, about ${cost.tokens} tokens.`);
for (const [model, row] of Object.entries(cost.models)) console.log(`  ${model}: ${row.calls} calls, ${row.cost === null ? 'price missing' : `about ${row.cost.toFixed(4)} USD`}`);
if (cost.missing.length) stop(`Add these prices to prices.json, with their source and date: ${cost.missing.join(', ')}`);
console.log(`Estimated cost: about ${cost.total.toFixed(4)} USD. The run stops at twice the estimated tokens.`);
if (!flags.has('--yes')) stop('Nothing was called. Add --yes to run it.', 2);
if (!process.env.NEBIUS_API_KEY?.trim()) stop('NEBIUS_API_KEY is not set.', 2);

// Every call uses the app's own prompts and checks. One budget covers all the models. The extra
// 40,000 is what four calls at once hold for their longest possible answers while they run.
const env = { ...process.env, AI_PROVIDER: 'nebius', NEBIUS_DAILY_TOKEN_BUDGET: String(cost.tokens * 2 + 40_000) };
const budget = createTokenBudget({ env });
if (left.length) {
  let listed;
  try {
    const response = await fetch(new URL('models', getTask('translate', env).baseURL), { headers: { authorization: `Bearer ${env.NEBIUS_API_KEY.trim()}` }, signal: AbortSignal.timeout(20_000) });
    if (!response.ok) stop(`Listing the models failed: HTTP ${response.status}`);
    listed = new Set((await response.json()).data.map(item => item.id));
  } catch (error) { stop(`Listing the models failed: ${error.name}`); }
  const gone = [...TEXT_MODELS, EMBED_MODEL].filter(model => !listed.has(model));
  if (gone.length) stop(`Not offered any more: ${gone.join(', ')}. Change the list in scripts/nebius-bench-lib.mjs.`);
}
const passages = new Map(cases.passages.map(item => [item.id, item]));
const gistOf = id => raw[jobs.find(job => job.type === 'gist' && job.passage === id).key]?.gist;
async function perform(job) {
  let line = {};
  const nebius = createNebius({ env, budget, model: job.model, log: text => { line = JSON.parse(text); } }), passage = passages.get(job.passage), result = {};
  try {
    if (job.type === 'translate') {
      const ai = createAi({ env, nebius, legacy: { translate: async () => { throw new Error('The bench uses Nebius only.'); } }, warn: () => {} });
      const payload = { text: passage.text, source: languageCode(passage.language) || 'auto', language: passage.language, target: job.target, nebiusOnly: true, ...(job.mode === 'locked' ? { keeps: passage.terms.map(term => ({ term, note: '' })) } : {}) };
      result.translation = (await ai.complete('translate', payload)).translation;
    } else if (job.type === 'gist') {
      result.gist = (await nebius.complete({ task: 'bridge', messages: [{ role: 'system', content: 'Summarise the story in two plain English sentences. Use only what it says. Answer only with this JSON: {"gist": "..."}.' }, { role: 'user', content: passage.text }], schema: { name: 'gist', schema: { type: 'object', properties: { gist: { type: 'string' } }, required: ['gist'], additionalProperties: false } } })).gist;
    } else {
      const input = job.of === 'original' ? passage.text : job.of === 'gist' ? gistOf(job.passage) : `Instruct: Given a search query, retrieve stories that are close in meaning\nQuery: ${cases.questions.filter(item => !item.placeholder)[job.question].q}`;
      if (!input) return { error: 'NO_GIST' };
      [result.vector] = await nebius.embed([input]);
    }
  } catch (error) { result.error = error.code || 'UNEXPECTED'; }
  // An answer that is not valid is a result. A network problem is not: it is tried again next time.
  return { ...result, done: !result.error || result.error === 'AI_BAD_RESPONSE', ms: line.ms ?? null, tokensIn: line.tokensIn ?? 0, tokensOut: line.tokensOut ?? 0 };
}
let count = 0;
for (const kind of [job => job.type === 'translate' || job.type === 'gist', job => job.type === 'embed']) {
  const queue = left.filter(kind);
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) { raw[job.key] = await perform(job); save(rawFile, raw); if (++count % 20 === 0) console.log(`${count}/${left.length}`); }
  }));
}
const answers = jobs.map(job => ({ ...job, tokensIn: 0, tokensOut: 0, ...raw[job.key] }));
const unfinished = answers.filter(item => !item.done);
if (unfinished.length) stop(`${unfinished.length} calls did not finish (${[...new Set(unfinished.map(item => item.error))].join(', ')}). Nothing was written. Run it again to continue.`);

const models = TEXT_MODELS.map(model => {
  const list = answers.filter(item => item.type === 'translate' && item.model === model);
  const kept = mode => list.filter(item => item.mode === mode).flatMap(item => item.translation ? checkKept(item.translation, passages.get(item.passage).terms) : passages.get(item.passage).terms.map(() => ({ ok: false })));
  const survived = mode => { const all = kept(mode); return { kept: all.filter(item => item.ok).length, of: all.length }; };
  const used = list.reduce((sum, item) => ({ tokensIn: sum.tokensIn + item.tokensIn, tokensOut: sum.tokensOut + item.tokensOut }), { tokensIn: 0, tokensOut: 0 });
  return { model, calls: list.length, plain: survived('plain'), locked: survived('locked'), validJson: list.filter(item => item.translation).length, medianSeconds: (median(list.map(item => item.ms)) ?? 0) / 1000, ...used, cost: costOf(model, used, prices) };
});
const questions = cases.questions.filter(item => !item.placeholder), vectors = of => answers.filter(item => item.type === 'embed' && item.of === of);
const search = Object.fromEntries(['original', 'gist'].map(of => {
  const right = [], best = []; let top3 = 0;
  for (const asked of vectors('question')) {
    const ranked = vectors(of).map(item => ({ id: item.passage, score: similarity(asked.vector, item.vector) })).sort((a, b) => b.score - a.score), expected = questions[asked.question].expect;
    if (ranked.slice(0, 3).some(item => item.id === expected)) top3++;
    right.push(ranked.find(item => item.id === expected).score); best.push(ranked.find(item => item.id !== expected).score);
  }
  return [of, { top3, of: questions.length, medianScoreOfRightStory: median(right), medianScoreOfBestWrongStory: median(best) }];
}));
save(path.join(dir, 'results.json'), { date: new Date().toISOString(), passages: cases.passages.length, models, search });
save(path.join(dir, 'results.md'), `# Bench results, ${new Date().toISOString().slice(0, 10)}

Written by \`scripts/nebius-bench.mjs\`. First answers only, without the retry that the app makes. A failed answer counts as losing every word.

| Model | Words kept, plain | Words kept, locked | Valid JSON | Median seconds | Cost, USD |
|---|---|---|---|---|---|
${models.map(row => `| ${row.model} | ${percent(row.plain.kept, row.plain.of)} | ${percent(row.locked.kept, row.locked.of)} | ${percent(row.validJson, row.calls)} | ${row.medianSeconds.toFixed(1)} | ${row.cost.toFixed(4)} |`).join('\n')}

| Search | Right story in the top 3 | Median score, right story | Median score, best wrong story |
|---|---|---|---|
${Object.entries(search).map(([of, row]) => `| ${of} | ${percent(row.top3, row.of)} | ${row.medianScoreOfRightStory.toFixed(3)} | ${row.medianScoreOfBestWrongStory.toFixed(3)} |`).join('\n')}

Translation quality needs fluent speakers. It is not in this table.
`);
// Filled sheets are never overwritten.
if (fs.existsSync(keyFile)) console.log('Rating sheets exist already and were left as they are.');
else { const { sheets, key } = makeSheets(cases, answers); for (const [target, csv] of Object.entries(sheets)) save(path.join(sheetsDir, `${target}.csv`), csv); save(keyFile, key); console.log(`Rating sheets: ${sheetsDir}`); }
console.log(`Results: ${path.join(dir, 'results.md')}`);
