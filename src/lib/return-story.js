// The story a signed-out visitor was on when they were asked to sign in. Google sign-in leaves the
// page, so it is kept for this tab only, for one hour.
export const RETURN_TO_ASK = 'ask-an-elder'; // not a story: the page with questions for an elder
const KEY = 'story-bridge-return-story', MAX_AGE = 60 * 60_000;
let memory = ''; // when the browser blocks storage

export function rememberReturnStory(id) {
  memory = JSON.stringify({ id, at: Date.now() });
  try { sessionStorage.setItem(KEY, memory); } catch { /* private mode */ }
}
export function returnStory() {
  let raw = memory;
  try { raw = sessionStorage.getItem(KEY) || memory; } catch { /* private mode */ }
  try {
    const { id, at } = JSON.parse(raw);
    return /^[\w-]{1,64}$/.test(id) && Date.now() - at < MAX_AGE ? id : '';
  } catch { return ''; }
}
export function forgetReturnStory() {
  memory = '';
  try { sessionStorage.removeItem(KEY); } catch { /* private mode */ }
}
export function takeReturnStory() { const id = returnStory(); forgetReturnStory(); return id; }
