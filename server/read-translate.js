// Reader-side translation: "Read in my language" on every post.
// Owner: Claude (see docs/COLLAB.md).
// POST /api/read-translate { storyId, field, target } -> { translation, provider, detected, model? }
// field is "text" (the story) or "translation" (the author's own translation of it).
// readTranslate below is the legacy provider: Google Translate public endpoint, then MyMemory.
// server/ai/index.js decides whether Nebius or legacy answers. The original is never replaced.
import { LANGUAGES } from '../src/lib/languages.js';
import { clientIp } from './rate-limit.js';
import { TRANSLATABLE_FIELDS } from './translate-story.js';

const CODES = new Set(LANGUAGES.map(l => l.code));
const cache = new Map();          // key -> { translation, provider, detected }
const CACHE_MAX = 800;
const windows = new Map();        // ip -> { count, until }
const LIMIT = 80, WINDOW_MS = 10 * 60 * 1000;

function chunks(text, size) {
  const out = []; let rest = String(text);
  while (rest.length > size) {
    let cut = Math.max(rest.lastIndexOf('\n', size), rest.lastIndexOf('. ', size), rest.lastIndexOf('! ', size), rest.lastIndexOf('? ', size));
    if (cut < size * 0.4) cut = rest.lastIndexOf(' ', size);
    if (cut < 1) cut = size;
    out.push(rest.slice(0, cut + 1)); rest = rest.slice(cut + 1);
  }
  if (rest) out.push(rest);
  return out;
}

async function google(text, source, target, fetchImpl) {
  let detected = '';
  const parts = [];
  for (const part of chunks(text, 600)) {
    if (!part.trim()) { parts.push(part); continue; }
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&sl=${encodeURIComponent(source || 'auto')}&tl=${encodeURIComponent(target)}&q=${encodeURIComponent(part)}`;
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'Mozilla/5.0 StoryBridge/1.0' } });
    if (!res.ok) throw new Error(`google-${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data?.[0])) throw new Error('google-shape');
    parts.push(data[0].map(row => row?.[0] || '').join(''));
    if (!detected && typeof data[2] === 'string') detected = data[2];
  }
  // keep paragraph breaks that sat between chunks
  return { translation: parts.join(/\n$/.test(parts[0] || '') ? '' : ' ').replace(/ +\n/g, '\n').trim(), detected };
}

// Second Google endpoint (the one Chrome's dictionary extension uses). It is often still
// available when translate.googleapis.com refuses a shared datacenter address.
async function googleDict(text, source, target, fetchImpl) {
  let detected = '';
  const parts = [];
  for (const part of chunks(text, 600)) {
    if (!part.trim()) { parts.push(part); continue; }
    const url = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=${encodeURIComponent(source || 'auto')}&tl=${encodeURIComponent(target)}&q=${encodeURIComponent(part)}`;
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'Mozilla/5.0 StoryBridge/1.0' } });
    if (!res.ok) throw new Error(`google-dict-${res.status}`);
    const data = await res.json();
    // sl=auto -> [["translation","en"]]; a known source -> ["translation"]
    const first = Array.isArray(data) ? data[0] : null;
    const value = Array.isArray(first) ? first[0] : first;
    if (typeof value !== 'string') throw new Error('google-dict-shape');
    if (!detected && Array.isArray(first) && typeof first[1] === 'string') detected = first[1];
    parts.push(value);
  }
  return { translation: parts.join(' ').replace(/ +\n/g, '\n').trim(), detected };
}

async function myMemory(text, source, target, fetchImpl) {
  const parts = [];
  for (const part of chunks(text, 450)) {
    if (!part.trim()) continue;
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(part)}&langpair=${encodeURIComponent(source || 'autodetect')}|${encodeURIComponent(target)}`;
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`mymemory-${res.status}`);
    const data = await res.json();
    const value = data?.responseData?.translatedText;
    if (!value || Number(data?.responseStatus) !== 200 || /MYMEMORY WARNING|INVALID LANGUAGE/i.test(value)) throw new Error('mymemory-failed');
    parts.push(value);
  }
  return { translation: parts.join(' ').trim(), detected: '' };
}

export async function readTranslate({ text, source, target }, fetchImpl = fetch) {
  const key = `${source}|${target}|${text}`;
  if (cache.has(key)) return cache.get(key);
  const errors = [];
  for (const [provider, run] of [['google', google], ['google-dict', googleDict], ['mymemory', myMemory]]) {
    try {
      const { translation, detected } = await run(text, source, target, fetchImpl);
      if (!translation) throw new Error(`${provider}-empty`);
      const result = { translation, provider, detected };
      cache.set(key, result);
      if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
      return result;
    } catch (error) { errors.push(error?.message || String(error)); }
  }
  throw Object.assign(new Error('translation-unavailable'), { details: errors });
}

// Reader translation of a saved story. The browser names a story; it never sends text, so nobody
// can use the site's credit to translate something else.
// identify: middleware that sets req.account when there is a session.
// loadStory(req, id): { story } when this visitor may read it, otherwise { status, error }.
// translateStory: see server/translate-story.js.
// privateLimit: extra rate limit for a story that only its author can read. Without it, one account
// could write drafts and translate them until the day's tokens are gone.
export function mountReadTranslate(app, { identify = (_req, _res, next) => next(), loadStory, translateStory, privateLimit = (_req, _res, next) => next() }) {
  app.post('/api/read-translate', identify, async (req, res) => {
    const ip = clientIp(req);
    const now = Date.now();
    let w = windows.get(ip);
    if (!w || w.until <= now) { w = { count: 0, until: now + WINDOW_MS }; windows.set(ip, w); }
    if (++w.count > LIMIT) return res.status(429).json({ error: 'Too many translations. Please wait a few minutes.' });
    if (windows.size > 10_000) windows.clear();
    res.set('Cache-Control', 'no-store');

    const { storyId, field = 'text', target, text } = req.body || {};
    if (text !== undefined || typeof storyId !== 'string' || !/^[\w-]{1,128}$/.test(storyId)) return res.status(400).json({ error: 'Choose a story to translate.' });
    if (!TRANSLATABLE_FIELDS.includes(field)) return res.status(400).json({ error: 'Choose which text to translate.' });
    if (typeof target !== 'string' || !CODES.has(target)) return res.status(400).json({ error: 'Unknown target language.' });
    try {
      const { story, status, error, onlyAuthor } = await loadStory(req, storyId);
      if (!story) return res.status(status || 404).json({ error: error || 'This story could not be found.' });
      if (!String(story[field] || '').trim()) return res.status(400).json({ error: 'Nothing to translate.' });
      if (onlyAuthor) {
        let allowed = false;
        privateLimit(req, res, () => { allowed = true; });
        if (!allowed) return undefined; // the limiter has answered
      }
      return res.json(await translateStory({ story, field, target }));
    } catch (error) {
      // Codes only: details can quote an address, never the story.
      console.warn('read-translate failed', error.details || error.code || 'unexpected');
      return res.status(502).json({ error: 'Translation is not available right now.' });
    }
  });
}
