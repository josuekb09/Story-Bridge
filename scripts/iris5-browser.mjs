// Offline by default. --real-avatar permits ONE persisted, guarded real recognition.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { parseEnv } from 'node:util';
import { createHash } from 'node:crypto';
import express from 'express';
import { chromium } from 'playwright';
import { createSignedStoryAi } from '../server/ai/index.js';
import { createSignedStore } from '../server/iris5/store.js';
import { createSignedService } from '../server/iris5/service.js';
import { createSignedApp } from '../server/iris5/app.js';
import { inspectVideo } from '../server/iris5/media.js';

const real = process.argv.includes('--real-avatar');
const root = process.cwd(), parent = path.resolve('_tmp/iris5/visible');
await fs.mkdir(parent, { recursive: true });
const directory = await fs.mkdtemp(path.join(parent, real ? 'real-' : 'offline-'));
assert.equal(path.dirname(directory), parent);
const avatar = path.resolve('_tmp/iris5/2026-12-28T08-30-13-186Z-3b3ab7ba/avatar.mp4');
assert.equal(createHash('sha256').update(await fs.readFile(avatar)).digest('hex'), '92f9b92443b85db99c9f0760bd4c076c1158993b4f1f3f300a224a1820153d0a');
const events = [], report = { real, startedAt: new Date().toISOString(), checks: [], providerEvents: events };
let key = '';
if (real) {
  key = parseEnv(await fs.readFile('.env', 'utf8')).SIGN_SPEAK_API_KEY?.trim() || '';
  assert.ok(key.startsWith('s8k_sk_'), 'A server-side v1 key is required.');
  await fs.writeFile(path.join(parent, 'real-attempt.json'), JSON.stringify({ startedAt: report.startedAt, evidence: path.relative(root, directory) }), { flag: 'wx' });
}
const fake = async (task) => {
  events.push({ operation: task, synthetic: true });
  if (task === 'upload') return { id: 'file_browser_fixture' };
  if (task === 'file') return { status: 'ready', duration_sec: 2.05, mime_type: 'video/mp4' };
  if (task === 'recognize') return { id: 'slrtx_browser_fixture' };
  if (task === 'translation') return { status: 'completed', text: 'Synthetic first passage. Synthetic second passage.', segments: [{ start: 0, end: 1, text: 'Synthetic first passage.' }, { start: 1, end: 2.05, text: 'Synthetic second passage.' }] };
  if (task === 'remove') return { deleted: true };
  if (task === 'cancel') return { status: 'canceled' };
  throw new Error('UNEXPECTED_FIXTURE_TASK');
};
const store = createSignedStore({ data: path.join(directory, 'data'), videos: path.join(directory, 'videos') });
const service = createSignedService({ store, run: real ? createSignedStoryAi({ key, observe: event => { events.push(event); console.log(`API_${event.operation.toUpperCase()} ${event.httpStatus} ${event.elapsedMs}ms`); } }) : fake, ...(real ? {} : { sleep: async () => new Promise(resolve => setTimeout(resolve, 10)) }) });
const app = createSignedApp(service);
app.use(express.static(path.resolve('dist'), { index: false }));
app.get('/iris5', (_req, res) => res.sendFile(path.resolve('dist/index.html')));
const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
const check = name => { report.checks.push(name); console.log(`PASS ${name}`); };
try {
  browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'], env: { ...process.env, TEMP: parent, TMP: parent } });
  const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 900 }, permissions: ['camera'] });
  const page = await context.newPage(), pageErrors = [];
  page.on('pageerror', () => pageErrors.push('PAGE_ERROR'));
  await page.goto(`${origin}/iris5`);
  await page.getByRole('heading', { name: 'Tell your story in ASL', exact: true }).waitFor();
  await page.getByLabel('Choose a video file').setInputFiles(avatar);
  const send = page.getByRole('button', { name: 'Send for an English text suggestion' });
  await page.locator('.iris-review video').waitFor();
  assert.ok(await send.isDisabled()); assert.equal(events.length, 0);
  await page.screenshot({ path: path.join(directory, 'preview-desktop.png'), fullPage: true });
  check('consent_unchecked_no_provider_call');
  let interrupted = false;
  if (!real) await page.route(/\/api\/iris5\/drafts\/[a-f0-9-]+$/, route => {
    if (!interrupted && route.request().method() === 'GET') { interrupted = true; return route.abort(); }
    return route.continue();
  });
  await page.getByRole('checkbox').check();
  await send.click();
  console.log(real ? 'REAL_RECOGNITION_STARTED' : 'OFFLINE_FIXTURE_STARTED');
  await page.getByRole('heading', { name: 'Correct your text', exact: true }).waitFor({ timeout: 180000 });
  if (!real) { assert.ok(interrupted); check('status_poll_recovers_after_connection_failure'); }
  const drafts = await page.evaluate(async () => (await fetch('/api/iris5/drafts', { headers: { 'x-owner-token': localStorage.getItem('story-bridge-owner') } })).json());
  assert.equal(drafts.length, 1);
  const draft = drafts[0], token = await page.evaluate(() => localStorage.getItem('story-bridge-owner'));
  report.machineText = draft.machineText; report.machinePassages = draft.machine.map(({ start, end, text }) => ({ start, end, text }));
  assert.ok(draft.machine.length); assert.equal(draft.visibility, 'private');
  if (real) assert.equal(events.filter(event => event.operation === 'recognize').length, 1);
  check('timed_machine_passages_received');
  const outsider = await browser.newContext();
  assert.equal((await outsider.request.get(`${origin}/api/iris5/drafts/${draft.id}`, { headers: { 'x-owner-token': 'b'.repeat(64) } })).status(), 404);
  assert.equal((await outsider.request.get(`${origin}/api/iris5/drafts/${draft.id}/video`, { headers: { 'x-owner-token': 'b'.repeat(64) } })).status(), 404);
  check('other_browser_cannot_read_draft_or_video');
  const saveEdits = async () => {
    const response = page.waitForResponse(response => response.request().method() === 'PATCH' && response.url().includes('/api/iris5/drafts/'));
    await page.getByRole('button', { name: 'Save my corrections', exact: true }).click();
    assert.equal((await response).status(), 200);
    await page.getByText('Saved on this computer.', { exact: true }).waitFor();
  };
  await page.locator('.iris-passage .text-button').first().click();
  const corrected = `${draft.edited[0].text} My own correction.`;
  await page.locator('textarea').first().fill(corrected);
  await saveEdits();
  await page.getByRole('button', { name: 'I approve this text', exact: true }).click();
  await page.getByText('You approved this text. It is still a private draft. Editing it requires approval again.', { exact: true }).waitFor();
  check('author_correction_saved_and_approved');
  await page.locator('textarea').first().fill(`${corrected} Another correction.`);
  assert.ok(await page.getByRole('button', { name: 'I approve this text', exact: true }).isEnabled());
  await saveEdits();
  let stored = await service.get(draft.id, token);
  assert.equal(stored.approvedAt, null); assert.equal(stored.machineText, draft.machineText);
  assert.equal(stored.machine[0].text, draft.machine[0].text);
  check('editing_revokes_approval_machine_text_unchanged');
  await page.screenshot({ path: path.join(directory, 'review-passages-desktop.png'), fullPage: true });
  if (!real) {
    await page.getByRole('button', { name: 'Merge with next passage' }).first().click();
    assert.equal(await page.locator('textarea').count(), 1);
    await page.getByRole('button', { name: 'Remove this passage', exact: true }).click();
    assert.ok(await page.getByRole('button', { name: 'I approve this text', exact: true }).isDisabled());
    await saveEdits();
    check('merge_delete_and_empty_approval_guard');
  }
  await page.getByRole('button', { name: 'Enlarge video', exact: true }).click();
  assert.ok(await page.locator('.iris-review').evaluate(node => node.classList.contains('iris-expanded')));
  await page.getByRole('button', { name: 'Reduce video', exact: true }).click();
  await page.screenshot({ path: path.join(directory, 'review-desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel('Language', { exact: true }).selectOption('fr');
  await page.getByRole('heading', { name: 'Corrigez votre texte', exact: true }).waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await page.getByRole('button', { name: 'J’approuve ce texte', exact: true }).focus();
  await page.keyboard.press('Tab');
  assert.ok(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle !== 'none'));
  await page.screenshot({ path: path.join(directory, 'review-mobile-fr.png'), fullPage: true });
  check('mobile_french_keyboard_focus_video_controls');
  await page.getByRole('button', { name: 'Supprimer le brouillon et la vidéo locale', exact: true }).click();
  await page.getByRole('button', { name: 'Oui, supprimer ce brouillon', exact: true }).click();
  await page.getByText('Brouillon et vidéo locale supprimés. Sign-Speak a accepté la demande de suppression du fichier.', { exact: true }).waitFor({ timeout: 90000 });
  await assert.rejects(fs.stat(store.videoPath(draft.id)), { code: 'ENOENT' });
  if (real) assert.equal(events.filter(event => event.operation === 'delete_file').length, 1);
  check('local_deletion_and_provider_deletion_request');
  if (!real) {
    await page.getByRole('button', { name: 'Filmer avec la caméra', exact: true }).click();
    await page.getByRole('button', { name: 'Arrêter l’enregistrement', exact: true }).waitFor();
    await page.waitForTimeout(3500);
    await page.getByRole('button', { name: 'Arrêter l’enregistrement', exact: true }).click();
    await page.locator('.iris-review video').waitFor();
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Envoyer pour obtenir une proposition en anglais', exact: true }).click({ timeout: 15000 });
    await page.getByRole('heading', { name: 'Corrigez votre texte', exact: true }).waitFor();
    const cameraDraft = (await service.list(token))[0];
    const data = await fs.readFile(store.videoPath(cameraDraft.id)); report.camera = inspectVideo(data);
    await fs.writeFile(path.join(directory, 'synthetic-camera.webm'), data);
    await service.remove(cameraDraft.id, token); await service.idle();
    check('synthetic_camera_recording_native_webm_validation');
  }
  assert.deepEqual(pageErrors, []);
  report.outcome = 'passed';
} catch (error) {
  report.outcome = 'failed'; report.errorCode = error.name || 'ERROR';
  // Assertion messages here refer to synthetic controls; remote errors never contain bodies.
  console.error(error); process.exitCode = 1;
} finally {
  await service.idle();
  await browser?.close(); await new Promise(resolve => server.close(resolve));
  await fs.writeFile(path.join(directory, 'result.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.log(`IRIS_BROWSER_${report.outcome?.toUpperCase()} ${path.relative(root, directory).replaceAll('\\', '/')}`);
}
