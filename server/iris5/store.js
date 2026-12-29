import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { problem } from './media.js';

export const digest = value => crypto.createHash('sha256').update(value).digest('hex');
export const validId = id => typeof id === 'string' && /^[0-9a-f-]{36}$/.test(id);
export const owns = (record, token) => {
  if (!record || typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token) || !/^[a-f0-9]{64}$/.test(record.ownerHash || '')) return false;
  return crypto.timingSafeEqual(Buffer.from(digest(token)), Buffer.from(record.ownerHash));
};

// Dev defaults: 3 analyses a day for the whole installation, 10 drafts. The trial site passes its own limits.
export const LOCAL_LIMITS = Object.freeze({ drafts: 10, draftsPerOwner: 10, daily: 3, total: Infinity, visitorDaily: Infinity });
export function createSignedStore({ data, videos, limits = LOCAL_LIMITS }) {
  limits = { ...LOCAL_LIMITS, ...limits };
  let queue = Promise.resolve();
  const serial = operation => { const work = queue.then(operation); queue = work.catch(() => {}); return work; };
  const filename = id => { if (!validId(id)) throw problem('NOT_FOUND', 404); return path.join(data, `${id}.json`); };
  const videoPath = id => { if (!validId(id)) throw problem('NOT_FOUND', 404); return path.join(videos, `${id}.video`); };
  async function read(id) { try { return JSON.parse(await fs.readFile(filename(id), 'utf8')); } catch (error) { if (error.code === 'ENOENT') return null; throw error; } }
  async function write(record) {
    await fs.mkdir(data, { recursive: true });
    const temporary = `${filename(record.id)}.${crypto.randomUUID()}.tmp`;
    await fs.writeFile(temporary, JSON.stringify(record), { flag: 'wx' });
    for (let attempt = 0; ; attempt++) {
      try { await fs.rename(temporary, filename(record.id)); break; }
      catch (error) { if (attempt >= 5 || !['EPERM', 'EACCES', 'EBUSY'].includes(error.code)) throw error; await new Promise(resolve => setTimeout(resolve, 10 * (attempt + 1))); }
    }
    return record;
  }
  async function budget() {
    await fs.mkdir(data, { recursive: true });
    const day = new Date().toISOString().slice(0, 10);
    let current;
    try { current = JSON.parse(await fs.readFile(path.join(data, 'budget.json'), 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    const total = current?.total ?? current?.keys?.length ?? 0;
    if (!current || current.day !== day) current = { day, keys: [], visitors: {}, total };
    current.visitors ||= {}; current.total = total;
    return current;
  }
  function verdict(current, visitor) {
    if (current.total >= limits.total) throw problem('TOTAL_LIMIT', 429);
    if (current.keys.length >= limits.daily) throw problem('DAILY_LIMIT', 429);
    if (visitor && (current.visitors[visitor] || 0) >= limits.visitorDaily) throw problem('VISITOR_LIMIT', 429);
  }
  async function list() {
    await fs.mkdir(data, { recursive: true });
    const names = (await fs.readdir(data)).filter(name => /^[0-9a-f-]{36}\.json$/.test(name));
    return (await Promise.all(names.map(name => read(name.slice(0, -5))))).filter(Boolean);
  }
  return {
    read, list, videoPath,
    update: (id, mutate) => serial(async () => { const record = await read(id); if (!record) throw problem('NOT_FOUND', 404); return write(await mutate(record)); }),
    create: (record, bytes) => serial(async () => {
      const records = await list();
      const same = records.find(row => !row.deleted && row.ownerHash === record.ownerHash && row.videoHash === record.videoHash);
      if (same) return same;
      const live = records.filter(row => !row.deleted);
      if (live.length >= limits.drafts || live.filter(row => row.ownerHash === record.ownerHash).length >= limits.draftsPerOwner) throw problem('LOCAL_LIMIT', 429);
      await fs.mkdir(videos, { recursive: true });
      await fs.writeFile(videoPath(record.id), bytes, { flag: 'wx' });
      return write(record);
    }),
    removeVideo: async id => { await fs.unlink(videoPath(id)).catch(error => { if (error.code !== 'ENOENT') throw error; }); },
    // Analyses still possible: for this visitor today (also within the site's limits), and for the site in total.
    // Only two numbers: nothing about who the visitor is.
    left: visitor => serial(async () => {
      const current = await budget(), count = value => Number.isFinite(value) ? Math.max(0, value) : null;
      const site = count(limits.total - current.total), today = count(limits.daily - current.keys.length), own = visitor ? count(limits.visitorDaily - (current.visitors[visitor] || 0)) : null;
      return { you: Math.min(...[site, today, own].filter(value => value !== null)), site };
    }),
    // Throws the limit code that a new analysis would hit, without counting it.
    check: visitor => serial(async () => { verdict(await budget(), visitor); }),
    reserve: (key, visitor) => serial(async () => {
      const current = await budget();
      if (current.keys.includes(key)) return;
      verdict(current, visitor);
      current.keys.push(key); current.total = (current.total || 0) + 1;
      if (visitor) current.visitors[visitor] = (current.visitors[visitor] || 0) + 1;
      const file = path.join(data, 'budget.json'), temporary = `${file}.${crypto.randomUUID()}.tmp`;
      await fs.writeFile(temporary, JSON.stringify(current), { flag: 'wx' }); await fs.rename(temporary, file);
    }),
    // Removes every local trace of a record (trial site, after its remote deletion was settled).
    purge: id => serial(async () => { await fs.unlink(videoPath(id)).catch(() => {}); await fs.unlink(filename(id)).catch(error => { if (error.code !== 'ENOENT') throw error; }); }),
  };
}
