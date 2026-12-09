import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readTranslate } from '../server/read-translate.js';

// Synthetic: fake fetch only, no network.
test('Read in falls back from Google to the second Google endpoint, then MyMemory', async () => {
  const calls = [];
  const fakeFetch = async url => {
    calls.push(new URL(url).hostname);
    if (url.includes('translate.googleapis.com')) return new Response('blocked', { status: 429 });
    if (url.includes('clients5.google.com')) return Response.json(['Bonjour synthétique']);
    return Response.json({ responseStatus: 200, responseData: { translatedText: 'unused' } });
  };
  const result = await readTranslate({ text: 'Synthetic hello one.', source: 'en', target: 'fr' }, fakeFetch);
  assert.equal(result.translation, 'Bonjour synthétique');
  assert.equal(result.provider, 'google-dict');
  assert.deepEqual(calls, ['translate.googleapis.com', 'clients5.google.com']);

  const autoDetect = await readTranslate({ text: 'Synthetic hello two.', source: 'auto', target: 'fr' }, async url => url.includes('clients5') ? Response.json([['Bonjour deux', 'en']]) : new Response('no', { status: 503 }));
  assert.deepEqual([autoDetect.translation, autoDetect.detected], ['Bonjour deux', 'en']);

  const myMemory = await readTranslate({ text: 'Synthetic hello three.', source: 'en', target: 'fr' }, async url => url.includes('mymemory') ? Response.json({ responseStatus: 200, responseData: { translatedText: 'Bonjour trois' } }) : new Response('no', { status: 403 }));
  assert.equal(myMemory.provider, 'mymemory');
  await assert.rejects(readTranslate({ text: 'Synthetic hello four.', source: 'en', target: 'fr' }, async () => new Response('no', { status: 403 })), /translation-unavailable/);
});
