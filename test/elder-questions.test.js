import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanElderIds, ELDER_QUESTIONS_REVIEWED, ELDER_THEMES, elderQuestions, elderText } from '../src/lib/elder-questions.js';
import { metaForPath } from '../server/seo.js';

test('five themes of six open questions, in English and French', () => {
  assert.equal(ELDER_THEMES.length, 5);
  const ids = [], words = [];
  for (const theme of ELDER_THEMES) {
    assert.equal(theme.questions.length, 6, theme.id); assert.ok(theme.en && theme.fr);
    for (const question of theme.questions) { ids.push(question.id); words.push(question.en, question.fr); assert.match(question.en, /\?/); assert.match(question.fr, /\u00a0\?/); assert.doesNotMatch(question.fr, / \?/); assert.ok(question.id.startsWith(`${theme.id}-`)); }
  }
  assert.deepEqual([new Set(ids).size, new Set(words).size], [30, 60]);
});

test('a link can only choose questions we know, once each and in order', () => {
  assert.deepEqual(cleanElderIds('food-2,childhood-1,food-2,<script>,__proto__'), ['childhood-1', 'food-2']);
  for (const value of ['', null, undefined, [], {}, 7]) assert.deepEqual(cleanElderIds(value), []);
  assert.equal(elderQuestions(['food-2']).length, 1);
  assert.equal(elderText(elderQuestions(['food-2'])[0], 'sw'), 'Who prepared the food you liked most, and how?', 'other languages fall back to English');
});

test('search engines are kept away until the owner has read the questions', () => {
  const { status, meta } = metaForPath('/ask');
  assert.equal(status, 200); assert.equal(!!meta.noindex, !ELDER_QUESTIONS_REVIEWED);
});
