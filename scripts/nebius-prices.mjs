// Fills docs/nebius/bench/prices.json with the prices Nebius lists today for each model in it.
// Usage: node scripts/nebius-prices.mjs   (reads NEBIUS_API_KEY from the environment or .env)
// Listing models is free: it sends no story and uses no tokens. Never prints the key.
// Source: GET <base URL>/models?verbose=true, whose "pricing" gives USD per token as text.
import fs from 'node:fs';
import '../server/env.js';
import { getTask, TASK_NAMES } from '../server/ai/providers.js';

const FILE = new URL('../docs/nebius/bench/prices.json', import.meta.url);
const key = process.env.NEBIUS_API_KEY?.trim();
if (!key) { console.error('NEBIUS_API_KEY is not set. Add it to .env (never commit it), then run this again.'); process.exit(2); }

const base = getTask('translate').baseURL.replace(/\/?$/, '/');
const response = await fetch(`${base}models?verbose=true`, { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(30_000) });
if (!response.ok) { console.error(`Nebius answered ${response.status}. ${[401, 403].includes(response.status) ? 'The key was refused.' : ''}`.trim()); process.exit(1); }
const listed = new Map(((await response.json()).data || []).map(model => [model.id, model]));

const perMillion = value => value === undefined || value === null || value === '' || !Number.isFinite(Number(value)) ? null : Math.round(Number(value) * 1e6 * 10_000) / 10_000;
const prices = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const today = new Date().toISOString().slice(0, 10);
const inUse = new Set(TASK_NAMES.map(task => getTask(task).model));
for (const id of new Set([...inUse, ...Object.keys(prices.models)])) {
  const model = listed.get(id), fast = listed.get(`${id}-fast`);
  prices.models[id] = {
    listed: Boolean(model),
    in: perMillion(model?.pricing?.prompt), out: perMillion(model?.pricing?.completion),
    ...(fast ? { fastIn: perMillion(fast.pricing?.prompt), fastOut: perMillion(fast.pricing?.completion) } : {}),
    source: `${base}models?verbose=true`, checked: today,
  };
  console.log(`${model ? 'listed ' : 'MISSING'}  ${id}${inUse.has(id) ? '  (used by the site)' : ''}  in ${prices.models[id].in ?? '?'}  out ${prices.models[id].out ?? '?'}  USD per million tokens`);
}
fs.writeFileSync(FILE, `${JSON.stringify(prices, null, 2)}\n`);
const gone = [...inUse].filter(id => !listed.has(id));
if (gone.length) { console.error(`\nNot offered any more: ${gone.join(', ')}. Choose a replacement before going live (see docs/nebius/go-live.md).`); process.exitCode = 1; }
