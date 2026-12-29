// Offline browser journey. Reuses the existing avatar bytes; all translations are labelled fixtures.
// No Sign-Speak call, no translation network call, no human camera.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import express from 'express';
import { chromium } from 'playwright';
import { createSignedStore } from '../server/iris5/store.js';
import { createSignedService } from '../server/iris5/service.js';
import { createSignedReader } from '../server/iris5/reader.js';
import { createSignedApp } from '../server/iris5/app.js';
import { seedReader, readerOwner } from '../test/fixtures/iris5-reader.js';

const parent = path.resolve('_tmp/iris5/reader'); await fs.mkdir(parent, { recursive: true });
const directory = await fs.mkdtemp(path.join(parent, 'browser-'));
const avatar = await fs.readFile('_tmp/iris5/2026-12-28T08-30-13-186Z-3b3ab7ba/avatar.mp4');
const store = createSignedStore({ data: path.join(directory, 'data'), videos: path.join(directory, 'videos') });
const row = await seedReader(store, avatar), calls = [], checks = [], errors = [];
// Translations are off by default on every server; this script turns them on to check that optional path.
const reader = createSignedReader({ store, translations: true, translate: async payload => {
  calls.push(payload);
  if (payload.target === 'ar') throw new Error('SYNTHETIC_FAILURE');
  await new Promise(resolve => setTimeout(resolve, 80));
  return { translation: `SYNTHETIC ${payload.target}: ${payload.text}` };
} });
const service = createSignedService({ store, run: () => assert.fail('Sign-Speak forbidden in this offline test') });
const app = createSignedApp(service, { reader });
app.use(express.static(path.resolve('dist'), { index: false }));
app.get(/^\/iris5(?:\/read\/[a-f0-9-]+(?:\/[a-f0-9-]+)?)?\/?$/, (_req, res) => res.sendFile(path.resolve('dist/index.html')));
const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const check = name => { checks.push(name); console.log(`PASS ${name}`); };
let browser;
try {
  browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', env: { ...process.env, TEMP: parent, TMP: parent } });
  const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 900 } });
  await context.addInitScript(token => { localStorage.setItem('story-bridge-owner', token); localStorage.setItem('story-bridge-ui-language', 'en'); }, readerOwner);
  const author = await context.newPage(); author.on('pageerror', () => errors.push('AUTHOR_ERROR'));
  await author.goto(`${origin}/iris5`);
  await author.locator('.panel .link-button').click();
  await author.getByRole('heading', { name: 'Correct your text', exact: true }).waitFor();
  // Before approval only "Video only" can be chosen; the text choice is locked.
  assert.ok(await author.getByRole('radio', { name: /^Video and my approved text/ }).isDisabled());
  assert.ok(await author.getByRole('radio', { name: /^Video only/ }).isChecked());
  const outsider = await browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 900 } });
  const page = await outsider.newPage(); page.on('pageerror', () => errors.push('READER_ERROR'));
  await page.goto(`${origin}/iris5/read/${row.id}`);
  await page.getByText('This story is not available for reading.', { exact: false }).waitFor();
  await author.getByRole('button', { name: 'I approve this text', exact: true }).click();
  assert.equal((await outsider.request.get(`${origin}/api/iris5/reading/${row.id}`)).status(), 404);
  await author.getByLabel('Displayed name', { exact: true }).fill('Avatar demonstration');
  await author.getByRole('radio', { name: /^Video and my approved text/ }).check();
  await author.getByRole('button', { name: 'Make readable', exact: true }).click();
  await author.getByRole('link', { name: 'Open the reading page' }).waitFor();
  // Each share has its own address; the address without a version stays unavailable.
  const link = await author.locator('.iris-share-link code').textContent();
  assert.match(link, new RegExp(`/iris5/read/${row.id}/[a-f0-9-]{36}$`));
  await page.reload(); await page.getByText('This story is not available for reading.', { exact: false }).waitFor();
  await page.goto(link);
  await page.locator('video').waitFor(); await page.locator('.iris-reader-passages li').first().waitFor();
  assert.equal(await page.locator('body').textContent().then(text => text.includes('PRIVATE_MACHINE')), false);
  assert.equal(await page.locator('.iris-reader-passages li').count(), 2);
  assert.ok(await author.locator('textarea').first().isDisabled());
  check('approval_is_private_explicit_share_exposes_only_approved_text');

  await page.getByRole('button', { name: 'Play passage 2', exact: true }).click();
  await page.locator('video').evaluate(video => { video.pause(); video.currentTime = 1.3; video.dispatchEvent(new Event('timeupdate')); });
  await page.locator('li[aria-current=true]').getByText('Current passage', { exact: true }).waitFor();
  assert.ok((await page.locator('li[aria-current=true]').textContent()).includes('I want to share my story.'));
  await page.getByRole('button', { name: 'Replay this passage' }).click();
  assert.ok(await page.locator('video').evaluate(video => video.currentTime >= 1 && video.currentTime < 1.6));
  await page.locator('video').evaluate(video => video.pause());
  await page.getByLabel('Playback speed', { exact: true }).selectOption('0.5');
  assert.equal(await page.locator('video').evaluate(video => video.playbackRate), .5);
  await page.getByLabel('Show subtitles').check();
  await page.waitForFunction(() => document.querySelector('video').textTracks[0]?.mode === 'showing' && document.querySelector('video').textTracks[0]?.cues?.length === 2);
  const originalCues = await page.locator('video').evaluate(video => Array.from(video.textTracks[0].cues).map(cue => ({ text: cue.text, start: cue.startTime, end: cue.endTime })));
  assert.deepEqual(originalCues.map(cue => [cue.start, cue.end]), [[.3, 1], [1, 2]]);
  await page.getByRole('button', { name: 'Full screen', exact: true }).click();
  await page.waitForFunction(() => Boolean(document.fullscreenElement)); await page.evaluate(() => document.exitFullscreen());
  check('seek_current_passage_text_indicator_replay_speed_subtitles_fullscreen');

  await page.getByLabel('Text language', { exact: true }).selectOption('fr');
  await page.getByText('Machine translation, not checked by the author', { exact: true }).waitFor();
  assert.equal(await page.locator('.iris-reader-passages p').first().getAttribute('lang'), 'fr');
  await page.waitForFunction(() => document.querySelector('video').textTracks[0]?.cues?.[0]?.text.startsWith('SYNTHETIC fr'));
  await page.getByLabel('Text language', { exact: true }).selectOption('sw');
  await page.locator('.iris-reader-passages p[lang=sw]').first().waitFor();
  assert.equal(calls.length, 4);
  await page.getByLabel('Text language', { exact: true }).selectOption('fr');
  await page.locator('.iris-reader-passages p[lang=fr]').first().waitFor(); assert.equal(calls.length, 4);
  await page.getByRole('button', { name: 'Approved original (English)', exact: true }).click();
  assert.equal(await page.locator('.iris-reader-passages p').first().textContent(), 'Hello.');
  await page.getByLabel('Text language', { exact: true }).selectOption('ar');
  await page.getByRole('alert').getByText('Translation is unavailable.', { exact: false }).waitFor();
  assert.equal(await page.locator('.iris-reader-passages p').first().getAttribute('lang'), 'en');
  assert.equal(await page.getByLabel('Text language', { exact: true }).inputValue(), 'en');
  check('french_swahili_cache_original_one_click_translation_failure');

  await page.getByLabel('Language', { exact: true }).selectOption('fr');
  await page.getByRole('heading', { name: 'Histoire signée en ASL', exact: true }).waitFor();
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('video').evaluate(video => { video.currentTime = .5; video.dispatchEvent(new Event('timeupdate')); });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.getByRole('button', { name: 'Original approuvé (anglais)', exact: true }).focus();
  await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab');
  assert.ok(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle !== 'none'));
  await page.keyboard.press('Enter');
  await page.screenshot({ path: path.join(directory, 'reader-fr-360.png'), fullPage: true });
  // Chromium page zoom: 200% CSS zoom also halves the CSS space at a fixed desktop viewport.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(() => { document.documentElement.style.zoom = '2'; });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: path.join(directory, 'reader-fr-200-percent.png'), fullPage: true });
  await page.evaluate(() => { document.documentElement.style.zoom = ''; });
  check('french_360px_200_percent_keyboard_focus_reduced_motion');

  const published = await reader.get(row.id, link.split('/').at(-1));
  await author.getByRole('button', { name: 'Withdraw from reading', exact: true }).click();
  await page.getByText('Cette histoire n’est pas disponible à la lecture.', { exact: false }).waitFor();
  assert.equal(await page.locator('video').count(), 0); assert.equal(await page.locator('.iris-reader-passages').count(), 0);
  assert.equal((await outsider.request.get(`${origin}/api/iris5/reading/${row.id}/${published.version}/video`)).status(), 404);
  await author.locator('textarea').first().fill('Corrected after withdrawal.');
  await author.getByRole('button', { name: 'Save my corrections', exact: true }).click();
  await author.getByText('Saved on this computer.', { exact: true }).waitFor();
  assert.ok(await author.getByRole('radio', { name: /^Video and my approved text/ }).isDisabled());
  await author.getByRole('button', { name: 'I approve this text', exact: true }).click();
  assert.equal((await outsider.request.get(`${origin}/api/iris5/reading/${row.id}`)).status(), 404);
  await author.getByRole('radio', { name: /^Video and my approved text/ }).check();
  await author.getByRole('button', { name: 'Make readable', exact: true }).click();
  // Shared again: the reader left open on the old address stays unavailable; the new address shows the new text.
  const again = await author.locator('.iris-share-link code').textContent();
  assert.notEqual(again, link);
  await page.waitForTimeout(2000);
  await page.getByText('Cette histoire n’est pas disponible à la lecture.', { exact: false }).waitFor();
  assert.equal(await page.locator('video').count(), 0, 'the old address came back to life');
  await page.goto(again);
  await page.getByText('Corrected after withdrawal.', { exact: true }).waitFor();
  await page.getByLabel('Langue du texte', { exact: true }).selectOption('fr');
  await page.getByText('SYNTHETIC fr: Corrected after withdrawal.', { exact: true }).waitFor();
  assert.equal(calls.length, 7);
  check('withdraw_clears_open_reader_correction_reapproval_reshare_new_translation');
  assert.deepEqual(errors, []);
  await fs.writeFile(path.join(directory, 'result.json'), JSON.stringify({ real: false, syntheticTranslations: true, checks, translationPassageCalls: calls.length, pageErrors: errors }, null, 2));
  console.log('IRIS_READER_BROWSER_PASSED');
} finally { await browser?.close(); await new Promise(resolve => server.close(resolve)); }
