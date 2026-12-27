import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { onBoth, openSite, until } from './helpers/both-stores.js';
import { cleanMessage, messageProblem } from '../src/lib/message-text.js';
import { fixtureStore, serverFor, auth } from './helpers/account-fixture.js';

// Synthetic people, stories and words. No email is sent.
const ADMIN = crypto.randomUUID();
async function setup(t, kind) {
  const alerts = [], site = await openSite(t, kind, { scheduleAdminNotify: (key, make) => { alerts.push([key, make().text]); }, adminIds: ADMIN });
  const [author, writer, other] = [await site.person(), await site.person(), await site.person()];
  for (const [user, name] of [[author, 'Author'], [writer, 'Writer']]) await site.call('PUT', '/api/account/profile', user, { displayName: name });
  const id = await site.story(author);
  const list = async (user, story = id) => (await site.call('GET', `/api/stories/${story}/messages`, user)).body;
  const send = (user, text, story = id) => site.call('POST', `/api/stories/${story}/messages`, user, { text });
  const mode = value => site.call('PUT', `/api/stories/${id}/comments`, author, { mode: value });
  const act = (user, message, action, method = 'POST', body) => site.call(method, `/api/messages/${message}${action && `/${action}`}`, user, body).then(answer => answer.status);
  const bell = async user => (await site.call('GET', '/api/notifications', user)).body.items.map(item => [item.type, item.count]);
  return { ...site, alerts, author, writer, other, id, list, send, act, bell, mode };
}

test('the rules for the words: one line, 1 to 300 characters, no links', () => {
  assert.equal(cleanMessage('  This\n touched \u202Eme\u0000 '), 'This touched me');
  assert.equal(cleanMessage('👨‍👩‍👧'), '👨‍👩‍👧', 'joiners stay');
  for (const text of ['Merci.', '❤️', 'እናመሰግናለን', 'It touched me...thank you', 'x'.repeat(300), 'We walked 3.5 km. Then home.', 'Merci.Encore']) assert.equal(messageProblem(text), '', text);
  for (const [text, problem] of [['', 'empty'], ['...', 'empty'], ['x'.repeat(301), 'long'], ['see https://a.test', 'link'], ['WWW.A.TEST', 'link'], ['go to example.com now', 'link'], ['me@mail.example', 'link'], ['bit.ly/x', 'link']]) assert.equal(messageProblem(text), problem, text);
});

onBoth('approve first: a comment is seen by its writer and the author only, until the author accepts it', async (t, kind) => {
  const { author, writer, other, id, list, send, act, bell, call, mode } = await setup(t, kind);
  assert.deepEqual((await mode('approve')).body, { mode: 'approve', ready: true });
  assert.equal((await send(undefined, 'Hello')).status, 401); assert.equal((await send(author, 'Hello')).status, 403);
  assert.equal((await send(writer, 'https://a.test')).status, 400);
  assert.equal((await send(writer, ' This touched\nme. ')).status, 201);
  for (const user of [author, writer]) assert.deepEqual((await list(user)).items.map(({ text, name, state, mine }) => [text, name, state, mine]), [['This touched me.', 'Writer', 'waiting', user === writer]]);
  for (const user of [other, undefined]) assert.deepEqual((await list(user)).items, []);
  await until(async () => (await bell(author)).length); assert.deepEqual(await bell(author), [['message', 1]]);
  const [{ id: message }] = (await list(author)).items;
  for (const user of [writer, other]) for (const action of ['accept', 'refuse', 'block']) assert.equal(await act(user, message, action), 404, 'only the author decides');
  assert.equal(await act(author, message, 'accept'), 204); assert.equal(await act(author, message, 'accept'), 409);
  assert.deepEqual((await list(undefined)).items.map(item => [item.text, item.name, item.state]), [['This touched me.', 'Writer', 'accepted']]);
  await until(async () => (await bell(writer)).length); assert.deepEqual(await bell(writer), [['message_accepted', 1]]);
  const raw = (await call('GET', `/api/stories/${id}/messages`, author)).text;
  for (const user of [writer, author]) assert.ok(!raw.includes(user), 'no account ids');
  // Removed by the author: gone for everyone; its writer is not told, and can delete it.
  assert.equal(await act(author, message, 'refuse'), 204);
  assert.deepEqual([(await list(undefined)).items, (await list(author)).items, (await bell(author)), (await bell(writer))], [[], [], [], []]);
  assert.equal((await list(writer)).items[0].state, 'waiting');
  assert.equal(await act(other, message, '', 'DELETE'), 404); assert.equal(await act(author, message, '', 'DELETE'), 404, 'the author has already refused it');
  assert.equal(await act(writer, message, '', 'DELETE'), 204); assert.deepEqual((await list(writer)).items, []);
});

onBoth('public stories only, three under a story, ten a day', async (t, kind) => {
  const { store, author, writer, story, list, send } = await setup(t, kind);
  for (const changes of [{ visibility: 'private' }, { access: 'Community only' }, { status: 'draft', visibility: 'private', moderation_status: 'pending_review' }]) {
    const closed = await story(author, changes);
    assert.equal((await send(writer, 'Hello', closed)).status, 404); assert.equal((await list(writer, closed)).available, false);
  }
  const statuses = [];
  for (let at = 0; at < 4; at++) { const next = await story(author); for (let n = 0; n < 4; n++) statuses.push((await send(writer, `Hello ${n}`, next)).status); }
  assert.deepEqual(statuses, [201, 201, 201, 429, 201, 201, 201, 429, 201, 201, 201, 429, 201, 429, 429, 429]);
  // A story that becomes private shows nothing.
  const open = await story(author), late = (await send(author, 'x', open)).status; assert.equal(late, 403);
  await store.update(open, author, { visibility: 'private' }); assert.equal((await list(author, open)).available, false);
});

onBoth('the author can turn messages off, block a person, and undo both', async (t, kind) => {
  const { author, writer, other, id, story, list, send, act, call } = await setup(t, kind);
  const second = await story(author), elsewhere = await story(other);
  for (const where of [id, second, elsewhere]) await send(writer, 'Hello', where);
  await send(other, 'From another person');
  await act(author, (await list(author, second)).items[0].id, 'accept');
  assert.equal((await call('PUT', `/api/stories/${id}/messages/off`, writer, { off: true })).status, 403);
  await call('PUT', `/api/stories/${id}/messages/off`, author, { off: true });
  assert.deepEqual([(await list(undefined)).off, (await list(author)).items, (await send(other, 'Hi')).status], [true, [], 403]);
  await call('PUT', `/api/stories/${id}/messages/off`, author, { off: false }); assert.equal((await list(author)).items.length, 2, 'nothing was lost');
  const { id: message } = (await list(author)).items.find(item => item.name === 'Writer');
  assert.equal(await act(author, message, 'block'), 204);
  assert.deepEqual([(await list(author)).items.length, (await list(undefined, second)).items.length, (await list(other, elsewhere)).items.length], [1, 0, 1], 'only under the stories of this author');
  assert.deepEqual([(await send(writer, 'Again')).status, (await send(writer, 'Again', second)).status, (await send(writer, 'Again', elsewhere)).status], [403, 403, 201]);
  const { body: [blocked], text } = await call('GET', '/api/account/blocked', author);
  assert.equal(blocked.name, 'Writer'); assert.ok(!text.includes(writer));
  assert.equal((await call('DELETE', `/api/account/blocked/${blocked.id}`, writer)).status, 404);
  assert.equal((await call('DELETE', `/api/account/blocked/${blocked.id}`, author)).status, 204);
  assert.equal((await send(writer, 'Again')).status, 201);
});

onBoth('anyone signed in can report, an administrator can hide, the author cannot bring it back', async (t, kind) => {
  const { store, author, writer, other, id, list, send, act, call, alerts, mode } = await setup(t, kind);
  await mode('approve');
  await send(writer, 'Bad words'); const [{ id: message }] = (await list(author)).items;
  const report = user => act(user, message, 'report', 'POST', { reason: 'disrespectful' });
  assert.deepEqual([await report(other), await report(undefined), await report(writer)], [404, 401, 404], 'not by somebody who cannot see it');
  await act(author, message, 'accept');
  assert.deepEqual([await report(other), await report(other), await report(author)], [201, 200, 201]);
  assert.match(alerts[0][1], /Under the post: Synthetic title\nReason: Disrespectful/); assert.ok(!alerts[0][1].includes('Bad words'));
  assert.deepEqual((await call('GET', '/api/admin/reports', ADMIN)).body, [], 'the queue for posts is separate');
  assert.equal((await call('GET', '/api/admin/message-reports', author)).status, 403);
  const { body } = await call('GET', '/api/admin/message-reports', ADMIN);
  assert.deepEqual([body.length, body[0].text, body[0].name, body[0].storyId], [2, 'Bad words', 'Writer', id]);
  assert.equal((await call('POST', `/api/admin/reports/${body[0].id}/dismiss`, ADMIN)).status, 204);
  assert.equal((await call('POST', `/api/admin/messages/${message}/hide`, author)).status, 403);
  assert.equal((await call('POST', `/api/admin/messages/${message}/hide`, ADMIN)).status, 204);
  assert.deepEqual([(await list(undefined)).items, (await call('GET', '/api/admin/message-reports', ADMIN)).body, (await list(writer)).items[0].state], [[], [], 'hidden']);
  assert.equal(await act(author, message, 'accept'), 409);
  await act(writer, message, '', 'DELETE'); assert.equal(await store.tables.count('reports'), 0, 'its reports go with it');
});

onBoth('deleting a story or an account deletes the messages and everything about them', async (t, kind) => {
  const { store, author, writer, other, id, story, list, send, act, bell, call } = await setup(t, kind);
  const second = await story(author);
  for (const where of [id, second]) { await send(writer, 'Hello', where); await act(author, (await list(author, where)).items[0].id, 'accept'); }
  await until(async () => (await bell(author)).length === 2);
  await act(other, (await list(other)).items[0].id, 'report', 'POST', { reason: 'spam' });
  await call('PUT', `/api/stories/${id}/messages/off`, author, { off: true });
  await store.deleteStory(id, author);
  assert.deepEqual([await store.tables.count('comments'), await store.tables.count('reports'), await store.tables.count('messages_off')], [1, 0, 0]);
  await act(author, (await list(author, second)).items[0].id, 'block');
  await store.deleteAccount(writer);
  for (const table of ['comments', 'message_blocks', 'notifications']) assert.equal(await store.tables.count(table), 0, table);
});

test('without the tables the messages are hidden and a story still opens', async t => {
  const { base, server } = await serverFor(fixtureStore()); t.after(() => new Promise(resolve => server.close(resolve)));
  assert.deepEqual(await (await fetch(`${base}/api/stories/shared-1/messages`)).json(), { available: false, items: [] });
  assert.equal((await fetch(`${base}/api/stories/shared-1/messages`, { method: 'POST', headers: { ...auth('a'), 'content-type': 'application/json' }, body: '{"text":"Hi"}' })).status, 503);
});
