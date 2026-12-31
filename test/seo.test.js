import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { metaForPath, renderShell } from '../server/seo.js';
import { createSitemapXml } from '../server/sitemap.js';

const shell = fs.readFileSync('index.html', 'utf8');
const post = { id: 'p1', title: 'A synthetic <story> title', text: 'Synthetic body text "quoted" & long enough to describe the post.', originalLanguage: 'French', createdAt: '2026-12-01T10:00:00Z', author: { name: 'Synthetic Author' }, images: [{ url: '/api/posts/p1/media/abc', altText: 'A synthetic photo', width: 1280, height: 720 }] };
const findPost = id => (id === 'p1' ? post : null);

test('story pages get their own escaped title, description, image, locale, canonical and Article JSON-LD', () => {
  const { status, meta } = metaForPath('/stories/p1', { findPost });
  assert.equal(status, 200);
  const html = renderShell(shell, meta);
  assert.match(html, /<title>A synthetic &lt;story&gt; title — Story Bridge<\/title>/);
  assert.match(html, /<meta property="og:description" content="French · Synthetic body text &quot;quoted&quot; &amp; long/);
  assert.match(html, /<meta property="og:image" content="https:\/\/story-bridge\.onrender\.com\/api\/stories\/p1\/preview\.jpg\?v=[\w%-]+" \/>/, 'a JPEG, because WhatsApp may not show WebP');
  assert.match(html, /<meta property="og:image:width" content="1200" \/>/);
  assert.match(html, /<meta property="og:locale" content="fr_FR" \/>/);
  assert.match(html, /<meta property="og:type" content="article" \/>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/story-bridge\.onrender\.com\/stories\/p1" \/>/);
  const ld = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/.exec(html)[1]);
  assert.equal(ld['@type'], 'Article');
  assert.equal(ld.author.name, 'Synthetic Author');
  assert.equal(ld.inLanguage, 'fr');
  assert.ok(!/<story>/.test(html), 'no unescaped user text in the HTML');
});

test('JSON-LD cannot close its script element', () => {
  const html = renderShell(shell, metaForPath('/stories/p2', { findPost: () => ({ ...post, title: '</script><script>alert(1)</script>' }) }).meta);
  assert.equal((html.match(/<\/script>/g) || []).length, (shell.match(/<\/script>/g) || []).length + 1);
});

test('unknown or private stories keep the generic shell, are not indexed and still answer 200', () => {
  const { status, meta } = metaForPath('/stories/members-only', { findPost });
  assert.equal(status, 200);
  const html = renderShell(shell, meta);
  assert.match(html, /<title>Story Bridge — Your story, in your own voice<\/title>/);
  assert.match(html, /<meta name="robots" content="noindex" \/>/);
});

test('a link preview shows the title, the language and two lines, never the whole story or an email address', () => {
  const show = extra => renderShell(shell, metaForPath('/stories/p1', { findPost: () => ({ ...post, images: [], ...extra }) }).meta);
  const description = html => /<meta property="og:description" content="([^"]*)" \/>/.exec(html)[1];
  const long = show({ originalLanguage: 'isiZulu', text: 'First line.\n\nSecond line.\nTHIRD line stays hidden.' });
  assert.equal(description(long), 'isiZulu · First line. Second line. …');
  assert.ok(!long.includes('THIRD'));
  for (const text of ['Just one short proverb here.', 'One line.\nTwo lines.', 'x'.repeat(5000), 'word '.repeat(2000), 'Word']) {
    const seen = description(show({ text })).replace('French · ', '');
    assert.ok(seen.endsWith('…') && seen.length <= 162, seen);
    assert.ok(!show({ text }).includes(text.trim()), 'the whole story is never in the page head');
  }
  const mail = show({ title: 'Write to ana@example.test', text: 'I am ana.b+c@mail.example.co.za, hello.\nMore\nEnd', author: { name: 'ana@example.test' }, storytellerName: 'ana@example.test' });
  assert.ok(!/example\.(test|co)/.test(mail), 'no email address anywhere');
  assert.equal(description(show({ text: '', translation: '' })), 'French · Open it to listen.');
});

test('a private, members-only, deleted or unknown story gives one neutral card', () => {
  const cards = ['private-one', 'deleted-one', 'never-existed'].map(id => renderShell(shell, metaForPath(`/stories/${id}`, { findPost }).meta));
  assert.equal(new Set(cards).size, 1, 'the card does not say which it is');
  assert.match(cards[0], /og:description" content="Stories from African cultures, told by the people who live them\. Open the link/);
  assert.match(cards[0], /og:image" content="https:\/\/story-bridge\.onrender\.com\/assets\/social\/story-bridge-share\.jpg"/);
  assert.ok(!cards[0].includes('private-one'));
});

test('culture pages use the culture subject and photo; unknown cultures and addresses are 404', () => {
  const { status, meta } = metaForPath('/cultures/za-zulu-beadwork', { images: { 'za-zulu-beadwork': { src: '/assets/photos/zulu.webp', alt: 'Beadwork' } } });
  assert.equal(status, 200);
  const html = renderShell(shell, meta);
  assert.match(html, /<title>Zulu beadwork · South Africa — Story Bridge<\/title>/);
  assert.match(html, /og:image" content="https:\/\/story-bridge\.onrender\.com\/assets\/photos\/zulu\.webp"/);
  assert.equal(metaForPath('/cultures/not-a-culture').status, 404);
  assert.equal(metaForPath('/this-page-does-not-exist').status, 404);
  assert.match(renderShell(shell, metaForPath('/nope').meta), /noindex/);
});

test('app routes answer 200 with canonical links; private pages are not indexed', () => {
  for (const route of ['/', '/discover', '/cultures', '/about', '/ai', '/start', '/privacy', '/objects/some-object']) assert.equal(metaForPath(route).status, 200, route);
  assert.match(renderShell(shell, metaForPath('/about').meta), /<link rel="canonical" href="https:\/\/story-bridge\.onrender\.com\/about" \/>/);
  assert.match(renderShell(shell, metaForPath('/').meta), /"@type":"WebSite"/);
  for (const route of ['/share', '/mine', '/profile', '/admin']) assert.match(renderShell(shell, metaForPath(route).meta), /noindex/, route);
});

test('sitemap lists cultures, about and start', () => {
  const xml = createSitemapXml(['p1']);
  for (const route of ['/cultures/za-zulu-beadwork', '/about', '/start', '/stories/p1']) assert.ok(xml.includes(`https://story-bridge.onrender.com${route}</loc>`), route);
});

test('a title with "$" signs, quotes or tags cannot change the page around it', () => {
  const shell = '<html><head><title>Story Bridge</title><meta property="og:title" content="Story Bridge" /></head><body>END</body></html>';
  const title = `$' $& $\` $1 "><script>alert(1)</script>`;
  const html = renderShell(shell, { title, jsonLd: { name: title } });
  assert.equal(html.split('END').length, 2, 'no part of the page was copied');
  assert.ok(!html.includes('<script>alert'));
  assert.ok(html.includes("$' $&amp; $` $1 &quot;&gt;&lt;script&gt;"));
});
