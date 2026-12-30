import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { onBoth, openSite, until } from './helpers/both-stores.js';
import { auth, config, serverFor } from './helpers/account-fixture.js';
import { database, person as inDatabase, supabaseClient } from './helpers/postgres.js';
import { createSupabaseStore } from '../server/supabase-store.js';

// Comments that appear at once, replies, editing, limits and reports. Synthetic people and words.
const ADMIN = crypto.randomUUID(), MINUTE = 60_000;
async function setup(t, kind, story = {}) {
  const site = await openSite(t, kind, { adminIds: ADMIN, scheduleAdminNotify: () => {} });
  const people = {};
  for (const name of ['Author', 'Ana', 'Ben', 'Cleo', 'Dan']) { people[name] = await site.person(); await site.call('PUT', '/api/account/profile', people[name], { displayName: name }); }
  const id = await site.story(people.Author, story);
  const list = async user => (await site.call('GET', `/api/stories/${id}/messages`, user)).body;
  const send = (user, text, parentId) => site.call('POST', `/api/stories/${id}/messages`, user, { text, parentId });
  const texts = async user => (await list(user)).items.map(item => item.text);
  const bell = async user => (await site.call('GET', '/api/notifications', user)).body.items.map(item => [item.type, item.name || '']).sort();
  const status = async answer => (await answer).status;
  return { ...site, people, id, list, send, texts, bell, status, report: (user, message) => status(site.call('POST', `/api/messages/${message}/report`, user, { reason: 'spam' })) };
}

onBoth('a comment appears at once, with one level of replies, and the right people are told', async (t, kind) => {
  const { people: { Author, Ana, Ben }, list, send, texts, bell, status, call, id } = await setup(t, kind);
  const { body: { id: first, state } } = await send(Ana, 'Lovely story'); assert.equal(state, 'accepted');
  assert.deepEqual(await texts(undefined), ['Lovely story'], 'a visitor sees it at once');
  const { body: { id: reply } } = await send(Ben, 'I agree', first); await send(Author, 'Thank you both', first);
  assert.equal(await status(send(Ana, 'A reply to a reply', reply)), 404, 'one level only');
  assert.equal(await status(send(Author, 'Alone')), 403, 'an author only answers');
  const { items } = await list(undefined);
  assert.deepEqual(items.filter(item => item.parentId === first).map(({ text, name, byAuthor }) => [text, name, byAuthor]), [['I agree', 'Ben', false], ['Thank you both', 'Author', true]]);
  assert.ok(items.every(item => !item.canEdit && !item.mine));
  await until(async () => (await bell(Ana)).length === 2 && (await bell(Author)).length === 1);
  assert.deepEqual([await bell(Ana), await bell(Ben)], [[['reply', 'Ben'], ['reply_author', '']], []]);
  const raw = (await call('GET', `/api/stories/${id}/messages`, Author)).text; for (const user of [Author, Ana, Ben]) assert.ok(!raw.includes(user), 'no account ids');
  assert.equal(await status(call('DELETE', `/api/messages/${first}`, Ben)), 404);
  assert.equal(await status(call('DELETE', `/api/messages/${first}`, Author)), 204);
  assert.deepEqual([await texts(Ana), await bell(Ana), await bell(Author)], [[], [], []], 'its replies and the news about them go with it');
});

onBoth('what waited or was refused before stays that way, whatever the author chooses later', async (t, kind) => {
  const { store, people: { Author, Ana, Ben }, id, texts, call } = await setup(t, kind);
  for (const [user, body, state] of [[Ana, 'waits', 'waiting'], [Ben, 'refused', 'refused']]) await store.tables.insert('comments', { post_id: id, user_id: user, body, state });
  const choose = mode => call('PUT', `/api/stories/${id}/comments`, Author, { mode });
  for (const mode of ['open', 'approve', 'off', 'open']) { await choose(mode); assert.deepEqual([await texts(undefined), await texts(Ana === 0)], [[], []], mode); }
  assert.deepEqual([await texts(Author), await texts(Ana), await texts(Ben)], [['waits'], ['waits'], ['refused']]);
});

onBoth('the author chooses for each story, also before it is public; off stays off', async (t, kind) => {
  const { people: { Author, Ana }, story, call, store, status } = await setup(t, kind);
  const draft = await story(Author, { status: 'draft', visibility: 'private' }), url = `/api/stories/${draft}/comments`;
  assert.deepEqual((await call('GET', url, Author)).body, { mode: 'open', ready: true });
  assert.deepEqual([await status(call('GET', url, Ana)), await status(call('PUT', url, Ana, { mode: 'off' })), await status(call('PUT', url, undefined, { mode: 'off' })), await status(call('PUT', url, Author, { mode: 'x' }))], [404, 404, 401, 400]);
  await call('PUT', url, Author, { mode: 'approve' }); await store.update(draft, Author, { status: 'shared', visibility: 'public' });
  assert.equal((await call('POST', `/api/stories/${draft}/messages`, Ana, { text: 'Hello' })).body.state, 'waiting');
  const old = await story(Author); await store.tables.insert('messages_off', { story_id: old });
  assert.equal((await call('GET', `/api/stories/${old}/comments`, Author)).body.mode, 'off');
  assert.equal(await status(call('POST', `/api/stories/${old}/messages`, Ana, { text: 'Hello' })), 403);
});

onBoth('a writer edits for 15 minutes, and an accepted comment is read again', async (t, kind) => {
  const { store, people: { Author, Ana, Ben }, id, list, send, texts, call, status } = await setup(t, kind);
  const { body: { id: first } } = await send(Ana, 'Helo'), edit = (user, text) => call('PUT', `/api/messages/${first}`, user, { text });
  assert.deepEqual([await status(edit(Ben, 'x')), await status(edit(Author, 'x')), await status(edit(Ana, 'see a.com')), await status(edit(Ana, 'Hello'))], [404, 404, 400, 200]);
  assert.deepEqual((await list(Ana)).items.map(item => [item.text, item.edited, item.canEdit]), [['Hello', true, true]]);
  await call('PUT', `/api/stories/${id}/comments`, Author, { mode: 'approve' });
  assert.equal((await edit(Ana, 'New words')).body.state, 'waiting'); assert.deepEqual(await texts(undefined), []);
  await call('POST', `/api/messages/${first}/accept`, Author);
  await store.tables.update('comments', { id: first }, { created_at: new Date(Date.now() - 16 * MINUTE).toISOString() });
  assert.deepEqual([(await edit(Ana, 'Late')).body.code, (await list(Ana)).items[0].canEdit], ['late', false]);
  assert.equal(await status(call('DELETE', `/api/messages/${first}`, Ana)), 204, 'deleting is always possible');
});

onBoth('new accounts have a smaller daily limit, and an author can answer more', async (t, kind) => {
  const { newcomer, people: { Author, Ana }, story, send, call } = await setup(t, kind), recent = await newcomer();
  const write = async (user, where, parentId) => (await call('POST', `/api/stories/${where}/messages`, user, { text: 'Hello', parentId })).status;
  const stories = [await story(Author), await story(Author)];
  assert.deepEqual([await write(recent, stories[0]), await write(recent, stories[0]), await write(recent, stories[1]), await write(recent, stories[1])], [201, 201, 201, 429]);
  const { body: { id: parent } } = await send(Ana, 'Question'), answers = [];
  for (let at = 0; at < 12; at++) answers.push((await send(Author, `Answer ${at}`, parent)).status);
  assert.ok(answers.every(status => status === 201));
});

onBoth('three reports from established accounts hide a comment until an administrator looks', async (t, kind) => {
  const { newcomer, people: { Author, Ana, Ben, Cleo, Dan }, id, list, send, texts, call, report, store } = await setup(t, kind);
  const { body: { id: bad } } = await send(Ana, 'Bad words'); await send(Ben, 'A reply', bad);
  for (const user of [await newcomer(), await newcomer(), await newcomer(), Ben, Ben, Cleo]) await report(user, bad);
  await new Promise(resolve => setTimeout(resolve, 80));
  assert.equal((await texts(undefined)).length, 2, 'new accounts, and one person twice, do not count');
  await report(Dan, bad); await until(async () => !(await texts(undefined)).length);
  assert.deepEqual([await texts(Author), (await list(Ana)).items.map(item => [item.state, item.canEdit])], [[], [['reported', false]]], 'hidden with its replies; its writer is told');
  assert.equal((await call('PUT', `/api/messages/${bad}`, Ana, { text: 'x' })).status, 403);
  const { body } = await call('GET', '/api/admin/message-reports', ADMIN); assert.ok(body.length === 6 && body.every(row => row.hidden));
  assert.equal((await call('POST', `/api/admin/messages/${bad}/keep`, Author)).status, 403);
  assert.equal((await call('POST', `/api/admin/messages/${bad}/keep`, ADMIN)).status, 204);
  assert.deepEqual([(await texts(undefined)).length, (await call('GET', '/api/admin/message-reports', ADMIN)).body], [2, []]);
  for (const user of [Ben, Cleo, Dan]) assert.equal(await report(user, bad), 201);
  await new Promise(resolve => setTimeout(resolve, 80)); assert.equal((await texts(undefined)).length, 2, 'the decision stands');
  // Deleted by the author while a report is open: gone for readers, still there for the administrator.
  await call('DELETE', `/api/messages/${bad}`, Author); assert.deepEqual(await texts(undefined), []);
  assert.equal((await call('GET', '/api/admin/message-reports', ADMIN)).body[0].text, 'Bad words');
  assert.equal(await store.tables.count('comments', { post_id: id, state: 'accepted', parent_id: null }), 0);
});

onBoth('the author of a story told as "Community member" is not named under it', async (t, kind) => {
  const { people: { Author, Ana }, id, list, send, call, bell } = await setup(t, kind, { show_name: false, version_log: [{ change: 'Posted as Community member', language: 'English', timestamp: new Date().toISOString() }] });
  const { body: { id: first } } = await send(Ana, 'Thank you'); await send(Author, 'With pleasure', first);
  assert.deepEqual((await list(undefined)).items.map(item => [item.name, item.byAuthor]), [['Ana', false], ['', true]]);
  assert.equal((await list(Author)).myName, '');
  await until(async () => (await bell(Ana)).length); assert.deepEqual(await bell(Ana), [['reply_author', '']]);
  await call('PUT', `/api/stories/${id}/reactions/like`, Author, { namesSeen: true });
  const people = await call('GET', `/api/stories/${id}/reactions`); assert.deepEqual(people.body.kinds, [{ kind: 'like', count: 1, names: [''], others: 0 }]);
  for (const url of [`/api/stories/${id}/messages`, `/api/stories/${id}/reactions`, `/api/stories/${id}/author`]) assert.ok(!(await call('GET', url, Ana)).text.includes('"Author"'), url);
});

test('before the migration every new message waits for the author, as it did', async t => {
  const db = await database({ until: '202701110005_push_user_agent.sql' }); t.after(() => db.close());
  const { base, server } = await serverFor(createSupabaseStore(config, supabaseClient(db))); t.after(() => new Promise(resolve => server.close(resolve)));
  const call = async (method, url, user, body) => { const response = await fetch(base + url, { method, headers: { ...(user ? auth(user) : {}), 'content-type': 'application/json' }, body: body && JSON.stringify(body) }), text = await response.text(); return { status: response.status, body: /^[[{]/.test(text) ? JSON.parse(text) : null }; };
  const [author, ana] = [await inDatabase(db), await inDatabase(db)];
  const { rows: [{ id }] } = await db.query("insert into public.stories (owner_user_id, original_language, text, status, visibility, moderation_status) values ($1, 'English', 'Synthetic', 'shared', 'public', 'approved') returning id", [author]);
  const { body } = await call('POST', `/api/stories/${id}/messages`, ana, { text: 'Hello' }); assert.equal(body.state, 'waiting');
  assert.deepEqual((await call('GET', `/api/stories/${id}/messages`)).body.items, []);
  const mine = (await call('GET', `/api/stories/${id}/messages`, author)).body; assert.deepEqual([mine.ready, mine.mode, mine.items.length], [false, 'approve', 1]);
  assert.equal((await call('POST', `/api/messages/${body.id}/accept`, author)).status, 204); assert.equal((await call('GET', `/api/stories/${id}/messages`)).body.items.length, 1);
  assert.equal((await call('POST', `/api/messages/${body.id}/report`, author, { reason: 'spam' })).status, 201);
  // Reactions: three kinds, no names.
  assert.equal((await call('PUT', `/api/stories/${id}/reactions/like`, ana, { namesSeen: true })).status, 400); assert.equal((await call('PUT', `/api/stories/${id}/reactions/thanks`, ana)).status, 204);
  assert.deepEqual((await call('GET', `/api/reactions?ids=${id}`)).body, { available: true, reactions: { [id]: { counts: { thanks: 1, learned: 0, my_culture: 0 }, mine: [] } }, comments: { [id]: 1 } });
  assert.deepEqual((await call('GET', `/api/stories/${id}/reactions`)).body, { available: false, kinds: [] });
  assert.deepEqual((await call('GET', '/api/account/links', ana)).body, { available: false, links: {} }); assert.equal((await call('GET', `/api/stories/${id}/author`, ana)).status, 200);
});
