import express from 'express';
import multer from 'multer';
import { contentSecurityPolicy } from '../csp.js';
import { CONSENT_VERSION } from './service.js';
import { MAX_BYTES, MAX_SECONDS, problem } from './media.js';
import { createSignedReader, mountSignedReader } from './reader.js';

// exposure 'local' (default, scripts/iris5-dev.mjs): only this computer. 'public' is used only by the trial site
// (server/iris5/demo.js), which then gives each visitor's IP hash as `visitor` for its limits.
export function createSignedApp(service, { reader = createSignedReader({ store: service.store }), exposure = 'local', trial = null, visitor = () => undefined, app = express() } = {}) {
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer',
      'Permissions-Policy': 'camera=(self), microphone=(), geolocation=(), payment=()', 'Content-Security-Policy': contentSecurityPolicy({ authMode: 'legacy' }) });
    const origin = req.get('origin');
    if (exposure === 'public') {
      // Same site only. Compared by host: behind Render's proxies the scheme seen here is http.
      let host = null; try { host = origin ? new URL(origin).host : null; } catch { host = ''; }
      if (origin && host !== req.get('host')) return res.sendStatus(403);
      return next();
    }
    if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) || !/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.get('host') || '')) return res.sendStatus(403);
    if (origin && !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin)) return res.sendStatus(403);
    next();
  });
  app.use('/api/iris5', express.json({ limit: '64kb' }));
  const consent = (req, _res, next) => req.get('x-iris-consent') === CONSENT_VERSION ? next() : next(problem('CONSENT_REQUIRED', 400));
  const owner = (req, _res, next) => { req.owner = req.get('x-owner-token'); if (!/^[a-f0-9]{64}$/.test(req.owner || '')) return next(problem('OWNER_REQUIRED', 401)); next(); };
  const safe = fn => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_BYTES, files: 1, fields: 0, parts: 1 } }).single('video');
  const writes = new Map();
  const limit = (req, _res, next) => { const now = Date.now(); for (const [key, item] of writes) if (item.until < now) writes.delete(key); const item = writes.get(req.owner) || { until: now + 60000, count: 0 }; if (++item.count > 30) return next(problem('LOCAL_LIMIT', 429)); writes.set(req.owner, item); next(); };
  // Trial site: how many analyses are left (for this visitor today, and for the site), with the settings and every draft answer.
  const left = async req => trial ? { left: await service.store.left(visitor(req)) } : {};
  const withLeft = async (req, value) => ({ ...value, ...await left(req) });
  app.get('/api/iris5/config', safe(async (req, res) => res.json({ localOnly: exposure !== 'public', trial, translations: reader.translations === true, maxBytes: MAX_BYTES, maxSeconds: MAX_SECONDS, consentVersion: CONSENT_VERSION, ...await left(req) })));
  app.use('/api/iris5/drafts', owner);
  app.get('/api/iris5/drafts', safe(async (req, res) => res.json(await service.list(req.owner))));
  app.post('/api/iris5/drafts', limit, consent, upload, safe(async (req, res) => { if (!req.file) throw problem('VIDEO_FORMAT'); res.status(201).json(await withLeft(req, await service.create(req.owner, req.file.buffer))); }));
  app.get('/api/iris5/drafts/:id', safe(async (req, res) => res.json(await withLeft(req, await service.get(req.params.id, req.owner)))));
  app.get('/api/iris5/drafts/:id/video', safe(async (req, res) => { const row = await service.video(req.params.id, req.owner); res.type(row.video.mime).sendFile(service.store.videoPath(row.id)); }));
  app.post('/api/iris5/drafts/:id/analyze', limit, consent, safe(async (req, res) => { if (Object.keys(req.body || {}).length) throw problem('INVALID_INPUT'); res.status(202).json(await withLeft(req, await service.start(req.params.id, req.owner, visitor(req)))); }));
  app.patch('/api/iris5/drafts/:id', limit, safe(async (req, res) => res.json(await service.edit(req.params.id, req.owner, req.body))));
  app.post('/api/iris5/drafts/:id/approve', limit, safe(async (req, res) => res.json(await service.approve(req.params.id, req.owner, req.body.revision))));
  app.delete('/api/iris5/drafts/:id', limit, safe(async (req, res) => res.status(202).json(await service.remove(req.params.id, req.owner))));
  app.get('/api/iris5/drafts/:id/deletion', safe(async (req, res) => res.json(await service.deletion(req.params.id, req.owner))));
  mountSignedReader(app, { reader, store: service.store, owner, limit, safe });
  app.use('/api', (_req, res) => res.sendStatus(404));
  app.use((error, _req, res, _next) => {
    const code = error.code === 'LIMIT_FILE_SIZE' ? 'VIDEO_SIZE' : error instanceof multer.MulterError ? 'VIDEO_FORMAT' : /^[A-Z_]+$/.test(error.code || '') ? error.code : 'LOCAL_ERROR';
    res.status(code === 'VIDEO_SIZE' ? 413 : Number.isInteger(error.status) ? error.status : 400).json({ code });
  });
  return app;
}
