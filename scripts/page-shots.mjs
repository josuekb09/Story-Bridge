// Pictures of every page at five widths, with synthetic people and stories. No network, no secret.
// Needs a production build. Usage: node scripts/page-shots.mjs <outDir> [width,width]
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { chromium } from 'playwright';
import { origin, pagesOf, start, stop, visit } from './lib/synthetic-site.mjs';

const out = path.resolve(process.argv[2] || '_tmp/page-shots'), widths = (process.argv[3] || '360,390,768,1024,1440').split(',').map(Number);
const only = process.env.ONLY?.split(','), MAX_HEIGHT = 3200;
fs.mkdirSync(out, { recursive: true });
const failures = [];
let browser;
async function shoot({ name, url, prepare, ...who }, width) {
  const { context, page } = await visit(browser, who, width);
  try {
    page.on('pageerror', error => failures.push(`${name} ${width}: ${error.message}`));
    await page.goto(origin + url, { waitUntil: 'networkidle' });
    if (prepare) await prepare(page).catch(error => failures.push(`${name} ${width}: ${error.message.split('\n')[0]}`));
    await page.waitForTimeout(250);
    const size = await page.evaluate(() => ({ height: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight), wide: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
    if (size.wide > 0) failures.push(`${name} ${width}: ${size.wide}px too wide`);
    // Lazy photos load when they come near the screen.
    for (let y = 0; y < Math.min(size.height, MAX_HEIGHT); y += 700) { await page.evaluate(top => window.scrollTo(0, top), y); await page.waitForTimeout(40); }
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(120);
    const png = await page.screenshot({ fullPage: size.height > page.viewportSize().height, ...(size.height > MAX_HEIGHT ? { clip: { x: 0, y: 0, width, height: MAX_HEIGHT } } : {}) });
    await sharp(png).webp({ quality: 40 }).toFile(path.join(out, `${name}-${width}.webp`));
    return `${name}\t${width}\t${size.height}`;
  } finally { await context.close(); }
}
const heights = [];
try {
  const PAGES = pagesOf(await start()).filter(item => !only || only.includes(item.name));
  browser = await chromium.launch();
  const left = widths.flatMap(width => PAGES.map(item => [item, width]));
  await Promise.all(Array.from({ length: 7 }, async () => { for (let job = left.shift(); job; job = left.shift()) heights.push(await shoot(...job).catch(error => { failures.push(`${job[0].name} ${job[1]}: ${error.message.split('\n')[0]}`); return ''; })); }));
  if (!only) fs.writeFileSync(path.join(out, 'heights.tsv'), `page\twidth\theight\n${heights.filter(Boolean).sort().join('\n')}\n`);
} catch (error) { failures.push(error.message); }
finally { await browser?.close(); stop(); }
console.log(`${heights.filter(Boolean).length} pictures in ${out}`); for (const failure of failures) console.log(`FAIL ${failure}`);
process.exit(failures.length ? 1 : 0);
