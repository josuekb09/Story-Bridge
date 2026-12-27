import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { onBoth, openSite } from './helpers/both-stores.js';
import { database, person } from './helpers/postgres.js';
import { checkLink, checkLinks, hasContactDetails, LINK_EXAMPLES } from '../src/lib/profile-links.js';

// Who reacted, and the links on a profile. Synthetic people and stories.
async function setup(t, kind) {
  const site = await openSite(t, kind), named = async name => { const id = await site.person(); if (name) await site.call('PUT', '/api/account/profile', id, { displayName: name }); return id; };
  const react = (id, what, user, body, method = 'PUT') => site.call(method, `/api/stories/${id}/reactions/${what}`, user, body);
  return { ...site, named, react, who: async (id, user) => (await site.call('GET', `/api/stories/${id}/reactions`, user)) };
}

test('the migration marks every existing reaction as anonymous', async () => {
  const db = await database({ until: '202701110005_push_user_agent.sql' }), [author, reader] = [await person(db), await person(db)];
  const { rows: [story] } = await db.query("insert into public.stories (owner_user_id, original_language, text) values ($1, 'English', 'Synthetic') returning id", [author]);
  await db.query("insert into public.reactions (post_id, user_id, kind) values ($1, $2, 'thanks')", [story.id, reader]);
  for (let times = 0; times < 2; times++) await db.exec(fs.readFileSync('supabase/migrations/202701110006_named_reactions.sql', 'utf8'));
  assert.deepEqual((await db.query('select named from public.reactions')).rows, [{ named: false }]);
  await db.close();
});

onBoth('nobody is named before they were told, and earlier reactions stay anonymous for ever', async (t, kind) => {
  const { store, named, story, react, who, call } = await setup(t, kind);
  const [author, ana, old, nameless] = [await named('Author'), await named('Ana'), await named('Old Friend'), await named('')], id = await story(author);
  await store.tables.insert('reactions', { post_id: id, user_id: old, kind: 'thanks' });
  const asked = await react(id, 'like', ana); assert.deepEqual([asked.status, asked.body.code, asked.body.name], [409, 'names', 'Ana']);
  assert.deepEqual((await call('GET', `/api/reactions?ids=${id}`)).body.reactions[id].counts, { like: 0, thanks: 1, learned: 0, my_culture: 0 });
  assert.equal((await react(id, 'like', ana, { namesSeen: true })).status, 204); assert.equal((await react(id, 'thanks', ana)).status, 204, 'asked once only');
  await react(id, 'like', nameless, { namesSeen: true });
  // Reacting again on top of an anonymous reaction does not name it; undoing it and starting anew does.
  await react(id, 'thanks', old, { namesSeen: true });
  for (const reader of [undefined, ana, author]) {
    const answer = await who(id, reader);
    assert.deepEqual(answer.body.kinds.map(({ kind: what, count, names, others }) => [what, count, [...names].sort(), others]), [['like', 2, ['', 'Ana'], 0], ['thanks', 2, ['Ana'], 1]]);
    assert.ok(!answer.text.includes('Old Friend')); for (const person_ of [ana, old, nameless]) assert.ok(!answer.text.includes(person_), 'no account ids');
    assert.equal(answer.headers.get('cache-control'), 'private, no-store');
  }
  await react(id, 'thanks', old, undefined, 'DELETE'); await react(id, 'thanks', old);
  assert.deepEqual((await who(id)).body.kinds[1].names.sort(), ['Ana', 'Old Friend']);
  await store.deleteAccount(ana); assert.ok(!(await who(id)).text.includes('Ana'));
});

onBoth('names follow the rule for opening the story', async (t, kind) => {
  const { store, named, story, react, who } = await setup(t, kind), [author, ana] = [await named('Author'), await named('Ana')];
  const members = await story(author, { access: 'Community only' }), open = await story(author), pending = await story(author, { status: 'draft', visibility: 'private', moderation_status: 'pending_review' });
  assert.equal((await react(members, 'like', ana, { namesSeen: true })).status, 204); await react(open, 'like', ana);
  assert.deepEqual([(await who(members)).status, (await who(members, author)).status, (await who(pending, ana)).status, (await who(open)).status], [404, 200, 404, 200]);
  await store.update(open, author, { visibility: 'private' }); const hidden = await who(open, ana); assert.equal(hidden.status, 404); assert.ok(!hidden.text.includes('Ana'));
});

test('links: only real pages of those sites, https only, and no way to give a phone number', () => {
  const good = { instagram: ['https://www.instagram.com/some.name/?igsh=abc', 'https://www.instagram.com/some.name'], tiktok: ['tiktok.com/@some_name', 'https://tiktok.com/@some_name'], facebook: ['https://www.facebook.com/profile.php?id=10001234567&ref=x', 'https://www.facebook.com/profile.php?id=10001234567'], linkedin: ['https://za.linkedin.com/in/some-name-123456789', 'https://za.linkedin.com/in/some-name-123456789'], website: ['HTTPS://Example.ORG/about?x=1#top', 'https://example.org/about?x=1'] };
  for (const [kind, [value, url]] of Object.entries(good)) assert.deepEqual(checkLink(kind, value), { url }, value);
  for (const [kind, url] of Object.entries(LINK_EXAMPLES)) assert.deepEqual(checkLink(kind, url), { url });
  const bad = [['instagram', 'http://instagram.com/name', 'https'], ['instagram', 'https://instagram.com.evil.example/name', 'site'], ['instagram', 'https://evil.com/instagram.com/name', 'site'], ['instagram', 'https://instagram.com@evil.com/name', 'site'], ['instagram', 'https://instagram.com/', 'site'], ['instagram', 'https://instagram.com/accounts', 'site'], ['tiktok', 'https://tiktok.com/name', 'site'], ['tiktok', 'https://vm.tiktok.com/abc', 'site'], ['facebook', 'https://l.facebook.com/l.php?u=https://evil.com', 'site'], ['facebook', 'https://www.facebook.com/sharer.php?u=x', 'site'], ['facebook', 'https://www.facebook.com/profile.php', 'site'], ['linkedin', 'https://linkedin.com/redir/redirect?url=x', 'site'], ['website', 'javascript:alert(1)', 'https'], ['website', 'data:text/html,x', 'https'], ['website', 'https://127.0.0.1/', 'site'], ['website', 'https://[::1]/', 'site'], ['website', 'https://localhost', 'site'], ['website', 'https://site.example.com:8080', 'site'], ['website', 'https://user:pass@site.org', 'site'], ['website', 'https://wa.me/27123456789', 'contact'], ['website', 'https://api.whatsapp.com/send?phone=27123456789', 'contact'], ['website', 'mailto:me@site.org', 'contact'], ['website', 'tel:+27123456789', 'contact'], ['website', 'me@site.org', 'contact'], ['website', 'https://site.org/"onclick=', 'site'], ['website', `https://site.org/${'x'.repeat(200)}`, 'site'], ['phone', '0123456789', 'site']];
  for (const [kind, value, problem] of bad) assert.deepEqual(checkLink(kind, value), { problem }, value);
  assert.deepEqual(checkLinks({ website: ' ', phone: '0123' }), { links: {} }, 'empty by default, unknown fields are dropped');
  for (const text of ['+27 82 123 4567', '082-123-4567', 'me@site.org', 'Ana (+243) 812 345 678']) assert.ok(hasContactDetails(text), text);
  for (const text of ['Ana', 'DR Congo', 'born 1987', 'Tshiluba, French, English', '2026-12-27', '']) assert.ok(!hasContactDetails(text), text);
});

onBoth('links are for signed-in people, and never on a story told as "Community member"', async (t, kind) => {
  const { store, named, story, call } = await setup(t, kind), [author, ana] = [await named('Author'), await named('Ana')];
  const id = await story(author, { title: 'Named' }), hidden = { show_name: false, version_log: [{ change: 'Posted as Community member', language: 'English', timestamp: new Date().toISOString() }] };
  const secret = await story(author, { title: 'Anonymous one', ...hidden }), members = await story(author, { title: 'Members one', access: 'Community only' });
  await call('PUT', '/api/account/profile', author, { displayName: 'Author' }); // the stories above did not go through the API, so the saved feed is renewed
  assert.deepEqual((await call('GET', '/api/account/links', author)).body, { available: true, links: {} }, 'empty by default');
  assert.equal((await call('PUT', '/api/account/links', author, { links: { instagram: 'https://evil.com/x' } })).body.problems.instagram, 'site');
  assert.equal((await call('PUT', '/api/account/links', undefined, { links: {} })).status, 401);
  assert.equal((await call('PUT', '/api/account/links', author, { links: { website: 'https://example.org/me', phone: '1' } })).status, 200);
  const page = async (which, user) => call('GET', `/api/stories/${which}/author`, user), signedIn = await page(id, ana), visitor = await page(id);
  assert.deepEqual([signedIn.body.name, signedIn.body.links, visitor.body.links], ['Author', { website: 'https://example.org/me' }, {}]);
  assert.deepEqual(signedIn.body.stories.map(item => item.title), ['Named'], 'neither the anonymous nor the members-only story');
  for (const answer of [signedIn, visitor, await page(secret, ana), await page(secret)]) assert.ok(!answer.text.includes(author) && !answer.text.includes('Anonymous one'));
  const anonymous = await page(secret, ana); assert.deepEqual(anonymous.body, { anonymous: true, name: '', links: {}, stories: [] });
  assert.deepEqual([(await page(members)).status, (await page(members, ana)).body.name], [404, 'Author']);
  await store.deleteAccount(author); assert.equal(await store.tables.count('profile_links'), 0);
});
