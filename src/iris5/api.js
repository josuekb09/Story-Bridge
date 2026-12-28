import { headers } from '../lib/api.js';
export const CONSENT_VERSION = 'asl-training-v1';
export async function signedApi(resource = '', { consent = false, ...options } = {}) {
  let response;
  try { response = await fetch(`/api/iris5${resource}`, { ...options, cache: 'no-store', headers: { ...headers(), ...(consent ? { 'x-iris-consent': CONSENT_VERSION } : {}), ...(options.body && !(options.body instanceof FormData) ? { 'content-type': 'application/json' } : {}) } }); }
  catch { throw Object.assign(new Error('CONNECTION'), { code: 'CONNECTION' }); }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error('IRIS_REQUEST_FAILED'), { code: data.code || 'LOCAL_ERROR' });
  return data;
}
