// Comments under a story. They appear at once, or after the author accepts them ("approve first"), or
// not at all: the author chooses for each story. One level of replies.
// The messages written before comments existed keep their state. One that waits or was refused is never
// published by this change: its writer was told that only the author would see it.
// Account ids never leave the server. A blocked or refused person is not told that they were.
import { cleanMessage, messageProblem } from '../src/lib/message-text.js';
import { createAdminEmail } from './admin-notify.js';
import { isNotMigrated } from './tables.js';

const DAY = 24 * 60 * 60_000;
// Comments a day: a new account, others, and an author who answers under their own stories.
export const NEW_PER_DAY = 3, MAX_PER_DAY = 10, AUTHOR_PER_DAY = 50, MAX_PER_STORY = 3;
export const EDIT_MS = 15 * 60_000;
export const REPORTS_TO_HIDE = 3;
export const COMMENT_MODES = ['open', 'approve', 'off'];
const SHOWN = 100;
const REASONS = { wrong_or_harmful_information: 'Wrong or harmful information', disrespectful: 'Disrespectful', sacred_or_restricted: 'Sacred or restricted knowledge', privacy: 'Private information', spam: 'Spam', other: 'Other' };
const PROBLEMS = { empty: 'Write a few words first.', long: 'A comment can have up to 300 characters.', link: 'A comment cannot contain a link.' };

// Who takes comments, and how. ready is false until 202701110007_comments.sql is applied: every new
// comment then waits for the author, as before.
export function createCommentModes(tables) {
  const unlessMissing = error => { if (!isNotMigrated(error)) throw error; return null; };
  return {
    async of(storyId) {
      const [off, approve] = await Promise.all([tables.count('messages_off', { story_id: storyId }), tables.count('comment_approval', { story_id: storyId }).catch(unlessMissing)]);
      return { mode: off ? 'off' : approve === 0 ? 'open' : 'approve', ready: approve !== null };
    },
    // The stricter table is written first, so a failure in between never opens a story.
    // Without the tables there is nothing to open: nobody can comment, or every comment waits.
    async set(storyId, mode) {
      const row = { story_id: storyId };
      if (mode === 'off') return void await tables.upsert('messages_off', row, ['story_id'], { keep: true }).catch(unlessMissing);
      if (mode === 'approve') await tables.upsert('comment_approval', row, ['story_id'], { keep: true }).catch(unlessMissing);
      await tables.remove('messages_off', row).catch(unlessMissing);
      if (mode === 'open') await tables.remove('comment_approval', row).catch(unlessMissing);
    },
  };
}

// isAnonymous(id): the story is told as "Community member", so its author is not named under it.
// isEstablished(userId): not a new account.
export function mountMessages(app, { store, modes, publicStories, isAnonymous, isEstablished, notifier, guards, isAdmin, scheduleAdminNotify = () => {} }) {
  const { tables } = store;
  const failed = (res, error) => res.status(503).json({ error: 'Comments are unavailable right now. Try again.', ...(isNotMigrated(error) ? { code: 'not_ready' } : {}) });
  const route = run => async (req, res) => { if (!tables) return failed(res); try { return await run(req, res); } catch (error) { return failed(res, error); } };
  const publicStory = async id => (await publicStories([id])).get(id);
  const names = async ids => new Map((ids.length ? await store.profilesByUserIds([...new Set(ids)]) : []).map(row => [row.user_id, row.display_name || '']));
  const isBlocked = async (author, writer) => await tables.count('message_blocks', { author_id: author, blocked_id: writer }) > 0;
  const closed = async (story, writer) => (await modes.of(story.id)).mode === 'off' || await isBlocked(story.owner_user_id, writer);
  // Nothing in the bell points to a comment that is gone, or to a reply under it.
  const forget = async id => { for (const row of [{ id }, ...await tables.find('comments', { parent_id: id })]) await tables.remove('notifications', { comment_id: row.id }); };
  // The message and its story, when the signed-in person is the story's author.
  const asAuthor = async req => {
    const [message] = await tables.find('comments', { id: req.params.id });
    const [story] = message ? await store.listAccess([message.post_id]) : [];
    return story?.owner_user_id === req.account.id ? { message, story } : {};
  };
  // Tells the people concerned that a comment can be read, or that it waits for the author.
  async function tell(row, story) {
    const about = { actorId: row.user_id, storyId: story.id, commentId: row.id };
    if (row.state === 'waiting') return notifier.event({ ...about, userId: story.owner_user_id, type: 'message', key: `message:${row.id}${row.edited_at ? `:${row.edited_at}` : ''}` });
    const [parent] = row.parent_id ? await tables.find('comments', { id: row.parent_id }) : [], byAuthor = row.user_id === story.owner_user_id;
    if (parent) await notifier.event({ ...about, userId: parent.user_id, type: byAuthor ? 'reply_author' : 'reply', key: `reply:${row.id}` });
    if (!byAuthor) await notifier.event({ ...about, userId: story.owner_user_id, type: 'comment', key: `comment:${row.id}` });
  }
  const quietly = work => void work.catch(() => {});
  // Deletes a comment for good, with its replies and everything about them.
  async function erase(row) {
    const all = [...await tables.find('comments', { parent_id: row.id }), row];
    for (const item of all) { await forget(item.id); await tables.remove('reports', { target_type: 'comment', target_id: item.id }); await tables.remove('comments', { id: item.id }); }
  }

  app.get('/api/stories/:id/messages', guards.read, async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const none = { available: false, items: [] }, me = req.account?.id;
    if (!tables) return res.json(none);
    try {
      const story = await publicStory(req.params.id);
      if (!story) return res.json(none);
      const isAuthor = !!me && story.owner_user_id === me, { mode, ready } = await modes.of(story.id), off = mode === 'off', of = { post_id: story.id };
      const rows = [];
      if (!off) { // nobody sees them until the author turns them on again
        const top = await tables.find('comments', { ...of, parent_id: null, state: 'accepted' }, { desc: true, limit: SHOWN });
        rows.push(...top);
        if (top.length) rows.push(...await tables.find('comments', { ...of, parent_id: { in: top.map(row => row.id) }, state: 'accepted' }));
        if (isAuthor) rows.push(...await tables.find('comments', { ...of, state: 'waiting' }, { desc: true, limit: SHOWN }));
        else if (me) rows.push(...await tables.find('comments', { ...of, user_id: me, state: { in: ['waiting', 'refused', 'hidden', 'reported'] } }, { desc: true, limit: SHOWN }));
      }
      const [known, anonymous] = await Promise.all([names([...rows.map(row => row.user_id), ...(me ? [me] : [])]), isAnonymous(story.id)]);
      const nameOf = id => anonymous && id === story.owner_user_id ? '' : known.get(id) || '';
      const ids = new Set(rows.map(row => row.id)), now = Date.now();
      // First what waits, then the newest. Then the replies, in the order they were written.
      rows.sort((a, b) => !!a.parent_id - !!b.parent_id || (a.parent_id ? (a.created_at < b.created_at ? -1 : 1) : (b.state === 'waiting') - (a.state === 'waiting') || (a.created_at < b.created_at ? 1 : -1)));
      return res.json({
        available: true, off, mode, ready, isAuthor, myName: me ? nameOf(me) : '',
        // A reply is shown only with the comment it answers.
        items: rows.filter(row => !row.parent_id || ids.has(row.parent_id)).map(row => ({
          id: row.id, parentId: row.parent_id || '', text: row.body, name: nameOf(row.user_id), byAuthor: row.user_id === story.owner_user_id, at: row.created_at, edited: !!row.edited_at, mine: row.user_id === me,
          canEdit: ready && row.user_id === me && ['accepted', 'waiting', 'refused'].includes(row.state) && now - Date.parse(row.created_at) < EDIT_MS,
          // To its writer, a refused message looks like one that is still waiting.
          state: row.state === 'refused' ? 'waiting' : row.state,
        })),
      });
    } catch { return res.json(none); }
  });

  app.post('/api/stories/:id/messages', guards.write, route(async (req, res) => {
    const text = cleanMessage(typeof req.body?.text === 'string' ? req.body.text.slice(0, 2000) : ''), problem = messageProblem(text), me = req.account.id, { parentId } = req.body || {};
    if (problem) return res.status(400).json({ error: PROBLEMS[problem], code: problem });
    const story = await publicStory(req.params.id);
    if (!story) return res.sendStatus(404);
    const isAuthor = story.owner_user_id === me, { mode, ready } = await modes.of(story.id);
    // The author answers comments; what they want to add themselves belongs in the story.
    if (isAuthor && !parentId) return res.sendStatus(403);
    if (mode === 'off' || await isBlocked(story.owner_user_id, me)) return res.status(403).json({ error: 'This story takes no comments.', code: 'closed' });
    if (parentId) {
      const [parent] = ready && typeof parentId === 'string' ? await tables.find('comments', { id: parentId, post_id: story.id, parent_id: null, state: 'accepted' }) : [];
      if (!parent) return res.status(404).json({ error: 'This comment is no longer here.', code: 'gone' });
    } else if (await tables.count('comments', { post_id: story.id, user_id: me, parent_id: null }) >= MAX_PER_STORY) return res.status(429).json({ error: 'You have already commented on this story.', code: 'story_limit' });
    const limit = isAuthor ? AUTHOR_PER_DAY : await isEstablished(me) ? MAX_PER_DAY : NEW_PER_DAY;
    if (await tables.count('comments', { user_id: me, is_author_answer: isAuthor, created_at: { gte: new Date(Date.now() - DAY).toISOString() } }) >= limit) return res.status(429).json({ error: 'You have written many comments today. Try again tomorrow.', code: 'day_limit' });
    const row = await tables.insert('comments', { post_id: story.id, user_id: me, body: text, state: isAuthor || mode === 'open' ? 'accepted' : 'waiting', is_author_answer: isAuthor, ...(parentId ? { parent_id: parentId } : {}) });
    quietly(tell(row, story));
    return res.status(201).json({ id: row.id, state: row.state });
  }));

  // The writer corrects their own comment, for 15 minutes.
  app.put('/api/messages/:id', guards.act, route(async (req, res) => {
    const text = cleanMessage(typeof req.body?.text === 'string' ? req.body.text.slice(0, 2000) : ''), problem = messageProblem(text), me = req.account.id;
    if (problem) return res.status(400).json({ error: PROBLEMS[problem], code: problem });
    const [message] = await tables.find('comments', { id: req.params.id, user_id: me }), story = message && await publicStory(message.post_id);
    if (!story) return res.sendStatus(404);
    if (!['accepted', 'waiting', 'refused'].includes(message.state) || await closed(story, me)) return res.status(403).json({ error: 'This comment cannot be changed.', code: 'closed' });
    if (Date.now() - Date.parse(message.created_at) >= EDIT_MS) return res.status(403).json({ error: 'A comment can be changed for 15 minutes.', code: 'late' });
    // Accepted means that the author has read it. New words are read again.
    const again = message.state === 'accepted' && story.owner_user_id !== me && (await modes.of(story.id)).mode === 'approve';
    // Only while nothing else changed it: a moderator may have hidden it a moment ago.
    const [row] = await tables.update('comments', { id: message.id, state: message.state }, { body: text, edited_at: new Date().toISOString(), ...(again ? { state: 'waiting' } : {}) });
    if (!row) return res.sendStatus(409);
    if (again) { await forget(row.id); quietly(tell(row, story)); }
    return res.json({ state: row.state === 'refused' ? 'waiting' : row.state });
  }));

  // The writer deletes their own comment, whatever its state. The author of the story deletes any
  // comment they can see. The replies go with it.
  app.delete('/api/messages/:id', guards.act, route(async (req, res) => {
    const [own] = await tables.find('comments', { id: req.params.id, user_id: req.account.id });
    if (own) { await erase(own); return res.sendStatus(204); }
    const { message } = await asAuthor(req);
    if (!message || !['waiting', 'accepted'].includes(message.state)) return res.sendStatus(404);
    // Reported: nobody sees it any more, but an administrator can still look at it.
    if (await tables.count('reports', { target_type: 'comment', target_id: message.id, status: 'open' })) await refuse({ id: message.id }); else await erase(message);
    return res.sendStatus(204);
  }));

  app.post('/api/messages/:id/accept', guards.act, route(async (req, res) => {
    const { message, story } = await asAuthor(req);
    if (!message) return res.sendStatus(404);
    if (!(await tables.update('comments', { id: message.id, state: 'waiting' }, { state: 'accepted' })).length) return res.sendStatus(409);
    void notifier.event({ userId: message.user_id, type: 'message_accepted', actorId: req.account.id, storyId: story.id, commentId: message.id, key: `accepted:${message.id}` });
    // The person they answered can read it from now on.
    if (message.parent_id) quietly(tables.find('comments', { id: message.parent_id }).then(([parent]) => parent && notifier.event({ userId: parent.user_id, type: 'reply', actorId: message.user_id, storyId: story.id, commentId: message.id, key: `reply:${message.id}` })));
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

  // The author's choice, also for a story that is not public yet.
  const ownStory = async req => (await store.listAccess([req.params.id])).find(row => row.owner_user_id === req.account.id);
  app.get('/api/stories/:id/comments', guards.act, route(async (req, res) => { res.set('Cache-Control', 'private, no-store'); return await ownStory(req) ? res.json(await modes.of(req.params.id)) : res.sendStatus(404); }));
  app.put('/api/stories/:id/comments', guards.act, route(async (req, res) => {
    const { mode } = req.body || {};
    if (!COMMENT_MODES.includes(mode)) return res.status(400).json({ error: 'Choose who can comment.' });
    if (!await ownStory(req)) return res.sendStatus(404);
    await modes.set(req.params.id, mode);
    return res.json(await modes.of(req.params.id));
  }));

  app.get('/api/account/blocked', guards.act, async (req, res) => {
    if (!tables) return res.json([]);
    try {
      const rows = await tables.find('message_blocks', { author_id: req.account.id }, { desc: true }), known = await names(rows.map(row => row.blocked_id));
      return res.json(rows.map(row => ({ id: row.id, name: known.get(row.blocked_id) || '' })));
    } catch (error) { return isNotMigrated(error) ? res.json([]) : failed(res, error); }
  });
  app.delete('/api/account/blocked/:id', guards.act, route(async (req, res) => res.sendStatus(await tables.remove('message_blocks', { id: req.params.id, author_id: req.account.id }) ? 204 : 404)));

  // Reports from three people whose accounts are not new hide a comment until an administrator looks.
  // Once an administrator has decided that it stays, reports only bring it back to the queue.
  async function hideReported(message) {
    if (message.reviewed_at) return;
    const reporters = new Set((await tables.find('reports', { target_type: 'comment', target_id: message.id, status: 'open' })).map(row => row.reporter_id));
    if (reporters.size < REPORTS_TO_HIDE) return;
    let count = 0;
    for (const id of reporters) if (count < REPORTS_TO_HIDE && await isEstablished(id)) count += 1;
    if (count < REPORTS_TO_HIDE) return;
    if ((await tables.update('comments', { id: message.id, state: 'accepted', reviewed_at: null }, { state: 'reported' })).length) await forget(message.id);
  }
  app.post('/api/messages/:id/report', guards.report, route(async (req, res) => {
    const { reason, details = '' } = req.body || {}, me = req.account.id;
    if (!Object.hasOwn(REASONS, reason) || typeof details !== 'string' || details.length > 1000) return res.status(400).json({ error: 'Choose a report reason and use no more than 1,000 characters of details.' });
    const [message] = await tables.find('comments', { id: req.params.id }), story = message && await publicStory(message.post_id);
    // Only somebody who can see it can report it.
    if (!story || message.user_id === me || message.state !== 'accepted' && !(message.state === 'waiting' && story.owner_user_id === me)) return res.sendStatus(404);
    const target = { target_type: 'comment', target_id: message.id };
    if (await tables.count('reports', { ...target, reporter_id: me, status: 'open' })) return res.json({ ok: true });
    await tables.insert('reports', { ...target, reporter_id: me, reason, details: details.trim() || null, status: 'open' });
    scheduleAdminNotify(`message-report:${message.id}`, () => createAdminEmail({ subject: 'Story Bridge — a comment was reported', lines: [`Under the post: ${story.title || 'Untitled post'}`, `Reason: ${REASONS[reason]}`] }));
    quietly(hideReported(message));
    return res.status(201).json({ ok: true });
  }));

  app.get('/api/admin/message-reports', guards.admin, async (req, res) => {
    if (!isAdmin(req.account.id)) return res.sendStatus(403);
    if (!tables) return res.json([]);
    try {
      const reports = await tables.find('reports', { target_type: 'comment', status: 'open' }, { desc: true });
      const messages = new Map((await tables.find('comments', { id: { in: [...new Set(reports.map(row => row.target_id))] } })).map(row => [row.id, row]));
      const known = await names([...messages.values()].map(row => row.user_id));
      return res.json(reports.filter(row => messages.has(row.target_id)).map(row => { const message = messages.get(row.target_id); return { id: row.id, messageId: message.id, storyId: message.post_id, text: message.body, name: known.get(message.user_id) || '', reason: REASONS[row.reason] || row.reason, details: row.details || '', at: row.created_at, hidden: message.state === 'reported' }; }));
    } catch (error) { return isNotMigrated(error) ? res.json([]) : res.status(503).json({ error: 'The reported messages are unavailable.' }); }
  });
  app.post('/api/admin/messages/:id/hide', guards.admin, route(async (req, res) => {
    if (!isAdmin(req.account.id)) return res.sendStatus(403);
    if (!(await tables.update('comments', { id: req.params.id }, { state: 'hidden' })).length) return res.sendStatus(404);
    await forget(req.params.id);
    await tables.update('reports', { target_type: 'comment', target_id: req.params.id, status: 'open' }, { status: 'actioned' });
    return res.sendStatus(204);
  }));
  // The comment stays, or comes back. Its reports are closed.
  app.post('/api/admin/messages/:id/keep', guards.admin, route(async (req, res) => {
    if (!isAdmin(req.account.id)) return res.sendStatus(403);
    const [message] = await tables.find('comments', { id: req.params.id });
    if (!message) return res.sendStatus(404);
    await tables.update('comments', { id: message.id }, { reviewed_at: new Date().toISOString() }).catch(error => { if (!isNotMigrated(error)) throw error; });
    await tables.update('comments', { id: message.id, state: 'reported' }, { state: 'accepted' });
    await tables.update('reports', { target_type: 'comment', target_id: message.id, status: 'open' }, { status: 'dismissed' });
    return res.sendStatus(204);
  }));
}
