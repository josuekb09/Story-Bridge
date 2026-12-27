import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import vm from 'node:vm';
import { onBoth, openSite, openStore, until } from './helpers/both-stores.js';
import { fixtureStore, serverFor, auth, storyRow } from './helpers/account-fixture.js';
import { sendEmail } from '../server/admin-notify.js';
import { channelReport, channelState, createNames, createNotifier, deviceKind, isQuiet, johannesburg, MAX_EMAILS_PER_DAY, pushProblem, safeName, validSubscription, WAIT_MS } from '../server/notifications.js';
import { createSupabaseStore } from '../server/supabase-store.js';
import { database, supabaseClient } from './helpers/postgres.js';
import { notificationText } from '../src/lib/notification-text.js';
import en from '../src/locales/en.json' with { type: 'json' };

// Synthetic people and stories. Nothing is sent: push and email are lists in memory.
const NOON = Date.parse('2026-12-28T10:00:00Z'), HOUR = 3_600_000, DAY = 24 * HOUR;
const env = { RESEND_API_KEY: 'fake', USER_NOTIFY_FROM: 'Test <test@example.test>', VAPID_PUBLIC_KEY: 'x', VAPID_PRIVATE_KEY: 'x' };
const device = name => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, keys: { p256dh: 'p'.repeat(87), auth: 'a'.repeat(22) } });
function channels(start = NOON) {
  const box = { now: start, pushes: [], emails: [], pushError: null };
  return Object.assign(box, { options: { env, clock: () => box.now, sendPush: async (to, payload) => { if (box.pushError) throw box.pushError; box.pushes.push({ to: to.endpoint, ...JSON.parse(payload) }); }, email: async message => { box.emails.push(message); return 'sent'; } } });
}
async function setup(t, kind, start) {
  const box = channels(start), site = await openSite(t, kind, { notifierOptions: box.options });
  const notifier = createNotifier({ tables: site.store.tables, publicStories: async ids => new Map((await site.store.listAccess(ids)).filter(row => row.status === 'shared' && row.visibility === 'public' && row.access !== 'Community only').map(row => [row.id, row])), emailOf: id => site.store.contactEmail(id), secret: 'test', ...box.options });
  const rows = user => site.store.tables.find('notifications', { user_id: user });
  const react = async (story, kind_, user, on = true) => { assert.equal((await site.call(on ? 'PUT' : 'DELETE', `/api/stories/${story}/reactions/${kind_}`, user, on ? { namesSeen: true } : undefined)).status, 204); };
  return { ...site, box, notifier, rows, react };
}

onBoth('reactions are grouped, count people, and never send an account id', async (t, kind) => {
  const { call, person, story, react, rows, box } = await setup(t, kind);
  const [author, ana, ben, cleo] = [await person(), await person(), await person(), await person()], id = await story(author);
  for (const user of [ana, ben, author]) await react(id, 'learned', user);
  await react(id, 'thanks', ana); await react(id, 'learned', ana);
  await until(async () => (await rows(author)).length === 3);
  const { body, text } = await call('GET', '/api/notifications', author);
  assert.deepEqual(body.items.map(({ detail, count, unread, title, storyId }) => [detail, count, unread, title, storyId]).sort(), [['learned', 2, true, 'Synthetic title', id], ['thanks', 1, true, 'Synthetic title', id]]);
  assert.equal(body.unread, 2);
  for (const user of [ana, ben]) assert.ok(!text.includes(user), 'no account ids');
  assert.deepEqual((await call('GET', '/api/notifications', ana)).body.items, [], 'each person sees their own');
  assert.equal((await call('GET', '/api/notifications')).status, 401);
  // Undone before it was read: corrected. Undone and repeated after it was read: no second message.
  await react(id, 'learned', ben, false);
  await until(async () => (await rows(author)).length === 2);
  const seen = (await call('GET', '/api/notifications', author)).body.items;
  assert.equal(seen.find(item => item.detail === 'learned').count, 1);
  box.now += 1000; await react(id, 'learned', cleo);
  await until(async () => (await rows(author)).length === 3);
  const until_ = seen.find(item => item.detail === 'learned').at;
  assert.equal((await call('POST', '/api/notifications/read', author, { until: until_ })).status, 204);
  const after = (await call('GET', '/api/notifications', author)).body;
  assert.deepEqual([after.unread, after.items[0].detail, after.items[0].count], [1, 'learned', 1], 'what arrived after the list was opened stays unread');
  assert.equal((await call('POST', '/api/notifications/read', author, { key: after.items[0].key, until: after.items[0].at })).status, 204);
  await react(id, 'learned', cleo, false); await react(id, 'learned', cleo);
  await new Promise(resolve => setTimeout(resolve, 100));
  assert.equal((await call('GET', '/api/notifications', author)).body.unread, 0);
});

onBoth('members-only and private stories are never named, also when they change later', async (t, kind) => {
  const { store, person, story, react, rows, box, notifier, call } = await setup(t, kind);
  const [author, ana] = [await person(), await person()];
  const members = await story(author, { access: 'Community only', title: 'SECRET' }), open = await story(author, { title: 'Later private' });
  await react(members, 'thanks', ana); await react(open, 'thanks', ana);
  await until(async () => (await rows(author)).length === 1);
  await notifier.subscribe(author, validSubscription(device('one')), 'en');
  await store.update(open, author, { visibility: 'private' });
  box.now += WAIT_MS;
  await notifier.dispatch();
  assert.deepEqual(box.pushes, []);
  assert.deepEqual((await call('GET', '/api/notifications', author)).body.items, []);
});

onBoth('one push and one email a day, after ten minutes, never at night, never after reading', async (t, kind) => {
  const { store, person, story, react, rows, box, notifier, call } = await setup(t, kind);
  const [author, ana, ben] = [await person('author@example.test'), await person(), await person()], id = await story(author, { title: 'The "well" <b>' });
  assert.equal((await call('POST', '/api/notifications/devices', author, { subscription: device('one'), lang: 'fr' })).status, 204);
  assert.equal((await call('PUT', '/api/notifications/settings', author, { email: true, lang: 'en' })).status, 200);
  await react(id, 'learned', ana); await react(id, 'learned', ben);
  await until(async () => (await rows(author)).length === 2);
  await notifier.dispatch(); assert.deepEqual([box.pushes.length, box.emails.length], [0, 0], 'reactions are grouped first');
  box.now += WAIT_MS;
  await Promise.all([notifier.dispatch(), notifier.dispatch()]);
  assert.deepEqual(box.pushes, [{ to: device('one').endpoint, title: 'Story Bridge', body: '2 personnes ont appris quelque chose grâce à «\u00a0The "well" <b>\u00a0».', url: `/stories/${id}` }]);
  const [mail] = box.emails;
  assert.deepEqual([box.emails.length, mail.to, mail.from], [1, 'author@example.test', 'Test <test@example.test>']);
  assert.match(mail.text, /2 people learned something from “The "well" <b>”\./); assert.match(mail.html, /&lt;b&gt;/);
  assert.match(mail.headers['List-Unsubscribe'], /^<https:\/\/.+\/api\/email\/unsubscribe\?u=.+&s=.+>$/); assert.equal(mail.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
  assert.ok(![ana, ben].some(user => JSON.stringify([box.pushes, mail]).includes(user)));
  // More on the same day waits for the next one; a restarted server knows it.
  await react(id, 'thanks', ana); await until(async () => (await rows(author)).length === 3);
  box.now += 2 * HOUR;
  const restarted = () => createNotifier({ tables: store.tables, publicStories: async ids => new Map((await store.listAccess(ids)).map(row => [row.id, row])), emailOf: user => store.contactEmail(user), secret: 'test', ...box.options });
  await restarted().dispatch(); assert.deepEqual([box.pushes.length, box.emails.length], [1, 1]);
  box.now = Date.parse('2026-12-29T04:59:00Z'); await restarted().dispatch(); assert.equal(box.pushes.length, 1, '06:59 in Johannesburg is still night');
  box.now = Date.parse('2026-12-29T05:00:00Z'); await Promise.all([restarted().dispatch(), restarted().dispatch()]);
  assert.deepEqual([box.pushes.length, box.emails.length], [2, 2], 'once, although two servers were running');
  assert.match(box.pushes[1].body, /vous a dit merci/, 'only what is new');
  // Read in the app: nothing is sent.
  await react(id, 'my_culture', ana); await until(async () => (await rows(author)).length === 4);
  await call('POST', '/api/notifications/read', author, { until: new Date(box.now + DAY).toISOString() });
  box.now += DAY; await notifier.dispatch();
  assert.deepEqual([box.pushes.length, box.emails.length], [2, 2]);
});

onBoth('email needs a yes and a confirmed address, and stops with one click', async (t, kind) => {
  const { person, story, react, rows, box, notifier, call } = await setup(t, kind);
  const [silent, unconfirmed, author, ana] = [await person('no@example.test'), await person('maybe@example.test', false), await person('yes@example.test'), await person()];
  for (const user of [unconfirmed, author]) await call('PUT', '/api/notifications/settings', user, { email: true });
  for (const user of [silent, unconfirmed, author]) { await react(await story(user), 'thanks', ana); await until(async () => (await rows(user)).length === 1); }
  assert.deepEqual([(await call('GET', '/api/notifications', silent)).body.emailAsked, (await call('GET', '/api/notifications', author)).body.emailAsked], [false, true]);
  box.now += WAIT_MS; await notifier.dispatch();
  assert.deepEqual(box.emails.map(mail => mail.to), ['yes@example.test']);
  const link = path => path.replace(/^.*\/api/, '/api');
  // The link in the test email is signed by the test notifier; the site signs with its own secret.
  const site = createNotifier({ tables: {}, publicStories: async () => new Map(), secret: 'sb_secret_fake_local_test_key_123456', ...box.options });
  const url = link(site.unsubscribeUrl(author));
  assert.equal((await call('GET', url.replace(/s=./, match => match === 's=A' ? 's=B' : 's=A'))).status, 400);
  assert.equal((await call('GET', url.replace(author, silent))).status, 400, 'a link works for one person only');
  assert.equal((await call('GET', '/api/notifications', author)).body.email, true);
  assert.equal((await call('POST', url)).status, 200);
  assert.equal((await call('GET', '/api/notifications', author)).body.email, false);
  await call('PUT', '/api/notifications/settings', author, { email: true });
  assert.equal((await call('GET', url)).status, 200);
  assert.equal((await call('GET', '/api/notifications', author)).body.email, false);
});

onBoth('the whole app sends at most 40 emails a day', async (t, kind) => {
  const { store, person, box, notifier } = await setup(t, kind);
  for (let at = 0; at < MAX_EMAILS_PER_DAY + 3; at++) {
    const user = await person(`p${at}@example.test`);
    await store.tables.insert('notifications', { user_id: user, type: 'approved', event_key: 'x', created_at: new Date(NOON).toISOString() });
    await notifier.saveSettings(user, { email: true });
  }
  box.now += WAIT_MS; await notifier.dispatch(); await notifier.dispatch();
  assert.equal(box.emails.length, MAX_EMAILS_PER_DAY);
  box.now += DAY; await notifier.dispatch();
  assert.equal(box.emails.length, MAX_EMAILS_PER_DAY + 3, 'the others the next day');
});

onBoth('devices: only browser services, removed when expired, moved when another person signs in', async (t, kind) => {
  const { store, person, story, react, rows, box, notifier, call } = await setup(t, kind);
  const [author, ana] = [await person(), await person()], id = await story(author);
  for (const endpoint of ['http://fcm.googleapis.com/x', 'https://example.org/x', 'https://fcm.googleapis.com.example.org/x', 'https://127.0.0.1/x', 'https://fcm.googleapis.com:8080/x', 'nonsense']) assert.equal((await call('POST', '/api/notifications/devices', author, { subscription: { ...device('x'), endpoint } })).status, 400, endpoint);
  assert.equal((await call('POST', '/api/notifications/devices', undefined, { subscription: device('one') })).status, 401);
  await call('POST', '/api/notifications/devices', ana, { subscription: device('one') }); await call('POST', '/api/notifications/devices', author, { subscription: device('one') });
  assert.deepEqual((await store.tables.find('push_subscriptions')).map(row => row.user_id), [author]);
  await react(id, 'thanks', ana); await until(async () => (await rows(author)).length === 1);
  box.now += WAIT_MS; box.pushError = Object.assign(new Error('gone'), { statusCode: 410 });
  await notifier.dispatch(); assert.equal(await store.tables.count('push_subscriptions'), 0);
  for (let at = 0; at < 12; at++) await notifier.subscribe(author, validSubscription(device(`d${at}`)), 'en');
  assert.equal(await store.tables.count('push_subscriptions'), 10);
  await call('DELETE', '/api/notifications/devices', ana, { endpoint: device('d11').endpoint }); assert.equal(await store.tables.count('push_subscriptions'), 10, "not somebody else's");
  await call('DELETE', '/api/notifications/devices', author, { endpoint: device('d11').endpoint }); assert.equal(await store.tables.count('push_subscriptions'), 9);
  await call('DELETE', '/api/notifications/devices', author, {}); assert.equal(await store.tables.count('push_subscriptions'), 0);
});

onBoth('deleting a story or an account deletes its notifications, settings and devices', async (t, kind) => {
  const { store, person, story, react, rows, notifier } = await setup(t, kind);
  const [author, ana, ben] = [await person(), await person(), await person()], first = await story(author), second = await story(author);
  for (const id of [first, second]) for (const user of [ana, ben]) await react(id, 'thanks', user);
  await until(async () => (await rows(author)).length === 4);
  await store.deleteStory(first, author); assert.equal((await rows(author)).length, 2);
  await store.deleteAccount(ana); assert.deepEqual((await rows(author)).map(row => row.actor_id), [ben], 'what a person did leaves with them');
  await notifier.saveSettings(author, { email: true }); await notifier.subscribe(author, validSubscription(device('one')), 'en');
  await store.deleteAccount(author);
  for (const table of ['notifications', 'notification_settings', 'push_subscriptions']) assert.equal(await store.tables.count(table), 0, table);
});

onBoth('an approved first post is announced once, by name only when it is public', async (t, kind) => {
  for (const access of ['Public', 'Community only']) {
    const site = await openSite(t, kind, { adminIds: ADMIN, notifierOptions: channels().options });
    const author = await site.person(), id = await site.story(author, { status: 'draft', visibility: 'private', requested_visibility: 'public', moderation_status: 'pending_review', first_post: true, access, title: 'First' });
    assert.equal((await site.call('POST', `/api/admin/posts/${id}/approve`, ADMIN)).status, 200);
    const { items: [item] } = await until(async () => { const { body } = await site.call('GET', '/api/notifications', author); return body.items.length && body; });
    assert.deepEqual([item.type, item.title, item.storyId], access === 'Public' ? ['approved', 'First', id] : ['approved', '', '']);
  }
});
const ADMIN = crypto.randomUUID();

test('before the migration, or with the database down, the bell is off and everything else works', async t => {
  const db = await database({ until: '202701100001_nebius.sql' }); t.after(() => db.close());
  const store = createSupabaseStore({ url: 'https://example.supabase.co', secretKey: 'fake', bucket: 'b' }, supabaseClient(db));
  const { base, server } = await serverFor(store, { routeOptions: { notifierOptions: channels().options } }); t.after(() => new Promise(resolve => server.close(resolve)));
  const { person } = await import('./helpers/postgres.js');
  const [author, ana] = [await person(db), await person(db)];
  const { id } = await store.create({ ...storyRow('x', author, 'shared', 'public'), id: undefined, access: 'Public', moderation_status: 'approved' });
  assert.equal((await fetch(`${base}/api/stories/${id}/reactions/thanks`, { method: 'PUT', headers: auth(ana) })).status, 204);
  const answer = await fetch(`${base}/api/notifications`, { headers: auth(author) });
  assert.deepEqual([answer.status, (await answer.json()).available], [200, false]);
  assert.equal((await fetch(`${base}/api/notifications/settings`, { method: 'PUT', headers: { ...auth(author), 'content-type': 'application/json' }, body: '{"email":true}' })).status, 503);
  const plain = await serverFor(fixtureStore()); t.after(() => new Promise(resolve => plain.server.close(resolve)));
  assert.equal((await (await fetch(`${plain.base}/api/notifications`, { headers: auth('someone') })).json()).available, false);
});

test('a bridge is announced to both authors, once', async t => {
  const { onBridge } = await bridgeSite(t);
  assert.deepEqual(await onBridge(), [['bridge', 'One'], ['bridge', 'Two']]);
});
async function bridgeSite(t) {
  const { store, person } = await openStore(t, 'file');
  const { createBridges } = await import('../server/bridge.js');
  const told = [], tables = { find: async () => [] }, quote = 'warm bread was shared';
  const posts = [{ id: 'a', text: `One: ${quote}.`, title: 'One', originalLanguage: 'English', region: '' }, { id: 'b', text: `Deux: ${quote}.`, title: 'Two', originalLanguage: 'French', region: '' }];
  const ai = { status: () => ({ active: 'nebius' }), embed: async texts => texts.map(() => [1, 0]), ask: async () => ({ choice: 1, theme: 'Bread', reason: 'Both share bread.', quoteFrom: quote, quoteTo: quote }) };
  const owners = { a: await person(), b: await person() }, notifier = createNotifier({ tables: store.tables, publicStories: async ids => new Map(ids.map(id => [id, { id, title: posts.find(post => post.id === id).title }])), ...channels().options });
  const bridges = createBridges({ ai, store, publicPosts: async () => posts, onCreated: async (from, to) => { told.push([from, to]); for (const id of [from, to]) await notifier.event({ userId: owners[id], type: 'bridge', storyId: id, key: `bridge:${[from, to].sort().join(':')}` }); } });
  void tables;
  return { onBridge: async () => {
    await bridges.bridgeFor('a'); await bridges.bridgeFor('a'); await bridges.bridgeFor('b');
    posts[0].text += ' Edited.'; await bridges.bridgeFor('a');
    await until(() => told.length === 2);
    assert.deepEqual(told, [['a', 'b'], ['b', 'a']], 'an edit with the same match is not news');
    const lists = []; for (const id of ['a', 'b']) lists.push(...(await notifier.list(owners[id])).items.map(item => [item.type, item.title]));
    return lists;
  } };
}

onBoth('a comment says who wrote it; a reaction does only when its own row is named', async (t, kind) => {
  const { store, call, person, story, react, rows, box, notifier } = await setup(t, kind);
  const [author, ana, ben] = [await person(), await person(), await person()], id = await story(author, { title: 'The well' });
  for (const [user, name] of [[ana, 'Ana {count} Test'], [ben, 'Ben Test']]) await store.saveProfile(user, { display_name: name });
  await react(id, 'thanks', ana);
  assert.equal((await call('POST', `/api/stories/${id}/messages`, ana, { text: 'Lovely.' })).status, 201);
  await until(async () => (await rows(author)).length === 2);
  const t_ = key => en[key] ?? key, sentences = async () => Object.fromEntries((await call('GET', '/api/notifications', author)).body.items.map(item => [item.type, notificationText(t_, item)]));
  assert.deepEqual(await sentences(), { comment: 'Ana {count} Test commented on “The well”.', reaction: 'Ana {count} Test thanked you for “The well”.' });
  // The same reaction, made before names existed.
  await store.tables.update('reactions', { user_id: ana }, { named: false });
  assert.equal((await sentences()).reaction, 'Someone thanked you for “The well”.');
  // Without a name source, or when it fails, the sentence is still complete.
  await notifier.subscribe(author, validSubscription(device('one')), 'en');
  await call('POST', `/api/stories/${id}/messages`, ben, { text: 'Me too.' }); await until(async () => (await rows(author)).length === 3);
  assert.match((await sentences()).comment, /^2 people commented/);
  assert.equal(box.pushes.length, 0);
});

test('names: only where the person agreed, and safe on a lock screen', async () => {
  const tables = { find: async (_table, where) => [{ show_name: where.target === 'fr' }], count: async (_table, where) => where.named && where.kind === 'like' ? 1 : 0 };
  const nameOf = createNames({ tables, publicPosts: async () => [{ id: 's1', author: { name: 'Ana' } }, { id: 's2', author: { name: 'Community member', anonymous: true } }], profiles: async ([id]) => [{ user_id: id, display_name: 'Real Name' }] });
  const row = (type, event_key, detail = '') => nameOf({ type, event_key, detail, actor_id: 'u', post_id: 'p' });
  assert.deepEqual(await Promise.all([row('message', 'message:1'), row('answer', 'answer:s1'), row('answer', 'answer:s2'), row('checked', 'checked:p:fr:u'), row('checked', 'checked:p:zu:u'), row('reaction', 'reaction:p:u:thanks', 'thanks'), row('reaction', 'reaction:p:u:like', 'like'), row('reply_author', 'reply:1'), row('bridge', 'x')]), ['Real Name', 'Ana', '', 'Real Name', '', '', 'Real Name', '', '']);
  assert.deepEqual(['Win at evil.com', 'a@b.test', '  Ana\n\u202EB ', 'Community member', null, 'n'.repeat(80)].map(safeName), ['', '', 'Ana B', '', '', 'n'.repeat(40)]);
  const broken = createNotifier({ tables: { find: async () => [{ id: '1', type: 'message', actor_id: 'u', post_id: 'p', detail: '', created_at: '2026-12-28T10:00:00Z', read_at: null }] }, publicStories: async () => new Map([['p', { title: 'T' }]]), nameOf: async () => { throw new Error('down'); }, env: {} });
  assert.equal((await broken.list('a')).items[0].name, undefined);
});

test('nobody is told about something they did themselves, also as an administrator', async () => {
  const saved = [], notifier = createNotifier({ tables: { upsert: async (_table, row) => { saved.push(row); return row; } }, publicStories: async () => new Map(), env: {} });
  assert.equal(await notifier.event({ userId: 'a', actorId: 'a', type: 'message', key: '1' }), false);
  assert.equal(await notifier.event({ userId: 'a', by: 'a', type: 'approved', key: '2' }), false);
  assert.equal(await notifier.event({ userId: 'a', by: 'admin', type: 'approved', key: '3' }), true);
  assert.equal(saved.length, 1); assert.ok(!JSON.stringify(saved).includes('admin'), 'who approved it is not stored');
});

test('phone keys: missing, half set or damaged ones turn push off, with one clear line and no key in it', async () => {
  const { generateVAPIDKeys } = await import('web-push');
  const { publicKey: VAPID_PUBLIC_KEY, privateKey: VAPID_PRIVATE_KEY } = generateVAPIDKeys(), keys = { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY };
  assert.equal(pushProblem(keys), '');
  const bad = [{}, { VAPID_PUBLIC_KEY }, { VAPID_PRIVATE_KEY }, { ...keys, VAPID_PRIVATE_KEY: VAPID_PRIVATE_KEY.slice(0, 20) }, { ...keys, VAPID_PUBLIC_KEY: `"${VAPID_PUBLIC_KEY}"` }, { ...keys, VAPID_SUBJECT: 'someone' }];
  for (const env_ of bad) {
    assert.notEqual(pushProblem(env_), '');
    const notifier = createNotifier({ tables: {}, publicStories: async () => new Map(), env: env_ });
    assert.deepEqual([notifier.canPush, notifier.publicKey], [false, '']);
    const line = channelReport(env_);
    assert.match(line, /^notifications: phone off \(.*VAPID_.*\); email off/); assert.ok(!line.includes('\n') && !line.includes(VAPID_PUBLIC_KEY.slice(0, 15)) && !line.includes(VAPID_PRIVATE_KEY.slice(0, 15)));
  }
  assert.equal(channelReport({ ...keys, RESEND_API_KEY: 'x', NOTIFY_FROM: 'A <a@example.test>' }), 'notifications: phone on; email on');
  assert.match(channelReport({ RESEND_API_KEY: 'x', NOTIFY_FROM: 'A <onboarding@resend.dev>' }), /only the owner of the Resend account/);
  assert.match(channelReport({ RESEND_API_KEY: 'x', NOTIFY_FROM: 'A <onboarding@resend.dev>', USER_NOTIFY_FROM: 'B <b@example.test>' }), /email on$/, 'USER_NOTIFY_FROM comes first');
  assert.deepEqual([channelState({}), channelState({ ...keys, RESEND_API_KEY: 'x', NOTIFY_FROM: 'a' })], [{ phone: false, email: false }, { phone: true, email: true }]);
});

onBoth('the browser of a phone is stored, and named when its subscription is dead', async (t, kind) => {
  const { store, person, box, notifier, call } = await setup(t, kind), user = await person();
  const agent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Safari/604.1';
  await notifier.subscribe(user, validSubscription(device('one')), 'en', `${agent}\n${'x'.repeat(500)}`);
  const [row] = await store.tables.find('push_subscriptions');
  assert.ok(row.user_agent.startsWith(agent) && row.user_agent.length === 300 && !row.user_agent.includes('\n'));
  assert.equal((await call('POST', '/api/notifications/devices', user, { subscription: device('two') })).status, 204);
  for (const statusCode of [500, 404]) {
    await store.tables.insert('notifications', { user_id: user, type: 'approved', event_key: String(statusCode), created_at: new Date(box.now).toISOString() });
    box.now += WAIT_MS; box.pushError = Object.assign(new Error('x'), { statusCode });
    const lines = [], log = t.mock.method(console, 'log', line => lines.push(line)); await notifier.dispatch(); log.mock.restore();
    assert.equal(await store.tables.count('push_subscriptions'), statusCode === 500 ? 2 : 0, 'only 404 and 410 mean gone');
    if (statusCode === 404) { assert.ok(lines.some(line => /^push subscription removed: 404, iPhone, added \d{4}-\d\d-\d\d$/.test(line)), lines.join()); assert.ok(!lines.join().includes('fcm')); }
    box.now += DAY;
  }
  assert.equal(deviceKind(''), 'unknown device');
});

test('a phone can be connected before the browser column exists', async t => {
  const db = await database({ until: '202701110004_checked_translations.sql' }); t.after(() => db.close());
  const store = createSupabaseStore({ url: 'https://example.supabase.co', secretKey: 'fake', bucket: 'b' }, supabaseClient(db)), { person } = await import('./helpers/postgres.js');
  const user = await person(db), notifier = createNotifier({ tables: store.tables, publicStories: async () => new Map(), ...channels().options });
  await notifier.subscribe(user, validSubscription(device('one')), 'en', 'Browser');
  assert.equal(await store.tables.count('push_subscriptions'), 1);
});

test('small rules: the clock, the sentences, the email request, the key script', async () => {
  assert.deepEqual(johannesburg(Date.parse('2026-12-28T22:30:00Z')), { day: '2026-12-29', hour: 0 });
  assert.deepEqual(['04:59', '05:00', '18:59', '19:00'].map(time => isQuiet(Date.parse(`2026-12-28T${time}:00Z`))), [true, false, false, true]);
  const t = key => en[key] ?? key;
  assert.equal(notificationText(t, { type: 'reaction', detail: 'learned', count: 3, title: 'A $& title' }), '3 people learned something from “A $& title”.');
  assert.equal(notificationText(t, { type: 'unknown', title: '' }), 'There is news about your story.');
  let sent; const logs = [];
  assert.equal(await sendEmail({ from: 'a', to: 'b@example.test', subject: 's', text: 't', html: 'h', headers: { X: '1' } }, { env: { RESEND_API_KEY: 'fake' }, logger: line => logs.push(line), fetchImpl: async (_url, request) => { sent = JSON.parse(request.body); return new Response('{}'); } }), 'sent');
  assert.deepEqual(sent.headers, { X: '1' }); assert.ok(!logs.join().includes('example.test'));
  fs.mkdirSync('.test-data', { recursive: true });
  const file = `.test-data/vapid-${crypto.randomUUID()}.env`;
  try {
    fs.writeFileSync(file, 'A=1');
    const run = () => execFileSync(process.execPath, ['scripts/create-vapid-keys.mjs', file], { encoding: 'utf8' });
    const out = run(), text = fs.readFileSync(file, 'utf8'), [, key] = /VAPID_PRIVATE_KEY=(\S{40,})/.exec(text);
    assert.match(text, /^A=1\n/); assert.ok(!out.includes(key));
    assert.match(run(), /Nothing was changed/); assert.equal(fs.readFileSync(file, 'utf8'), text);
  } finally { fs.rmSync(file, { force: true }); }
});

test('service worker: shows a push, opens only this site, and still caches as before', async () => {
  const listeners = {}, shown = [], opened = [];
  const self = { addEventListener: (name, run) => { listeners[name] = run; }, location: { origin: 'https://site.test' }, registration: { showNotification: async (title, options) => { shown.push([title, options]); } }, clients: { matchAll: async () => [], openWindow: async url => { opened.push(url); } } };
  vm.runInNewContext(fs.readFileSync('public/sw.js', 'utf8'), { self, URL, Response, caches: {}, fetch: () => {}, setTimeout, AbortSignal });
  assert.deepEqual(Object.keys(listeners).sort(), ['activate', 'fetch', 'install', 'notificationclick', 'push']);
  const fire = async (name, event) => { let work; listeners[name]({ ...event, waitUntil: promise => { work = promise; } }); await work; };
  await fire('push', { data: { json: () => ({ title: 'Story Bridge', body: 'News', url: '/stories/one' }) } });
  assert.equal(shown[0][1].body, 'News');
  await fire('push', { data: { json: () => { throw new Error('not JSON'); } } }); assert.equal(shown.length, 2, 'a browser stops a site that receives a push and shows nothing');
  for (const url of ['/stories/one', 'https://evil.test/']) await fire('notificationclick', { notification: { close() {}, data: { url } } });
  assert.deepEqual(opened, ['https://site.test/stories/one', 'https://site.test/notifications']);
});

test('notifications are deleted after 90 days even when no push or email is set up', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const now = Date.parse('2026-12-28T10:00:00Z'), removed = [];
  const notifier = createNotifier({ tables: { remove: async (...args) => { removed.push(args); return 0; } }, publicStories: async () => new Map(), env: {}, clock: () => now });
  assert.deepEqual([notifier.canPush, notifier.canEmail], [false, false]);
  notifier.start(300_000);
  t.mock.timers.tick(30_000);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(removed, [['notifications', { created_at: { lt: new Date(now - 90 * 86_400_000).toISOString() } }]]);
});
