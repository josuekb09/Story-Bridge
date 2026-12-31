// Reader-side translation: "Read in my language" on every post.
// Owner: Claude (see docs/COLLAB.md).
// POST /api/read-translate { storyId, field, target } -> { translation, provider, detected, model? }
// field is "text" (the story) or "translation" (the author's own translation of it).
// Nebius answers, or a translation that is already saved. The original is never replaced.
import { LANGUAGES } from '../src/lib/languages.js';
import { clientIp } from './rate-limit.js';
import { TRANSLATABLE_FIELDS } from './translate-story.js';

const CODES = new Set(LANGUAGES.map(l => l.code));
const LIMIT = 80, WINDOW_MS = 10 * 60 * 1000;

// Reader translation of a saved story. The browser names a story; it never sends text, so nobody
// can use the site's credit to translate something else.
// identify: middleware that sets req.account when there is a session.
// loadStory(req, id): { story } when this visitor may read it, otherwise { status, error }.
// translateStory: see server/translate-story.js.
// privateLimit: extra rate limit for a story that only its author can read. Without it, one account
// could write drafts and translate them until the day's tokens are gone.
export function mountReadTranslate(app, { identify = (_req, _res, next) => next(), loadStory, translateStory, privateLimit = (_req, _res, next) => next() }) {
  // Each mounted route counts on its own, so two apps in one process do not share readers' limits.
  const windows = new Map();        // ip -> { count, until }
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
      console.warn('read-translate failed', error.code || 'unexpected'); // a code, never the story
      // The day's token budget is spent: say so, so the reader knows it will work again tomorrow.
      if (error.code === 'AI_BUDGET_SPENT') return res.status(503).json({ error: 'Translation has reached its limit for today. Please try again tomorrow.', code: 'AI_BUDGET_SPENT' });
      return res.status(502).json({ error: 'Translation is not available right now.' });
    }
  });
}
