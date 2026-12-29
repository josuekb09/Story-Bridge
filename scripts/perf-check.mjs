// LCP, CLS and transferred bytes on a phone with slow 4G and a CPU four times slower, median of RUNS (3).
// Usage: node scripts/perf-check.mjs <origin> <out.json>   (serve a production build first: scripts/outage-drill.mjs --serve)
import fs from 'node:fs';
import { chromium } from 'playwright';

const origin = process.argv[2], out = process.argv[3], runs = Number(process.env.RUNS || 3);
const [story] = await fetch(`${origin}/api/stories?limit=1`).then(response => response.json());
const routes = { home: '/', discover: '/discover', story: `/stories/${story.id}`, cultures: '/cultures' };
const browser = await chromium.launch(), result = {};
async function measure(route) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const page = await context.newPage(), cdp = await context.newCDPSession(page), kb = {};
  await page.route(url => url.origin !== origin, item => item.abort());
  await cdp.send('Network.enable'); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6 * 1024 * 128, uploadThroughput: 750 * 128 });
  const types = {}; cdp.on('Network.responseReceived', event => { types[event.requestId] = event.type; });
  cdp.on('Network.loadingFinished', event => { const type = types[event.requestId] || 'Other'; kb[type] = (kb[type] || 0) + event.encodedDataLength / 1024; });
  await page.addInitScript(() => { window.__lcp = 0; window.__cls = 0; new PerformanceObserver(list => { for (const entry of list.getEntries()) { window.__lcp = entry.startTime; window.__what = entry.element?.className || entry.element?.tagName; } }).observe({ type: 'largest-contentful-paint', buffered: true }); new PerformanceObserver(list => { for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__cls += entry.value; }).observe({ type: 'layout-shift', buffered: true }); });
  await page.goto(origin + route, { waitUntil: 'networkidle', timeout: 60_000 }); await page.waitForTimeout(600);
  const seen = await page.evaluate(() => ({ lcpMs: Math.round(window.__lcp), cls: Number(window.__cls.toFixed(3)), lcpElement: String(window.__what) }));
  await context.close();
  return { ...seen, jsKB: Math.round(kb.Script || 0), cssKB: Math.round(kb.Stylesheet || 0), fontKB: Math.round(kb.Font || 0), imageKB: Math.round(kb.Image || 0) };
}
for (const [name, route] of Object.entries(routes)) {
  const all = []; for (let run = 0; run < runs; run++) all.push(await measure(route));
  all.sort((a, b) => a.lcpMs - b.lcpMs); result[name] = { ...all[Math.floor(all.length / 2)], cls: Math.max(...all.map(item => item.cls)) };
  console.log(name, JSON.stringify(result[name]));
}
await browser.close();
if (out) fs.writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
