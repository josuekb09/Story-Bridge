import { apiResponse } from './api.js';

const FEED = '/api/stories?limit=12', FRESH_MS = 5000;
const signedIn = () => { try { return Object.keys(localStorage).some(key => /^sb-.+-auth-token$/.test(key)); } catch { return true; } };

// A visitor who opens the feed asks for it at once, together with the settings and not after them. The
// site then asks again as it learns who is there: within a few seconds the same answer serves for that.
let early = typeof window !== 'undefined' && ['/', '/discover'].includes(window.location.pathname) && !signedIn()
  ? { at: Date.now(), answer: apiResponse(FEED).catch(() => null) } : null;

export async function feedResponse(visitor) {
  if (visitor && early && Date.now() - early.at < FRESH_MS) {
    const response = await early.answer;
    if (response?.ok) return response.clone();
  }
  early = null;
  return apiResponse(FEED);
}
