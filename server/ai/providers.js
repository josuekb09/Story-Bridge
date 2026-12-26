// Which model does which job. Every AI task in the app has one entry here.
// To move a task to another model, change its entry; no other file names a model.
export const DEFAULT_NEBIUS_BASE_URL = 'https://api.tokenfactory.nebius.com/v1/';

const NEBIUS_TEXT = { provider: 'nebius', model: 'Qwen/Qwen3-30B-A3B-Instruct-2507' };

const TASKS = {
  // A reader asks to read a post in another language.
  translate: { ...NEBIUS_TEXT, timeoutMs: 30_000, maxTokens: 8_000 },
  // An author asks for a first translation to edit and approve. Texts can be longer.
  draft: { ...NEBIUS_TEXT, timeoutMs: 60_000, maxTokens: 16_000 },
  // An author asks which of their words may need to stay unchanged. It only asks questions.
  suggest: { ...NEBIUS_TEXT, timeoutMs: 30_000, maxTokens: 1_500 },
  // Turns public stories and search words into vectors, to find texts that are close in meaning.
  embed: { provider: 'nebius', model: 'Qwen/Qwen3-Embedding-8B', timeoutMs: 20_000 },
  // Picks one public story that shares something with another, or none.
  bridge: { ...NEBIUS_TEXT, timeoutMs: 30_000, maxTokens: 800 },
};

export const TASK_NAMES = Object.keys(TASKS);

export function getTask(name, env = process.env) {
  if (!Object.hasOwn(TASKS, name)) return null;
  return { task: name, ...TASKS[name], baseURL: env.NEBIUS_BASE_URL?.trim() || DEFAULT_NEBIUS_BASE_URL };
}

// Only the exact value "nebius" switches providers. Anything else, including a typo, is legacy.
export const requestedProvider = (env = process.env) => env.AI_PROVIDER?.trim().toLowerCase() === 'nebius' ? 'nebius' : 'legacy';
export const hasNebiusKey = (env = process.env) => Boolean(env.NEBIUS_API_KEY?.trim());
// What new requests use right now. Without a key, legacy answers even when nebius is requested.
export const activeProvider = (env = process.env) => requestedProvider(env) === 'nebius' && hasNebiusKey(env) ? 'nebius' : 'legacy';
