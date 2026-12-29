// Pictures of every page at five widths, with synthetic people and stories. No network, no secret.
// Needs a production build. Usage: node scripts/page-shots.mjs <outDir> [width,width]
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { chromium } from 'playwright';
import { signTestToken } from '../server/auth.js';

const out = path.resolve(process.argv[2] || '_tmp/page-shots'), widths = (process.argv[3] || '360,390,768,1024,1440').split(',').map(Number);
const only = process.env.ONLY?.split(','), MAX_HEIGHT = 3200;
fs.mkdirSync(out, { recursive: true });
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'page-shots-'));
const listen = server => new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
const pair = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwks = http.createServer((_req, res) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ keys: [{ ...pair.publicKey.export({ format: 'jwk' }), kid: 'browser-local-key', alg: 'RS256', use: 'sig' }] })); });
const jwksPort = await listen(jwks), probe = http.createServer(), port = await listen(probe); await new Promise(resolve => probe.close(resolve));
const origin = `http://127.0.0.1:${port}`, supabase = 'https://story-bridge-test.supabase.co';
const server = spawn(process.execPath, ['server/static-test-server.js'], { stdio: ['ignore', 'pipe', 'pipe'], env: {
  PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, TMP: process.env.TMP, HOST: '127.0.0.1', PORT: String(port),
  STORY_BACKEND: 'file', STORY_AUTH_MODE: 'account', STORY_NO_LISTEN: '0', STORY_SKIP_DOTENV: '1', STORY_ACCOUNT_DATA_DIR: path.join(work, 'account'), STORY_DATA_DIR: path.join(work, 'data'), STORY_UPLOAD_DIR: path.join(work, 'uploads'),
  STORY_JWKS_URL: `http://127.0.0.1:${jwksPort}/jwks.json`, SUPABASE_URL: supabase, SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fake_local_test_key_123456', SUPABASE_SECRET_KEY: 'sb_secret_fake_local_test_key_123456', SUPABASE_BUCKET: 'story-bridge-audio', STORY_EMAIL_CODE_SIGN_IN: 'true', STORY_GOOGLE_SIGN_IN: 'true',
  STORY_WRITE_RATE_LIMIT: '300', STORY_TRUST_PROXY: '1', STORY_BRIDGE_ADMIN_IDS: 'admin-user', AI_PROVIDER: 'legacy',
} });
let log = ''; server.stderr.on('data', chunk => { log += chunk; });
const token = sub => signTestToken({ sub, iss: `${supabase}/auth/v1`, aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600, email: `${sub}@example.test` }, pair.privateKey, 'browser-local-key');
const people = ['author-one', 'author-two', 'reader-one', 'admin-user'];
async function call(method, url, body, sub) {
  const form = body instanceof FormData;
  const response = await fetch(origin + url, { method, headers: { ...(form ? {} : { 'content-type': 'application/json' }), ...(sub ? { authorization: `Bearer ${token(sub)}`, 'x-forwarded-for': `198.51.100.${people.indexOf(sub) + 1}` } : {}) }, body: form ? body : body && JSON.stringify(body) });
  if (!response.ok) console.log('setup', method, url, response.status, (await response.clone().text()).slice(0, 160));
  return response.json().catch(() => null);
}
const LONG = 'This is synthetic text for a picture of the page. It is not a story that anyone told. '.repeat(9);
const STORIES = [
  ['author-one', 'Synthetic story with a wide photo', 'English', LONG, ['za-table-mountain-1280']],
  ['author-two', 'Récit synthétique avec une photo', 'Français', `Ceci est un texte synthétique. ${LONG}`, ['cd-kuba-textile-1280']],
  ['author-one', 'Synthetic story with four photos', 'English', LONG.slice(0, 500), ['et-lalibela-640', 'gh-kente-640', 'ml-djenne-640', 'za-ndebele-murals-640']],
  ['author-two', 'A short synthetic story without a photo', 'Kiswahili', 'Haya ni maandishi ya majaribio.', []],
];
async function setup() {
  for (const [id, name] of [['author-one', 'Test Author'], ['author-two', 'Second Tester'], ['reader-one', 'Test Reader'], ['admin-user', 'Test Admin']]) await call('PUT', '/api/account/profile', { displayName: name, country: 'South Africa', languages: ['English', 'French'] }, id);
  const ids = [];
  for (const [user, title, language, text, photos] of STORIES) {
    const form = new FormData();
    for (const [key, value] of Object.entries({ originalLanguage: language, text, title, kind: 'story', section: 'stories', trustLabel: 'Told by a community member', licence: 'All rights reserved', region: 'Test region', people: '', tags: '', sources: '[]', consentConfirmed: 'true', access: 'Public', requestedVisibility: 'public', translationOrigin: 'storyteller', translationApproved: 'false', translation: '', translationLanguage: '', imageMetadata: JSON.stringify(photos.map(() => ({ altText: 'Test photo', credit: 'See photo credits', licence: 'CC BY-SA' }))) })) form.append(key, value);
    for (const photo of photos) form.append('images', new Blob([fs.readFileSync(`public/assets/photos/africa/web/${photo}.webp`)], { type: 'image/webp' }), `${photo}.webp`);
    const story = await call('POST', '/api/stories', form, user);
    await call('PUT', `/api/stories/${story.id}`, { visibility: 'public', access: 'Public', approve: true, openToAnyone: 'yes' }, user);
    await call('POST', `/api/admin/posts/${story.id}/approve`, undefined, 'admin-user');
    ids.push(story.id);
  }
  await call('PUT', '/api/account/contact', { open: true }, 'author-one'); await call('PUT', '/api/account/contact', { open: false }, 'reader-one');
  for (const [id, kind, user] of [[0, 'like', 'reader-one'], [0, 'like', 'author-two'], [0, 'thanks', 'reader-one'], [1, 'like', 'author-one']]) await call('PUT', `/api/stories/${ids[id]}/reactions/${kind}`, { namesSeen: true }, user);
  const comment = await call('POST', `/api/stories/${ids[0]}/messages`, { text: 'A synthetic comment, to see how it looks.' }, 'reader-one');
  await call('POST', `/api/stories/${ids[0]}/messages`, { text: 'A synthetic reply from the author.', parentId: comment?.id }, 'author-one');
  const talk = await call('POST', `/api/stories/${ids[0]}/contact`, { text: 'A synthetic request.' }, 'reader-one');
  return { ids, talk: talk?.conversationId };
}
const failures = [];
let browser;
async function shoot({ name, url, user, prepare, language = 'en' }, width) {
  const context = await browser.newContext({ viewport: { width, height: width < 700 ? 800 : 900 }, locale: 'en-US', reducedMotion: 'reduce', hasTouch: width < 700, serviceWorkers: 'block' });
  const session = user && { access_token: token(user), refresh_token: 'synthetic', token_type: 'bearer', expires_at: 4102444800, user: { id: user, aud: 'authenticated', app_metadata: { provider: 'email' }, user_metadata: { story_bridge_welcome_completed: name !== 'welcome' }, created_at: '2026-01-01T00:00:00Z' } };
  await context.addInitScript(([value, code]) => { if (value) localStorage.setItem('sb-story-bridge-test-auth-token', JSON.stringify(value)); localStorage.setItem('story-bridge-ui-language', code); }, [session, language]);
  await context.route(target => target.origin !== origin, route => route.request().url().startsWith(supabase) ? route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(session?.user || {}) }) : route.abort());
  const page = await context.newPage(); page.setDefaultTimeout(8000);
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
  for (let index = 0; !await fetch(`${origin}/api/account/config`).then(response => response.ok, () => false); index++) { if (index > 100) throw new Error(`The test server did not start.\n${log.slice(-800)}`); await new Promise(resolve => setTimeout(resolve, 150)); }
  const { ids, talk } = await setup();
  const PAGES = [
    { name: 'home', url: '/' }, { name: 'home-signed-in', url: '/', user: 'reader-one' }, { name: 'home-fr', url: '/', language: 'fr' }, { name: 'home-ar', url: '/', language: 'ar' },
    { name: 'discover', url: '/discover' }, { name: 'discover-signed-in', url: '/discover', user: 'reader-one' },
    { name: 'story', url: `/stories/${ids[0]}` }, { name: 'story-signed-in', url: `/stories/${ids[0]}`, user: 'reader-one' }, { name: 'storyteller', url: `/storyteller/${ids[0]}`, user: 'reader-one' },
    { name: 'cultures', url: '/cultures' }, { name: 'culture', url: '/cultures/za-ndebele-murals' }, { name: 'collections', url: '/objects' }, { name: 'object', url: '/objects/luluwa-mask' }, { name: 'search', url: '/search' },
    { name: 'sign-in', url: '/profile' }, { name: 'welcome', url: '/', user: 'author-two' },
    { name: 'write', url: '/share', user: 'author-one' }, { name: 'my-stories', url: '/mine', user: 'author-one' }, { name: 'workspace', url: '/workspace', user: 'author-one' }, { name: 'profile', url: '/profile', user: 'author-one' }, { name: 'notifications', url: '/notifications', user: 'author-one' },
    { name: 'messages', url: '/messages', user: 'author-one' }, { name: 'conversation', url: `/messages/${talk}`, user: 'author-one' }, { name: 'admin', url: '/admin', user: 'admin-user' },
    { name: 'ask', url: '/ask' }, { name: 'checkers', url: '/checkers' }, { name: 'try', url: '/try' }, { name: 'ai', url: '/ai' }, { name: 'about', url: '/about' }, { name: 'start', url: '/start' },
    { name: 'privacy', url: '/privacy' }, { name: 'terms', url: '/terms' }, { name: 'guidelines', url: '/guidelines' }, { name: 'not-found', url: '/nothing-here' },
    ...(fs.existsSync('src/pages/SavedPage.jsx') ? [{ name: 'saved', url: '/saved' }, { name: 'comments', url: '/', user: 'reader-one', prepare: async page => { await page.locator('[data-action="comment"]').last().click(); await page.locator('.comments-panel .messages-list').waitFor(); } }] : []),
  ].filter(item => !only || only.includes(item.name));
  browser = await chromium.launch();
  const left = widths.flatMap(width => PAGES.map(item => [item, width]));
  await Promise.all(Array.from({ length: 7 }, async () => { for (let job = left.shift(); job; job = left.shift()) heights.push(await shoot(...job).catch(error => { failures.push(`${job[0].name} ${job[1]}: ${error.message.split('\n')[0]}`); return ''; })); }));
  if (!only) fs.writeFileSync(path.join(out, 'heights.tsv'), `page\twidth\theight\n${heights.filter(Boolean).sort().join('\n')}\n`);
} catch (error) { failures.push(error.message); }
finally { await browser?.close(); server.kill(); jwks.close(); fs.rmSync(work, { recursive: true, force: true }); }
console.log(`${heights.filter(Boolean).length} pictures in ${out}`); for (const failure of failures) console.log(`FAIL ${failure}`);
process.exit(failures.length ? 1 : 0);
