// Optional links on a profile (Instagram, TikTok, Facebook, LinkedIn, a website), and the public page of
// a storyteller. The links are for signed-in people only, and never for a story told as "Community member".
// A storyteller is named by one of their public stories, so account ids never leave the server.
import { checkLinks } from '../src/lib/profile-links.js';
import { isNotMigrated } from './tables.js';

const SHOWN = 50;

// authorOf(req, id) answers { ownerId, anonymous, author, status } with the rule for opening that story.
export function mountProfileLinks(app, { store, authorOf, publicPosts, guards }) {
  const { tables } = store;
  // Checked again when they are read: the rules may have become stricter since they were saved.
  const linksOf = async userId => { const [row] = await tables.find('profile_links', { user_id: userId }); return checkLinks(row?.links).links || {}; };

  app.get('/api/account/links', guards.act, async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    try { return res.json({ available: !!tables, links: tables ? await linksOf(req.account.id) : {} }); }
    catch (error) { return isNotMigrated(error) ? res.json({ available: false, links: {} }) : res.status(503).json({ error: 'Your links are unavailable right now.' }); }
  });
  app.put('/api/account/links', guards.act, async (req, res) => {
    const { links, problems } = checkLinks(req.body?.links);
    if (problems) return res.status(400).json({ error: 'Check the addresses. Each one must start with https:// and belong to that site.', problems });
    try { await tables.upsert('profile_links', { user_id: req.account.id, links }, ['user_id']); return res.json({ links }); }
    catch { return res.status(503).json({ error: 'Your links could not be saved. Try again.' }); }
  });

  // The person who tells this story: name, photo, links (signed in) and other public stories.
  app.get('/api/stories/:id/author', guards.read, async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const { ownerId, anonymous, author, status } = await authorOf(req, req.params.id);
    if (status) return res.sendStatus(status);
    if (anonymous || !ownerId) return res.json({ anonymous: true, name: '', links: {}, stories: [] });
    const [links, stories] = await Promise.all([
      req.account && tables ? linksOf(ownerId).catch(() => ({})) : {},
      // Only stories that show the same person: one told as "Community member" is left out.
      Promise.all([publicPosts(), store.listMine(ownerId)]).then(([posts, own]) => { const ids = new Set(own.map(row => row.id)); return posts.filter(post => ids.has(post.id) && !post.author?.anonymous).slice(0, SHOWN); }).catch(() => []),
    ]);
    return res.json({ name: author.name, avatarUrl: author.avatarUrl || '', links, stories: stories.map(post => ({ id: post.id, title: post.title || '', originalLanguage: post.originalLanguage || '' })) });
  });
}
