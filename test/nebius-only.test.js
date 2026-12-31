import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { contentSecurityPolicy } from '../server/csp.js';

// Nebius does every AI task. This fails if the app starts to call one of the services it replaced.
const REPLACED = /translate\.googleapis\.com|clients\d\.google\.com|translate_a|mymemory|api\.openai\.com|OPENAI_|generativelanguage|deepl\.com/i;
const files = ['server', 'src', 'public'].flatMap(dir => fs.readdirSync(dir, { recursive: true }).map(file => path.join(dir, file))).filter(file => /\.(jsx?|mjs|json|html|webmanifest)$/.test(file)).concat('index.html', 'vite.config.js', '.env.example');

test('no replaced AI or translation service is named in the app', () => {
  assert.ok(files.length > 100);
  for (const file of files) assert.doesNotMatch(fs.readFileSync(file, 'utf8'), REPLACED, file);
});

test('Google Translate is only a link that the reader presses', () => {
  const naming = files.filter(file => fs.readFileSync(file, 'utf8').includes('translate.google.com')).map(file => file.replaceAll('\\', '/'));
  assert.deepEqual(naming, ['src/components/ReadInMyLanguage.jsx']);
  const source = fs.readFileSync(naming[0], 'utf8');
  assert.equal(source.split('translate.google.com').length, 2);
  assert.equal(source.match(/googleUrl/g).length, source.match(/href=\{googleUrl\} target="_blank" rel="noreferrer noopener"/g).length + 1, 'the address is used in links only');
  assert.doesNotMatch(source, /\bfetch\(/);
});

test('the client for Nebius is made in one place, always with the Nebius address', () => {
  const makers = files.filter(file => /from 'openai'/.test(fs.readFileSync(file, 'utf8'))).map(file => file.replaceAll('\\', '/'));
  assert.deepEqual(makers, ['server/ai/nebius.js']);
  assert.match(fs.readFileSync('server/ai/nebius.js', 'utf8'), /new OpenAI\(\{\s*apiKey, baseURL,/);
});

test('the browser may not connect to a translation service', () => {
  for (const google of [true, false]) assert.doesNotMatch(contentSecurityPolicy({ authMode: 'account', url: 'https://example.supabase.co', google }), /translate/);
});
