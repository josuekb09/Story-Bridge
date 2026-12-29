// One guarded real translation experiment, two languages, existing avatar transcript only.
// Does not read .env, upload a video, call Sign-Speak or use a paid provider.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createAi } from '../server/ai/index.js';
import { readTranslate } from '../server/read-translate.js';
import { createSignedStore } from '../server/iris5/store.js';
import { createSignedService } from '../server/iris5/service.js';
import { createSignedReader } from '../server/iris5/reader.js';
import { seedReader, readerOwner } from '../test/fixtures/iris5-reader.js';

assert.ok(process.argv.includes('--real-translation'), 'Use --real-translation only for the authorized single experiment.');
const root = process.cwd(), parent = path.resolve('_tmp/iris5/reader');
assert.equal(root.replaceAll('\\', '/').toLowerCase(), 'e:/story-bridge-iris5');
await fs.mkdir(parent, { recursive: true });
const prior = JSON.parse(await fs.readFile('docs/iris5/essai-auteur-reel.json', 'utf8'));
assert.equal(prior.real, true); assert.equal(prior.machineText, 'Hello, I want to share my story.');
assert.deepEqual(prior.machinePassages, [{ start: .3, end: 2, text: prior.machineText }]);
const directory = await fs.mkdtemp(path.join(parent, 'real-translation-'));
const report = { realTranslation: true, newSignSpeakCalls: 0, source: prior.machineText,
  sourceEvidence: 'essai-auteur-reel.json', startedAt: new Date().toISOString(), keyRequired: false, languages: [], requests: [] };
await fs.writeFile(path.join(parent, 'real-translation-attempt.json'), JSON.stringify({ startedAt: report.startedAt }), { flag: 'wx' });
const observed = async (url, options) => {
  assert.ok(report.requests.length < 6, 'Trial request cap reached');
  const entry = { host: new URL(url).hostname, elapsedMs: null, status: null }; report.requests.push(entry);
  const start = performance.now();
  try { const response = await fetch(url, options); entry.status = response.status; return response; }
  finally { entry.elapsedMs = Math.round(performance.now() - start); }
};
const ai = createAi({ env: { AI_PROVIDER: 'legacy' }, legacy: { translate: payload => readTranslate(payload, observed) } });
const store = createSignedStore({ data: path.join(directory, 'data'), videos: path.join(directory, 'videos') });
// Seed from the recorded result, not another recognition. Explicitly approve this unchanged test text.
const parts = prior.machinePassages.map((part, i) => ({ ...part, key: String(i), sourceKeys: [String(i)] }));
const row = await seedReader(store, Buffer.from('NO_VIDEO_SENT_IN_TRANSLATION_TRIAL'), parts);
await store.update(row.id, current => ({ ...current, machine: parts, machineText: prior.machineText }));
const service = createSignedService({ store, run: () => assert.fail('No Sign-Speak allowed') });
const reader = createSignedReader({ store, translations: true, translate: payload => ai.complete('translate', payload) });
await service.approve(row.id, readerOwner, row.revision);
const { publication } = await reader.share(row.id, readerOwner, { revision: row.revision, displayName: 'Avatar translation test', confirm: true });
for (const target of ['fr', 'sw']) {
  const start = performance.now();
  try {
    const result = await reader.translation(row.id, { target, version: publication.version });
    report.languages.push({ target, succeeded: !result.failed, elapsedMs: Math.round(performance.now() - start),
      passages: result.passages, automatic: result.automatic });
    // A failure is deliberately not cached; never retry a failed real experiment here.
    if (!result.failed) {
      const before = report.requests.length; await reader.translation(row.id, { target, version: publication.version });
      assert.equal(report.requests.length, before);
    }
  } catch { report.languages.push({ target, succeeded: false, code: 'TRANSLATION_TRIAL_FAILED', elapsedMs: Math.round(performance.now() - start) }); }
}
await reader.withdraw(row.id, readerOwner);
await fs.writeFile('docs/iris5/essai-traductions.json', JSON.stringify(report, null, 2) + '\n');
console.log(`IRIS_TRANSLATION_TRIAL_FINISHED ${report.languages.filter(item => item.succeeded).length}/2`);
