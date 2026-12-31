import { test } from 'node:test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { clientIp, countLinks, createRateLimit, createAccountRateLimits, DAILY_POST_LIMIT } from '../server/rate-limit.js';
import { sniffAudio } from '../server/post-content.js';
import { auth, fixtureStore, serverFor, storyRow } from './helpers/account-fixture.js';

// Everything here is synthetic: loopback servers, fake keys, in-memory stores.

const fakeReq = (ip, headers = {}, account) => ({ ip, socket: {}, account, get: name => headers[name.toLowerCase()] });
const fakeRes = () => ({ headers: {}, statusCode: 200, set(k, v) { this.headers[k] = v; return this; }, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } });

test('client IP trusts CF-Connecting-IP only on Render and only when it looks like an address', () => {
  assert.equal(clientIp(fakeReq('10.0.0.1', { 'cf-connecting-ip': '203.0.113.9' }), { RENDER: 'true' }), '203.0.113.9');
  assert.equal(clientIp(fakeReq('10.0.0.1', { 'cf-connecting-ip': '203.0.113.9' }), {}), '10.0.0.1');
  assert.equal(clientIp(fakeReq('10.0.0.1', { 'cf-connecting-ip': '<script>' }), { RENDER: 'true' }), '10.0.0.1');
  assert.equal(clientIp(fakeReq('10.0.0.1', { 'cf-connecting-ip': '2001:db8::1' }), { RENDER: 'true' }), '2001:db8::1');
});

test('rate limits count per IP and per account, answer 429 with Retry-After, and reset after the window', () => {
  let now = 1_000_000;
  const limit = createRateLimit('demo', { ip: [3, 60_000], account: [2, 60_000] }, { clock: () => now, env: {} });
  const run = req => { const res = fakeRes(); let passed = false; limit(req, res, () => { passed = true; }); return { passed, res }; };
  assert.equal(run(fakeReq('198.51.100.1', {}, { id: 'a' })).passed, true);
  assert.equal(run(fakeReq('198.51.100.1', {}, { id: 'a' })).passed, true);
  const blocked = run(fakeReq('198.51.100.2', {}, { id: 'a' }));
  assert.equal(blocked.passed, false, 'the account limit follows the account across addresses');
  assert.equal(blocked.res.statusCode, 429);
  assert.equal(blocked.res.body.code, 'rate_limited_demo');
  assert.equal(blocked.res.headers['Retry-After'], '60');
  assert.match(blocked.res.body.error, /try again in about 1 minute/);
  assert.equal(run(fakeReq('198.51.100.1', {}, { id: 'b' })).passed, true);
  assert.equal(run(fakeReq('198.51.100.1')).passed, false, 'the IP limit applies to signed-out requests too');
  now += 60_001;
  assert.equal(run(fakeReq('198.51.100.1', {}, { id: 'a' })).passed, true);
});

test('link counting and audio magic-byte sniffing', () => {
  assert.equal(countLinks('see https://a.test and www.b.test, also http://c.test/x'), 3);
  assert.equal(countLinks('no links, just a story about a river'), 0);
  const pad = buffer => Buffer.concat([buffer, Buffer.alloc(32)]);
  assert.equal(sniffAudio(pad(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))), 'audio/webm');
  assert.equal(sniffAudio(pad(Buffer.from('OggS'))), 'audio/ogg');
  assert.equal(sniffAudio(pad(Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVE')]))), 'audio/wav');
  assert.equal(sniffAudio(pad(Buffer.from('ID3'))), 'audio/mpeg');
  assert.equal(sniffAudio(pad(Buffer.from('fLaC'))), 'audio/flac');
  assert.equal(sniffAudio(pad(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg">'))), '');
  assert.equal(sniffAudio(pad(Buffer.from('<!DOCTYPE html>'))), '');
});

const postForm = (title, text = 'Synthetic post body.') => {
  const form = new FormData();
  for (const [key, value] of Object.entries({ title, kind: 'story', section: 'stories', trustLabel: 'Told by a community member', licence: 'All rights reserved', region: '', people: '', tags: '', sources: '[]', access: 'Public', consentConfirmed: 'true', imageMetadata: '[]', originalLanguage: 'Synthetic language', text })) form.append(key, value);
  return form;
};

test('new accounts get a small daily post limit; established accounts get more', async t => {
  const store = fixtureStore();
  const { base, server } = await serverFor(store, { routeOptions: { limits: createAccountRateLimits() } });
  t.after(() => new Promise(resolve => server.close(resolve)));
  for (let i = 0; i < DAILY_POST_LIMIT.newAccount; i++) {
    const created = await fetch(`${base}/api/stories`, { method: 'POST', headers: auth('fresh-user'), body: postForm(`Post ${i}`) });
    assert.equal(created.status, 201);
  }
  const over = await fetch(`${base}/api/stories`, { method: 'POST', headers: auth('fresh-user'), body: postForm('One too many') });
  assert.equal(over.status, 429);
  assert.equal((await over.json()).code, 'daily_post_limit');

  store.rows.set('approved-one', { ...storyRow('approved-one', 'known-user', 'shared', 'public'), moderation_status: 'approved' });
  for (let i = 0; i < DAILY_POST_LIMIT.newAccount + 1; i++) {
    const created = await fetch(`${base}/api/stories`, { method: 'POST', headers: auth('known-user'), body: postForm(`Known ${i}`) });
    assert.equal(created.status, 201, 'an account with an approved shared post is not held to the new-account limit');
  }
});

test('post text with too many links is refused on create and on edit', async t => {
  const { base, server, store } = await serverFor();
  t.after(() => new Promise(resolve => server.close(resolve)));
  const spammy = 'https://a.test https://b.test https://c.test https://d.test';
  const refused = await fetch(`${base}/api/stories`, { method: 'POST', headers: auth('link-user'), body: postForm('Links', spammy) });
  assert.equal(refused.status, 400);
  assert.match((await refused.json()).error, /up to 3 links/);
  const created = await fetch(`${base}/api/stories`, { method: 'POST', headers: auth('link-user'), body: postForm('Two links', 'https://a.test and https://b.test') });
  assert.equal(created.status, 201);
  const { id } = await created.json();
  const edit = await fetch(`${base}/api/stories/${id}`, { method: 'PUT', headers: { ...auth('link-user'), 'content-type': 'application/json' }, body: JSON.stringify({ text: spammy }) });
  assert.equal(edit.status, 400);
  assert.equal(store.rows.get(id).text, 'https://a.test and https://b.test');
});

test('reports are rate limited per account with a friendly 429', async t => {
  const store = fixtureStore();
  for (let i = 0; i < 22; i++) store.rows.set(`p${i}`, storyRow(`p${i}`, 'author', 'shared', 'public'));
  const { base, server } = await serverFor(store);
  t.after(() => new Promise(resolve => server.close(resolve)));
  let last;
  for (let i = 0; i < 21; i++) last = await fetch(`${base}/api/posts/p${i}/report`, { method: 'POST', headers: { ...auth('busy-reader'), 'content-type': 'application/json' }, body: JSON.stringify({ reason: 'spam' }) });
  assert.equal(last.status, 429);
  assert.ok(Number(last.headers.get('retry-after')) > 0);
  assert.equal((await last.json()).code, 'rate_limited_report');
});

test('admin APIs accept every listed admin and refuse everyone else', async t => {
  const { base, server } = await serverFor(fixtureStore(), { objectAdminId: 'first-admin', routeOptions: { adminIds: 'second-admin, third-admin' } });
  t.after(() => new Promise(resolve => server.close(resolve)));
  for (const user of ['first-admin', 'second-admin', 'third-admin']) {
    assert.equal((await fetch(`${base}/api/admin/stats`, { headers: auth(user) })).status, 200, user);
    assert.equal((await fetch(`${base}/api/admin/reports`, { headers: auth(user) })).status, 200, user);
  }
  for (const path of ['/api/admin/stats', '/api/admin/reports', '/api/admin/posts/pending']) {
    assert.equal((await fetch(`${base}${path}`, { headers: auth('reader') })).status, 403, path);
    assert.equal((await fetch(`${base}${path}`)).status, 401, path);
  }
});

test('saving a profile is rate limited, and opening pages does not use up that limit', async t => {
  const { base, server } = await serverFor(fixtureStore());
  t.after(() => new Promise(resolve => server.close(resolve)));
  const save = () => fetch(`${base}/api/account/profile`, { method: 'PUT', headers: { ...auth('busy-member'), 'content-type': 'application/json' }, body: JSON.stringify({ displayName: 'Busy Member' }) });
  for (let i = 0; i < 31; i++) await fetch(`${base}/api/account/claim`, { method: 'POST', headers: auth('busy-member') });
  const statuses = [];
  for (let i = 0; i < 31; i++) statuses.push((await save()).status);
  assert.deepEqual([statuses[0], statuses[29], statuses[30]], [200, 200, 429]);
});

test('every address that changes something refuses a visitor who is not signed in', async t => {
  // These work without an account on purpose. Each has its own limit and changes nothing that belongs to a member,
  // except the link in our emails, which is signed.
  const OPEN = ['POST /api/collect', 'POST /api/read-translate', 'POST /api/email/unsubscribe', 'POST /api/search/meaning', 'POST /api/try', 'POST /api/client-error'];
  const files = fs.readdirSync('server').filter(name => name.endsWith('.js') && name !== 'index.js');
  const routes = files.flatMap(name => [...fs.readFileSync(`server/${name}`, 'utf8').matchAll(/app\.(post|put|delete)\('(\/api\/[^']+)'/g)].map(([, method, url]) => `${method.toUpperCase()} ${url}`)).filter(route => !OPEN.includes(route));
  assert.ok(routes.length >= 50, `found ${routes.length}`);
  const { base, server } = await serverFor(fixtureStore(), { routeOptions: { ai: {} } }); // a stand-in: no route may reach it
  t.after(() => new Promise(resolve => server.close(resolve)));
  const answers = await Promise.all(routes.map(async route => { const [method, url] = route.split(' '); const { status } = await fetch(base + url.replace(/:\w+/g, 'some-id'), { method, headers: { 'content-type': 'application/json' }, body: '{}' }); return `${route} ${status}`; }));
  assert.deepEqual(answers.filter(answer => !/ 401$/.test(answer)), []);
});
