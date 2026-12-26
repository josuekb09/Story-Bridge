// Reactions to stories: "thanks", "learned" and "my_culture", one of each per person per story.
// Answers hold counts and the caller's own reactions. They never say who else reacted.
// The table comes from supabase/migrations/202611090007_social_layer.sql.
export const REACTION_KINDS = ['thanks', 'learned', 'my_culture'];
export const MAX_STORIES = 24; // the largest feed page
const validId = id => typeof id === 'string' && /^[\w-]{1,64}$/.test(id);

export function summarize(ids, rows, accountId) {
  const summary = Object.fromEntries(ids.map(id => [id, { counts: Object.fromEntries(REACTION_KINDS.map(kind => [kind, 0])), mine: [] }]));
  for (const row of rows) {
    if (!Object.hasOwn(summary, row.post_id) || !REACTION_KINDS.includes(row.kind)) continue;
    summary[row.post_id].counts[row.kind]++;
    if (accountId && row.user_id === accountId) summary[row.post_id].mine.push(row.kind);
  }
  return summary;
}

// readableIds(req, ids) returns the ids this reader may open. loadStory(req, id) is the same rule for one story.
// onChange is told after a change is saved. It is not waited for.
export function mountReactions(app, { store, onChange = () => {}, readableIds, loadStory, guards }) {
  // Reactions are an extra. When they cannot be read, this says so with a normal answer, and the page hides the buttons.
  const off = res => res.json({ available: false, reactions: {} });
  app.get('/api/reactions', guards.read, guards.identify, async (req, res) => {
    const ids = typeof req.query.ids === 'string' ? [...new Set(req.query.ids.split(','))] : [];
    if (!ids.length || ids.length > MAX_STORIES || !ids.every(validId)) return res.status(400).json({ error: `Name 1 to ${MAX_STORIES} stories.` });
    res.set('Cache-Control', 'private, no-store');
    // Signed in, but the sign-in cannot be checked now: their own reactions would look undone.
    if (!store.listReactions || req.authUnavailable) return off(res);
    try {
      const allowed = await readableIds(req, ids);
      const rows = allowed.length ? await store.listReactions(allowed) : [];
      return rows ? res.json({ available: true, reactions: summarize(allowed, rows, req.account?.id) }) : off(res);
    } catch { return off(res); }
  });

  const change = (method, on) => async (req, res) => {
    const { id, kind } = req.params;
    if (!validId(id) || !REACTION_KINDS.includes(kind)) return res.status(400).json({ error: 'Choose a valid reaction.' });
    const unavailable = () => res.status(503).json({ error: 'Reactions are unavailable right now.' });
    if (!store[method]) return unavailable();
    const { story, ownerId, status, error } = await loadStory(req, id);
    if (!story) return res.status(status).json({ error: error || 'Story not found.' });
    try { if (!await store[method](id, req.account.id, kind)) return unavailable(); }
    catch { return unavailable(); }
    void onChange({ ownerId, storyId: id, accountId: req.account.id, kind, on });
    return res.status(204).end();
  };
  app.put('/api/stories/:id/reactions/:kind', ...guards.write, change('addReaction', true));
  app.delete('/api/stories/:id/reactions/:kind', ...guards.write, change('removeReaction', false));
}
