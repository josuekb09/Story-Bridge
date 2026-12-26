// Translates a saved story for a reader. Works from a story the caller has already been allowed
// to read; it never takes free text. Nebius results are saved and reused until the source changes.
import crypto from 'node:crypto';
import { languageCode } from '../src/lib/language-code.js';
import { checkKept, keepsInText } from '../src/lib/keeps.js';
import { nebiusOffers } from '../src/lib/nebius-languages.js';
import { translateLocked } from './ai/locked.js';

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
export const sourceHash = ({ text, title, language, keeps = [] }) => crypto.createHash('sha256').update(JSON.stringify([RECIPE, text.normalize('NFC'), String(title || ''), String(language || ''), keeps.map(({ term, note }) => [term, note || ''])]), 'utf8').digest('hex');

// story: { id, title, originalLanguage, text, translationLanguage, translation }
export function createStoryTranslator({ ai, store = {} }) {
  const memory = new Map();     // Nebius results, for when the table is missing or the database is down
  const running = new Map();    // the same request from two readers is paid for once
  const remember = (key, value) => { memory.delete(key); memory.set(key, value); if (memory.size > MEMORY_MAX) memory.delete(memory.keys().next().value); };
  // notes carry the author's own words beside the translated ones, so the reader can see both.
  const withKeeps = (result, keeps) => keeps.length ? { ...result, kept: result.kept, notes: keeps.map(({ term, kind, note }) => ({ term, kind, original: note, note: result.notes?.find(item => item.term === term)?.note || '' })) } : (({ kept: _kept, notes: _notes, ...rest }) => rest)(result);
  const answer = (row, keeps) => withKeeps({ translation: row.translation, provider: 'nebius', model: row.model, detected: '', notes: row.notes, kept: row.kept }, keeps);

  async function translateParts(text, payload) {
    const done = [], kept = new Map(), notes = new Map();
    let model = '';
    for (const part of splitText(text)) {
      if (!part.trim()) { done.push(part); continue; }
      const result = await translateLocked(ai, 'translate', { ...payload, text: part });
      if (result.provider !== 'nebius') return { result };
      // The model trims its answer; put the spacing between parts back.
      done.push(part.match(/^\s*/)[0] + result.translation + part.match(/\s*$/)[0]);
      for (const { term, ok } of result.kept) kept.set(term, (kept.get(term) ?? true) && ok);
      for (const { term, note } of result.notes) if (!notes.has(term)) notes.set(term, note);
      model = result.model;
    }
    return { translation: done.join('').trim(), model, kept: [...kept].map(([term, ok]) => ({ term, ok })), notes: [...notes].map(([term, note]) => ({ term, note })) };
  }

  async function run({ key, hash, story, field, text, keeps, source, target, language }) {
    const saved = await Promise.resolve(store.getStoryTranslation?.(story.id, field, target)).catch(() => null);
    if (saved?.source_hash === hash) { remember(key, saved); return answer(saved, keeps); }
    const made = await translateParts(text, { keeps, source, target, language });
    // One provider answers the whole text. If an older one stepped in, use it for everything and
    // do not save it: a saved row always means "Nebius wrote this". Its words are checked too.
    if (made.result) {
      const { translation, provider, detected = '' } = splitText(text).length === 1 ? made.result : await ai.legacy('translate', { text: text.slice(0, LEGACY_MAX_CHARS), source, target });
      const sent = text.slice(0, LEGACY_MAX_CHARS);
      return withKeeps({ translation, provider, detected, notes: [], kept: checkKept(translation, keepsInText(sent, keeps).map(keep => keep.term)) }, keeps);
    }
    const row = { story_id: story.id, field, target, source_hash: hash, model: made.model, translation: made.translation, notes: made.notes, kept: made.kept };
    remember(key, row);
    // A reader who already has the translation should not see an error because saving failed.
    await Promise.resolve(store.saveStoryTranslation?.(row)).catch(() => console.warn('story translation could not be saved'));
    return answer(row, keeps);
  }

  return async function translateStory({ story, field, target }) {
    const text = String(story[field] || '');
    const language = field === 'text' ? story.originalLanguage : story.translationLanguage;
    const source = languageCode(language) || 'auto';
    if (source === target) return { translation: text, provider: 'none', detected: source };
    // Not knowing the author's kept words is not the same as there being none, so an error here
    // stops the translation instead of quietly dropping them.
    if (!nebiusOffers(target)) throw new Error('This language is not offered.');
    const keeps = keepsInText(text, await store.listKeeps?.([story.id]));
    const hash = sourceHash({ text, title: story.title, language, keeps });
    const key = `${story.id}|${field}|${target}`;
    const known = memory.get(key);
    if (known?.source_hash === hash) return answer(known, keeps);
    const job = `${key}|${hash}`;
    if (!running.has(job)) running.set(job, run({ key, hash, story, field, text, keeps, source, target, language: String(language || '').slice(0, 80) }).finally(() => running.delete(job)));
    return running.get(job);
  };
}
