// Language checkers: a member who speaks a language corrects the translation of a public story, or
// writes one. An administrator accepts it, or trusts the person for that language. It does not
// matter which service made the first draft, or whether there was one.
import crypto from 'node:crypto';
import { checkKept, keepsInText } from '../src/lib/keeps.js';
import { languageCode } from '../src/lib/language-code.js';
import { findLanguage, LANGUAGES } from '../src/lib/languages.js';
import { countLinks } from './rate-limit.js';
import { isNotMigrated } from './tables.js';

const MAX_CHARS = 12_000, CODES = new Set(LANGUAGES.map(language => language.code));
const hashOf = post => crypto.createHash('sha256').update(JSON.stringify([post.text, post.originalLanguage || ''])).digest('hex');
// Characters that are invisible or turn the direction of other text; line breaks stay.
const clean = value => String(value ?? '').normalize('NFC').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '').trim();
const newest = (a, b) => (a.decided_at || a.created_at) < (b.decided_at || b.created_at) ? 1 : -1;

export function mountCheckers(app, { store, publicPosts, notifier, guards, isAdmin }) {
  const { tables } = store;
  const failed = (res, error) => res.status(503).json({ error: 'Checked translations are unavailable right now. Try again.', ...(isNotMigrated(error) ? { code: 'not_ready' } : {}) });
  const route = run => async (req, res) => { res.set('Cache-Control', 'private, no-store'); if (!tables) return failed(res); try { return await run(req, res); } catch (error) { return failed(res, error); } };
  const admin = run => route((req, res) => isAdmin(req.account.id) ? run(req, res) : res.sendStatus(403));
  // The public list holds exactly what a signed-out visitor can open.
  const publicStory = async id => (await publicPosts()).find(post => post.id === id && String(post.text || '').trim());
  const languagesOf = async userId => [...new Set(((await store.profile(userId))?.languages || []).map(languageCode).filter(Boolean))];
  const namesOf = async ids => new Map((ids.length ? await store.profilesByUserIds([...new Set(ids)]) : []).map(row => [row.user_id, row.display_name || '']));
  const isTrusted = async (userId, language) => await tables.count('checker_trust', { user_id: userId, language }) > 0;
  // The author's kept words for some stories. When they cannot be read, the result is left out.
  const termsOf = async posts => {
    const keeps = posts.length ? await Promise.resolve(store.listKeeps?.(posts.map(post => post.id))).catch(() => []) || [] : [];
    return new Map(posts.map(post => [post.id, keepsInText(post.text, keeps.filter(keep => keep.story_id === post.id)).map(keep => keep.term)]));
  };
  const keptIn = async (post, translation) => checkKept(translation, (await termsOf([post])).get(post.id));
  const announce = (post, target, row) => store.listAccess([post.id]).then(([story]) => story && notifier.event({ userId: story.owner_user_id, type: 'checked', actorId: row.user_id, storyId: post.id, key: `checked:${post.id}:${target}:${row.user_id}` })).catch(() => {});

  // What readers see for one language: the newest accepted version of the text as it is now.
  app.get('/api/stories/:id/checked/:target', guards.read, async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const none = { checked: null, mine: null };
    if (!tables || !CODES.has(req.params.target)) return res.json(none);
    try {
      const post = await publicStory(req.params.id);
      if (!post) return res.json(none);
      const rows = await tables.find('checked_translations', { story_id: post.id, target: req.params.target }), hash = hashOf(post);
      const best = rows.filter(row => row.state === 'accepted' && row.source_hash === hash).sort(newest)[0];
      const own = req.account && rows.find(row => row.user_id === req.account.id);
      const name = best?.show_name ? (await namesOf([best.user_id])).get(best.user_id) || '' : '';
      return res.json({
        checked: best ? { translation: best.translation, name, kept: await keptIn(post, best.translation) } : null,
        mine: own ? { id: own.id, translation: own.translation, state: own.source_hash === hash ? own.state : 'outdated', showName: own.show_name, forBench: own.for_bench } : null,
      });
    } catch { return res.json(none); }
  });

  app.get('/api/account/checker', guards.act, async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    if (!tables) return res.json({ available: false });
    try {
      const [offers, languages, trusted] = await Promise.all([tables.count('checkers', { user_id: req.account.id }), languagesOf(req.account.id), tables.find('checker_trust', { user_id: req.account.id })]);
      return res.json({ available: true, offers: offers > 0, languages, trusted: trusted.map(row => row.language) });
    } catch { return res.json({ available: false }); }
  });
  app.put('/api/account/checker', guards.act, route(async (req, res) => {
    const { offers } = req.body || {};
    if (typeof offers !== 'boolean') return res.status(400).json({ error: 'Choose yes or no.' });
    if (offers) await tables.upsert('checkers', { user_id: req.account.id }, ['user_id'], { keep: true }); else await tables.remove('checkers', { user_id: req.account.id });
    return res.json({ offers });
  }));

  app.put('/api/stories/:id/checked/:target', guards.write, route(async (req, res) => {
    const { target } = req.params, me = req.account.id, { translation: raw, showName, forBench } = req.body || {};
    if (!CODES.has(target)) return res.status(400).json({ error: 'Unknown target language.' });
    const translation = clean(typeof raw === 'string' ? raw : '');
    if (!/[\p{L}\p{N}]/u.test(translation) || translation.length > MAX_CHARS) return res.status(400).json({ error: 'Write a translation of up to 12,000 characters.' });
    if (typeof showName !== 'boolean' || typeof forBench !== 'boolean') return res.status(400).json({ error: 'Answer both questions.' });
    const post = await publicStory(req.params.id);
    if (!post) return res.sendStatus(404);
    if (languageCode(post.originalLanguage) === target) return res.status(400).json({ error: 'The story is already in this language.' });
    if (countLinks(translation) > countLinks(post.text)) return res.status(400).json({ error: 'A translation cannot contain links that are not in the story.' });
    if (!await tables.count('checkers', { user_id: me }) || !(await languagesOf(me)).includes(target)) return res.status(403).json({ error: 'Add this language to your profile and offer to check translations first.', code: 'not_offered' });
    const now = new Date().toISOString(), trusted = await isTrusted(me, target);
    const row = await tables.upsert('checked_translations', { story_id: post.id, user_id: me, target, source_hash: hashOf(post), translation, state: trusted ? 'accepted' : 'waiting', show_name: showName, for_bench: forBench, decided_at: trusted ? now : null, created_at: now }, ['story_id', 'target', 'user_id']);
    if (trusted) void announce(post, target, row);
    // The result is for the checker to read. A changed word never stops them.
    return res.json({ state: row.state, kept: await keptIn(post, translation) });
  }));
  app.delete('/api/checked/:id', guards.act, route(async (req, res) => res.sendStatus(await tables.remove('checked_translations', { id: req.params.id, user_id: req.account.id }) ? 204 : 404)));

  // Public stories that have no checked version in this language yet.
  app.get('/api/checkers/needed', guards.read, async (req, res) => {
    const target = String(req.query.language || '');
    if (!CODES.has(target)) return res.status(400).json({ error: 'Choose a language.' });
    if (!tables) return res.json({ available: false, stories: [] });
    try {
      const done = new Set((await tables.find('checked_translations', { target, state: 'accepted' }, { desc: true })).map(row => `${row.story_id} ${row.source_hash}`));
      const stories = (await publicPosts()).filter(post => String(post.text || '').trim() && languageCode(post.originalLanguage) !== target && !done.has(`${post.id} ${hashOf(post)}`));
      return res.json({ available: true, total: stories.length, stories: stories.slice(0, 50).map(post => ({ id: post.id, title: post.title || '', originalLanguage: post.originalLanguage || '', length: Array.from(post.text).length })) });
    } catch { return res.json({ available: false, stories: [] }); }
  });

  app.get('/api/admin/checked', guards.admin, admin(async (_req, res) => {
    const [rows, trust, posts] = await Promise.all([tables.find('checked_translations', { state: 'waiting' }, { limit: 100 }), tables.find('checker_trust'), publicPosts()]);
    const names = await namesOf([...rows, ...trust].map(row => row.user_id)), byId = new Map(posts.map(post => [post.id, post]));
    const terms = await termsOf([...new Set(rows.map(row => row.story_id))].filter(id => byId.has(id)).map(id => byId.get(id)));
    // Nothing to decide when the story is no longer public or has changed.
    const waiting = rows.filter(row => byId.has(row.story_id) && row.source_hash === hashOf(byId.get(row.story_id))).map(row => { const post = byId.get(row.story_id); return { id: row.id, storyId: post.id, title: post.title || '', originalLanguage: post.originalLanguage || '', original: post.text, target: row.target, translation: row.translation, kept: checkKept(row.translation, terms.get(post.id)), name: names.get(row.user_id) || '', at: row.created_at }; });
    return res.json({ waiting, trusted: trust.map(row => ({ id: row.id, language: row.language, name: names.get(row.user_id) || '' })) });
  }));
  app.post('/api/admin/checked/:id/:decision', guards.admin, admin(async (req, res) => {
    const { id, decision } = req.params;
    if (!['accept', 'refuse', 'trust'].includes(decision)) return res.sendStatus(404);
    const [row] = await tables.update('checked_translations', { id, state: 'waiting' }, { state: decision === 'refuse' ? 'refused' : 'accepted', decided_at: new Date().toISOString() });
    if (!row) return res.sendStatus(409);
    if (decision === 'trust') await tables.upsert('checker_trust', { user_id: row.user_id, language: row.target }, ['user_id', 'language'], { keep: true });
    if (decision !== 'refuse') {
      const post = await publicStory(row.story_id);
      if (post) { void announce(post, row.target, row); void notifier.event({ userId: row.user_id, type: 'check_accepted', by: req.account.id, storyId: post.id, key: `check-accepted:${row.id}:${row.source_hash}` }); }
    }
    return res.sendStatus(204);
  }));
  app.delete('/api/admin/trust/:id', guards.admin, admin(async (req, res) => res.sendStatus(await tables.remove('checker_trust', { id: req.params.id }) ? 204 : 404)));

  // For the bench. Only versions whose writer agreed, without their name. The story's author was not
  // asked by this feature, so the file says so.
  app.get('/api/admin/checked/export', guards.admin, admin(async (_req, res) => {
    const posts = new Map((await publicPosts()).map(post => [post.id, post])), rows = await tables.find('checked_translations', { state: 'accepted', for_bench: true });
    const terms = await termsOf([...new Set(rows.map(row => row.story_id))].filter(id => posts.has(id)).map(id => posts.get(id)));
    const passages = rows.filter(row => posts.has(row.story_id) && row.source_hash === hashOf(posts.get(row.story_id))).map(row => { const post = posts.get(row.story_id); return { storyId: post.id, language: post.originalLanguage || '', target: row.target, targetName: findLanguage(row.target)?.name || '', text: post.text, terms: terms.get(post.id), translation: row.translation, permission: { checker: 'agreed', author: 'NOT ASKED: ask before using this text in the bench' } }; });
    return res.set('Content-Disposition', 'attachment; filename="story-bridge-checked-translations.json"').json({ exportedAt: new Date().toISOString(), passages });
  }));
}
