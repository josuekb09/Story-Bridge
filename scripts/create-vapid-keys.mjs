// Creates the two keys for phone notifications and adds them to .env, without showing them.
// Then copy VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY from .env to Render → Environment.
// Existing keys are never replaced: that would silently disconnect every phone.
import fs from 'node:fs';
import { generateVAPIDKeys } from 'web-push';

const file = process.argv[2] || '.env';
const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
const has = name => new RegExp(`^\\s*(?:export\\s+)?${name}\\s*=\\s*\\S`, 'm').test(text);
if (has('VAPID_PUBLIC_KEY') || has('VAPID_PRIVATE_KEY')) { console.log(`${file} already has notification keys. Nothing was changed.`); process.exit(0); }
const { publicKey, privateKey } = generateVAPIDKeys();
fs.appendFileSync(file, `${text && !text.endsWith('\n') ? '\n' : ''}\n# Phone notifications (web push). VAPID_PRIVATE_KEY is server-only.\nVAPID_PUBLIC_KEY=${publicKey}\nVAPID_PRIVATE_KEY=${privateKey}\n`);
console.log(`Two keys were added to ${file}: VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY. They are not shown here.`);
