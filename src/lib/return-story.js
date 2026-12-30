// The story a signed-out visitor was on when they were asked to sign in, and what they wanted to do.
// Google sign-in leaves the page, so it is kept for this tab only, for one hour.
export const RETURN_TO_ASK = 'ask-an-elder'; // not a story: the page with questions for an elder
export const RETURN_REASONS = ['react', 'comment', 'answer'];
const KEY = 'story-bridge-return-story', MAX_AGE = 60 * 60_000;
let memory = ''; // when the browser blocks storage

function read() {
  let raw = memory;
  try { raw = sessionStorage.getItem(KEY) || memory; } catch { /* private mode */ }
  try {
    const { id, at, why } = JSON.parse(raw);
    return /^[\w-]{1,64}$/.test(id) && Date.now() - at < MAX_AGE ? { id, why: RETURN_REASONS.includes(why) ? why : '' } : null;
  } catch { return null; }
}
export function rememberReturnStory(id, why = 'react') {
  memory = JSON.stringify({ id, at: Date.now(), why });
  try { sessionStorage.setItem(KEY, memory); } catch { /* private mode */ }
}
export const returnStory = () => read()?.id || '';
// What the person pressed, or '' for the page of questions and for a plain sign-in.
export function returnReason() { const kept = read(); return kept && kept.id !== RETURN_TO_ASK ? kept.why : ''; }
export function forgetReturnStory() {
  memory = '';
  try { sessionStorage.removeItem(KEY); } catch { /* private mode */ }
}
export function takeReturnStory() { const id = returnStory(); forgetReturnStory(); return id; }
