// "Find words to keep": a model points at words in the author's story and asks about them.
// It never says what a word means. Only the author does, in their own note.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanTerm, inText, KEEP_KINDS, MAX_TERM_CHARS, nfc } from '../src/lib/keeps.js';
import { AppError } from './ai/nebius.js';

const promptPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../prompts/keep-words.md');
export const KEEP_PROMPT = fs.readFileSync(promptPath, 'utf8').trim();
export const MAX_SUGGESTIONS = 8;
const MAX_QUESTION_CHARS = 200;

const SCHEMA = {
  name: 'words_to_keep',
  schema: {
    type: 'object', additionalProperties: false, required: ['words'],
    properties: { words: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['term', 'kind', 'question'], properties: { term: { type: 'string' }, kind: { type: 'string', enum: KEEP_KINDS }, question: { type: 'string' } } } } },
  },
};

// The prompt forbids explanations, but a prompt is not a guarantee. This drops the shapes an
// explanation usually takes: more than one sentence, brackets, quotes of a meaning, or the word
// followed by "is", "means", a comma or a dash. It cannot catch every wording, so when in doubt it
// returns '' and the author sees our own neutral question instead.
export function safeQuestion(value, term) {
  const question = nfc(value).replace(/\s+/g, ' ').trim();
  if (!question || question.length > MAX_QUESTION_CHARS || !/^[^.!?;:()[\]{}–—]+\?$/u.test(question.replaceAll(term, '')) || /\b(means?|meaning|called|known as|refers?|traditional|typical|sacred|ancient|tribal|tribe|custom|i\.?e|such as|a kind of|a type of|a form of)\b/i.test(question.replaceAll(term, ''))) return '';
  const at = question.toLowerCase().indexOf(term.toLowerCase());
  if (at >= 0 && /^["'”’*]*\s*(,|-|=|\/|\b(is|are|was|were|or|as)\b)/i.test(question.slice(at + term.length))) return '';
  return question;
}

export function cleanSuggestions(words, text) {
  const out = [], seen = new Set();
  for (const item of Array.isArray(words) ? words : []) {
    const term = cleanTerm(item?.term);
    if (!term || term.length > MAX_TERM_CHARS || seen.has(term) || !inText(text, term)) continue;
    seen.add(term);
    out.push({ term, kind: KEEP_KINDS.includes(item.kind) ? item.kind : 'other', question: safeQuestion(item.question, term) });
    if (out.length === MAX_SUGGESTIONS) break;
  }
  return out;
}

export async function suggestKeeps(ai, { text, originalLanguage }) {
  const { words } = await ai.ask('suggest', {
    schema: SCHEMA,
    messages: [
      { role: 'system', content: `${KEEP_PROMPT}\n\nAnswer only with this JSON: {"words": [{"term": "...", "kind": "${KEEP_KINDS.join('|')}", "question": "..."}]}.` },
      { role: 'user', content: `Language of the story: ${String(originalLanguage || 'not stated').replace(/\s+/g, ' ')}\n\nStory:\n${text}` },
    ],
  });
  return cleanSuggestions(words, text);
}

// guards: the session check and the limits. Free text is accepted here because the story is not
// saved yet, so this route always needs an account.
export function mountKeepSuggestions(app, { ai, guards }) {
  app.post('/api/keeps/suggest', ...guards, async (req, res) => {
    const { text, originalLanguage } = req.body || {};
    if (typeof text !== 'string' || !text.trim() || text.length > 12_000 || typeof originalLanguage !== 'string' || originalLanguage.length > 80) return res.status(400).json({ error: 'Write your story first.' });
    res.set('Cache-Control', 'no-store');
    try { return res.json({ suggestions: await suggestKeeps(ai, { text, originalLanguage }) }); }
    catch (error) {
      console.warn('keep suggestions failed', error?.code || 'unexpected');
      if (error?.code === 'AI_BUDGET_SPENT') return res.status(503).json({ error: 'AI has reached its limit for today. You can add words yourself, or try again tomorrow.', code: 'AI_BUDGET_SPENT' });
      return res.status(error instanceof AppError ? error.status : 502).json({ error: 'Suggestions are not available right now. You can add words yourself.' });
    }
  });
}
