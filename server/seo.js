// Server-rendered meta tags for link previews and search engines. The app is a single-page
// app, so crawlers and chat apps (WhatsApp, Instagram, TikTok, X) only see the HTML shell:
// this fills in the title, description, Open Graph / Twitter tags, canonical link and
// JSON-LD for each route, from public data only (the saved public feed and culture list).
import { LANGUAGES } from '../src/lib/languages.js';
import { SHOWCASE } from '../src/data/showcase.js';
import { ELDER_QUESTIONS_REVIEWED } from '../src/lib/elder-questions.js';
import { hasPlaceholders, loadPassages } from './try-it.js';

export const SITE_ORIGIN = 'https://story-bridge.onrender.com';
const DEFAULT_IMAGE = `${SITE_ORIGIN}/assets/social/story-bridge-share.jpg`;
const SITE_NAME = 'Story Bridge';

const escapeHtml = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const clip = (value, length) => { const text = String(value || '').replace(/\s+/g, ' ').trim(); return text.length > length ? `${text.slice(0, length - 1).replace(/\s+\S*$/, '')}…` : text; };
// Link previews are copied to other people's phones, so an email address in a story is never in one.
const withoutEmails = value => String(value || '').replace(/[^\s@<>()"'“”]+@[^\s@<>()"'“”]+\.[^\s@<>()"'“”,;:]+/g, '…');
const oneLine = value => String(value || '').replace(/\s+/g, ' ').trim();
// The first two lines, and never the whole story: a very short one is cut as well.
export function excerpt(text) {
  const whole = oneLine(withoutEmails(text));
  const lines = clip(withoutEmails(text).split(/\r?\n/).map(oneLine).filter(Boolean).slice(0, 2).join(' '), 160);
  return lines.length < whole.length ? lines.endsWith('…') ? lines : `${lines} …` : clip(whole, Math.max(2, Math.ceil(whole.length * 2 / 3)));
}
const jsonForHtml = value => JSON.stringify(value).replaceAll('<', '\\u003c');

function languageCode(label) {
  const value = String(label || '').trim().toLowerCase();
  const hit = LANGUAGES.find(language => language.code === value || language.name.toLowerCase() === value || language.nativeName.toLowerCase() === value);
  return hit?.code || '';
}
const ogLocale = code => ({ en: 'en_ZA', fr: 'fr_FR', pt: 'pt_PT', es: 'es_ES', ar: 'ar_AR', af: 'af_ZA', zu: 'zu_ZA', xh: 'xh_ZA', sw: 'sw_KE', ha: 'ha_NG', yo: 'yo_NG', ig: 'ig_NG', am: 'am_ET', so: 'so_SO', rw: 'rw_RW', mg: 'mg_MG', sn: 'sn_ZW', ln: 'ln_CD', wo: 'wo_SN', om: 'om_ET' }[code] || 'en_ZA');

const STATIC_PAGES = {
  '/': { title: 'Story Bridge — Your story, in your own voice', description: 'A social network for African cultures. Share stories in your own language; read anyone’s story in yours.' },
  '/discover': { title: 'Discover stories — Story Bridge', description: 'Stories, proverbs, recipes, songs and places from African cultures, told by the people who live them. Read any post in your language.' },
  '/cultures': { title: 'Cultures — Story Bridge', description: 'Places and cultures across Africa, with community stories and the languages spoken there.' },
  '/search': { title: 'Search — Story Bridge', description: 'Search community stories and cultures on Story Bridge.' },
  '/objects': { title: 'Objects — Story Bridge', description: 'Museum object records, kept separate from community stories, with what is known, uncertain and sourced.' },
  '/about': { title: 'About — Story Bridge', description: 'Why Story Bridge exists, what you can do on it and how it stays safe.' },
  '/ai': { title: 'How we use AI — Story Bridge', description: 'Each AI task on Story Bridge: who runs it, which model, what it does and what it does not do.' },
  '/ask': { title: 'Questions to ask an elder — Story Bridge', description: 'Open questions to ask a parent or grandparent, to print or share, and a simple way to record the answers with their consent.' },
  '/try': { title: 'What does a translation lose? — Story Bridge', description: 'Compare a plain machine translation with one that keeps the author\'s own words.' },
  '/start': { title: 'Start here — Story Bridge', description: 'Read stories from African cultures in your language, and share one from yours.' },
  '/guidelines': { title: 'Community guidelines — Story Bridge', description: 'How Story Bridge stays respectful, accurate and safe.' },
  '/terms': { title: 'Terms of use — Story Bridge', description: 'The terms for using Story Bridge, in plain language.' },
  '/privacy': { title: 'Privacy notice — Story Bridge', description: 'What Story Bridge collects, why, and what you can do about it.' },
};
// Routes the app knows; anything else gets HTTP 404 (the app still shows its own "Page not found").
const APP_ROUTES = new Set([...Object.keys(STATIC_PAGES), '/listen', '/share', '/mine', '/saved', '/notifications', '/messages', '/checkers', '/workspace', '/profile', '/admin', '/welcome', '/review']);
// /try stays out of search engines while it still shows placeholder passages.
const NOINDEX = new Set(['/share', '/mine', '/saved', '/notifications', '/messages', '/checkers', '/workspace', '/profile', '/admin', '/welcome', '/review', '/search', ...(ELDER_QUESTIONS_REVIEWED ? [] : ['/ask']), ...(hasPlaceholders(loadPassages()) ? ['/try'] : [])]);

export function cultureMeta(id, images = {}) {
  const item = SHOWCASE.find(entry => entry.id === id);
  if (!item) return null;
  const image = images[item.id];
  const src = image?.src ? `${SITE_ORIGIN}${image.src}` : DEFAULT_IMAGE;
  return {
    title: `${item.subject} · ${item.country} — Story Bridge`,
    description: clip(`${item.subject}, ${item.country}. Community stories from ${item.culture || item.country} on Story Bridge, readable in your language.`, 200),
    image: src, imageAlt: image?.alt || item.subject, type: 'website',
    jsonLd: { '@context': 'https://schema.org', '@type': 'WebPage', name: item.subject, about: { '@type': 'Place', name: item.culture || item.subject, containedInPlace: { '@type': 'Country', name: item.country } }, isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: SITE_ORIGIN } },
  };
}

// The same card for a private story, a members-only one, a deleted one and an address that never
// existed, so the card does not tell which it is.
const UNKNOWN_STORY = 'Stories from African cultures, told by the people who live them. Open the link to see whether you can read this one.';

export function storyMeta(post) {
  if (!post) return null;
  const code = languageCode(post.originalLanguage);
  const image = post.images?.[0];
  const author = oneLine(withoutEmails(post.author?.name || post.storytellerName)) || 'Community member';
  const title = clip(withoutEmails(post.title) || 'A story', 90);
  const language = LANGUAGES.find(item => item.code === code)?.name || clip(withoutEmails(post.originalLanguage), 40);
  const start = excerpt(post.text || post.translation) || 'Open it to listen.';
  const description = language ? `${language} · ${start}` : start;
  return {
    title: `${title} — Story Bridge`, description, type: 'article', locale: ogLocale(code),
    // A JPEG in both cases: WhatsApp and others may show no preview for WebP or SVG.
    image: image?.url ? `${SITE_ORIGIN}/api/stories/${encodeURIComponent(post.id)}/preview.jpg?v=${encodeURIComponent(String(image.sha256 || image.id || image.url).slice(-12))}` : DEFAULT_IMAGE, imageAlt: withoutEmails(image?.altText) || title,
    imageWidth: 1200, imageHeight: 630,
    jsonLd: { '@context': 'https://schema.org', '@type': 'Article', headline: title, description, inLanguage: code || undefined, datePublished: post.createdAt || undefined, author: { '@type': 'Person', name: author }, image: image?.url ? [`${SITE_ORIGIN}${image.url}`] : undefined, publisher: { '@type': 'Organization', name: SITE_NAME, url: SITE_ORIGIN } },
  };
}

// Returns { status, meta } for a path, or null meta to keep the shell's defaults.
export function metaForPath(pathname, { findPost = () => null, images = {} } = {}) {
  const pathOnly = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const story = /^\/stories\/([^/]+)$/.exec(pathOnly);
  if (story) {
    let id = '';
    try { id = decodeURIComponent(story[1]); } catch { return { status: 404, meta: { title: 'Page not found — Story Bridge', noindex: true } }; }
    const meta = storyMeta(findPost(id));
    // Unknown here can still be a members-only or brand-new post: keep 200 and the generic shell.
    return { status: 200, meta: meta ? { ...meta, canonical: `/stories/${encodeURIComponent(id)}` } : { noindex: true, description: UNKNOWN_STORY } };
  }
  // A storyteller is found through their stories, not through a search engine.
  if (/^\/storyteller\/[^/]+$/.test(pathOnly)) return { status: 200, meta: { title: 'A storyteller — Story Bridge', description: 'A person who tells stories on Story Bridge.', noindex: true } };
  if (/^\/messages\/[^/]+$/.test(pathOnly)) return { status: 200, meta: { title: 'Messages — Story Bridge', noindex: true } };
  const culture = /^\/cultures\/([^/]+)$/.exec(pathOnly);
  if (culture) {
    let id = '';
    try { id = decodeURIComponent(culture[1]); } catch { /* fall through to 404 */ }
    const meta = id && cultureMeta(id, images);
    return meta ? { status: 200, meta: { ...meta, canonical: `/cultures/${encodeURIComponent(id)}` } } : { status: 404, meta: { title: 'Page not found — Story Bridge', noindex: true } };
  }
  if (/^\/objects\/[^/]+$/.test(pathOnly)) return { status: 200, meta: { canonical: pathOnly } };
  if (APP_ROUTES.has(pathOnly)) {
    const page = STATIC_PAGES[pathOnly];
    const meta = { ...(page || {}), canonical: pathOnly, noindex: NOINDEX.has(pathOnly) };
    if (pathOnly === '/') meta.jsonLd = { '@context': 'https://schema.org', '@type': 'WebSite', name: SITE_NAME, url: `${SITE_ORIGIN}/`, description: page.description, potentialAction: { '@type': 'SearchAction', target: `${SITE_ORIGIN}/search?q={query}`, 'query-input': 'required name=query' } };
    return { status: 200, meta };
  }
  return { status: 404, meta: { title: 'Page not found — Story Bridge', noindex: true } };
}

// The replacement is a function: in a plain string, "$&" or "$'" in someone's title would copy parts of the page.
const replaceTag = (html, pattern, replacement) => html.replace(pattern, () => replacement);

export function renderShell(shell, meta = {}) {
  let html = shell;
  if (meta.title) {
    const title = escapeHtml(meta.title);
    html = replaceTag(html, /<title>[^<]*<\/title>/, `<title>${title}</title>`);
    html = replaceTag(html, /<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${title}" />`);
    html = replaceTag(html, /<meta name="twitter:title" content="[^"]*" \/>/, `<meta name="twitter:title" content="${title}" />`);
  }
  if (meta.description) {
    const description = escapeHtml(meta.description);
    html = replaceTag(html, /<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${description}" />`);
    html = replaceTag(html, /<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${description}" />`);
    html = replaceTag(html, /<meta name="twitter:description" content="[^"]*" \/>/, `<meta name="twitter:description" content="${description}" />`);
  }
  if (meta.type) html = replaceTag(html, /<meta property="og:type" content="[^"]*" \/>/, `<meta property="og:type" content="${escapeHtml(meta.type)}" />`);
  if (meta.locale) html = replaceTag(html, /<meta property="og:locale" content="[^"]*" \/>/, `<meta property="og:locale" content="${escapeHtml(meta.locale)}" />`);
  if (meta.image) {
    const image = escapeHtml(meta.image);
    html = replaceTag(html, /<meta property="og:image" content="[^"]*" \/>/, `<meta property="og:image" content="${image}" />`);
    html = replaceTag(html, /<meta name="twitter:image" content="[^"]*" \/>/, `<meta name="twitter:image" content="${image}" />`);
    html = replaceTag(html, /<meta property="og:image:alt" content="[^"]*" \/>/, `<meta property="og:image:alt" content="${escapeHtml(clip(meta.imageAlt || '', 300))}" />`);
    // The default image's size does not apply to a post photo.
    html = html.replace(/<meta property="og:image:width" content="[^"]*" \/>/, meta.imageWidth ? `<meta property="og:image:width" content="${Number(meta.imageWidth)}" />` : '');
    html = html.replace(/<meta property="og:image:height" content="[^"]*" \/>/, meta.imageHeight ? `<meta property="og:image:height" content="${Number(meta.imageHeight)}" />` : '');
  }
  const extra = [];
  if (meta.canonical) {
    const url = escapeHtml(`${SITE_ORIGIN}${meta.canonical}`);
    extra.push(`<link rel="canonical" href="${url}" />`);
    html = replaceTag(html, /<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${url}" />`);
  }
  if (meta.noindex) extra.push('<meta name="robots" content="noindex" />');
  if (meta.jsonLd) extra.push(`<script type="application/ld+json">${jsonForHtml(meta.jsonLd)}</script>`);
  return extra.length ? html.replace('</head>', () => `${extra.join('')}</head>`) : html;
}
