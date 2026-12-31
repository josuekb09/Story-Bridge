// Draws the icons and the share picture from the one logo. Run after a change of the logo:
//   node scripts/make-icons.mjs
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';
import { chromium } from 'playwright';

const MARK = '<path d="M5 46V31C19 18 57 18 71 31V46H63A11 11 0 0 0 41 46H35A11 11 0 0 0 13 46Z" fill="#0B5D45"/><circle cx="38" cy="14" r="5" fill="#FFC83D"/>';
// The mark spans 5 to 71 across and 9 to 46 down, so its middle is at 38, 27.5. "room" is the width of the square around it.
const square = (room, background) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${38 - room / 2} ${27.5 - room / 2} ${room} ${room}">${background ? `<rect x="${38 - room / 2}" y="${27.5 - room / 2}" width="${room}" height="${room}" fill="#FFFFFF"/>` : ''}${MARK}</svg>`;
const png = (svg, size, file) => sharp(Buffer.from(svg), { density: 72 * size / 60 }).resize(size, size).png({ compressionLevel: 9 }).toFile(file);

fs.mkdirSync('public/assets/logo', { recursive: true });
fs.writeFileSync('public/assets/logo/favicon.svg', `${square(70, false)}\n`);
fs.writeFileSync('public/assets/logo/story-bridge-mark.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 76 50">${MARK}</svg>\n`);
await png(square(70, false), 32, 'public/assets/icons/favicon-32.png');
await png(square(92, true), 180, 'public/assets/icons/apple-touch-icon.png');
await png(square(92, true), 192, 'public/assets/icons/app-192.png');
await png(square(92, true), 512, 'public/assets/icons/app-512.png');
await png(square(120, true), 512, 'public/assets/icons/app-maskable-512.png');

const font = name => pathToFileURL(path.resolve(`node_modules/@fontsource-variable/${name}/files/${name}-latin-wght-normal.woff2`)).href;
const page = path.resolve('.share-picture.html');
fs.writeFileSync(page, `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Head;src:url(${font('inter-tight')});font-weight:100 900}@font-face{font-family:Text;src:url(${font('inter')});font-weight:100 900}
body{margin:0;width:1200px;height:630px;box-sizing:border-box;padding:88px 96px;background:#FFFFFF;color:#0F1F19;display:flex;flex-direction:column;justify-content:space-between;border-bottom:24px solid #0B5D45}
.name{display:flex;align-items:center;gap:28px;font:700 56px Head}.name svg{width:150px}
h1{margin:0;font:700 84px/1.08 Head;letter-spacing:-.02em}p{margin:20px 0 0;font:400 34px Text;color:#485A52}</style>
<div class="name"><svg viewBox="0 0 76 50">${MARK}</svg>Story Bridge</div><div><h1>Share your culture.<br>Learn from every other.</h1><p>Post in your own language. Read anyone’s story in yours.</p></div>`);
const browser = await chromium.launch();
try {
  const tab = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await tab.goto(pathToFileURL(page).href);
  await tab.evaluate(() => document.fonts.ready);
  await sharp(await tab.screenshot()).jpeg({ quality: 88, mozjpeg: true }).toFile('public/assets/social/story-bridge-share.jpg');
} finally { await browser.close(); fs.unlinkSync(page); }
