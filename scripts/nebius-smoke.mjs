// Checks that Nebius Token Factory answers with the key on this machine: lists the models, then
// makes one JSON chat call. Costs a fraction of a cent. Never prints the key.
// Usage: node scripts/nebius-smoke.mjs   (reads NEBIUS_API_KEY from the environment or .env)
import '../server/env.js';
import OpenAI from 'openai';
import { getTask } from '../server/ai/providers.js';

const apiKey = process.env.NEBIUS_API_KEY?.trim();
if (!apiKey) {
  console.error('NEBIUS_API_KEY is not set. Add it to .env (never commit it), then run this again.');
  process.exit(2);
}
const { baseURL, model } = getTask('translate');
const client = new OpenAI({ apiKey, baseURL, organization: null, project: null, maxRetries: 0, timeout: 30_000, logLevel: 'off' });
const seconds = started => `${((Date.now() - started) / 1000).toFixed(2)} s`;
// Provider messages can quote the request, so only the status and error code are printed.
const fail = (step, error) => {
  console.error(`${step} failed: HTTP ${error?.status ?? 'none'}, code ${String(error?.code || error?.name || 'unknown').replace(/[^\w.-]/g, '').slice(0, 60)}`);
  process.exit(1);
};

let started = Date.now();
try {
  const ids = [];
  for await (const item of client.models.list()) ids.push(item.id);
  console.log(`models: ${ids.length} listed in ${seconds(started)}`);
  for (const id of ids.sort()) console.log(`  ${id}${id === model ? '   <- used for translation' : ''}`);
  if (!ids.includes(model)) console.log(`WARNING: ${model} is not in the list. Change it in server/ai/providers.js.`);
} catch (error) { fail('Listing models', error); }

started = Date.now();
try {
  const response = await client.chat.completions.create({
    model, max_tokens: 200, temperature: 0,
    messages: [
      { role: 'system', content: 'Answer only with JSON: {"translation": "..."}.' },
      { role: 'user', content: 'Translate into French: Good morning, my friend.' },
    ],
    response_format: { type: 'json_schema', json_schema: { name: 'translation', strict: true, schema: { type: 'object', properties: { translation: { type: 'string' } }, required: ['translation'], additionalProperties: false } } },
  });
  const time = seconds(started);
  const content = response.choices?.[0]?.message?.content || '';
  let translation;
  try { translation = JSON.parse(content).translation; } catch { /* reported below */ }
  console.log(`chat model: ${response.model || model}`);
  console.log(`tokens: ${response.usage?.prompt_tokens ?? '?'} in, ${response.usage?.completion_tokens ?? '?'} out`);
  console.log(`time: ${time}`);
  if (typeof translation !== 'string' || !translation.trim()) { console.error('The answer was not the JSON that was asked for.'); process.exit(1); }
  console.log(`answer: ${translation}`);
} catch (error) { fail('The chat call', error); }
