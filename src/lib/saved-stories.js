// Stories a person saved to read again. The list stays on this device, one list for each account and
// one for visitors: nothing is sent to the server, and the privacy page says so.
import { useSyncExternalStore } from 'react';

const PREFIX = 'story-bridge-saved:', MOST = 200, EMPTY = [];
const lists = new Map(), listeners = new Set();
const keyOf = owner => PREFIX + (owner || 'visitor');

export function savedStories(owner) {
  const key = keyOf(owner);
  if (!lists.has(key)) {
    let ids = EMPTY;
    try { const value = JSON.parse(localStorage.getItem(key) || '[]'); if (Array.isArray(value)) ids = value.filter(id => typeof id === 'string' && /^[\w-]{1,64}$/.test(id)).slice(0, MOST); } catch { /* blocked or damaged: start empty */ }
    lists.set(key, ids);
  }
  return lists.get(key);
}
function write(owner, ids) {
  const key = keyOf(owner);
  lists.set(key, ids);
  try { if (ids.length) localStorage.setItem(key, JSON.stringify(ids)); else localStorage.removeItem(key); } catch { /* kept until the page closes */ }
  listeners.forEach(listener => listener());
}
// Newest first. Answers whether the story is saved now.
export function toggleSaved(owner, id) {
  const ids = savedStories(owner), saved = ids.includes(id);
  write(owner, saved ? ids.filter(item => item !== id) : [id, ...ids].slice(0, MOST));
  return !saved;
}
export const forgetSaved = owner => write(owner, []);
const subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener); };
export const useSaved = owner => useSyncExternalStore(subscribe, () => savedStories(owner), () => EMPTY);
