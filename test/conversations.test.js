import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { onBoth, openSite, until } from './helpers/both-stores.js';
import { auth, config, serverFor } from './helpers/account-fixture.js';
import { database, person as inDatabase, supabaseClient } from './helpers/postgres.js';
import { createSupabaseStore } from '../server/supabase-store.js';
import { cleanWords, wordsProblem } from '../src/lib/message-text.js';

// Requests and conversations between two people. Synthetic people and words; nothing is sent.
const ADMIN = crypto.randomUUID();
async function setup(t, kind) {
  const alerts = [], site = await openSite(t, kind, { adminIds: ADMIN, scheduleAdminNotify: (_key, make) => { alerts.push(make().text); } }), people = {};
  for (const name of ['Author', 'Ana', 'Ben']) { people[name] = await site.person(); await site.call('PUT', '/api/account/profile', people[name], { displayName: name }); }
  const { call } = site, id = await site.story(people.Author, { title: 'The well' }), open = (user, value = true) => call('PUT', '/api/account/contact', user, { open: value });
  await call('PUT', '/api/account/profile', people.Author, { displayName: 'Author' }); // the story did not go through the API, so the saved feed is renewed
  const can = async (user, story = id) => (await call('GET', `/api/stories/${story}/contact`, user)).body?.state, ask = (user, text = 'Hello, may I ask?', story = id) => call('POST', `/api/stories/${story}/contact`, user, { text });
  const act = async (user, talk, what, body) => (await call('POST', `/api/conversations/${talk}/${what}`, user, body)).status, list = async user => (await call('GET', '/api/conversations', user)).body.items, read = async (user, talk) => (await call('GET', `/api/conversations/${talk}`, user));
  const bell = async user => (await call('GET', '/api/notifications', user)).body.items.map(item => [item.type, item.name]);
  return { ...site, alerts, people, id, open, can, ask, act, list, read, bell };
}

test('the words: line breaks stay, a first message has no link', () => {
  assert.equal(cleanWords(' Hello \r\n\n\n\n you\u202E '), 'Hello\n\nyou'); assert.equal(cleanWords({ a: 1 }), '');
  assert.deepEqual([wordsProblem('x'.repeat(501), { max: 500 }), wordsProblem('see a.com', { max: 500, links: false }), wordsProblem('see a.com', { max: 500 }), wordsProblem('\n', { max: 5 })], ['long', 'link', '', 'empty']);
});

onBoth('one request, then nothing until the storyteller accepts; then both write', async (t, kind) => {
  const { people: { Author, Ana, Ben }, open, can, ask, act, list, read, bell, call, id } = await setup(t, kind);
  assert.deepEqual((await call('GET', '/api/account/contact', Author)).body, { available: true, open: false, asked: false }, 'off for existing accounts');
  assert.deepEqual([await can(Ana), (await ask(Ana)).status], ['no', 403]);
  await open(Author); assert.deepEqual([await can(Ana), await can(Author), (await ask(undefined)).status, (await call('GET', `/api/stories/${id}/contact`)).status], ['can', 'no', 401, 401]);
  assert.deepEqual([(await ask(Ana, 'see a.com')).body.code, (await ask(Ana, 'x'.repeat(501))).body.code, (await ask(Ana, ' ')).body.code], ['link', 'long', 'empty']);
  const sent = await ask(Ana), talk = sent.body.conversationId; assert.equal(sent.status, 201);
  assert.deepEqual([(await ask(Ana)).status, await act(Ana, talk, 'messages', { text: 'More' }), await act(Author, talk, 'messages', { text: 'Early' }), await act(Ana, talk, 'accept')], [409, 403, 403, 404]);
  for (const result of [await read(Ben, talk), await read(undefined, talk)]) assert.ok([401, 404].includes(result.status) && !result.text.includes('Hello'));
  assert.deepEqual((await list(Author)).map(item => [item.name, item.toAnswer, item.unread]), [['Ana', true, true]]); assert.deepEqual(await list(Ben), []);
  await until(async () => (await bell(Author)).length); const notice = await call('GET', '/api/notifications', Author); assert.deepEqual(await bell(Author), [['contact_asked', 'Ana']]); assert.ok(!notice.text.includes('Hello') && !notice.text.includes('The well'), 'who, never what');
  assert.equal(await act(Author, talk, 'accept'), 204); assert.equal(await act(Author, talk, 'accept'), 404);
  await until(async () => (await bell(Ana)).length); assert.deepEqual(await bell(Ana), [['contact_accepted', 'Author']]);
  assert.equal(await act(Author, talk, 'messages', { text: 'Yes.\nSee https://example.org' }), 201); assert.equal(await act(Ben, talk, 'messages', { text: 'x' }), 404);
  await until(async () => (await bell(Ana)).length === 2);
  const seen = await read(Ana, talk); assert.deepEqual(seen.body.messages.map(item => [item.text, item.mine]), [['Hello, may I ask?', true], ['Yes.\nSee https://example.org', false]]);
  assert.deepEqual([seen.body.story, seen.body.canWrite], [{ id, title: 'The well' }, true]); for (const user of [Author, Ana]) assert.ok(!seen.text.includes(user), 'no account ids');
  await until(async () => (await call('GET', '/api/notifications', Ana)).body.unread === 0); assert.equal((await list(Ana))[0].unread, false);
});

onBoth('never on an anonymous, private or hidden story, and the reason is never given', async (t, kind) => {
  const { store, people: { Author, Ana }, story, open, can, ask, read, call, act } = await setup(t, kind); await open(Author);
  const hidden = { show_name: false, version_log: [{ change: 'Posted as Community member', language: 'English', timestamp: new Date().toISOString() }] };
  const anonymous = await story(Author, hidden), secret = await story(Author, { visibility: 'private' }), pending = await story(Author, { status: 'draft', visibility: 'private', moderation_status: 'pending_review' });
  for (const where of [anonymous, secret, pending]) { assert.equal(await can(Ana, where), 'no'); assert.ok([403, 404].includes((await ask(Ana, 'Hello', where)).status)); }
  const members = await story(Author, { access: 'Community only', title: 'SECRET' }), { body: { conversationId: talk } } = await ask(Ana, 'Hello', members);
  assert.ok(talk); assert.equal((await read(Ana, talk)).body.story, null, 'a members-only story is not named');
  await act(Author, talk, 'accept'); await new Promise(resolve => setTimeout(resolve, 60)); for (const user of [Ana, Author]) assert.ok(!(await call('GET', '/api/notifications', user)).text.includes('SECRET'));
  await open(Author, false); assert.equal((await read(Ana, talk)).body.canWrite, true, 'turning it off does not end conversations'); assert.equal(await store.tables.count('conversations'), 1);
});

onBoth('a decline and a block are not told', async (t, kind) => {
  const { people: { Author, Ana, Ben }, id, open, can, ask, act, list, read, call, bell } = await setup(t, kind); await open(Author);
  const { body: { conversationId: talk } } = await ask(Ana); await until(async () => (await bell(Author)).length); assert.equal(await act(Author, talk, 'decline'), 204);
  assert.deepEqual([await can(Ana), (await list(Ana))[0].state, (await read(Ana, talk)).body.state, await list(Author), (await read(Author, talk)).status, await bell(Ana)], ['asked', 'asked', 'asked', [], 404, []]);
  const { body: { conversationId: other } } = await ask(Ben); await act(Author, other, 'accept'); assert.equal(await act(Author, other, 'block'), 204);
  assert.equal(await act(Ben, other, 'messages', { text: 'Hello?' }), 403); assert.ok(!/block/i.test(JSON.stringify((await call('POST', `/api/conversations/${other}/messages`, Ben, { text: 'x' })).body)));
  assert.deepEqual([(await read(Ben, other)).body.blocked, (await read(Author, other)).body.blocked], [false, true]);
  assert.equal((await call('POST', `/api/stories/${id}/messages`, Ben, { text: 'A comment' })).status, 403, 'the same block as for comments');
  assert.equal((await call('GET', '/api/account/blocked', Author)).body[0].name, 'Ben');
});

onBoth('an administrator reads a conversation only while it is reported', async (t, kind) => {
  const { people: { Author, Ana, Ben }, open, ask, act, read, call, alerts } = await setup(t, kind); await open(Author);
  const { body: { conversationId: talk } } = await ask(Ana, 'Bad words here'), { body: { conversationId: quiet } } = await ask(Ben, 'Nothing wrong');
  const reports = () => call('GET', '/api/admin/conversation-reports', ADMIN);
  assert.deepEqual([(await reports()).body, (await read(ADMIN, talk)).status, await act(ADMIN, talk, 'accept'), (await call('POST', `/api/admin/conversations/${talk}/close`, ADMIN)).status], [[], 404, 404, 404]);
  const body = { reason: 'disrespectful', details: '' }; assert.deepEqual([await act(Ben, talk, 'report', body), await act(Author, talk, 'report', body), await act(Author, talk, 'report', body)], [404, 201, 200]);
  assert.ok(alerts.length && !alerts.join().includes('Bad words'));
  const found = await reports(); assert.deepEqual([found.body.length, found.body[0].messages[0].text, found.body[0].asker, found.body[0].reporter], [1, 'Bad words here', 'Ana', 'Author']); assert.ok(!found.text.includes('Nothing wrong') && !found.text.includes(Ana));
  assert.equal((await call('GET', '/api/admin/conversation-reports', Author)).status, 403); assert.equal((await call('POST', `/api/admin/conversations/${talk}/close`, Author)).status, 403);
  assert.equal((await call('GET', '/api/admin/reports', ADMIN)).body.length, 0, 'the queue for posts is separate');
  assert.equal((await call('POST', `/api/admin/reports/${found.body[0].id}/dismiss`, ADMIN)).status, 204); assert.deepEqual((await reports()).body, []);
  await act(Ana, talk, 'report', body); assert.equal((await call('POST', `/api/admin/conversations/${talk}/close`, ADMIN)).status, 204);
  assert.deepEqual([(await reports()).body, (await read(Ana, talk)).body.state, await act(Author, talk, 'accept'), (await read(Author, quiet)).body.state], [[], 'closed', 404, 'asked']);
});

onBoth('few requests a day, fewer for a new account', async (t, kind) => {
  const { person, newcomer, people: { Ana }, story, open, ask } = await setup(t, kind), recent = await newcomer(), statuses = [], fresh = [];
  for (let at = 0; at < 6; at++) { const author = await person(); await open(author); await ask(author); const where = await story(author, { storyteller_name: 'Someone' }); statuses.push((await ask(Ana, 'Hello', where)).status); if (at < 2) fresh.push((await ask(recent, 'Hello', where)).status); }
  assert.deepEqual([statuses, fresh], [[201, 201, 201, 201, 201, 429], [201, 429]]);
});

onBoth('deleting the story keeps its conversations and their reports, without the story', async (t, kind) => {
  const { store, people: { Author, Ana, Ben }, id, open, ask, act, list, read, bell, call } = await setup(t, kind); await open(Author);
  const talk = (await ask(Ana, 'Bad words here')).body.conversationId, waiting = (await ask(Ben)).body.conversationId, reports = () => call('GET', '/api/admin/conversation-reports', ADMIN);
  await act(Author, talk, 'accept'); await act(Author, talk, 'messages', { text: 'Rude answer' }); assert.equal(await act(Ana, talk, 'report', { reason: 'disrespectful', details: '' }), 201);
  await until(async () => (await bell(Ana)).length === 2); assert.equal((await read(Ana, talk)).body.story.title, 'The well');
  assert.equal((await call('DELETE', `/api/stories/${id}`, Author)).status, 204);
  assert.equal((await store.tables.find('conversations', { id: talk }))[0].story_id, null);
  for (const [user, name] of [[Ana, 'Author'], [Author, 'Ana']]) {
    const seen = await read(user, talk); assert.deepEqual([seen.status, seen.body.name, seen.body.story, seen.body.canWrite, seen.body.messages.map(item => item.text)], [200, name, null, true, ['Bad words here', 'Rude answer']]); assert.ok(!seen.text.includes('The well'));
    assert.ok((await list(user)).some(item => item.id === talk));
  }
  assert.deepEqual([await act(Ana, talk, 'messages', { text: 'Still here' }), await act(Author, talk, 'messages', { text: 'Me too' }), await act(Author, waiting, 'accept')], [201, 201, 204]);
  assert.equal((await bell(Ana)).length > 0, true, 'the news about a conversation stays too');
  const found = await reports(); assert.deepEqual([found.body.length, found.body[0].conversationId, found.body[0].reporter, found.body[0].messages.map(item => item.text)], [1, talk, 'Ana', ['Bad words here', 'Rude answer', 'Still here', 'Me too']]); assert.ok(!found.text.includes('The well'));
  assert.equal((await call('POST', `/api/admin/conversations/${talk}/close`, ADMIN)).status, 204);
  assert.deepEqual([(await reports()).body, (await read(Ana, talk)).body.state, (await read(Author, talk)).body.state], [[], 'closed', 'closed']);
});

onBoth('deleting an account deletes its conversations for both people, also after the story is gone', async (t, kind) => {
  const { store, people: { Author, Ana, Ben }, id, open, ask, act, list, bell } = await setup(t, kind); await open(Author);
  const one = (await ask(Ana)).body.conversationId, two = (await ask(Ben)).body.conversationId;
  for (const talk of [one, two]) { await act(Author, talk, 'accept'); await act(Author, talk, 'messages', { text: 'Hello' }); await act(Author, talk, 'report', { reason: 'spam' }); }
  await until(async () => (await bell(Ben)).length === 2 && (await bell(Ana)).length === 2);
  await store.deleteAccount(Ana); assert.deepEqual([(await list(Author)).length, await store.tables.count('conversation_messages'), await store.tables.count('reports')], [1, 2, 1]);
  await store.deleteStory(id, Author); assert.equal((await list(Ben)).length, 1);
  await store.deleteAccount(Author); assert.deepEqual([await list(Ben), await bell(Ben), await store.tables.count('conversations'), await store.tables.count('conversation_messages'), await store.tables.count('reports')], [[], [], 0, 0, 0]);
});

test('before the migration there is no button, no setting and no conversation, and the story opens', async t => {
  const db = await database({ until: '202701110008_profile_links.sql' }); t.after(() => db.close());
  const { base, server } = await serverFor(createSupabaseStore(config, supabaseClient(db))); t.after(() => new Promise(resolve => server.close(resolve)));
  const [author, ana] = [await inDatabase(db), await inDatabase(db)], call = async (method, url, body) => { const response = await fetch(base + url, { method, headers: { ...auth(ana), 'content-type': 'application/json' }, body: body && JSON.stringify(body) }); return [response.status, await response.json()]; };
  const { rows: [{ id }] } = await db.query("insert into public.stories (owner_user_id, original_language, text, storyteller_name, status, visibility, moderation_status) values ($1, 'English', 'Synthetic', 'Someone', 'shared', 'public', 'approved') returning id", [author]);
  assert.deepEqual([await call('GET', `/api/stories/${id}/contact`), await call('GET', '/api/account/contact'), await call('GET', '/api/conversations')], [[200, { state: 'no' }], [200, { available: false }], [200, { available: false, items: [] }]]);
  assert.equal((await call('PUT', '/api/account/contact', { open: true }))[0], 503); assert.equal((await call('GET', `/api/stories/${id}`))[0], 200);
});
