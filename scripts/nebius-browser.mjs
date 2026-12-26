// Browser checks for the Nebius features, with a fake Nebius and a test sign-in. No secret, no
// network, and every word is invented. Needs a production build and Playwright's Chromium.
// Usage: node scripts/nebius-browser.mjs [screenshotDir]
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { signTestToken } from '../server/auth.js';

const shots = path.resolve(process.argv[2] || '_tmp/nebius-browser');
fs.mkdirSync(shots, { recursive: true });
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'nebius-browser-'));
const failures = [];
const check = (ok, name) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`); if (!ok) failures.push(name); };
const listen = server => new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));

// The fake translates by wrapping the text, keeps every word it is told to keep unless the story
// says LOSE, and answers each task in the shape its schema asks for.
const asked = [];
const fakeNebius = http.createServer((req, res) => {
  let raw = '';
  req.on('data', chunk => { raw += chunk; }).on('end', () => {
    const body = JSON.parse(raw || '{}'), user = body.messages?.at(-1).content || '', name = body.response_format?.json_schema?.name;
    asked.push({ name, user });
    let answer;
    if (name === 'words_to_keep') answer = { words: [{ term: 'zorali', kind: 'food', question: 'What should a reader from outside know about zorali?' }, { term: 'Mirefu', kind: 'place', question: 'Mirefu is a holy town, right?' }, { term: 'invented', kind: 'food', question: 'What is this?' }] };
    else {
      const story = user.split('Original story:\n')[1] || '';
      const notes = /Explanations to translate: (.+)/.exec(user);
      answer = { translation: `(Test translation) ${user.includes('LOSE') ? story.replaceAll('zorali', 'bread') : story}`, ...(name === 'locked_translation' ? { notes: JSON.parse(notes?.[1] || '[]').map(({ term, note }) => ({ term, note: `(Test translation) ${note}` })) } : {}) };
    }
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 }, choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(answer) } }] }));
  });
});
const pair = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwks = http.createServer((_req, res) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ keys: [{ ...pair.publicKey.export({ format: 'jwk' }), kid: 'browser-local-key', alg: 'RS256', use: 'sig' }] })); });
const [nebiusPort, jwksPort] = await Promise.all([listen(fakeNebius), listen(jwks)]);
const probe = http.createServer(); const port = await listen(probe); await new Promise(resolve => probe.close(resolve));
const origin = `http://127.0.0.1:${port}`;
const supabase = 'https://story-bridge-test.supabase.co';
const server = spawn(process.execPath, ['server/static-test-server.js'], { stdio: ['ignore', 'pipe', 'pipe'], env: {
  PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, TMP: process.env.TMP, HOST: '127.0.0.1', PORT: String(port),
  STORY_BACKEND: 'file', STORY_AUTH_MODE: 'account', STORY_NO_LISTEN: '0', STORY_SKIP_DOTENV: '1', STORY_ACCOUNT_DATA_DIR: path.join(work, 'account'), STORY_DATA_DIR: path.join(work, 'data'), STORY_UPLOAD_DIR: path.join(work, 'uploads'),
  STORY_JWKS_URL: `http://127.0.0.1:${jwksPort}/jwks.json`, SUPABASE_URL: supabase, SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fake_local_test_key_123456', SUPABASE_SECRET_KEY: 'sb_secret_fake_local_test_key_123456', SUPABASE_BUCKET: 'story-bridge-audio', STORY_EMAIL_CODE_SIGN_IN: 'true',
  STORY_BRIDGE_ADMIN_IDS: 'admin-user', AI_PROVIDER: 'nebius', NEBIUS_API_KEY: 'fake-local-key', NEBIUS_BASE_URL: `http://127.0.0.1:${nebiusPort}/v1/`,
} });
let log = ''; server.stdout.on('data', chunk => { log += chunk; }); server.stderr.on('data', chunk => { log += chunk; });
const token = sub => signTestToken({ sub, iss: `${supabase}/auth/v1`, aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600, email: `${sub}@example.test` }, pair.privateKey, 'browser-local-key');
const call = async (method, url, body, sub) => {
  const form = body instanceof FormData;
  const response = await fetch(origin + url, { method, headers: { ...(form ? {} : { 'content-type': 'application/json' }), ...(sub ? { authorization: `Bearer ${token(sub)}` } : {}) }, body: form ? body : body && JSON.stringify(body) });
  return { status: response.status, body: await response.json().catch(() => null) };
};
let browser;
async function openPage({ user, width = 1280, height = 900, language = 'en' } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, locale: 'en-US' });
  const session = user && { access_token: token(user), refresh_token: 'synthetic-refresh', token_type: 'bearer', expires_at: 4102444800, user: { id: user, aud: 'authenticated', app_metadata: { provider: 'email' }, user_metadata: { story_bridge_welcome_completed: true }, created_at: '2026-01-01T00:00:00Z' } };
  await context.addInitScript(([value, code]) => { if (value) localStorage.setItem('sb-story-bridge-test-auth-token', JSON.stringify(value)); localStorage.setItem('story-bridge-ui-language', code); }, [session, language]);
  await context.route(url => url.origin !== origin, route => route.request().url().startsWith(supabase) ? route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(session?.user || {}) }) : route.abort());
  const page = await context.newPage(); page.setDefaultTimeout(10_000);
  page.on('pageerror', error => { failures.push(`page error: ${error.message}`); console.log(`FAIL page error: ${error.message}`); });
  page.fits = async name => check(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${name} has no sideways scroll at ${width}px`);
  page.shot = name => page.screenshot({ path: path.join(shots, `${name}-${width}.png`), fullPage: true });
  return page;
}

async function author(width) {
  const user = `author-${width}`, tag = `author at ${width}px`;
  const TEXT = `My aunt brought zorali to Mirefu. We ate zorali together. (${width})`;
  const suggestCalls = () => asked.filter(item => item.name === 'words_to_keep' && item.user.includes(`(${width})`)).length;
  await call('PUT', '/api/account/profile', { displayName: 'Test Author' }, user);
  const page = await openPage({ user, width });
  await page.goto(`${origin}/share`);
  await page.getByLabel('Language told in').fill('English');
  await page.getByRole('button', { name: 'Continue to your story' }).click();
  await page.getByLabel('Post title').fill('Synthetic title');
  await page.getByLabel('Your story', { exact: true }).fill(TEXT);
  await page.getByRole('heading', { name: 'Words to keep' }).waitFor();
  check(await page.getByText(/Pressing this button sends your story to Nebius/).isVisible(), `${tag}: says what is sent before anything is sent`);
  check(suggestCalls() === 0, `${tag}: nothing is sent before the button`);
  await page.getByRole('button', { name: 'Find words to keep' }).click();
  await page.getByRole('button', { name: 'Keep: zorali' }).waitFor();
  check(await page.getByText('What should a reader from outside know about this word?').isVisible() && !await page.getByText(/holy town/).count(), `${tag}: a question that explains is replaced`);
  check(!await page.getByText('invented').count(), `${tag}: a word that is not in the story is dropped`);
  await page.getByRole('button', { name: 'Keep: zorali' }).focus(); await page.keyboard.press('Enter');
  await page.getByLabel('Your explanation (optional)').fill('My own words about zorali.');
  await page.getByRole('button', { name: 'Skip: Mirefu' }).click();
  await page.getByLabel('Add a word from your story').fill('Nowhere'); await page.keyboard.press('Enter');
  check(await page.getByText(/This word is not in your story/).isVisible(), `${tag}: a word from elsewhere is refused`);
  await page.getByLabel('Add a word from your story').fill('Mirefu'); await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Remove: Mirefu' }).waitFor();
  await page.fits(`${tag}: words to keep`); await page.shot('author-keep');
  await page.getByRole('button', { name: 'Continue to translation' }).click();
  await page.getByRole('button', { name: 'Continue to review' }).click();
  await page.locator('input[name="share-audience"][value="public"]').check();
  await page.locator('#share-consent').check();
  await page.getByRole('button', { name: 'Save draft and open review' }).click();
  await page.getByRole('heading', { name: 'Review your story' }).waitFor().catch(async error => { await page.shot('author-stuck'); throw new Error(`${error.message}\n${(await page.locator('main').innerText()).slice(-700)}`); });
  const saved = (await call('GET', '/api/mine', undefined, user)).body[0];
  const story = (await call('GET', `/api/stories/${saved.id}`, undefined, user)).body;
  check(JSON.stringify(story.keeps) === JSON.stringify([{ term: 'zorali', kind: 'food', note: 'My own words about zorali.' }, { term: 'Mirefu', kind: 'other', note: '' }]), `${tag}: words and note are saved with the story`);
  await page.getByRole('button', { name: 'Approve and share' }).click();
  check(await page.getByText('Answer this question before sharing.').isVisible() && await page.evaluate(() => document.activeElement?.id === 'open-to-anyone-yes'), `${tag}: the question must be answered`);
  await page.getByLabel('I am not sure').check();
  check(await page.getByText(/Your story will stay private to you/).isVisible() && await page.getByRole('button', { name: 'Approve for only me' }).isVisible(), `${tag}: "not sure" keeps the story private`);
  await page.fits(`${tag}: review`); await page.shot('author-review');
  await page.getByRole('button', { name: 'Approve for only me' }).click();
  await page.getByRole('heading', { name: 'My stories' }).waitFor();
  const after = (await call('GET', `/api/stories/${saved.id}`, undefined, user)).body;
  check(after.visibility === 'private', `${tag}: the story is private on the server`);
  await page.context().close();
}

const FLOWS = { author: [() => author(1280), () => author(360)] };
const only = process.env.ONLY?.split(',') || Object.keys(FLOWS);
try {
  for (let index = 0; ; index++) {
    if (await fetch(`${origin}/api/account/config`).then(response => response.ok, () => false)) break;
    if (index > 100) throw new Error(`The test server did not start.\n${log.slice(-800)}`);
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  browser = await chromium.launch();
  await Promise.all(only.flatMap(name => FLOWS[name]).map(run => run().catch(error => { failures.push(error.message); console.log(`FAIL ${error.message.slice(0, 900)}`); })));
} catch (error) { failures.push(error.message); console.log(`FAIL ${error.message}`); }
finally { await browser?.close(); server.kill(); fakeNebius.close(); jwks.close(); fs.rmSync(work, { recursive: true, force: true }); }
console.log(failures.length ? `\nNebius browser checks FAILED (${failures.length})` : '\nNebius browser checks passed');
process.exit(failures.length ? 1 : 0);
