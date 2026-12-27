// Shows how close the public stories are to each other, so that a person can choose
// SIMILARITY_THRESHOLD in server/bridge.js. It changes nothing. The stories are read from the
// public list, as any visitor sees them; nothing is saved.
// Usage: node scripts/nebius-scores.mjs [site address] [--yes]
import '../server/env.js';
import { SIMILARITY_THRESHOLD } from '../server/bridge.js';
import { agreed, limits, scorePairs } from './nebius-go-live-lib.mjs';

if (!process.env.NEBIUS_API_KEY?.trim()) { console.error('NEBIUS_API_KEY is not set. Add it to .env (never commit it), then run this again.'); process.exit(2); }
const origin = (process.argv.slice(2).find(item => /^https?:/.test(item)) || 'https://story-bridge.onrender.com').replace(/\/$/, '');
const response = await fetch(`${origin}/api/stories`, { signal: AbortSignal.timeout(90_000) });
if (!response.ok) { console.error(`The stories could not be read (HTTP ${response.status}).`); process.exit(1); }
const posts = await response.json(), letters = posts.reduce((sum, post) => sum + String(post.text || '').length, 0);
console.log(`${posts.length} public stories, about ${Math.ceil(letters / 3)} tokens. Their text goes to Nebius, and it uses your credit.`);
if (!await agreed('Run it?')) process.exit(2);

try {
  const { stories, pairs, tokens } = await scorePairs({ posts });
  const name = post => `${(post.title || String(post.text)).replace(/\s+/g, ' ').slice(0, 40)} (${post.originalLanguage || '?'}${post.region ? `, ${post.region}` : ''})`;
  console.log(`\n${pairs.length} pairs from different languages or countries, the closest first. Read both stories of a pair, then ask: would a reader see why they belong together?\n`);
  let marked = false;
  for (const pair of pairs.slice(0, 60)) {
    if (!marked && pair.score < SIMILARITY_THRESHOLD) { console.log(`------ the limit today: ${SIMILARITY_THRESHOLD} ------`); marked = true; }
    console.log(`${pair.score.toFixed(3)}  ${name(pair.a)}  |  ${name(pair.b)}`);
  }
  console.log('\nlimit  pairs  stories with a candidate');
  for (const row of limits(pairs)) console.log(`${row.limit.toFixed(2)}   ${String(row.pairs).padStart(5)}  ${row.stories} of ${stories.length}`);
  console.log(`\n${tokens} tokens used. Choose the score just under the last pair that makes sense, and write it in server/bridge.js.`);
} catch (error) { console.error(`Nebius did not answer (${error?.code || 'unknown'}).`); process.exitCode = 1; }
