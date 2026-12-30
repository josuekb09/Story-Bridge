// A story told in answer to another one. The link is saved with the private draft and shown on both
// stories once both are public. The first author is told then, once, without a name.
import { isNotMigrated } from './tables.js';

const SHOWN = 20;
const view = post => ({ id: post.id, title: post.title || '', originalLanguage: post.originalLanguage || '', author: post.author, storytellerName: post.storytellerName || '' });

export function createAnswers({ tables, publicStories, publicPosts, notifier }) {
  const key = storyId => `answer:${storyId}`;
  const quietly = run => async (...args) => { if (!tables) return false; try { return await run(...args); } catch (error) { if (!isNotMigrated(error)) console.warn('answer could not be handled'); return false; } };
  // The first author is told after the reply to the browser. A story deleted in that moment waits for it,
  // so that no notification about it is written after the last one was removed.
  const telling = new Map();
  const tell = async storyId => {
    const [row] = await tables.find('story_answers', { story_id: storyId });
    if (!row) return false;
    const stories = await publicStories([storyId, row.answers_id]), first = stories.get(row.answers_id), own = stories.get(storyId);
    return !!first && !!own && notifier.event({ userId: first.owner_user_id, type: 'answer', actorId: own.owner_user_id, storyId: first.id, key: key(storyId) });
  };
  return {
    // Never stops a story from being saved: answers false when the link could not be kept.
    save: quietly(async (storyId, answersId) => {
      if (!(await publicStories([answersId])).has(answersId)) return false;
      return !!await tables.upsert('story_answers', { story_id: storyId, answers_id: answersId }, ['story_id'], { keep: true });
    }),
    // A story has just become public.
    published: quietly(async storyId => {
      const work = tell(storyId), done = work.catch(() => {});
      telling.set(storyId, done);
      try { return await work; } finally { if (telling.get(storyId) === done) telling.delete(storyId); }
    }),
    // Before a story is deleted: its author no longer answered anyone.
    forget: quietly(async storyId => {
      await telling.get(storyId);
      const [row] = await tables.find('story_answers', { story_id: storyId }), first = row && (await publicStories([row.answers_id])).get(row.answers_id);
      if (first) await notifier.undo({ userId: first.owner_user_id, key: key(storyId) });
    }),
    async around(storyId) {
      const none = { public: false, answersTo: null, answers: [] };
      if (!(await publicStories([storyId])).has(storyId)) return none;
      try {
        const [[to], from] = tables ? await Promise.all([tables.find('story_answers', { story_id: storyId }), tables.find('story_answers', { answers_id: storyId }, { desc: true })]) : [[], []];
        const posts = to || from.length ? new Map((await publicPosts()).map(post => [post.id, post])) : new Map();
        const shown = id => posts.has(id) ? view(posts.get(id)) : null;
        return { public: true, answersTo: to ? shown(to.answers_id) : null, answers: from.map(row => shown(row.story_id)).filter(Boolean).slice(0, SHOWN) };
      } catch { return { ...none, public: true }; }
    },
  };
}
