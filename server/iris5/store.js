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

export function createSignedStore({ data, videos }) {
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
      if (records.filter(row => !row.deleted).length >= 10) throw problem('LOCAL_LIMIT', 429);
      await fs.mkdir(videos, { recursive: true });
      await fs.writeFile(videoPath(record.id), bytes, { flag: 'wx' });
      return write(record);
    }),
    removeVideo: async id => { await fs.unlink(videoPath(id)).catch(error => { if (error.code !== 'ENOENT') throw error; }); },
    reserve: key => serial(async () => {
      await fs.mkdir(data, { recursive: true });
      const file = path.join(data, 'budget.json'), day = new Date().toISOString().slice(0, 10);
      let budget;
      try { budget = JSON.parse(await fs.readFile(file, 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
      if (!budget || budget.day !== day) budget = { day, keys: [] };
      if (budget.keys.includes(key)) return;
      if (budget.keys.length >= 3) throw problem('DAILY_LIMIT', 429);
      budget.keys.push(key);
      const temporary = `${file}.${crypto.randomUUID()}.tmp`;
      await fs.writeFile(temporary, JSON.stringify(budget), { flag: 'wx' }); await fs.rename(temporary, file);
    }),
  };
}
