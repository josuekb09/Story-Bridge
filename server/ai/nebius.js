// Thin wrapper around Nebius Token Factory (an OpenAI-compatible API). Server only.
// Never logs the key or story text, and never passes a raw provider error to a caller.
import OpenAI from 'openai';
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

// schema: { name, schema } with a JSON Schema whose top level is an object.
// Returns the parsed object when a schema is given, otherwise the text.
export function createNebius({ env = process.env, fetchImpl } = {}) {
  return {
    async complete({ task, messages, schema }) {
      const config = getTask(task, env);
      if (!config) throw aiError('AI_UNKNOWN_TASK');
      const apiKey = env.NEBIUS_API_KEY?.trim();
      if (!apiKey) throw aiError('AI_KEY_MISSING');
      try {
        const client = createClient({ apiKey, baseURL: config.baseURL, fetchImpl });
        const response = await client.chat.completions.create({
          model: config.model,
          messages,
          max_tokens: config.maxTokens,
          temperature: 0.2,
          ...(schema ? { response_format: { type: 'json_schema', json_schema: { name: schema.name, strict: true, schema: schema.schema } } } : {}),
        }, { timeout: config.timeoutMs });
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
      } catch (error) { throw fromProvider(error); }
    },
  };
}
