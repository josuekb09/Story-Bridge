import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { audienceFields, audienceFromStory, audienceLine, requestedAudienceFromStory } from '../src/audience.js';

const en = JSON.parse(readFileSync(new URL('../src/locales/en.json', import.meta.url), 'utf8'));
const fr = JSON.parse(readFileSync(new URL('../src/locales/fr.json', import.meta.url), 'utf8'));
const translate = locale => key => locale[key] ?? en[key] ?? key;

test('audience choices map to the existing visibility and access fields', () => {
  assert.deepEqual(audienceFields('public'), { visibility:'public', access:'Public', requestedVisibility:'public' });
  assert.deepEqual(audienceFields('members'), { visibility:'public', access:'Community only', requestedVisibility:'public' });
  assert.deepEqual(audienceFields('private'), { visibility:'private', access:'Public', requestedVisibility:'private' });
  assert.throws(() => audienceFields('followers'), /valid audience/i);
});

test('audience summaries distinguish actual visibility from a first post awaiting approval', () => {
  assert.equal(audienceFromStory({ visibility:'public', access:'Community only' }), 'members');
  assert.equal(requestedAudienceFromStory({ visibility:'private', requestedVisibility:'public', access:'Community only' }), 'members');
  const pending = { visibility:'private', requestedVisibility:'public', access:'Community only', moderationStatus:'pending_review' };
  assert.equal(audienceLine(pending, translate(en)), 'Who can see this: Only me (until a moderator approves it as Members only)');
  assert.equal(audienceLine({ visibility:'private' }, translate(en)), 'Who can see this: Only me');
  assert.equal(audienceLine({ visibility:'public', access:'Public' }, translate(fr)), 'Qui peut voir cette histoire\u00a0: Public');
});

test('nothing in the feed can be wider than the page, and the footer clears the bar at the bottom', () => {
  const css = file => readFileSync(new URL(`../src/styles/components/${file}.css`, import.meta.url), 'utf8');
  assert.match(css('feed'), /\.post\{min-width:0/);
  assert.match(css('feed'), /\.feed-column\{min-width:0\}/);
  // Measured in a real browser, at nine widths, by scripts/social-check.mjs.
  assert.match(css('shell'), /\.app-mobile-nav\{[^}]*env\(safe-area-inset-bottom\)/);
});
