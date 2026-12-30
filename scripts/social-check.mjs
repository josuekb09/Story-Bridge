// What a person can do on the site, in a real browser: every page at ten widths, then the feed, the
// reactions, the comments, saving and signing in. Synthetic people and stories, no network, no secret.
// Needs a production build. Usage: node scripts/social-check.mjs [layout|flows]
import { chromium } from 'playwright';
import { call, origin, pagesOf, start, stop, visit } from './lib/synthetic-site.mjs';

const WIDTHS = (process.env.WIDTHS || '320,360,390,414,640,768,1024,1280,1440,1920').split(',').map(Number); // 640 is 1280 at 200% zoom
const part = process.argv[2] || '', only = process.env.ONLY?.split(',');
const failures = []; let passed = 0;
const check = (ok, what) => { if (ok) { passed++; console.log(`PASS ${what}`); } else { failures.push(what); console.log(`FAIL ${what}`); } };
const run = async (jobs, work, many = Number(process.env.MANY || 7)) => { const left = [...jobs]; await Promise.all(Array.from({ length: many }, async () => { for (let job = left.shift(); job; job = left.shift()) await work(job); })); };

// Runs in the page. Answers a list of what is wrong with it.
function inspect() {
  const wrong = [], width = document.documentElement.clientWidth, seen = new Set();
  const name = element => `${element.tagName.toLowerCase()}${element.className && typeof element.className === 'string' ? `.${element.className.split(' ')[0]}` : ''} "${(element.textContent || element.getAttribute('aria-label') || '').trim().slice(0, 30)}"`;
  const add = (kind, element) => { const text = `${kind}: ${name(element)}`; if (!seen.has(text)) { seen.add(text); wrong.push(text); } };
  const shown = element => { const box = element.getBoundingClientRect(), style = getComputedStyle(element); return box.width > 1 && box.height > 1 && style.visibility !== 'hidden' && !element.closest('[inert]') && !(style.clipPath || '').startsWith('inset(50'); };
  if (document.documentElement.scrollWidth > width) wrong.push(`the page scrolls sideways by ${document.documentElement.scrollWidth - width}px`);
  for (const element of document.querySelectorAll('body *')) {
    if (!shown(element) || element.closest('svg') && element.tagName !== 'svg') continue;
    const box = element.getBoundingClientRect(), style = getComputedStyle(element);
    const scroller = (() => { for (let up = element.parentElement; up; up = up.parentElement) if (/auto|scroll/.test(getComputedStyle(up).overflowX) && up.scrollWidth > up.clientWidth) return true; return false; })();
    if (!scroller && style.position !== 'fixed' && (box.right > width + 1 || box.left < -1)) add('outside the page', element);
    if (['hidden', 'clip'].includes(style.overflowX) && element.scrollWidth > element.clientWidth + 1 && element.childElementCount === 0 && element.textContent.trim() && !element.closest('[aria-hidden]')) add('cut-off text', element);
    const control = element.matches('button,select,textarea,summary,input:not([type=checkbox],[type=radio],[type=range],[type=hidden]),nav a,.primary,.secondary,.chips a,[role=tab]');
    if (control && (box.height < 43.5 || box.width < 43.5)) add(`smaller than 44px (${Math.round(box.width)}x${Math.round(box.height)})`, element);
    if (element.matches('input[type=checkbox],input[type=radio]') && (element.closest('label')?.getBoundingClientRect().height || 0) < 43.5) add('smaller than 44px', element.closest('label') || element);
    if (element.tagName === 'IMG' && element.complete && element.naturalWidth && ['fill', 'none'].includes(style.objectFit) && Math.abs(box.width / box.height - element.naturalWidth / element.naturalHeight) > .03) add('stretched photo', element);
  }
  for (const image of document.images) if (!image.hasAttribute('alt')) add('no alt', image);
  for (const control of document.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea,summary')) {
    if (!shown(control)) continue;
    const label = control.getAttribute('aria-label') || control.getAttribute('aria-labelledby') && document.getElementById(control.getAttribute('aria-labelledby'))?.textContent || control.labels?.[0]?.textContent || control.textContent || control.querySelector('img')?.alt;
    if (!label?.trim()) add('no name', control);
  }
  const ids = [...document.querySelectorAll('[id]')].map(element => element.id), twice = ids.filter((id, at) => ids.indexOf(id) !== at);
  if (twice.length) wrong.push(`the same id twice: ${[...new Set(twice)].join(', ')}`);
  if (document.querySelectorAll('main').length !== 1) wrong.push(`${document.querySelectorAll('main').length} main regions`);
  if ([...document.querySelectorAll('h1')].filter(element => element.offsetParent !== null || element.className.includes('hidden')).length !== 1) wrong.push('not one h1');
  return wrong;
}

async function layout(browser, site) {
  const pages = pagesOf(site).filter(item => !only || only.includes(item.name));
  const jobs = WIDTHS.flatMap(width => pages.map(item => ({ item, width })));
  // The long words of other languages, on the smallest phone and in the side bar.
  if (!only) for (const language of ['fr', 'ar', 'am', 'mg', 'om', 'zu', 'yo', 'wo', 'ln', 'ha']) for (const width of [320, 1024].filter(value => WIDTHS.includes(value))) jobs.push({ item: { name: `home in ${language}`, url: '/', language }, width }, { item: { name: `story in ${language}`, url: `/stories/${site.ids[0]}`, language, user: 'reader-one' }, width });
  const wrong = new Map(), errors = [];
  await run(jobs, async ({ item, width }) => {
    const { context, page } = await visit(browser, item, width);
    page.on('pageerror', error => errors.push(`${item.name}: ${error.message}`));
    try {
      await page.goto(origin + item.url, { waitUntil: 'networkidle' });
      // On a busy computer the network can be quiet before the page is drawn. A page that never gets there is measured as it is.
      await page.waitForFunction(() => !document.querySelector('.page-loading,.skeleton') && document.querySelector('main h1'), null, { timeout: 15_000 }).catch(() => {});
      if (item.prepare) await item.prepare(page);
      await page.evaluate(() => document.fonts.ready);
      for (const problem of await page.evaluate(inspect)) { const key = `${item.name}: ${problem}`; wrong.set(key, [...(wrong.get(key) || []), width]); }
    } catch (error) { wrong.set(`${item.name}: ${error.message.split('\n')[0]}`, [width]); }
    finally { await context.close(); }
  });
  // The same problem on many pages is one line.
  const grouped = new Map(); for (const [key, at] of wrong) { const [where, ...rest] = key.split(': '), problem = rest.join(': '); const entry = grouped.get(problem) || { where: [], at: new Set() }; entry.where.push(where); at.forEach(width => entry.at.add(width)); grouped.set(problem, entry); }
  for (const [problem, { where, at }] of grouped) check(false, `${problem}, on ${where.length > 4 ? `${where.slice(0, 3).join(', ')} and ${where.length - 3} more` : where.join(', ')} [${[...at].sort((a, b) => a - b).join(', ')}]`);
  for (const error of new Set(errors)) check(false, error);
  if (!wrong.size && !errors.length) check(true, `${jobs.length} pages: no sideways scroll, nothing cut off, 44px targets, names, alt texts, one h1`);
}

async function flows(browser, site) {
  const [first] = site.ids, title = 'Synthetic story with a wide photo';
  const as = async (options, width, work) => { const { context, page } = await visit(browser, options, width); try { await work(page, context); } catch (error) { check(false, `${work.name || 'flow'} at ${width}: ${error.message.split('\n')[0]}`); } finally { await context.close(); } };
  const card = page => page.locator('.post:not(.skeleton)').filter({ hasText: title });
  const at = page => page.evaluate(() => location.pathname);

  await run([
    // A story opened from a link that somebody sent: one press goes to the feed, and one leaves the site.
    ...[{}, { user: 'reader-one' }].map(who => () => as(who, 390, async function sharedLink(page) {
      const label = who.user ? 'signed in' : 'signed out';
      await page.goto(`${origin}/api/account/config`); await page.goto(`${origin}/stories/${first}`, { waitUntil: 'networkidle' });
      await page.goBack({ waitUntil: 'load' }); check(await at(page) === '/api/account/config', `a shared story, ${label}: the Back button of the browser leaves at once`);
      await page.goto(`${origin}/stories/${first}`, { waitUntil: 'networkidle' }); await page.locator('button.back').click(); await page.locator('.composer').waitFor();
      check(await at(page) === '/', `a shared story, ${label}: Back leads to the feed`);
    })),
    // Signed out: asked to sign in, with the right words, and free to leave.
    () => as({}, 390, async function signedOut(page) {
      await page.goto(`${origin}/`, { waitUntil: 'networkidle' });
      await page.keyboard.press('Tab');
      check(await page.evaluate(() => document.activeElement?.classList.contains('skip-link')), '"Skip to content" is the first thing the Tab key reaches');
      await page.keyboard.press('Enter');
      check(await page.evaluate(() => document.activeElement?.id === 'page'), 'it moves the focus to the page');
      for (const [button, words] of [['.action-like', /react/i], ['[data-action="comment"]', null]]) {
        await card(page).locator(button).click();
        if (!words) {
          await page.locator('.comments-panel .messages-text').nth(1).waitFor().catch(() => {}); check(await page.locator('.comments-panel .messages-text').count() >= 2, 'the comments and the reply can be read without an account');
          await page.locator('.comments-panel').getByRole('button', { name: 'Sign in to comment' }).click();
        }
        await page.locator('.account-card').waitFor();
        const reason = await page.locator('.signin-reason').innerText();
        check(words ? words.test(reason) : /comment/i.test(reason) && !/react/i.test(reason), `the sign-in page says why: "${reason}"`);
        await page.goBack(); await card(page).waitFor();
        check(await page.locator('.account-card').count() === 0, `Back leaves the sign-in page (${words ? 'like' : 'comment'})`);
        if (!words) continue;
        await card(page).locator(button).click(); await page.locator('.account-card').waitFor();
        await page.locator('.app-mobile-nav').getByRole('button', { name: 'Discover' }).click();
        await page.getByRole('heading', { level: 1, name: 'Discover' }).waitFor();
        check(await page.locator('.account-card').count() === 0 && await at(page) === '/discover', 'Discover leaves the sign-in page');
        await page.goto(`${origin}/`, { waitUntil: 'networkidle' });
      }
      await page.goto(`${origin}/stories/${first}`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Sign in to comment' }).click(); await page.locator('.account-card').waitFor();
      check(/comment/i.test(await page.locator('.signin-reason').innerText()), 'the same words from the page of a story');
    }),
    // The home page of a visitor: a small photo with the name of the site's idea, then the stories. A member has the stories only.
    ...[[360, 640], [390, 844], [1440, 900]].flatMap(([width, height]) => ['en', 'fr', 'sw'].map(language => () => as({ language }, width, async function hero(page) {
      await page.setViewportSize({ width, height }); await page.goto(`${origin}/`, { waitUntil: 'networkidle' });
      const box = await page.locator('.home-hero').evaluate(item => ({ height: item.offsetHeight, loaded: item.querySelector('img').naturalWidth, languages: item.querySelectorAll('.home-languages li').length, links: item.querySelectorAll('.home-hero-credit a').length, buttons: item.querySelectorAll('.home-actions>*').length }));
      check(box.height <= (width < 768 ? height * .6 : 520) && box.loaded > 0 && box.languages > 30 && box.links === 2 && box.buttons === 2, `the hero is small and complete at ${width}x${height} in ${language}: ${JSON.stringify(box)}`);
    }))),
    () => as({ user: 'reader-one' }, 390, async function memberHome(page) {
      let seen = false; await page.exposeFunction('sawHero', () => { seen = true; });
      await page.addInitScript(() => new MutationObserver(() => { if (document.querySelector('.home-hero')) window.sawHero(); }).observe(document, { childList: true, subtree: true }));
      await page.goto(`${origin}/`, { waitUntil: 'networkidle' }); await card(page).waitFor();
      check(!seen, 'a member goes straight to the stories: the hero never shows, not even for a moment');
      const frames = await page.locator('.post-photo .post-image-frame').evaluateAll(all => all.map(item => [Math.round(item.offsetWidth / item.offsetHeight * 100), getComputedStyle(item.querySelector('img')).objectFit, item.querySelector('img').alt !== '' && item.querySelector('img').hasAttribute('width')].join()));
      check(frames.length > 0 && frames.every(frame => frame === '133,cover,true'), `every photo of the feed fills a 4:3 window: ${frames.join(' ')}`);
      await page.locator('.post-photo').first().click(); const whole = page.locator('.story-detail-post-image img').first(); await whole.waitFor();
      check(await whole.evaluate(item => getComputedStyle(item).objectFit) === 'contain', 'a tap on it opens the story with the whole photo');
    }),
    // The feed.
    () => as({}, 390, async function feed(page) {
      await page.goto(`${origin}/discover`, { waitUntil: 'networkidle' });
      const cards = await page.locator('.post:not(.skeleton)').evaluateAll(all => all.map(item => ({ height: item.offsetHeight, buttons: [...item.querySelectorAll('.actionbar .action')].map(button => button.getAttribute('aria-label') || button.textContent) })));
      check(cards.length === 4 && cards.every(item => item.height < 900), `cards are compact: ${cards.map(item => item.height).join(', ')} px`);
      check(cards.every(item => ['Like', 'Comment', 'Share', 'Save'].every(word => item.buttons.some(text => text.includes(word)))), 'each card has Like, Comment, Share and Save');
      const order = await card(page).evaluate(item => ['.post-text', '.post-more', '.read-in-language', '.post-photo', '.actionbar'].map(name => Math.round(item.querySelector(name).getBoundingClientRect().top)));
      check(order.every((top, index) => !index || top > order[index - 1]), '"See more" comes right after the text, before the translation');
      check(!(await page.content()).includes('SHA-256') && await page.locator('code').count() === 0, 'no fingerprint in the feed');
      await card(page).locator('.post-more').click(); check(await card(page).locator('.post-text.is-clamped').count() === 0, '"See more" opens the whole text');
    }),
    // Reactions of a signed-in person, with the pointer, the keyboard and a failing network.
    () => as({ user: 'reader-one', motion: 'no-preference' }, 1440, async function reactions(page) {
      await page.goto(`${origin}/`, { waitUntil: 'networkidle' });
      const other = page.locator('.post:not(.skeleton)').filter({ hasText: 'Synthetic story with four photos' }), like = other.locator('.action-like');
      check(await like.getAttribute('aria-pressed') === 'false', 'a story not liked yet');
      await page.route('**/reactions/like', async route => { await new Promise(resolve => setTimeout(resolve, 700)); await route.continue(); });
      await like.click(); const early = await like.getAttribute('aria-pressed');
      check(early === 'true' && /1/.test(await like.innerText()), 'the like shows at once, before the server answers');
      const notice = page.locator('.reactions-notice'); if (await notice.isVisible().catch(() => false)) await notice.getByRole('button').first().click();
      await page.waitForTimeout(1200); await page.unroute('**/reactions/like');
      await page.route('**/reactions/like', route => route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }));
      await like.click(); await other.locator('.reactions-error').waitFor();
      check(await like.getAttribute('aria-pressed') === 'true' && /1/.test(await like.innerText()), 'a failure puts the like back and says so'); await page.unroute('**/reactions/like');
      await like.click(); await page.waitForTimeout(500); check(await like.getAttribute('aria-pressed') === 'false', 'a like can be taken back');
      await page.mouse.move(5, 500); await page.waitForTimeout(600); const opener = other.locator('.actionbar button[aria-expanded]').first(); await opener.focus(); await page.keyboard.press('Enter');
      const menu = other.locator('.reactions-menu'); await menu.waitFor(); check(await menu.locator('button').count() >= 3, 'the menu of reactions opens with the keyboard');
      await page.keyboard.press('Escape'); check(await menu.count() === 0 && await opener.evaluate(item => item === document.activeElement), 'Escape closes it and the focus stays');
    }),
    // Comments in the panel.
    () => as({ user: 'reader-one' }, 390, async function comments(page) {
      await page.goto(`${origin}/`, { waitUntil: 'networkidle' });
      const opener = card(page).locator('[data-action="comment"]'), count = () => opener.innerText().then(text => Number(text.match(/\d+/)?.[0] || 0));
      check(await count() === 2, 'the card counts the comment and its reply');
      await opener.click(); const panel = page.locator('.comments-panel[open]'); await panel.waitFor();
      check(await panel.evaluate(item => item.matches(':modal') && item.contains(document.activeElement)), 'the panel holds the focus');
      const box = await panel.boundingBox(); check(box.width === 390 && Math.abs(box.y + box.height - page.viewportSize().height) < 2, 'on a phone it is a sheet from the bottom');
      const field = panel.locator('.messages-form textarea'); await field.fill('x'.repeat(600)); check((await panel.locator('.messages-form').innerText()).match(/\d/), 'the length is counted');
      await field.fill('A second synthetic comment.'); await panel.locator('.messages-form button').click();
      await panel.locator('.messages-text', { hasText: 'A second synthetic comment.' }).waitFor();
      await page.keyboard.press('Escape'); await page.waitForTimeout(200);
      check(await panel.count() === 0 && await opener.evaluate(item => item === document.activeElement), 'Escape closes the panel and the focus goes back to the button');
      const now = await count(); check(now === 3, `the number on the card followed (${now})`);
    }),
    () => as({ user: 'reader-one' }, 1280, async function sidePanel(page) {
      await page.goto(`${origin}/`, { waitUntil: 'networkidle' });
      await page.locator('.post:not(.skeleton)').filter({ hasText: 'without a photo' }).locator('[data-action="comment"]').click();
      const panel = page.locator('.comments-panel[open]'); await panel.waitFor(); await page.waitForTimeout(300); const box = await panel.boundingBox();
      check(box.width <= 460 && Math.abs(box.x + box.width - 1280) < 20 && box.height > 850, 'on a computer it is a panel at the side');
      check(/be the first|no comment/i.test(await panel.innerText()), 'a story without a comment says so');
    }),
    // Saving, the saved page, and going back to the same place.
    () => as({ user: 'reader-one' }, 390, async function saving(page) {
      await page.goto(`${origin}/saved`, { waitUntil: 'networkidle' }); check(await page.locator('.empty button').count() >= 1, 'an empty saved page offers a way on');
      await page.goto(`${origin}/`, { waitUntil: 'networkidle' });
      await card(page).locator('.action-save').click(); check(await card(page).locator('.action-save').getAttribute('aria-pressed') === 'true', 'a story can be saved');
      await card(page).scrollIntoViewIfNeeded(); const before = await page.evaluate(() => window.scrollY);
      await card(page).locator('.post-title a').click(); await page.locator('.story-detail').waitFor();
      check(await page.evaluate(() => window.scrollY) < 5, 'a story opens at its top');
      await page.getByRole('button', { name: 'Back' }).click(); await card(page).waitFor(); await page.waitForTimeout(600);
      const after = await page.evaluate(() => window.scrollY); check(before > 300 && Math.abs(after - before) < 60, `Back returns to the same place (${Math.round(before)} and ${Math.round(after)})`);
      await page.goto(`${origin}/saved`, { waitUntil: 'networkidle' }); check(await card(page).count() === 1, 'it is on the saved page');
      await card(page).locator('.action-save').click(); await page.locator('.empty').waitFor(); check(true, 'and leaves it when it is taken out');
    }),
    // One story, and the object photos.
    () => as({}, 390, async function story(page) {
      await page.goto(`${origin}/stories/${first}`, { waitUntil: 'networkidle' });
      const proof = page.locator('.proof'); check(await proof.count() === 1 && !await proof.locator('code').first().isVisible(), 'the fingerprint is folded away');
      await proof.locator('summary').click(); check(/^SHA-256 [0-9a-f]{64}$/.test((await proof.locator('code').first().innerText()).trim()), '"Proof of authorship" shows it');
      check(await page.locator('.story-related a').count() >= 1, 'related stories follow');
      await page.route('**/api/read-translate', route => route.fulfill({ status: 502, contentType: 'application/json', body: '{"error":"x"}' }));
      await page.locator('.read-in-language-select').first().selectOption('fr'); await page.locator('.read-in-language-button').first().click();
      const help = page.locator('.read-in-language-fallback'); await help.waitFor();
      check(await help.getByRole('button').count() === 1 && /Google/.test(await page.locator('.read-in-language').first().innerText()), 'a failed translation says what to do next: again, or open it in Google Translate');
    }),
    () => as({}, 360, async function objects(page) {
      await page.route('**/api/object-access*', route => route.continue());
      for (const width of [360, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 }); await page.goto(`${origin}/objects`, { waitUntil: 'networkidle' });
        const photos = await page.locator('.object-card img').evaluateAll(async all => Promise.all(all.map(async image => { image.loading = 'eager'; await image.decode().catch(() => {}); const box = image.getBoundingClientRect(); return Math.abs(box.width / box.height - image.naturalWidth / image.naturalHeight); })));
        check(photos.length >= 4 && photos.every(off => off < .02), `object photos keep their proportions at ${width}px`);
      }
      const [museum, type] = [page.locator('.object-filters select').first(), page.locator('.object-filters select').last()];
      const sizes = [await museum.locator('option').count(), await type.locator('option').count()]; let empty = false;
      for (let m = 1; m < sizes[0] && !empty; m++) for (let k = 1; k < sizes[1] && !empty; k++) { await museum.selectOption({ index: m }); await type.selectOption({ index: k }); empty = await page.locator('.empty').count() === 1; }
      if (empty) { await page.locator('.empty .primary').click(); check(await page.locator('.object-card').count() >= 4, 'an empty selection in Collections says so and can be cleared'); } else check(false, 'no empty selection could be made in Collections');
    }),
  ], job => job(), 4);
}

let browser;
try {
  const site = await start(); browser = await chromium.launch();
  await call('GET', '/api/account/config');
  if (part !== 'flows') await layout(browser, site);
  if (part !== 'layout') await flows(browser, site);
} catch (error) { check(false, error.message); }
finally { await browser?.close(); stop(); }
console.log(`${passed} passed, ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);
