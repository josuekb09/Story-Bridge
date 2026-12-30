// Browser checks for the Nebius features and reactions, with a fake Nebius and a test sign-in. No secret, no
// network, and every word is invented. Needs a production build and Playwright's Chromium.
// Usage: node scripts/nebius-browser.mjs [screenshotDir]
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { generateVAPIDKeys } from 'web-push';
import { signTestToken } from '../server/auth.js';

const shots = path.resolve(process.argv[2] || '_tmp/nebius-browser');
fs.mkdirSync(shots, { recursive: true });
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'nebius-browser-'));
fs.writeFileSync(path.join(work, 'passages.json'), JSON.stringify([
  { id: 'synthetic', title: 'Synthetic passage', author: 'Test Author', permission: 'Synthetic test data', language: 'English', text: 'My aunt brought zorali to Mirefu.', keeps: [{ term: 'zorali', kind: 'food', note: 'My words.' }, { term: 'Mirefu', kind: 'place', note: '' }] },
  { id: 'later', placeholder: true, title: 'PLACEHOLDER', text: 'PLACEHOLDER' },
]));
const failures = [], vapid = generateVAPIDKeys();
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
    res.setHeader('content-type', 'application/json');
    // Texts that contain LINK are close to each other and far from everything else.
    if (req.url.endsWith('/embeddings')) return res.end(JSON.stringify({ usage: { prompt_tokens: 5, total_tokens: 5 }, data: body.input.map((text, index) => ({ index, embedding: text.includes('LINK') ? [1, 0] : [0, 1] })) }));
    let answer;
    if (name === 'story_bridge') answer = { choice: 1, theme: 'Shared bread', reason: 'Both invented stories mention bread.', quoteFrom: 'LINK one. We shared', quoteTo: 'LINK two. Nous avons' };
    else if (name === 'words_to_keep') answer = { words: [{ term: 'zorali', kind: 'food', question: 'What should a reader from outside know about zorali?' }, { term: 'Mirefu', kind: 'place', question: 'Mirefu is a holy town, right?' }, { term: 'invented', kind: 'food', question: 'What is this?' }] };
    else {
      const story = user.split('Original story:\n')[1] || '';
      const notes = /Explanations to translate: (.+)/.exec(user);
      answer = { translation: `(Test translation) ${user.includes('LOSE') ? story.replaceAll('zorali', 'bread') : story}`, ...(name === 'locked_translation' ? { notes: JSON.parse(notes?.[1] || '[]').map(({ term, note }) => ({ term, note: `(Test translation) ${note}` })) } : {}) };
    }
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
  STORY_JWKS_URL: `http://127.0.0.1:${jwksPort}/jwks.json`, SUPABASE_URL: supabase, SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fake_local_test_key_123456', SUPABASE_SECRET_KEY: 'sb_secret_fake_local_test_key_123456', SUPABASE_BUCKET: 'story-bridge-audio', STORY_EMAIL_CODE_SIGN_IN: 'true', STORY_GOOGLE_SIGN_IN: 'true',
  VAPID_PUBLIC_KEY: vapid.publicKey, VAPID_PRIVATE_KEY: vapid.privateKey, RESEND_API_KEY: 'fake-local-key', NOTIFY_FROM: 'Test <test@example.test>', // the first round of messages comes after this script has ended
  STORY_WRITE_RATE_LIMIT: '300',
  STORY_TRUST_PROXY: '1', // each synthetic author has their own address: see addressOf
  STORY_BRIDGE_ADMIN_IDS: 'admin-user', STORY_TRY_PASSAGES_FILE: path.join(work, 'passages.json'), AI_PROVIDER: 'nebius', NEBIUS_API_KEY: 'fake-local-key', NEBIUS_BASE_URL: `http://127.0.0.1:${nebiusPort}/v1/`,
} });
let log = ''; server.stdout.on('data', chunk => { log += chunk; }); server.stderr.on('data', chunk => { log += chunk; });
const token = sub => signTestToken({ sub, iss: `${supabase}/auth/v1`, aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600, email: `${sub}@example.test` }, pair.privateKey, 'browser-local-key');
const addresses = [], addressOf = sub => { if (!addresses.includes(sub)) addresses.push(sub); const at = addresses.indexOf(sub); return `198.51.${100 + (at >> 8)}.${at & 255}`; };
const call = async (method, url, body, sub) => {
  const form = body instanceof FormData;
  const response = await fetch(origin + url, { method, headers: { ...(form ? {} : { 'content-type': 'application/json' }), ...(sub ? { authorization: `Bearer ${token(sub)}`, 'x-forwarded-for': addressOf(sub) } : {}) }, body: form ? body : body && JSON.stringify(body) });
  return { status: response.status, body: await response.json().catch(() => null) };
};
let browser;
const sessionFor = (user, welcomed = true) => ({ access_token: token(user), refresh_token: 'synthetic-refresh', token_type: 'bearer', expires_at: 4102444800, user: { id: user, aud: 'authenticated', app_metadata: { provider: 'email' }, user_metadata: { story_bridge_welcome_completed: welcomed }, created_at: '2026-01-01T00:00:00Z' } });
async function openPage({ user, width = 1280, height = 900, language = 'en' } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, locale: 'en-US' });
  const session = user && sessionFor(user);
  await context.addInitScript(([value, code]) => { if (value) localStorage.setItem('sb-story-bridge-test-auth-token', JSON.stringify(value)); localStorage.setItem('story-bridge-ui-language', code); }, [session, language]);
  await context.route(url => url.origin !== origin, route => route.request().url().startsWith(supabase) ? route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(session?.user || {}) }) : route.abort());
  const page = await context.newPage(); page.setDefaultTimeout(30_000);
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
  await page.getByRole('button', { name: 'Find words to keep' }).waitFor(); // shown once the provider is known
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

// One public story with kept words. The second word has no explanation; the note holds HTML.
const NOTE = 'My words <img src=x onerror="window.hacked=1">';
async function publicStory(text, sub, language = 'English', keeps = [{ term: 'zorali', kind: 'food', note: NOTE }, { term: 'Mirefu', kind: 'place', note: '' }]) {
  await call('PUT', '/api/account/profile', { displayName: 'Test Author' }, sub);
  const form = new FormData();
  for (const [key, value] of Object.entries({ originalLanguage: language, title: 'Synthetic title', text, kind: 'story', section: 'stories', trustLabel: 'Told by a community member', licence: 'All rights reserved', region: '', people: '', tags: '', sources: '[]', access: 'Public', requestedVisibility: 'public', consentConfirmed: 'true', keeps: JSON.stringify(keeps) })) form.append(key, value);
  const made = await call('POST', '/api/stories', form, sub);
  if (made.status !== 201) throw new Error(`The test story was not created: ${JSON.stringify(made.body)}`);
  await call('PUT', `/api/stories/${made.body.id}`, { approve: true, visibility: 'public', requestedVisibility: 'public', access: 'Public', openToAnyone: 'yes' }, sub);
  const approved = await call('POST', `/api/admin/posts/${made.body.id}/approve`, {}, 'admin-user');
  if (approved.status !== 200) throw new Error(`The test story was not approved: ${approved.status}`);
  return made.body.id;
}

async function reader(width, language) {
  const tag = `reader at ${width}px in ${language}`;
  const id = await publicStory('My aunt brought zorali to Mirefu. We ate zorali together.', `reader-${width}-${language}`);
  const page = await openPage({ width, language });
  await page.goto(`${origin}/stories/${id}`);
  const original = page.locator('.story-detail-original > .story-text'), word = original.getByRole('button', { name: 'zorali' }).first();
  await word.waitFor();
  check(await original.getByRole('button').count() === 3, `${tag}: kept words are buttons in the original`);
  await word.focus(); await page.keyboard.press('Enter');
  const note = original.getByRole('note');
  check(/My words <img/.test(await note.innerText()) && !await page.evaluate(() => window.hacked) && !await page.locator('.kept-note img').count(), `${tag}: Enter opens the note, and HTML in it stays text`);
  check((await note.innerText()).includes('Test Author'), `${tag}: the note names the author`);
  await page.keyboard.press('Escape');
  check(!await note.count() && await word.evaluate(element => element === document.activeElement), `${tag}: Escape closes the note and keeps the place`);
  await word.click(); await page.locator('h1').click(); check(!await note.count(), `${tag}: a tap outside closes the note`);
  await page.locator('.read-in-language-select').selectOption(language === 'ar' ? 'ar' : 'fr');
  await page.locator('.read-in-language-button').click();
  const output = page.locator('.read-in-language-output'); await output.waitFor();
  if (language === 'en') {
    check(/Machine translation by Qwen\/\S+ on Nebius\. Not checked by a speaker\./.test(await output.innerText()), `${tag}: the label names the model`);
    check(await output.getByText('2 of 2 words kept.').isVisible(), `${tag}: the count is shown`);
  } else check(await output.getAttribute('dir') === 'rtl' && await page.evaluate(() => document.documentElement.dir) === 'rtl', `${tag}: the page and the translation run right to left`);
  await output.getByRole('button', { name: 'zorali' }).first().click();
  check(/\(Test translation\) My words/.test(await output.getByRole('note').innerText()), `${tag}: the translated note is shown`);
  await page.fits(`${tag}: story`); await page.shot(`reader-${language}`);
  await output.getByRole('button', { name: 'Mirefu' }).click();
  if (language === 'en') check(await output.getByRole('note').innerText() === 'The author kept this word.', `${tag}: a word without a note says so`);
  await page.context().close();
}

async function lostWord() {
  const id = await publicStory('LOSE. My aunt brought zorali home.', 'reader-lost', 'English', [{ term: 'zorali', kind: 'food', note: '' }]);
  const page = await openPage({ width: 360 });
  await page.goto(`${origin}/stories/${id}`);
  await page.locator('.read-in-language-select').selectOption('fr'); await page.locator('.read-in-language-button').click();
  const output = page.locator('.read-in-language-output'); await output.waitFor();
  check(/0 of 1 words kept\./.test(await output.innerText()) && /The translation changed this word\. The author wrote: zorali/.test(await output.innerText()), 'a changed word is shown to the reader');
  await page.context().close();
}

async function tryIt(width, language) {
  const tag = `/try at ${width}px in ${language}`, page = await openPage({ width, language });
  await page.goto(`${origin}/try`);
  await page.locator('.try-choices').waitFor();
  const target = page.locator('.try-page select').last(), run = page.locator('.try-page .actions .primary');
  await target.selectOption(language === 'ar' ? 'ar' : width === 360 ? 'fr' : 'es');
  await page.locator('.try-choices input').first().focus(); await page.keyboard.press('Space');
  check(!await page.locator('.try-choices input').first().isChecked(), `${tag}: a word can be switched off by keyboard`);
  await page.keyboard.press('Space');
  await run.focus(); await page.keyboard.press('Enter');
  await page.locator('.try-results').waitFor();
  check(await page.locator('.try-results .panel').count() === 2, `${tag}: both translations are shown`);
  check(await page.locator('.try-results .panel').nth(1).getByRole('button', { name: 'zorali' }).count() === 1, `${tag}: the kept word can be opened`);
  await page.locator('.try-results .panel').nth(1).getByRole('button', { name: 'zorali' }).click();
  await page.fits(tag); await page.shot(`try-${language}`);
  await page.locator('.try-choices input').first().click();
  check(!await page.locator('.try-results').count(), `${tag}: a result does not stay under other choices`);
  await page.locator('.try-page select').first().selectOption('later');
  check(await page.locator('.try-placeholder').isVisible() && !await run.count(), `${tag}: a placeholder is marked and cannot be run`);
  await page.context().close();
}

async function bridge() {
  const id = await publicStory('LINK one. We shared bread.', 'bridge-one', 'English', []);
  await publicStory('LINK two. Nous avons du pain.', 'bridge-two', 'French', []);
  for (const width of [1280, 360]) {
    const page = await openPage({ width }), box = page.locator('.story-bridge');
    await page.goto(`${origin}/stories/${id}`); await box.waitFor();
    check(/LINK one\. We shared/.test(await box.innerText()) && /LINK two\. Nous avons/.test(await box.innerText()), `bridge at ${width}px: both quotes are shown`);
    check(!await box.getByRole('button', { name: 'Hide this bridge' }).count(), `bridge at ${width}px: a visitor cannot hide it`);
    check(await box.getByRole('heading').innerText() === 'This story has a twin', `bridge at ${width}px: it is called a twin`);
    await box.getByRole('button', { name: 'Image of both stories' }).click(); await box.locator('.share-image img').waitFor();
    check(/LINK one[^]*LINK two/.test(await box.locator('.share-image img').getAttribute('alt')), `bridge at ${width}px: a picture of both quotes`);
    await page.fits('bridge'); await page.shot('bridge');
    await box.getByRole('link', { name: 'Read the other story' }).click();
    await page.getByText('LINK two. Nous avons du pain.').first().waitFor(); check(true, `bridge at ${width}px: the link opens the other story`);
    await page.goto(`${origin}/search?q=LINK`);
    await page.getByRole('button', { name: 'Search by meaning' }).click();
    const found = page.locator('.search-meaning .story-links li'); await found.first().waitFor();
    check(await found.count() === 2, `search by meaning at ${width}px: only close stories are listed`);
    await page.fits('search'); await page.shot('search'); await page.context().close();
  }
  const admin = await openPage({ user: 'admin-user' });
  await admin.goto(`${origin}/stories/${id}`);
  await admin.getByRole('button', { name: 'Hide this bridge' }).click();
  await admin.getByText('You hid the bridge on this story.').waitFor();
  check((await call('GET', `/api/stories/${id}/bridge`)).body.match === null, 'bridge: an administrator can hide it');
  await admin.context().close();
}

const reactionsOf = async (id, sub) => (await call('GET', `/api/reactions?ids=${id}`, undefined, sub)).body.reactions[id];
const LABELS = { en: ['Thank you', 'I learned something', 'This is my culture too'], fr: ['Merci', "J'ai appris quelque chose", "C'est aussi ma culture"] };
// On a card the three other reactions are in a small menu.
const reveal = async (page, card) => { await page.locator('.post:not(.skeleton)').first().waitFor(); for (let tries = 0; tries < 30 && !await card.count(); tries++) { await page.locator('.feed-more').click(); page.steps = (page.steps || 0) + 1; await page.waitForTimeout(150); } return card; }; // a feed shows a few stories at a time
const openReactions = async scope => { const opener = scope.locator('.reactions-open').first(); await opener.waitFor(); if (await opener.getAttribute('aria-expanded') !== 'true') { await opener.focus(); await opener.press('Enter'); } };
const buttons = (scope, language = 'en') => LABELS[language].map(name => scope.getByRole('button', { name }));

async function react(width, language) {
  const tag = `reactions at ${width}px in ${language}`, user = `react-${width}-${language}`, text = `REACT ${width} ${language}. A synthetic story.`;
  const id = await publicStory(text, `writer-${width}-${language}`, 'English', []);
  await publicStory('Another synthetic story.', `writer-${width}-${language}-2`, 'English', []);
  await call('PUT', `/api/stories/${id}/reactions/thanks`, { namesSeen: true }, 'someone-else');
  const page = await openPage({ user, width, language });
  const batches = []; page.on('request', request => { if (request.url().includes('/api/reactions?')) batches.push(request.url()); });
  await page.goto(`${origin}/discover`);
  const card = page.locator('article.post', { hasText: text }), [thanks, learned, culture] = buttons(card, language);
  await reveal(page, card); await openReactions(card); await thanks.waitFor();
  const cards = await page.locator('article.post').count();
  check(cards > 1 && batches.length <= 2 + (page.steps || 0) && batches.every(url => url.split(',').length > 1), `${tag}: a feed page asks for its counts together`); // once more when the sign-in is known
  check(await thanks.getAttribute('aria-pressed') === 'false' && /1$/.test(await thanks.innerText()), `${tag}: the count is shown and nothing is selected`);
  // The menu slides in: while it moves, the browser can answer 43.999996 px for a button of 44.
  await page.evaluate(() => Promise.all(document.getAnimations().filter(item => item.effect.getComputedTiming().iterations !== Infinity).map(item => item.finished.catch(() => {}))));
  const sizes = await Promise.all([thanks, learned, culture].map(button => button.boundingBox())), fits = sizes.every(box => box.height >= 43.9 && box.x >= 0 && box.x + box.width <= width);
  check(fits, `${tag}: every button is visible and big enough for a thumb${fits ? '' : ` ${JSON.stringify(sizes)}`}`);
  // The first reaction: the person is told that their name will be shown, and nothing is saved before they agree.
  const fr = language === 'fr', like = card.getByRole('button', { name: fr ? /^J'aime/ : /^Like/ }), agree = card.getByRole('button', { name: fr ? "D'accord, réagir" : 'OK, react' });
  check((await card.locator('.reactions button').first().innerText()).includes(fr ? "J'aime" : 'Like'), `${tag}: Like is the first button`);
  await like.focus(); await page.keyboard.press('Enter'); await agree.waitFor();
  check(await like.getAttribute('aria-pressed') === 'false' && (await reactionsOf(id, user)).mine.length === 0, `${tag}: nothing is saved before the person knows that the name is shown`);
  await page.fits(`${tag}: notice`); await card.screenshot({ path: path.join(shots, `reactions-notice-${language}-${width}.png`) });
  await page.keyboard.press('Escape'); await agree.waitFor({ state: 'detached' }); check(await like.evaluate(button => button === document.activeElement), `${tag}: Escape closes it and gives the focus back`);
  await like.click(); await agree.waitFor(); await page.keyboard.press('Enter');
  for (let tries = 0; tries < 100 && !(await reactionsOf(id, user)).mine.includes('like'); tries++) await page.waitForTimeout(50);
  await openReactions(card); const who = card.locator('.reactions-who'); await who.click(); await card.locator('.reactions-people dl').waitFor();
  check((await card.locator('.reactions-people').innerText()).includes(fr ? 'Membre de la communauté' : 'Community member') && !/someone-else|react-/.test(await card.locator('.reactions-people').innerHTML()), `${tag}: a tap shows who reacted, without a name for a profile that has none`);
  await page.fits(`${tag}: names`); await card.screenshot({ path: path.join(shots, `reactions-names-${language}-${width}.png`) }); await who.click();
  await thanks.focus(); await page.keyboard.press('Enter');
  check(await thanks.getAttribute('aria-pressed') === 'true' && /2$/.test(await thanks.innerText()), `${tag}: Enter selects it and the count changes at once`);
  await page.keyboard.press('Tab'); await page.keyboard.press('Space');
  check(await learned.getAttribute('aria-pressed') === 'true', `${tag}: Tab and Space reach the next one`);
  await page.fits(`${tag}: feed`); await card.scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(shots, `reactions-feed-${language}-${width}.png`) });
  // Undone only once it has been saved, or the check below could pass and fail by chance.
  for (let tries = 0; tries < 100 && !(await reactionsOf(id, user)).mine.includes('learned'); tries++) await page.waitForTimeout(50);
  await learned.click();
  for (let tries = 0; tries < 40 && JSON.stringify((await reactionsOf(id, user)).mine) !== '["like","thanks"]'; tries++) await page.waitForTimeout(50);
  check(JSON.stringify(await reactionsOf(id, user)) === JSON.stringify({ counts: { like: 1, thanks: 2, learned: 0, my_culture: 0 }, mine: ['like', 'thanks'] }), `${tag}: saved, and the second one undone`);
  await page.goto(`${origin}/stories/${id}`);
  const [onStory, , cultureOnStory] = buttons(page.locator('.story-detail'), language); await openReactions(page.locator('.story-detail')); await onStory.waitFor();
  check(await onStory.getAttribute('aria-pressed') === 'true', `${tag}: the story page shows my reaction`);
  await page.fits(`${tag}: story`); await page.shot(`reactions-story-${language}`);
  // Saving fails: the count goes back and the reader is told.
  let release; const held = new Promise(resolve => { release = resolve; });
  await page.route('**/reactions/my_culture', async route => { await held; await route.fulfill({ status: 503, contentType: 'application/json', body: '{}' }); });
  await cultureOnStory.click();
  check(await cultureOnStory.getAttribute('aria-pressed') === 'true', `${tag}: shown before the server answers`);
  release();
  const alert = page.locator('.reactions-error'); await alert.waitFor();
  check(await cultureOnStory.getAttribute('aria-pressed') === 'false' && !/\d/.test(await cultureOnStory.innerText()) && await alert.getAttribute('role') === 'alert', `${tag}: a failed save is undone with a message`);
  await page.context().close();
}

async function reactionsOff() {
  const id = await publicStory('REACT off. A synthetic story.', 'writer-off', 'English', []);
  const page = await openPage({ width: 360 });
  await page.route('**/api/reactions?*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ available: false, reactions: {} }) }));
  await page.goto(`${origin}/stories/${id}`);
  await page.getByText('REACT off. A synthetic story.').first().waitFor();
  await page.locator('.story-detail .reactions').waitFor({ state: 'detached' });
  check(true, 'reactions off: the buttons are hidden and the story opens');
  await page.context().close();
}

// how: 'code' signs in by email code, 'google' leaves the page and comes back to "/", 'new' is a new member with a welcome page.
async function reactSignIn(how) {
  const text = `REACT sign-in ${how}. A synthetic story.`, id = await publicStory(text, `writer-sign-${how}`, 'English', []);
  const page = await openPage({ width: how === 'code' ? 360 : 1280 });
  const session = { ...sessionFor(`visitor-${how}`, how !== 'new'), expires_in: 3600 };
  const json = body => ({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info, x-supabase-api-version' }, body: JSON.stringify(body) });
  await page.context().route(`${supabase}/auth/v1/**`, route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/authorize')) return route.fulfill({ status: 302, headers: { location: `${origin}/?code=synthetic-code` } });
    if (/\/(verify|token)$/.test(url.pathname)) return route.fulfill(json(session));
    return route.fulfill(json(url.pathname.endsWith('/user') ? { ...session.user, user_metadata: { story_bridge_welcome_completed: true } } : {}));
  });
  await page.goto(`${origin}/discover`);
  await openReactions(await reveal(page, page.locator('article.post', { hasText: text }))); await buttons(page.locator('article.post', { hasText: text }))[0].click();
  await page.getByText('Sign in to react. You will then come back to the story.').waitFor();
  check((await reactionsOf(id)).counts.thanks === 0, `sign in to react (${how}): nothing is counted for a visitor`);
  if (how === 'google') await page.getByRole('button', { name: /Google/ }).click();
  else {
    await page.getByRole('textbox', { name: /email/i }).fill('visitor@example.test'); await page.keyboard.press('Enter');
    await page.locator('.otp-digits input').first().waitFor();
    for (const input of await page.locator('.otp-digits input').all()) await input.fill('1');
  }
  if (how === 'new') {
    await page.getByLabel('Display name').fill('New Member'); await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Continue' }).click();
  }
  await page.waitForURL(`${origin}/stories/${id}`).catch(async error => { await page.screenshot({ path: path.join(shots, `react-sign-in-${how}-failed.png`) }); throw error; });
  const [thanks] = buttons(page.locator('.story-detail')); await openReactions(page.locator('.story-detail')); await thanks.click();
  await page.getByRole('button', { name: 'OK, react' }).click(); await page.locator('.reactions-notice').waitFor({ state: 'detached' });
  for (let tries = 0; tries < 100 && !(await reactionsOf(id)).counts.thanks; tries++) await page.waitForTimeout(50);
  await openReactions(page.locator('.story-detail'));
  check((await reactionsOf(id)).counts.thanks === 1 && await thanks.getAttribute('aria-pressed') === 'true', `sign in to react (${how}): back on the same story, and reacting works`);
  await page.context().close();
}

// The bell, the list, the question about email, and the two switches. The push service is a stand-in:
// headless Chromium has none, and no test may send a real message.
async function notifications(width, language) {
  const tag = `notifications at ${width}px in ${language}`, user = `bell-${width}-${language}`, fr = language === 'fr';
  const id = await publicStory(`BELL ${width}. A synthetic story.`, user, 'English', []);
  // The approval of this first post is the third one.
  for (const [kind, who] of [['learned', 'a'], ['learned', 'b'], ['thanks', 'a']]) await call('PUT', `/api/stories/${id}/reactions/${kind}`, { namesSeen: true }, `fan-${who}`);
  for (let tries = 0; tries < 60 && (await call('GET', '/api/notifications', undefined, user)).body.unread < 3; tries++) await new Promise(resolve => setTimeout(resolve, 50));
  const page = await openPage({ user, width, language });
  await page.addInitScript(() => {
    window.__push = { asked: 0, value: null };
    let permission = 'default';
    Object.defineProperty(Notification, 'permission', { get: () => permission });
    Notification.requestPermission = async () => { window.__push.asked += 1; permission = 'granted'; return permission; };
    PushManager.prototype.getSubscription = async () => window.__push.value;
    PushManager.prototype.subscribe = async options => { window.__push.key = options.applicationServerKey; window.__push.value = { endpoint: 'https://fcm.googleapis.com/fcm/send/browser-test', toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/browser-test', keys: { p256dh: 'p'.repeat(87), auth: 'a'.repeat(22) } }), unsubscribe: async () => { window.__push.value = null; return true; } }; return window.__push.value; };
  });
  let asks = 0; page.on('request', request => { if (request.url().endsWith('/api/notifications')) asks += 1; });
  await page.goto(`${origin}/discover`);
  const bell = page.locator('.app-header-bell:visible'); await bell.locator('.app-bell-count').waitFor();
  check(/^Notifications\s*3?\s*3 (unread|non lues)$/.test((await bell.textContent()).trim()) && (await bell.textContent()).includes(fr ? 'non lues' : 'unread') && await bell.locator('.app-bell-count').innerText() === '3', `${tag}: the bell says how many are unread`);
  const box = await bell.boundingBox(); check(box.width >= 44 && box.height >= 44 && box.x >= 0 && box.x + box.width <= width, `${tag}: the bell is visible and big enough for a thumb`);
  await page.fits(`${tag}: header`);
  await page.goto(`${origin}/mine`); // asked where it is about the person's own stories
  const ask = page.getByRole('button', { name: fr ? 'Non merci' : 'No thanks' }); await ask.waitFor(); await page.shot(`notifications-ask-${language}`); await ask.click(); await ask.waitFor({ state: 'detached' });
  await page.reload(); await bell.waitFor(); await page.waitForTimeout(300);
  check(await ask.count() === 0, `${tag}: the question about email is asked once`);
  const before = asks; await page.waitForTimeout(1500); check(asks === before, `${tag}: no polling`);
  await bell.focus(); await page.keyboard.press('Enter');
  const learned = page.getByRole('link', { name: fr ? /2 personnes ont appris/ : /2 people learned something/ }); await learned.waitFor();
  check(!/fan-/.test(await page.content()), `${tag}: nobody is named`);
  await page.fits(`${tag}: list`); await page.shot(`notifications-list-${language}`);
  await learned.click(); await page.waitForURL(`${origin}/stories/${id}`);
  await page.waitForFunction(() => document.querySelector('.app-bell-count')?.textContent === '2');
  check(true, `${tag}: opening the story marks it as read`);
  // The page asks for the list, and the slow answer arrives after everything was marked as read.
  await page.locator('.story-detail').waitFor();
  let answerNow, late; const slow = new Promise(resolve => { answerNow = resolve; });
  await page.route('**/api/notifications', async route => { const response = await route.fetch(); late = true; await slow; await route.fulfill({ response }); }, { times: 1 });
  await bell.click(); for (let tries = 0; tries < 100 && !late; tries++) await page.waitForTimeout(20);
  await page.getByRole('button', { name: fr ? 'Tout marquer comme lu' : 'Mark all as read' }).click();
  await page.locator('.app-bell-count:visible').waitFor({ state: 'detached' }); answerNow(); await page.waitForTimeout(400);
  check(late && await page.locator('.app-bell-count').count() === 0, `${tag}: a slow answer does not bring the old number back`);
  check((await call('GET', '/api/notifications', undefined, user)).body.unread === 0, `${tag}: mark all as read is saved`);
  await page.goto(`${origin}/notifications`); await learned.waitFor(); check(new URL(page.url()).pathname === '/notifications', `${tag}: the address of a push message opens the list, and stays`);
  await page.goto(`${origin}/profile`); await page.locator('#account-settings summary').click();
  const phone = page.getByRole('button', { name: fr ? 'Me prévenir sur ce téléphone' : 'Notify me on this phone' }); await phone.waitFor();
  check(await page.evaluate(() => window.__push.asked) === 0, `${tag}: permission is not asked before the button`);
  await phone.click(); const off = page.getByRole('button', { name: fr ? 'Ne plus me prévenir sur ce téléphone' : 'Stop notifications on this phone' }); await off.waitFor();
  check(await page.evaluate(() => window.__push.key) === vapid.publicKey, `${tag}: the phone is connected with the public key`);
  const email = page.getByRole('checkbox', { name: fr ? "M'écrire quand on réagit" : 'Email me when people respond' }); await email.check();
  await page.waitForFunction(() => !document.querySelector('.notify-check input').disabled);
  check((await call('GET', '/api/notifications', undefined, user)).body.email === true, `${tag}: the email switch is saved`);
  await page.fits(`${tag}: settings`); await page.shot(`notifications-settings-${language}`);
  const removed = page.waitForRequest(request => request.method() === 'DELETE' && request.url().endsWith('/api/notifications/devices'));
  await page.locator('.app-avatar-button').click(); await page.locator('.app-avatar-dropdown').getByRole('button', { name: fr ? 'Se déconnecter' : 'Sign out' }).click();
  check((await (await removed).response()).status() === 204, `${tag}: signing out disconnects this phone`);
  await page.locator('a[href="/messages"]:visible').waitFor({ state: 'detached' });
  await page.context().close();
}

// A reader leaves a few words, the author decides, and a visitor sees only what was accepted.
async function messages(width, language) {
  const tag = `comments at ${width}px in ${language}`, fr = language === 'fr', [author, reader] = [`msg-author-${width}`, `msg-reader-${width}`];
  const id = await publicStory(`WORDS ${width}. A synthetic story.`, author, 'English', []);
  await call('PUT', '/api/account/profile', { displayName: 'Test Reader' }, reader); await call('PUT', '/api/account/profile', { displayName: 'Test Author' }, author);
  const url = `${origin}/stories/${id}`, open = async options => { const page = await openPage({ width, language, ...options }); await page.goto(url); await page.locator('.messages').waitFor(); return page; };
  const page = await open({ user: reader }), field = page.getByLabel(fr ? 'Écrire un commentaire' : 'Write a comment'), send = page.getByRole('button', { name: fr ? 'Envoyer' : 'Send', exact: true });
  check(await page.getByText(fr ? /Votre nom, Test Reader, est affiché/ : /Your name, Test Reader, is shown with it/).isVisible(), `${tag}: says which name is shown before sending`);
  await field.fill('Look at example.com'); await send.click();
  check(await page.locator('.messages [role=alert]').innerText() === (fr ? 'Un commentaire ne peut pas contenir de lien.' : 'A comment cannot contain a link.'), `${tag}: a link is refused with a reason`);
  await field.fill('This touched me. (synthetic)'); await field.press('Tab'); await page.keyboard.press('Enter');
  await page.locator('.messages-list li').waitFor(); check(await field.inputValue() === '', `${tag}: sent with the keyboard`);
  const visitor = await open(); await visitor.getByText('This touched me. (synthetic)').waitFor(); check(await visitor.locator('.messages form').count() === 0, `${tag}: a visitor sees it at once`);
  await page.getByRole('button', { name: fr ? 'Modifier: Test Reader' : 'Edit: Test Reader' }).click();
  const change = page.getByLabel(fr ? 'Modifier votre commentaire' : 'Edit your comment'); await change.fill('This touched me a lot. (synthetic)'); await page.locator('.messages').getByRole('button', { name: fr ? 'Enregistrer' : 'Save', exact: true }).click();
  check(await page.locator('.messages-meta', { hasText: fr ? 'modifié' : 'edited' }).waitFor().then(() => true, () => false) && await page.locator('.messages-text').innerText() === 'This touched me a lot. (synthetic)', `${tag}: the writer can edit it, and readers can see that it was edited`);
  await page.fits(`${tag}: writer`); await page.locator('.messages').screenshot({ path: path.join(shots, `messages-writer-${language}-${width}.png`) });
  const own = await open({ user: author }); await own.getByRole('button', { name: fr ? 'Répondre: Test Reader' : 'Reply: Test Reader' }).click();
  await own.getByLabel(fr ? 'Répondre à Test Reader' : 'Reply to Test Reader').fill('Thank you. (synthetic)'); await own.keyboard.press('Tab'); await own.keyboard.press('Enter');
  await own.locator('.messages-replies li').waitFor(); check(await own.locator('.messages-badge').innerText() === (fr ? 'Auteur' : 'Author'), `${tag}: the author replies under the comment, and is marked as the author`);
  await own.fits(`${tag}: author`); await own.locator('.messages').screenshot({ path: path.join(shots, `messages-author-${language}-${width}.png`) });
  const buttons = await own.locator('.messages-actions > button').all(); check((await Promise.all(buttons.map(button => button.boundingBox()))).every(box => box.height >= 44 && box.x >= 0 && box.x + box.width <= width), `${tag}: every choice is visible and big enough for a thumb`);
  // Approve first: a new comment waits, and the earlier ones stay.
  const choice = name => own.getByRole('radio', { name }), chosen = async name => { await choice(name).check(); await own.waitForFunction(() => !document.querySelector('.comment-choice').disabled); };
  await chosen(fr ? /J'approuve chacun/ : /I approve each one/);
  await page.reload(); await page.locator('.messages-list li').first().waitFor(); await field.fill('A second one. (synthetic)'); await send.click(); await page.locator('.messages .is-waiting').waitFor();
  await visitor.reload(); await visitor.getByText('This touched me a lot. (synthetic)').waitFor(); check(await visitor.getByText('A second one. (synthetic)').count() === 0, `${tag}: with "approve first" a visitor does not see a new one yet`);
  await own.reload(); await own.getByRole('button', { name: fr ? 'Accepter: Test Reader' : 'Accept: Test Reader' }).click(); await own.locator('.messages .is-waiting').waitFor({ state: 'detached' });
  await visitor.reload(); await visitor.getByText('A second one. (synthetic)').waitFor(); check(true, `${tag}: accepted, so a visitor sees it`);
  await own.getByRole('button', { name: fr ? 'Bloquer cette personne: Test Reader' : 'Block this person: Test Reader' }).first().click();
  await own.getByRole('button', { name: fr ? 'Oui, bloquer' : 'Yes, block' }).click(); await own.locator('.messages > .messages-list').waitFor({ state: 'detached' });
  await field.fill('Again'); await send.click(); check(await page.locator('.messages > [role=alert]').innerText() === (fr ? "Ce récit n'accepte pas de commentaires." : 'This story takes no comments.'), `${tag}: a blocked person cannot write`);
  await own.goto(`${origin}/profile`); await own.locator('#account-settings summary').click(); await own.getByRole('button', { name: fr ? 'Débloquer: Test Reader' : 'Unblock: Test Reader' }).click(); await own.locator('.blocked-people').waitFor({ state: 'detached' });
  check(true, `${tag}: and can be unblocked in the profile`);
  await own.goto(url); await own.locator('.comment-choice').waitFor(); await chosen(fr ? /Pas de commentaires/ : /No comments/);
  await visitor.reload(); await visitor.locator('.story-detail').waitFor(); await visitor.waitForTimeout(400); check(await visitor.locator('.messages').count() === 0, `${tag}: turned off by the author`);
  await Promise.all([page, visitor, own].map(item => item.context().close()));
}

// The links on a profile and the page of a storyteller.
async function contact(width, language) {
  const tag = `links at ${width}px in ${language}`, fr = language === 'fr', author = `link-author-${width}`;
  const id = await publicStory(`CONTACT ${width}. A synthetic story.`, author, 'English', []);
  await call('PUT', '/api/account/profile', { displayName: 'Test Author' }, author);
  const own = await openPage({ user: author, width, language }); await own.goto(`${origin}/profile`);
  const insta = own.getByLabel('Instagram'), save = own.getByRole('button', { name: fr ? 'Enregistrer les liens' : 'Save links' }); await insta.waitFor();
  check(await insta.inputValue() === '' && await own.locator('.profile-links-form input').count() === 5, `${tag}: five fields, all empty`);
  await insta.fill('https://example.com/me'); await save.click();
  check(await insta.getAttribute('aria-invalid') === 'true' && await insta.evaluate(field => field === document.activeElement), `${tag}: an address of another site is refused, and the field gets the focus`);
  await insta.fill('instagram.com/test.author'); await save.click(); await own.locator('.profile-links-form .success').waitFor();
  check(await insta.inputValue() === 'https://instagram.com/test.author', `${tag}: saved as a full https address`);
  await own.fits(`${tag}: profile`); await own.locator('.profile-links-form').screenshot({ path: path.join(shots, `links-profile-${language}-${width}.png`) });
  await own.getByRole('button', { name: fr ? 'Modifier le profil' : 'Edit profile' }).click(); await own.getByLabel(fr ? 'Pays' : 'Country').fill('Call +27 82 123 4567'); await own.locator('.contact-warning').waitFor();
  check(true, `${tag}: a phone number in the profile gives a warning`);
  const visitor = await openPage({ width, language }); await visitor.goto(`${origin}/stories/${id}`); await visitor.locator('.storyteller-link').click(); await visitor.waitForURL(`${origin}/storyteller/${id}`);
  await visitor.getByRole('heading', { level: 1, name: 'Test Author' }).waitFor(); check(await visitor.locator('.author-links').count() === 0, `${tag}: a visitor sees the page of the storyteller without links`);
  const reader = await openPage({ user: `link-reader-${width}`, width, language }); await reader.goto(`${origin}/stories/${id}`); const link = reader.locator('.author-links a'); await link.waitFor();
  check(await link.getAttribute('href') === 'https://instagram.com/test.author' && /nofollow/.test(await link.getAttribute('rel')) && /noopener/.test(await link.getAttribute('rel')) && (await link.boundingBox()).height >= 44, `${tag}: a signed-in person sees the link on the story`);
  await reader.goto(`${origin}/storyteller/${id}`); await link.waitFor(); await reader.fits(`${tag}: storyteller`); await reader.shot(`storyteller-${language}`);
  await reader.locator('.story-links a').first().click(); await reader.waitForURL(`${origin}/stories/${id}`); check(true, `${tag}: and their stories open from there`);
  await Promise.all([own, visitor, reader].map(item => item.context().close()));
}

// The pictures are drawn with the page's own fonts, then every line is measured again: nothing may
// leave its box, in any script. The words are invented or repeated on purpose; they are not stories.
async function images() {
  const page = await openPage({ width: 1280 });
  await page.route('**/__test/story-image.js', route => route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync('src/lib/story-image.js', 'utf8') }));
  await page.goto(`${origin}/discover`);
  const samples = { latin: 'Ẹ káàárọ̀ ŋɔŋlɔ ɖevi. Lobola, ǃXóõ and ŵ. ', ethiopic: 'ሰላም ለዓለም። ', arabic: 'السلام عليكم ورحمة الله. ', nko: 'ߒߞߏ ߛߓߍ. ', tifinagh: 'ⵜⴰⵎⴰⵣⵉⵖⵜ ⵜⵉⴼⵉⵏⴰⵖ. ', adlam: '𞤀𞤣𞤤𞤢𞤥 𞤆𞤵𞤤𞤢𞤪. ', vai: 'ꕙꔤ ꕙꔤ. ', chinese: '你好世界你好世界。', noSpaces: 'supercalifragilistic'.repeat(12) };
  for (const [name, sample] of Object.entries(samples)) for (const format of ['portrait', 'square']) for (const repeat of [1, 30]) {
    const long = sample.repeat(repeat), result = await page.evaluate(async ([format, title, long, word]) => {
      const { drawStory } = await import('/__test/story-image.js'), canvas = document.createElement('canvas');
      const plan = await drawStory(canvas, format, [{ kind: 'title', text: title }, { kind: 'quote', text: long }, { kind: 'word', text: word }, { kind: 'note', text: long }, { kind: 'byline', text: `${title} · Language` }, { kind: 'address', text: 'story-bridge.example/stories/00000000-0000-0000-0000-000000000000' }]);
      const pen = canvas.getContext('2d'); let bad = 0, last = plan.start - 1;
      for (const line of plan.lines) { pen.font = line.font; const size = pen.measureText(line.text); if (size.width > line.maxWidth + 1 || line.top < last - 1 || line.size < 20) bad += 1; const middle = (line.top + line.bottom) / 2; if (middle - size.actualBoundingBoxAscent < line.top - line.size * .3 || middle + size.actualBoundingBoxDescent > line.bottom + line.size * .3) bad += 1; last = line.bottom; }
      return { bad, inside: plan.bottom <= plan.end + 1, kinds: new Set(plan.lines.map(line => line.kind)).size, png: canvas.toDataURL('image/png') };
    }, [format, sample.trim().slice(0, 60), long, sample.trim().slice(0, 20)]);
    if (result.bad || !result.inside || result.kinds !== 6) check(false, `image ${name} ${format} x${repeat}: bad ${result.bad}, inside ${result.inside}, parts ${result.kinds}`);
    if (['ethiopic', 'arabic', 'latin'].includes(name)) fs.writeFileSync(path.join(shots, `image-${name}-${format}-${repeat}.png`), Buffer.from(result.png.split(',')[1], 'base64'));
  }
  check(true, 'images: 9 scripts, short and long, in both shapes were measured');
  await page.context().close();
}

async function answers(width, language) {
  const tag = `share and answer at ${width}px in ${language}`, fr = language === 'fr', [first, second] = [`ans-first-${width}`, `ans-second-${width}`];
  const id = await publicStory(`FIRST ${width}. She brought zorali to Mirefu. We sang all night.`, first);
  await call('PUT', '/api/account/profile', { displayName: 'Second Author' }, second);
  const page = await openPage({ user: second, width, language });
  await page.addInitScript(() => { window.__shared = []; Object.defineProperty(navigator, 'canShare', { value: data => !!data.files?.length }); Object.defineProperty(navigator, 'share', { value: async data => { window.__shared.push([data.files[0].type, data.files[0].size, data.text]); } }); });
  await page.goto(`${origin}/stories/${id}`);
  const whatsapp = page.getByRole('link', { name: fr ? 'Partager sur WhatsApp' : 'Share on WhatsApp' }); await whatsapp.waitFor();
  check(decodeURIComponent(await whatsapp.getAttribute('href')).endsWith(`${origin}/stories/${id}`), `${tag}: WhatsApp gets the address`);
  await page.getByRole('button', { name: fr ? 'Partager en image' : 'Share as image' }).click();
  const picture = page.locator('.share-image img'); await picture.waitFor();
  check(/zorali/.test(await picture.getAttribute('alt')) && /FIRST/.test(await picture.getAttribute('alt')), `${tag}: the picture has the line, the word and a text for screen readers`);
  const before = await picture.getAttribute('src');
  await page.getByLabel(fr ? 'Phrase du récit' : 'Line from the story').selectOption('2'); await page.getByLabel(fr ? 'Carrée, pour les publications' : 'Square, for posts').check();
  await page.waitForFunction(old => { const image = document.querySelector('.share-image img'); return image && image.src !== old && image.naturalWidth === image.naturalHeight && /We sang/.test(image.alt); }, before);
  check(true, `${tag}: another line and shape make a new picture`);
  await page.fits(`${tag}: image`); await page.locator('.share-image').screenshot({ path: path.join(shots, `share-image-${language}-${width}.png`) });
  await page.locator('.share-image').getByRole('button', { name: fr ? 'Partager' : 'Share', exact: true }).click(); await page.waitForFunction(() => window.__shared.length === 1);
  const [[type, size, words]] = await page.evaluate(() => window.__shared); check(type === 'image/png' && size > 10_000 && words.includes(`/stories/${id}`), `${tag}: the share sheet gets a PNG and the address`);
  await page.locator('.share-image').getByRole('button', { name: fr ? 'Fermer' : 'Close' }).click();
  await page.getByRole('button', { name: fr ? 'Répondre par votre récit' : 'Answer with your own story' }).click();
  await page.getByText(fr ? 'Vous répondez à ce récit' : 'You are answering this story').waitFor(); check(true, `${tag}: Share says which story is answered`);
  await page.fits(`${tag}: share form`);
  // The form itself is checked elsewhere; here the answer is sent the way the form sends it.
  const form = new FormData(); for (const [key, value] of Object.entries({ originalLanguage: 'French', text: `SECOND ${width}. Un récit inventé.`, title: 'Synthetic answer', kind: 'story', section: 'stories', region: '', people: '', tags: '', sources: '[]', requestedVisibility: 'public', trustLabel: 'Told by a community member', licence: 'All rights reserved', access: 'Public', consentConfirmed: 'true', openToAnyone: 'yes', answersTo: id })) form.append(key, value);
  const answer = (await call('POST', '/api/stories', form, second)).body;
  check((await call('GET', `/api/stories/${id}/around`)).body.answers.length === 0, `${tag}: a draft is not shown as an answer`);
  await call('PUT', `/api/stories/${answer.id}`, { approve: true, visibility: 'public', openToAnyone: 'yes' }, second); await call('POST', `/api/admin/posts/${answer.id}/approve`, undefined, 'admin-user');
  await page.evaluate(() => { for (const key of Object.keys(localStorage)) if (key.startsWith('story-bridge-share-draft')) localStorage.removeItem(key); });
  const visitor = await openPage({ width, language });
  await visitor.goto(`${origin}/stories/${id}`); await visitor.locator('.story-answers').getByRole('link', { name: 'Synthetic answer' }).click(); await visitor.waitForURL(`${origin}/stories/${answer.id}`);
  await visitor.locator('.story-answers').getByText(fr ? 'Ce récit répond à :' : 'This story answers:').waitFor(); check(true, `${tag}: both stories show the link`);
  await visitor.fits(`${tag}: answers`); await visitor.locator('.story-answers').screenshot({ path: path.join(shots, `answers-${language}-${width}.png`) });
  await Promise.all([page.context().close(), visitor.context().close()]);
}

// A speaker offers to check, corrects what is on screen, an administrator accepts it, a visitor reads it.
async function checkers(width, language, target) {
  const fr = language === 'fr', tag = `checkers at ${width}px in ${language}`, speaker = `check-speaker-${width}`, title = `Needs a speaker ${width}`;
  const id = await publicStory(`CHECK ${width}. My aunt brought zorali to Mirefu.`, `check-author-${width}`);
  await call('PUT', `/api/stories/${id}`, { title }, `check-author-${width}`);
  await call('PUT', '/api/account/profile', { displayName: 'Synthetic Speaker', languages: [target === 'ar' ? 'Arabic' : 'French', 'isiZulu'] }, speaker);
  const page = await openPage({ user: speaker, width, language });
  await page.goto(`${origin}/checkers`);
  await page.locator('.checkers-language select').selectOption(target);
  const link = page.getByRole('link', { name: title }); await link.waitFor();
  await page.locator('.check-offer input').check();
  await page.waitForFunction(() => { const box = document.querySelector('.check-offer input'); return box?.checked && !box.disabled; });
  check((await call('GET', '/api/account/checker', undefined, speaker)).body.offers === true, `${tag}: the offer is saved`);
  check(new URL(page.url()).pathname === '/checkers', `${tag}: the address of the list stays`);
  await page.fits(`${tag}: list`); await page.shot(`checkers-list-${language}`);
  await link.focus(); await page.keyboard.press('Enter'); await page.waitForURL(`${origin}/stories/${id}`);
  check(await page.locator('.read-in-language-select').inputValue() === target, `${tag}: the story opens with the chosen language`);
  await page.locator('.read-in-language-button').click(); await page.locator('.read-in-language-output').waitFor();
  await page.locator('.check-translation button').click();
  const box = page.locator('.check-translation textarea');
  check(/^\(Test translation\)/.test(await box.inputValue()) && await box.getAttribute('dir') === (target === 'ar' ? 'rtl' : 'ltr'), `${tag}: the machine text is the start, in the right direction`);
  const boxes = page.locator('.check-translation input[type=checkbox]');
  check(!await boxes.nth(0).isChecked() && !await boxes.nth(1).isChecked(), `${tag}: nothing is agreed in advance`);
  await box.fill(`Synthetic version ${width} with zorali`);
  check(await page.locator('.check-translation .kept-lost').count() === 1 && /Mirefu/.test(await page.locator('.check-translation .kept-lost').innerText()), `${tag}: a changed word is named while writing`);
  await page.fits(`${tag}: form`); await page.shot(`checkers-form-${language}`);
  if (!fr) await boxes.nth(0).check();
  await page.locator('.check-translation button.primary').click(); await page.locator('.check-translation [role=status]').waitFor();
  check((await call('GET', `/api/stories/${id}/checked/${target}`)).body.checked === null, `${tag}: a version that is waiting is not public`);
  const admin = await openPage({ user: 'admin-user', width });
  await admin.goto(`${origin}/admin`); await admin.getByRole('tab', { name: 'Translations' }).click();
  const row = admin.locator('.admin-checked article').filter({ hasText: title }); await row.waitFor();
  await admin.fits(`${tag}: queue`); await admin.shot(`checkers-admin-${language}`);
  await row.getByRole('button', { name: 'Accept', exact: true }).click(); await row.waitFor({ state: 'detached' });
  const visitor = await openPage({ width, language }); await visitor.goto(`${origin}/stories/${id}`);
  await visitor.locator('.read-in-language-select').selectOption(target); await visitor.locator('.read-in-language-button').click();
  const shown = visitor.locator('.read-in-language-output'); await shown.getByText(`Synthetic version ${width} with`).waitFor();
  const words = await shown.innerText();
  check(words.includes(fr ? 'Vérifié par une personne qui parle la langue' : 'Checked by a speaker') && words.includes('Synthetic Speaker') === !fr, `${tag}: the label is shown, with the name only after a yes`);
  check(await visitor.locator('.story-detail-original > .story-text').isVisible() && !await visitor.locator('.check-translation').count(), `${tag}: the original stays above, and a visitor has no form`);
  await visitor.fits(`${tag}: story`); await visitor.shot(`checkers-story-${language}`);
  await Promise.all([page, admin, visitor].map(item => item.context().close()));
}

// Choose questions, print them, share them, agree, then record while they stay on screen.
async function elder(width, language) {
  const fr = language === 'fr', tag = `ask an elder at ${width}px in ${language}`, user = `elder-${width}`;
  await call('PUT', '/api/account/profile', { displayName: 'Test Family' }, user);
  const visitor = await openPage({ width, language });
  await visitor.goto(`${origin}/ask?q=food-1,words-2,nonsense`); await visitor.locator('.ask-consent button').waitFor();
  check(await visitor.locator('.ask-page input[type=checkbox]:checked').count() === 2, `${tag}: a shared link brings its questions`);
  check(!await visitor.locator('#ask-name').count(), `${tag}: a visitor is asked to sign in before naming anybody`);
  await visitor.emulateMedia({ media: 'print' });
  const printed = await visitor.locator('body').innerText();
  check(await visitor.locator('.ask-theme:visible').count() === 2 && await visitor.locator('.ask-theme label:visible').count() === 2 && !await visitor.locator('.ask-consent:visible, header:visible, footer:visible, nav:visible').count() && printed.includes(fr ? 'Pensez à une expression' : 'Think of a saying'), `${tag}: only the chosen questions are printed`);
  await visitor.context().close();

  const page = await openPage({ user, width, language });
  // Speech recognition would send the voice to the maker of the browser: it must not start here.
  await page.addInitScript(() => { window.heard = 0; window.SpeechRecognition = window.webkitSpeechRecognition = class { start() { window.heard += 1; } stop() {} }; });
  await page.goto(`${origin}/ask`); await page.locator('.app-header-bell:visible').waitFor(); // the page is drawn again when the sign-in is known
  await page.locator('.ask-theme input').nth(0).focus(); await page.keyboard.press('Space'); await page.locator('.ask-theme input').nth(7).check();
  check(new URL(page.url()).search === '?q=childhood-1,food-2', `${tag}: the address holds the choice`);
  const form = page.locator('.ask-consent form');
  check(await form.locator('input[type=radio]').first().isChecked() && !await form.locator('.ask-agree input').isChecked(), `${tag}: private, and nothing agreed, at first`);
  await form.locator('button.primary').click(); check(await page.locator('#ask-name').evaluate(element => element === document.activeElement), `${tag}: the missing name is asked for`);
  await page.locator('#ask-name').fill('Synthetic Elder'); await form.locator('button.primary').click();
  check(await form.locator('[role=alert]').count() === 1, `${tag}: no recording without agreement`);
  await form.locator('.ask-agree input').check(); await form.locator('input[type=radio]').nth(1).check();
  check(!await form.locator('.ask-agree input').isChecked(), `${tag}: a new audience needs a new agreement`);
  await form.locator('input[type=radio]').first().check(); await form.locator('.ask-agree input').check();
  await page.fits(`${tag}: page`); await page.shot(`elder-ask-${language}`);
  await form.locator('button.primary').click(); await page.waitForURL(`${origin}/share`);
  await page.locator('#share-language').fill('isiZulu'); await page.locator('form.form button.primary').click();
  const record = page.locator('.record'); await record.getByRole('button', { name: language === 'fr' ? 'Enregistrer ma voix' : 'Record voice' }).click();
  await record.getByRole('button', { name: language === 'fr' ? 'Arrêter l\'enregistrement' : 'Stop recording' }).waitFor();
  check(await page.locator('.elder-questions li').count() === 2 && await page.locator('.elder-questions').isVisible(), `${tag}: the questions are there while recording`);
  if (width === 360) { await record.getByRole('button', { name: language === 'fr' ? 'Arrêter l\'enregistrement' : 'Stop recording' }).scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(shots, `elder-recording-${language}.png`) }); }
  await page.waitForTimeout(1500); await record.getByRole('button', { name: language === 'fr' ? 'Arrêter l\'enregistrement' : 'Stop recording' }).click(); await record.locator('audio').waitFor();
  await page.waitForFunction(() => document.querySelector('.record audio')?.readyState >= 1);
  check(await record.locator('audio').evaluate(audio => Number.isFinite(audio.duration) && audio.duration > 0.5), `${tag}: the recording has a length, so one can move in it`);
  check(await page.evaluate(() => window.heard) === 0 && !await record.locator('.transcript-status').count(), `${tag}: no speech recognition`);
  check(await page.locator('#share-people').inputValue() === 'Synthetic Elder', `${tag}: the person is named`);
  await page.fits(`${tag}: recorder`);
  await page.locator('#share-title').fill('Synthetic recording'); await page.locator('form.form > button.primary').click(); await page.locator('form.form > button.primary').click();
  const choices = page.locator('input[name=share-audience]');
  check(await choices.nth(2).isChecked() && !await page.locator('form .notice', { hasText: 'Synthetic Elder' }).count(), `${tag}: private is kept`);
  await choices.nth(0).check(); check(await page.locator('form .notice', { hasText: 'Synthetic Elder' }).count() === 1, `${tag}: a wider audience asks for a new agreement`); await choices.nth(2).check();
  await page.locator('#share-consent').check(); await page.locator('form.form button[type=submit]').click(); await page.getByText(language === 'fr' ? 'Brouillon enregistré' : 'Draft saved').first().waitFor();
  const [mine] = (await call('GET', '/api/mine', undefined, user)).body;
  check(mine?.audio && mine.visibility === 'private' && mine.people === 'Synthetic Elder' && !mine.text, `${tag}: the recording alone is saved, private`);
  await page.context().close();
}

// A story that is longer than the limit is kept up to there. The recorder here is a stand-in that is quick.
async function longRecording() {
  const page = await openPage({ user: 'long-recording' });
  await page.addInitScript(() => { window.MediaRecorder = class { constructor() { this.state = 'inactive'; this.mimeType = 'audio/webm'; this.audioBitsPerSecond = 80_000_000; } start() { this.state = 'recording'; } stop() { this.state = 'inactive'; setTimeout(() => { this.ondataavailable({ data: new Blob([new Uint8Array(9 * 1024 * 1024)], { type: 'audio/webm' }) }); this.onstop(); }, 0); } }; });
  await page.goto(`${origin}/share`); await page.locator('#share-language').fill('English'); await page.locator('form.form button.primary').click();
  await page.getByRole('button', { name: 'Record voice' }).click(); await page.getByText('stopped by itself').waitFor(); await page.locator('.record audio').waitFor();
  check(await page.locator('.record audio').count() === 1 && !await page.locator('.recording-error').count(), 'recorder: a long recording stops before the limit and is kept');
  await page.context().close();
}

async function refusedMicrophone() {
  const page = await openPage({ user: 'refused-microphone' });
  await page.addInitScript(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('refused', 'NotAllowedError'); }; });
  await page.goto(`${origin}/share`); await page.locator('#share-language').fill('English'); await page.locator('form.form button.primary').click();
  await page.getByRole('button', { name: 'Record voice' }).click();
  await page.locator('.recording-error').getByText('Microphone not available').waitFor();
  check(await page.getByRole('button', { name: 'Record voice' }).isEnabled(), 'recorder: a refused microphone is explained, and one can try again');
  await page.context().close();
}

// Someone who arrives for the first time: one story near the top, every story in the search, and a
// way out of a story that is gone.
async function visitor(width, language) {
  const tag = `visitor at ${width}px in ${language}`, needle = `needle${width}`;
  const id = await publicStory(`${'A synthetic passage for a first visit. '.repeat(9)}${needle}`, `visitor-${width}`);
  const page = await openPage({ width, language });
  await page.goto(origin);
  const newest = page.locator('.post:not(.skeleton)', { hasText: 'A synthetic passage for a first visit.' }).first(); await newest.waitFor();
  check(await newest.locator('.post-text').evaluate(item => item.offsetHeight <= 3.2 * parseFloat(getComputedStyle(item).lineHeight)), `${tag}: the home page shows three lines of a story, not all of it`);
  await page.fits(`${tag}: home`);
  await newest.locator('.post-title a').click(); await page.locator('.story-detail-original').waitFor();
  check(/\/stories\//.test(page.url()), `${tag}: its title opens the whole story`);
  // The code that draws pictures cannot be loaded: the story must stay readable.
  await page.context().route('**/assets/ShareImage-*.js', route => route.abort());
  await page.getByRole('button', { name: language === 'fr' ? 'Partager en image' : 'Share as image', exact: true }).click();
  await page.locator('.story-detail p[role=alert], main p[role=alert]').first().waitFor();
  check(await page.locator('.story-detail-original .story-text').isVisible(), `${tag}: a picture that cannot be made leaves the story on the page`);
  await page.goto(origin); await page.locator('.post-title a').first().click(); await page.locator('.story-detail-original').waitFor();
  check(/\/stories\//.test(page.url()), `${tag}: a latest story opens that story`);
  // The list that other pages use is cut short here, as it is when there are more stories than fit on one page.
  await page.route(url => url.pathname === '/api/stories' && url.searchParams.has('limit'), route => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.goto(`${origin}/search?q=${needle}`); await page.locator('.story-links li').first().waitFor();
  check(await page.locator('.story-links li').count() === 1, `${tag}: the search covers stories that are not loaded yet`);
  await page.goto(`${origin}/stories/00000000-0000-4000-8000-00000000dead`);
  check(await page.getByRole('heading', { level: 1 }).innerText() === (language === 'fr' ? "Ce récit n'est pas ici" : 'This story is not here'), `${tag}: a story that is gone has a title`);
  await page.locator('main button.primary').click(); await page.waitForURL('**/discover');
  check(true, `${tag}: and a way back to the stories`);
  await call('DELETE', `/api/stories/${id}`, undefined, `visitor-${width}`);
  const member = await openPage({ user: `new-${width}`, width, language }); await member.goto(`${origin}/mine`);
  await member.locator('.empty button').click(); await member.waitForURL('**/share');
  check(await member.locator('#share-language').waitFor().then(() => true, () => false), `${tag}: an empty collection leads to a first story`); await member.context().close();
  await page.context().close();
}

// A request to a storyteller, then a conversation.
async function direct(width, language) {
  const tag = `messages at ${width}px in ${language}`, fr = language === 'fr', [author, reader] = [`dm-author-${width}`, `dm-reader-${width}`];
  const id = await publicStory(`TALK ${width}. A synthetic story.`, author, 'English', []), say = (english, french) => fr ? french : english;
  await call('PUT', '/api/account/profile', { displayName: 'Test Author' }, author); await call('PUT', '/api/account/profile', { displayName: 'Test Reader' }, reader);
  const page = await openPage({ user: reader, width, language }), start = page.getByRole('button', { name: say('Message the storyteller', "Écrire à l'auteur du récit") });
  await page.goto(`${origin}/stories/${id}`); await page.locator('.messages').waitFor(); await page.waitForTimeout(300);
  check(await start.count() === 0, `${tag}: off until the storyteller says yes`);
  const own = await openPage({ user: author, width, language }); await own.goto(`${origin}/mine`);
  await own.getByRole('button', { name: say('No thanks', 'Non merci') }).click(); await own.locator('.contact-ask').waitFor(); await own.fits(`${tag}: question`); await own.shot(`dm-question-${language}`);
  await own.getByRole('button', { name: say('Yes, they may ask', 'Oui, on peut demander') }).click(); await own.locator('.contact-ask').waitFor({ state: 'detached' }); await own.reload(); await own.locator('main h1').first().waitFor(); await own.waitForTimeout(300);
  check(await own.locator('.contact-ask').count() === 0, `${tag}: the question is asked once`);
  await page.reload(); await start.waitFor(); await start.focus(); await page.keyboard.press('Enter');
  const first = page.getByLabel(say('Your first message', 'Votre premier message')); await first.fill('Look at example.com'); await page.getByRole('button', { name: say('Send the request', 'Envoyer la demande') }).click();
  check(await page.locator('.contact-author [role=alert]').innerText() === say('A first message cannot contain a link.', 'Un premier message ne peut pas contenir de lien.'), `${tag}: a link is refused in the request`);
  await page.fits(`${tag}: request`); await page.locator('.contact-author').screenshot({ path: path.join(shots, `dm-request-${language}-${width}.png`) });
  await first.fill('May I ask about your aunt? (synthetic)'); await first.press('Tab'); await page.keyboard.press('Enter'); await page.locator('.contact-author-open').click(); await page.waitForURL(/\/messages\/[\w-]+$/);
  await page.getByText('May I ask about your aunt? (synthetic)').waitFor(); check(await page.locator('.dm-form').count() === 0, `${tag}: nothing more can be sent before the answer`);
  await own.goto(`${origin}/messages`); await own.locator('.notifications-list a').first().click(); const accept = own.getByRole('button', { name: say('Accept', 'Accepter'), exact: true }); await accept.waitFor();
  await own.fits(`${tag}: answer`); await own.shot(`dm-answer-${language}`); await accept.click();
  const answer = own.getByLabel(say('Your message', 'Votre message')); await answer.fill('Of course.\nAsk me. (synthetic)'); await answer.press('Tab'); await own.keyboard.press('Enter'); await own.locator('.conversation-list .is-mine').waitFor();
  await page.reload(); await page.getByText('Ask me. (synthetic)').waitFor(); await page.locator('.dm-form').waitFor(); check(true, `${tag}: accepted, so both can write`);
  await page.fits(`${tag}: conversation`); await page.shot(`dm-conversation-${language}`);
  const boxes = await Promise.all((await page.locator('.conversation button').all()).map(button => button.boundingBox())); check(boxes.every(box => box.height >= 40 && box.x >= 0 && box.x + box.width <= width), `${tag}: every button fits`);
  const talk = page.url(), about = page.locator('.conversation a[href^="/stories/"]'); check(await about.count() === 1, `${tag}: the story is named`);
  await call('DELETE', `/api/stories/${id}`, undefined, author); await page.reload(); await page.getByText('Ask me. (synthetic)').waitFor(); await page.locator('.dm-form').waitFor();
  check(await about.count() === 0, `${tag}: the story is deleted, the conversation stays without its title`); await page.fits(`${tag}: conversation without its story`); await page.shot(`dm-no-story-${language}`);
  await page.goto(`${origin}/notifications`); const list = page.locator('.notifications-list'); await list.waitFor(); check(!/Of course|Ask me/.test(await list.innerText()), `${tag}: a notification never says what was written`);
  await own.getByRole('button', { name: say('Block this person', 'Bloquer cette personne') }).click(); await own.getByRole('button', { name: say('Yes, block', 'Oui, bloquer') }).click(); await own.locator('.dm-form').waitFor({ state: 'detached' });
  await page.goto(talk); await page.getByText('Ask me. (synthetic)').waitFor(); check(await page.locator('.dm-form').count() === 0, `${tag}: after blocking nobody can write`);
  const visitor = await openPage({ width, language }); await visitor.goto(`${origin}/messages`); await visitor.locator('main').waitFor(); await visitor.waitForTimeout(300); check(!/Test Reader|synthetic/.test(await visitor.locator('main').innerText()), `${tag}: a visitor is asked to sign in`);
  await Promise.all([page, own, visitor].map(item => item.context().close()));
}

const FLOWS = {
  visitor: [() => visitor(1280, 'en'), () => visitor(360, 'fr')],
  elder: [() => elder(1280, 'en'), () => elder(360, 'fr'), longRecording, refusedMicrophone],
  checkers: [() => checkers(1280, 'en', 'fr'), () => checkers(360, 'fr', 'ar')],
  images: [images],
  answers: [() => answers(1280, 'en'), () => answers(360, 'fr')],
  messages: [() => messages(1280, 'en'), () => messages(360, 'fr')],
  direct: [() => direct(1280, 'en'), () => direct(360, 'fr')],
  contact: [() => contact(1280, 'en'), () => contact(360, 'fr')],
  notifications: [() => notifications(1280, 'en'), () => notifications(360, 'fr')],
  reactions: [() => react(1280, 'en'), () => react(360, 'fr'), reactionsOff, () => reactSignIn('code'), () => reactSignIn('google'), () => reactSignIn('new')],
  bridge: [bridge],
  author: [() => author(1280), () => author(360)],
  reader: [() => reader(1280, 'en'), () => reader(360, 'en'), () => reader(360, 'ar'), lostWord],
  try: [() => tryIt(1280, 'en'), () => tryIt(360, 'en'), () => tryIt(360, 'ar')],
};
const only = process.env.ONLY?.split(',') || Object.keys(FLOWS);
try {
  for (let index = 0; ; index++) {
    if (await fetch(`${origin}/api/account/config`).then(response => response.ok, () => false)) break;
    if (index > 100) throw new Error(`The test server did not start.\n${log.slice(-800)}`);
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  // A few at a time: all at once, a small computer stalls for longer than a page may take to answer.
  const together = async names => {
    const left = names.flatMap(name => FLOWS[name]);
    const next = async () => { for (let run = left.shift(); run; run = left.shift()) await run().catch(error => { failures.push(error.message); console.log(`FAIL ${error.message.slice(0, 900)} (${/nebius-browser\.mjs:\d+/.exec(error.stack || '')?.[0] || ''})`); }); };
    await Promise.all(Array.from({ length: 6 }, next));
  };
  // Reactions look for their story on the first page of the feed, so no other flow may publish meanwhile.
  await together(only.filter(name => name !== 'reactions'));
  if (only.includes('reactions')) await together(['reactions']);
} catch (error) { failures.push(error.message); console.log(`FAIL ${error.message}`); }
finally { await browser?.close(); server.kill(); fakeNebius.close(); jwks.close(); fs.rmSync(work, { recursive: true, force: true }); }
console.log(failures.length ? `\nNebius browser checks FAILED (${failures.length})` : '\nNebius browser checks passed');
process.exit(failures.length ? 1 : 0);
