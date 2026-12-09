// Outage drill: proves Discover still works when Supabase is unreachable.
// 1. Saves a copy of the public feed (from SOURCE's public /api/stories pages, plus 640 px
//    images) into an isolated snapshot directory.
// 2. Starts the production server (dist/) with a Supabase URL that does not resolve and
//    fake keys, so every database and storage call fails.
// 3. Opens /discover on a 390x844 phone in Playwright and measures how fast saved posts
//    appear, the slowest request, the health endpoint and console errors.
// Usage: npm run build && node scripts/outage-drill.mjs [source-origin] [--serve [port]]
// --serve keeps the server running (Ctrl+C to stop) so Lighthouse can measure the real
// public content locally without touching the live database.
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const serveIndex = args.indexOf('--serve');
const serveOnly = serveIndex >= 0;
const servePort = serveOnly && /^\d+$/.test(args[serveIndex + 1] || '') ? Number(args[serveIndex + 1]) : 0;
const source = (args.find(value => /^https?:/.test(value)) || 'https://story-bridge.onrender.com').replace(/\/$/, '');
const root = process.cwd();
const work = path.join(root, '_tmp', `outage-drill-${Date.now()}`);
const snapshotDir = path.join(work, 'snapshot');
fs.mkdirSync(path.join(snapshotDir, 'media'), { recursive: true });

const feedIndex = args.indexOf('--feed');
const feedFile = feedIndex >= 0 ? path.resolve(args[feedIndex + 1] || '') : '';
const posts = [];
let cursor = '';
// --feed <file> uses a local JSON list of posts (CI: no network, no live site needed).
if (feedFile) posts.push(...JSON.parse(fs.readFileSync(feedFile, 'utf8')));
for (let page = 0; page < 20 && !feedFile; page++) {
  const response = await fetch(`${source}/api/stories?limit=12${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, { signal: AbortSignal.timeout(90_000) });
  if (!response.ok) throw new Error(`Could not read ${source} feed (HTTP ${response.status}).`);
  posts.push(...await response.json());
  cursor = response.headers.get('x-next-cursor') || '';
  if (!cursor) break;
}
fs.writeFileSync(path.join(snapshotDir, 'feed.json'), JSON.stringify({ savedAt: new Date().toISOString(), posts }));
for (const post of posts) {
  const version = /[?&]v=([a-f0-9]{12})$/.exec(post.authorAvatarUrl || '')?.[1];
  if (version) try { fs.writeFileSync(path.join(snapshotDir, 'media', `avatar-${post.id}-${version}.webp`), Buffer.from(await (await fetch(`${source}${post.authorAvatarUrl}`, { signal: AbortSignal.timeout(30_000) })).arrayBuffer())); } catch {}
}
for (const image of posts.flatMap(post => post.images || [])) {
  const key = decodeURIComponent(image.url.split('/').pop());
  try { fs.writeFileSync(path.join(snapshotDir, 'media', `${key}-640.webp`), Buffer.from(await (await fetch(`${source}${image.url}?variant=640`, { signal: AbortSignal.timeout(30_000) })).arrayBuffer())); } catch {}
}

const port = servePort || await new Promise(resolve => { const probe = net.createServer().listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => resolve(port)); }); });
const env = {
  ...process.env, NODE_ENV: 'production', STORY_SKIP_DOTENV: '1', HOST: '127.0.0.1', PORT: String(port),
  STORY_BACKEND: 'supabase', STORY_AUTH_MODE: 'account', SUPABASE_BUCKET: 'story-bridge-audio',
  SUPABASE_URL: 'https://storybridgeoutagesim0001.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_outage_drill_fake_000000', SUPABASE_SECRET_KEY: 'sb_secret_outage_drill_fake_0000000000',
  STORY_SNAPSHOT_DIR: snapshotDir, STORY_DATA_DIR: path.join(work, 'data'), STORY_UPLOAD_DIR: path.join(work, 'uploads'),
};
const server = spawn(process.execPath, ['server/start.js'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
const origin = `http://127.0.0.1:${port}`;
for (let i = 0; i < 100; i++) { try { if ((await fetch(`${origin}/api/account/config`)).ok) break; } catch {} await new Promise(r => setTimeout(r, 100)); }

if (serveOnly) {
  console.log(`serving saved feed (${posts.length} posts) with an unreachable database at ${`http://127.0.0.1:${port}`}`);
  server.stdout.pipe(process.stdout); server.stderr.pipe(process.stderr);
  await new Promise(() => {});
}
const browser = await chromium.launch();
const result = { source, savedPosts: posts.length };
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [], timings = [];
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('requestfinished', async request => { const timing = request.timing(); timings.push({ url: request.url().replace(origin, ''), ms: Math.round(timing.responseEnd) }); });
  const started = Date.now();
  await page.goto(`${origin}/discover`, { waitUntil: 'commit' });
  await page.locator('.post:not(.skeleton)').first().waitFor({ timeout: 10_000 });
  result.postsVisibleMs = Date.now() - started;
  result.bannerVisible = await page.locator('.saved-feed-banner').isVisible();
  result.postsShown = await page.locator('.post:not(.skeleton)').count();
  await page.waitForTimeout(3000);
  result.slowestRequest = timings.sort((a, b) => b.ms - a.ms)[0];
  result.consoleErrors = errors;
  await page.screenshot({ path: path.join(root, 'docs', 'quality', 'launch', 'outage-drill-discover-mobile.png') });
  const startedHealth = Date.now();
  const health = await fetch(`${origin}/api/health`);
  result.health = { status: health.status, body: await health.json(), ms: Date.now() - startedHealth };
  const startedApi = Date.now();
  const api = await fetch(`${origin}/api/stories`);
  result.apiStories = { status: api.status, saved: api.headers.get('x-story-bridge-saved'), ms: Date.now() - startedApi };
} finally {
  await browser.close(); server.kill();
}
console.log(JSON.stringify(result, null, 2));
