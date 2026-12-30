import { test } from 'node:test';
import assert from 'node:assert/strict';

// The first feed request of a visitor, with a synthetic browser around the module.
const load = async (pathname, stored, answers) => {
  const asked = [];
  globalThis.window = { location: { pathname } }; globalThis.localStorage = Object.assign(Object.create({ getItem: () => null, setItem() {} }), stored);
  globalThis.fetch = async url => { asked.push(url); return answers.shift(); };
  const { feedResponse } = await import(`../src/lib/first-feed.js?${Math.random()}`);
  return { feedResponse, asked };
};
const page = name => new Response(JSON.stringify([{ id: name }]));

test('a visitor asks for the feed once while the site is starting', async () => {
  const { feedResponse, asked } = await load('/', {}, [page('first')]);
  for (let i = 0; i < 3; i++) assert.equal((await (await feedResponse(true)).json())[0].id, 'first');
  assert.equal(asked.length, 1);
});
test('a failed first request is asked again', async () => {
  const { feedResponse, asked } = await load('/discover', {}, [new Response('{}', { status: 503 }), page('second')]);
  assert.equal((await (await feedResponse(true)).json())[0].id, 'second');
  assert.equal(asked.length, 2);
});
test('a member never gets the answer that was meant for a visitor', async () => {
  const signedIn = await load('/', { 'sb-test-auth-token': '{}' }, [page('mine')]);
  assert.equal(signedIn.asked.length, 0, 'nothing is asked before we know who they are');
  const justSignedIn = await load('/', {}, [page('visitor'), page('member')]);
  assert.equal((await (await justSignedIn.feedResponse(false)).json())[0].id, 'member');
});
test('other pages do not ask for the feed early', async () => { assert.equal((await load('/privacy', {}, [])).asked.length, 0); });
