// Translates a saved story for a reader. Works from a story the caller has already been allowed
// to read; it never takes free text. Nebius results are saved and reused until the source changes.
import crypto from 'node:crypto';
import { languageCode } from '../src/lib/language-code.js';

export const TRANSLATABLE_FIELDS = ['text', 'translation'];
// The older providers were always sent at most this much. Nebius gets the whole text in parts.
const LEGACY_MAX_CHARS = 5000;
export const PART_CHARS = 5000;
const MEMORY_MAX = 800;
// Raise this when the translation instructions change, so saved rows are made again.
const RECIPE = 1;

// Splits long text at paragraph breaks, then at sentences or spaces if one paragraph is too long.
// Joining the parts gives back exactly the original text.
export function splitText(text, size = PART_CHARS) {
  const parts = [];
  let rest = String(text);
  while (rest.length > size) {
    const head = rest.slice(0, size);
    const after = mark => { const at = head.lastIndexOf(mark); return at < size * 0.3 ? 0 : at + mark.length; };
    let cut = after('\n\n') || after('\n') || Math.max(after('. '), after('! '), after('? '), after('። ')) || after(' ') || size;
    // Do not cut a character such as an emoji in half.
    if (/[\uD800-\uDBFF]/.test(rest[cut - 1])) cut -= 1;
    parts.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  if (rest) parts.push(rest);
  return parts;
}

// Covers everything that can change the translation. When it no longer matches, a row is stale.
export const sourceHash = ({ text, title, language }) => crypto.createHash('sha256').update(JSON.stringify([RECIPE, text.normalize('NFC'), String(title || ''), String(language || '')]), 'utf8').digest('hex');

// story: { id, title, originalLanguage, text, translationLanguage, translation }
export function createStoryTranslator({ ai, store = {} }) {
  const memory = new Map();     // Nebius results, for when the table is missing or the database is down
  const running = new Map();    // the same request from two readers is paid for once
  const remember = (key, value) => { memory.delete(key); memory.set(key, value); if (memory.size > MEMORY_MAX) memory.delete(memory.keys().next().value); };
  const answer = row => ({ translation: row.translation, provider: 'nebius', model: row.model, detected: '' });

  async function translateParts(text, source, target, language) {
    const done = [];
    for (const part of splitText(text)) {
      if (!part.trim()) { done.push(part); continue; }
      const result = await ai.complete('translate', { text: part, source, target, language });
      if (result.provider !== 'nebius') return { result };
      // The model trims its answer; put the spacing between parts back.
      done.push(part.match(/^\s*/)[0] + result.translation + part.match(/\s*$/)[0]);
      done.model = result.model;
    }
    return { translation: done.join('').trim(), model: done.model };
  }

  async function run({ key, hash, story, field, text, source, target, language }) {
    const saved = await Promise.resolve(store.getStoryTranslation?.(story.id, field, target)).catch(() => null);
    if (saved?.source_hash === hash) { remember(key, saved); return answer(saved); }
    const made = await translateParts(text, source, target, language);
    // One provider answers the whole text. If an older one stepped in, use it for everything and
    // do not save it: a saved row always means "Nebius wrote this".
    if (made.result) {
      const whole = text.slice(0, LEGACY_MAX_CHARS);
      const { translation, provider, detected = '' } = splitText(text).length === 1 ? made.result : await ai.legacy('translate', { text: whole, source, target });
      return { translation, provider, detected };
    }
    const row = { story_id: story.id, field, target, source_hash: hash, model: made.model, translation: made.translation, notes: [], kept: [] };
    remember(key, row);
    // A reader who already has the translation should not see an error because saving failed.
    await Promise.resolve(store.saveStoryTranslation?.(row)).catch(() => console.warn('story translation could not be saved'));
    return answer(row);
  }

  return async function translateStory({ story, field, target }) {
    const text = String(story[field] || '');
    const language = field === 'text' ? story.originalLanguage : story.translationLanguage;
    const source = languageCode(language) || 'auto';
    if (source === target) return { translation: text, provider: 'none', detected: source };
    const hash = sourceHash({ text, title: story.title, language });
    const key = `${story.id}|${field}|${target}`;
    const known = memory.get(key);
    if (known?.source_hash === hash) return answer(known);
    const job = `${key}|${hash}`;
    if (!running.has(job)) running.set(job, run({ key, hash, story, field, text, source, target, language: String(language || '').slice(0, 80) }).finally(() => running.delete(job)));
    return running.get(job);
  };
}
