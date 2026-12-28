// Starts only the isolated local command. GET checks; no Sign-Speak request.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
const root = process.cwd(), folder = path.resolve('_tmp/iris5/visible');
await fs.mkdir(folder, { recursive: true });
await fs.writeFile(path.join(folder, 'private-canary.txt'), 'IRIS_PRIVATE_CANARY');
const child = spawn(process.execPath, ['scripts/iris5-dev.mjs'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, STORY_SKIP_DOTENV: '1' } });
let output = ''; child.stdout.on('data', chunk => { output += chunk; }); child.stderr.on('data', () => {});
try {
  for (let attempt = 0; !output.includes('IRIS_LOCAL_READY') && attempt < 150; attempt++) {
    if (child.exitCode !== null) throw new Error('IRIS_BOOT_FAILED');
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(output.includes('IRIS_LOCAL_READY'));
  const origin = 'http://127.0.0.1:5175';
  assert.equal((await fetch(`${origin}/iris5`)).status, 200);
  const config = await (await fetch(`${origin}/api/iris5/config`)).json(); assert.equal(config.localOnly, true);
  assert.equal((await fetch(`${origin}/api/iris5/drafts`)).status, 401);
  for (const resource of ['/_tmp/iris5/visible/private-canary.txt', '/_tmp/iris5/visible/private-canary.txt?raw', `/@fs/${root.replaceAll('\\', '/')}/_tmp/iris5/visible/private-canary.txt`, '/.env', '/server/iris5/service.js?raw']) {
    const response = await fetch(`${origin}${resource}`); assert.equal(response.status, 403, 'Private files must not be served by Vite.');
  }
  console.log('IRIS_LOCAL_BOOT_AND_PRIVATE_FILE_CHECKS_PASSED');
} finally {
  child.kill(); await new Promise(resolve => child.exitCode !== null ? resolve() : child.once('exit', resolve));
  await fs.unlink(path.join(folder, 'private-canary.txt'));
}
