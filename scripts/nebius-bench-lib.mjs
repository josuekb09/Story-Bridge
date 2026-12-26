// The parts of the bench that call nothing: checking cases, estimating cost, scoring, rating sheets.
import crypto from 'node:crypto';
import { findLanguage } from '../src/lib/languages.js';
import { languageCode } from '../src/lib/language-code.js';
import { inText } from '../src/lib/keeps.js';

export const TEXT_MODELS = ['Qwen/Qwen3-30B-A3B-Instruct-2507', 'deepseek-ai/DeepSeek-V4.1-Flash-1017', 'zai-org/GLM-5.3-Flash', 'nvidia/Nemotron-3.5-Super-VL'];
export const EMBED_MODEL = 'Qwen/Qwen3-Embedding-8B';
export const MINIMUM = { passages: 12, languages: 4, questions: 15 };
const PROMPT_TOKENS = 450; // our instructions, rounded up
const tokens = text => Math.ceil(String(text).length / 2); // a high guess, as in server/ai/nebius.js

export const targetsOf = (passage, cases) => (passage.targets || cases.targets || []).filter(code => code !== languageCode(passage.language));

// Every problem that stops a run, in plain words.
export function checkCases(cases) {
  const problems = [], ids = new Set(), passages = cases?.passages || [], questions = cases?.questions || [];
  const text = value => typeof value === 'string' && value.trim() && !/placeholder/i.test(value);
  for (const [at, item] of passages.entries()) {
    const say = reason => problems.push(`Passage ${item?.id || at + 1}: ${reason}`);
    if (item?.placeholder) { say('is a placeholder.'); continue; }
    if (!/^[\w-]{1,40}$/.test(item?.id || '') || ids.has(item.id)) say('needs its own id.');
    ids.add(item?.id);
    for (const field of ['language', 'author', 'permission', 'text']) if (!text(item?.[field])) say(`"${field}" is missing or a placeholder.`);
    if (!Array.isArray(item?.terms) || !item.terms.length) say('needs hand-marked terms.');
    else for (const term of item.terms) if (typeof term !== 'string' || !inText(item.text, term)) say(`the term "${term}" is not in the text exactly as written.`);
    const targets = item?.targets || cases.targets || [];
    for (const code of targets) if (!findLanguage(code)) say(`"${code}" is not a language code we know.`);
    if (!targetsOf(item, cases).length) say('has no target language other than its own.');
  }
  for (const [at, item] of questions.entries()) {
    if (item?.placeholder || !text(item?.q)) problems.push(`Question ${at + 1}: is empty or a placeholder.`);
    else if (!ids.has(item.expect)) problems.push(`Question ${at + 1}: expects "${item.expect}", which is not a passage.`);
  }
  const languages = new Set(passages.filter(item => !item?.placeholder && text(item?.language)).map(item => languageCode(item.language) || item.language.trim().toLowerCase()));
  if (ids.size < MINIMUM.passages) problems.push(`${ids.size} real passages; at least ${MINIMUM.passages} are needed.`);
  if (languages.size < MINIMUM.languages) problems.push(`${languages.size} source languages; at least ${MINIMUM.languages} are needed.`);
  const real = questions.filter(item => !item?.placeholder).length;
  if (real < MINIMUM.questions) problems.push(`${real} real search questions; at least ${MINIMUM.questions} are needed.`);
  return problems;
}

// One job per call. The key says what was asked, so changed cases are never mixed with old answers.
export function planJobs(cases, models = TEXT_MODELS) {
  const jobs = [], key = parts => crypto.createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 24);
  const passages = cases.passages.filter(item => !item.placeholder), questions = cases.questions.filter(item => !item.placeholder);
  for (const model of models) for (const passage of passages) for (const target of targetsOf(passage, cases)) for (const mode of ['plain', 'locked']) {
    jobs.push({ type: 'translate', key: key([model, passage.text, passage.language, passage.terms, target, mode]), model, passage: passage.id, target, mode, tokensIn: PROMPT_TOKENS + tokens(passage.text), tokensOut: tokens(passage.text) + 60 });
  }
  for (const passage of passages) jobs.push({ type: 'gist', key: key(['gist', models[0], passage.text]), model: models[0], passage: passage.id, tokensIn: 150 + tokens(passage.text), tokensOut: 120 });
  for (const passage of passages) jobs.push({ type: 'embed', of: 'original', key: key(['embed', passage.text]), model: EMBED_MODEL, passage: passage.id, tokensIn: tokens(passage.text), tokensOut: 0 });
  for (const passage of passages) jobs.push({ type: 'embed', of: 'gist', key: key(['embed-gist', models[0], passage.text]), model: EMBED_MODEL, passage: passage.id, tokensIn: 120, tokensOut: 0 });
  for (const [question, item] of questions.entries()) jobs.push({ type: 'embed', of: 'question', key: key(['question', item.q]), model: EMBED_MODEL, question, tokensIn: 40 + tokens(item.q), tokensOut: 0 });
  return jobs;
}

export function estimate(jobs, prices) {
  const models = {}, missing = [];
  for (const job of jobs) { const row = models[job.model] ||= { calls: 0, tokensIn: 0, tokensOut: 0 }; row.calls++; row.tokensIn += job.tokensIn; row.tokensOut += job.tokensOut; }
  let total = 0;
  for (const [model, row] of Object.entries(models)) { row.cost = costOf(model, row, prices); if (row.cost === null) missing.push(model); else total += row.cost; }
  return { models, missing, total, calls: jobs.length, tokens: Object.values(models).reduce((sum, row) => sum + row.tokensIn + row.tokensOut, 0) };
}
export function costOf(model, { tokensIn, tokensOut }, prices) {
  const price = prices?.models?.[model];
  if (!Number.isFinite(price?.in) || !Number.isFinite(price?.out) || price.in < 0 || price.out < 0 || !price.source || !price.checked) return null;
  return (tokensIn * price.in + tokensOut * price.out) / 1_000_000;
}

export const median = values => { const list = values.filter(Number.isFinite).sort((a, b) => a - b); if (!list.length) return null; const half = list.length >> 1; return list.length % 2 ? list[half] : (list[half - 1] + list[half]) / 2; };

// CSV that opens in any spreadsheet. A cell that could run as a formula is made plain text.
const cell = value => { let text = String(value ?? ''); if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`; return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text; };
export const toCsv = rows => `\uFEFF${rows.map(row => row.map(cell).join(',')).join('\r\n')}\r\n`;
export function fromCsv(source) {
  const text = source.replace(/^\uFEFF/, ''), rows = []; let row = [], value = '', quoted = false;
  const mark = (/^[^\r\n]*/.exec(text)[0].match(/;/g) || []).length > 3 ? ';' : ','; // some spreadsheets save with ";"
  for (let at = 0; at < text.length; at++) {
    const char = text[at];
    if (quoted) { if (char === '"' && text[at + 1] === '"') { value += '"'; at++; } else if (char === '"') quoted = false; else value += char; }
    else if (char === '"') quoted = true;
    else if (char === mark) { row.push(value); value = ''; }
    else if (char === '\n') { row.push(value.replace(/\r$/, '')); rows.push(row); row = []; value = ''; }
    else value += char;
  }
  if (value || row.length) rows.push([...row, value]);
  return rows;
}

const HEADER = ['row', 'original language', 'original', 'translation', 'rating: 1 wrong, 2 understandable, 3 good', 'comment', 'speaker name'];
// One sheet per target language. Rows are shuffled and carry a code, never a model name.
export function makeSheets(cases, answers, random = crypto.randomInt) {
  const sheets = {}, key = {}, byId = new Map(cases.passages.map(item => [item.id, item]));
  for (const answer of answers.filter(item => item.type === 'translate' && item.mode === 'locked' && item.translation)) (sheets[answer.target] ||= []).push(answer);
  const out = {};
  for (const [target, list] of Object.entries(sheets)) {
    for (let at = list.length - 1; at > 0; at--) { const other = random(at + 1); [list[at], list[other]] = [list[other], list[at]]; }
    out[target] = toCsv([HEADER, ...list.map((answer, at) => { const code = `${target}-${at + 1}`; key[code] = { model: answer.model, passage: answer.passage, target }; const passage = byId.get(answer.passage); return [code, passage.language, passage.text, answer.translation, '', '', '']; })]);
  }
  return { sheets: out, key };
}
// Only a row with a number from 1 to 3 and a speaker's name counts.
export function readRatings(files, key) {
  const ratings = [], ignored = [];
  for (const file of files) for (const row of fromCsv(file).slice(1)) {
    if (!row[0]) continue;
    const score = Number(row[4]), speaker = String(row[6] || '').trim();
    if (!String(row[4] || '').trim()) continue;
    if (!Object.hasOwn(key, row[0]) || ![1, 2, 3].includes(score) || !speaker) ignored.push(row[0]);
    else ratings.push({ ...key[row[0]], row: row[0], score, speaker, comment: row[5] || '' });
  }
  const groups = {};
  for (const item of ratings) (groups[`${item.target}|${item.model}`] ||= []).push(item);
  return { ignored, count: ratings.length, summary: Object.values(groups).map(list => ({ target: list[0].target, model: list[0].model, ratings: list.length, speakers: [...new Set(list.map(item => item.speaker))], average: list.reduce((sum, item) => sum + item.score, 0) / list.length, wrong: list.filter(item => item.score === 1).length })) };
}
