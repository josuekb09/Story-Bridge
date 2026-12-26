// Read-only smoke test of a deployed Story Bridge. Visits public routes on desktop
// (1440×900) and phones (390×844 and 360×740), fails on HTTP errors, page errors, console errors or
// horizontal overflow, and saves screenshots. Never signs in and never writes data.
// Usage: node scripts/live-smoke.mjs [origin] [screenshotDir]
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const origin = (process.argv[2] || 'https://story-bridge.onrender.com').replace(/\/$/, '');
const shots = process.argv[3] ? path.resolve(process.argv[3]) : '';
if (shots) fs.mkdirSync(shots, { recursive: true });
const failures = [], report = [];
const fail = message => { failures.push(message); console.log(`FAIL ${message}`); };

const health = await fetch(`${origin}/api/health`, { signal: AbortSignal.timeout(90_000) }).then(async response => ({ status: response.status, body: await response.json().catch(() => null) })).catch(error => ({ status: 0, body: String(error) }));
report.push({ check: 'health', ...health });
// SMOKE_SAVED_FEED=1: the CI rig has no database on purpose, so only the app must be up.
const savedFeedRig = process.env.SMOKE_SAVED_FEED === '1';
if (savedFeedRig ? health.body?.app !== 'ok' : (health.status !== 200 || health.body?.db !== 'ok')) fail(`/api/health is ${health.status} ${JSON.stringify(health.body)}`);
const list = await fetch(`${origin}/api/stories?limit=1`, { signal: AbortSignal.timeout(60_000) }).then(response => response.json()).catch(() => []);
const storyId = Array.isArray(list) && list[0]?.id;
if (!storyId) fail('No public story in /api/stories');
for (const [route, type] of [['/sitemap.xml', /xml/], ['/robots.txt', /text\/plain/], ['/manifest.webmanifest', /manifest|json/]]) {
  const response = await fetch(`${origin}${route}`).catch(() => null);
  if (!response?.ok || !type.test(response.headers.get('content-type') || '')) fail(`${route} returned ${response?.status} ${response?.headers.get('content-type')}`);
}

const routes = [
  ['home', '/', 'h1'], ['discover', '/discover', '.post:not(.skeleton)'], ['story', storyId ? `/stories/${storyId}` : '/discover', 'h1'],
  ['cultures', '/cultures', 'h1'], ['culture', '/cultures/za-zulu-beadwork', 'h1'], ['search', '/search?q=zulu', 'h1'],
  ['objects', '/objects', 'h1'], ['guidelines', '/guidelines', 'h1'], ['privacy', '/privacy', 'h1'], ['terms', '/terms', 'h1'],
  ['about', '/about', 'h1'], ['ai', '/ai', 'h1'], ['try', '/try', 'h1'], ['start', '/start', 'h1'],
  ['share-signed-out', '/share', 'h1'], ['not-found', '/this-page-does-not-exist', 'h1'],
];
const browser = await chromium.launch();
for (const [device, viewport] of [['desktop', { width: 1440, height: 900 }], ['mobile', { width: 390, height: 844 }], ['small', { width: 360, height: 740 }]]) {
  const phone = device !== 'desktop';
  const context = await browser.newContext({ viewport, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1, serviceWorkers: 'block' });
  for (const [name, route, ready] of routes) {
    const page = await context.newPage();
    const errors = [];
    // The not-found page answers HTTP 404 on purpose; Chrome reports that status for the document itself.
    page.on('console', message => { if (message.type() === 'error' && !(name === 'not-found' && /status of 404/.test(message.text()) && message.location()?.url?.endsWith(route))) errors.push(message.text()); });
    page.on('pageerror', error => errors.push(`pageerror: ${error.message}`));
    const started = Date.now();
    let status = 0;
    try {
      const response = await page.goto(`${origin}${route}`, { waitUntil: 'domcontentloaded', timeout: 90_000 });
      status = response?.status() || 0;
      await page.locator(ready).first().waitFor({ timeout: 20_000 });
      await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
    } catch (error) { errors.push(`not ready: ${error.message.split('\n')[0]}`); }
    const readyMs = Date.now() - started;
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth).catch(() => 0);
    const loadingPhotos = await page.getByText('Loading photo', { exact: false }).count().catch(() => 0);
    const expectedStatus = name === 'not-found' ? [200, 404] : [200];
    if (!expectedStatus.includes(status)) fail(`${device} ${route} HTTP ${status}`);
    if (errors.length) fail(`${device} ${route}: ${errors.slice(0, 3).join(' | ')}`);
    if (overflow > 1) fail(`${device} ${route}: page is ${overflow}px wider than the viewport`);
    if (shots) await page.screenshot({ path: path.join(shots, `${device}-${name}.png`) }).catch(() => {});
    report.push({ device, route, status, readyMs, overflow, loadingPhotos, errors: errors.length });
    await page.close();
  }
  await context.close();
}
await browser.close();
console.log(JSON.stringify({ origin, failures, report }, null, 2));
process.exit(failures.length ? 1 : 0);
