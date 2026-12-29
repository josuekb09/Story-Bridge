// IRIS 5 trial site for the judges: one server for the built page (dist/) and the IRIS 5 API.
// Reads only PORT, SIGN_SPEAK_API_KEY and the optional IRIS5_* limits from the environment (never .env).
// Never loads the Story Bridge database, accounts or social routes. This is the only script that
// accepts visitors from outside this computer; scripts/iris5-dev.mjs stays local.
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createDemo } from '../server/iris5/demo.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let commit = process.env.RENDER_GIT_COMMIT || '';
if (!commit) { try { commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { commit = 'unknown'; } }
const port = Number(process.env.PORT || 10000);
const demo = createDemo({ env: process.env, dist: path.join(root, 'dist'), dataDir: process.env.IRIS5_DATA_DIR || path.join(root, 'data', 'iris5-demo'), commit });
await demo.start();
const server = demo.app.listen(port, '0.0.0.0', () => console.log(`IRIS5_DEMO_READY port ${port} commit ${commit.slice(0, 12)} limits ${JSON.stringify(demo.settings)}`));
server.requestTimeout = 120_000;
const stop = async () => { server.close(); await demo.close(); process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
