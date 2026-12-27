// Short messages under a story. No moderator is awake at night, so the author decides: until the
// author accepts a message, only its writer and the author can see it.
// Account ids never leave the server. A blocked or refused person is not told that they were.
import { cleanMessage, messageProblem } from '../src/lib/message-text.js';
import { createAdminEmail } from './admin-notify.js';
import { isNotMigrated } from './tables.js';

const DAY = 24 * 60 * 60_000;
export const MAX_PER_DAY = 10, MAX_PER_STORY = 3;
const SHOWN = 100;
const REASONS = { wrong_or_harmful_information: 'Wrong or harmful information', disrespectful: 'Disrespectful', sacred_or_restricted: 'Sacred or restricted knowledge', privacy: 'Private information', spam: 'Spam', other: 'Other' };
const PROBLEMS = { empty: 'Write a few words first.', long: 'A message can have up to 300 characters.', link: 'A message cannot contain a link.' };

export function mountMessages(app, { store, publicStories, notifier, guards, isAdmin, scheduleAdminNotify = () => {} }) {
  const { tables } = store;
  const failed = (res, error) => res.status(503).json({ error: 'Messages are unavailable right now. Try again.', ...(isNotMigrated(error) ? { code: 'not_ready' } : {}) });
  const route = run => async (req, res) => { if (!tables) return failed(res); try { return await run(req, res); } catch (error) { return failed(res, error); } };
  const publicStory = async id => (await publicStories([id])).get(id);
  const names = async ids => new Map((ids.length ? await store.profilesByUserIds([...new Set(ids)]) : []).map(row => [row.user_id, row.display_name || '']));
  const isBlocked = async (author, writer) => await tables.count('message_blocks', { author_id: author, blocked_id: writer }) > 0;
  const forget = id => tables.remove('notifications', { comment_id: id });
  // The message and its story, when the signed-in person is the story's author.
  const asAuthor = async req => {
    const [message] = await tables.find('comments', { id: req.params.id });
    const [story] = message ? await store.listAccess([message.post_id]) : [];
    return story?.owner_user_id === req.account.id ? { message, story } : {};
  };

  app.get('/api/stories/:id/messages', guards.read, async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const none = { available: false, items: [] }, me = req.account?.id;
    if (!tables) return res.json(none);
    try {
      const story = await publicStory(req.params.id);
      if (!story) return res.json(none);
      const isAuthor = !!me && story.owner_user_id === me, off = await tables.count('messages_off', { story_id: story.id }) > 0;
      const rows = off ? [] : await tables.find('comments', { post_id: story.id, state: 'accepted' }, { desc: true, limit: SHOWN });
      if (off) { /* shown to nobody until the author turns them on again */ }
      else if (isAuthor) rows.push(...await tables.find('comments', { post_id: story.id, state: 'waiting' }, { desc: true, limit: SHOWN }));
      else if (me) rows.push(...await tables.find('comments', { post_id: story.id, user_id: me, state: { in: ['waiting', 'refused', 'hidden'] } }, { desc: true, limit: SHOWN }));
      const known = await names([...rows.map(row => row.user_id), ...(me ? [me] : [])]);
      rows.sort((a, b) => (b.state === 'waiting') - (a.state === 'waiting') || (a.created_at < b.created_at ? 1 : -1));
      return res.json({
        available: true, off, isAuthor, myName: known.get(me) || '',
        // To its writer, a refused message looks like one that is still waiting.
        items: rows.map(row => ({ id: row.id, text: row.body, name: known.get(row.user_id) || '', at: row.created_at, mine: row.user_id === me, state: row.state === 'refused' ? 'waiting' : row.state })),
      });
    } catch { return res.json(none); }
  });

  app.post('/api/stories/:id/messages', guards.write, route(async (req, res) => {
    const text = cleanMessage(typeof req.body?.text === 'string' ? req.body.text.slice(0, 2000) : ''), problem = messageProblem(text), me = req.account.id;
    if (problem) return res.status(400).json({ error: PROBLEMS[problem], code: problem });
    const story = await publicStory(req.params.id);
    if (!story) return res.sendStatus(404);
    if (story.owner_user_id === me) return res.sendStatus(403);
    if (await tables.count('messages_off', { story_id: story.id }) || await isBlocked(story.owner_user_id, me)) return res.status(403).json({ error: 'This story takes no messages.', code: 'closed' });
    if (await tables.count('comments', { post_id: story.id, user_id: me }) >= MAX_PER_STORY) return res.status(429).json({ error: 'You have already left messages under this story.', code: 'story_limit' });
    if (await tables.count('comments', { user_id: me, created_at: { gte: new Date(Date.now() - DAY).toISOString() } }) >= MAX_PER_DAY) return res.status(429).json({ error: 'You have sent many messages today. Try again tomorrow.', code: 'day_limit' });
    const row = await tables.insert('comments', { post_id: story.id, user_id: me, body: text, state: 'waiting' });
    void notifier.event({ userId: story.owner_user_id, type: 'message', actorId: me, storyId: story.id, commentId: row.id, key: `message:${row.id}` });
    return res.status(201).json({ id: row.id });
  }));

  // The writer deletes their own message, whatever its state.
  app.delete('/api/messages/:id', guards.act, route(async (req, res) => {
    const [message] = await tables.find('comments', { id: req.params.id, user_id: req.account.id });
    if (!message) return res.sendStatus(404);
    await forget(message.id);
    await tables.remove('reports', { target_type: 'comment', target_id: message.id });
    await tables.remove('comments', { id: message.id, user_id: req.account.id });
    return res.sendStatus(204);
  }));

  app.post('/api/messages/:id/accept', guards.act, route(async (req, res) => {
    const { message, story } = await asAuthor(req);
    if (!message) return res.sendStatus(404);
    if (!(await tables.update('comments', { id: message.id, state: 'waiting' }, { state: 'accepted' })).length) return res.sendStatus(409);
    void notifier.event({ userId: message.user_id, type: 'message_accepted', actorId: req.account.id, storyId: story.id, commentId: message.id, key: `accepted:${message.id}` });
    return res.sendStatus(204);
  }));
  // Refuses a new message, or takes an accepted one off the story.
  const refuse = async where => { for (const row of await tables.update('comments', { ...where, state: { in: ['waiting', 'accepted'] } }, { state: 'refused' })) await forget(row.id); };
  app.post('/api/messages/:id/refuse', guards.act, route(async (req, res) => {
    const { message } = await asAuthor(req);
    if (!message) return res.sendStatus(404);
    await refuse({ id: message.id });
    return res.sendStatus(204);
  }));
  // The writer can no longer write under any story of this author, and their messages there go.
  app.post('/api/messages/:id/block', guards.act, route(async (req, res) => {
    const { message } = await asAuthor(req), me = req.account.id;
    if (!message || message.user_id === me) return res.sendStatus(404);
    await tables.upsert('message_blocks', { author_id: me, blocked_id: message.user_id }, ['author_id', 'blocked_id'], { keep: true });
    const theirs = await tables.find('comments', { user_id: message.user_id, state: { in: ['waiting', 'accepted'] } });
    const mine = new Set((await store.listAccess([...new Set(theirs.map(row => row.post_id))])).filter(row => row.owner_user_id === me).map(row => row.id));
    await refuse({ id: { in: theirs.filter(row => mine.has(row.post_id)).map(row => row.id) } });
    return res.sendStatus(204);
  }));

  app.put('/api/stories/:id/messages/off', guards.act, route(async (req, res) => {
    const { off } = req.body || {};
    if (typeof off !== 'boolean') return res.status(400).json({ error: 'Choose yes or no.' });
    const [story] = await store.listAccess([req.params.id]);
    if (!story) return res.sendStatus(404);
    if (story.owner_user_id !== req.account.id) return res.sendStatus(403);
    if (off) await tables.upsert('messages_off', { story_id: story.id }, ['story_id'], { keep: true }); else await tables.remove('messages_off', { story_id: story.id });
    return res.json({ off });
  }));

  app.get('/api/account/blocked', guards.act, async (req, res) => {
    if (!tables) return res.json([]);
    try {
      const rows = await tables.find('message_blocks', { author_id: req.account.id }, { desc: true }), known = await names(rows.map(row => row.blocked_id));
      return res.json(rows.map(row => ({ id: row.id, name: known.get(row.blocked_id) || '' })));
    } catch (error) { return isNotMigrated(error) ? res.json([]) : failed(res, error); }
  });
  app.delete('/api/account/blocked/:id', guards.act, route(async (req, res) => res.sendStatus(await tables.remove('message_blocks', { id: req.params.id, author_id: req.account.id }) ? 204 : 404)));

  app.post('/api/messages/:id/report', guards.report, route(async (req, res) => {
    const { reason, details = '' } = req.body || {}, me = req.account.id;
    if (!Object.hasOwn(REASONS, reason) || typeof details !== 'string' || details.length > 1000) return res.status(400).json({ error: 'Choose a report reason and use no more than 1,000 characters of details.' });
    const [message] = await tables.find('comments', { id: req.params.id }), story = message && await publicStory(message.post_id);
    // Only somebody who can see it can report it.
    if (!story || message.user_id === me || message.state !== 'accepted' && !(message.state === 'waiting' && story.owner_user_id === me)) return res.sendStatus(404);
    const target = { target_type: 'comment', target_id: message.id };
    if (await tables.count('reports', { ...target, reporter_id: me, status: 'open' })) return res.json({ ok: true });
    await tables.insert('reports', { ...target, reporter_id: me, reason, details: details.trim() || null, status: 'open' });
    scheduleAdminNotify(`message-report:${message.id}`, () => createAdminEmail({ subject: 'Story Bridge — a message was reported', lines: [`Under the post: ${story.title || 'Untitled post'}`, `Reason: ${REASONS[reason]}`] }));
    return res.status(201).json({ ok: true });
  }));

  app.get('/api/admin/message-reports', guards.admin, async (req, res) => {
    if (!isAdmin(req.account.id)) return res.sendStatus(403);
    if (!tables) return res.json([]);
    try {
      const reports = await tables.find('reports', { target_type: 'comment', status: 'open' }, { desc: true });
      const messages = new Map((await tables.find('comments', { id: { in: [...new Set(reports.map(row => row.target_id))] } })).map(row => [row.id, row]));
      const known = await names([...messages.values()].map(row => row.user_id));
      return res.json(reports.filter(row => messages.has(row.target_id)).map(row => { const message = messages.get(row.target_id); return { id: row.id, messageId: message.id, storyId: message.post_id, text: message.body, name: known.get(message.user_id) || '', reason: REASONS[row.reason] || row.reason, details: row.details || '', at: row.created_at }; }));
    } catch (error) { return isNotMigrated(error) ? res.json([]) : res.status(503).json({ error: 'The reported messages are unavailable.' }); }
  });
  app.post('/api/admin/messages/:id/hide', guards.admin, route(async (req, res) => {
    if (!isAdmin(req.account.id)) return res.sendStatus(403);
    if (!(await tables.update('comments', { id: req.params.id }, { state: 'hidden' })).length) return res.sendStatus(404);
    await forget(req.params.id);
    await tables.update('reports', { target_type: 'comment', target_id: req.params.id, status: 'open' }, { status: 'actioned' });
    return res.sendStatus(204);
  }));
}
