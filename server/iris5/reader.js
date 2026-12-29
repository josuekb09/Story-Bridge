import crypto from 'node:crypto';
import { createAi } from '../ai/index.js';
import { LANGUAGES } from '../../src/lib/languages.js';
import { digest, owns } from './store.js';
import { problem } from './media.js';

const fingerprint = row => digest(JSON.stringify({ revision: row.revision, passages: row.edited }));
const readable = row => row && !row.deleted && row.phase === 'ready' && row.approvedAt &&
  row.publication?.revision === row.revision && row.publication.hash === fingerprint(row);
const passages = row => row.edited.map(({ key, start, end, text }) => ({ key, start, end, text }));

// Reuse the existing free reader translation chain through the shared AI entry.
// Deliberately isolated from all .env AI/database settings; no new key or paid provider.
export function createSignedReader({ store, translate = payload => createAi({ env: { AI_PROVIDER: 'legacy' } }).complete('translate', payload) }) {
  const running = new Map();
  let windowStart = 0, calls = 0;
  function reserve() {
    if (Date.now() - windowStart >= 600000) { windowStart = Date.now(); calls = 0; }
    if (++calls > 80) throw problem('TRANSLATION_LIMIT', 429);
  }
  async function load(id, version) {
    const row = await store.read(id);
    if (!readable(row) || (version !== undefined && row.publication.version !== version)) throw problem('NOT_FOUND', 404);
    return row;
  }
  function view(row) {
    return { id: row.id, version: row.publication.version, displayName: row.publication.displayName,
      approvedAt: row.approvedAt, localOnly: true, source: 'en', signedLanguage: 'asl', passages: passages(row) };
  }
  return {
    async share(id, token, body = {}) {
      const row = await store.update(id, current => {
        if (!owns(current, token) || current.deleted) throw problem('NOT_FOUND', 404);
        if (!current.approvedAt || current.phase !== 'ready' || body.revision !== current.revision) throw problem('REVISION_CONFLICT', 409);
        if (body.confirm !== true || typeof body.displayName !== 'string' || body.displayName.trim().length > 80 || /[\x00-\x1f\x7f]/.test(body.displayName)) throw problem('INVALID_INPUT');
        if (current.publication) throw problem('REVISION_CONFLICT', 409);
        return { ...current, publication: { version: crypto.randomUUID(), revision: current.revision, hash: fingerprint(current),
          displayName: body.displayName.trim(), at: new Date().toISOString() }, readerTranslations: {} };
      });
      return { publication: row.publication };
    },
    async withdraw(id, token) {
      await store.update(id, current => {
        if (!owns(current, token) || current.deleted) throw problem('NOT_FOUND', 404);
        return { ...current, publication: null, readerTranslations: {} };
      });
      return { publication: null };
    },
    async get(id) { return view(await load(id)); },
    async video(id, version) { if (typeof version !== 'string') throw problem('NOT_FOUND', 404); return load(id, version); },
    async translation(id, body = {}) {
      if (Object.keys(body).some(key => !['target', 'version'].includes(key)) || typeof body.version !== 'string' || !LANGUAGES.some(item => item.code === body.target)) throw problem('INVALID_INPUT');
      const row = await load(id, body.version), target = body.target;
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
  app.get('/api/iris5/reading/:id', safe(async (req, res) => res.json(await reader.get(req.params.id))));
  app.get('/api/iris5/reading/:id/video', safe(async (req, res) => {
    const row = await reader.video(req.params.id, req.query.version);
    res.type(row.video.mime).sendFile(store.videoPath(row.id));
  }));
  app.post('/api/iris5/reading/:id/translation', safe(async (req, res) => res.json(await reader.translation(req.params.id, req.body))));
}
