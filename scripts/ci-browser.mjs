// Focused browser checks for CI. Needs a production build (npm run build) and Playwright's
// Chromium. Starts the server with a synthetic saved feed and no database (no secrets, no
// network), then runs the public-route smoke test on desktop and phone, the new-visitor
// flow and the Nebius features. Usage: node scripts/ci-browser.mjs [screenshotDir]
import { spawn } from 'node:child_process';
import net from 'node:net';

const shots = process.argv[2] || '_tmp/ci-browser';
const port = await new Promise(resolve => { const probe = net.createServer().listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => resolve(port)); }); });
const origin = `http://127.0.0.1:${port}`;
const rig = spawn(process.execPath, ['scripts/outage-drill.mjs', '--serve', String(port), '--feed', 'test/fixtures/ci-feed.json'], { stdio: ['ignore', 'pipe', 'inherit'] });
const ready = await new Promise(resolve => {
  const timer = setTimeout(() => resolve(false), 60_000);
  rig.stdout.on('data', chunk => { if (String(chunk).includes('serving saved feed')) { clearTimeout(timer); resolve(true); } });
  rig.on('exit', () => { clearTimeout(timer); resolve(false); });
});
const run = (script, args, env) => new Promise(resolve => {
  const child = spawn(process.execPath, [script, ...args], { stdio: 'inherit', env: { ...process.env, ...env } });
  child.on('exit', code => resolve(code ?? 1));
});
let failed = !ready;
if (!ready) console.error('The test server did not start.');
else {
  console.log(`\n== Public routes, desktop and phone (${origin})`);
  if (await run('scripts/live-smoke.mjs', [origin, `${shots}/smoke`], { SMOKE_SAVED_FEED: '1' })) failed = true;
  console.log('\n== New visitor (French phone)');
  if (await run('scripts/new-visitor.mjs', [origin, `${shots}/new-visitor`], { NEW_VISITOR_TRANSLATION_OPTIONAL: '1' })) failed = true;
  console.log('\n== Nebius features (fake Nebius, test sign-in)');
  if (await run('scripts/nebius-browser.mjs', [`${shots}/nebius`])) failed = true;
}
rig.kill();
console.log(failed ? '\nBrowser checks FAILED' : '\nBrowser checks passed');
process.exit(failed ? 1 : 0);
