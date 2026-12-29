import { problem } from './media.js';

const BASE = 'https://api.sign-speak.com/v1';
const remoteId = value => { if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,160}$/.test(value)) throw problem('PROVIDER_RESPONSE', 502); return encodeURIComponent(value); };
export function createSignSpeak({ key = '', fetchImpl = fetch, observe = () => {} } = {}) {
  async function request(method, resource, body, idempotency) {
    // Refused here, before any network call: nothing has left this server.
    if (!key.startsWith('s8k_sk_')) throw Object.assign(problem('KEY_MISSING', 503), { notSent: true });
    const started = performance.now();
    let status = 0;
    try {
      const form = body instanceof FormData;
      const response = await fetchImpl(`${BASE}${resource}`, {
        method, redirect: 'error', signal: AbortSignal.timeout(60_000),
        headers: { Authorization: `Bearer ${key}`, ...(body && !form ? { 'Content-Type': 'application/json' } : {}), ...(idempotency ? { 'Idempotency-Key': idempotency } : {}) },
        ...(body ? { body: form ? body : JSON.stringify(body) } : {}),
      });
      status = response.status;
      // 404 can also mean "belongs to another API key". It is not deletion proof.
      if (method === 'DELETE' && response.status === 404) return { deleted: false, notFound: true };
      if (!response.ok) throw problem(response.status === 402 || response.status === 429 ? 'PROVIDER_LIMIT' : response.status === 409 ? 'PROVIDER_CONFLICT' : 'PROVIDER_ERROR', 502);
      const chunks = []; let size = 0;
      for await (const chunk of response.body || []) { size += chunk.length; if (size > 2 * 1024 * 1024) throw problem('PROVIDER_RESPONSE', 502); chunks.push(chunk); }
      return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch (error) { throw error.code?.startsWith('PROVIDER_') || error.code === 'KEY_MISSING' ? error : problem('PROVIDER_UNCERTAIN', 502); }
    finally { observe({ operation: method === 'POST' && resource === '/files' ? 'upload' : method === 'POST' && resource === '/sign/translations' ? 'recognize' : method === 'DELETE' ? 'delete_file' : method === 'GET' ? 'poll' : 'cancel', httpStatus: status, elapsedMs: Math.round(performance.now() - started) }); }
  }
  return {
    upload: ({ bytes, mime, marker }) => {
      const form = new FormData(); form.append('purpose', 'input'); form.append('file', new Blob([bytes], { type: mime }), `${marker}.${mime === 'video/mp4' ? 'mp4' : 'webm'}`);
      return request('POST', '/files', form);
    },
    file: ({ id }) => request('GET', `/files/${remoteId(id)}`),
    recognize: ({ fileId, idempotency, marker }) => request('POST', '/sign/translations', { model: 'iris.5.glance', input: { file_id: fileId }, response_format: 'json', metadata: { iris5: marker } }, idempotency),
    translation: ({ id }) => request('GET', `/sign/translations/${remoteId(id)}`),
    cancel: ({ id }) => request('POST', `/sign/translations/${remoteId(id)}/cancel`, {}),
    remove: ({ id }) => request('DELETE', `/files/${remoteId(id)}`),
    files: ({ after } = {}) => request('GET', `/files?limit=100${after ? `&after=${remoteId(after)}` : ''}`),
  };
}
