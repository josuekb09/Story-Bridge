// One local command. Does not load the app's .env or start its database/auth providers.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { createServer } from 'vite';
import { createSignedStoryAi } from '../server/ai/index.js';
import { createSignedStore } from '../server/iris5/store.js';
import { createSignedService } from '../server/iris5/service.js';
import { createSignedApp } from '../server/iris5/app.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (path.resolve(process.cwd()) !== root) throw new Error('IRIS_WRONG_WORKSPACE');
let key = '';
try { key = parseEnv(fs.readFileSync(path.join(root, '.env'), 'utf8')).SIGN_SPEAK_API_KEY?.trim() || ''; } catch (error) { if (error.code !== 'ENOENT') throw new Error('IRIS_ENV_READ_FAILED'); }
const store = createSignedStore({ data: path.join(root, 'data/iris5'), videos: path.join(root, 'uploads/iris5') });
const service = createSignedService({ store, run: createSignedStoryAi({ key }) });
const app = createSignedApp(service);
const server = await new Promise((resolve, reject) => { const instance = app.listen(3005, '127.0.0.1', () => resolve(instance)); instance.once('error', reject); });
const privateFolders = ['data', 'uploads', 'account-data', '_tmp', '.test-data', '.snapshot', 'server', 'scripts', 'test', 'docs'];
let vite;
try {
  vite = await createServer({ configFile: path.join(root, 'vite.config.js'), logLevel: 'silent', server: {
    host: '127.0.0.1', port: 5175, strictPort: true, proxy: { '/api': 'http://127.0.0.1:3005' },
    headers: { 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Permissions-Policy': 'camera=(self), microphone=(), geolocation=(), payment=()' },
    fs: { strict: true, deny: ['.env', '.env.*', '*.{crt,pem,key}', '**/.git/**', ...privateFolders.map(folder => `${root.replaceAll('\\', '/')}/${folder}/**`)] },
  } });
  await vite.listen();
} catch { await vite?.close(); server.close(); throw new Error('IRIS_LOCAL_SERVER_FAILED'); }
console.log('IRIS_LOCAL_READY http://127.0.0.1:5175/iris5');
const stop = async () => { await vite.close(); server.close(); process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
