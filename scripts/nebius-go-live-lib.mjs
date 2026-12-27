// The work behind nebius-go-live.mjs and nebius-scores.mjs, apart from them so that tests can run it
// with a fake Nebius. It uses the app's own code; only the stories and the storage are stand-ins.
import OpenAI from 'openai';
import { createAi } from '../server/ai/index.js';
import { aiError, createNebius } from '../server/ai/nebius.js';
import { getTask, TASK_NAMES } from '../server/ai/providers.js';
import { createBridges, embedText, fromElsewhere, isQuote, similarity, SIMILARITY_THRESHOLD } from '../server/bridge.js';
import { suggestKeeps } from '../server/keeps.js';
import { createStoryTranslator } from '../server/translate-story.js';
import { inText } from '../src/lib/keeps.js';

// A mistake cannot spend more than this in one run. The app's own daily budget is separate.
export const RUN_TOKENS = 60_000;
export const USUAL_TOKENS = 5_000;

// Invented for this check. "zorali" and "Mirefu" are not real words, and the regions only make the
// app treat the stories as coming from different countries.
export const STORIES = [
  { id: 'check-1', title: '', originalLanguage: 'English', region: 'Ghana', text: 'My aunt walked all day to Mirefu with a basket of zorali. On the road she met a stranger who had not eaten. She sat down, broke the zorali in two and gave the larger half away. She came home hungry, and she was singing.' },
  { id: 'check-2', title: '', originalLanguage: 'English', region: 'Kenya', text: 'A man knocked at our door during the storm. We had one loaf left. My father cut it and gave our visitor the bigger piece, then said he was not hungry. That night he laughed more than any of us.' },
  { id: 'check-3', title: '', originalLanguage: 'English', region: 'Morocco', text: 'The clock in the station stopped at noon. The mechanic opened it, cleaned four small wheels with a brush and turned the screw back. It has kept good time since.' },
];
const KEEPS = [{ story_id: 'check-1', term: 'zorali', kind: 'food', note: 'A word invented for this check.', sort: 0 }, { story_id: 'check-1', term: 'Mirefu', kind: 'place', note: '', sort: 1 }];

// Nothing older may answer for Nebius here, or a check could pass without it.
const noFallback = { translate: async () => { throw aiError('AI_PROVIDER_ERROR'); }, draft: async () => { throw aiError('AI_PROVIDER_ERROR'); } };
function connect({ env, fetchImpl, tokens = RUN_TOKENS }) {
  const settings = { ...env, AI_PROVIDER: 'nebius', NEBIUS_DAILY_TOKEN_BUDGET: String(tokens) };
  const calls = [];
  const nebius = createNebius({ env: settings, fetchImpl, log: line => calls.push(JSON.parse(line)) });
  return { settings, calls, ai: createAi({ env: settings, nebius, legacy: noFallback, warn: () => {} }) };
}

// say(line) prints. Returns { passed, failed, tokens }. Never prints the key or a provider's message.
export async function goLive({ env = process.env, fetchImpl, say = console.log } = {}) {
  const { settings, calls, ai } = connect({ env, fetchImpl });
  let passed = 0, failed = 0, tokens = 0;
  const spent = () => calls.splice(0).reduce((sum, call) => sum + (call.tokensIn || 0) + (call.tokensOut || 0), 0);
  // A step returns a short sentence, or throws one that starts with "!" for an answer that is not good enough.
  async function step(name, run) {
    const started = Date.now(); let ok = true, detail;
    try { detail = await run(); }
    catch (error) { ok = false; detail = error?.message?.startsWith('!') ? error.message.slice(1) : `failed (${String(error?.code || error?.status || error?.name || 'unknown').replace(/[^\w.-]/g, '').slice(0, 60)})`; }
    const used = spent(); tokens += used; if (ok) passed++; else failed++;
    say(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}  [${((Date.now() - started) / 1000).toFixed(1)} s, ${used} tokens]`);
    return ok;
  }
  const need = (condition, message) => { if (!condition) throw new Error(`!${message}`); };

  let models = [];
  const keyWorks = await step('1. Key', async () => {
    const client = new OpenAI({ apiKey: settings.NEBIUS_API_KEY.trim(), baseURL: getTask('translate', settings).baseURL, organization: null, project: null, maxRetries: 0, timeout: 30_000, logLevel: 'off', ...(fetchImpl ? { fetch: fetchImpl } : {}) });
    try { for await (const item of client.models.list()) models.push(item.id); }
    catch (error) { throw [401, 403].includes(error?.status) ? new Error('!Nebius refused the key. Copy it again, whole and without spaces.') : error; }
    return `accepted, ${models.length} models offered`;
  });
  if (!keyWorks) { say('The other checks need a working key, so they were not run.'); return { passed, failed, tokens }; }

  await step('2. Models', async () => {
    const wanted = [...new Set(TASK_NAMES.map(task => getTask(task, settings).model))], missing = wanted.filter(model => !models.includes(model));
    need(!missing.length, `not offered: ${missing.join(', ')}. Choose another one in server/ai/providers.js`);
    return wanted.join(', ');
  });

  await step('3. Translation with kept words', async () => {
    const translate = createStoryTranslator({ ai, store: { listKeeps: async () => KEEPS } });
    const result = await translate({ story: STORIES[0], field: 'text', target: 'fr' });
    need(result.provider === 'nebius' && result.translation !== STORIES[0].text, 'the text was not translated by Nebius');
    say(`      "${result.translation}"`);
    const lost = result.kept.filter(item => !item.ok).map(item => item.term);
    need(result.kept.length === 2 && !lost.length, `these words were lost: ${lost.join(', ')}. Readers would be told`);
    need(result.notes.find(item => item.term === 'zorali')?.note, 'the explanation was not translated. Readers would see the original one');
    return 'both words kept, explanation translated';
  });

  await step('4. Word suggestions', async () => {
    const words = await suggestKeeps(ai, { text: STORIES[0].text, originalLanguage: 'English' });
    need(words.length, 'no usable word was suggested');
    need(words.every(word => inText(STORIES[0].text, word.term)), 'a suggested word is not in the story');
    return words.map(word => word.term).join(', ');
  });

  let close = -1;
  await step('5. Closeness in meaning', async () => {
    const [first, second, third] = await ai.embed(STORIES.map(embedText));
    close = similarity(first, second); const far = similarity(first, third);
    need(close > far, `the related stories scored ${close.toFixed(3)}, the unrelated one ${far.toFixed(3)}`);
    return `related stories ${close.toFixed(3)}, unrelated ${far.toFixed(3)}; the limit is ${SIMILARITY_THRESHOLD}`;
  });

  await step('6. The Bridge with exact quotes', async () => {
    need(close === -1 || close >= SIMILARITY_THRESHOLD, `the related stories scored ${close.toFixed(3)}, under the limit of ${SIMILARITY_THRESHOLD}. Run node scripts/nebius-scores.mjs and choose the limit`);
    let row = null; const vectors = [];
    const store = { listEmbeddings: async () => vectors, saveEmbedding: async item => { vectors.push(item); return true; }, getBridge: async () => row, saveBridge: async item => { row = item; return true; } };
    const { match } = await createBridges({ ai, store, publicPosts: async () => STORIES, env: settings }).bridgeFor(STORIES[0].id);
    need(match, 'no bridge was made: the model found none, or its quotes were not exact');
    need(match.id === STORIES[1].id, 'the unrelated story was chosen');
    need(isQuote(match.quoteFrom, STORIES[0].text) && isQuote(match.quoteTo, STORIES[1].text), 'a quote is not exact');
    say(`      ${match.theme}: ${match.reason}`); say(`      "${match.quoteFrom}" / "${match.quoteTo}"`);
    return 'the related story, with two exact quotes';
  });
  return { passed, failed, tokens };
}

// Scores of every pair of public stories that the Bridge may link. For a person who chooses the limit.
export async function scorePairs({ posts, env = process.env, fetchImpl }) {
  const stories = posts.filter(post => String(post.text || '').trim() && post.access !== 'Community only');
  const { ai, calls } = connect({ env, fetchImpl, tokens: 500_000 }), vectors = [];
  for (let start = 0; start < stories.length; start += 16) vectors.push(...await ai.embed(stories.slice(start, start + 16).map(embedText)));
  const pairs = [];
  for (let a = 0; a < stories.length; a++) for (let b = a + 1; b < stories.length; b++) if (fromElsewhere(stories[a], stories[b])) pairs.push({ a: stories[a], b: stories[b], score: similarity(vectors[a], vectors[b]) });
  pairs.sort((one, two) => two.score - one.score);
  return { stories, pairs, tokens: calls.reduce((sum, call) => sum + (call.tokensIn || 0), 0) };
}
// How many stories would have at least one candidate, for each possible limit.
export function limits(pairs, values = [0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8]) {
  return values.map(limit => { const kept = pairs.filter(pair => pair.score >= limit); return { limit, pairs: kept.length, stories: new Set(kept.flatMap(pair => [pair.a.id, pair.b.id])).size }; });
}

// Asks on the terminal. Without one, only --yes starts a run that spends.
export async function agreed(question) {
  if (process.argv.includes('--yes')) return true;
  if (!process.stdin.isTTY) { console.log('Nothing was sent. Add --yes to run it.'); return false; }
  const { createInterface } = await import('node:readline/promises');
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await terminal.question(`${question} Type yes to continue: `); terminal.close();
  if (answer.trim().toLowerCase() === 'yes') return true;
  console.log('Nothing was sent.'); return false;
}
