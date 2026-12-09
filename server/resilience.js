// Fail-fast access to Supabase.
//
// On 9 Dec 2026 the free Supabase project paused and every API call hung for 7–11 s before
// returning 503. Two small tools prevent that:
//   - createCircuitBreaker: after a network failure or timeout, calls fail instantly for a
//     short time instead of each waiting for their own timeout.
//   - createTimedFetch: a fetch for supabase-js (and the store's direct storage reads) that
//     aborts when response headers have not arrived in time. Only the wait for headers is
//     limited, so a slow listener streaming a long recording is never cut off.

export class UpstreamUnavailableError extends Error {
  constructor(code = 'upstream-unavailable') { super('storage-unavailable'); this.name = 'UpstreamUnavailableError'; this.code = code; }
}

export function createCircuitBreaker({ openMs = 10_000, clock = () => Date.now() } = {}) {
  let openUntil = 0, lastFailureAt = 0, lastSuccessAt = 0, lastCode = '';
  return {
    isOpen: () => openUntil > clock(),
    recordFailure(code = 'network') { lastFailureAt = clock(); lastCode = code; openUntil = lastFailureAt + openMs; },
    recordSuccess() { lastSuccessAt = clock(); openUntil = 0; lastCode = ''; },
    state: () => ({ open: openUntil > clock(), lastFailureAt, lastSuccessAt, lastCode }),
  };
}

export const PROBE_HEADER = 'x-story-bridge-probe';

// Picks a header timeout from the request: reads are short, uploads get more time.
export function timeoutFor(url, method = 'GET', { readMs = 3000, writeMs = 6000, uploadMs = 30_000, downloadMs = 6000 } = {}) {
  const verb = String(method || 'GET').toUpperCase();
  const storageObject = /\/storage\/v1\/object\//.test(String(url));
  if (verb === 'GET' || verb === 'HEAD') return storageObject ? downloadMs : readMs;
  return storageObject ? uploadMs : writeMs;
}

export function createTimedFetch({ fetchImpl = globalThis.fetch, breaker = createCircuitBreaker(), timeouts = {} } = {}) {
  return async function timedFetch(input, init = {}) {
    const url = typeof input === 'string' ? input : input?.url || String(input);
    const method = init.method || (typeof input === 'object' && input?.method) || 'GET';
    const headers = new Headers(init.headers || (typeof input === 'object' ? input?.headers : undefined) || {});
    const probe = headers.has(PROBE_HEADER);
    if (probe) headers.delete(PROBE_HEADER);
    if (!probe && breaker.isOpen()) throw new UpstreamUnavailableError('circuit-open');
    const controller = new AbortController();
    const onCallerAbort = () => controller.abort(init.signal.reason);
    if (init.signal) { if (init.signal.aborted) controller.abort(init.signal.reason); else init.signal.addEventListener('abort', onCallerAbort, { once: true }); }
    const limit = timeoutFor(url, method, timeouts);
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; controller.abort(new UpstreamUnavailableError('timeout')); }, limit);
    try {
      const response = await fetchImpl(input, { ...init, headers, signal: controller.signal });
      // Supabase answers 5xx (and 540 for a paused project) when the database is not serving.
      if (response.status >= 500) breaker.recordFailure(`http-${response.status}`);
      else breaker.recordSuccess();
      return response;
    } catch (error) {
      if (init.signal?.aborted && !timedOut) throw error;
      breaker.recordFailure(timedOut ? 'timeout' : 'network');
      throw new UpstreamUnavailableError(timedOut ? 'timeout' : 'network');
    } finally {
      clearTimeout(timer);
      init.signal?.removeEventListener?.('abort', onCallerAbort);
    }
  };
}

// Resolves with the promise's value, or rejects after ms. The promise keeps running so a
// slow refresh can still fill a cache for the next visitor.
export function withDeadline(promise, ms, code = 'deadline') {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => { timer = setTimeout(() => reject(new UpstreamUnavailableError(code)), ms); }),
  ]).finally(() => clearTimeout(timer));
}
