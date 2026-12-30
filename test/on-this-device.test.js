import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// What the browser keeps for one person: the stories they saved, and the story they were on when asked to sign in.
const shelf = () => { const kept = new Map(); return { getItem: key => kept.get(key) ?? null, setItem: (key, value) => { kept.set(key, String(value)); }, removeItem: key => { kept.delete(key); }, kept }; };
globalThis.localStorage = shelf(); globalThis.sessionStorage = shelf();
const { savedStories, toggleSaved, forgetSaved } = await import('../src/lib/saved-stories.js');
const { rememberReturnStory, returnReason, returnStory, takeReturnStory, RETURN_TO_ASK } = await import('../src/lib/return-story.js');
beforeEach(() => { for (const owner of ['ana', 'ben', undefined]) forgetSaved(owner); takeReturnStory(); });

test('a saved story is kept for one person, newest first, and can be taken out again', () => {
  assert.equal(toggleSaved('ana', 'one'), true); assert.equal(toggleSaved('ana', 'two'), true);
  assert.deepEqual(savedStories('ana'), ['two', 'one']);
  assert.deepEqual([savedStories('ben'), savedStories()], [[], []], 'another account and a visitor have their own list');
  assert.equal(toggleSaved('ana', 'two'), false); assert.deepEqual(savedStories('ana'), ['one']);
  forgetSaved('ana'); assert.deepEqual([savedStories('ana'), [...localStorage.kept.keys()]], [[], []], 'nothing stays behind');
});

test('a browser that refuses storage still saves until the page closes', () => {
  const { setItem } = localStorage; localStorage.setItem = () => { throw new Error('blocked'); };
  try { assert.equal(toggleSaved('ana', 'one'), true); assert.deepEqual(savedStories('ana'), ['one']); } finally { localStorage.setItem = setItem; }
});

test('the sign-in page knows what the person pressed, and the story they come back to', () => {
  assert.equal(returnReason(), '');
  rememberReturnStory('one', 'comment'); assert.deepEqual([returnStory(), returnReason()], ['one', 'comment'], '"Sign in to comment" is not called a reaction');
  rememberReturnStory('one'); assert.equal(returnReason(), 'react');
  rememberReturnStory('one', '<b>'); assert.equal(returnReason(), '', 'only known reasons');
  rememberReturnStory(RETURN_TO_ASK); assert.equal(returnReason(), '');
  rememberReturnStory('one', 'comment'); assert.equal(takeReturnStory(), 'one'); assert.deepEqual([returnStory(), returnReason()], ['', '']);
});
