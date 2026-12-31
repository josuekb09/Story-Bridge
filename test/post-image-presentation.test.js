import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getPostImagePresentation, isPostImageLoaded } from '../src/lib/post-image-presentation.js';

test('small culture and search thumbnails stay square without a loading label', () => {
  assert.deepEqual(getPostImagePresentation('thumbnail', { width: 1600, height: 900 }), {
    aspectRatio: '1 / 1', showLoadingLabel: false, showUnavailableText: false,
  });
  // One list draws them for the search, the cultures, a person's page and the related stories.
  const list = fs.readFileSync(new URL('../src/components/StoryLinks.jsx', import.meta.url), 'utf8');
  const styles = fs.readFileSync(new URL('../src/styles/components/story-links.css', import.meta.url), 'utf8');
  assert.match(list, /className="story-link-thumb"[^>]*variant="thumbnail"/);
  assert.match(styles, /\.story-link-thumb \.post-image-content\{object-fit:cover\}/);
});

test('full and feed images retain photo dimensions and their loading labels', () => {
  assert.deepEqual(getPostImagePresentation('full', { width: 1600, height: 900 }), {
    aspectRatio: '1600 / 900', showLoadingLabel: true, showUnavailableText: true,
  });
  assert.deepEqual(getPostImagePresentation('feed', { width: 800, height: 600 }), {
    aspectRatio: '800 / 600', showLoadingLabel: true, showUnavailableText: true,
  });
});

test('a card shows every photo in the same 4:3 window, cut to fill it; the story shows it whole', () => {
  for (const image of [{ width: 900, height: 1600 }, { width: 1600, height: 900 }, {}]) assert.equal(getPostImagePresentation('card', image).aspectRatio, '4 / 3');
  const read = file => fs.readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
  assert.match(read('components/StoryCard.jsx'), /className="post-photo" href=\{address\}[\s\S]{0,60}<PostImage variant="card"/);
  assert.match(read('styles/components/feed.css'), /\.post-photo \.post-image-content\{object-fit:cover\}/);
  assert.match(read('styles/components/post-media.css'), /\.post-image-content\{[^}]*object-fit:contain\}/);
});

test('completed cached post images leave the loading state', () => {
  assert.equal(isPostImageLoaded({ complete: true, naturalWidth: 640 }), true);
  assert.equal(isPostImageLoaded({ complete: false, naturalWidth: 640 }), false);
  assert.equal(isPostImageLoaded({ complete: true, naturalWidth: 0 }), false);
  const component = fs.readFileSync(new URL('../src/components/PostImage.jsx', import.meta.url), 'utf8');
  assert.match(component, /isPostImageLoaded\(imageRef\.current\)/);
});
