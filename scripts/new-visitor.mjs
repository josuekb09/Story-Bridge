// "New visitor" check: a French-speaking phone user arrives on the home page, opens the
// stories, reads one in French and starts to share, counting taps. Read-only: it stops at
// the sign-in screen and never submits anything.
// Usage: node scripts/new-visitor.mjs [origin] [screenshotDir]
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const origin = (process.argv[2] || 'https://story-bridge.onrender.com').replace(/\/$/, '');
const shots = path.resolve(process.argv[3] || 'docs/screenshots/launch');
fs.mkdirSync(shots, { recursive: true });
const MAX_TAPS = 6;
let taps = 0;
const failures = [];
const timings = {};
const errors = [];
let translationDown = false;

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale: 'fr-FR', serviceWorkers: 'block' });
const page = await context.newPage();
page.on('console', message => { if (message.type() === 'error') errors.push({ text: message.text(), url: message.location()?.url || '' }); });
page.on('pageerror', error => errors.push({ text: `pageerror: ${error.message}`, url: '' }));
const tap = async locator => { taps++; await locator.tap(); };
const shot = name => page.screenshot({ path: path.join(shots, `${name}.png`) });

try {
  let started = Date.now();
  await page.goto(`${origin}/`, { waitUntil: 'commit', timeout: 90_000 });
  await page.locator('h1').first().waitFor({ timeout: 30_000 });
  timings.homeH1Ms = Date.now() - started;
  const lang = await page.evaluate(() => document.documentElement.lang);
  if (lang !== 'fr') failures.push(`interface language is "${lang}", expected "fr" from the browser`);
  await shot('01-home-fr-mobile');

  started = Date.now();
  if (!await page.locator('.home-intro').isVisible()) failures.push('the home page does not say what the site is');
  await tap(page.locator('.app-mobile-nav button').nth(1)); // Discover
  await page.locator('.post:not(.skeleton)').first().waitFor({ timeout: 30_000 });
  timings.discoverPostsMs = Date.now() - started;
  await shot('02-discover-fr-mobile');

  // First post whose "Read in" picker already defaults to French (the post itself is not French).
  const post = page.locator('.post:not(.skeleton)');
  const count = await post.count();
  let target = null;
  for (let index = 0; index < count; index++) {
    const candidate = post.nth(index);
    const select = candidate.locator('.read-in-language-select').first();
    if (await select.count() && await select.inputValue() === 'fr') { target = candidate; break; }
  }
  if (!target) failures.push('no post offers "Read in" French by default');
  else {
    await target.scrollIntoViewIfNeeded();
    started = Date.now();
    await tap(target.locator('.read-in-language-button').first());
    const output = target.locator('.read-in-language-output, .read-in-language-fallback');
    await output.first().waitFor({ timeout: 20_000 });
    timings.translationMs = Date.now() - started;
    // NEW_VISITOR_TRANSLATION_OPTIONAL=1 (CI): the translation service may be unreachable; the fallback must then show.
    if (!await target.locator('.read-in-language-output').isVisible()) { if (process.env.NEW_VISITOR_TRANSLATION_OPTIONAL === '1' && await target.locator('.read-in-language-fallback').isVisible()) { console.log('note: translation service unreachable; fallback shown'); translationDown = true; } else failures.push('translation to French failed'); }
    else if (!/automatique|machine/i.test(await target.locator('.post-translation-label').innerText())) failures.push('translation is not labelled as machine output');
    await target.screenshot({ path: path.join(shots, '03-read-in-french-mobile.png') });
  }

  await page.evaluate(() => window.scrollTo(0, 0));
  started = Date.now();
  await tap(page.locator('.app-mobile-nav .is-featured')); // Write
  await page.locator('.account-card h2').first().waitFor({ timeout: 20_000 });
  if (!/Bienvenue/.test(await page.locator('.account-card h2').first().innerText())) failures.push('sign-in screen is not in French');
  if (!await page.locator('input[type=email]').count()) console.log('note: email sign-in is not configured on this server');
  timings.signInMs = Date.now() - started;
  await shot('04-share-sign-in-mobile');

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (overflow > 1) failures.push(`horizontal overflow ${overflow}px`);
} catch (error) {
  failures.push(`step failed: ${error.message.split('\n')[0]}`);
  await shot('error-new-visitor').catch(() => {});
} finally {
  await browser.close();
}
if (taps >= MAX_TAPS) failures.push(`${taps} taps, expected fewer than ${MAX_TAPS}`);
// The browser itself reports a translation service that cannot be reached. That is the case the note
// above allows, so only those lines are left out, and only then.
const serious = errors.filter(({ text, url }) => !(translationDown && /translate\.googleapis\.com|\/api\/read-translate/.test(`${url} ${text}`)));
if (serious.length) failures.push(`console errors: ${serious.map(item => `${item.text} ${item.url}`).join(' | ').slice(0, 400)}`);
console.log(JSON.stringify({ origin, taps, timings, failures, screenshots: shots }, null, 2));
process.exit(failures.length ? 1 : 0);
