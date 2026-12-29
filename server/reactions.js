// Reactions to stories: "like", "thanks", "learned" and "my_culture", one of each per person per story.
// Everyone who can open the story sees how many there are, and the names of the people who reacted
// after 202701110006_named_reactions.sql was applied and after they were told so. A reaction made
// before that is anonymous for ever: it is only counted, and nothing here says whose it is.
// Account ids never leave the server.
import { safeName } from './notifications.js';

export const REACTION_KINDS = ['thanks', 'learned', 'my_culture']; // before the migration
export const NAMED_KINDS = ['like', ...REACTION_KINDS];
export const MAX_STORIES = 24; // the largest feed page
const SHOWN = 200; // the most names in one list
const validId = id => typeof id === 'string' && /^[\w-]{1,64}$/.test(id);

export function summarize(ids, rows, accountId, kinds = REACTION_KINDS) {
  const summary = Object.fromEntries(ids.map(id => [id, { counts: Object.fromEntries(kinds.map(kind => [kind, 0])), mine: [] }]));
  for (const row of rows) {
    if (!Object.hasOwn(summary, row.post_id) || !kinds.includes(row.kind)) continue;
    summary[row.post_id].counts[row.kind]++;
    if (accountId && row.user_id === accountId) summary[row.post_id].mine.push(row.kind);
  }
  return summary;
}

// readableIds(req, ids) returns the ids this reader may open. loadStory(req, id) is the same rule for one story.
// onChange is told after a change is saved. It is not waited for.
export function mountReactions(app, { store, onChange = () => {}, readableIds, loadStory, guards }) {
  const { tables } = store;
  // Reactions are an extra. When they cannot be read, this says so with a normal answer, and the page hides the buttons.
  const off = res => res.json({ available: false, reactions: {} });
  // Whether the migration is applied. Until then reactions work as before, without names.
  let ready = false, askAgain = 0;
  const named = async () => {
    if (ready || !tables || Date.now() < askAgain) return ready;
    try { await tables.count('reactions', { named: true }); await tables.count('member_choices'); ready = true; } catch { askAgain = Date.now() + 60_000; }
    return ready;
  };
  const profileName = async id => safeName((await store.profilesByUserIds([id])).find(row => row.user_id === id)?.display_name);

  // How many comments each story shows: accepted, and a reply only with the comment it answers. A story
  // whose author turned comments off is left out, and its card has no number. {} when it cannot be read.
  async function commentCounts(ids) {
    if (!tables || !ids.length) return {};
    try {
      const [off, rows] = await Promise.all([tables.find('messages_off', { story_id: { in: ids } }), tables.find('comments', { post_id: { in: ids }, state: 'accepted' })]);
      const closed = new Set(off.map(row => row.story_id)), shown = new Set(rows.filter(row => !row.parent_id).map(row => row.id));
      const counts = Object.fromEntries(ids.filter(id => !closed.has(id)).map(id => [id, 0]));
      for (const row of rows) if (Object.hasOwn(counts, row.post_id) && (!row.parent_id || shown.has(row.parent_id))) counts[row.post_id]++;
      return counts;
    } catch { return {}; }
  }

  app.get('/api/reactions', guards.read, guards.identify, async (req, res) => {
    const ids = typeof req.query.ids === 'string' ? [...new Set(req.query.ids.split(','))] : [];
    if (!ids.length || ids.length > MAX_STORIES || !ids.every(validId)) return res.status(400).json({ error: `Name 1 to ${MAX_STORIES} stories.` });
    res.set('Cache-Control', 'private, no-store');
    // Signed in, but the sign-in cannot be checked now: their own reactions would look undone.
    if (!store.listReactions || req.authUnavailable) return off(res);
    try {
      const allowed = await readableIds(req, ids);
      const [rows, names, comments] = await Promise.all([allowed.length ? store.listReactions(allowed) : [], named(), commentCounts(allowed)]);
      return rows ? res.json({ available: true, ...(names ? { named: true } : {}), reactions: summarize(allowed, rows, req.account?.id, names ? NAMED_KINDS : REACTION_KINDS), comments }) : off(res);
    } catch { return off(res); }
  });

  // Who reacted, for everyone who can open the story. "others" are the anonymous ones of the same
  // kind, so a person with an old and a new reaction is never linked to the old one.
  app.get('/api/stories/:id/reactions', guards.read, guards.identify, async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    if (!validId(req.params.id)) return res.sendStatus(404);
    try {
      const { story, ownerId, anonymous, status, error } = await loadStory(req, req.params.id);
      if (!story) return res.status(status).json({ error: error || 'Story not found.' });
      if (!await named()) return res.json({ available: false, kinds: [] });
      const rows = await tables.find('reactions', { post_id: story.id, named: true }, { desc: true });
      const names = new Map((rows.length ? await store.profilesByUserIds([...new Set(rows.map(row => row.user_id))]) : []).map(row => [row.user_id, safeName(row.display_name)]));
      // The author of a story told as "Community member" is not named under it.
      const nameOf = row => anonymous && row.user_id === ownerId ? '' : names.get(row.user_id) || '';
      const kinds = await Promise.all(NAMED_KINDS.map(async kind => {
        const people = rows.filter(row => row.kind === kind).slice(0, SHOWN).map(nameOf), count = await tables.count('reactions', { post_id: story.id, kind });
        return { kind, count, names: people, others: Math.max(0, count - people.length) };
      }));
      return res.json({ available: true, kinds: kinds.filter(item => item.count) });
    } catch { return res.status(503).json({ error: 'Reactions are unavailable right now.' }); }
  });

  const change = on => async (req, res) => {
    const { id, kind } = req.params, method = on ? 'addReaction' : 'removeReaction', me = req.account.id;
    const unavailable = () => res.status(503).json({ error: 'Reactions are unavailable right now.' });
    if (!validId(id) || !NAMED_KINDS.includes(kind)) return res.status(400).json({ error: 'Choose a valid reaction.' });
    const names = await named();
    if (!names && !REACTION_KINDS.includes(kind)) return res.status(400).json({ error: 'Choose a valid reaction.' });
    if (!store[method]) return unavailable();
    const { story, ownerId, anonymous, status, error } = await loadStory(req, id);
    if (!story) return res.status(status).json({ error: error || 'Story not found.' });
    try {
      // Nobody is named before they were told. This is checked here and not only on the page, so an
      // old copy of the site, which still says "we never show who reacted", cannot name anyone.
      if (on && names && !(await tables.find('member_choices', { user_id: me }))[0]?.names_seen_at) {
        if (req.body?.namesSeen !== true) return res.status(409).json({ error: 'Your name will be shown with your reaction.', code: 'names', name: anonymous && ownerId === me ? '' : await profileName(me) });
        await tables.upsert('member_choices', { user_id: me, names_seen_at: new Date().toISOString() }, ['user_id']);
      }
      if (!await store[method](id, me, kind, names)) return unavailable();
    } catch { return unavailable(); }
    void onChange({ ownerId, storyId: id, accountId: me, kind, on });
    return res.status(204).end();
  };
  app.put('/api/stories/:id/reactions/:kind', ...guards.write, change(true));
  app.delete('/api/stories/:id/reactions/:kind', ...guards.write, change(false));
}
