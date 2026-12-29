import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import { digest, owns } from './store.js';
import { inspectVideo, problem, MAX_SECONDS } from './media.js';

export const CONSENT_VERSION = 'asl-training-v1';
const remoteId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,160}$/.test(value);
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
// deleteRemoteAfterAnalysis: the trial site asks Sign-Speak to delete the uploaded file as soon as the text is back.
// analysis: false when the server has no Sign-Speak key; analysis is then refused before anything is sent.
export function createSignedService({ store, run, sleep = pause, pollLimit = 24, deleteRemoteAfterAnalysis = false, analysis = true } = {}) {
  const running = new Map(), deleting = new Map();
  async function owner(id, token, includeDeleted = false) {
    const row = await store.read(id);
    if (!owns(row, token) || row.deleted && !includeDeleted) throw problem('NOT_FOUND', 404);
    return row;
  }
  function view(row) {
    return { id: row.id, createdAt: row.createdAt, phase: row.phase, visibility: row.publication ? 'local' : 'private', video: row.video,
      machine: row.machine, machineText: row.machineText, edited: row.edited, revision: row.revision,
      approvedAt: row.approvedAt, publication: row.publication ? { ...row.publication, poster: Boolean(row.publication.poster) } : null, errorCode: row.errorCode, active: running.has(row.id) };
  }
  async function cleanup(id) {
    let row = await store.read(id);
    if (!row?.deleted) return;
    let ok = true;
    if (row.remote.jobId && !row.remote.terminal) {
      try { await run('cancel', { id: row.remote.jobId }); } catch (error) { if (error.code !== 'PROVIDER_CONFLICT') ok = false; }
    }
    if (row.remote.fileId && !row.remote.fileDeleted) {
      try { const result = await run('remove', { id: row.remote.fileId }); if (result.deleted !== true) ok = false; }
      catch { ok = false; }
    }
    await store.update(id, current => ({ ...current, remoteDeletion: !ok ? 'failed' : current.remote.uploadUnknown ? 'partial' : current.remote.fileId ? 'requested' : 'not_sent' }));
    return ok;
  }
  async function process(id) {
    const update = mutate => store.update(id, mutate);
    const alive = async () => { const current = await store.read(id); if (current.deleted) throw problem('DELETED'); return current; };
    try {
      let row = await alive();
      if (!row.remote.fileId) {
        const bytes = await fs.readFile(store.videoPath(id));
        await update(current => ({ ...current, phase: current.deleted ? current.phase : 'uploading', remote: { ...current.remote, uploadSent: true } }));
        let uploaded;
        try { uploaded = await run('upload', { bytes, mime: row.video.mime, marker: `iris5-${id}` }); }
        catch (error) {
          // A refusal before any network call (no key): the upload did not leave, so it is not uncertain.
          if (error.notSent) await update(current => ({ ...current, remote: { ...current.remote, uploadSent: false } }));
          throw error;
        }
        if (!remoteId(uploaded.id)) throw problem('PROVIDER_RESPONSE', 502);
        row = await update(current => ({ ...current, remote: { ...current.remote, fileId: uploaded.id } }));
      }
      row = await alive();
      let file;
      for (let attempt = 0; attempt < 6; attempt++) {
        if (attempt) await sleep(3000);
        await alive(); file = await run('file', { id: row.remote.fileId });
        if (file.status !== 'processing') break;
      }
      if (file?.status !== 'ready') throw problem(file?.status === 'rejected' ? 'VIDEO_REJECTED' : 'WAIT_TIMEOUT', 502);
      if (!Number.isFinite(file.duration_sec) || file.duration_sec <= 0 || file.duration_sec > MAX_SECONDS || !['video/mp4', 'video/webm'].includes(file.mime_type)) throw problem('VIDEO_REJECTED', 400);
      row = await alive();
      if (!row.remote.jobId) {
        await store.reserve(row.remote.idempotency, row.visitor);
        await update(current => ({ ...current, phase: current.deleted ? current.phase : 'analyzing', remote: { ...current.remote, createSent: true } }));
        const job = await run('recognize', { fileId: row.remote.fileId, idempotency: row.remote.idempotency, marker: id });
        if (!remoteId(job.id)) throw problem('PROVIDER_RESPONSE', 502);
        await update(current => ({ ...current, remote: { ...current.remote, jobId: job.id } }));
      }
      row = await alive();
      let result;
      for (let attempt = 0; attempt < pollLimit; attempt++) {
        await sleep(3000); await alive();
        result = await run('translation', { id: row.remote.jobId });
        if (['completed', 'failed', 'canceled'].includes(result.status)) break;
      }
      if (result?.status === 'failed' || result?.status === 'canceled') {
        await update(current => ({ ...current, remote: { ...current.remote, terminal: true, failed: true } }));
        throw problem('ANALYSIS_FAILED', 502);
      }
      if (result?.status !== 'completed') throw problem('WAIT_TIMEOUT', 502);
      // Finished, and nothing was found (a black video, nobody signing): a result of its own, not a failure. No text is invented.
      const empty = Array.isArray(result.segments) && !result.segments.length && typeof result.text === 'string' && !result.text.trim();
      if (empty) await update(current => current.deleted ? current : ({ ...current, phase: 'empty', machineText: '', machine: [], edited: [], revision: 0, approvedAt: null, errorCode: null,
        remote: { ...current.remote, terminal: true } }));
      else {
        if (!Array.isArray(result.segments) || !result.segments.length || result.segments.length > 300 || typeof result.text !== 'string' || result.text.length > 12000) throw problem('NO_TIMED_PASSAGES', 502);
        let previousEnd = 0, length = 0;
        const machine = result.segments.map(segment => {
          if (!Number.isFinite(segment.start) || !Number.isFinite(segment.end) || segment.start < 0 || segment.end <= segment.start || segment.start < previousEnd - .1 || segment.end > MAX_SECONDS + 1 || typeof segment.text !== 'string' || !segment.text.trim()) throw problem('NO_TIMED_PASSAGES', 502);
          length += segment.text.length; previousEnd = segment.end;
          return { key: crypto.randomUUID(), start: segment.start, end: segment.end, text: segment.text };
        });
        if (length > 12000) throw problem('NO_TIMED_PASSAGES', 502);
        await update(current => current.deleted ? current : ({ ...current, phase: 'ready', machineText: result.text, machine,
          edited: machine.map(segment => ({ ...segment, sourceKeys: [segment.key] })), revision: 1, approvedAt: null, errorCode: null,
          remote: { ...current.remote, terminal: true } }));
      }
      if (deleteRemoteAfterAnalysis) {
        let outcome = 'failed';
        try { outcome = (await run('remove', { id: row.remote.fileId })).deleted === true ? 'requested' : 'failed'; } catch { /* the sweep retries */ }
        await update(current => current.deleted ? current : ({ ...current, remote: { ...current.remote, fileDeleted: outcome === 'requested' } }));
      }
    } catch (error) {
      await store.update(id, current => current.deleted ? current : ({ ...current, phase: 'failed', errorCode: /^[A-Z_]+$/.test(error.code || '') ? error.code : 'ANALYSIS_FAILED',
        remote: { ...current.remote, uploadUnknown: current.remote.uploadUnknown || Boolean(current.remote.uploadSent && !current.remote.fileId) } }));
    } finally {
      try { if ((await store.read(id))?.deleted) await cleanup(id); }
      finally { running.delete(id); }
    }
  }
  function launch(id) {
    if (running.has(id)) return;
    const work = Promise.resolve().then(() => process(id)); running.set(id, work);
    work.catch(() => {}); // errors stay as codes in the local record, never content in a log
  }
  return {
    store,
    async create(token, bytes) {
      const video = inspectVideo(bytes);
      const row = await store.create({ id: crypto.randomUUID(), ownerHash: digest(token), createdAt: new Date().toISOString(),
        consent: { version: CONSENT_VERSION, acceptedAt: new Date().toISOString() }, video, videoHash: digest(bytes), phase: 'uploaded',
        machine: [], machineText: '', edited: [], revision: 0, approvedAt: null, remote: { idempotency: crypto.randomUUID() } }, bytes);
      return view(row);
    },
    async list(token) { return (await store.list()).filter(row => !row.deleted && owns(row, token)).map(view); },
    async get(id, token) { return view(await owner(id, token)); },
    async video(id, token) { return owner(id, token); },
    async start(id, token, visitor) {
      let row = await owner(id, token);
      if (['ready', 'empty'].includes(row.phase) || running.has(id)) return view(row);
      if (visitor && row.visitor !== visitor) row = await store.update(id, current => ({ ...current, visitor }));
      // No key, or a limit already reached: it stops here and nothing is sent to Sign-Speak.
      if (!analysis) return view(await store.update(id, current => ({ ...current, phase: 'failed', errorCode: 'KEY_MISSING' })));
      if (!row.remote.jobId) {
        try { await store.check(row.visitor); }
        catch (error) {
          if (!/_LIMIT$/.test(error.code || '')) throw error;
          return view(await store.update(id, current => ({ ...current, phase: 'failed', errorCode: error.code })));
        }
      }
      if (row.remote.failed) row = await store.update(id, current => ({ ...current, remote: { ...current.remote, jobId: null, failed: false, terminal: false, idempotency: crypto.randomUUID() } }));
      await store.update(id, current => ({ ...current, phase: current.remote.fileId ? 'analyzing' : 'uploading', errorCode: null }));
      launch(id); return view(await store.read(id));
    },
    async edit(id, token, body) {
      await owner(id, token);
      const row = await store.update(id, current => {
        if (current.deleted) throw problem('NOT_FOUND', 404);
        if (current.phase !== 'ready' || body.revision !== current.revision) throw problem('REVISION_CONFLICT', 409);
        if (!Array.isArray(body.segments) || body.segments.length > 300) throw problem('INVALID_PASSAGES');
        const used = new Set(); let length = 0, lastEnd = 0;
        const edited = body.segments.map(part => {
          if (!part || !Array.isArray(part.sourceKeys) || !part.sourceKeys.length || typeof part.text !== 'string') throw problem('INVALID_PASSAGES');
          const originals = part.sourceKeys.map(key => { const found = current.machine.find(segment => segment.key === key); if (!found || used.has(key)) throw problem('INVALID_PASSAGES'); used.add(key); return found; });
          const start = Math.min(...originals.map(part => part.start)), end = Math.max(...originals.map(part => part.end));
          if (start < lastEnd - .1) throw problem('INVALID_PASSAGES'); lastEnd = end; length += part.text.length;
          return { key: originals[0].key, sourceKeys: originals.map(part => part.key), start, end, text: part.text };
        });
        if (length > 12000) throw problem('INVALID_PASSAGES');
        const comparable = parts => parts.map(({ key, sourceKeys, start, end, text }) => ({ key, sourceKeys, start, end, text }));
        return JSON.stringify(comparable(edited)) === JSON.stringify(comparable(current.edited)) ? current : { ...current, edited, revision: current.revision + 1, approvedAt: null, publication: null, readerTranslations: {} };
      });
      return view(row);
    },
    async approve(id, token, revision) {
      await owner(id, token);
      return view(await store.update(id, current => {
        if (current.deleted) throw problem('NOT_FOUND', 404);
        if (revision !== current.revision || current.phase !== 'ready') throw problem('REVISION_CONFLICT', 409);
        if (!current.edited.length || current.edited.some(part => !part.text.trim())) throw problem('INVALID_PASSAGES');
        return { ...current, approvedAt: new Date().toISOString() };
      }));
    },
    async remove(id, token) {
      await owner(id, token, true);
      await store.update(id, current => ({ id: current.id, ownerHash: current.ownerHash, createdAt: current.createdAt, deleted: true, phase: 'deleted', remoteDeletion: 'pending', remote: current.remote }));
      await store.removeVideo(id);
      if (!running.has(id) && !deleting.has(id)) {
        const work = cleanup(id).finally(() => deleting.delete(id)); deleting.set(id, work); work.catch(() => {});
      }
      return { localDeleted: true, remoteDeletion: 'pending' };
    },
    async deletion(id, token) { const row = await owner(id, token, true); if (!row.deleted) throw problem('NOT_FOUND', 404); return { localDeleted: true, remoteDeletion: row.remoteDeletion }; },
    // Trial site: everything older than maxAge is deleted here and at Sign-Speak, then purged.
    async sweep(maxAge, now = Date.now()) {
      for (const row of await store.list()) {
        const age = now - Date.parse(row.createdAt || row.deletedAt || 0);
        if (!row.deleted) {
          if (!(age > maxAge) || running.has(row.id)) continue;
          await store.update(row.id, current => ({ id: current.id, ownerHash: current.ownerHash, createdAt: current.createdAt, deleted: true, phase: 'deleted', remoteDeletion: 'pending', remote: current.remote }));
          await store.removeVideo(row.id);
        } else if (running.has(row.id) || deleting.has(row.id)) continue;
        const ok = await cleanup(row.id).catch(() => false);
        // Keep a failed remote deletion for the next sweep, at most one more day.
        if (ok || age > 2 * maxAge) await store.purge(row.id);
      }
    },
    async idle() { await Promise.allSettled([...running.values(), ...deleting.values()]); },
  };
}
