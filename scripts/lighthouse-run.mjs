// Runs mobile Lighthouse (default throttling: slow 4G, 4x CPU) on key public routes and
// writes a compact summary. Usage: node scripts/lighthouse-run.mjs <origin> <outDir> [label]
import { execFileSync } from 'node:child_process';
import { globSync } from 'node:fs';
import fs from 'node:fs';
import path from 'node:path';

const origin = (process.argv[2] || 'https://story-bridge.onrender.com').replace(/\/$/, '');
const outDir = path.resolve(process.argv[3] || '_tmp/lighthouse');
fs.mkdirSync(outDir, { recursive: true });
let storyPath = '/stories/unknown';
try {
  const response = await fetch(`${origin}/api/stories?limit=1`, { signal: AbortSignal.timeout(90_000) });
  const body = await response.json();
  const list = Array.isArray(body) ? body : body.items || [];
  if (list[0]?.id) storyPath = `/stories/${list[0].id}`;
} catch {}
const routes = { home: '/', discover: '/discover', story: storyPath, cultures: '/cultures' };
const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
// Lighthouse is not a project dependency: install it once with `npx lighthouse@13.6.0 --version`.
const lighthouseCli = process.env.LIGHTHOUSE_CLI || globSync('_npm-cache/_npx/*/node_modules/lighthouse/cli/index.js')[0];
if (!lighthouseCli) throw new Error('Lighthouse CLI not found; set LIGHTHOUSE_CLI.');
const summary = {};
for (const [name, route] of Object.entries(routes)) {
  // Warm the server so Render cold starts do not dominate the measurement.
  await fetch(`${origin}${route}`, { signal: AbortSignal.timeout(90_000) }).catch(() => {});
  const file = path.join(outDir, `${name}-mobile.json`);
  try {
    execFileSync(process.execPath, [lighthouseCli, `${origin}${route}`, '--quiet', '--output=json', `--output-path=${file}`, '--only-categories=performance,accessibility,best-practices,seo', `--chrome-path=${chrome}`, '--chrome-flags=--headless=new --no-sandbox'], { stdio: 'inherit' });
  } catch { summary[name] = { error: 'lighthouse failed' }; continue; }
  const report = JSON.parse(fs.readFileSync(file, 'utf8'));
  const a = report.audits;
  const bytes = type => (a['resource-summary']?.details?.items || []).find(item => item.resourceType === type)?.transferSize || 0;
  summary[name] = {
    route,
    performance: Math.round(report.categories.performance.score * 100),
    accessibility: Math.round(report.categories.accessibility.score * 100),
    bestPractices: Math.round(report.categories['best-practices'].score * 100),
    seo: Math.round(report.categories.seo.score * 100),
    lcpMs: Math.round(a['largest-contentful-paint'].numericValue),
    tbtMs: Math.round(a['total-blocking-time'].numericValue),
    cls: Number(a['cumulative-layout-shift'].numericValue.toFixed(3)),
    fcpMs: Math.round(a['first-contentful-paint'].numericValue),
    jsKB: Math.round(bytes('script') / 1024),
    cssKB: Math.round(bytes('stylesheet') / 1024),
    imageKB: Math.round(bytes('image') / 1024),
    fontKB: Math.round(bytes('font') / 1024),
    totalKB: Math.round(bytes('total') / 1024),
  };
}
fs.writeFileSync(path.join(outDir, 'summary.json'), JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
