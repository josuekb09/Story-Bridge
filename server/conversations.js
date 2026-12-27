// Messages between a reader and the person who told a story. The first message is a request: one, with
// no link, and nothing more until the storyteller accepts. Only text.
// Only the two people can read a conversation. An administrator can read it only while a report about
// it is open. The text is not end-to-end encrypted, and no page may say that it is.
// Deleting the story keeps the conversation and its reports, without the story (story_id is null). Deleting
// one of the two accounts deletes it.
// Never told: that a request was declined, or that somebody was blocked. No account id is sent.
import { cleanWords, MAX_REQUEST, MAX_WORDS, wordsProblem } from '../src/lib/message-text.js';
import { createAdminEmail } from './admin-notify.js';
import { safeName } from './notifications.js';
import { isNotMigrated } from './tables.js';

const DAY = 24 * 60 * 60_000, SHOWN = 200;
export const REQUESTS_PER_DAY = 5, NEW_REQUESTS_PER_DAY = 1;
const REASONS = { wrong_or_harmful_information: 'Wrong or harmful information', disrespectful: 'Disrespectful', sacred_or_restricted: 'Sacred or restricted knowledge', privacy: 'Private information', spam: 'Spam', other: 'Other' };
const PROBLEMS = { empty: 'Write a few words first.', long: 'This message is too long.', link: 'A first message cannot contain a link.' };
const NEWS = ['contact_asked', 'contact_accepted', 'contact_message'];

// authorOf(req, id) answers { ownerId, anonymous, status } with the rule for opening that story.
export function mountConversations(app, { store, authorOf, publicPosts, isEstablished, notifier, guards, isAdmin, scheduleAdminNotify = () => {} }) {
  const { tables } = store;
  const failed = (res, error) => res.status(503).json({ error: 'Messages are unavailable right now. Try again.', ...(isNotMigrated(error) ? { code: 'not_ready' } : {}) });
  const route = run => async (req, res) => { res.set('Cache-Control', 'private, no-store'); if (!tables) return failed(res); try { return await run(req, res); } catch (error) { return failed(res, error); } };
  const names = async ids => new Map((ids.length ? await store.profilesByUserIds([...new Set(ids)]) : []).map(row => [row.user_id, safeName(row.display_name)]));
  const blocks = async (one, other) => { const [mine, theirs] = await Promise.all([[one, other], [other, one]].map(([author_id, blocked_id]) => tables.count('message_blocks', { author_id, blocked_id }))); return { mine: mine > 0, any: mine + theirs > 0 }; };
  const quietly = work => void work.catch(() => {});
  const seen = (userId, conversation) => tables.update('notifications', { user_id: userId, type: { in: NEWS }, detail: conversation.id, read_at: null }, { read_at: new Date().toISOString() });
  // Who wrote, never what. One unread notification for each conversation, and no story is named in it.
  async function tell(userId, actorId, type, conversation, key) {
    if (await tables.count('notifications', { user_id: userId, type, detail: conversation.id, read_at: null })) return;
    await notifier.event({ userId, actorId, type, detail: conversation.id, key });
  }
  const otherOf = (row, me) => row.asker_id === me ? row.owner_id : row.asker_id;
  // The conversation, when the signed-in person is one of the two and has not declined it.
  async function mine(req) {
    const me = req.account.id, [row] = await tables.find('conversations', { id: req.params.id });
    return row && (row.asker_id === me || row.owner_id === me && row.state !== 'declined') ? row : null;
  }
  // To the person who asked, a declined request looks like one that is still waiting.
  const stateFor = (row, me) => row.state === 'declined' ? 'asked' : row.state;
  const between = async (me, owner) => {
    const [[asked], [wasAsked]] = await Promise.all([tables.find('conversations', { asker_id: me, owner_id: owner }), tables.find('conversations', { asker_id: owner, owner_id: me })]);
    return asked || (wasAsked && wasAsked.state !== 'declined' ? wasAsked : null);
  };
  const isOpen = async owner => !!(await tables.find('member_choices', { user_id: owner }))[0]?.contact_open;

  app.get('/api/account/contact', guards.act, route(async (req, res) => {
    try {
      const [row] = await tables.find('member_choices', { user_id: req.account.id }); await tables.count('conversations');
      return res.json({ available: true, open: !!row?.contact_open, asked: !!row?.contact_asked_at });
    } catch (error) { if (isNotMigrated(error)) return res.json({ available: false }); throw error; }
  }));
  app.put('/api/account/contact', guards.act, route(async (req, res) => {
    const { open } = req.body || {};
    if (typeof open !== 'boolean') return res.status(400).json({ error: 'Choose yes or no.' });
    await tables.upsert('member_choices', { user_id: req.account.id, contact_open: open, contact_asked_at: new Date().toISOString() }, ['user_id']);
    return res.json({ available: true, open, asked: true });
  }));

  // What this person can do on this story: ask, open the conversation they already have, or nothing.
  // "no" never says why: the setting is off, the story is anonymous, or somebody is blocked.
  app.get('/api/stories/:id/contact', guards.act, async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const no = () => res.json({ state: 'no' }), me = req.account.id;
    try {
      const { ownerId } = tables ? await authorOf(req, req.params.id) : {};
      if (!ownerId || ownerId === me) return no();
      const known = await between(me, ownerId);
      if (known) return res.json({ state: stateFor(known, me), conversationId: known.id });
      return await isOpen(ownerId) && !(await blocks(me, ownerId)).any ? res.json({ state: 'can', myName: (await names([me])).get(me) || '' }) : no();
    } catch { return no(); }
  });

  app.post('/api/stories/:id/contact', guards.write, route(async (req, res) => {
    const me = req.account.id, text = cleanWords(req.body?.text), problem = wordsProblem(text, { max: MAX_REQUEST, links: false });
    if (problem) return res.status(400).json({ error: PROBLEMS[problem], code: problem });
    const { ownerId, anonymous, status } = await authorOf(req, req.params.id);
    if (status) return res.sendStatus(status);
    const closed = () => res.status(403).json({ error: 'This person takes no messages.', code: 'closed' });
    if (anonymous || !ownerId || ownerId === me) return closed();
    const known = await between(me, ownerId), already = row => res.status(409).json({ error: 'You already have a conversation with this person.', code: 'already', conversationId: row.id });
    if (known) return already(known);
    if (!await isOpen(ownerId) || (await blocks(me, ownerId)).any) return closed();
    const limit = await isEstablished(me) ? REQUESTS_PER_DAY : NEW_REQUESTS_PER_DAY;
    if (await tables.count('conversations', { asker_id: me, created_at: { gte: new Date(Date.now() - DAY).toISOString() } }) >= limit) return res.status(429).json({ error: 'You have asked enough people today. Try again tomorrow.', code: 'day_limit' });
    // Two requests at the same moment: the second one finds the first.
    const row = await tables.upsert('conversations', { story_id: req.params.id, asker_id: me, owner_id: ownerId, last_by: me, asker_read_at: new Date().toISOString() }, ['asker_id', 'owner_id'], { keep: true });
    if (!row) return already(await between(me, ownerId));
    try { await tables.insert('conversation_messages', { conversation_id: row.id, sender_id: me, body: text }); }
    catch (error) { await tables.remove('conversations', { id: row.id }); throw error; }
    quietly(tell(ownerId, me, 'contact_asked', row, `contact:${row.id}`));
    return res.status(201).json({ state: 'asked', conversationId: row.id });
  }));

  app.get('/api/conversations', guards.read, async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    if (!tables) return res.json({ available: false, items: [] });
    try {
      const me = req.account.id, order = { order: 'last_at', desc: true, limit: SHOWN };
      const [asked, owned, blocked] = await Promise.all([tables.find('conversations', { asker_id: me }, order), tables.find('conversations', { owner_id: me, state: { in: ['asked', 'accepted', 'closed'] } }, order), tables.find('message_blocks', { author_id: me })]);
      const hidden = new Set(blocked.map(row => row.blocked_id));
      const rows = [...asked, ...owned.filter(row => row.state !== 'asked' || !hidden.has(row.asker_id))].sort((a, b) => a.last_at < b.last_at ? 1 : -1), known = await names(rows.map(row => otherOf(row, me)));
      return res.json({ available: true, items: rows.map(row => {
        const read = row.asker_id === me ? row.asker_read_at : row.owner_read_at;
        return { id: row.id, name: known.get(otherOf(row, me)) || '', state: stateFor(row, me), toAnswer: row.owner_id === me && row.state === 'asked', at: row.last_at, unread: row.last_by !== me && (!read || Date.parse(read) < Date.parse(row.last_at)) };
      }) });
    } catch (error) { return isNotMigrated(error) ? res.json({ available: false, items: [] }) : failed(res, error); }
  });

  app.get('/api/conversations/:id', guards.read, route(async (req, res) => {
    const me = req.account.id, row = await mine(req);
    if (!row) return res.sendStatus(404);
    const other = otherOf(row, me), [found, known, block, posts] = await Promise.all([tables.find('conversation_messages', { conversation_id: row.id }, { desc: true, limit: SHOWN }), names([other]), blocks(me, other), publicPosts().catch(() => [])]);
    // The story is named only while it is public and shows its author: a story that was deleted has no
    // title here, and one that became private or anonymous must not be found through a conversation.
    const story = posts.find(post => post.id === row.story_id && !post.author?.anonymous);
    quietly(tables.update('conversations', { id: row.id }, { [row.asker_id === me ? 'asker_read_at' : 'owner_read_at']: new Date().toISOString() }));
    quietly(seen(me, row));
    return res.json({ id: row.id, name: known.get(other) || '', state: stateFor(row, me), toAnswer: row.owner_id === me && row.state === 'asked', blocked: block.mine, canWrite: row.state === 'accepted' && !block.any, story: story ? { id: story.id, title: story.title || '' } : null,
      messages: found.reverse().map(message => ({ id: message.id, text: message.body, mine: message.sender_id === me, at: message.created_at })) });
  }));

  app.post('/api/conversations/:id/messages', guards.write, route(async (req, res) => {
    const me = req.account.id, text = cleanWords(req.body?.text), problem = wordsProblem(text, { max: MAX_WORDS });
    if (problem) return res.status(400).json({ error: PROBLEMS[problem], code: problem });
    const row = await mine(req);
    if (!row) return res.sendStatus(404);
    const other = otherOf(row, me);
    if (row.state !== 'accepted' || (await blocks(me, other)).any) return res.status(403).json({ error: 'You cannot write in this conversation.', code: 'closed' });
    const message = await tables.insert('conversation_messages', { conversation_id: row.id, sender_id: me, body: text });
    await tables.update('conversations', { id: row.id }, { last_at: message.created_at, last_by: me });
    quietly(tell(other, me, 'contact_message', row, `contact-message:${message.id}`));
    return res.status(201).json({ id: message.id });
  }));

  const answer = state => route(async (req, res) => {
    const me = req.account.id, [row] = await tables.update('conversations', { id: req.params.id, owner_id: me, state: 'asked' }, { state });
    if (!row) return res.sendStatus(404);
    quietly(seen(me, row));
    if (state === 'accepted') quietly(tell(row.asker_id, me, 'contact_accepted', row, `contact-accepted:${row.id}`));
    return res.sendStatus(204);
  });
  app.post('/api/conversations/:id/accept', guards.act, answer('accepted'));
  app.post('/api/conversations/:id/decline', guards.act, answer('declined'));
  // The same list as for comments: this person can no longer write to me, or under my stories.
  app.post('/api/conversations/:id/block', guards.act, route(async (req, res) => {
    const me = req.account.id, row = await mine(req);
    if (!row) return res.sendStatus(404);
    await tables.upsert('message_blocks', { author_id: me, blocked_id: otherOf(row, me) }, ['author_id', 'blocked_id'], { keep: true });
    if (row.owner_id === me) await tables.update('conversations', { id: row.id, state: 'asked' }, { state: 'declined' });
    await seen(me, row);
    return res.sendStatus(204);
  }));
  app.post('/api/conversations/:id/report', guards.report, route(async (req, res) => {
    const { reason, details = '' } = req.body || {}, me = req.account.id;
    if (!Object.hasOwn(REASONS, reason) || typeof details !== 'string' || details.length > 1000) return res.status(400).json({ error: 'Choose a report reason and use no more than 1,000 characters of details.' });
    const row = await mine(req);
    if (!row) return res.sendStatus(404);
    const target = { target_type: 'conversation', target_id: row.id };
    if (await tables.count('reports', { ...target, reporter_id: me, status: 'open' })) return res.json({ ok: true });
    await tables.insert('reports', { ...target, reporter_id: me, reason, details: details.trim() || null, status: 'open' });
    scheduleAdminNotify(`conversation-report:${row.id}`, () => createAdminEmail({ subject: 'Story Bridge — a conversation was reported', lines: [`Reason: ${REASONS[reason]}`] }));
    return res.status(201).json({ ok: true });
  }));

  // The only way for an administrator to read a conversation: through a report that is still open.
  app.get('/api/admin/conversation-reports', guards.admin, async (req, res) => {
    if (!isAdmin(req.account.id)) return res.sendStatus(403);
    res.set('Cache-Control', 'private, no-store');
    if (!tables) return res.json([]);
    try {
      const reports = await tables.find('reports', { target_type: 'conversation', status: 'open' }, { desc: true });
      const rows = new Map((await tables.find('conversations', { id: { in: [...new Set(reports.map(report => report.target_id))] } })).map(row => [row.id, row]));
      const known = await names([...rows.values()].flatMap(row => [row.asker_id, row.owner_id]));
      return res.json(await Promise.all(reports.filter(report => rows.has(report.target_id)).map(async report => {
        const row = rows.get(report.target_id), messages = (await tables.find('conversation_messages', { conversation_id: row.id }, { desc: true, limit: SHOWN })).reverse();
        return { id: report.id, conversationId: row.id, state: row.state, reason: REASONS[report.reason] || report.reason, details: report.details || '', at: report.created_at, reporter: known.get(report.reporter_id) || '', asker: known.get(row.asker_id) || '', owner: known.get(row.owner_id) || '',
          messages: messages.map(message => ({ id: message.id, by: message.sender_id === row.asker_id ? 'asker' : 'owner', text: message.body, at: message.created_at })) };
      })));
    } catch (error) { return isNotMigrated(error) ? res.json([]) : failed(res, error); }
  });
  app.post('/api/admin/conversations/:id/close', guards.admin, route(async (req, res) => {
    if (!isAdmin(req.account.id)) return res.sendStatus(403);
    const target = { target_type: 'conversation', target_id: req.params.id, status: 'open' };
    if (!await tables.count('reports', target)) return res.sendStatus(404);
    await tables.update('conversations', { id: req.params.id }, { state: 'closed' });
    await tables.update('reports', target, { status: 'actioned' });
    return res.sendStatus(204);
  }));
}
