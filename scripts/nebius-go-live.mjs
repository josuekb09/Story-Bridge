// Is Nebius ready for the site? Checks the key, the models, a translation with kept words, word
// suggestions, closeness in meaning and a bridge, with the app's own code and invented stories.
// Usage: node scripts/nebius-go-live.mjs [--yes]   (reads NEBIUS_API_KEY from the environment or .env)
// Exit code: 0 all passed, 1 something failed, 2 not run. Never prints the key. See docs/nebius/go-live.md.
import '../server/env.js';
import { agreed, goLive, RUN_TOKENS, USUAL_TOKENS } from './nebius-go-live-lib.mjs';

if (!process.env.NEBIUS_API_KEY?.trim()) { console.error('NEBIUS_API_KEY is not set. Add it to .env (never commit it), then run this again.'); process.exit(2); }
console.log(`This sends three short invented stories to Nebius. It usually takes about ${USUAL_TOKENS} tokens and stops at ${RUN_TOKENS}. It uses your credit.`);
if (!await agreed('Run it?')) process.exit(2);
const { passed, failed, tokens } = await goLive();
console.log(failed ? `\n${failed} failed, ${passed} passed, ${tokens} tokens. Do not switch the site yet: see docs/nebius/go-live.md.` : `\nAll ${passed} passed, ${tokens} tokens. The next step is in docs/nebius/go-live.md.`);
process.exitCode = failed ? 1 : 0;
