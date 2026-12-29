// The IRIS 5 trial site for judges: built page + IRIS 5 API, no account, no database, no social routes.
// Only scripts/iris5-demo.mjs uses it. Everything a visitor makes is deleted after 24 hours, here and at
// Sign-Speak, and the server erases its own data when it starts (its disk is assumed empty on restart).
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import net from 'node:net';
import express from 'express';
import compression from 'compression';
import { createSignedStore } from './store.js';
import { createSignedService } from './service.js';
import { createSignedReader } from './reader.js';
import { createSignedApp } from './app.js';
import { createSignedStoryAi } from '../ai/index.js';

export const DAY = 24 * 60 * 60 * 1000;
const whole = (value, fallback) => { const parsed = Number(value); return value !== undefined && value !== '' && Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback; };

export function demoSettings(env = {}) {
  return {
    visitorDaily: whole(env.IRIS5_VISITOR_DAILY, 3), daily: whole(env.IRIS5_DAILY, 20), total: whole(env.IRIS5_TOTAL, 80),
    drafts: whole(env.IRIS5_MAX_DRAFTS, 40), draftsPerOwner: 3, uploadsPerHour: 6, retentionHours: 24,
  };
}

// The visitor's address, for the limits. On Render every public request passes Cloudflare, which sets
// CF-Connecting-IP and refuses (403, error 1000) a public request that already carries it; X-Forwarded-For
// is appended to, so its entries can be forged. Render sets RENDER=true at runtime. Anywhere else no header
// is believed: the connection's own address is used. https://render.com/articles/host-pocketbase-on-render
export function clientAddress(env = {}) {
  const socket = req => String(req.socket?.remoteAddress || 'unknown').replace(/^::ffff:/, '');
  if (env.RENDER !== 'true') return socket;
  return req => {
    const value = String(req.get('cf-connecting-ip') || '').trim();
    return net.isIP(value) ? value.toLowerCase() : `socket:${socket(req)}`;
  };
}

export function createDemo({ env = process.env, dist, dataDir, run, commit = 'unknown', now = Date.now, sleep } = {}) {
  const settings = demoSettings(env);
  const key = String(env.SIGN_SPEAK_API_KEY || '').trim();
  // Tests inject a fake provider in code; the launcher never does. Without a key, analysis is simply unavailable.
  const provider = Boolean(run) || key.startsWith('s8k_sk_');
  run ||= createSignedStoryAi({ key });
  const store = createSignedStore({ data: path.join(dataDir, 'data'), videos: path.join(dataDir, 'videos'), limits: settings });
  const service = createSignedService({ store, run, deleteRemoteAfterAnalysis: true, analysis: provider, ...(sleep ? { sleep } : {}) });
  const reader = createSignedReader({ store }); // reader translations stay off on the trial site
  const salt = crypto.randomBytes(32);
  const address = clientAddress(env);
  const visitor = req => crypto.createHash('sha256').update(salt).update(address(req)).digest('hex').slice(0, 32);
  const app = express();
  // Compressed page code, styles and data (never video or images): the reader opens faster on a phone.
  app.use(compression({ threshold: 1024, filter: (req, res) => !/^(image|audio|video|font)\//.test(String(res.getHeader('Content-Type') || '')) && compression.filter(req, res) }));
  app.use((_req, res, next) => { res.set('X-Robots-Tag', 'noindex, nofollow'); next(); });
  app.get('/robots.txt', (_req, res) => res.type('text/plain').set('Cache-Control', 'no-store').send('User-agent: *\nDisallow: /\n'));
  app.get('/healthz', (_req, res) => res.set('Cache-Control', 'no-store').json({ ok: true, commit, analysis: provider ? 'available' : 'no_key' }));
  // 512 MB of memory: at most three uploads (10 MB each, held in memory) at once, and a few per visitor an hour.
  let uploading = 0; const recent = new Map();
  app.post('/api/iris5/drafts', (req, res, next) => {
    const hour = now() - 3600_000, who = visitor(req), times = (recent.get(who) || []).filter(time => time > hour);
    if (times.length >= settings.uploadsPerHour) return res.status(429).set('Cache-Control', 'no-store').json({ code: 'LOCAL_LIMIT' });
    if (uploading >= 3) return res.status(503).set('Cache-Control', 'no-store').json({ code: 'BUSY' });
    times.push(now()); recent.set(who, times); uploading++;
    let done = false; res.on('close', () => { if (!done) { done = true; uploading--; } });
    next();
  });
  const trial = { retentionHours: settings.retentionHours, analysis: provider, limits: { visitorDaily: settings.visitorDaily, daily: settings.daily, total: settings.total } };
  createSignedApp(service, { reader, exposure: 'public', trial, visitor, app });

  // The built IRIS 5 page (iris5.html): Story Bridge's own screens are not even in its code. Every other address leads to the start page.
  let html;
  const page = async (_req, res) => {
    try { html ||= (await fs.readFile(path.join(dist, 'iris5.html'), 'utf8')).replace('<head>', '<head>\n    <meta name="robots" content="noindex, nofollow" />'); }
    catch { return res.status(503).json({ code: 'BUILD_MISSING' }); }
    res.set('Cache-Control', 'no-cache').type('html').send(html);
  };
  app.use('/assets', express.static(path.join(dist, 'assets'), { index: false, immutable: true, maxAge: '365d' }), (_req, res) => res.sendStatus(404));
  app.get('/manifest.webmanifest', (_req, res, next) => res.sendFile(path.join(dist, 'manifest.webmanifest'), error => error && next()));
  app.get(/^\/iris5(?:\/start|\/example|\/read\/[a-f0-9-]{36}(?:\/[a-f0-9-]{36})?)?\/?$/, page);
  app.use((req, res) => req.method === 'GET' || req.method === 'HEAD' ? res.redirect(302, '/iris5/start') : res.sendStatus(404));

  // Sign-Speak keeps no name for files, so input files older than a day on this key are deleted too:
  // this catches files whose record a restart erased. Use a key for the trial site only.
  async function sweepRemote() {
    let after;
    for (let page = 0; page < 5; page++) {
      const list = await run('files', { after });
      const rows = Array.isArray(list?.data) ? list.data : [];
      for (const file of rows) {
        const created = Number(file.created_at) < 1e12 ? Number(file.created_at) * 1000 : Number(file.created_at);
        if (file.purpose === 'input' && Number.isFinite(created) && now() - created > DAY) await run('remove', { id: file.id }).catch(() => {});
      }
      if (!list?.has_more || !rows.length) break;
      after = list.last_id || rows.at(-1).id;
    }
  }
  async function sweep() {
    await service.sweep(DAY, now());
    if (provider) await sweepRemote().catch(() => {});
  }
  let timer;
  return {
    app, service, store, settings, sweep, sweepRemote,
    // Erase what a previous run left here (asking Sign-Speak to delete its copies first), then sweep every hour.
    async start({ every = 3600_000 } = {}) {
      await service.sweep(-1, now());
      await fs.unlink(path.join(dataDir, 'data', 'budget.json')).catch(() => {});
      await sweep();
      timer = setInterval(() => { sweep().catch(() => {}); }, every); timer.unref();
    },
    async close() { clearInterval(timer); await service.idle(); },
  };
}
