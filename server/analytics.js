// Cookie-free first-party analytics: daily counts of visits, page views and sign-ups by
// traffic source (utm_source or the referring site) and page group. Nothing personal is
// kept: no IP address, user id, cookie or device id. Counts are held in memory and flushed
// to the database every few minutes when the analytics migration is applied.

export const EVENTS = new Set(['visit', 'view', 'signup']);
const PATH_GROUPS = ['/discover', '/stories', '/cultures', '/objects', '/search', '/share', '/about', '/ai', '/try', '/start', '/guidelines', '/terms', '/privacy', '/profile', '/mine'];

export function cleanSource(value) {
  const source = String(value || '').trim().toLowerCase().replace(/^www\./, '');
  if (!source) return 'direct';
  return /^[a-z0-9][a-z0-9_.-]{0,31}$/.test(source) ? source : 'other';
}

export function pathGroup(value) {
  const path = String(value || '/').split('?')[0];
  if (path === '/' || path === '') return '/';
  return PATH_GROUPS.find(group => path === group || path.startsWith(`${group}/`)) || 'other';
}

const dayOf = time => new Date(time).toISOString().slice(0, 10);

export function createAnalytics({ persist = async () => false, load = async () => null, clock = () => Date.now(), flushMs = 5 * 60_000 } = {}) {
  const pending = new Map();   // "day|event|source|path" -> count, not yet in the database
  const unsaved = new Map();   // same, kept when the database table is not there yet
  let timer = null, flushing = null;
  const keyOf = row => `${row.day}|${row.event}|${row.source}|${row.path}`;
  const rowOf = (key, count) => { const [day, event, source, path] = key.split('|'); return { day, event, source, path, count }; };

  function record(event, source, path) {
    if (!EVENTS.has(event)) return false;
    const key = keyOf({ day: dayOf(clock()), event, source: cleanSource(source), path: pathGroup(path) });
    pending.set(key, (pending.get(key) || 0) + 1);
    if (pending.size > 5000) pending.clear();     // bounded memory even under abuse
    if (!timer && flushMs) { timer = setTimeout(() => { timer = null; flush(); }, flushMs); timer.unref?.(); }
    return true;
  }

  async function flush() {
    if (flushing) return flushing;
    if (!pending.size) return true;
    const batch = [...pending.entries()];
    pending.clear();
    flushing = (async () => {
      let saved = false;
      try { saved = await persist(batch.map(([key, count]) => rowOf(key, count))); } catch { saved = false; }
      if (!saved) for (const [key, count] of batch) { unsaved.set(key, (unsaved.get(key) || 0) + count); }
      if (unsaved.size > 20000) unsaved.clear();
      return saved;
    })().finally(() => { flushing = null; });
    return flushing;
  }

  // Totals per source for the last `days` days: { days, since, sources: [{ source, visits, views, signups }], stored }.
  async function summary(days = 30) {
    await flush();
    const since = dayOf(clock() - (days - 1) * 86_400_000);
    let stored = true, rows = [];
    try { rows = await load(since); } catch { rows = null; }
    if (!Array.isArray(rows)) { stored = false; rows = []; }
    const all = [...rows, ...[...unsaved.entries()].map(([key, count]) => rowOf(key, count))].filter(row => row.day >= since);
    const bySource = new Map();
    for (const row of all) {
      const entry = bySource.get(row.source) || { source: row.source, visits: 0, views: 0, signups: 0 };
      entry[row.event === 'visit' ? 'visits' : row.event === 'view' ? 'views' : 'signups'] += Number(row.count) || 0;
      bySource.set(row.source, entry);
    }
    return { days, since, stored, sources: [...bySource.values()].sort((a, b) => b.visits - a.visits || b.signups - a.signups) };
  }

  return { record, flush, summary };
}
