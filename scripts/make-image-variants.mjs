// Generates the small static image variants used by src/lib/image-variants.js.
// Idempotent: existing files are kept. Run after adding or replacing a showcase photo.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { variantSlug } from '../src/lib/image-variants.js';

const root = process.cwd();
const africa = JSON.parse(fs.readFileSync(path.join(root, 'src/data/africa-images.json'), 'utf8'));
const thumbs = path.join(root, 'public/assets/photos/thumbs');
fs.mkdirSync(thumbs, { recursive: true });
let made = 0;
for (const [id, image] of Object.entries(africa)) {
  const out = path.join(thumbs, `${id}-160.webp`);
  if (fs.existsSync(out)) continue;
  await sharp(path.join(root, 'public', decodeURI(image.src))).resize(160, 160, { fit: 'cover' }).webp({ quality: 70 }).toFile(out);
  made++;
}
const lulua = path.join(root, 'public/assets/photos/lulua/web');
for (const name of fs.readdirSync(lulua).filter(file => /\.jpe?g$/i.test(file))) {
  for (const width of [480, 960]) {
    const out = path.join(lulua, `${variantSlug(name)}-${width}.webp`);
    if (fs.existsSync(out)) continue;
    await sharp(path.join(lulua, name)).resize({ width, withoutEnlargement: true }).webp({ quality: 74 }).toFile(out);
    made++;
  }
}
console.log(`image variants: ${made} created`);
