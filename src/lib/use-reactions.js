import { useEffect, useRef, useState } from 'react';
import { api } from './api.js';

const PAGE = 24; // the most stories the server answers for at once

// Reactions for the stories on screen, asked for together. For each story:
// undefined = loading, null = not available (hide the buttons), else { counts, mine }.
// comments: { id: how many }, without the stories whose author turned comments off.
export function useReactions(ids, { enabled = true, signedIn = false } = {}) {
  const [items, setItems] = useState({});
  const [comments, setComments] = useState({});
  const [errors, setErrors] = useState({}), [notices, setNotices] = useState({}); // notices: { kind, name } while a person is told that their name will be shown
  const latest = useRef({}), requested = useRef(new Set()), generation = useRef(0), viewer = useRef(signedIn), queue = useRef(new Map());
  const update = change => { latest.current = change(latest.current); setItems(latest.current); };
  const key = enabled ? ids.join() : '';

  useEffect(() => {
    // The list is emptied when someone signs in or out: "mine" then belongs to somebody else.
    if (!key || viewer.current !== signedIn) { viewer.current = signedIn; generation.current += 1; requested.current = new Set(); update(() => ({})); setComments({}); setErrors({}); setNotices({}); }
    if (!key) return;
    const missing = key.split(',').filter(id => !requested.current.has(id)), turn = generation.current;
    for (let at = 0; at < missing.length; at += PAGE) {
      const part = missing.slice(at, at + PAGE);
      part.forEach(id => requested.current.add(id));
      api(`/api/reactions?ids=${part.map(encodeURIComponent).join(',')}`).catch(() => null).then(answer => {
        if (generation.current === turn && answer?.comments) setComments(all => ({ ...all, ...answer.comments }));
        if (generation.current === turn) update(all => ({ ...all, ...Object.fromEntries(part.map(id => [id, (answer?.available && answer.reactions?.[id]) || null])) }));
      });
    }
  }, [key, signedIn]);

  // Shows the change at once, then saves it. Quick presses are sent one after another, and only the
  // last choice counts. If saving fails, the button goes back to what the server has.
  async function toggle(id, kind, namesSeen = false) {
    if (!latest.current[id]) return;
    const name = `${id} ${kind}`, turn = generation.current;
    const show = on => { if (generation.current === turn) update(all => {
      const item = all[id];
      if (!item || item.mine.includes(kind) === on) return all;
      return { ...all, [id]: { counts: { ...item.counts, [kind]: Math.max(0, item.counts[kind] + (on ? 1 : -1)) }, mine: on ? [...item.mine, kind] : item.mine.filter(other => other !== kind) } };
    }); };
    const saved = latest.current[id].mine.includes(kind), running = queue.current.get(name);
    const job = running || { saved, want: saved };
    job.want = !job.want;
    show(job.want);
    if (running) return;
    queue.current.set(name, job);
    setErrors(all => ({ ...all, [id]: '' })); setNotices(all => ({ ...all, [id]: null }));
    try {
      while (job.saved !== job.want) {
        const want = job.want;
        await api(`/api/stories/${encodeURIComponent(id)}/reactions/${kind}`, { method: want ? 'PUT' : 'DELETE', ...(want && namesSeen ? { headers: { 'content-type': 'application/json' }, body: '{"namesSeen":true}' } : {}) });
        job.saved = want;
      }
    } catch (error) {
      show(job.saved);
      if (generation.current !== turn) return;
      if (error.data?.code === 'names') { setNotices(all => ({ ...all, [id]: { kind, name: error.data.name || '' } })); return; }
      setErrors(all => ({ ...all, [id]: error.status === 429 ? 'reactions.tooMany' : error.status === 401 ? 'reactions.signInAgain' : 'reactions.failed' }));
    } finally { queue.current.delete(name); }
  }
  // The answer to that notice: react with the name, or not at all.
  function answer(id, yes) { const kind = notices[id]?.kind; setNotices(all => ({ ...all, [id]: null })); if (yes && kind) toggle(id, kind, true); }
  // The comments panel has just read the list, so it knows the number better.
  const setCommentCount = (id, count) => setComments(all => all[id] === count ? all : { ...all, [id]: count });
  return { items, errors, notices, comments, setCommentCount, toggle, answer };
}
