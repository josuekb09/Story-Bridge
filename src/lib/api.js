import { say } from './say.js';

const tokenKey = 'story-bridge-owner';
let accountSessionToken = '';

export function setAccountSessionToken(token) {
  accountSessionToken = token || '';
}

export function ownerToken() {
  let token = localStorage.getItem(tokenKey);
  if (!token) {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    token = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(tokenKey, token);
  }
  return token;
}

export const headers = () => ({ 'x-owner-token': ownerToken(), ...(accountSessionToken ? { Authorization: `Bearer ${accountSessionToken}` } : {}) });

export async function apiResponse(url, options = {}) {
  return fetch(url, { ...options, headers: { ...headers(), ...(options.headers || {}) } });
}

// Messages people see when the server gives no friendly error of its own.
export function friendlyStatusMessage(status) {
  if (status === 0) return 'No connection. Check your internet and try again.';
  if (status === 401) return 'Please sign in again.';
  if (status === 403) return 'You do not have access to this.';
  if (status === 404) return 'This could not be found. It may have been removed.';
  if (status === 413) return 'This file is too large.';
  if (status === 429) return 'Too many requests. Please wait a little and try again.';
  if (status >= 500) return 'Story Bridge is having trouble right now. Please try again in a minute.';
  return 'Something went wrong. Please try again.';
}

export async function api(url, options = {}) {
  let response;
  try { response = await apiResponse(url, options); }
  catch (cause) {
    if (cause?.name === 'AbortError') throw cause;
    throw Object.assign(Error(say(friendlyStatusMessage(0))), { status: 0 });
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    // The server answers in English: `message` is for the reader, `original` is for code that looks at the words.
    const original = data.error || friendlyStatusMessage(response.status), error = Error(say(original));
    error.original = original;
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return response.status === 204 ? null : response.json();
}

// Loads a protected file (for example the profile photo) with the session token and
// returns an object URL the page can display. The caller revokes it when replaced.
export async function authorizedObjectUrl(url) {
  const response = await fetch(url, { headers: headers(), cache: 'no-store' });
  if (!response.ok) throw Error(`Request failed (${response.status})`);
  return URL.createObjectURL(await response.blob());
}

// POST a FormData body and report upload progress (0..1). fetch() cannot report upload
// progress, so this uses XMLHttpRequest. Errors match api(): an Error with .status.
export function apiUpload(url, body, onProgress = () => {}) {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', url);
    for (const [name, value] of Object.entries(headers())) request.setRequestHeader(name, value);
    request.upload.onprogress = event => { if (event.lengthComputable) onProgress(event.loaded / event.total); };
    request.onload = () => {
      let data = {};
      try { data = request.responseText ? JSON.parse(request.responseText) : {}; } catch { /* not JSON */ }
      if (request.status >= 200 && request.status < 300) { onProgress(1); resolve(request.status === 204 ? null : data); return; }
      const error = Error(data.error || friendlyStatusMessage(request.status));
      error.status = request.status;
      reject(error);
    };
    request.onerror = () => reject(Object.assign(Error('The connection was lost while uploading. Your text is saved on this device; try again.'), { status: 0 }));
    request.ontimeout = request.onerror;
    request.timeout = 180_000;
    request.send(body);
  });
}
