import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { onBoth, openSite, until } from './helpers/both-stores.js';
import { fixtureStore, serverFor } from './helpers/account-fixture.js';

// Synthetic people, stories and "translations". Nothing here is a real translation.
const ADMIN = crypto.randomUUID();
async function setup(t, kind) {
  const site = await openSite(t, kind, { adminIds: ADMIN }), [author, zu, other] = [await site.person(), await site.person(), await site.person()];
  await site.call('PUT', '/api/account/profile', author, { displayName: 'Author', languages: ['English'] });
  await site.call('PUT', '/api/account/profile', zu, { displayName: 'Speaker', languages: ['isiZulu', 'French'] });
  await site.call('PUT', '/api/account/profile', other, { displayName: 'Other', languages: ['isiZulu'] });
  const id = await site.story(author, { text: 'My aunt brought zorali home.' });
  await site.store.replaceKeeps(id, [{ term: 'zorali', kind: 'food', note: '' }]);
  await site.call('PUT', `/api/stories/${id}`, author, { title: 'Synthetic title' }); // the list of public stories is read again
  const offer = (user, offers = true) => site.call('PUT', '/api/account/checker', user, { offers });
  const send = (user, translation, target = 'zu', extra = {}, story = id) => site.call('PUT', `/api/stories/${story}/checked/${target}`, user, { translation, showName: true, forBench: false, ...extra });
  const read = async (user, target = 'zu', story = id) => (await site.call('GET', `/api/stories/${story}/checked/${target}`, user)).body;
  const queue = async () => (await site.call('GET', '/api/admin/checked', ADMIN)).body;
  const decide = (row, decision) => site.call('POST', `/api/admin/checked/${row}/${decision}`, ADMIN).then(answer => answer.status);
  const bell = async user => (await site.call('GET', '/api/notifications', user)).body.items.map(item => item.type);
  return { ...site, author, zu, other, id, offer, send, read, queue, decide, bell };
}

onBoth('a speaker corrects a translation, an administrator accepts it, and readers see it first', async (t, kind) => {
  const { store, author, zu, other, id, offer, send, read, queue, decide, bell, call } = await setup(t, kind);
  assert.equal((await send(undefined, 'x')).status, 401); assert.equal((await send(zu, 'Test version')).body.code, 'not_offered');
  await offer(zu);
  assert.deepEqual((await call('GET', '/api/account/checker', zu)).body, { available: true, offers: true, languages: ['zu', 'fr'], trusted: [] });
  assert.equal((await send(zu, 'x', 'sw')).status, 403, 'only the languages of the profile');
  for (const [text, target] of [['', 'zu'], ['x'.repeat(12_001), 'zu'], ['see https://a.test', 'zu'], ['x', 'xx'], ['x', 'en']]) assert.ok([400, 403].includes((await send(zu, text, target)).status), `${text.slice(0, 9)} ${target}`);
  assert.equal((await send(zu, 'x', 'zu', { showName: undefined })).status, 400, 'the person is asked, never assumed');
  const sent = (await send(zu, 'Test version\nwithout the word')).body;
  assert.equal(sent.state, 'waiting'); assert.deepEqual(sent.kept, [{ term: 'zorali', ok: false }], 'told, and not stopped');
  assert.deepEqual([(await read()).checked, (await read(other)).mine, (await read(zu)).mine.state], [null, null, 'waiting']);
  const { waiting: [row] } = await queue(); assert.deepEqual(row.kept, sent.kept); assert.deepEqual([row.name, row.target, row.original, row.translation], ['Speaker', 'zu', 'My aunt brought zorali home.', 'Test version\nwithout the word']);
  assert.equal((await call('GET', '/api/admin/checked', zu)).status, 403); assert.equal((await call('POST', `/api/admin/checked/${row.id}/accept`, zu)).status, 403);
  assert.equal(await decide(row.id, 'accept'), 204); assert.equal(await decide(row.id, 'accept'), 409);
  const shown = await call('GET', `/api/stories/${id}/checked/zu`);
  assert.deepEqual([shown.body.checked.translation, shown.body.checked.name], ['Test version\nwithout the word', 'Speaker']); assert.ok(!shown.text.includes(zu));
  await until(async () => (await bell(author)).length && (await bell(zu)).length); assert.deepEqual([await bell(author), await bell(zu)], [['checked'], ['check_accepted']]);
  // The story changes: no longer shown as checked, until somebody checks it again.
  await store.update(id, author, { text: 'My aunt brought zorali home. Then it rained.' }); await call('PUT', `/api/stories/${id}`, author, { title: 'Refresh' });
  assert.deepEqual([(await read()).checked, (await read(zu)).mine.state], [null, 'outdated']);
  await send(zu, 'Second version', 'zu', { showName: false }); await decide((await queue()).waiting[0].id, 'accept');
  assert.deepEqual([(await read()).checked.translation, (await read()).checked.name], ['Second version', ''], 'no name without a yes');
});

onBoth('a trusted speaker appears at once, for one language, until the trust is removed', async (t, kind) => {
  const { author, zu, id, offer, send, read, queue, decide, call } = await setup(t, kind);
  await offer(zu); await send(zu, 'First'); assert.equal(await decide((await queue()).waiting[0].id, 'trust'), 204);
  assert.equal((await send(zu, 'Improved')).body.state, 'accepted'); assert.equal((await read()).checked.translation, 'Improved');
  assert.equal((await send(zu, 'Autre', 'fr')).body.state, 'waiting', 'trust is for one language');
  const { trusted: [trust] } = await queue(); assert.deepEqual([trust.name, trust.language], ['Speaker', 'zu']);
  assert.equal((await call('DELETE', `/api/admin/trust/${trust.id}`, zu)).status, 403); assert.equal((await call('DELETE', `/api/admin/trust/${trust.id}`, ADMIN)).status, 204);
  assert.equal((await send(zu, 'Third')).body.state, 'waiting');
  const { mine } = await read(zu); assert.equal((await call('DELETE', `/api/checked/${mine.id}`, author)).status, 404); assert.equal((await call('DELETE', `/api/checked/${mine.id}`, zu)).status, 204);
  assert.equal((await read(zu)).mine, null); void id;
});

onBoth('public stories only; the list of what is needed; the export needs a yes; deletion', async (t, kind) => {
  const { store, author, zu, other, id, story, offer, send, read, queue, decide, call } = await setup(t, kind);
  await offer(zu); await offer(other);
  for (const changes of [{ access: 'Community only' }, { visibility: 'private' }]) { const hidden = await story(author, { ...changes, title: 'SECRET' }); assert.equal((await send(zu, 'x', 'zu', {}, hidden)).status, 404); assert.deepEqual(await read(zu, 'zu', hidden), { checked: null, mine: null }); }
  const zulu = await story(author, { original_language: 'isiZulu', title: 'Already Zulu' }); await call('PUT', `/api/stories/${id}`, author, { title: 'Needs Zulu' });
  const needed = async language => (await call('GET', `/api/checkers/needed?language=${language}`)).body.stories?.map(item => item.title).sort();
  assert.deepEqual([await needed('zu'), await needed('fr')], [['Needs Zulu'], ['Already Zulu', 'Needs Zulu']]); assert.equal((await call('GET', '/api/checkers/needed?language=xx')).status, 400); void zulu;
  await send(zu, 'With a yes', 'zu', { forBench: true }); await send(other, 'With a no');
  for (const row of (await queue()).waiting) await decide(row.id, 'accept');
  assert.deepEqual(await needed('zu'), []);
  assert.equal((await call('GET', '/api/admin/checked/export', zu)).status, 403);
  const file = await call('GET', '/api/admin/checked/export', ADMIN);
  assert.deepEqual(file.body.passages.map(item => [item.translation, item.target]), [['With a yes', 'zu']]); assert.match(file.body.passages[0].permission.author, /NOT ASKED/); assert.ok(!/Speaker/.test(file.text) && !file.text.includes(zu));
  await decide((await send(zu, 'x', 'fr'), (await queue()).waiting[0].id), 'trust');
  await store.deleteAccount(zu); assert.deepEqual([await store.tables.count('checkers'), await store.tables.count('checker_trust'), await store.tables.count('checked_translations')], [1, 0, 1]);
  await store.deleteStory(id, author); assert.equal(await store.tables.count('checked_translations'), 0);
});

test('without the tables a reader simply gets no checked version', async t => {
  const { base, server } = await serverFor(fixtureStore()); t.after(() => new Promise(resolve => server.close(resolve)));
  assert.deepEqual(await (await fetch(`${base}/api/stories/shared-1/checked/zu`)).json(), { checked: null, mine: null });
  assert.equal((await (await fetch(`${base}/api/checkers/needed?language=zu`)).json()).available, false);
});
