// Presses every button, menu and switch of every page, each on a freshly opened page, and follows every link.
// A control passes when something happens: another page, a request, or a change on the screen, without an error.
// Synthetic people and stories only. Needs a production build. Usage: node scripts/button-check.mjs [table.md]
import fs from 'node:fs';
import { chromium } from 'playwright';
import { origin, pagesOf, start, stop, visit } from './lib/synthetic-site.mjs';

const out = process.argv[2], only = process.env.ONLY?.split(','), WIDTH = Number(process.env.WIDTH || 1280);
const CONTROLS = 'button,summary,select,[role=tab],input[type=checkbox],input[type=radio]';
const rows = [], failures = [], links = new Map();

// The frame (menu, header, footer) is the same everywhere: it is pressed on one page signed out and on one signed in.
const collect = (withFrame, controls) => {
  const nameOf = element => (element.getAttribute('aria-label') || element.labels?.[0]?.textContent || element.textContent || element.title || '').replace(/\s+/g, ' ').trim().slice(0, 50);
  const seen = new Map(), modal = document.querySelector('dialog:modal'); // what is behind an open panel cannot be pressed, on purpose
  const list = [...document.querySelectorAll(controls)].map((element, index) => {
    const box = element.getBoundingClientRect(), name = nameOf(element) || element.tagName.toLowerCase(), key = `${element.tagName}${name}`;
    seen.set(key, (seen.get(key) || 0) + 1);
    return { index, name, tag: element.tagName.toLowerCase(), shown: box.width > 1 && box.height > 1 && element.checkVisibility({ visibilityProperty: true }), frame: !element.closest('#page') && !element.closest('dialog,[role=dialog]'), first: seen.get(key) === 1, inModal: !!modal?.contains(element),
      // Already on: pressing it again changes nothing, as it should.
      off: element.disabled || element.matches('[aria-pressed=true],[aria-selected=true],[aria-current],input[type=radio]:checked') && !element.closest('.actionbar') };
  }).filter(item => item.shown && item.first && !item.off && (withFrame || !item.frame) && !(modal && !item.inModal));
  return { list, links: [...document.querySelectorAll('a')].map(link => ({ href: link.getAttribute('href') || '', name: nameOf(link) })) };
};

async function open(browser, item) {
  const { context, page } = await visit(browser, item, WIDTH), errors = [];
  page.setDefaultTimeout(20_000); page.on('pageerror', error => errors.push(error.message)); page.on('dialog', dialog => { errors.dialog = true; dialog.accept().catch(() => {}); });
  // Accept and Decline exclude each other, and other copies of this page are open: the answer stays on this copy.
  await page.route(/\/api\/.*\/(accept|decline)$/, route => route.request().method() === 'POST' ? route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }) : route.continue());
  await page.goto(origin + item.url, { waitUntil: 'load' });
  await page.locator('main:not(.page-loading) h1, main h1').first().waitFor({ state: 'attached' });
  await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
  if (item.prepare) await item.prepare(page);
  await page.waitForTimeout(150);
  return { context, page, errors };
}

async function press(browser, item, control) {
  const { context, page, errors } = await open(browser, item);
  try {
    // By its name: a button pressed a moment ago, on another copy of the page, may have changed the order.
    const at = await page.evaluate(`(${collect})(true, ${JSON.stringify(CONTROLS)}).list.find(item => item.name.replace(/\\d+/g, '') === ${JSON.stringify(control.name.replace(/\d+/g, ''))} && item.tag === ${JSON.stringify(control.tag)})?.index`);
    if (at === undefined) return 'gone';
    const target = page.locator(CONTROLS).nth(at);
    const before = page.url(); let asked = 0, opened = false;
    page.on('request', () => { asked++; }); context.on('page', () => { opened = true; }); page.on('filechooser', () => { opened = true; });
    await page.evaluate(() => { window.__changes = 0; window.print = () => { window.__changes++; }; document.addEventListener('scroll', () => { window.__changes++; }, true); new MutationObserver(list => { window.__changes += list.length; }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true }); });
    if (control.tag === 'select') {
      const value = await target.evaluate(element => [...element.options].find(option => !option.selected && !option.disabled)?.value);
      if (value === undefined) return 'one choice only';
      await target.selectOption(value); await page.waitForTimeout(150);
      if (!await target.count()) return 'ok';
      return await target.inputValue() === value || asked || await page.evaluate(() => window.__changes) ? 'ok' : 'NOTHING HAPPENS';
    }
    const box = await target.evaluate(element => element.matches('input') ? element.checked : null);
    await target.click(); await page.waitForTimeout(350);
    if (errors.length) return `ERROR ${errors[0].slice(0, 120)}`;
    if (page.url() !== before || asked || opened || errors.dialog) return 'ok';
    if (box !== null && await target.evaluate(element => element.checked) !== box) return 'ok';
    return await page.evaluate(() => window.__changes > 0 || document.querySelector(':invalid:focus') !== null) ? 'ok' : 'NOTHING HAPPENS';
  } catch (error) { return `FAILED ${error.message.split('\n')[0].slice(0, 140)}`; }
  finally { await context.close(); }
}

const browser = await chromium.launch();
try {
  const site = await start(), pages = pagesOf(site).filter(item => !only || only.includes(item.name)), jobs = [];
  const frames = new Set(['home', 'home-signed-in']);
  for (const item of pages) {
    const { context, page } = await open(browser, item);
    const found = await page.evaluate(`(${collect})(${frames.has(item.name)}, ${JSON.stringify(CONTROLS)})`);
    await context.close();
    const row = { item, controls: found.list, links: found.links, results: [] }; rows.push(row);
    for (const link of found.links) { if (!link.href || link.href === '#') failures.push(`${item.name}: the link "${link.name}" goes nowhere`); else if (link.href.startsWith('/')) links.set(link.href.split('#')[0], item.name); }
    found.list.forEach((control, at) => jobs.push(async () => { row.results[at] = await press(browser, item, control); }));
  }
  await Promise.all(Array.from({ length: Number(process.env.MANY || 5) }, async () => { for (let job = jobs.shift(); job; job = jobs.shift()) await job(); }));
  for (const [href, from] of links) { const { status } = await fetch(origin + href, { headers: { accept: 'text/html' } }); if (status !== 200) failures.push(`${from}: the link ${href} answers ${status}`); }
  for (const row of rows) row.results.forEach((result, at) => { if (!/^(ok|one choice only)$/.test(result)) failures.push(`${row.item.name}: "${row.controls[at].name}" ${result}`); });
} finally { await browser.close(); await stop(); }

const total = rows.reduce((sum, row) => sum + row.controls.length, 0);
if (out) fs.writeFileSync(out, ['| Page | Address | Buttons and menus pressed | Links | Result |', '| --- | --- | --- | --- | --- |',
  ...rows.map(row => `| ${row.item.name} | \`${row.item.url.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, ':id')}\` | ${row.controls.map(control => control.name.replaceAll('|', '/')).join(' · ') || 'none'} | ${new Set(row.links.map(link => link.href)).size} | ${row.results.every(result => /^(ok|one choice only)$/.test(result)) ? 'checked' : 'see the list'} |`)].join('\n') + '\n');
for (const failure of failures) console.log(`FAIL ${failure}`);
console.log(`${total} buttons and menus on ${rows.length} pages, ${links.size} different links, ${failures.length} problems`);
process.exit(failures.length ? 1 : 0);
