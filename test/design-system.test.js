import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const read = file => fs.readFileSync(file, 'utf8');
const files = (folder, kind) => fs.readdirSync(folder, { recursive: true }).map(name => path.join(folder, name)).filter(name => kind.test(name));
const bare = css => css.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = Object.fromEntries([...bare(read('src/styles/tokens.css')).matchAll(/--([\w-]+):([^;]+);/g)].map(([, name, value]) => [name, value.trim()]));

function contrast(one, two) {
  const light = color => { const [r, g, b] = color.match(/[0-9a-f]{2}/gi).map(part => parseInt(part, 16) / 255).map(part => part <= .04045 ? part / 12.92 : ((part + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
  const [a, b] = [light(tokens[one]), light(tokens[two])];
  return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
}

test('colours, sizes, corners and shadows are written in tokens.css only', () => {
  for (const file of files('src/styles', /\.css$/).filter(name => !name.endsWith('tokens.css') && !name.endsWith('fonts.css'))) {
    const css = bare(read(file)), found = [];
    for (const [, name, value] of css.matchAll(/([\w-]+):([^;{}]+)(?=[;}])/g)) {
      if (/#[0-9a-f]{3,8}\b|\b(?:rgb|hsl|oklch)a?\(|gradient\(/i.test(value)) found.push(`${name}:${value}`);
      if (name === 'font-size' && !/^(var\(--t-[\w]+\)|inherit)$/.test(value)) found.push(`${name}:${value}`);
      if (/radius/.test(name) && !value.split(/\s+/).every(part => part === '0' || part === 'inherit' || part.startsWith('var(--r-'))) found.push(`${name}:${value}`);
      if (name === 'box-shadow' && value !== 'none' && !/var\(--(shadow|sun|ink)/.test(value)) found.push(`${name}:${value}`);
      if (name === 'font-family' && !value.startsWith('var(')) found.push(`${name}:${value}`);
      for (const [, used] of value.matchAll(/var\(--([\w-]+)\)/g)) if (!(used in tokens)) found.push(`--${used} does not exist`);
    }
    assert.deepEqual(found, [], file);
  }
});

test('every pair of colours that carries words or an edge meets WCAG AA', () => {
  for (const [text, behind] of [['ink', 'surface'], ['ink', 'canvas'], ['ink', 'mist'], ['ink', 'sun'], ['ink-soft', 'surface'], ['ink-soft', 'canvas'], ['ink-soft', 'mist'], ['green', 'surface'], ['green', 'canvas'], ['green', 'mist'], ['surface', 'green'], ['surface', 'green-deep'], ['surface', 'ink'], ['danger', 'surface'], ['danger', 'canvas'], ['danger', 'danger-mist'], ['ink', 'danger-mist'], ['surface', 'danger'], ['heart', 'surface']]) assert.ok(contrast(text, behind) >= 4.5, `${text} on ${behind}: ${contrast(text, behind).toFixed(2)}`);
  // Edges of fields and buttons, the heart on a soft background, and the ring around what has the focus.
  for (const [edge, behind] of [['line-strong', 'surface'], ['line-strong', 'canvas'], ['heart', 'mist'], ['ink', 'sun']]) assert.ok(contrast(edge, behind) >= 3, `${edge} beside ${behind}`);
});

test('no emoji or arrow stands in for an icon in the interface', () => {
  const picture = /[\u{1F300}-\u{1FAFF}\u{2190}-\u{21FF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}]/u;
  for (const file of files('src', /\.jsx?$/)) read(file).split('\n').forEach((line, at) => { if (!/^\s*(\/\/|\*)/.test(line)) assert.ok(!picture.test(line), `${file}:${at + 1}`); });
  for (const file of files('src/locales', /\.json$/)) for (const [key, value] of Object.entries(JSON.parse(read(file)))) if (typeof value === 'string') assert.ok(!picture.test(value), `${file} ${key}`);
});

test('there is one logo: the bridge with the small sun', async () => {
  const bridge = 'M5 46V31C19 18 57 18 71 31V46H63A11 11 0 0 0 41 46H35A11 11 0 0 0 13 46Z', sun = 'cx="38" cy="14" r="5"';
  for (const file of ['src/Brand.jsx', 'public/assets/logo/favicon.svg', 'public/assets/logo/story-bridge-mark.svg']) { const drawing = read(file); assert.ok(drawing.includes(bridge) && drawing.includes(sun), file); }
  assert.deepEqual(files('public/assets/logo', /\./).map(name => path.basename(name)).sort(), ['favicon.svg', 'story-bridge-mark.svg']);
  for (const [name, width, height] of [['icons/favicon-32.png', 32, 32], ['icons/apple-touch-icon.png', 180, 180], ['icons/app-192.png', 192, 192], ['icons/app-512.png', 512, 512], ['icons/app-maskable-512.png', 512, 512], ['social/story-bridge-share.jpg', 1200, 630]]) {
    const size = await sharp(`public/assets/${name}`).metadata(); assert.deepEqual([size.width, size.height], [width, height], name);
  }
  // Everything the page, the manifest and the offline copy ask for exists.
  const asked = [read('index.html'), read('public/manifest.webmanifest'), read('public/sw.js')].join().match(/(?<=["'])\/(?:assets|robots|manifest)[\w./-]*/g);
  for (const file of asked) assert.ok(fs.existsSync(`public${file}`), file);
});

test('the fonts come from this site and show the words before they arrive', () => {
  const fonts = read('src/styles/fonts.css');
  assert.equal((fonts.match(/@font-face/g) || []).length, (fonts.match(/font-display:swap/g) || []).length);
  for (const [, file] of fonts.matchAll(/url\('([^']+)'\)/g)) assert.ok(fs.existsSync(`node_modules/${file}`), file);
  for (const file of ['index.html', ...files('src', /\.(css|jsx?)$/)]) assert.doesNotMatch(read(file), /fonts\.googleapis|fonts\.gstatic|use\.typekit/, file);
});

test('the photo of an object is never given a height of its own', () => {
  const rules = [...bare(read('src/styles/components/objects.css')).matchAll(/([^{}]*img[^{}]*)\{([^}]*)\}/g)].map(([, , body]) => body);
  assert.ok(rules.some(body => /height:auto/.test(body)));
  for (const body of rules) assert.doesNotMatch(body, /aspect-ratio|max-height|object-fit:(cover|fill)/);
});
