import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import multer from 'multer';
import { createTokenVerifier } from './auth.js';
import { createSupabaseStore } from './supabase-store.js';
import { appendStoryVersion, makeStoryVersion, storyRecord } from './story-record.js';
import { isTranslationApproved, translationDraftHandler } from './translation-draft.js';
import { OBJECT_IDS } from '../src/object-records.js';
import { validateTranslationEntry } from '../src/share-validation.js';
import { createFeedThumbnail, createImageVariant, createPreviewImage, IMAGE_MAX_BYTES, normalizePostMetadata, sniffAudio, validateAndReencodeImage, validateImageMetadata, validatePostMetadata } from './post-content.js';
import { sendSitemap } from './sitemap.js';
import { createAdminEmail, isAdminNotifyConfigured, notifyAdmin, scheduleAdminNotification } from './admin-notify.js';
import { withDeadline } from './resilience.js';
import { createPublicSnapshot } from './public-snapshot.js';
import { createAccountRateLimits, createRateLimit, countLinks, DAILY_POST_LIMIT, MAX_LINKS_IN_TEXT } from './rate-limit.js';
import { createAnalytics } from './analytics.js';
import { mountReadTranslate } from './read-translate.js';
import { createStoryTranslator } from './translate-story.js';
import { createBridges, mountBridges } from './bridge.js';
import { mountKeepSuggestions } from './keeps.js';
import { mountReactions } from './reactions.js';
import { mountCheckers } from './checkers.js';
import { createAnswers } from './answers.js';
import { createCommentModes, mountMessages } from './messages.js';
import { mountConversations } from './conversations.js';
import { mountProfileLinks } from './profile-links.js';
import { createNames, createNotifier, mountNotifications } from './notifications.js';
import { keepsInText, validateKeeps } from '../src/lib/keeps.js';

const sha256 = value => crypto.createHash('sha256').update(value).digest('hex');
// Busboy uses defCharset for text field values and defParamCharset for part-header parameters.
const UTF8_MULTIPART = { defCharset: 'utf8', defParamCharset: 'utf8' };
const isCommunityMemberPost = row => row?.show_name === false && storyRecord(row).some(version => version.change === 'Posted as Community member');
const publicAuthorAvatarUrl = (row, profile) => {
  if (!row?.owner_user_id || !profile?.avatar_key) return '';
  const version = sha256(String(profile.avatar_key)).slice(0, 12);
  return `/api/stories/${encodeURIComponent(row.id)}/author-avatar?v=${version}`;
};
const NEW_ACCOUNT_MS = 7 * 24 * 60 * 60_000;
const cleanName = value => typeof value === 'string' ? value.trim() : '';
const encodeStoryCursor = row => Buffer.from(JSON.stringify({ createdAt: row.created_at, id: row.id })).toString('base64url');
const decodeStoryCursor = value => {
  if (!value || value.length > 512 || !/^[\w-]+$/.test(value)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
    return typeof parsed?.createdAt === 'string' && Number.isFinite(Date.parse(parsed.createdAt)) && typeof parsed.id === 'string' && parsed.id
      ? { createdAt: Date.parse(parsed.createdAt), id: parsed.id }
      : null;
  } catch { return null; }
};
const newestFirst = (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || (String(a.id) === String(b.id) ? 0 : String(a.id) > String(b.id) ? -1 : 1);
const authorNameFor = (row, profile, authMetadata = null) => cleanName(profile?.display_name)
  || cleanName(authMetadata?.full_name)
  || cleanName(authMetadata?.name)
  || cleanName(row?.storyteller_name);
const authMetadataFor = async (store, userIds) => {
  if (!userIds.length || !store.authUserMetadataByUserIds) return new Map();
  try { return await store.authUserMetadataByUserIds(userIds); } catch { return new Map(); }
};
const authorFor = (row, profile, includeAvatar = false, authMetadata = null) => {
  if (isCommunityMemberPost(row)) return { name: 'Community member', anonymous: true };
  const name = authorNameFor(row, profile, authMetadata);
  const author = name ? { name } : { name: 'Community member', anonymous: true };
  const avatarUrl = includeAvatar && name ? publicAuthorAvatarUrl(row, profile) : '';
  if (avatarUrl) author.avatarUrl = avatarUrl;
  return author;
};
const clean = (row, owner = false, profile = null, includeAvatar = false, authMetadata = null) => {
  const out = { id: row.id, objectId: row.object_id || null, title:row.title||'',kind:row.kind||'story',section:row.section||'stories',trustLabel:row.trust_label||'Told by a community member',licence:row.licence||'All rights reserved',region:row.region||'',people:row.people||'',tags:row.tags||[],sources:row.sources||[],consentConfirmed:!!row.consent_confirmed,access:row.access||'Public',requestedVisibility:row.requested_visibility||'private',moderationStatus:row.moderation_status||'approved',originalLanguage: row.original_language, text: row.text, translationLanguage: row.translation_language, translation: row.translation, translationOrigin: row.translation_origin || 'storyteller', translationChecked: row.translation_checked, checkedBy: row.translation_checked ? row.checked_by : '', visibility: row.visibility, status: row.status, createdAt: row.created_at, audio: !!row.audio_key, versionLog:storyRecord(row) };
  const author = authorFor(row, profile, includeAvatar, authMetadata);
  out.author = author;
  out.storytellerName = author.name;
  if (owner) out.showName = !isCommunityMemberPost(row);
  if (includeAvatar && author.avatarUrl) out.authorAvatarUrl = author.avatarUrl;
  return out;
};
const imageVariantStorageKey = (media, width) => `${media.sha256}-${media.storage_key}-${width}-v1`;
const thumbnailStorageKey = media => imageVariantStorageKey(media, 640);
const cleanPost = async (row, owner = false, store, profile = null, includeAvatar = false, authMetadata = null, mediaRows = null) => ({
  ...clean(row, owner, profile, includeAvatar, authMetadata),
  images:(mediaRows||await store.listPostMedia?.(row.id)||[]).filter(media=>media.kind==='image').map(media=>{
    const width=media.width||640,height=media.height||480,scale=Math.min(1,640/width,640/height);
    const url=`/api/posts/${row.id}/media/${encodeURIComponent(media.storage_key)}`;
    const large=Math.max(width,height)>1280;
    return {id:media.id,kind:media.kind,altText:media.alt_text,credit:media.credit,licence:media.licence,width,height,thumbnailWidth:Math.max(1,Math.round(width*scale)),thumbnailHeight:Math.max(1,Math.round(height*scale)),mediumWidth:large?1280:width,sha256:media.sha256,url,thumbnailUrl:`${url}?variant=640`,mediumUrl:large?`${url}?variant=1280`:url};
  }),
});
const cleanPosts = async (rows, owner, store, includeAvatar = () => false) => {
  const userIds = [...new Set(rows.map(row => row.owner_user_id).filter(Boolean))];
  const profileRows = userIds.length
    ? await (store.profilesByUserIds ? store.profilesByUserIds(userIds) : store.profile ? Promise.all(userIds.map(userId => store.profile(userId))) : [])
    : [];
  const profiles = new Map((profileRows || []).filter(Boolean).map(profile => [profile.user_id, profile]));
  const missingProfileNames = userIds.filter(userId => !cleanName(profiles.get(userId)?.display_name)
    && rows.some(row => row.owner_user_id === userId && !isCommunityMemberPost(row)));
  const [metadata, mediaByPost] = await Promise.all([
    authMetadataFor(store, missingProfileNames),
    store.listPostMediaForPosts && rows.length ? store.listPostMediaForPosts(rows.map(row => row.id)).then(list => {
      const grouped = new Map(rows.map(row => [row.id, []]));
      for (const media of list || []) grouped.get(media.post_id)?.push(media);
      return grouped;
    }) : null,
  ]);
  return Promise.all(rows.map(row => cleanPost(row, owner, store, profiles.get(row.owner_user_id) || null, includeAvatar(row), metadata.get(row.owner_user_id) || null, mediaByPost?.get(row.id) || null)));
};
const cleanSinglePost = async (row, owner, store, includeAvatar = false) => {
  const profile = row?.owner_user_id && store.profile ? await store.profile(row.owner_user_id) : null;
  const metadata = row?.owner_user_id && !isCommunityMemberPost(row) && !cleanName(profile?.display_name)
    ? await authMetadataFor(store, [row.owner_user_id])
    : new Map();
  return cleanPost(row, owner, store, profile, includeAvatar, metadata.get(row.owner_user_id) || null);
};

export function mountAccountRoutes(app, config, { store = createSupabaseStore(config), verify = createTokenVerifier(config), rateLimit = (_req, _res, next) => next(), draftTranslation = async () => { throw new Error('translation-service-unavailable'); }, objectAdminId = process.env.STORY_BRIDGE_OBJECT_ADMIN_ID || '', adminNotify: sendAdminEmail = notifyAdmin, scheduleAdminNotify = scheduleAdminNotification, adminNotifyConfigured = isAdminNotifyConfigured, snapshot = createPublicSnapshot(), feedDeadlineMs = 2500, version = 'dev', limits = createAccountRateLimits(), notifierOptions = {}, notifyEvery = 0, adminIds = process.env.STORY_BRIDGE_ADMIN_IDS || '', ai = null } = {}) {
  // Admins: STORY_BRIDGE_OBJECT_ADMIN_ID plus an optional comma-separated STORY_BRIDGE_ADMIN_IDS.
  const admins = new Set([objectAdminId, ...String(adminIds).split(',')].map(value => String(value || '').trim()).filter(Boolean));
  const isAdmin = id => !!id && admins.has(id);
  const analytics = createAnalytics({ persist: rows => store.trackAnalytics ? store.trackAnalytics(rows) : false, load: day => store.analyticsSince ? store.analyticsSince(day) : null });
  const collectLimit = createRateLimit('collect', { ip: [120, 10 * 60_000] }, { message: 'Too many requests.' });
  // Signed-out feed: every public post as signed-out visitors see it, newest first. It is
  // cached for 30 s, shared by concurrent requests, and each good copy is saved to the
  // snapshot that is served (labelled as saved) whenever the database cannot answer.
  let publicFeedCache = null, publicFeedLoad = null, publicFeedTurn = 0;
  const buildPublicFeed = async turn => {
    const [access, sourceRows] = await Promise.all([objectAccessList(), store.listPublic()]);
    const restricted = new Set(access.filter(item => item.access === 'Community only').map(item => item.id));
    const rows = sourceRows.filter(row => row.status === 'shared' && row.visibility === 'public' && row.moderation_status !== 'pending_review' && row.access !== 'Community only' && (!row.object_id || !restricted.has(row.object_id))).sort(newestFirst);
    const posts = await cleanPosts(rows, false, store, () => true);
    if (turn === publicFeedTurn) snapshot.save(posts, { objectAccess: access });
    return posts;
  };
  const publicFeed = () => {
    if (publicFeedCache && publicFeedCache.expiresAt > Date.now()) return Promise.resolve(publicFeedCache.posts);
    if (!publicFeedLoad) {
      // A list that was already loading when something changed is out of date: it is not kept.
      const turn = publicFeedTurn, load = buildPublicFeed(turn)
        .then(posts => { if (turn === publicFeedTurn) publicFeedCache = { posts, expiresAt: Date.now() + 30_000 }; return posts; })
        .finally(() => { if (publicFeedLoad === load) publicFeedLoad = null; });
      publicFeedLoad = load;
      load.catch(() => {});
    }
    return withDeadline(publicFeedLoad, feedDeadlineMs);
  };
  // A change that can hide a post rebuilds the feed (and so the saved copy) straight away,
  // so a withdrawn or deleted post does not linger in the snapshot.
  const invalidatePublicList = () => { publicFeedCache = null; publicFeedLoad = null; publicFeedTurn += 1; setTimeout(() => publicFeed().catch(() => {}), 0).unref?.(); };
  const savedFeed = () => snapshot.get();
  const markSaved = (res, saved) => { if (saved?.savedAt) res.set('X-Story-Bridge-Saved', saved.savedAt); return res.set('Cache-Control', 'no-store'); };
  const pageOf = (items, cursor, limit, createdAt = item => item.createdAt) => {
    const rows = items.filter(item => !cursor || Date.parse(createdAt(item)) < cursor.createdAt || Date.parse(createdAt(item)) === cursor.createdAt && String(item.id) < cursor.id);
    const selected = rows.slice(0, limit);
    return { selected, nextCursor: rows.length > limit ? Buffer.from(JSON.stringify({ createdAt: createdAt(selected.at(-1)), id: selected.at(-1).id })).toString('base64url') : '' };
  };
  const thumbnailJobs = new Map();
  // Author photos are shown at 44 px or less; a 128 px copy is a few KB instead of 100–250 KB.
  const smallAvatars = new Map();
  const smallAvatar = async (key, buffer) => {
    if (smallAvatars.has(key)) return smallAvatars.get(key);
    let small = buffer;
    try { small = (await createImageVariant(buffer, 128, 74)).buffer; } catch { /* keep the stored copy */ }
    if (smallAvatars.size >= 500) smallAvatars.delete(smallAvatars.keys().next().value);
    smallAvatars.set(key, small);
    return small;
  };
  const audioUpload = multer({ ...UTF8_MULTIPART, storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 }, fileFilter: (_req, file, cb) => /^audio\/[a-z0-9.+-]+$/i.test(file.mimetype) ? cb(null, true) : cb(Object.assign(new Error('invalid audio'), { code: 'INVALID_AUDIO' })) });
  const avatarUpload = multer({ ...UTF8_MULTIPART, storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 }, fileFilter: (_req, file, cb) => /^image\/(jpeg|png|webp)$/i.test(file.mimetype) ? cb(null, true) : cb(Object.assign(new Error('invalid image'), { code: 'INVALID_IMAGE' })) });
  const postUpload = multer({ ...UTF8_MULTIPART, storage:multer.memoryStorage(),limits:{fileSize:10*1024*1024,files:7},fileFilter:(_req,file,cb)=>/^(audio\/[a-z0-9.+-]+|image\/(jpeg|png|webp))$/i.test(file.mimetype)?cb(null,true):cb(Object.assign(new Error('invalid media'),{code:'INVALID_MEDIA'})) });
  const limitPostBody=(req,res,next)=>{const size=Number(req.get('content-length'));if(Number.isFinite(size)&&size>10*1024*1024+6*IMAGE_MAX_BYTES+512*1024)return res.status(413).json({error:'A post may contain up to six 8 MB images and one 10 MB audio recording.'});next()};
  const parsePostUpload=(req,res,next)=>postUpload.fields([{name:'audio',maxCount:1},{name:'images',maxCount:6}])(req,res,error=>{if(!error)return next();if(error.code==='LIMIT_FILE_SIZE')return res.status(413).json({error:'Each image is limited to 8 MB and audio to 10 MB.'});return res.status(400).json({error:'Choose JPEG, PNG, WebP images or supported audio.'})});
  const session = async (req, res, next) => {
    const match = req.get('authorization')?.match(/^Bearer ([\w.-]+)$/);
    if (!match) return res.status(401).json({ error: 'Sign in to continue.' });
    try { req.account = await verify(match[1]); next(); }
    catch (error) {
      if (error.message === 'key-discovery-failed') return res.status(503).json({ error: 'Sign-in verification is temporarily unavailable.' });
      return res.status(401).json({ error: 'Your sign-in has expired. Sign in again.' });
    }
  };
  const ownerOnly = async (req, res, next) => {
    try {
      const row = await store.get(req.params.id);
      const authDown = () => res.status(503).json({ error: 'Sign-in verification is temporarily unavailable.' });
      if (!row) return req.authUnavailable ? authDown() : res.sendStatus(404);
      const owner = req.account?.id && row.owner_user_id === req.account.id;
      if (!owner && !(row.status === 'shared' && row.visibility === 'public')) return req.authUnavailable ? authDown() : res.sendStatus(404);
      req.story = row; req.isStoryOwner = !!owner; next();
    } catch {
      // Reads of a public story fall back to the saved copy; writes never do.
      const saved = req.method === 'GET' && !req.path.endsWith('/audio') ? snapshot.find(req.params.id) : null;
      if (saved) return markSaved(res, savedFeed()).json(saved);
      res.status(503).json({ error: 'Story storage is unavailable.' });
    }
  };
  const optionalSession = async (req, res, next) => {
    const match = req.get('authorization')?.match(/^Bearer ([\w.-]+)$/);
    if (!match) return next();
    // If keys cannot be fetched (auth outage) the visitor still gets the public view.
    try { req.account = await verify(match[1]); }
    catch (error) { req.account = undefined; req.authUnavailable = error.message === 'key-discovery-failed'; }
    next();
  };
  // The same rule as GET /api/stories/:id, for routes that name the story in the body. A post
  // waiting for review is readable by its author only. During an outage, public posts come from
  // the saved feed, which holds nothing else.
  const readableStory = async (req, id) => {
    const from = row => ({ id: row.id, title: row.title || '', originalLanguage: row.original_language, text: row.text || '', translationLanguage: row.translation_language || '', translation: row.translation || '' });
    const authDown = { status: 503, error: 'Sign-in verification is temporarily unavailable.' };
    let row;
    try { row = await store.get(id); }
    catch { const saved = snapshot.find(id); return saved ? { story: saved } : { status: 503, error: 'Story storage is unavailable.' }; }
    if (row && req.account?.id && row.owner_user_id === req.account.id) return { story: from(row), ownerId: row.owner_user_id, anonymous: isCommunityMemberPost(row), row, onlyAuthor: !(row.status === 'shared' && row.visibility === 'public' && row.moderation_status !== 'pending_review') };
    if (!row || row.status !== 'shared' || row.visibility !== 'public' || row.moderation_status === 'pending_review') return req.authUnavailable ? authDown : { status: 404 };
    if (!req.account) {
      if (row.access === 'Community only') return req.authUnavailable ? authDown : { status: 404 };
      if (row.object_id) {
        try { if ((await objectAccessList()).some(item => item.id === row.object_id && item.access === 'Community only')) return { status: 404 }; }
        catch { return { status: 503, error: 'Story access is unavailable.' }; }
      }
    }
    return { story: from(row), ownerId: row.owner_user_id, anonymous: isCommunityMemberPost(row), row };
  };
  // The same rule for many stories at once, with one query. test/reactions.test.js compares the two.
  const readableRows = async (req, ids) => {
    const rows = await store.listAccess(ids), userId = req.account?.id;
    const restricted = new Set(!userId && rows.some(row => row.object_id) ? (await objectAccessList()).filter(item => item.access === 'Community only').map(item => item.id) : []);
    return rows.filter(row => userId && row.owner_user_id === userId
      || row.status === 'shared' && row.visibility === 'public' && row.moderation_status !== 'pending_review'
        && (userId || row.access !== 'Community only' && !restricted.has(row.object_id)));
  };
  const readableIds = async (req, ids) => (await readableRows(req, ids)).map(row => row.id);
  // What a signed-out visitor could open. Only these stories are ever named in a notification.
  const publicStories = async ids => new Map((ids.length ? await readableRows({}, ids) : []).map(row => [row.id, row]));
  const notifier = createNotifier({ tables: store.tables, publicStories, emailOf: id => store.contactEmail(id), nameOf: createNames({ tables: store.tables, publicPosts: () => publicFeed(), profiles: ids => store.profilesByUserIds(ids) }), secret: config.secretKey, ...notifierOptions });
  mountNotifications(app, { notifier, tables: store.tables, guards: { read: [session, limits.notifyRead], write: [session, limits.notify], link: limits.link } });
  if (notifyEvery) notifier.start(notifyEvery);
  const answers = createAnswers({ tables: store.tables, publicStories, publicPosts: () => publicFeed(), notifier });
  app.get('/api/stories/:id/around', limits.messagesRead, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try { return res.json(await answers.around(req.params.id)); } catch { return res.json({ public: false, answersTo: null, answers: [] }); }
  });
  // The picture that chat apps show with a link. Photos are kept as WebP, which WhatsApp and others may
  // not show, so this is a JPEG of the first photo. Any problem gives the site's own JPEG.
  app.get('/api/stories/:id/preview.jpg', limits.preview, async (req, res) => {
    const fallback = () => res.set('Cache-Control', 'public, max-age=300').redirect(302, '/assets/social/story-bridge-share.jpg');
    try {
      if (!(await publicStories([req.params.id])).has(req.params.id)) return fallback();
      const photo = (await store.listPostMedia(req.params.id)).find(item => item.kind === 'image');
      if (!photo) return fallback();
      const image = await createPreviewImage((await store.getPostImage(photo.storage_key)).buffer);
      // Kept for five minutes only: the author may make the story private.
      return res.set({ 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff' }).type('image/jpeg').send(image);
    } catch { return fallback(); }
  });
  mountCheckers(app, { store, publicPosts: () => publicFeed(), notifier, isAdmin, guards: { read: [optionalSession, limits.messagesRead], write: [session, limits.check], act: [session, limits.messageAct], admin: [session, limits.admin] } });
  // A new account is less than a week old. When the age is not known, the account counts as new.
  const established = new Set();
  const isEstablished = async userId => {
    if (established.has(userId)) return true;
    const since = await Promise.resolve(store.accountSince?.(userId)).catch(() => null);
    if (!since || Date.now() - Date.parse(since) < NEW_ACCOUNT_MS) return false;
    established.add(userId);
    return true;
  };
  const modes = createCommentModes(store.tables);
  mountMessages(app, { store, modes, publicStories, isAnonymous: async id => isCommunityMemberPost(await store.get(id)), isEstablished, notifier, isAdmin, scheduleAdminNotify: (...args) => scheduleAdminNotify(...args), guards: { read: [optionalSession, limits.messagesRead], write: [session, limits.message], act: [session, limits.messageAct], report: [session, limits.report], admin: [session, limits.admin] } });
  // Who tells this story, by the same rule as opening it. During an outage it says nothing.
  const authorOf = async (req, id) => {
    const { row, story, status } = await readableStory(req, id);
    if (!row) return { status: story ? 503 : status };
    if (isCommunityMemberPost(row)) return { anonymous: true };
    const { author } = await cleanSinglePost(row, false, store, row.status === 'shared' && row.visibility === 'public' && row.access !== 'Community only' && row.moderation_status !== 'pending_review');
    return author.anonymous ? { anonymous: true } : { ownerId: row.owner_user_id, author };
  };
  mountProfileLinks(app, { store, authorOf, publicPosts: () => publicFeed(), guards: { read: [optionalSession, limits.messagesRead], act: [session, limits.messageAct] } });
  mountConversations(app, { store, authorOf, publicPosts: () => publicFeed(), isEstablished, notifier, isAdmin, scheduleAdminNotify: (...args) => scheduleAdminNotify(...args), guards: { read: [session, limits.messagesRead], write: [session, limits.write], act: [session, limits.messageAct], report: [session, limits.report], admin: [session, limits.admin] } });
  // Not behind the general write limit: many reactions must never stop someone from saving a story.
  mountReactions(app, { store, onChange: ({ ownerId, storyId, accountId, kind, on }) => {
    const key = `reaction:${storyId}:${accountId}:${kind}`;
    return on ? notifier.event({ userId: ownerId, type: 'reaction', actorId: accountId, storyId, detail: kind, key }) : notifier.undo({ userId: ownerId, key });
  }, readableIds, loadStory: readableStory, guards: { identify: optionalSession, read: limits.reactionsRead, write: [session, limits.react] } });
  // The author's kept words for one post. Reading them must never stop a story from opening, but an
  // author is told when they could not be read, so the editor does not overwrite them.
  const withKeeps = async (payload, row) => {
    if (!store.listKeeps) return payload;
    try {
      const keeps = keepsInText(row.text, await store.listKeeps([row.id])).map(({ term, kind, note }) => ({ term, kind, note }));
      return keeps.length ? { ...payload, keeps } : payload;
    } catch { return { ...payload, keepsUnavailable: true }; }
  };
  // False when the words could not be saved: the migration is not applied, or storage failed.
  const saveKeeps = async (storyId, keeps) => { try { return !!await store.replaceKeeps?.(storyId, keeps); } catch { return false; } };
  if (ai) mountKeepSuggestions(app, { ai, guards: [session, rateLimit, limits.suggest] });
  if (ai) mountReadTranslate(app, { identify: optionalSession, privateLimit: createRateLimit('private_read', { account: [30, 60 * 60_000] }, { message: 'Too many translations of your own drafts.' }), loadStory: readableStory, translateStory: createStoryTranslator({ ai, store }) });
  const bridges = ai ? createBridges({ ai, store, publicPosts: publicFeed, onCreated: async (fromId, toId) => {
    const stories = await publicStories([fromId, toId]), from = stories.get(fromId), to = stories.get(toId);
    if (!from || !to || from.owner_user_id === to.owner_user_id) return;
    for (const row of [from, to]) await notifier.event({ userId: row.owner_user_id, type: 'bridge', storyId: row.id, key: `bridge:${[fromId, toId].sort().join(':')}` });
  } }) : null;
  if (bridges) mountBridges(app, { bridges, isAdmin: req => isAdmin(req.account?.id), guards: {
    identify: optionalSession, read: limits.publicRead, admin: [session, rateLimit, limits.admin],
    search: createRateLimit('meaning', { ip: [20, 60 * 60_000] }, { message: 'You have used your 20 searches by meaning for this hour.' }),
  } });
  let healthCache = null;
  app.get('/api/health', async (_req, res) => {
    if (!healthCache || healthCache.expiresAt < Date.now()) {
      const checks = store.health ? await withDeadline(store.health(), 3200).catch(() => ({ db: 'down', storage: 'down' })) : { db: 'ok', storage: 'ok' };
      healthCache = { checks, expiresAt: Date.now() + 10_000 };
    }
    const saved = savedFeed();
    res.set('Cache-Control', 'no-store').status(healthCache.checks.db === 'ok' ? 200 : 503).json({ app: 'ok', ...healthCache.checks, savedFeed: saved ? { posts: saved.posts.length, savedAt: saved.savedAt } : null, version });
  });
  app.get('/api/account/config', (_req, res) => res.json({ account: true, url: config.url, publishableKey: config.publishableKey, google: config.google, email: config.email, emailCodeLength: config.emailCodeLength, brand: 'Story Bridge' }));
  app.post('/api/translation-draft', session, rateLimit, limits.translate, translationDraftHandler(draftTranslation));
  app.get('/api/account/profile', session, async (req, res) => { try { const profile=await store.profile(req.account.id)||{display_name:'',country:'',languages:[]};const {avatar_key,...safe}=profile;res.json({...safe,avatar_url:avatar_key?'/api/account/profile/avatar':''}); } catch { res.status(503).json({ error: 'Profile storage is unavailable.' }); } });
  app.put('/api/account/profile', session, limits.profile, async (req, res) => {
    const name = typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';
    if (name.length > 80) return res.status(400).json({ error: 'Display name must be 80 characters or fewer.' });
    const country=typeof req.body?.country==='string'?req.body.country.trim():'';
    const languages=req.body?.languages;
    if(country.length>100||languages!==undefined&&(!Array.isArray(languages)||languages.length>12||languages.some(item=>typeof item!=='string'||item.trim().length>60)))return res.status(400).json({error:'Check the country and language fields.'});
    try { const saved=await store.saveProfile(req.account.id,{display_name:name,country,languages:languages||[]});invalidatePublicList();const {avatar_key,...safe}=saved;res.json(safe); } catch { res.status(503).json({ error: 'Profile storage is unavailable.' }); }
  });
  app.post('/api/account/welcome-complete',session,rateLimit,limits.account,async(req,res)=>{
    try {
      const profile=await store.profile(req.account.id);
      if(profile)scheduleAdminNotify(`welcome:${req.account.id}`,()=>createAdminEmail({subject:'Story Bridge — new member joined',lines:[`Name: ${profile.display_name||'Not provided'}`,`Country: ${profile.country||'Not provided'}`],actionLabel:'Open admin'}));
    } catch { /* welcome has already been saved; an alert must not block the member */ }
    return res.sendStatus(204);
  });
  app.post('/api/account/profile/avatar',session,rateLimit,limits.upload,(req,res)=>avatarUpload.single('avatar')(req,res,async error=>{
    if(error)return res.status(error.code==='LIMIT_FILE_SIZE'?413:400).json({error:'Choose a JPEG, PNG or WebP photo up to 2 MB.'});
    if(!req.file)return res.status(400).json({error:'Choose a profile photo.'});
    let prepared;try{if(req.file.buffer.length>2*1024*1024)return res.status(413).json({error:'Profile photos are limited to 2 MB.'});prepared=await validateAndReencodeImage(req.file.buffer)}catch{return res.status(400).json({error:'The photo must be a valid JPEG, PNG or WebP image.'})}
    const key=crypto.randomUUID();
    try{const old=await store.profile(req.account.id);await store.putProfileAvatar(key,prepared.buffer);const saved=await store.saveProfile(req.account.id,{...(old||{}),avatar_key:key});if(old?.avatar_key)await store.removeProfileAvatar(old.avatar_key).catch(()=>{});invalidatePublicList();res.json({avatar_url:'/api/account/profile/avatar',width:prepared.width,height:prepared.height})}catch{return res.status(503).json({error:'Profile photo could not be saved.'})}
  }));
  app.delete('/api/account/profile/avatar',session,rateLimit,limits.account,async(req,res)=>{try{const profile=await store.profile(req.account.id);if(profile?.avatar_key)await store.removeProfileAvatar(profile.avatar_key);const {avatar_key,...safe}=await store.saveProfile(req.account.id,{...(profile||{}),avatar_key:null});invalidatePublicList();res.json({...safe,avatar_url:''})}catch{return res.status(503).json({error:'Profile photo could not be removed.'})}});
  app.get('/api/account/profile/avatar',session,async(req,res)=>{try{const profile=await store.profile(req.account.id);if(!profile?.avatar_key)return res.sendStatus(404);const image=await store.getProfileAvatar(profile.avatar_key);res.set('X-Content-Type-Options','nosniff').set('Cache-Control','private, no-store').type('image/webp').send(image.buffer)}catch{return res.sendStatus(404)}});
  app.delete('/api/account',session,rateLimit,limits.account,async(req,res)=>{try{await store.deleteAccount(req.account.id);invalidatePublicList();return res.sendStatus(204)}catch{return res.status(503).json({error:'Your account could not be deleted. Try again.'})}});
  app.post('/api/account/claim/:id', session, rateLimit, limits.account, async (req, res) => {
    const token = req.get('x-owner-token');
    if (!token || token.length < 32) return res.status(400).json({ error: 'This browser has no claimable stories.' });
    try {
      const claimed = await store.claim(req.params.id, sha256(token), req.account.id);
      if(claimed)invalidatePublicList();
      return claimed ? res.json({ claimed: true }) : res.status(409).json({ error: 'This story has already been claimed or cannot be claimed.' });
    } catch { res.status(503).json({ error: 'Story storage is unavailable.' }); }
  });
  app.post('/api/account/claim', session, rateLimit, limits.account, async (req, res) => {
    const token = req.get('x-owner-token');
    if (!token || token.length < 32) return res.status(400).json({ error: 'This browser has no claimable stories.' });
    try {
      const claimed = await store.claimLegacy(sha256(token), req.account.id);
      if(claimed)invalidatePublicList();
      return claimed ? res.json({ claimed }) : res.status(409).json({ error: 'No unclaimed stories matched this browser token.' });
    }
    catch { res.status(503).json({ error: 'Story storage is unavailable.' }); }
  });
  const objectAccessList = async () => {
    const rows = await store.listObjectAccess?.() || [];
    return OBJECT_IDS.map(id => ({ id, access: rows.find(row => row.id === id)?.access || 'Public' }));
  };
  app.get('/sitemap.xml', async (_req, res) => {
    try { return sendSitemap(res, (await publicFeed()).map(post => post.id)); }
    catch {
      const saved = savedFeed();
      if (saved) return sendSitemap(res, saved.posts.map(post => post.id));
      return res.status(503).type('text/plain').send('Sitemap is temporarily unavailable.');
    }
  });
  // Public data only (the signed-out feed). Used by the build step to ship a saved copy.
  app.get('/api/public-snapshot', limits.publicRead, async (_req, res) => {
    try { const posts = await publicFeed(); return res.set('Cache-Control', 'no-store').json({ savedAt: new Date().toISOString(), posts, objectAccess: savedFeed()?.objectAccess || [] }); }
    catch { const saved = savedFeed(); return saved ? markSaved(res, saved).json(saved) : res.status(503).json({ error: 'Story storage is unavailable.' }); }
  });
  app.get('/api/objects', optionalSession, async (req, res) => {
    try { res.json({ objects: await objectAccessList(), canManage: isAdmin(req.account?.id) }); }
    catch {
      // Use the saved settings; with none, fail closed so a members-only record stays redacted.
      const saved = savedFeed()?.objectAccess;
      const objects = OBJECT_IDS.map(id => ({ id, access: Array.isArray(saved) ? saved.find(item => item.id === id)?.access || 'Public' : 'Community only' }));
      markSaved(res, savedFeed() || { savedAt: '' }).json({ objects, canManage: false });
    }
  });
  app.put('/api/objects/:id/access', session, rateLimit, limits.admin, async (req, res) => {
    if (!isAdmin(req.account.id)) return res.sendStatus(403);
    if (!OBJECT_IDS.includes(req.params.id) || !['Public','Community only'].includes(req.body?.access)) return res.status(400).json({ error:'Choose a valid object and access setting.' });
    try { const saved=await store.setObjectAccess(req.params.id, req.body.access);invalidatePublicList();res.json(saved); }
    catch { res.status(503).json({ error:'Object access could not be saved.' }); }
  });
  app.get('/api/admin/posts/pending', session, limits.admin,async (req,res)=>{
    if(!isAdmin(req.account.id))return res.sendStatus(403);
    try{const rows=await store.listPending();const posts=await cleanPosts(rows,false,store);const byId=new Map(rows.map(row=>[row.id,row]));res.json(await Promise.all(posts.map(post=>withKeeps(post,byId.get(post.id)))))}catch{res.status(503).json({error:'Pending posts are unavailable.'})}
  });
  app.post('/api/posts/:id/report',session,rateLimit,limits.report,async(req,res)=>{
    const reason=req.body?.reason;
    const details=req.body?.details;
    const reasons=new Set(['wrong_or_harmful_information','disrespectful','sacred_or_restricted','privacy','spam','other']);
    if(!reasons.has(reason)||details!==undefined&&details!==null&&(typeof details!=='string'||details.length>1000))return res.status(400).json({error:'Choose a report reason and use no more than 1,000 characters of details.'});
    try{
      const post=await store.get(req.params.id);
      if(!post)return res.sendStatus(404);
      if(post.owner_user_id===req.account.id)return res.sendStatus(403);
      if(post.status!=='shared'||post.visibility!=='public')return res.sendStatus(404);
      const result=await store.createPostReport({reporter_id:req.account.id,target_type:'post',target_id:post.id,reason,details:typeof details==='string'&&details.trim()?details.trim():null,status:'open'});
      if(result.created)scheduleAdminNotify(`report:${post.id}`,()=>createAdminEmail({subject:'Story Bridge — a post was reported',lines:[`Post: ${post.title||'Untitled post'}`,`Reason: ${({wrong_or_harmful_information:'Wrong or harmful information',disrespectful:'Disrespectful',sacred_or_restricted:'Sacred or restricted knowledge',privacy:'Private information',spam:'Spam',other:'Other'})[reason]}`]}));
      return res.status(result.created?201:200).json({ok:true});
    }catch{return res.status(503).json({error:'Reports are temporarily unavailable. Please try again later.'})}
  });
  app.get('/api/admin/reports',session,limits.admin,async(req,res)=>{
    if(!isAdmin(req.account.id))return res.sendStatus(403);
    try{
      const reports=await store.listOpenPostReports();
      const counts=new Map();for(const report of reports)counts.set(report.target_id,(counts.get(report.target_id)||0)+1);
      const posts=new Map(await Promise.all([...counts.keys()].map(async id=>[id,await store.get(id)])));
      return res.json(reports.map(report=>({id:report.id,postId:report.target_id,postTitle:posts.get(report.target_id)?.title||'Post unavailable',reason:report.reason,details:report.details||'',created_at:report.created_at,reportCount:counts.get(report.target_id)})));
    }catch{return res.status(503).json({error:'The reports queue is temporarily unavailable.'})}
  });
  // Cookie-free counts: { event: visit|view|signup, source, path }. Nothing personal is stored.
  app.post('/api/collect',collectLimit,(req,res)=>{
    const { event, source, path } = req.body || {};
    if(typeof event!=='string'||!analytics.record(event, typeof source==='string'?source:'', typeof path==='string'?path:'/'))return res.sendStatus(400);
    return res.sendStatus(204);
  });
  app.get('/api/admin/stats',session,limits.admin,async(req,res)=>{
    if(!isAdmin(req.account.id))return res.sendStatus(403);
    let stats;
    try{stats=await store.adminStats()}catch{return res.status(503).json({error:'Admin statistics are temporarily unavailable.'})}
    let traffic=null;
    try{traffic=await analytics.summary(30)}catch{traffic=null}
    return res.json({...stats,traffic});
  });
  app.post('/api/admin/notify-test',session,rateLimit,limits.admin,async(req,res)=>{
    if(!isAdmin(req.account.id))return res.sendStatus(403);
    if(!adminNotifyConfigured())return res.json({configured:false});
    try { void Promise.resolve(sendAdminEmail(createAdminEmail({subject:'Story Bridge — test alert',lines:['This is a test alert for your Story Bridge admin email notifications.'],actionLabel:'Open admin'}))).catch(()=>{}); }
    catch { /* notification delivery must never affect the admin page */ }
    return res.json({configured:true});
  });
  app.post('/api/admin/posts/:id/hide',session,rateLimit,limits.admin,async(req,res)=>{
    if(!isAdmin(req.account.id))return res.sendStatus(403);
    const note=typeof req.body?.note==='string'?req.body.note.trim():'';
    if(!note||note.length>240)return res.status(400).json({error:'Enter a moderator note of 1–240 characters.'});
    try{
      const row=await store.get(req.params.id);if(!row)return res.sendStatus(404);
      const changes={status:'withdrawn',visibility:'private'};
      changes.version_log=appendStoryVersion({...row,...changes},`Hidden by moderator: ${note}`);
      const saved=await store.updateAdminStory(row.id,changes);if(!saved)return res.sendStatus(404);
      await store.actionReportsForPost(row.id);
      invalidatePublicList();
      return res.json({id:saved.id,status:saved.status,visibility:saved.visibility});
    }catch{return res.status(503).json({error:'The post could not be hidden.'})}
  });
  app.post('/api/admin/reports/:id/dismiss',session,rateLimit,limits.admin,async(req,res)=>{
    if(!isAdmin(req.account.id))return res.sendStatus(403);
    try{return await store.dismissReport(req.params.id)?res.sendStatus(204):res.sendStatus(404)}catch{return res.status(503).json({error:'The report could not be dismissed.'})}
  });
  app.post('/api/admin/posts/:id/approve', session, rateLimit, limits.admin,async (req,res)=>{
    if(!isAdmin(req.account.id))return res.sendStatus(403);
    let stage='load_post';
    try {
      const row=await store.get(req.params.id);
      if(!row)return res.sendStatus(404);
      if(row.moderation_status!=='pending_review')return row.moderation_status==='approved'&&row.status==='shared'?res.json(await cleanSinglePost(row,false,store,row.visibility==='public')):res.sendStatus(404);
      const next={...row,status:'shared',visibility:row.requested_visibility||'public',moderation_status:'approved',first_post:false};
      next.version_log=appendStoryVersion(next,'Admin approved first post');
      stage='persist_approval';
      const saved=typeof store.approvePending==='function'
        ? await store.approvePending(row.id,{status:next.status,visibility:next.visibility,moderation_status:next.moderation_status,first_post:false,version_log:next.version_log})
        : await store.update(row.id,row.owner_user_id,{status:next.status,visibility:next.visibility,moderation_status:next.moderation_status,first_post:false,version_log:next.version_log});
      if(saved){invalidatePublicList();bridges?.warm(saved.id);void answers.published(saved.id);
        // A story for members only is not named, so the message is sent without it.
        void (async()=>{const news={userId:saved.owner_user_id,by:req.account.id,type:'approved',key:'first-post-approved'};if(!await notifier.event({...news,storyId:saved.id}))await notifier.event(news);})();
        return res.json(await cleanSinglePost(saved,false,store,saved.visibility==='public'));}
      const current=await store.get(row.id);
      return current?.moderation_status==='approved'&&current.status==='shared'?res.json(await cleanSinglePost(current,false,store,current.visibility==='public')):res.sendStatus(409);
    } catch(error) {
      const rawCode=error?.cause?.code||error?.code||error?.cause?.status||error?.status||error?.name||'unknown';
      const errorCode=typeof rawCode==='string'&&/^[A-Za-z0-9_-]{1,32}$/.test(rawCode)?rawCode:'unknown';
      console.error(JSON.stringify({event:'admin_post_approval_failed',stage,errorCode}));
      return res.status(503).json({error:'Post could not be approved.'});
    }
  });
  app.post('/api/admin/posts/:id/keep-private', session, rateLimit, limits.admin,async (req,res)=>{
    if(!isAdmin(req.account.id))return res.sendStatus(403);
    try {
      const row=await store.get(req.params.id);
      if(!row||row.moderation_status!=='pending_review')return res.sendStatus(404);
      const next={...row,status:'draft',visibility:'private',requested_visibility:'private',moderation_status:'approved'};
      next.version_log=appendStoryVersion(next,'Admin kept first post private');
      const changes={status:next.status,visibility:next.visibility,requested_visibility:next.requested_visibility,moderation_status:next.moderation_status,version_log:next.version_log};
      const saved=typeof store.approvePending==='function'
        ? await store.approvePending(row.id,changes)
        : await store.update(row.id,row.owner_user_id,changes);
      return saved?res.json(await cleanSinglePost(saved,false,store)):res.sendStatus(409);
    } catch {
      return res.status(503).json({error:'Post could not be kept private.'});
    }
  });
  app.get('/api/stories', optionalSession, async (req, res) => {
    const limitValue=Number(req.query.limit||12),limit=Number.isInteger(limitValue)?Math.max(1,Math.min(24,limitValue)):12;
    const cursorValue=typeof req.query.cursor==='string'?req.query.cursor:'';
    const cursor=cursorValue?decodeStoryCursor(cursorValue):null;
    if(cursorValue&&!cursor)return res.status(400).json({error:'Invalid story cursor.'});
    const sendPage=(payload,nextCursor,cacheControl)=>{
      if(nextCursor)res.set('X-Next-Cursor',nextCursor);
      const etag=`"${sha256(JSON.stringify({items:payload,nextCursor}))}"`;
      res.set('ETag',etag).set('Cache-Control',cacheControl);
      if(req.get('if-none-match')?.split(',').map(value=>value.trim()).includes(etag))return res.status(304).end();
      return res.json(payload);
    };
    try {
      if(!req.account){
        const {selected,nextCursor}=pageOf(await publicFeed(),cursor,limit);
        return sendPage(selected,nextCursor,'public, max-age=0, must-revalidate');
      }
      const [access,sourceRows]=await withDeadline(Promise.all([objectAccessList(),store.listPublic()]),feedDeadlineMs);
      const restricted = new Set(access.filter(item=>item.access==='Community only').map(item=>item.id));
      const rows = sourceRows.filter(row => row.moderation_status!=='pending_review').sort(newestFirst);
      const {selected:selectedRows,nextCursor}=pageOf(rows,cursor,limit,row=>row.created_at);
      const posts = await cleanPosts(selectedRows,false,store,
        row => row.moderation_status!=='pending_review' && row.access!=='Community only' && (!row.object_id || !restricted.has(row.object_id)));
      const payload=posts.map(post => post.objectId && restricted.has(post.objectId) ? { ...post, mediaRequiresSession: true } : post);
      return sendPage(payload,nextCursor,'private, no-store');
    } catch {
      const saved=savedFeed();
      if(!saved)return res.status(503).json({ error: 'Story storage is unavailable.' });
      const {selected,nextCursor}=pageOf(saved.posts,cursor,limit);
      if(nextCursor)res.set('X-Next-Cursor',nextCursor);
      return markSaved(res,saved).json(selected);
    }
  });
  app.get('/api/mine', session, async (req, res) => { try { const rows=(await store.listMine(req.account.id)).sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at));const restricted=new Set((await objectAccessList()).filter(item=>item.access==='Community only').map(item=>item.id));const posts=await cleanPosts(rows,true,store);res.json(posts.map(post=>post.objectId&&restricted.has(post.objectId)?{...post,mediaRequiresSession:true}:post)); } catch { res.status(503).json({ error: 'Story storage is unavailable.' }); } });
  app.post('/api/stories', session, rateLimit, limits.postCreate, limitPostBody, parsePostUpload, async (req, res) => {
    const b = req.body || {};
    if (b.requestedVisibility !== undefined && !['private','public'].includes(b.requestedVisibility)) return res.status(400).json({error:'Choose a valid audience.'});
    const metadataError=validatePostMetadata({...b,consentConfirmed:b.consentConfirmed});
    if(metadataError)return res.status(400).json({error:metadataError});
    let imageMetadata=[];try{imageMetadata=JSON.parse(b.imageMetadata||'[]')}catch{return res.status(400).json({error:'Image details could not be read.'})}
    const images=req.files?.images||[];const imageMetadataError=validateImageMetadata(images,imageMetadata);if(imageMetadataError)return res.status(400).json({error:imageMetadataError});
    const audioFile=req.files?.audio?.[0];
    if (typeof b.originalLanguage !== 'string' || !b.originalLanguage.trim() || b.originalLanguage.length > 80 || b.text !== undefined && (typeof b.text !== 'string' || b.text.length > 12000) || b.translation !== undefined && (typeof b.translation !== 'string' || b.translation.length > 12000) || b.translationLanguage !== undefined && (typeof b.translationLanguage !== 'string' || b.translationLanguage.length > 80) || b.objectId !== undefined && b.objectId !== '' && !OBJECT_IDS.includes(b.objectId)) return res.status(400).json({ error: 'Check the language, object, and story lengths.' });
    const translationEntryError = validateTranslationEntry({ originalText: b.text || '', originalLanguage: b.originalLanguage, translation: b.translation || '', translationLanguage: b.translationLanguage || '' });
    if (translationEntryError) return res.status(400).json({ error: translationEntryError });
    if (b.translationOrigin === 'ai_approved' && !isTranslationApproved(b.translationApproved)) return res.status(400).json({ error: 'Approve the AI translation before saving it.' });
    if (countLinks(b.text) > MAX_LINKS_IN_TEXT || countLinks(b.translation) > MAX_LINKS_IN_TEXT) return res.status(400).json({ error: `A post can include up to ${MAX_LINKS_IN_TEXT} links in its text. Put references in Sources instead.` });
    let keeps = [];
    if (b.keeps !== undefined) {
      let sent; try { sent = JSON.parse(b.keeps); } catch { return res.status(400).json({ error: 'The words to keep could not be read.' }); }
      const checked = validateKeeps(sent, b.text || '');
      if (checked.error) return res.status(400).json({ error: checked.error });
      keeps = checked.keeps;
    }
    // The recording's real type comes from its bytes, never from the browser's label.
    const audioMime = audioFile ? sniffAudio(audioFile.buffer) : '';
    if (audioFile && !audioMime) return res.status(400).json({ error: 'Choose a supported recording (WebM, Ogg, MP4/M4A, WAV, MP3, AAC or FLAC).' });
    try {
      const existingPosts=await store.listMine(req.account.id);
      if (existingPosts.length >= 500) return res.status(429).json({ error: 'This account has reached its story limit.' });
      // New accounts (no post published yet) may create fewer posts per day.
      const established = existingPosts.some(item => item.status === 'shared' && item.moderation_status !== 'pending_review');
      const dailyLimit = established ? DAILY_POST_LIMIT.established : DAILY_POST_LIMIT.newAccount;
      const today = existingPosts.filter(item => Date.now() - Date.parse(item.created_at) < 86_400_000).length;
      if (today >= dailyLimit) return res.status(429).json({ error: established ? `You can create up to ${dailyLimit} posts a day. Please come back tomorrow.` : `New accounts can create up to ${dailyLimit} posts a day while their first post is reviewed. Please come back tomorrow.`, code: 'daily_post_limit' });
      if (audioFile && (await store.audioUsage()) + audioFile.size > 1024 * 1024 * 1024) return res.status(413).json({ error: 'Upload storage limit reached.' });
      const audioKey = audioFile ? crypto.randomUUID() : null;
      if (audioFile) await store.putAudio(audioKey, audioFile.buffer, audioMime);
      const normalized=normalizePostMetadata(b);const converted=[];
      for(let index=0;index<images.length;index++){
        let prepared,thumbnail,medium;
        try{prepared=await validateAndReencodeImage(images[index].buffer);thumbnail=await createFeedThumbnail(prepared.buffer);if(Math.max(prepared.width,prepared.height)>1280)medium=await createImageVariant(prepared.buffer,1280,82)}
        catch(error){return res.status(error.message==='image-too-large'?413:400).json({error:error.message==='image-too-large'?'Image files are limited to 8 MB.':'An uploaded image is not a valid JPEG, PNG or WebP.'})}
        const key=`${prepared.sha256}-${crypto.randomUUID()}`;
        await store.putPostImage(key,prepared.buffer);
        await store.putPostImage(thumbnailStorageKey({sha256:prepared.sha256,storage_key:key}),thumbnail.buffer);
        if(medium)await store.putPostImage(imageVariantStorageKey({sha256:prepared.sha256,storage_key:key},1280),medium.buffer);
        converted.push({id:crypto.randomUUID(),kind:'image',storage_key:key,alt_text:imageMetadata[index].altText.trim(),credit:imageMetadata[index].credit.trim(),licence:normalized.licence,width:prepared.width,height:prepared.height,sha256:prepared.sha256});
      }
      const firstPost=existingPosts.length===0||existingPosts.some(item=>item.first_post&&item.moderation_status==='pending_review');
      let row;
      const postAsCommunityMember = b.postAsCommunityMember === true || b.postAsCommunityMember === 'true';
      const record={ ...normalized, owner_user_id: req.account.id, owner_hash: null, first_post:firstPost, moderation_status:'approved',requested_visibility:b.requestedVisibility||'private', object_id:b.objectId || null, original_language: b.originalLanguage.trim(), text: b.text || '', translation_language: b.translationLanguage || '', translation: b.translation || '', translation_origin: b.translation ? (b.translationOrigin === 'ai_approved' && isTranslationApproved(b.translationApproved) ? 'ai_approved' : 'storyteller') : 'storyteller', translation_checked: false, checked_by: '', storyteller_name: String(b.storytellerName || '').slice(0,120), show_name: !postAsCommunityMember, visibility: 'private', status: 'draft', audio_key: audioKey, audio_mime:audioMime, audio_sha256:audioFile?sha256(audioFile.buffer):'' };
      record.version_log=[makeStoryVersion(record,'Story created')];
      if(postAsCommunityMember)record.version_log=appendStoryVersion(record,'Posted as Community member');
      try { row = await store.create(record); }
      catch (error) { if (audioKey && store.removeAudio) await store.removeAudio(audioKey).catch(() => {}); throw error; }
      const media=[...converted.map(item=>({...item,post_id:row.id})),...(audioKey?[{id:crypto.randomUUID(),post_id:row.id,kind:'audio',storage_key:audioKey,alt_text:null,credit:'',licence:normalized.licence,width:null,height:null,sha256:sha256(audioFile.buffer)}]:[])];
      if(media.length)await store.createPostMedia(media);
      if(converted.length)row.images=converted.map(item=>({...item,url:`/api/posts/${row.id}/media/${item.storage_key}`}));
      const keepsSaved = !keeps.length || await saveKeeps(row.id, keeps);
      if (typeof b.answersTo === 'string' && b.answersTo.length <= 64) await answers.save(row.id, b.answersTo);
      res.status(201).json({ ...await cleanSinglePost(row,true,store), ...(keeps.length && keepsSaved ? { keeps } : {}), ...(keepsSaved ? {} : { keepsSaved: false }) });
    } catch { res.status(503).json({ error: 'Story storage is unavailable.' }); }
  });
  app.get('/api/posts/:id/media/:key', optionalSession, async (req, res) => {
    try {
      const row = await store.get(req.params.id);
      if (!row) return res.sendStatus(404);
      const isOwner = !!req.account && row.owner_user_id === req.account.id;
      const viewerIsAdmin = isAdmin(req.account?.id);
      const isShared = row.status === 'shared' && row.visibility === 'public' && row.moderation_status !== 'pending_review';
      const access = await objectAccessList();
      const restrictedObject = !!row.object_id && access.some(item => item.id === row.object_id && item.access === 'Community only');
      const isPublic = isShared && (row.access || 'Public') === 'Public' && !restrictedObject;
      const isMemberOnly = isShared && !!req.account && ((row.access || 'Public') === 'Community only' || restrictedObject);
      if (!isOwner && !viewerIsAdmin && !isPublic && !isMemberOnly) return res.sendStatus(404);
      const item = (await store.listPostMedia(row.id)).find(media => media.storage_key === req.params.key);
      if (!item) return res.sendStatus(404);
      const variant=req.query.variant||'';
      if(variant&&!['640','1280'].includes(variant))return res.status(400).json({error:'Unsupported image variant.'});
      let image;
      const variantWidth=Number(variant);
      if(variantWidth===1280&&Math.max(item.width||0,item.height||0)<=1280)image=await store.getPostImage(item.storage_key);
      else if(variantWidth){
        let source=null,digest=item.sha256||'';
        if(!digest){source=await store.getPostImage(item.storage_key);digest=sha256(source.buffer);}
        const thumbnailKey=imageVariantStorageKey({sha256:digest,storage_key:item.storage_key},variantWidth);
        const loadOrCreate=async()=>{
          try{const existing=await store.getPostImage(thumbnailKey);if(existing?.buffer)return existing;}catch{/* Lazily backfill thumbnails for images uploaded before variants existed. */}
          source ||= await store.getPostImage(item.storage_key);
          const thumbnail=variantWidth===640?await createFeedThumbnail(source.buffer):await createImageVariant(source.buffer,variantWidth,82);
          try{await store.putPostImage(thumbnailKey,thumbnail.buffer)}catch{
            try{return await store.getPostImage(thumbnailKey)}catch{throw new Error('storage-unavailable')}
          }
          return{buffer:thumbnail.buffer,mime:'image/webp'};
        };
        let job=thumbnailJobs.get(thumbnailKey);
        if(!job){job=loadOrCreate();thumbnailJobs.set(thumbnailKey,job);}
        try{image=await job}finally{if(thumbnailJobs.get(thumbnailKey)===job)thumbnailJobs.delete(thumbnailKey)}
      }else image=await store.getPostImage(item.storage_key);
      if(isPublic)snapshot.writeMedia(item.storage_key,variant,image.buffer);
      res.set('X-Content-Type-Options', 'nosniff')
        .set('Cache-Control', isPublic ? 'public, max-age=31536000, immutable' : 'private, no-store')
        .type(image.mime)
        .send(image.buffer);
    } catch {
      // Only images of posts in the saved public feed are served from the local copy.
      const variant=['640','1280'].includes(req.query.variant)?req.query.variant:'';
      const post=snapshot.find(req.params.id);
      const known=post?.images?.some(image=>image.url.endsWith(`/media/${encodeURIComponent(req.params.key)}`));
      const buffer=known?(snapshot.readMedia(req.params.key,variant)||(variant==='1280'?snapshot.readMedia(req.params.key,''):null)||snapshot.readMedia(req.params.key,'640')):null;
      if(buffer)return res.set('X-Content-Type-Options','nosniff').set('Cache-Control','public, max-age=300').type('image/webp').send(buffer);
      return res.status(503).json({ error: 'Post media is unavailable.' });
    }
  });
  app.get('/api/stories/:id', optionalSession, ownerOnly, async (req, res) => {
    if(req.story.access==='Community only'&&!req.account)return res.sendStatus(404);
    let objectIsRestricted=false;
    if (req.story.object_id) {
      try { objectIsRestricted=(await objectAccessList()).some(item=>item.id===req.story.object_id&&item.access==='Community only'); }
      catch { return res.status(503).json({error:'Story access is unavailable.'}); }
      if(objectIsRestricted&&!req.account)return res.sendStatus(404);
    }
    const includeAvatar=req.story.status==='shared'&&req.story.visibility==='public'&&req.story.moderation_status!=='pending_review'&&req.story.access!=='Community only'&&!objectIsRestricted;
    const payload=await cleanSinglePost(req.story, req.isStoryOwner,store,includeAvatar);
    if(objectIsRestricted)payload.mediaRequiresSession=true;
    if(req.isStoryOwner)payload.isOwner=true;
    res.json(await withKeeps(payload, req.story));
  });
  app.get('/api/stories/:id/author-avatar', async (req, res) => {
    try {
      const row=await store.get(req.params.id);
      if(!row || row.status!=='shared' || row.visibility!=='public' || row.moderation_status==='pending_review' || isCommunityMemberPost(row) || !row.owner_user_id || row.access==='Community only')return res.sendStatus(404);
      if(row.object_id && (await objectAccessList()).some(item=>item.id===row.object_id&&item.access==='Community only'))return res.sendStatus(404);
      const profile=await store.profile(row.owner_user_id);
      if(!profile?.avatar_key)return res.sendStatus(404);
      const metadata=cleanName(profile.display_name)?new Map():await authMetadataFor(store,[row.owner_user_id]);
      if(!authorNameFor(row,profile,metadata.get(row.owner_user_id)))return res.sendStatus(404);
      const image=await store.getProfileAvatar(profile.avatar_key);
      const small=await smallAvatar(profile.avatar_key,image.buffer);
      if(/^[a-f0-9]{12}$/.test(String(req.query.v||'')))snapshot.writeMedia(`avatar-${row.id}-${req.query.v}`,'',small);
      // The URL carries a version of the photo key, so a changed photo gets a new URL.
      res.set('X-Content-Type-Options','nosniff').set('Cache-Control',/^[a-f0-9]{12}$/.test(String(req.query.v||''))?'public, max-age=604800':'public, max-age=86400').type('image/webp').send(small);
    } catch {
      // Saved copy only for authors whose photo is part of the saved public feed.
      const saved=snapshot.find(req.params.id);
      const buffer=saved?.authorAvatarUrl&&/^[a-f0-9]{12}$/.test(String(req.query.v||''))&&saved.authorAvatarUrl.endsWith(`v=${req.query.v}`)?snapshot.readMedia(`avatar-${req.params.id}-${req.query.v}`,''):null;
      if(buffer)return res.set('X-Content-Type-Options','nosniff').set('Cache-Control','public, max-age=300').type('image/webp').send(buffer);
      res.sendStatus(404);
    }
  });
  // Permanent delete: the owner removes the story, its audio and its images. Nothing is kept.
  app.delete('/api/stories/:id', session, rateLimit, limits.postEdit, ownerOnly, async (req, res) => {
    if (!req.isStoryOwner) return res.sendStatus(403);
    await answers.forget(req.story.id);
    try { const removed = await store.deleteStory(req.story.id, req.account.id); if (!removed) return res.sendStatus(404); invalidatePublicList();res.sendStatus(204); }
    catch (error) { console.error(JSON.stringify({ event: 'story-delete-failed', code: error?.cause?.code || error?.message || 'unknown' })); res.status(503).json({ error: 'Story storage is unavailable.' }); }
  });
  app.put('/api/stories/:id', session, rateLimit, limits.postEdit, ownerOnly, async (req, res) => {
    if (!req.isStoryOwner) return res.sendStatus(403);
    const b = req.body || {}; const changes = {};
    for (const [from, to] of Object.entries({ text:'text', translation:'translation', translationLanguage:'translation_language', originalLanguage:'original_language', storytellerName:'storyteller_name' })) if (b[from] !== undefined) changes[to] = b[from];
    if (b.showName !== undefined) changes.show_name = b.showName;
    for (const [from,to] of Object.entries({title:'title',kind:'kind',section:'section',trustLabel:'trust_label',licence:'licence',region:'region',people:'people',tags:'tags',sources:'sources',access:'access'})) if(b[from]!==undefined)changes[to]=b[from];
    if (b.requestedVisibility !== undefined) {
      if (!['private','public'].includes(b.requestedVisibility)) return res.status(400).json({error:'Choose a valid audience.'});
      changes.requested_visibility = b.requestedVisibility;
    }
    if (b.visibility !== undefined) {
      if (!['private','public'].includes(b.visibility)) return res.status(400).json({ error:'Invalid visibility.' });
      changes.visibility = b.visibility;
    }
    for (const key of ['text','translation']) if (b[key] !== undefined && (typeof b[key] !== 'string' || b[key].length > 12000)) return res.status(400).json({ error:'Story text is limited to 12,000 characters.' });
    for (const key of ['text','translation']) if (typeof b[key] === 'string' && countLinks(b[key]) > MAX_LINKS_IN_TEXT && countLinks(b[key]) > countLinks(req.story[key])) return res.status(400).json({ error:`A post can include up to ${MAX_LINKS_IN_TEXT} links in its text. Put references in Sources instead.` });
    for (const key of ['translationLanguage','originalLanguage']) if (b[key] !== undefined && (typeof b[key] !== 'string' || b[key].length > 80)) return res.status(400).json({ error:'Language is limited to 80 characters.' });
    if (b.storytellerName !== undefined && (typeof b.storytellerName !== 'string' || b.storytellerName.length > 120)) return res.status(400).json({ error:'Storyteller name is limited to 120 characters.' });
    if (b.showName !== undefined && typeof b.showName !== 'boolean') return res.status(400).json({ error:'Invalid name visibility choice.' });
    if(b.access!==undefined&&!['Public','Community only'].includes(b.access))return res.status(400).json({error:'Choose Public or Community only access.'});
    if(b.title!==undefined&&(typeof b.title!=='string'||!b.title.trim()||b.title.length>160))return res.status(400).json({error:'Post title must be 1–160 characters.'});
    if(b.tags!==undefined&&(!Array.isArray(b.tags)||b.tags.length>20||b.tags.some(tag=>typeof tag!=='string'||tag.length>40)))return res.status(400).json({error:'Use up to 20 tags, each 40 characters or fewer.'});
    if(b.sources!==undefined&&(!Array.isArray(b.sources)||b.sources.length>20||b.sources.some(item=>!item||typeof item.label!=='string'||typeof item.url!=='string'||!/^https:\/\//i.test(item.url))))return res.status(400).json({error:'Sources must be labels and HTTPS links.'});
    if (b.translation !== undefined) { changes.translation_checked=false; changes.checked_by=''; changes.translation_origin='storyteller'; }
    if (b.checkTranslation === true) {
      const checker=typeof b.checkedBy==='string'?b.checkedBy.trim().slice(0,120):'';
      if (!checker || !(b.translation ?? req.story.translation)) return res.status(400).json({ error:'Enter the checker name and a translation.' });
      changes.translation_checked=true;changes.checked_by=checker;
    }
    if (b.openToAnyone !== undefined && !['yes', 'not_sure'].includes(b.openToAnyone)) return res.status(400).json({ error: 'Answer whether anyone may read this story.' });
    // "I am not sure" keeps the story private, whatever audience was sent with it.
    if (b.openToAnyone === 'not_sure' && (changes.visibility === 'public' || changes.requested_visibility === 'public')) return res.status(400).json({ error: 'You said you are not sure that anyone may read this. The story stays private until you are.' });
    if (b.approve === true && req.story.first_post) {
      if (req.story.moderation_status === 'pending_review') return res.status(409).json({error:'This first post is awaiting admin review.'});
      changes.status='draft';changes.visibility='private';changes.requested_visibility=b.requestedVisibility||(b.visibility==='public'?'public':'private');changes.moderation_status='pending_review';
    }
    else if (b.approve === true) changes.status = 'shared';
    else if (b.approve === false) changes.status = 'draft';
    if (b.withdraw === true) { changes.status = 'withdrawn'; changes.visibility = 'private'; }
    const after={...req.story,...changes};
    if (['text','translation','translation_language','original_language'].some(field => changes[field] !== undefined)) {
      const translationEntryError = validateTranslationEntry({ originalText: after.text, originalLanguage: after.original_language, translation: after.translation, translationLanguage: after.translation_language });
      if (translationEntryError) return res.status(400).json({ error: translationEntryError });
    }
    // Kept words: a new list from the author, or the old list without words that left the text.
    let keepsChange = null;
    if (b.keeps !== undefined || changes.text !== undefined) {
      let current = null;
      try { current = (await store.listKeeps?.([req.story.id]) || []).map(({ term, kind, note }) => ({ term, kind, note })); } catch { /* unknown: see below */ }
      const checked = b.keeps === undefined ? { keeps: keepsInText(after.text, current || []) } : validateKeeps(b.keeps, after.text);
      if (checked.error) return res.status(400).json({ error: checked.error });
      if (current === null) { if (b.keeps !== undefined) return res.status(503).json({ error: 'The words to keep could not be saved. Nothing was changed. Try again.' }); }
      else if (JSON.stringify(checked.keeps) !== JSON.stringify(current)) keepsChange = checked.keeps;
    }
    const keepsSaved = !keepsChange || await saveKeeps(req.story.id, keepsChange);
    const labels=[];
    for(const [field,label] of [['original_language','Original language changed'],['text','Original story edited'],['title','Post title changed'],['kind','Post type changed'],['section','Post section changed'],['trust_label','Trust label changed'],['licence','Licence changed'],['region','Region changed'],['people','People field changed'],['tags','Tags changed'],['sources','Sources changed'],['access','Post access changed'],['moderation_status','Submitted for admin review'],['translation_language','Translation language changed'],['translation','Translation edited'],['translation_origin',`Translation origin set to ${after.translation_origin==='ai_approved'?'AI draft approved by the storyteller':'written by the storyteller'}`],['storyteller_name','Storyteller name changed'],['show_name','Name display choice changed'],['visibility',`Visibility changed to ${after.visibility}`],['status',after.status==='shared'?'Approved for sharing':after.status==='withdrawn'?'Story withdrawn':'Saved as draft'],['translation_checked','Translation review label changed']]) if(changes[field]!==undefined&&changes[field]!==req.story[field]) labels.push(label);
    if (keepsChange && keepsSaved) labels.push('Kept words changed');
    let nextVersions=labels.length?appendStoryVersion(after,labels.join('; ')):storyRecord(req.story);
    const hasCommunityChoice=storyRecord(req.story).some(version=>version.change==='Posted as Community member');
    if(b.showName===false&&!hasCommunityChoice)nextVersions=appendStoryVersion({...after,version_log:nextVersions},'Posted as Community member');
    if(labels.length||b.showName===false&&!hasCommunityChoice)changes.version_log=nextVersions;
    const enteredPendingReview=changes.moderation_status==='pending_review'&&req.story.moderation_status!=='pending_review';
    try {
      const row = await store.update(req.params.id, req.account.id, changes);
      if(!row)return res.sendStatus(409);
      invalidatePublicList();
      if(row.status==='shared'&&row.visibility==='public'){bridges?.warm(row.id);void answers.published(row.id);}
      if(enteredPendingReview)scheduleAdminNotify(`pending-review:${row.id}`,async()=>{
        const profile=await store.profile(row.owner_user_id).catch(()=>null);
        const createdAt=Date.parse(row.created_at||'');
        return createAdminEmail({subject:'Story Bridge — a first post awaits your approval',lines:[`Post: ${row.title||'Untitled post'}`,`Language: ${row.original_language||'Not provided'}`,`Author: ${profile?.display_name||'Community member'}`,`Time: ${Number.isFinite(createdAt)?new Date(createdAt).toISOString():new Date().toISOString()}`]});
      });
      return res.json({ ...await withKeeps(await cleanSinglePost(row,true,store), row), ...(keepsSaved ? {} : { keepsSaved: false }) });
    }
    catch { res.status(503).json({ error: 'Story storage is unavailable.' }); }
  });
  app.get('/api/stories/:id/audio', optionalSession, ownerOnly, async (req, res) => {
    if (!req.story.audio_key) return res.sendStatus(404);
    if (!req.account) {
      if (req.story.access === 'Community only') return res.sendStatus(404);
      if (req.story.object_id) {
        try {
          if ((await objectAccessList()).some(item => item.id === req.story.object_id && item.access === 'Community only')) return res.sendStatus(404);
        } catch { return res.status(503).json({ error: 'Story access is unavailable.' }); }
      }
    }
    try {
      const upstream = await store.audioResponse(req.story.audio_key,req.story.audio_mime);
      res.status(upstream.status).set('Cache-Control','no-store').type(upstream.headers.get('content-type') || 'application/octet-stream');
      if (upstream.headers.get('content-length')) res.set('Content-Length', upstream.headers.get('content-length'));
      const audio = Readable.fromWeb(upstream.body);
      audio.on('error', () => res.destroy());
      audio.pipe(res);
    }
    catch { res.status(503).json({ error: 'Audio storage is unavailable.' }); }
  });
  return { session };
}
