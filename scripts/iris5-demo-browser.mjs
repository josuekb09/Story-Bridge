// Browser checks of the IRIS 5 trial site (server/iris5/demo.js), offline. Needs `npm run build` and Chrome.
// No Sign-Speak call: either no key, or a fake provider passed in code whose text is marked SYNTHETIC.
// Covers 320, 390, 768, 1280 and 1920 px, English and French, keyboard, 44 px targets, AA contrast,
// reduced motion, no key, limits and a restart. Final screenshots go to _tmp/iris5/final/.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createDemo } from '../server/iris5/demo.js';

const parent = path.resolve('_tmp/iris5/demo-browser'); await fs.mkdir(parent, { recursive: true });
const directory = await fs.mkdtemp(path.join(parent, 'run-'));
const final = path.resolve('_tmp/iris5/final'); await fs.mkdir(final, { recursive: true });
const clips = [path.resolve('server/iris5/example/avatar.mp4'), path.resolve('_tmp/iris5/2026-12-28T08-30-13-186Z-3b3ab7ba/avatar.mp4')];
const checks = [], errors = [];
const check = name => { checks.push(name); console.log(`PASS ${name}`); };
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const synthetic = { status: 'completed', text: 'SYNTHETIC first passage. SYNTHETIC second passage.', segments: [{ start: .3, end: 5, text: 'SYNTHETIC first passage.' }, { start: 5, end: 9, text: 'SYNTHETIC second passage.' }] };
function fake() {
  const calls = [];
  const run = async (task, payload) => {
    calls.push(task);
    if (task === 'upload') return { id: `file_synthetic_${calls.length}` };
    if (task === 'file') return { status: 'ready', duration_sec: 17.9, mime_type: 'video/mp4' };
    if (task === 'recognize') return { id: `job_synthetic_${calls.length}` };
    if (task === 'translation') { await pause(1500); return structuredClone(synthetic); } // long enough to see the steps
    if (task === 'remove') return { deleted: true };
    if (task === 'files') return { data: [], has_more: false };
    return {};
  };
  return { run, calls };
}
async function startSite(name, { env = {}, run } = {}) {
  const demo = createDemo({ env, dist: path.resolve('dist'), dataDir: path.join(directory, name), run, commit: 'browser-check', sleep: () => pause(40) });
  await demo.start();
  const server = demo.app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  return { demo, origin: `http://127.0.0.1:${server.address().port}`, close: async () => { await demo.close(); await new Promise(resolve => server.close(resolve)); } };
}
const words = {
  en: { example: 'See an example', own: 'Try with your own video', checked: 'Text checked by the Story Bridge team', avatar: 'Sign-Speak’s avatar, not a person', changed: /The Story Bridge team changed 5 of the 5 passages/, spotlight: 'Why the storyteller decides', read: 'IRIS 5 read', says: 'The story says', details: 'Details', subtitles: 'Show subtitles' },
  fr: { example: 'Voir un exemple', own: 'Essayer avec votre vidéo', checked: 'Texte vérifié par l’équipe Story Bridge', avatar: 'l’avatar de Sign-Speak, pas une personne', changed: /L’équipe Story Bridge a changé 5 des 5 passages/, spotlight: 'Pourquoi la personne qui raconte décide', read: 'IRIS 5 a lu', says: 'L’histoire dit', details: 'Détails', subtitles: 'Afficher les sous-titres' },
};
const heights = { 320: 568, 390: 844, 768: 1024, 1280: 800, 1920: 1080 };
async function fits(page) { return page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1); }
// Real Tab presses until the video has the focus, then on through its native controls. Chrome moves the focus inside
// the player, where :focus-visible does not match: the outline must still be there (it uses :focus-within).
async function videoKeyboard(page, selector, limit = 40) {
  const state = () => page.evaluate(selector => {
    const video = document.querySelector(selector), style = getComputedStyle(video);
    return { focus: document.activeElement === video, self: video.matches(':focus'), within: video.matches(':focus-within'),
      outline: style.outlineStyle === 'solid' && parseFloat(style.outlineWidth) >= 3 && style.boxShadow.includes('255, 200, 61') };
  }, selector);
  await page.locator(selector).waitFor();
  let now;
  for (let step = 0; step < limit; step++) { await page.keyboard.press('Tab'); now = await state(); if (now.focus) break; }
  assert.ok(now?.focus, `video ${selector} not reached by Tab`);
  assert.ok(now.outline, `no outline on ${selector} with the focus on it`);
  let inside = 0;
  for (let step = 0; step < 12 && now.focus; step++) {
    if (now.within && !now.self) { inside++; assert.ok(now.outline, `no outline on ${selector} with the focus in its controls`); }
    await page.keyboard.press('Tab'); now = await state();
  }
  assert.ok(inside >= 1, `Tab never entered the controls of ${selector}`);
  assert.ok(!now.focus && !now.outline, `outline left on ${selector} after Tab moved on`);
}
async function posterLoads(page, selector) {
  return page.locator(selector).evaluate(async video => { if (!video.poster) return 0; const image = new Image(); image.src = video.poster; await image.decode(); return image.naturalWidth; });
}
async function focusVisible(page) { return page.evaluate(() => { const style = getComputedStyle(document.activeElement); return style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2; }); }
// Every visible control is at least 44 by 44 px (native video controls aside).
async function smallTargets(page) {
  return page.evaluate(() => [...document.querySelectorAll('main a, main button, main select, main summary, main label.check, main label.audience-option, header select, header a')]
    .filter(node => node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden')
    .map(node => ({ node, box: node.getBoundingClientRect() })).filter(({ box }) => box.height < 43.5 || box.width < 43.5)
    .map(({ node, box }) => `${node.tagName}:${node.textContent.trim().slice(0, 30)}:${Math.round(box.width)}x${Math.round(box.height)}`));
}
// WCAG AA: 4.5:1 for text, 3:1 for large text, against the first opaque background behind it.
async function lowContrast(page) {
  return page.evaluate(() => {
    const rgb = value => { const parts = value.match(/[\d.]+/g)?.map(Number) || [0, 0, 0, 0]; return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 }; };
    const lum = ({ r, g, b }) => { const c = [r, g, b].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
    const background = node => { for (let at = node; at; at = at.parentElement) { const color = rgb(getComputedStyle(at).backgroundColor); if (color.a >= .99) return color; } return { r: 255, g: 255, b: 255, a: 1 }; };
    const bad = [];
    for (const node of document.querySelectorAll('body *')) {
      if (node.closest('video') || !node.getClientRects().length) continue;
      const own = [...node.childNodes].some(child => child.nodeType === 3 && child.textContent.trim());
      if (!own) continue;
      const style = getComputedStyle(node), fg = rgb(style.color), bg = background(node);
      const [hi, lo] = [lum(fg), lum(bg)].sort((x, y) => y - x), ratio = (hi + .05) / (lo + .05);
      const large = parseFloat(style.fontSize) >= 24 || parseFloat(style.fontSize) >= 18.66 && Number(style.fontWeight) >= 700;
      if (ratio < (large ? 3 : 4.5)) bad.push(`${node.tagName}:${node.textContent.trim().slice(0, 30)}:${ratio.toFixed(2)}`);
    }
    return bad;
  });
}

let browser; const sites = [];
try {
  browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', env: { ...process.env, TEMP: parent, TMP: parent } });
  const newPage = async (lang, width, height = heights[width] || 900) => {
    const context = await browser.newContext({ locale: lang === 'fr' ? 'fr-FR' : 'en-US', viewport: { width, height } });
    await context.addInitScript(value => localStorage.setItem('story-bridge-ui-language', value), lang);
    const page = await context.newPage(); page.on('pageerror', error => errors.push(`${lang}-${width}: ${error.message}`));
    return { page, context };
  };

  // 1. Start page and stored example, no key, every width, both languages, keyboard only.
  const plain = await startSite('no-key'); sites.push(plain);
  for (const lang of ['en', 'fr']) for (const width of [320, 390, 768, 1280, 1920]) {
    const { page, context } = await newPage(lang, width), w = words[lang];
    await page.goto(`${plain.origin}/`);
    await page.waitForURL(/\/iris5\/start$/);
    const cta = page.getByRole('link', { name: w.example, exact: true }), own = page.getByRole('link', { name: w.own, exact: true });
    await cta.waitFor(); await own.waitFor();
    await page.locator('.iris-hero-video video').evaluate(video => video.readyState >= 1 || new Promise(resolve => { video.onloadedmetadata = resolve; }));
    const first = await page.evaluate(() => {
      const box = selector => document.querySelector(selector).getBoundingClientRect();
      return { video: box('.iris-hero-video video'), cta: box('.iris-cta'), own: box('.iris-hero-actions .secondary'), height: innerHeight };
    });
    assert.ok(first.video.top + Math.min(120, first.video.height / 2) <= first.height, `video not on the first screen at ${width}: ${first.video.top}`);
    assert.ok(first.cta.bottom <= first.height && first.own.bottom <= first.height, `buttons not on the first screen at ${width}`);
    if (width >= 768) assert.ok(Math.abs(first.cta.top - first.own.top) < 2, 'the two buttons sit side by side');
    assert.equal(await page.locator('.iris-cta').evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(255, 200, 61)');
    assert.ok((await page.locator('main').evaluate(node => getComputedStyle(node).fontFamily)).startsWith('Inter'));
    assert.ok((await page.locator('h1').evaluate(node => getComputedStyle(node).fontFamily)).startsWith('Inter'));
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(255, 255, 255)');
    const details = page.locator('details.iris-details');
    assert.equal(await details.locator('p').first().isVisible(), false, 'details closed at first');
    await details.locator('summary').getByText(w.details).waitFor();
    assert.ok(await fits(page), `start overflows at ${width}`);
    assert.deepEqual(await smallTargets(page), [], `small targets on start at ${width}`);
    assert.deepEqual(await lowContrast(page), [], `low contrast on start at ${width}`);
    assert.equal(await page.locator('meta[name=robots]').getAttribute('content'), 'noindex, nofollow');
    assert.ok(await posterLoads(page, '.iris-hero-video video') > 100, 'start video has a still image');
    assert.ok(await page.locator('[data-testid=iris-nokey]').isVisible(), 'no key said on the start page');
    await page.screenshot({ path: path.join(directory, `start-${lang}-${width}.png`) });
    if (width === 390 || width === 1280) await page.screenshot({ path: path.join(final, `start-${lang}-${width}.png`) });
    let reached = false;
    for (let step = 0; step < 12 && !reached; step++) { await page.keyboard.press('Tab'); reached = (await page.evaluate(() => document.activeElement?.textContent?.trim())) === w.example; }
    assert.ok(reached, 'example link reachable by keyboard'); assert.ok(await focusVisible(page));
    await page.keyboard.press('Enter');
    await page.waitForURL(/\/iris5\/example$/);
    assert.ok(await posterLoads(page, '.iris-reader-player video') > 100, 'example video has a still image');
    await page.getByText(w.avatar, { exact: false }).first().waitFor();
    await page.getByRole('heading', { name: w.checked, exact: true }).waitFor();
    await page.getByRole('heading', { name: w.spotlight, exact: true }).waitFor();
    await page.locator('[data-testid=iris-changed]').filter({ hasText: w.changed }).waitFor();
    assert.equal(await page.getByText(lang === 'fr' ? 'vérifié par la personne qui raconte' : 'checked by the storyteller', { exact: false }).count(), 0, 'the example names the team, not the storyteller');
    const spotlight = page.locator('.iris-spotlight');
    assert.equal(await spotlight.locator('ins').allTextContents().then(list => list.join(' ')), 'asked not');
    assert.equal(await spotlight.locator('del').allTextContents().then(list => list.join(' ')), 'ask');
    assert.equal(await spotlight.locator('del').first().evaluate(node => getComputedStyle(node).textDecorationLine), 'line-through');
    assert.equal(await spotlight.locator('ins').first().evaluate(node => Number(getComputedStyle(node).fontWeight) >= 700), true);
    await page.locator('video').evaluate(video => video.readyState >= 1 || new Promise((resolve, reject) => { video.onloadedmetadata = resolve; video.onerror = reject; }));
    const layout = await page.evaluate(() => {
      const box = selector => document.querySelector(selector).getBoundingClientRect();
      return { video: box('.iris-reader-player video'), spotlight: box('.iris-spotlight'), list: box('.iris-reader-passages'), main: box('main'), duration: document.querySelector('video').duration };
    });
    assert.ok(layout.spotlight.top < layout.list.top, 'passage 3 comes before the full list');
    if (width >= 1280) assert.ok(layout.spotlight.left >= layout.video.right - 1 && layout.spotlight.top < layout.video.bottom, `passages beside the video at ${width}`);
    else assert.ok(layout.spotlight.top >= layout.video.bottom - 1, `passages below the video at ${width}`);
    assert.ok(layout.video.width >= (width >= 1280 ? layout.main.width * .5 : layout.main.width * .85), `video too small at ${width}`);
    assert.ok(layout.duration > 17 && layout.duration < 19);
    assert.equal(await page.locator('.iris-reader-passages li').count(), 5);
    assert.equal(await page.locator('.iris-reader-passages .iris-pair').count(), 5);
    assert.ok(await page.getByLabel(w.subtitles).isChecked(), 'subtitles on by default');
    await page.waitForFunction(() => document.querySelector('video').textTracks[0]?.mode === 'showing');
    assert.equal(await page.getByLabel(lang === 'fr' ? 'Langue du texte' : 'Text language').count(), 0, 'no reader translation by default');
    const controls = await page.locator('.iris-reader-player .iris-controls > *').evaluateAll(nodes => nodes.map(node => { const box = node.getBoundingClientRect(); return { top: box.top, height: box.height }; }));
    const rows = new Map(); for (const item of controls) { const key = [...rows.keys()].find(top => Math.abs(top - item.top) < 4) ?? item.top; rows.set(key, [...(rows.get(key) || []), item]); }
    for (const row of rows.values()) assert.ok(row.every(item => Math.abs(item.height - row[0].height) < 3), 'controls in a row share one height');
    assert.ok(await fits(page), `example overflows at ${width}`);
    assert.deepEqual(await smallTargets(page), [], `small targets on example at ${width}`);
    assert.deepEqual(await lowContrast(page), [], `low contrast on example at ${width}`);
    await page.screenshot({ path: path.join(directory, `example-${lang}-${width}.png`), fullPage: true });
    if (width === 390 || width === 1280) await page.screenshot({ path: path.join(final, `example-${lang}-${width}.png`), fullPage: true });
    await page.getByText(lang === 'fr' ? 'aucun texte n’est partagé' : 'no text is shared until the storyteller has checked it', { exact: false }).waitFor();
    assert.ok(!(await page.locator('body').textContent()).includes(lang === 'fr' ? 'rien n’est partagé' : 'nothing is shared'));
    await page.locator('h1').click();
    await videoKeyboard(page, '.iris-reader-player video');
    await page.goto(`${plain.origin}/iris5/start`);
    await videoKeyboard(page, '.iris-hero-video video');
    await context.close();
  }
  check('start_and_example_320_390_768_1280_1920_en_fr_first_screen_layout_44px_aa_keyboard_video_outline_still_images');

  // 1b. Playing highlights the current passage; a tap on a passage plays it; reduced motion.
  {
    const { page, context } = await newPage('en', 1280);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`${plain.origin}/iris5/example`);
    const video = page.locator('.iris-reader-player video');
    await video.evaluate(node => node.readyState >= 1 || new Promise(resolve => { node.onloadedmetadata = resolve; }));
    await video.evaluate(node => node.play());
    await page.waitForFunction(() => document.querySelector('video').currentTime > .5);
    await page.locator('li[aria-current=true]').getByText('Current passage', { exact: true }).waitFor();
    assert.ok((await page.locator('li[aria-current=true] .iris-passage-head').textContent()).includes('Passage 1'));
    await video.evaluate(node => node.pause());
    await page.locator('.iris-reader-passages li').nth(3).locator('.iris-pair').click();
    await page.waitForFunction(() => { const node = document.querySelector('video'); return node.currentTime >= 10.9 && node.currentTime < 13.5; });
    await page.locator('.iris-reader-passages li').nth(3).and(page.locator('[aria-current=true]')).waitFor();
    await video.evaluate(node => node.pause());
    assert.equal(await page.locator('.iris-passage').first().evaluate(node => getComputedStyle(node).transitionDuration), '0s');
    await page.getByRole('button', { name: 'Play passage 3', exact: true }).first().click();
    await page.waitForFunction(() => { const node = document.querySelector('video'); return node.currentTime >= 6.1 && node.currentTime < 10.7; });
    await context.close();
  }
  check('playing_highlights_current_passage_tap_plays_passage_reduced_motion');

  // 1c. Author page (no key said before any upload) and a missing story, every width, both languages.
  for (const lang of ['en', 'fr']) for (const width of [320, 390, 768, 1280, 1920]) {
    const { page, context } = await newPage(lang, width);
    await page.goto(`${plain.origin}/iris5`);
    await page.locator('[data-testid=iris-nokey]').getByRole('link', { name: words[lang].example }).waitFor();
    assert.ok(await fits(page), `author page overflows at ${width}`);
    assert.deepEqual(await smallTargets(page), [], `small targets on the author page at ${width}`);
    assert.deepEqual(await lowContrast(page), [], `low contrast on the author page at ${width}`);
    await page.goto(`${plain.origin}/iris5/read/00000000-0000-4000-8000-000000000000`);
    await page.getByText(lang === 'fr' ? 'Cette histoire n’est pas disponible.' : 'This story is not available.', { exact: false }).waitFor();
    const text = await page.locator('body').textContent();
    assert.ok(!/anyone with the link|toute personne qui a le lien/i.test(text), `missing story says anyone can watch at ${width}`);
    assert.ok(await fits(page));
    await context.close();
  }
  check('author_page_no_key_and_missing_story_320_390_768_1280_1920_en_fr');

  // 2. Own video without a key, French, 390 px: said before any upload, example offered, video-only sharing,
  // withdrawal, then deletion that says nothing was sent.
  {
    const { page, context } = await newPage('fr', 390);
    await page.goto(`${plain.origin}/iris5`);
    await page.locator('[data-testid=iris-retention]').getByText('supprimés après 24 heures', { exact: false }).waitFor();
    await page.getByText('Un redémarrage du serveur les efface plus tôt.', { exact: false }).first().waitFor();
    const noKey = page.locator('[data-testid=iris-nokey]');
    await noKey.getByText('aucune vidéo n’est envoyée à Sign-Speak', { exact: false }).waitFor();
    await noKey.getByText('la partager en vidéo seule', { exact: false }).waitFor();
    await noKey.getByRole('link', { name: 'Voir un exemple' }).waitFor();
    await page.getByLabel('Choisir un fichier vidéo').setInputFiles(clips[0]);
    await page.getByRole('checkbox').focus(); await page.keyboard.press('Space');
    await page.waitForFunction(() => !document.querySelector('.form .primary').disabled);
    assert.equal((await page.locator('.form .primary').first().textContent()).trim(), 'Enregistrer ma vidéo');
    await page.locator('.form .primary').first().focus(); await page.keyboard.press('Enter');
    await page.getByRole('radio', { name: /^Vidéo seule/ }).waitFor();
    assert.equal(await page.getByRole('alert').count(), 0, 'nothing was attempted, so nothing failed');
    assert.equal(await page.locator('.iris-progress').count(), 0, 'no Sign-Speak steps without a key');
    assert.equal(await page.getByRole('button', { name: 'Réessayer ou reprendre l’analyse' }).count(), 0);
    await page.locator('[data-testid=iris-not-shared]').getByText('Non partagé.', { exact: false }).waitFor();
    assert.ok(!(await page.locator('body').textContent()).includes('Toute personne qui a le lien peut regarder'), 'not shared: no "anyone can watch"');
    assert.ok(await page.getByRole('radio', { name: /^Vidéo et mon texte approuvé/ }).isDisabled());
    assert.ok(await page.getByRole('radio', { name: /^Vidéo seule/ }).isChecked());
    await page.getByRole('button', { name: 'Rendre lisible', exact: true }).click();
    const link = await page.locator('.iris-share-link code').textContent();
    assert.ok(await fits(page));
    assert.deepEqual(await smallTargets(page), [], 'small targets on the author page');
    assert.deepEqual(await lowContrast(page), [], 'low contrast on the author page');
    await page.screenshot({ path: path.join(directory, 'own-no-key-fr-390.png'), fullPage: true });
    const outsider = await newPage('fr', 390);
    await outsider.page.goto(link);
    await outsider.page.locator('video').waitFor();
    await outsider.page.getByText('La personne qui raconte a partagé la vidéo signée seule.', { exact: false }).waitFor();
    assert.equal(await outsider.page.locator('#iris-reader-text').count(), 0);
    assert.equal(await outsider.page.getByLabel('Afficher les sous-titres').count(), 0, 'no subtitles control without text');
    await outsider.page.getByText('Il n’existe aucune liste publique', { exact: false }).waitFor();
    // The still image is the first frame, made by the author's browser and carried inside the story.
    await outsider.page.waitForFunction(() => document.querySelector('video')?.poster.startsWith('blob:'));
    assert.ok(await posterLoads(outsider.page, 'video') > 100, 'shared story has a still image');
    assert.deepEqual(await lowContrast(outsider.page), []);
    await outsider.page.screenshot({ path: path.join(directory, 'reader-video-only-fr-390.png'), fullPage: true });
    // Withdrawn: the reader says so, with no "anyone with the link can watch" and no image left.
    await page.getByRole('button', { name: 'Retirer de la lecture', exact: true }).click();
    await page.locator('[data-testid=iris-not-shared]').waitFor();
    assert.ok(!(await page.locator('body').textContent()).includes('Toute personne qui a le lien peut regarder'));
    await outsider.page.getByText('Cette histoire n’est pas disponible.', { exact: false }).waitFor();
    assert.equal(await outsider.page.locator('video').count(), 0);
    assert.ok(!(await outsider.page.locator('body').textContent()).includes('Toute personne qui a le lien peut regarder'), 'withdrawn: no "anyone can watch"');
    await outsider.page.screenshot({ path: path.join(directory, 'reader-withdrawn-fr-390.png'), fullPage: true });
    // Deleted: nothing had left for Sign-Speak, and the message says exactly that.
    await page.getByRole('button', { name: 'Supprimer le brouillon et la vidéo', exact: true }).click();
    await page.getByRole('button', { name: 'Oui, supprimer ce brouillon', exact: true }).click();
    await page.getByText('Rien n’a été envoyé à Sign-Speak.', { exact: false }).waitFor();
    assert.equal(await page.getByText('envoi incertain', { exact: false }).count(), 0);
    await outsider.page.reload();
    await outsider.page.getByText('Cette histoire n’est pas disponible.', { exact: false }).waitFor();
    assert.ok(!(await outsider.page.locator('body').textContent()).includes('Toute personne qui a le lien peut regarder'), 'deleted: no "anyone can watch"');
    await outsider.context.close(); await context.close();
  }
  check('no_key_said_before_upload_offers_example_video_only_still_image_withdraw_delete_nothing_sent_fr_390');

  // 3. Fake provider, English, 1280 px, keyboard: steps while analysing, correction, approval, text sharing; then the visitor limit.
  const provider = fake();
  const limited = await startSite('fake', { env: { IRIS5_VISITOR_DAILY: '1' }, run: provider.run }); sites.push(limited);
  let sharedLink;
  {
    const { page, context } = await newPage('en', 1280);
    await page.goto(`${limited.origin}/iris5/start`);
    await page.locator('summary').click();
    await page.getByText('Limits: 1 analyses a day per visitor, 20 a day for the whole site, 80 in total.', { exact: true }).waitFor();
    await page.getByRole('link', { name: 'Try with your own video', exact: true }).click();
    await page.getByLabel('Choose a video file').setInputFiles(clips[0]);
    await page.getByRole('checkbox').focus(); await page.keyboard.press('Space');
    await page.waitForFunction(() => !document.querySelector('.form .primary').disabled);
    await page.locator('.form .primary').first().focus(); await page.keyboard.press('Enter');
    await page.getByRole('heading', { name: 'Your video is being analysed', exact: true }).waitFor();
    await page.getByText('This can take about a minute.', { exact: false }).waitFor();
    await page.locator('.iris-progress li[aria-current=step]').waitFor();
    await page.getByRole('heading', { name: 'Correct your text', exact: true }).waitFor({ timeout: 30000 });
    assert.equal(await page.locator('.iris-progress').count(), 0);
    await page.locator('textarea').first().fill('My own first passage.');
    await page.getByRole('button', { name: 'Save my corrections', exact: true }).click();
    await page.getByText('Saved.', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'I approve this text', exact: true }).click();
    // The author still sees what the machine proposed.
    await page.getByText('Read the original machine suggestion', { exact: true }).click();
    await page.getByText('SYNTHETIC first passage.', { exact: false }).first().waitFor();
    const textChoice = page.getByRole('radio', { name: /^Video and my approved text/ });
    await page.waitForFunction(() => !document.querySelector('input[value=video_text]').disabled);
    await textChoice.focus(); await page.keyboard.press('Space'); assert.ok(await textChoice.isChecked());
    await page.getByRole('button', { name: 'Make readable', exact: true }).click();
    sharedLink = await page.locator('.iris-share-link code').textContent();
    assert.ok(provider.calls.filter(task => task === 'remove').length >= 1, 'Sign-Speak file deleted right after analysis');
    assert.deepEqual(await smallTargets(page), [], 'small targets on the review page');
    assert.deepEqual(await lowContrast(page), [], 'low contrast on the review page');
    await page.screenshot({ path: path.join(directory, 'own-fake-en-1280.png'), fullPage: true });
    const reader = await newPage('en', 1280);
    await reader.page.goto(sharedLink);
    await reader.page.getByRole('heading', { name: 'Text checked by the storyteller', exact: true }).waitFor();
    await reader.page.getByText('The storyteller changed 1 of the 2 passages proposed by the machine (IRIS 5).', { exact: true }).waitFor();
    assert.equal(await reader.page.locator('.iris-reader-passages p').first().textContent(), 'My own first passage.');
    const body = await reader.page.locator('body').textContent();
    assert.ok(!body.includes('SYNTHETIC first') && !body.includes('IRIS 5 read'), 'readers never see the machine text');
    assert.equal(await reader.page.locator('.iris-pair, .iris-spotlight').count(), 0);
    assert.ok(await reader.page.getByLabel('Show subtitles').isChecked(), 'subtitles on when text is shared');
    await reader.page.waitForFunction(() => document.querySelector('video')?.poster.startsWith('blob:'));
    await reader.page.locator('h1').click();
    await videoKeyboard(reader.page, '.iris-reader-player video');
    await reader.page.screenshot({ path: path.join(directory, 'reader-text-en-1280.png'), fullPage: true });
    await reader.context.close();
    // Second video, same visitor: the limit is reached before anything goes to Sign-Speak.
    const recognitions = provider.calls.filter(task => task === 'recognize').length;
    await page.getByRole('button', { name: 'Start another private draft', exact: true }).click();
    await page.getByLabel('Choose a video file').setInputFiles(clips[1]);
    await page.getByRole('checkbox').check();
    await page.waitForFunction(() => !document.querySelector('.form .primary').disabled);
    await page.locator('.form .primary').first().click();
    const alert = page.getByRole('alert');
    await alert.getByText('You have used all your analyses for today on this trial site.', { exact: false }).waitFor();
    await alert.getByRole('link', { name: 'See an example' }).waitFor();
    // The real cause comes first, once; no general sentence before it.
    assert.equal((await alert.locator('p').first().textContent()).startsWith('You have used all your analyses'), true);
    assert.equal(await page.getByText('You have used all your analyses', { exact: false }).count(), 1);
    assert.equal((await page.locator('[data-testid=iris-state]').textContent()).trim(), '');
    assert.equal(await page.getByText('Analysis did not run or failed', { exact: false }).count(), 0);
    assert.equal(provider.calls.filter(task => task === 'recognize').length, recognitions);
    await page.screenshot({ path: path.join(directory, 'limit-en-1280.png'), fullPage: true });
    await page.locator('h1').click();
    await videoKeyboard(page, '.iris-player video');
    // The list of drafts: short neutral states.
    await page.getByRole('button', { name: 'Start another private draft', exact: true }).click();
    const list = page.locator('.panel', { has: page.getByRole('heading', { name: 'Your private drafts' }) });
    await list.getByText('Not analysed', { exact: false }).waitFor();
    await list.getByText('Ready to check', { exact: false }).waitFor();
    assert.equal(await list.getByText('failed', { exact: false }).count(), 0);
    await context.close();
  }
  check('fake_provider_steps_keyboard_correction_text_share_change_count_no_machine_text_for_readers_visitor_limit_cause_first_draft_list_en_1280');

  // 4. Restart: the shared link and drafts are gone, the example still works.
  await limited.close(); sites.splice(sites.indexOf(limited), 1);
  const restarted = await startSite('fake', { env: { IRIS5_VISITOR_DAILY: '1' }, run: provider.run }); sites.push(restarted);
  {
    const { page, context } = await newPage('en', 768);
    await page.goto(sharedLink.replace(/^http:\/\/127\.0\.0\.1:\d+/, restarted.origin));
    await page.getByText('This story is not available. It may have been withdrawn, or deleted after 24 hours.', { exact: true }).waitFor();
    await page.goto(`${restarted.origin}/iris5/example`);
    await page.getByRole('heading', { name: 'Text checked by the Story Bridge team', exact: true }).waitFor();
    await context.close();
  }
  check('restart_erases_shared_story_keeps_example');
  assert.deepEqual(errors, []);
  await fs.writeFile(path.join(directory, 'result.json'), JSON.stringify({ real: false, syntheticProvider: true, checks, pageErrors: errors }, null, 2));
  console.log(`IRIS_DEMO_BROWSER_PASSED ${path.relative(process.cwd(), directory).replaceAll('\\', '/')}`);
} finally {
  await browser?.close();
  for (const site of sites) await site.close().catch(() => {});
}
