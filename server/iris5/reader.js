import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAi } from '../ai/index.js';
import { LANGUAGES } from '../../src/lib/languages.js';
import { digest, owns } from './store.js';
import { problem } from './media.js';

const fingerprint = row => digest(JSON.stringify({ revision: row.revision, passages: row.edited }));
const withText = publication => publication?.content !== 'video';
const readable = row => row && !row.deleted && row.publication && (!withText(row.publication) || (row.phase === 'ready' && row.approvedAt &&
  row.publication.revision === row.revision && row.publication.hash === fingerprint(row)));
// Optional still image (JPEG, base64) made by the author's browser. Kept in the publication only.
function posterOf(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || value.length > 54000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) throw problem('INVALID_INPUT');
  const bytes = Buffer.from(value, 'base64');
  if (bytes.length > 40000 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) throw problem('INVALID_INPUT');
  return bytes.toString('base64');
}
const passages = row => row.edited.map(({ key, start, end, text }) => ({ key, start, end, text }));
// How many machine passages the storyteller changed: kept alone with the exact same text counts as unchanged.
export function changedPassages(row) {
  const unchanged = row.machine.filter(part => row.edited.some(edit => edit.sourceKeys?.length === 1 && edit.sourceKeys[0] === part.key && edit.text === part.text)).length;
  return { changed: row.machine.length - unchanged, proposed: row.machine.length };
}
const here = path.dirname(fileURLToPath(import.meta.url));
export const EXAMPLE_VIDEO = path.join(here, 'example', 'avatar.mp4');
export const EXAMPLE_POSTER = path.join(here, 'example', 'poster.jpg');
let example;
export function exampleStory() {
  if (!example) {
    const data = JSON.parse(fs.readFileSync(path.join(here, 'example', 'example.json'), 'utf8'));
    // Only the stored example shows what IRIS 5 read beside the corrected text. A visitor's shared story never does.
    const machine = new Map(data.machine.map(part => [part.key, part.text]));
    example = { id: 'example', version: 'example', example: true, signer: 'avatar', checkedBy: 'team', displayName: '', withText: true, signedLanguage: 'asl', source: 'en',
      translations: false, passages: passages(data), ...changedPassages(data), highlight: data.highlight,
      pairs: data.edited.map(part => ({ key: part.key, read: part.sourceKeys.map(key => machine.get(key)).join(' '), says: part.text })) };
  }
  return example;
}

// Reader translations are off unless the caller turns them on: they are not part of the IRIS 5 entry.
export function createSignedReader({ store, translations = false, translate = payload => createAi({ env: { AI_PROVIDER: 'legacy' } }).complete('translate', payload) }) {
  const running = new Map();
  let windowStart = 0, calls = 0;
  function reserve() {
    if (Date.now() - windowStart >= 600000) { windowStart = Date.now(); calls = 0; }
    if (++calls > 80) throw problem('TRANSLATION_LIMIT', 429);
  }
  // Every share has its own address: /iris5/read/<id>/<version>. An address without the exact live version
  // (an older share, a withdrawn or deleted one, or no version at all) is never readable again.
  async function load(id, version) {
    if (typeof version !== 'string' || !/^[0-9a-f-]{36}$/.test(version)) throw problem('NOT_FOUND', 404);
    const row = await store.read(id);
    if (!readable(row) || row.publication.version !== version) throw problem('NOT_FOUND', 404);
    return row;
  }
  function view(row) {
    const text = withText(row.publication);
    // The still image is sent inside this answer, never at an address of its own: after withdrawal it is gone.
    return { id: row.id, version: row.publication.version, displayName: row.publication.displayName, signedLanguage: 'asl', withText: text, poster: row.publication.poster || null,
      ...(text ? { approvedAt: row.approvedAt, source: 'en', translations, passages: passages(row), ...changedPassages(row) } : { translations: false, passages: [] }) };
  }
  return {
    translations,
    async share(id, token, body = {}) {
      const row = await store.update(id, current => {
        if (!owns(current, token) || current.deleted) throw problem('NOT_FOUND', 404);
        const content = body.content ?? 'video_text';
        if (!['video', 'video_text'].includes(content)) throw problem('INVALID_INPUT');
        // A signed story is complete without English: video only needs no approved text.
        if (content === 'video_text' && (!current.approvedAt || current.phase !== 'ready' || body.revision !== current.revision)) throw problem('REVISION_CONFLICT', 409);
        if (body.confirm !== true || typeof body.displayName !== 'string' || body.displayName.trim().length > 80 || /[\x00-\x1f\x7f]/.test(body.displayName)) throw problem('INVALID_INPUT');
        if (current.publication) throw problem('REVISION_CONFLICT', 409);
        const poster = posterOf(body.poster);
        return { ...current, publication: { version: crypto.randomUUID(), content, revision: current.revision, hash: fingerprint(current),
          displayName: body.displayName.trim(), at: new Date().toISOString(), ...(poster ? { poster } : {}) }, readerTranslations: {} };
      });
      const { poster, ...publication } = row.publication;
      return { publication: { ...publication, poster: Boolean(poster) } };
    },
    async withdraw(id, token) {
      await store.update(id, current => {
        if (!owns(current, token) || current.deleted) throw problem('NOT_FOUND', 404);
        return { ...current, publication: null, readerTranslations: {} };
      });
      return { publication: null };
    },
    async get(id, version) { return view(await load(id, version)); },
    async video(id, version) { return load(id, version); },
    async translation(id, body = {}) {
      if (!translations) throw problem('NOT_FOUND', 404);
      if (Object.keys(body).some(key => !['target', 'version'].includes(key)) || typeof body.version !== 'string' || !LANGUAGES.some(item => item.code === body.target)) throw problem('INVALID_INPUT');
      const row = await load(id, body.version), target = body.target;
      if (!withText(row.publication)) throw problem('NOT_FOUND', 404);
      const original = { version: row.publication.version, target: 'en', passages: passages(row), automatic: false };
      if (target === 'en') return original;
      const cached = row.readerTranslations?.[target];
      if (cached?.hash === row.publication.hash && cached.version === body.version) return cached;
      const key = `${id}|${body.version}|${target}`;
      if (!running.has(key)) {
        const work = (async () => {
          const translated = [];
          try {
            for (const part of passages(row)) {
              await load(id, body.version); reserve();
              const result = await translate({ text: part.text, source: 'en', target });
              if (typeof result.translation !== 'string' || !result.translation.trim() || result.translation.length > 24000) throw problem('TRANSLATION_FAILED');
              translated.push({ ...part, text: result.translation.trim() });
            }
            const answer = { version: body.version, hash: row.publication.hash, target, passages: translated, automatic: true };
            await store.update(id, current => {
              if (!readable(current) || current.publication.version !== body.version) throw problem('NOT_FOUND', 404);
              return { ...current, readerTranslations: { ...current.readerTranslations, [target]: answer } };
            });
            return answer;
          } catch (error) {
            await load(id, body.version); // Never return even an original after withdrawal/edit.
            if (error.code === 'TRANSLATION_LIMIT') throw error;
            return { ...original, failed: true };
          }
        })().finally(() => running.delete(key));
        running.set(key, work);
      }
      const result = await running.get(key);
      await load(id, body.version);
      return result;
    },
  };
}

export function mountSignedReader(app, { reader, store, owner, limit, safe }) {
  app.post('/api/iris5/drafts/:id/share', owner, limit, safe(async (req, res) => res.json(await reader.share(req.params.id, req.owner, req.body))));
  app.post('/api/iris5/drafts/:id/withdraw', owner, limit, safe(async (req, res) => res.json(await reader.withdraw(req.params.id, req.owner))));
  // The stored example: public, read-only, works without a key and after a restart.
  app.get('/api/iris5/example', (_req, res) => res.json(exampleStory()));
  app.get('/api/iris5/example/video', (_req, res) => { res.set('Cache-Control', 'public, max-age=86400'); res.type('video/mp4').sendFile(EXAMPLE_VIDEO); });
  app.get('/api/iris5/example/poster', (_req, res) => { res.set('Cache-Control', 'public, max-age=86400'); res.type('image/jpeg').sendFile(EXAMPLE_POSTER); });
  // The story, its video and its still image answer only at the address of the share that is live now.
  app.get('/api/iris5/reading/:id/:version', safe(async (req, res) => res.json(await reader.get(req.params.id, req.params.version))));
  app.get('/api/iris5/reading/:id/:version/video', safe(async (req, res) => {
    const row = await reader.video(req.params.id, req.params.version);
    res.type(row.video.mime).sendFile(store.videoPath(row.id));
  }));
  app.post('/api/iris5/reading/:id/translation', safe(async (req, res) => res.json(await reader.translation(req.params.id, req.body))));
}
