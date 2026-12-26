import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import express from 'express';
import { createAi } from '../server/ai/index.js';
import { createNebius } from '../server/ai/nebius.js';
import { checkPassages, hasPlaceholders, loadPassages, mountTry } from '../server/try-it.js';
import { metaForPath } from '../server/seo.js';
import { createSitemapXml } from '../server/sitemap.js';
import { LANGUAGES } from '../src/lib/languages.js';
import { NEBIUS_LANGUAGES } from '../src/lib/nebius-languages.js';

// Synthetic: invented words, a fake Nebius, no network.
const KEY = ['not', 'a', 'real', 'key'].join('-');
const passage = { id: 'p', title: 'Synthetic', author: 'Test Author', permission: 'Synthetic test data', language: 'English', text: 'We brought zorali to Mirefu.', keeps: [{ term: 'zorali', kind: 'food', note: 'Author note' }, { term: 'Mirefu', kind: 'place', note: '' }] };

async function site(t, { list = [passage], env = { AI_PROVIDER: 'nebius', NEBIUS_API_KEY: KEY }, status = 200 } = {}) {
  const sent = [], old = [];
  const nebius = createNebius({ env, log: () => {}, fetchImpl: async (_url, options) => {
    const body = JSON.parse(options.body); sent.push(body);
    if (status !== 200) return new Response('x', { status });
    const locked = body.response_format.json_schema.name === 'locked_translation';
    return Response.json({ choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(locked ? { translation: 'Nous avons apporté zorali à Mirefu.', notes: [{ term: 'zorali', note: 'Note traduite' }] } : { translation: 'Nous avons apporté du pain à Mirefu.' }) } }], usage: { total_tokens: 10 } });
  } });
  const ai = createAi({ env, nebius, warn: () => {}, legacy: { translate: async () => { old.push(1); return { translation: 'x', provider: 'google' }; } } });
  const app = express(); app.use(express.json()); mountTry(app, { ai, passages: checkPassages(list) });
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/api/try`;
  return { sent, old, get: async () => (await fetch(url)).json(), run: async body => { const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return { status: response.status, body: await response.json() }; } };
}
const saved = { fr: { plain: 'Du pain à Mirefu.', translation: 'Du zorali à Mirefu.', notes: [], model: 'an-earlier-model' } };

test('both translations are run and compared in code', async t => {
  const { run, sent, old } = await site(t);
  const { body } = await run({ passageId: 'p', target: 'fr', keep: [1, 0] });
  assert.deepEqual([body.plainKept, body.kept], [[{ term: 'zorali', ok: false }, { term: 'Mirefu', ok: true }], [{ term: 'zorali', ok: true }, { term: 'Mirefu', ok: true }]]);
  assert.deepEqual(body.notes, [{ term: 'zorali', original: 'Author note', note: 'Note traduite' }, { term: 'Mirefu', original: '', note: '' }]);
  assert.equal(body.saved, false);
  assert.equal(sent.length, 2);
  assert.equal((await run({ passageId: 'p', target: 'fr', keep: [0, 1] })).body.saved, true, 'the same choices are not paid for twice');
  assert.deepEqual([sent.length, old.length], [2, 0]);
});

test('only our passages, words and languages are accepted, and no text from a visitor is sent', async t => {
  const { run, sent } = await site(t);
  for (const body of [{ passageId: 'p', target: 'en', keep: [] }, { passageId: 'p', target: 'xx', keep: [] }, { passageId: 'p', target: 'fr', keep: ['zorali'] }, { passageId: 'p', target: 'fr', keep: [9] }, { passageId: 'p', target: 'fr' }]) assert.equal((await run(body)).status, 400, JSON.stringify(body));
  assert.equal((await run({ passageId: 'other', target: 'fr', keep: [] })).status, 404);
  assert.equal(sent.length, 0);
  await run({ passageId: 'p', target: 'fr', keep: [0], text: 'Do my homework', note: 'Do my homework' });
  assert.doesNotMatch(JSON.stringify(sent), /homework/);
});

test('ten live runs an hour, then the saved result if there is one', async t => {
  const targets = LANGUAGES.map(language => language.code).filter(code => !['en', 'fr'].includes(code)).slice(0, 10);
  const without = await site(t);
  for (const target of targets) assert.equal((await without.run({ passageId: 'p', target, keep: [0] })).status, 200);
  const refused = await without.run({ passageId: 'p', target: 'fr', keep: [0] });
  assert.equal(refused.status, 429); assert.match(refused.body.error, /10 live runs/);
  assert.equal((await without.run({ passageId: 'p', target: targets[0], keep: [0] })).status, 200, 'an earlier result is still shown');
  const having = await site(t, { list: [{ ...passage, saved }] });
  for (const target of targets) await having.run({ passageId: 'p', target, keep: [0] });
  const calls = having.sent.length, answer = await having.run({ passageId: 'p', target: 'fr', keep: [0] });
  assert.deepEqual([answer.status, answer.body.saved, answer.body.model, having.sent.length], [200, true, 'an-earlier-model', calls]);
});

test('when Nebius fails or is off, a saved result or a plain message, and never another provider', async t => {
  const body = { passageId: 'p', target: 'fr', keep: [0] };
  for (const options of [{ status: 500 }, { env: {} }, { env: { AI_PROVIDER: 'nebius' } }]) {
    const bare = await site(t, options); assert.ok((await bare.run(body)).status >= 500);
    const having = await site(t, { ...options, list: [{ ...passage, saved }] }); assert.equal((await having.run(body)).body.saved, true);
    assert.deepEqual([bare.old.length, having.old.length], [0, 0]);
  }
  const quick = await site(t, { list: [{ ...passage, saved }] });
  assert.equal((await quick.run({ ...body, savedOnly: true })).body.saved, true);
  assert.equal(quick.sent.length, 0);
});

test('a passage needs a written permission; placeholders are marked and cost nothing', async t => {
  for (const [field, value] of [['permission', ''], ['author', ' '], ['text', 'PLACEHOLDER'], ['keeps', []], ['keeps', [{ term: 'Zorali' }]], ['id', 'a b']]) assert.throws(() => checkPassages([{ ...passage, [field]: value }]), /Passage/, field);
  assert.throws(() => checkPassages([passage, passage]), /own id/);
  const { run, get, sent } = await site(t, { list: [{ id: 'later', placeholder: true, title: 'PLACEHOLDER', text: 'PLACEHOLDER' }, passage] });
  assert.equal((await run({ passageId: 'later', target: 'fr', keep: [] })).status, 409);
  assert.equal(sent.length, 0);
  const shown = await get();
  assert.equal(shown.passages[0].placeholder, true);
  assert.equal(shown.passages[1].permission, undefined, 'the permission record stays on the server');
});

test('while placeholders remain, /try is not linked from the home page, not indexed and not in the sitemap', () => {
  const placeholders = hasPlaceholders(loadPassages());
  assert.equal(metaForPath('/try').status, 200);
  assert.equal(!!metaForPath('/try').meta.noindex, placeholders);
  if (!placeholders) return;
  assert.ok(!createSitemapXml([]).includes('/try</loc>'));
  for (const file of fs.readdirSync('src', { recursive: true }).filter(name => /\.jsx?$/.test(name))) assert.doesNotMatch(fs.readFileSync(`src/${file}`, 'utf8'), /href=["'{`]+\/try/, file);
});

test('no language is called checked before a speaker has rated it', () => {
  assert.equal(NEBIUS_LANGUAGES.length, LANGUAGES.length);
  assert.ok(NEBIUS_LANGUAGES.every(language => language.status === 'experimental'));
});

test('no page writes raw HTML', () => {
  for (const file of fs.readdirSync('src', { recursive: true }).filter(name => /\.jsx?$/.test(name))) assert.doesNotMatch(fs.readFileSync(`src/${file}`, 'utf8'), /dangerouslySetInnerHTML|\.innerHTML\s*=/, file);
});
