import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { createAnswers } from '../server/answers.js';
import { onBoth, openSite, until } from './helpers/both-stores.js';
import { FORMATS, isRtl, layout, sentencesOf, wrap } from '../src/lib/story-image.js';

// Synthetic people and stories.
const draft = { originalLanguage: 'English', text: 'A synthetic answer.', title: 'Answer', kind: 'story', section: 'stories', tags: '', sources: '[]', trustLabel: 'Told by a community member', licence: 'All rights reserved', access: 'Public', consentConfirmed: true, openToAnyone: 'yes' };
async function setup(t, kind) {
  const site = await openSite(t, kind), [first, second] = [await site.person(), await site.person()];
  const id = await site.story(first, { title: 'First' }); await site.story(second); // so that the answer is not a first post
  const around = async story => (await site.call('GET', `/api/stories/${story}/around`)).body;
  const answer = async (changes = {}) => { const { status, body } = await site.call('POST', '/api/stories', second, { ...draft, answersTo: id, ...changes }); assert.equal(status, 201, body?.error); return body.id; };
  const publish = (story, changes = {}) => site.call('PUT', `/api/stories/${story}`, second, { approve: true, visibility: 'public', openToAnyone: 'yes', ...changes });
  const bell = async () => (await site.call('GET', '/api/notifications', first)).body.items.map(item => [item.type, item.count]);
  return { ...site, first, second, id, around, answer, publish, bell };
}

onBoth('an answer is linked on both stories once it is public, and the first author is told once', async (t, kind) => {
  const { store, second, id, around, answer, publish, bell, call } = await setup(t, kind);
  const own = await answer();
  assert.deepEqual([(await around(id)).answers, await bell(), await around(own)], [[], [], { public: false, answersTo: null, answers: [] }], 'a draft is not shown');
  assert.equal((await publish(own)).status, 200);
  await until(async () => (await bell()).length); assert.deepEqual(await bell(), [['answer', 1]]);
  assert.deepEqual([(await around(id)).answers.map(item => item.title), (await around(own)).answersTo.id], [['Answer'], id]);
  await publish(own, { title: 'Edited' }); await new Promise(resolve => setTimeout(resolve, 80)); assert.deepEqual(await bell(), [['answer', 1]]);
  await call('PUT', `/api/stories/${own}`, second, { visibility: 'private' }); assert.deepEqual((await around(id)).answers, []);
  await publish(own);
  assert.equal((await call('DELETE', `/api/stories/${own}`, second)).status, 204);
  assert.deepEqual([await store.tables.count('story_answers'), await bell(), (await around(id)).answers], [0, [], []]);
});

test('a story deleted while its author is being announced leaves no notification behind', async () => {
  const bell = new Set(), stories = new Map([['own', { id: 'own', owner_user_id: 'b' }], ['first', { id: 'first', owner_user_id: 'a' }]]);
  let go; const held = new Promise(resolve => { go = resolve; });
  const answers = createAnswers({
    tables: { find: async () => [{ story_id: 'own', answers_id: 'first' }] }, publicPosts: async () => [], publicStories: async () => stories,
    notifier: { event: async ({ key }) => { await held; bell.add(key); return true; }, undo: async ({ key }) => { bell.delete(key); } },
  });
  const telling = answers.published('own'), deleting = answers.forget('own');
  setTimeout(go, 20); await Promise.all([telling, deleting]);
  assert.deepEqual([...bell], []);
});

onBoth('members-only answers stay unlinked, and a wrong or private target never stops a story', async (t, kind) => {
  const { store, first, id, around, answer, publish, bell, story } = await setup(t, kind);
  const members = await answer({ access: 'Community only' }); await publish(members); await new Promise(resolve => setTimeout(resolve, 80));
  assert.deepEqual([(await around(id)).answers, await bell()], [[], []]);
  const hidden = await story(first, { visibility: 'private', title: 'SECRET' });
  for (const answersTo of [hidden, 'nonsense', '00000000-0000-4000-8000-000000000000', { a: 1 }]) assert.ok(await answer({ answersTo }), 'saved without the link');
  assert.equal(await store.tables.count('story_answers'), 1);
  await store.deleteAccount(first); assert.equal(await store.tables.count('story_answers'), 0);
});

onBoth('a link preview is a JPEG of a public photo, and the site picture for everything else', async (t, kind) => {
  const { store, first, id, story, call, base } = await setup(t, kind);
  const photo = await sharp({ create: { width: 900, height: 1200, channels: 3, background: '#336655' } }).webp().toBuffer();
  store.getPostImage = async () => ({ buffer: photo, mime: 'image/webp' });
  const secret = await story(first, { access: 'Community only' });
  for (const post_id of [id, secret]) await store.createPostMedia([{ id: crypto.randomUUID(), post_id, kind: 'image', storage_key: crypto.randomUUID(), alt_text: 'Synthetic', credit: 'Test', licence: 'All rights reserved', width: 900, height: 1200, sha256: 'a'.repeat(64) }]);
  const response = await fetch(`${base}/api/stories/${id}/preview.jpg`), image = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
  assert.deepEqual([response.headers.get('content-type'), image.format, image.width, image.height], ['image/jpeg', 'jpeg', 1200, 630]);
  for (const other of [secret, await story(first), 'nonsense']) { const answer = await call('GET', `/api/stories/${other}/preview.jpg`); assert.deepEqual([answer.status, answer.headers.get('location')], [302, '/assets/social/story-bridge-share.jpg']); }
  store.getPostImage = async () => { throw new Error('storage down'); };
  assert.equal((await call('GET', `/api/stories/${id}/preview.jpg`)).status, 302);
});

test('the picture: every line fits, long words are broken between letters, and quotes share the space', () => {
  const measure = (text, font) => Array.from(text).length * Number(/(\d+)px/.exec(font)[1]) * 0.6;
  for (const format of Object.keys(FORMATS)) for (const quote of ['Short.', 'word '.repeat(400), 'x'.repeat(900), 'سلام '.repeat(200)]) {
    const plan = layout(measure, format, [{ kind: 'title', text: 'A long title '.repeat(12) }, { kind: 'quote', text: quote }, { kind: 'byline', text: 'Name' }, { kind: 'quote', text: quote }, { kind: 'note', text: '' }, { kind: 'address', text: 'https://a.test/x' }]);
    assert.ok(plan.bottom <= plan.end + 1, format);
    for (const line of plan.lines) assert.ok(measure(line.text, line.font) <= line.maxWidth, line.text);
    assert.equal(plan.lines.filter(line => line.kind === 'note').length, 0);
  }
  assert.deepEqual(wrap(text => text.length, 'ab cd efghij', 5), ['ab cd', 'efghi', 'j']);
  assert.deepEqual(wrap(text => Array.from(text).length, 'é'.normalize('NFD').repeat(3), 4), ['é'.normalize('NFD').repeat(2), 'é'.normalize('NFD')], 'a letter keeps its accent');
  assert.deepEqual([isRtl('123 سلام'), isRtl('Salam'), isRtl('ߒߞߏ')], [true, false, true]);
  assert.deepEqual(sentencesOf('We sang all night. We slept.\nሰላም ለዓለም ሁሉ። No'), ['We sang all night.', 'We slept.', 'ሰላም ለዓለም ሁሉ።']);
});

test('a story withdrawn while the list is loading does not stay in the list', async t => {
  const { store, call, story, person } = await openSite(t, 'file'), author = await person(), id = await story(author, { title: 'Withdrawn' });
  await call('GET', '/api/stories'); await call('PUT', `/api/stories/${await story(author)}`, author, { title: 'Changed' });
  const real = store.listPublic; let release, started; const waiting = new Promise(resolve => { started = resolve; });
  store.listPublic = async () => { const rows = await real.call(store); store.listPublic = real; started(); await new Promise(resolve => { release = resolve; }); return rows; };
  await call('PUT', `/api/stories/${await story(author)}`, author, { title: 'Changed too' }); await waiting; // the old list is now loading
  await call('PUT', `/api/stories/${id}`, author, { visibility: 'private' }); release();
  await new Promise(resolve => setTimeout(resolve, 100));
  const { body } = await call('GET', '/api/stories');
  const posts = Array.isArray(body) ? body : body.items;
  assert.ok(posts.length && !posts.some(post => post.id === id));
});
