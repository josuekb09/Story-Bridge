// Thin wrapper around Nebius Token Factory (an OpenAI-compatible API). Server only.
// Never logs the key or story text, and never passes a raw provider error to a caller.
import OpenAI from 'openai';
import { createTokenBudget } from './budget.js';
import { getTask } from './providers.js';

export class AppError extends Error {
  constructor(code, status, publicMessage) {
    super(code);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.publicMessage = publicMessage;
  }
}

const UNAVAILABLE = 'AI is temporarily unavailable. Please try again later.';
const ERRORS = {
  AI_KEY_MISSING: [503, 'AI is not set up on this server.'],
  AI_UNKNOWN_TASK: [500, UNAVAILABLE],
  AI_OFF: [503, 'This AI feature is not switched on.'],
  AI_BUDGET_SPENT: [503, 'AI has reached its limit for today. Please try again tomorrow.'],
  AI_AUTH: [502, UNAVAILABLE],
  AI_RATE_LIMITED: [503, 'AI is busy. Please try again in a few minutes.'],
  AI_TIMEOUT: [504, 'AI took too long to answer. Please try again.'],
  AI_PROVIDER_ERROR: [502, UNAVAILABLE],
  AI_BAD_RESPONSE: [502, UNAVAILABLE],
};
export const aiError = code => new AppError(code, ...ERRORS[code]);

function fromProvider(error) {
  if (error instanceof AppError) return error;
  if (error instanceof OpenAI.APIConnectionTimeoutError) return aiError('AI_TIMEOUT');
  if (error?.status === 401 || error?.status === 403) return aiError('AI_AUTH');
  if (error?.status === 429) return aiError('AI_RATE_LIMITED');
  return aiError('AI_PROVIDER_ERROR');
}

function createClient({ apiKey, baseURL, fetchImpl }) {
  return new OpenAI({
    apiKey, baseURL,
    // The SDK would otherwise pick these up from OPENAI_* variables and send them to Nebius.
    organization: null, project: null,
    // One attempt: the caller already has a fallback, and the visitor is waiting.
    maxRetries: 0,
    logLevel: 'off',
    ...(fetchImpl ? { fetch: fetchImpl } : {}),
  });
}

// How long to wait when Nebius says "too many requests" and names a time. Null means do not
// retry: no time was given, or it is longer than a waiting visitor should be kept.
const MAX_RETRY_WAIT_MS = 10_000;
export function retryWaitMs(error, now = Date.now()) {
  if (error?.status !== 429) return null;
  const header = error.headers?.get?.('retry-after')?.trim();
  if (!header) return null;
  const wait = /^\d+(\.\d+)?$/.test(header) ? Number(header) * 1000 : Date.parse(header) - now;
  return Number.isFinite(wait) && wait <= MAX_RETRY_WAIT_MS ? Math.max(0, wait) : null;
}

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
// A high guess (scripts such as Amharic use more tokens per letter), used to hold budget before
// a call and to count a call that failed without saying what it used.
const guessTokens = text => Math.ceil(String(text).length / 2);

// complete: schema is { name, schema } with a JSON Schema whose top level is an object.
// Returns the parsed object when a schema is given, otherwise the text.
export function createNebius({ env = process.env, fetchImpl, budget = createTokenBudget({ env }), log = line => console.log(line), wait = pause, model = '' } = {}) {
  // Every call to Nebius goes through here: key, budget, one bounded retry, and a usage line.
  // The line has counts only. It never holds story text, a story id or the key.
  async function call(task, input, run) {
    const config = getTask(task, env);
    if (!config) throw aiError('AI_UNKNOWN_TASK');
    if (model) config.model = model; // the bench compares models; the app never sets this
    const apiKey = env.NEBIUS_API_KEY?.trim();
    if (!apiKey) throw aiError('AI_KEY_MISSING');
    const inputGuess = guessTokens(input);
    const held = budget.reserve(inputGuess + (config.maxTokens || 0));
    if (!held) throw aiError('AI_BUDGET_SPENT');
    const started = Date.now();
    const report = (status, usage) => log(JSON.stringify({ event: 'nebius_call', task, model: config.model, status, tokensIn: usage?.prompt_tokens ?? null, tokensOut: usage?.completion_tokens ?? null, ms: Date.now() - started }));
    const client = createClient({ apiKey, baseURL: config.baseURL, fetchImpl });
    try {
      let response;
      try { response = await run(client, config); }
      catch (error) {
        const delay = retryWaitMs(error);
        if (delay === null) throw error;
        await wait(delay);
        response = await run(client, config);
      }
      const usage = response?.usage;
      const total = Number(usage?.total_tokens ?? (usage?.prompt_tokens ?? 0) + (usage?.completion_tokens ?? 0));
      held.settle(total > 0 ? total : inputGuess);
      report('ok', usage);
      return response;
    } catch (error) {
      const known = fromProvider(error);
      // A refused call costs nothing. One that timed out or broke may have been charged.
      held.settle(known.code === 'AI_AUTH' || known.code === 'AI_RATE_LIMITED' ? 0 : inputGuess);
      report(known.code);
      throw known;
    }
  }

  return {
    usage: () => budget.usage(),
    // One vector per text, in the same order.
    async embed(texts) {
      const response = await call('embed', texts.join('\n'), (client, config) => client.embeddings.create({ model: config.model, input: texts, encoding_format: 'float' }, { timeout: config.timeoutMs }));
      const vectors = [];
      for (const [position, item] of (response?.data || []).entries()) vectors[item.index ?? position] = item.embedding;
      const size = vectors[0]?.length;
      if (vectors.length !== texts.length || !size || Array.from(vectors).some(vector => !Array.isArray(vector) || vector.length !== size || !vector.every(Number.isFinite))) throw aiError('AI_BAD_RESPONSE');
      return vectors;
    },
    async complete({ task, messages, schema }) {
      const response = await call(task, messages.map(message => message.content).join('\n'), (client, config) => client.chat.completions.create({
        model: config.model,
        messages,
        max_tokens: config.maxTokens,
        temperature: 0.2,
        ...(schema ? { response_format: { type: 'json_schema', json_schema: { name: schema.name, strict: true, schema: schema.schema } } } : {}),
      }, { timeout: config.timeoutMs }));
      const choice = response?.choices?.[0];
      const content = choice?.message?.content;
      // A cut-off answer would silently lose the end of a story, so it counts as a failure.
      if (choice?.finish_reason === 'length' || choice?.message?.refusal || typeof content !== 'string' || !content.trim()) throw aiError('AI_BAD_RESPONSE');
      if (!schema) return content.trim();
      let value;
      try { value = JSON.parse(content); } catch { throw aiError('AI_BAD_RESPONSE'); }
      const missing = (schema.schema.required || []).some(key => !Object.hasOwn(Object(value), key));
      if (!value || typeof value !== 'object' || Array.isArray(value) || missing) throw aiError('AI_BAD_RESPONSE');
      return value;
    },
  };
}
