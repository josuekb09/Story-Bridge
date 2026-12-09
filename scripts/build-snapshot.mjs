// Saves a copy of the live public feed (and its small 640 px images) into .snapshot/ during
// the Render build, so a freshly started server can show stories even if the database is
// unreachable from its very first request. Public data only. Never fails the build.
//
// Runs when RENDER=true (set by Render) or STORY_SNAPSHOT_FETCH=1. Source defaults to the
// live site; override with STORY_SNAPSHOT_SOURCE.
import fs from 'node:fs';
import path from 'node:path';

const enabled = process.env.RENDER === 'true' || process.env.STORY_SNAPSHOT_FETCH === '1';
if (!enabled) { console.log('build-snapshot: skipped (not a Render build).'); process.exit(0); }

const source = (process.env.STORY_SNAPSHOT_SOURCE || 'https://story-bridge.onrender.com').replace(/\/$/, '');
const directory = path.resolve(process.env.STORY_SNAPSHOT_DIR || '.snapshot');
const mediaDir = path.join(directory, 'media');
const SAFE_KEY = /^[A-Za-z0-9_.-]{1,200}$/;

async function get(url, ms) {
  const response = await fetch(url, { signal: AbortSignal.timeout(ms), headers: { 'user-agent': 'StoryBridgeBuildSnapshot/1.0' } });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response;
}

try {
  const snapshot = await (await get(`${source}/api/public-snapshot`, 60_000)).json();
  if (!snapshot || !Array.isArray(snapshot.posts) || !snapshot.posts.length || snapshot.posts.some(post => typeof post?.id !== 'string')) throw new Error('empty or invalid snapshot');
  fs.mkdirSync(mediaDir, { recursive: true });
  const objectAccess = Array.isArray(snapshot.objectAccess) ? snapshot.objectAccess.filter(item => typeof item?.id === 'string' && ['Public', 'Community only'].includes(item.access)) : undefined;
  fs.writeFileSync(path.join(directory, 'feed.json'), JSON.stringify({ savedAt: snapshot.savedAt || new Date().toISOString(), posts: snapshot.posts, ...(objectAccess ? { objectAccess } : {}) }));
  for (const post of snapshot.posts) {
    const version = /[?&]v=([a-f0-9]{12})$/.exec(post.authorAvatarUrl || '')?.[1];
    if (!version || !/^[A-Za-z0-9-]{1,80}$/.test(post.id)) continue;
    try { fs.writeFileSync(path.join(mediaDir, `avatar-${post.id}-${version}.webp`), Buffer.from(await (await get(`${source}${post.authorAvatarUrl}`, 20_000)).arrayBuffer())); } catch {}
  }
  const images = snapshot.posts.flatMap(post => post.images || []).filter(image => typeof image?.url === 'string').slice(0, 120);
  let saved = 0;
  for (let index = 0; index < images.length; index += 4) {
    await Promise.all(images.slice(index, index + 4).map(async image => {
      const key = decodeURIComponent(image.url.split('/').pop() || '');
      if (!SAFE_KEY.test(key) || !image.url.startsWith('/api/posts/')) return;
      try {
        const bytes = Buffer.from(await (await get(`${source}${image.url}?variant=640`, 20_000)).arrayBuffer());
        fs.writeFileSync(path.join(mediaDir, `${key}-640.webp`), bytes);
        saved++;
      } catch { /* an image we cannot fetch now is fetched lazily later */ }
    }));
  }
  console.log(`build-snapshot: saved ${snapshot.posts.length} public posts and ${saved} images.`);
} catch (error) {
  console.log(`build-snapshot: no snapshot saved (${error.message}). The server will save one at runtime.`);
}
