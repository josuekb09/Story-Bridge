import { say } from './say.js';
// Small texts about a story, the same on every card and page.
export function storyTitle(story) {
  return story.title || (story.text || say('A voice carried across languages')).split(/[.!?\n]/)[0].slice(0, 90);
}

const UNITS = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]];
const formats = new Map();
export function timeAgo(value, lang = undefined) {
  const at = value ? new Date(value).getTime() : NaN;
  if (Number.isNaN(at)) return '';
  if (!formats.has(lang)) { let format; try { format = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }); } catch { format = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }); } formats.set(lang, format); }
  const seconds = Math.round((at - Date.now()) / 1000);
  for (const [unit, size] of UNITS) if (Math.abs(seconds) >= size) return formats.get(lang).format(Math.round(seconds / size), unit);
  return formats.get(lang).format(0, 'minute');
}

export const storyAddress = id => new URL(`/stories/${encodeURIComponent(id)}`, window.location.origin).href;

// Opens the phone's share sheet, or copies the link. Answers 'shared', 'copied', '' (closed by the
// person) or 'failed' (the browser allows neither).
export async function shareStory(story) {
  const title = storyTitle(story), url = storyAddress(story.id);
  if (navigator.share) {
    try { await navigator.share({ title, text: `${title} — Story Bridge`, url }); return 'shared'; }
    catch (error) { if (error?.name === 'AbortError') return ''; }
  }
  try { await navigator.clipboard.writeText(url); return 'copied'; } catch { return 'failed'; }
}

// Other stories to read after this one: the same language or place first, then the newest.
export function relatedStories(story, stories, count = 3) {
  const near = other => (other.originalLanguage && other.originalLanguage === story.originalLanguage ? 2 : 0) + (other.region && other.region === story.region ? 1 : 0);
  return stories.filter(other => other.id !== story.id).map((other, at) => [other, near(other), at]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).slice(0, count).map(([other]) => other);
}

// A plain click opens the story here; with a modifier key the browser opens the link itself.
export const openHere = action => event => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.button) return; event.preventDefault(); action(); };
