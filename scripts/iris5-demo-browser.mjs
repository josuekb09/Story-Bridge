// Browser checks of the IRIS 5 trial site (server/iris5/demo.js), offline. Needs `npm run build` and Chrome.
// No Sign-Speak call: either no key, or a fake provider passed in code whose text is marked SYNTHETIC.
// Covers 320, 390, 768, 1280 and 1920 px, English and French, keyboard use, no key, limits and a restart.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createDemo } from '../server/iris5/demo.js';

const parent = path.resolve('_tmp/iris5/demo-browser'); await fs.mkdir(parent, { recursive: true });
const directory = await fs.mkdtemp(path.join(parent, 'run-'));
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
    if (task === 'translation') return structuredClone(synthetic);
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
  en: { example: 'See an example', own: 'Try with your own video', checked: 'Text checked by the storyteller', avatar: 'Sign-Speak’s avatar, not a person', changed: /changed 5 of the 5 passages/ },
  fr: { example: 'Voir un exemple', own: 'Essayer avec votre vidéo', checked: 'Texte vérifié par la personne qui raconte', avatar: 'l’avatar de Sign-Speak, pas une personne', changed: /a changé 5 des 5 passages/ },
};
async function fits(page) { return page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1); }
async function focusVisible(page) { return page.evaluate(() => { const style = getComputedStyle(document.activeElement); return style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2; }); }

let browser; const sites = [];
try {
  browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', env: { ...process.env, TEMP: parent, TMP: parent } });
  const newPage = async (lang, width, height = 900) => {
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
    await page.getByRole('link', { name: w.example, exact: true }).waitFor();
    await page.getByRole('link', { name: w.own, exact: true }).waitFor();
    assert.ok(await fits(page), `start overflows at ${width}`);
    assert.equal(await page.locator('meta[name=robots]').getAttribute('content'), 'noindex, nofollow');
    await page.screenshot({ path: path.join(directory, `start-${lang}-${width}.png`), fullPage: true });
    let reached = false;
    for (let step = 0; step < 12 && !reached; step++) { await page.keyboard.press('Tab'); reached = (await page.evaluate(() => document.activeElement?.textContent?.trim())) === w.example; }
    assert.ok(reached, 'example link reachable by keyboard'); assert.ok(await focusVisible(page));
    await page.keyboard.press('Enter');
    await page.waitForURL(/\/iris5\/example$/);
    await page.getByText(w.avatar, { exact: false }).waitFor();
    await page.getByRole('heading', { name: w.checked, exact: true }).waitFor();
    await page.locator('[data-testid=iris-changed]').filter({ hasText: w.changed }).waitFor();
    await page.locator('video').evaluate(video => video.readyState >= 1 || new Promise((resolve, reject) => { video.onloadedmetadata = resolve; video.onerror = reject; }));
    const layout = await page.evaluate(() => {
      const video = document.querySelector('video').getBoundingClientRect(), text = document.querySelector('#iris-reader-text').getBoundingClientRect(), main = document.querySelector('main').getBoundingClientRect();
      return { videoTop: video.top, videoWidth: video.width, textTop: text.top, mainWidth: main.width, duration: document.querySelector('video').duration };
    });
    assert.ok(layout.videoTop < layout.textTop, 'video comes before the text');
    assert.ok(layout.videoWidth >= Math.min(layout.mainWidth - 80, 1000) * .8, `video too small at ${width}: ${layout.videoWidth}`);
    assert.ok(layout.duration > 17 && layout.duration < 19);
    assert.equal(await page.locator('.iris-reader-passages li').count(), 5);
    assert.equal(await page.getByLabel(lang === 'fr' ? 'Langue du texte' : 'Text language').count(), 0, 'no reader translation by default');
    assert.ok(await fits(page), `example overflows at ${width}`);
    await page.screenshot({ path: path.join(directory, `example-${lang}-${width}.png`), fullPage: true });
    await context.close();
  }
  check('start_and_example_320_390_768_1280_1920_en_fr_keyboard_noindex');

  // 2. Own video without a key, French, 390 px: limit message, example offered, video-only sharing.
  {
    const { page, context } = await newPage('fr', 390);
    await page.goto(`${plain.origin}/iris5`);
    await page.locator('[data-testid=iris-retention]').getByText('supprimés après 24 heures', { exact: false }).waitFor();
    await page.getByText('Un redémarrage du serveur les efface plus tôt.', { exact: false }).first().waitFor();
    await page.getByLabel('Choisir un fichier vidéo').setInputFiles(clips[0]);
    await page.getByRole('checkbox').focus(); await page.keyboard.press('Space');
    const send = page.getByRole('button', { name: 'Envoyer pour obtenir une proposition de texte en anglais' }).or(page.locator('.form .primary').first());
    await send.first().waitFor(); await page.waitForFunction(() => !document.querySelector('.form .primary').disabled);
    await page.locator('.form .primary').first().focus(); await page.keyboard.press('Enter');
    await page.getByRole('alert').getByText('L’analyse est désactivée sur ce site d’essai.', { exact: false }).waitFor();
    await page.getByRole('alert').getByRole('link', { name: 'Voir un exemple' }).waitFor();
    assert.ok(await page.getByRole('radio', { name: /^Vidéo et mon texte approuvé/ }).isDisabled());
    assert.ok(await page.getByRole('radio', { name: /^Vidéo seule/ }).isChecked());
    await page.getByRole('button', { name: 'Rendre lisible', exact: true }).click();
    const link = await page.locator('.iris-share-link code').textContent();
    assert.ok(await fits(page));
    await page.screenshot({ path: path.join(directory, 'own-no-key-fr-390.png'), fullPage: true });
    const outsider = await newPage('fr', 390);
    await outsider.page.goto(link);
    await outsider.page.locator('video').waitFor();
    await outsider.page.getByText('La personne qui raconte a partagé la vidéo signée seule.', { exact: false }).waitFor();
    assert.equal(await outsider.page.locator('#iris-reader-text').count(), 0);
    await outsider.page.getByText('Il n’existe aucune liste publique', { exact: false }).waitFor();
    await outsider.page.screenshot({ path: path.join(directory, 'reader-video-only-fr-390.png'), fullPage: true });
    await outsider.context.close(); await context.close();
  }
  check('no_key_says_so_offers_example_and_shares_video_only_fr_390');

  // 3. Fake provider, English, 1280 px, keyboard: correction, approval, text sharing with change count; then the visitor limit.
  const provider = fake();
  const limited = await startSite('fake', { env: { IRIS5_VISITOR_DAILY: '1' }, run: provider.run }); sites.push(limited);
  let sharedLink;
  {
    const { page, context } = await newPage('en', 1280);
    await page.goto(`${limited.origin}/iris5/start`);
    await page.getByText('Limits: 1 analyses a day per visitor, 20 a day for the whole site, 80 in total.', { exact: true }).waitFor();
    await page.getByRole('link', { name: 'Try with your own video', exact: true }).click();
    await page.getByLabel('Choose a video file').setInputFiles(clips[0]);
    await page.getByRole('checkbox').focus(); await page.keyboard.press('Space');
    await page.waitForFunction(() => !document.querySelector('.form .primary').disabled);
    await page.locator('.form .primary').first().focus(); await page.keyboard.press('Enter');
    await page.getByRole('heading', { name: 'Correct your text', exact: true }).waitFor({ timeout: 30000 });
    await page.locator('textarea').first().fill('My own first passage.');
    await page.getByRole('button', { name: 'Save my corrections', exact: true }).click();
    await page.getByText('Saved.', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'I approve this text', exact: true }).click();
    const textChoice = page.getByRole('radio', { name: /^Video and my approved text/ });
    await page.waitForFunction(() => !document.querySelector('input[value=video_text]').disabled);
    await textChoice.focus(); await page.keyboard.press('Space'); assert.ok(await textChoice.isChecked());
    await page.getByRole('button', { name: 'Make readable', exact: true }).click();
    sharedLink = await page.locator('.iris-share-link code').textContent();
    assert.ok(provider.calls.filter(task => task === 'remove').length >= 1, 'Sign-Speak file deleted right after analysis');
    await page.screenshot({ path: path.join(directory, 'own-fake-en-1280.png'), fullPage: true });
    const reader = await newPage('en', 1280);
    await reader.page.goto(sharedLink);
    await reader.page.getByRole('heading', { name: 'Text checked by the storyteller', exact: true }).waitFor();
    await reader.page.getByText('The storyteller changed 1 of the 2 passages proposed by the machine (IRIS 5).', { exact: true }).waitFor();
    assert.equal(await reader.page.locator('.iris-reader-passages p').first().textContent(), 'My own first passage.');
    assert.ok(!(await reader.page.locator('body').textContent()).includes('SYNTHETIC first'));
    await reader.page.screenshot({ path: path.join(directory, 'reader-text-en-1280.png'), fullPage: true });
    await reader.context.close();
    // Second video, same visitor: the limit is reached before anything goes to Sign-Speak.
    const recognitions = provider.calls.filter(task => task === 'recognize').length;
    await page.getByRole('button', { name: 'Start another private draft', exact: true }).click();
    await page.getByLabel('Choose a video file').setInputFiles(clips[1]);
    await page.getByRole('checkbox').check();
    await page.waitForFunction(() => !document.querySelector('.form .primary').disabled);
    await page.locator('.form .primary').first().click();
    await page.getByRole('alert').getByText('You have used all your analyses for today on this trial site.', { exact: false }).waitFor();
    await page.getByRole('alert').getByRole('link', { name: 'See an example' }).waitFor();
    assert.equal(provider.calls.filter(task => task === 'recognize').length, recognitions);
    await page.screenshot({ path: path.join(directory, 'limit-en-1280.png'), fullPage: true });
    await context.close();
  }
  check('fake_provider_keyboard_correction_text_share_change_count_visitor_limit_en_1280');

  // 4. Restart: the shared link and drafts are gone, the example still works.
  await limited.close(); sites.splice(sites.indexOf(limited), 1);
  const restarted = await startSite('fake', { env: { IRIS5_VISITOR_DAILY: '1' }, run: provider.run }); sites.push(restarted);
  {
    const { page, context } = await newPage('en', 768);
    await page.goto(sharedLink.replace(/^http:\/\/127\.0\.0\.1:\d+/, restarted.origin));
    await page.getByText('This story is not available. It may have been withdrawn, or deleted after 24 hours.', { exact: true }).waitFor();
    await page.goto(`${restarted.origin}/iris5/example`);
    await page.getByRole('heading', { name: 'Text checked by the storyteller', exact: true }).waitFor();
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
