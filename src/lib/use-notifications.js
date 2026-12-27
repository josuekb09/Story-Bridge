import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

const OFF = { available: false, unread: 0, items: [] };
const send = (url, method, body) => api(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

// The bell. Loaded when the site opens and when its tab becomes visible again, never on a timer.
export function useNotifications(userId) {
  const [state, setState] = useState(OFF), [status, setStatus] = useState('loading');
  const viewer = useRef(userId), changes = useRef(0); viewer.current = userId;
  const load = useCallback(async () => {
    if (!userId) return;
    const before = changes.current, answer = await api('/api/notifications').catch(() => null);
    if (viewer.current !== userId) return;
    // Asked before something was marked as read, answered after: this list is already old.
    if (before !== changes.current) return;
    // A lost connection keeps the list that is on screen.
    if (answer) setState(answer);
    setStatus(answer?.available ? 'ready' : 'unavailable');
  }, [userId]);
  useEffect(() => {
    setState(OFF); setStatus('loading');
    if (!userId) return undefined;
    load();
    const onVisible = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [userId, load]);

  // One notification, or all of them. Only what is on screen: later ones stay unread.
  async function markRead(item) {
    const until = item ? item.at : state.items.map(entry => entry.at).sort().at(-1);
    if (!until || item && !item.unread) return;
    await send('/api/notifications/read', 'POST', { key: item?.key || '', until });
    if (viewer.current !== userId) return;
    changes.current += 1;
    setState(all => ({ ...all, unread: item ? Math.max(0, all.unread - 1) : 0, items: all.items.map(entry => !item || entry.key === item.key ? { ...entry, unread: false } : entry) }));
  }
  async function setEmail(email, lang) {
    await send('/api/notifications/settings', 'PUT', { email, lang });
    if (viewer.current !== userId) return;
    changes.current += 1; setState(all => ({ ...all, email, emailAsked: true }));
  }
  return { ...state, status, load, markRead, setEmail };
}
