// /try: compare a plain translation with one that keeps the author's words, without an account.
// A visitor chooses among our passages, our languages and our words. No text from a visitor is
// ever sent, and nothing about the visitor is stored.
//
// Passages live in server/try-passages.json. To replace a placeholder, set "placeholder" to false
// and fill in: text, language (a name from src/lib/languages.js, or the author's own name for it),
// author (as they want to be named), permission (how and when they agreed), and keeps:
// [{ "term", "kind", "note" }] in the author's own words. "saved" is optional: results of a real
// earlier run, by target language: { "fr": { "plain", "translation", "kept", "notes", "model" } }.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { languageCode } from '../src/lib/language-code.js';
import { checkKept, validateKeeps } from '../src/lib/keeps.js';
import { NEBIUS_LANGUAGES, nebiusOffers } from '../src/lib/nebius-languages.js';
import { translateLocked } from './ai/locked.js';
import { createRateLimit } from './rate-limit.js';

const FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'try-passages.json');
const MAX_TEXT = 1_500;
const MAX_CACHED = 500;

// Returns the passages, or throws with the reason. A passage without a written permission never loads.
export function checkPassages(list) {
  const ids = new Set();
  return list.map(item => {
    const fail = reason => { throw new Error(`Passage ${item?.id || '?'}: ${reason}`); };
    if (!/^[\w-]{1,40}$/.test(item?.id || '') || ids.has(item.id)) fail('needs its own id.');
    ids.add(item.id);
    if (item.placeholder) return { id: item.id, placeholder: true, title: String(item.title || ''), text: String(item.text || '') };
    for (const field of ['title', 'author', 'permission', 'language', 'text']) if (!String(item[field] || '').trim()) fail(`"${field}" is missing.`);
    if (/placeholder/i.test(`${item.title} ${item.text}`)) fail('still contains placeholder text.');
    if (item.text.length > MAX_TEXT) fail(`is longer than ${MAX_TEXT} characters.`);
    const { keeps, error } = validateKeeps(item.keeps, item.text);
    if (error || !keeps.length || keeps.length !== item.keeps.length) fail(error || 'needs words to keep, each written exactly as in the text.');
    return { id: item.id, title: item.title, author: item.author, language: item.language, text: item.text, keeps, saved: item.saved || {} };
  });
}
export const loadPassages = (file = process.env.STORY_TRY_PASSAGES_FILE || FILE) => checkPassages(JSON.parse(fs.readFileSync(file, 'utf8')));
export const hasPlaceholders = passages => passages.some(item => item.placeholder);

export function mountTry(app, { ai, passages = loadPassages(), limit = createRateLimit('try', { ip: [10, 60 * 60_000] }, { message: 'You have used your 10 live runs for this hour.' }) }) {
  const cache = new Map(), running = new Map();
  const live = () => ai.status().active === 'nebius';
  app.get('/api/try', (_req, res) => res.set('Cache-Control', 'no-store').json({
    live: live(), languages: NEBIUS_LANGUAGES,
    passages: passages.map(item => item.placeholder ? item : { id: item.id, title: item.title, author: item.author, language: item.language, languageCode: languageCode(item.language), text: item.text, keeps: item.keeps, saved: Object.keys(item.saved) }),
  }));

  // body: { passageId, target, keep: [positions in the passage's list], savedOnly }
  app.post('/api/try', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    const { passageId, target, keep, savedOnly } = req.body || {};
    const passage = passages.find(item => item.id === passageId);
    if (!passage) return res.status(404).json({ error: 'Choose one of the passages.' });
    if (passage.placeholder) return res.status(409).json({ error: 'This passage is not ready yet.' });
    const source = languageCode(passage.language);
    if (typeof target !== 'string' || !nebiusOffers(target) || target === source) return res.status(400).json({ error: 'Choose one of the languages.' });
    if (!Array.isArray(keep) || keep.length > passage.keeps.length || keep.some(index => !Number.isInteger(index) || !passage.keeps[index])) return res.status(400).json({ error: 'Choose among the words of this passage.' });
    const chosen = [...new Set(keep)].sort((a, b) => a - b);
    const key = `${passage.id}|${target}|${chosen.join()}`;
    if (cache.has(key)) return res.json({ ...cache.get(key), saved: true });
    const file = Object.hasOwn(passage.saved, target) ? passage.saved[target] : null;
    const saved = file && { plain: file.plain, plainKept: checkKept(file.plain, passage.keeps.map(item => item.term)), translation: file.translation, kept: checkKept(file.translation, passage.keeps.map(item => item.term)), notes: withNotes(passage.keeps, file.notes), model: file.model, saved: true, allWords: true };
    if (savedOnly || !live()) return saved ? res.json(saved) : res.status(503).json({ error: 'There is no saved result for this language, and a live run is not possible right now.' });
    req.tryRun = { passage, target, source, chosen, key, saved };
    // Past the limit, a visitor still gets the saved result when there is one.
    if (!saved) return limit(req, res, next);
    let allowed = false;
    limit(req, { set: () => {}, status: () => ({ json: () => {} }) }, () => { allowed = true; });
    return allowed ? next() : res.json(saved);
  }, async (req, res) => {
    const { passage, target, source, chosen, key, saved } = req.tryRun;
    const keeps = chosen.map(index => passage.keeps[index]), payload = { text: passage.text, source, target, language: passage.language, nebiusOnly: true };
    const run = async () => {
      const [plain, locked] = await Promise.all([ai.complete('translate', payload), translateLocked(ai, 'translate', { ...payload, keeps })]);
      return { plain: plain.translation, plainKept: checkKept(plain.translation, keeps.map(item => item.term)), translation: locked.translation, kept: locked.kept, notes: withNotes(keeps, locked.notes), model: locked.model };
    };
    try {
      if (!running.has(key)) running.set(key, run().finally(() => running.delete(key)));
      const result = await running.get(key);
      if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value);
      cache.set(key, result);
      return res.json({ ...result, saved: false });
    } catch (error) {
      console.warn('try failed', error?.code || 'unexpected');
      return saved ? res.json(saved) : res.status(502).json({ error: 'Translation is not available right now.' });
    }
  });
}

const withNotes = (keeps, notes = []) => keeps.map(({ term, note }) => ({ term, original: note, note: notes.find(item => item.term === term)?.note || '' }));
