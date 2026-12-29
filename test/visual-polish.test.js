import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { authorAvatarFallback, authorAvatarSource } from '../src/lib/author-avatar.js';

const avatarCss = readFileSync(new URL('../src/styles/components/author-identity.css', import.meta.url), 'utf8');
const avatarComponent = readFileSync(new URL('../src/components/AuthorAvatar.jsx', import.meta.url), 'utf8');

test('named authors keep initials visible until their photo loads, while anonymous posts stay generic', () => {
  assert.deepEqual(authorAvatarFallback({ author: { name: 'Josué Kabuya' } }), { type: 'initials', text: 'JK' });
  assert.deepEqual(authorAvatarFallback({ author: { name: 'Community member', anonymous: true } }), { type: 'placeholder' });
  assert.equal(authorAvatarSource({ title: 'My story' }, 'blob:profile-photo'), 'blob:profile-photo');
  assert.equal(authorAvatarSource({ author: { name: 'Community member', anonymous: true } }, 'blob:profile-photo'), undefined);
  assert.match(avatarComponent, /author-avatar-frame/);
  assert.match(avatarComponent, /onLoad=\{\(\) => setImageState\(\{ source, loaded: true/);
  assert.match(avatarCss, /\.author-avatar-frame>\.author-avatar-image\{[^}]*opacity:0/);
  assert.match(avatarCss, /\.author-avatar-frame>\.author-avatar-image\.is-loaded\{opacity:1\}/);
});

test('a feed card is not faded in: its words can be read at once', () => {
  const feedCss = readFileSync(new URL('../src/styles/components/feed.css', import.meta.url), 'utf8');
  for (const [rule] of feedCss.matchAll(/\.post\b[^{,]*\{[^}]*\}/g)) assert.doesNotMatch(rule, /animation|opacity/);
});
