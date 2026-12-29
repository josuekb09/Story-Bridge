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

test('completed cached post images leave the loading state', () => {
  assert.equal(isPostImageLoaded({ complete: true, naturalWidth: 640 }), true);
  assert.equal(isPostImageLoaded({ complete: false, naturalWidth: 640 }), false);
  assert.equal(isPostImageLoaded({ complete: true, naturalWidth: 0 }), false);
  const component = fs.readFileSync(new URL('../src/components/PostImage.jsx', import.meta.url), 'utf8');
  assert.match(component, /isPostImageLoaded\(imageRef\.current\)/);
});
