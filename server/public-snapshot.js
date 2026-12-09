// Last good copy of the public (signed-out) feed, kept so readers still see stories when the
// database is unreachable. Three layers, newest wins:
//   1. memory (updated after every successful public feed build);
//   2. <dir>/feed.json written at runtime (survives until the instance restarts);
//   3. the same file written at build time by scripts/build-snapshot.mjs (survives restarts
//      of one deploy, because Render keeps build output).
// Only data already public to signed-out visitors is stored: no drafts, private or
// members-only posts, emails or account ids.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const SAFE_KEY = /^[A-Za-z0-9_.-]{1,200}$/;

export function createPublicSnapshot({ directory, maxMediaBytes = 150 * 1024 * 1024, clock = () => Date.now() } = {}) {
  const feedFile = directory ? path.join(directory, 'feed.json') : '';
  const mediaDir = directory ? path.join(directory, 'media') : '';
  let current = null, currentHash = '', mediaBytes = -1;

  function readDisk() {
    if (!feedFile) return null;
    try {
      const value = JSON.parse(fs.readFileSync(feedFile, 'utf8'));
      if (!value || !Array.isArray(value.posts) || typeof value.savedAt !== 'string') return null;
      return value;
    } catch { return null; }
  }

  function writeDisk(value) {
    if (!feedFile) return;
    try {
      fs.mkdirSync(directory, { recursive: true });
      const temporary = `${feedFile}.${crypto.randomUUID()}.tmp`;
      fs.writeFileSync(temporary, JSON.stringify(value));
      fs.renameSync(temporary, feedFile);
    } catch { /* a read-only or full disk must never break a live request */ }
  }

  function mediaPath(storageKey, variant) {
    if (!mediaDir || !SAFE_KEY.test(storageKey) || !['', '640', '1280'].includes(variant)) return '';
    return path.join(mediaDir, `${storageKey}${variant ? `-${variant}` : ''}.webp`);
  }

  function usedMediaBytes() {
    if (mediaBytes >= 0) return mediaBytes;
    mediaBytes = 0;
    try { for (const name of fs.readdirSync(mediaDir)) mediaBytes += fs.statSync(path.join(mediaDir, name)).size; } catch {}
    return mediaBytes;
  }

  // Remove saved copies of images and avatars no longer referenced by the public feed:
  // a deleted post, hidden post or deleted account must not linger on disk.
  function pruneMedia(body) {
    if (!mediaDir) return;
    let names = [];
    try { names = fs.readdirSync(mediaDir); } catch { return; }
    for (const name of names) {
      const base = name.replace(/\.webp$/, '');
      const avatar = /^avatar-(.+)-([a-f0-9]{12})$/.exec(base);
      const keep = avatar
        ? body.includes(`/${avatar[1]}/author-avatar?v=${avatar[2]}`)
        : body.includes(base.replace(/-(640|1280)$/, ''));
      if (keep) continue;
      try { fs.rmSync(path.join(mediaDir, name), { force: true }); } catch {}
    }
    mediaBytes = -1;
  }

  return {
    get() {
      if (!current) current = readDisk();
      return current;
    },
    // posts: the signed-out public payload, newest first.
    save(posts, extra = {}) {
      const body = JSON.stringify(posts);
      const hash = crypto.createHash('sha256').update(body).digest('hex');
      const value = { savedAt: new Date(clock()).toISOString(), posts, ...extra };
      current = value;
      if (hash !== currentHash) { currentHash = hash; writeDisk(value); pruneMedia(body); }
      return value;
    },
    find(id) { return this.get()?.posts.find(post => post.id === id) || null; },
    // Public image bytes are immutable (the key includes a content hash), so a copy is always valid.
    readMedia(storageKey, variant = '') {
      const file = mediaPath(storageKey, variant);
      if (!file) return null;
      try { return fs.readFileSync(file); } catch { return null; }
    },
    writeMedia(storageKey, variant = '', buffer) {
      const file = mediaPath(storageKey, variant);
      if (!file || !buffer?.length || fs.existsSync(file)) return;
      if (usedMediaBytes() + buffer.length > maxMediaBytes) return;
      try {
        fs.mkdirSync(mediaDir, { recursive: true });
        fs.writeFileSync(file, buffer, { flag: 'wx' });
        mediaBytes += buffer.length;
      } catch { /* best effort */ }
    },
  };
}
