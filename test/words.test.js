// The long texts in French and Swahili: nothing left in English, nothing lost on the way.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { allStrayEnglish, neededWords, wordFile } from '../scripts/find-english.mjs';
import { say, sayAll, setWords } from '../src/lib/say.js';

const read = code => wordFile(code);
const needed = neededWords();
// What a translation must keep exactly: {names}, the address of each link, the number of bold parts.
const frame = text => [...(text.match(/\{\w+\}|\]\([^)]+\)/g) || []).sort(), text.split('**').length];

test('no page has an English sentence that cannot be translated', () => {
  assert.deepEqual(allStrayEnglish(), []);
});

for (const code of ['fr', 'sw']) test(`every sentence of the site is in ${code}.json, whole, and nothing else is`, () => {
  const words = read(code);
  assert.deepEqual(needed.filter(text => !String(words[text] || '').trim()), [], 'missing');
  assert.deepEqual(Object.keys(words).filter(text => !needed.includes(text)), [], 'no longer used');
  for (const [text, translation] of Object.entries(words)) assert.deepEqual(frame(translation), frame(text), text);
});

test('French says "vous" to the reader, on every page', () => {
  const short = JSON.parse(fs.readFileSync(new URL('../src/locales/fr.json', import.meta.url), 'utf8'));
  const informal = /(^|[^\p{L}'’-])(tu|toi|ta|tes|ton|t['’]\p{L}+|tienne?s?|sois|partage|apprends|publie|lis|choisis|écris|raconte|ouvre|commence|appuie|essaie)(?![\p{L}-])/iu;
  // "ton" is also a tone, and some verbs have the same form for "elle": only the start of a sentence counts for verbs.
  const pronoun = /(^|[^\p{L}-])(tu|toi|ta|tes|t['’]\p{L}+|le tien|la tienne)(?![\p{L}-])/iu;
  for (const text of [...Object.values(short), ...Object.values(read('fr'))]) {
    assert.doesNotMatch(text, pronoun, text);
    for (const sentence of text.split(/(?<=[.?!:»])\s+/)) assert.doesNotMatch(sentence.split(/\s/)[0], informal, text);
  }
});

test('French punctuation never starts a line', () => {
  for (const [text, translation] of Object.entries(read('fr'))) assert.doesNotMatch(translation, / [?!:;»%]|« /, text);
});

test('say() fills in names, and shows the English sentence when there is no translation', t => {
  t.after(() => setWords({}));
  setWords({ 'Photo: {name}': 'Picha: {name}' });
  assert.equal(say('Photo: {name}', { name: '$& {name}' }), 'Picha: $& {name}');
  assert.equal(say('Not in the file, {name}', { name: 'A' }), 'Not in the file, A');
  assert.equal(say('constructor'), 'constructor');
  assert.deepEqual(sayAll({ id: 'x', list: ['Photo: {name}'], none: null }), { id: 'x', list: ['Picha: {name}'], none: null });
});

test('a file that uses say() or <Rich> imports it, and never calls it before the reader\'s language is known', () => {
  for (const name of fs.readdirSync('src', { recursive: true }).filter(name => /\.jsx?$/.test(name))) {
    const code = fs.readFileSync(`src/${name}`, 'utf8');
    for (const [used, imported] of [[/(?<![\w.])say\(/, /import \{[^}]*\bsay\b|function say\b/], [/(?<![\w.])sayAll\(/, /import \{[^}]*\bsayAll\b|function sayAll\b/], [/<Rich\b/, /import Rich\b/]]) if (used.test(code)) assert.match(code, imported, name);
    assert.doesNotMatch(code, /^(export )?const \w+ = (\[|\{)?\s*say(All)?\(/m, name);
  }
});
