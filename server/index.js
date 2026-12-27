import './env.js';
import express from 'express';
import compression from 'compression';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAccountConfig } from './auth.js';
import { mountAccountRoutes } from './account-routes.js';
import { createFileAccountStore } from './file-account-store.js';
import { contentSecurityPolicy } from './csp.js';
import { appendStoryVersion, makeStoryVersion, storyRecord } from './story-record.js';
import { isTranslationApproved, translationDraftHandler } from './translation-draft.js';
import { OBJECT_IDS, OBJECT_RECORDS } from '../src/object-records.js';
import { validateTranslationEntry } from '../src/share-validation.js';
import { IMAGE_MAX_BYTES, normalizePostMetadata, validateAndReencodeImage, validateImageMetadata, validatePostMetadata } from './post-content.js';
import { sendSitemap } from './sitemap.js';
import { mountReadTranslate } from './read-translate.js';
import ai, { createDraftTranslation } from './ai/index.js';
import { mountTry } from './try-it.js';
import { createStoryTranslator } from './translate-story.js';
import { createPublicSnapshot } from './public-snapshot.js';
import { clientIp } from './rate-limit.js';
import { metaForPath, renderShell } from './seo.js';
import { channelState } from './notifications.js';

export const MODE = parseAccountConfig();

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '..');
export const DATA = path.resolve(process.env.STORY_DATA_DIR || path.join(ROOT, 'data'));
export const UPLOADS = path.resolve(process.env.STORY_UPLOAD_DIR || path.join(ROOT, 'uploads'));
fs.mkdirSync(DATA, { recursive: true });
fs.mkdirSync(UPLOADS, { recursive: true });

const DB_FILE = path.join(DATA, 'stories.json');
const MAX_AUDIO_FILE_BYTES = 10 * 1024 * 1024;
const MAX_POST_UPLOAD_BYTES = MAX_AUDIO_FILE_BYTES + 6 * IMAGE_MAX_BYTES;
const MAX_UPLOAD_BYTES = positiveInteger(process.env.STORY_MAX_UPLOAD_BYTES, 1024 * 1024 * 1024);
const MAX_STORIES_PER_OWNER = positiveInteger(process.env.STORY_MAX_STORIES_PER_OWNER, 500);
const WRITE_RATE_LIMIT = positiveInteger(process.env.STORY_WRITE_RATE_LIMIT, 60);
const WRITE_RATE_WINDOW_MS = positiveInteger(process.env.STORY_WRITE_RATE_WINDOW_MS, 60_000);
const BACKUP_COUNT = 3;
const uploadReservations = new Map();
const writeWindows = new Map();
const draftTranslation = createDraftTranslation();
export const VERSION = (process.env.RENDER_GIT_COMMIT || process.env.STORY_VERSION || 'dev').slice(0, 12);
const SNAPSHOT_DIR = path.resolve(process.env.STORY_SNAPSHOT_DIR || path.join(ROOT, '.snapshot'));
// The saved public feed also feeds link previews (server-rendered meta tags) for story pages.
const publicSnapshot = createPublicSnapshot({ directory: SNAPSHOT_DIR });

function positiveInteger(value, fallback) {
  const parsed = Number.parseInt(value || '', 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

class StoreError extends Error {
  constructor(reason = 'invalid-store') { super('Story data store is unavailable.'); this.name = 'StoreError'; this.reason = reason; }
}

function hasUploadFiles(directory) {
  if (!fs.existsSync(directory)) return false;
  let entries;
  try { entries = fs.readdirSync(directory, { withFileTypes: true }); }
    catch { throw new StoreError('data-directory-unreadable'); }
  for (const entry of entries) {
    const entryPath = path.join(directory, entry.name);
    const currentUpload = [...uploadReservations.values()].some(reservation => reservation.filename === entry.name || reservation.filenames?.includes(entry.name));
    if (entry.isFile() && !entry.name.startsWith('.incoming-') && !currentUpload) return true;
    if (entry.isDirectory() && hasUploadFiles(entryPath)) return true;
  }
  return false;
}

function hasStoreRemnants() {
  try {
    if (fs.readdirSync(DATA).some(name => /^stories\.json(?:\.bak(?:\.\d+)?|\.tmp)/i.test(name))) return 'backup';
    if (hasUploadFiles(UPLOADS)) return 'uploads';
    return '';
  } catch {
    throw new StoreError('cannot-inspect-store-remnants');
  }
}

function validateStore(value) {
  if (!Array.isArray(value)) throw new StoreError('top-level-not-array');
  const seenIds = new Set();
  for (const story of value) {
    if (!story || typeof story !== 'object' || Array.isArray(story)) throw new StoreError('entry-not-object');
    if (typeof story.id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(story.id) || seenIds.has(story.id)) throw new StoreError('invalid-id');
    seenIds.add(story.id);
    if (typeof story.ownerHash !== 'string' || !/^[a-f0-9]{64}$/i.test(story.ownerHash)) throw new StoreError('invalid-owner-hash');
    for (const key of ['originalLanguage', 'text', 'translationLanguage', 'translation', 'checkedBy', 'createdAt', 'audio', 'mime', 'storytellerName']) {
      if (typeof story[key] !== 'string') throw new StoreError(`invalid-${key}-type`);
    }
    if (typeof story.translationChecked !== 'boolean' || typeof story.showName !== 'boolean') throw new StoreError('invalid-boolean-field');
    if (story.translationOrigin !== undefined && !['storyteller', 'ai_approved'].includes(story.translationOrigin)) throw new StoreError('invalid-translation-origin');
    if (story.objectId !== undefined && story.objectId !== null && !OBJECT_IDS.includes(story.objectId)) throw new StoreError('invalid-object-id');
    if (story.postMedia !== undefined && (!Array.isArray(story.postMedia) || story.postMedia.length>7 || story.postMedia.some(media=>!media||!['image','audio'].includes(media.kind)||typeof media.storage_key!=='string'||path.basename(media.storage_key)!==media.storage_key||!/^([0-9a-f-]{36})\.(webp|audio)$/i.test(media.storage_key)||typeof media.sha256!=='string'||!/^[a-f0-9]{64}$/i.test(media.sha256)||(media.kind==='image'&&(!media.alt_text||typeof media.alt_text!=='string'))))) throw new StoreError('invalid-post-media');
    if (!['private', 'public'].includes(story.visibility) || !['draft', 'shared', 'withdrawn'].includes(story.status)) throw new StoreError('invalid-visibility-or-status');
    if (story.audio && (path.basename(story.audio) !== story.audio || /[\\/\0]/.test(story.audio))) throw new StoreError('invalid-audio-path');
    if (story.versionLog !== undefined && (!Array.isArray(story.versionLog) || story.versionLog.some(version => !version || typeof version.timestamp !== 'string' || typeof version.language !== 'string' || typeof version.change !== 'string' || typeof version.fingerprint !== 'string' || !/^[a-f0-9]{64}$/i.test(version.fingerprint)))) throw new StoreError('invalid-version-log');
  }
  return value;
}

function readDb() {
  let source;
  try { source = fs.readFileSync(DB_FILE, 'utf8'); }
  catch (error) {
    if (error?.code === 'ENOENT') {
      const remnants = hasStoreRemnants();
      if (remnants) throw new StoreError(`missing-with-${remnants}`);
      return [];
    }
    throw new StoreError('unreadable-store');
  }
  try { return validateStore(JSON.parse(source)); }
  catch { throw new StoreError('invalid-json-or-shape'); }
}

function rotateBackups() {
  const backupPath = index => `${DB_FILE}.bak.${index}`;
  for (let index = BACKUP_COUNT; index >= 2; index--) {
    const destination = backupPath(index);
    const source = backupPath(index - 1);
    if (fs.existsSync(destination)) fs.unlinkSync(destination);
    if (fs.existsSync(source)) fs.renameSync(source, destination);
  }
  fs.copyFileSync(DB_FILE, backupPath(1), fs.constants.COPYFILE_EXCL);
}

function writeDb(stories) {
  validateStore(stories);
  const previous = readDb();
  const hadStore = fs.existsSync(DB_FILE);
  if (hadStore) {
    // readDb above guarantees the prior data is valid before it is backed up or replaced.
    rotateBackups();
  } else if (previous.length) {
    throw new StoreError();
  }
  const temporary = path.join(DATA, `.stories-${crypto.randomUUID()}.tmp`);
  try {
    fs.writeFileSync(temporary, JSON.stringify(stories, null, 2), { flag: 'wx' });
    fs.renameSync(temporary, DB_FILE);
  } catch {
    try { fs.unlinkSync(temporary); } catch {}
    throw new StoreError();
  }
}

const hash = token => crypto.createHash('sha256').update(token).digest('hex');
const ownerToken = req => typeof req.get('x-owner-token') === 'string' && req.get('x-owner-token').length >= 32 ? req.get('x-owner-token') : '';
const isOwner = (req, story) => {
  const token = ownerToken(req);
  return !!token && crypto.timingSafeEqual(Buffer.from(hash(token)), Buffer.from(story.ownerHash));
};
const clean = (story, owner) => {
  const result = { id: story.id, objectId:story.objectId || null,title:story.title||'',kind:story.kind||'story',section:story.section||'stories',trustLabel:story.trustLabel||'Told by a community member',licence:story.licence||'All rights reserved',region:story.region||'',people:story.people||'',tags:story.tags||[],sources:story.sources||[],consentConfirmed:!!story.consentConfirmed,access:story.access||'Public',requestedVisibility:story.requestedVisibility||(story.visibility==='public'?'public':'private'), originalLanguage: story.originalLanguage, text: story.text, translationLanguage: story.translationLanguage, translation: story.translation, translationOrigin: story.translationOrigin || 'storyteller', translationChecked: story.translationChecked, checkedBy: story.translationChecked ? story.checkedBy : '', visibility: story.visibility, status: story.status, createdAt: story.createdAt, audio: !!story.audio };
  result.images=(story.postMedia||[]).filter(item=>item.kind==='image').map(item=>({id:item.id,kind:item.kind,altText:item.alt_text,credit:item.credit,licence:item.licence,width:item.width,height:item.height,sha256:item.sha256,url:`/api/posts/${story.id}/media/${encodeURIComponent(item.storage_key)}`}));
  result.versionLog=storyRecord(story);
  if (story.showName || owner) result.storytellerName = story.storytellerName;
  return result;
};

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', process.env.STORY_TRUST_PROXY === '1');
app.use((req, res, next) => {
  // A short id on every response: quote it from an error message to find the server log line.
  req.id = crypto.randomBytes(6).toString('hex');
  res.set('X-Request-Id', req.id);
  res.set('Content-Security-Policy', contentSecurityPolicy(MODE));
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('X-Frame-Options', 'DENY');
  res.set('Referrer-Policy', 'no-referrer');
  res.set('Permissions-Policy', 'microphone=(self), camera=(), geolocation=(), payment=(), usb=()');
  res.set('Cross-Origin-Opener-Policy', 'same-origin');
  if (process.env.STORY_HTTPS === '1' || process.env.RENDER === 'true') res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
});
// gzip/brotli for HTML, JSON, JS, CSS and SVG. Images, audio and fonts are already compressed.
app.use(compression({ threshold: 1024, filter: (req, res) => !/^(image|audio|video|font)\//.test(String(res.getHeader('Content-Type') || '')) && compression.filter(req, res) }));
app.use(express.json({ limit: '256kb' }));
// Browser errors from real visitors, logged without personal data (see src/lib/error-report.js).
const clientErrorWindows = new Map();
app.post('/api/client-error', express.json({ limit: '4kb' }), (req, res) => {
  const ip = clientIp(req), now = Date.now();
  const window = clientErrorWindows.get(ip);
  if (window && window.until > now && window.count >= 20) return res.sendStatus(429);
  clientErrorWindows.set(ip, window && window.until > now ? { ...window, count: window.count + 1 } : { count: 1, until: now + 10 * 60_000 });
  if (clientErrorWindows.size > 5000) clientErrorWindows.clear();
  const field = (value, length) => String(value || '').replace(/\s+/g, ' ').replace(/[^\x20-\x7e]/g, '?').replace(/[^\s@]+@[^\s@]+/g, '[email]').slice(0, length);
  const { kind, reference, message, route } = req.body || {};
  console.error(`Story Bridge client error (${field(kind, 12)}, ref ${field(reference, 12)}, ${field(route, 80)}, build ${VERSION}): ${field(message, 300)}`);
  res.sendStatus(204);
});
// Which provider and model answer each AI task right now (used by /ai). No secrets.
app.get('/api/ai/status', (_req, res) => res.set('Cache-Control', 'no-store').json({ ...ai.status(), notifications: channelState(process.env) }));

mountTry(app, { ai });
if (MODE.authMode === 'account') {
  const accountStore = MODE.backend === 'supabase' ? undefined : createFileAccountStore(path.resolve(process.env.STORY_ACCOUNT_DATA_DIR || path.join(ROOT,'account-data')));
  mountAccountRoutes(app, MODE, { store:accountStore, rateLimit: rateLimitWrites, draftTranslation, snapshot: publicSnapshot, version: VERSION, ai, notifyEvery: 5 * 60_000 });
  app.use('/api', (_req, res) => res.status(503).json({ error: 'This account operation is not available.' }));
} else {
  app.get('/api/health', (_req, res) => { let db = 'ok'; try { readDb(); } catch { db = 'down'; } res.set('Cache-Control', 'no-store').status(db === 'ok' ? 200 : 503).json({ app: 'ok', db, storage: db, version: VERSION }); });
  app.get('/api/account/config', (_req, res) => res.json({ account: false, brand: 'Story Bridge' }));
  app.get('/api/objects', (_req,res)=>res.json({objects:OBJECT_RECORDS.map(({id,access})=>({id,access})),canManage:false}));
  // The same rule as GET /api/stories/:id in this mode.
  const loadStory = async (req, id) => { const story = find(id); return story && access(req, story) ? { story } : { status: 404 }; };
  mountReadTranslate(app, { loadStory, translateStory: createStoryTranslator({ ai }) });
  app.post('/api/translation-draft', rateLimitWrites, (req, res, next) => {
    if (!ownerToken(req)) return res.status(401).json({ error: 'Start a local story session before requesting an AI translation.' });
    next();
  }, translationDraftHandler(draftTranslation));
}

function rateLimitWrites(req, res, next) {
  const now = Date.now();
  for (const [ip, window] of writeWindows) if (window.until <= now) writeWindows.delete(ip);
  const ip = clientIp(req);
  let window = writeWindows.get(ip);
  if (!window || window.until <= now) { window = { count: 0, until: now + WRITE_RATE_WINDOW_MS }; writeWindows.set(ip, window); }
  if (window.count >= WRITE_RATE_LIMIT) return res.status(429).json({ error: 'Too many write requests. Please wait and try again.' });
  window.count++;
  if (writeWindows.size > 10_000) writeWindows.clear();
  next();
}

const upload = multer({
  defCharset: 'utf8',
  defParamCharset: 'utf8',
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_AUDIO_FILE_BYTES, files: 7 },
  fileFilter: (_req, file, callback) => /^(audio\/[a-z0-9.+-]+|image\/(jpeg|png|webp))$/i.test(file.mimetype) ? callback(null,true) : callback(Object.assign(new Error('invalid media'), { code: 'INVALID_MEDIA' })),
});
const limitPostBody=(req,res,next)=>{const size=Number(req.get('content-length'));if(Number.isFinite(size)&&size>MAX_POST_UPLOAD_BYTES+512*1024)return res.status(413).json({error:'A post may contain up to six 8 MB images and one 10 MB audio recording.'});next()};

function uploadDiskBytes() {
  let total = 0;
  const visit = dir => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { throw Object.assign(new Error('upload storage unavailable'), { code: 'UPLOAD_STORAGE' }); }
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) visit(fullPath);
      else if (entry.isFile()) {
        const active = entry.name.startsWith('.incoming-') && [...uploadReservations.values()].some(reservation => reservation.filename === entry.name || reservation.filenames?.includes(entry.name));
        if (!active) total += fs.statSync(fullPath).size;
      }
    }
  };
  visit(UPLOADS);
  return total;
}

function reserveUploadSpace(req, res, next) {
  if (!/^multipart\/form-data(?:;|$)/i.test(req.get('content-type') || '')) return next();
  let expected = MAX_POST_UPLOAD_BYTES;
  const contentLength = Number(req.get('content-length'));
  if (Number.isSafeInteger(contentLength) && contentLength > 0) expected = Math.min(MAX_POST_UPLOAD_BYTES, contentLength);
  const reserved = [...uploadReservations.values()].reduce((sum, reservation) => sum + reservation.amount, 0);
  try {
    if (uploadDiskBytes() + reserved + expected > MAX_UPLOAD_BYTES) return res.status(413).json({ error: 'Upload storage limit reached. Remove older recordings before uploading more.' });
  } catch (error) { return next(error); }
  const reservationId = crypto.randomUUID();
  req.uploadTempName = `.incoming-${crypto.randomUUID()}.tmp`;
  uploadReservations.set(reservationId, { amount: expected, filename: req.uploadTempName });
  req.uploadReservationId = reservationId;
  next();
}

function releaseUpload(req) {
  if (req.uploadReservationId) uploadReservations.delete(req.uploadReservationId);
}

function storeGuard(_req, _res, next) {
  try { readDb(); next(); } catch (error) { next(error); }
}

function find(id, stories = readDb()) { return stories.find(story => story.id === id); }
const access = (req, story) => MODE.backend === 'file' && isOwner(req, story) || (story.status === 'shared' && story.visibility === 'public' && story.access !== 'Community only');

if (MODE.backend === 'file' && MODE.authMode === 'legacy') app.get('/api/stories', (_req, res) => res.json(readDb().filter(story => story.status === 'shared' && story.visibility === 'public' && story.access!=='Community only').sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)).map(story => clean(story, false))));
if (MODE.backend === 'file' && MODE.authMode === 'legacy') app.get('/sitemap.xml', (_req, res) => {
  try { return sendSitemap(res, readDb().filter(story => story.status === 'shared' && story.visibility === 'public' && story.access !== 'Community only').map(story => story.id)); }
  catch { return res.status(503).type('text/plain').send('Sitemap is temporarily unavailable.'); }
});
if (MODE.backend === 'file' && MODE.authMode === 'legacy') app.get('/api/mine', (req, res) => {
  const stories = readDb();
  if (!ownerToken(req)) return res.status(400).json({ error: 'A browser owner token is required.' });
  res.json(stories.filter(story => isOwner(req, story)).map(story => clean(story, true)));
});

if (MODE.backend === 'file' && MODE.authMode === 'legacy') app.post('/api/stories', rateLimitWrites, storeGuard, limitPostBody, reserveUploadSpace, upload.fields([{name:'audio',maxCount:1},{name:'images',maxCount:6}]), async (req, res, next) => {
  try {
    const token = ownerToken(req);
    if (!token) return res.status(400).json({ error: 'A browser owner token is required.' });
    const body = req.body || {};
    if(body.requestedVisibility!==undefined&&!['private','public'].includes(body.requestedVisibility))return res.status(400).json({error:'Choose a valid audience.'});
    const audioFile=req.files?.audio?.[0];const imageFiles=req.files?.images||[];
    const metadataError=validatePostMetadata(body);if(metadataError)return res.status(400).json({error:metadataError});
    let imageMetadata=[];try{imageMetadata=JSON.parse(body.imageMetadata||'[]')}catch{return res.status(400).json({error:'Image details could not be read.'})}
    const imageMetadataError=validateImageMetadata(imageFiles,imageMetadata);if(imageMetadataError)return res.status(400).json({error:imageMetadataError});
    const text = String(body.text || '');
    if (text.length > 12_000) return res.status(413).json({ error: 'Story text is limited to 12,000 characters.' });
    if (String(body.originalLanguage || '').trim().length > 80 || String(body.translation || '').length > 12_000) return res.status(413).json({ error: 'Language or translation is too long.' });
    if (body.objectId !== undefined && body.objectId !== '' && !OBJECT_IDS.includes(body.objectId)) return res.status(400).json({error:'Choose a valid object record.'});
    if (!String(body.originalLanguage || '').trim()) return res.status(400).json({ error: 'Enter the language of the story.' });
    const translationEntryError = validateTranslationEntry({ originalText: text, originalLanguage: body.originalLanguage, translation: body.translation || '', translationLanguage: body.translationLanguage || '' });
    if (translationEntryError) return res.status(400).json({ error: translationEntryError });
    if (body.translationOrigin === 'ai_approved' && !isTranslationApproved(body.translationApproved)) return res.status(400).json({ error: 'Approve the AI translation before saving it.' });

    const all = readDb();
    const ownerHash = hash(token);
    if (all.filter(story => story.ownerHash === ownerHash).length >= MAX_STORIES_PER_OWNER) return res.status(429).json({ error: 'This browser has reached its story limit.' });

    const uploadBytes=(audioFile?.size||0)+imageFiles.reduce((sum,file)=>sum+file.size,0);
    if (uploadBytes > MAX_POST_UPLOAD_BYTES) return res.status(413).json({error:'Post media upload is too large.'});
    if (uploadBytes) {
      const otherReservations = [...uploadReservations.entries()].filter(([id]) => id !== req.uploadReservationId).reduce((sum, [, reservation]) => sum + reservation.amount, 0);
      if (uploadDiskBytes() + otherReservations + uploadBytes > MAX_UPLOAD_BYTES) {
        return res.status(413).json({ error: 'Upload storage limit reached. Remove older recordings before uploading more.' });
      }
    }

    const id = crypto.randomUUID();
    const audioName = audioFile ? `${crypto.randomUUID()}.audio` : '';
    const savedMedia=[];
    if (audioFile) {
      fs.writeFileSync(path.join(UPLOADS,audioName),audioFile.buffer,{flag:'wx'});savedMedia.push(audioName);
      const reservation = uploadReservations.get(req.uploadReservationId);
      if (reservation) reservation.filename = audioName;
    }
    const postMedia=[];
    if(audioFile)postMedia.push({id:crypto.randomUUID(),kind:'audio',storage_key:audioName,alt_text:null,credit:'',licence:normalizePostMetadata(body).licence,width:null,height:null,sha256:crypto.createHash('sha256').update(audioFile.buffer).digest('hex')});
    for(let index=0;index<imageFiles.length;index++){
      let prepared;try{prepared=await validateAndReencodeImage(imageFiles[index].buffer)}catch(error){for(const saved of savedMedia)try{fs.unlinkSync(path.join(UPLOADS,saved))}catch{}return res.status(error.message==='image-too-large'?413:400).json({error:error.message==='image-too-large'?'Image files are limited to 8 MB.':'An uploaded image is not a valid JPEG, PNG or WebP.'})}
      const key=`${crypto.randomUUID()}.webp`;fs.writeFileSync(path.join(UPLOADS,key),prepared.buffer,{flag:'wx'});savedMedia.push(key);postMedia.push({id:crypto.randomUUID(),kind:'image',storage_key:key,alt_text:imageMetadata[index].altText.trim(),credit:imageMetadata[index].credit.trim(),licence:normalizePostMetadata(body).licence,width:prepared.width,height:prepared.height,sha256:prepared.sha256});
    }
    const reservation=uploadReservations.get(req.uploadReservationId);if(reservation)reservation.filenames=savedMedia;
    const post=normalizePostMetadata(body);
    const story = {
      title:post.title,kind:post.kind,section:post.section,trustLabel:post.trust_label,licence:post.licence,region:post.region,people:post.people,tags:post.tags,sources:post.sources,consentConfirmed:post.consent_confirmed,access:post.access,requestedVisibility:body.requestedVisibility||'private',
      id, ownerHash, objectId:body.objectId || null, originalLanguage: String(body.originalLanguage).trim(), text,
      translationLanguage: String(body.translationLanguage || '').trim(), translation: String(body.translation || ''),
      translationOrigin: body.translation ? (body.translationOrigin === 'ai_approved' && isTranslationApproved(body.translationApproved) ? 'ai_approved' : 'storyteller') : 'storyteller',
      translationChecked: false, checkedBy: '', storytellerName: String(body.storytellerName || '').slice(0, 120),
      showName: body.showName === 'true', visibility: 'private', status: 'draft', createdAt: new Date().toISOString(),
      audio: audioName, mime: audioFile?.mimetype || '', audioFingerprint:audioName?crypto.createHash('sha256').update(fs.readFileSync(path.join(UPLOADS,audioName))).digest('hex'):'',postMedia,
    };
    story.versionLog=[makeStoryVersion(story,'Story created')];
    all.push(story);
    try { writeDb(all); }
    catch (error) {
      for(const saved of savedMedia)try{fs.unlinkSync(path.join(UPLOADS,saved))}catch{}
      throw error;
    }
    res.status(201).json(clean(story, true));
  } catch (error) { next(error); }
  finally { releaseUpload(req); }
});

if (MODE.backend === 'file' && MODE.authMode === 'legacy') app.get('/api/stories/:id', (req, res) => {
  const story = find(req.params.id);
  if (!story || !access(req, story)) return res.sendStatus(404);
  res.json(clean(story, isOwner(req, story)));
});

if (MODE.backend === 'file' && MODE.authMode === 'legacy') app.get('/api/posts/:id/media/:key', (req,res)=>{
  const story=find(req.params.id);if(!story||!access(req,story))return res.sendStatus(404);
  const media=(story.postMedia||[]).find(item=>item.kind==='image'&&item.storage_key===req.params.key);if(!media)return res.sendStatus(404);
  const root=path.resolve(UPLOADS);const file=path.resolve(root,media.storage_key);if(!file.startsWith(`${root}${path.sep}`)||!fs.existsSync(file)||!fs.statSync(file).isFile())return res.sendStatus(404);
  res.set('X-Content-Type-Options','nosniff').set('Cache-Control','public, max-age=300').type('image/webp').send(fs.readFileSync(file));
});

if (MODE.backend === 'file' && MODE.authMode === 'legacy') app.put('/api/stories/:id', rateLimitWrites, (req, res) => {
  const all = readDb();
  const story = find(req.params.id, all);
  if (!story) return res.sendStatus(404);
  if (!isOwner(req, story)) return res.sendStatus(403);
  const body = req.body || {};
  const before={...story};
  if(body.openToAnyone!==undefined&&!['yes','not_sure'].includes(body.openToAnyone))return res.status(400).json({error:'Answer whether anyone may read this story.'});
  if(body.openToAnyone==='not_sure'&&(body.visibility==='public'||body.requestedVisibility==='public'))return res.status(400).json({error:'You said you are not sure that anyone may read this. The story stays private until you are.'});
  if(body.requestedVisibility!==undefined){if(!['private','public'].includes(body.requestedVisibility))return res.status(400).json({error:'Choose a valid audience.'});story.requestedVisibility=body.requestedVisibility}
  if (body.text !== undefined) { if (typeof body.text !== 'string' || body.text.length > 12_000) return res.status(413).json({ error: 'Story text is limited to 12,000 characters.' }); story.text = body.text; }
  if (body.translation !== undefined) { if (typeof body.translation !== 'string' || body.translation.length > 12_000) return res.status(413).json({ error: 'Translation is limited to 12,000 characters.' }); story.translation = body.translation; story.translationChecked = false; story.checkedBy = ''; }
  if (body.translation !== undefined || body.translationOrigin !== undefined) {
    if (body.translationOrigin === 'ai_approved' && !isTranslationApproved(body.translationApproved)) return res.status(400).json({ error: 'Approve the AI translation before saving it.' });
    story.translationOrigin = story.translation ? (body.translationOrigin === 'ai_approved' && isTranslationApproved(body.translationApproved) ? 'ai_approved' : 'storyteller') : 'storyteller';
  }
  if (body.translationLanguage !== undefined) story.translationLanguage = String(body.translationLanguage).slice(0, 80);
  if (body.originalLanguage !== undefined) story.originalLanguage = String(body.originalLanguage).slice(0, 80);
  if (['text','translation','translationLanguage','originalLanguage'].some(field => body[field] !== undefined)) {
    const translationEntryError = validateTranslationEntry({ originalText: story.text, originalLanguage: story.originalLanguage, translation: story.translation, translationLanguage: story.translationLanguage });
    if (translationEntryError) return res.status(400).json({ error: translationEntryError });
  }
  if (body.storytellerName !== undefined) story.storytellerName = String(body.storytellerName).slice(0, 120);
  if (body.showName !== undefined) story.showName = !!body.showName;
  if(body.title!==undefined){if(typeof body.title!=='string'||!body.title.trim()||body.title.length>160)return res.status(400).json({error:'Post title must be 1–160 characters.'});story.title=body.title.trim()}
  if(body.access!==undefined){if(!['Public','Community only'].includes(body.access))return res.status(400).json({error:'Choose Public or Community only access.'});story.access=body.access}
  if (body.checkTranslation === true) { const name = String(body.checkedBy || '').trim().slice(0, 120); if (!name || !story.translation) return res.status(400).json({ error: 'Enter the checker name and a translation.' }); story.translationChecked = true; story.checkedBy = name; }
  if (body.visibility !== undefined) { if (!['private', 'public'].includes(body.visibility)) return res.status(400).json({ error: 'Invalid visibility.' }); story.visibility = body.visibility; }
  if (body.approve === true) story.status = 'shared';
  else if (body.approve === false) story.status = 'draft';
  if (body.withdraw === true) { story.status = 'withdrawn'; story.visibility = 'private'; }
  const versionChanges=[];
  if(before.originalLanguage!==story.originalLanguage)versionChanges.push('Original language changed');
  if(before.text!==story.text)versionChanges.push('Original story edited');
  if(before.title!==story.title)versionChanges.push('Post title changed');
  if(before.access!==story.access)versionChanges.push('Post access changed');
  if(before.translationLanguage!==story.translationLanguage)versionChanges.push('Translation language changed');
  if(before.translation!==story.translation)versionChanges.push('Translation edited');
  if(before.translationOrigin!==story.translationOrigin)versionChanges.push(`Translation origin set to ${story.translationOrigin === 'ai_approved' ? 'AI draft approved by the storyteller' : 'written by the storyteller'}`);
  if(before.translationChecked!==story.translationChecked)versionChanges.push('Translation review label changed');
  if(before.storytellerName!==story.storytellerName||before.showName!==story.showName)versionChanges.push('Name display choice changed');
  if(before.visibility!==story.visibility)versionChanges.push(`Visibility changed to ${story.visibility}`);
  if(before.status!==story.status)versionChanges.push(story.status==='shared'?'Approved for sharing':story.status==='withdrawn'?'Story withdrawn':'Saved as draft');
  if(versionChanges.length)story.versionLog=appendStoryVersion(story,versionChanges.join('; '));
  writeDb(all);
  res.json(clean(story, true));
});

if (MODE.backend === 'file' && MODE.authMode === 'legacy') app.get('/api/stories/:id/audio', (req, res) => {
  const story = find(req.params.id);
  if (!story || !story.audio || !access(req, story)) return res.sendStatus(404);
  const uploadRoot = path.resolve(UPLOADS);
  const audioPath = path.resolve(uploadRoot, story.audio);
  if (!audioPath.startsWith(`${uploadRoot}${path.sep}`) || !fs.existsSync(audioPath) || !fs.statSync(audioPath).isFile()) return res.sendStatus(404);
  res.set('Cache-Control', 'no-store');
  res.type(story.mime || 'application/octet-stream');
  res.set('Content-Length', String(fs.statSync(audioPath).size));
  const stream = fs.createReadStream(audioPath);
  stream.on('error', () => { if (!res.headersSent) res.sendStatus(404); else res.destroy(); });
  stream.pipe(res);
});

if (process.env.NODE_ENV === 'production' || process.env.STORY_SERVE_STATIC === '1') {
  const buildDir = path.resolve(process.env.STORY_BRIDGE_BUILD_DIR || path.join(ROOT, 'dist'));
  // Vite file names carry a content hash, so they never change: cache them for a year.
  // Other public files keep a shorter cache; index.html and sw.js are always revalidated.
  app.use(express.static(buildDir, { index: false, setHeaders(res, file) {
    const name = file.split(path.sep).join('/');
    if (/\/assets\/[^/]+-[A-Za-z0-9_-]{8}\.(?:js|css)$/.test(name) || /\/assets\/fonts\/[^/]+-[a-f0-9]{8}\.woff2$/.test(name)) res.set('Cache-Control', 'public, max-age=31536000, immutable');
    else if (/\/assets\/(?:photos|icons|logo|illustrations|social)\//.test(name)) res.set('Cache-Control', 'public, max-age=604800');
    else res.set('Cache-Control', 'no-cache');
  } }));
  // Serve the SPA shell for deep links after static assets have had a chance to match.
  // Reading the shell explicitly avoids sendFile's path resolution treating deep URLs
  // as missing files on the Windows test host.
  const appShell = fs.readFileSync(path.join(buildDir, 'index.html'), 'utf8');
  // The home page's largest image is the first hero photo: let the browser start it with the HTML.
  const africaImages = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/africa-images.json'), 'utf8'));
  const hero = africaImages['za-table-mountain'];
  const heroSet = String(hero?.srcset || '').split(',').map(item => item.trim()).filter(item => /\s(?:640|1280)w$/.test(item)).join(', ');
  const homeShell = hero && heroSet ? appShell.replace('</head>', `<link rel="preload" as="image" href="${hero.src}" imagesrcset="${heroSet}" imagesizes="100vw" fetchpriority="high" /></head>`) : appShell;
  // Every page gets its own title, description, preview image, canonical link and JSON-LD;
  // unknown addresses answer HTTP 404 (the app shows its branded "Page not found").
  const sendPage = (req, res, shell) => {
    const { status, meta } = metaForPath(req.path, { findPost: id => publicSnapshot.find(id), images: africaImages });
    res.status(status).set('Cache-Control', 'no-cache').type('html').send(renderShell(shell, meta));
  };
  app.get('/', (req, res) => sendPage(req, res, homeShell));
  app.get(/.*/, (req, res) => sendPage(req, res, appShell));
}

export function safeErrorHandler(error, req, res, _next) {
  releaseUpload(req);
  if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'Each image is limited to 8 MB and audio to 10 MB.' });
  if (error?.code === 'INVALID_AUDIO') return res.status(400).json({ error: 'Choose a supported audio file.' });
  if (error?.code === 'INVALID_MEDIA') return res.status(400).json({ error: 'Choose JPEG, PNG, WebP images or supported audio.' });
  if (error instanceof StoreError) {
    console.error(`Story Bridge story store unavailable (STORE_UNAVAILABLE, ${error.reason}).`);
    return res.status(500).json({ error: 'Story data is unavailable. No changes were saved.' });
  }
  if (error?.code === 'UPLOAD_STORAGE') return res.status(500).json({ error: 'Upload storage is unavailable.' });
  if (error?.type === 'entity.parse.failed' || error?.status === 400) return res.status(400).json({ error: 'The request could not be read.' });
  // Never log request bodies, URL parameters, owner tokens, story content, or raw error messages.
  const safeCode = typeof error?.code === 'string' && /^[A-Z0-9_]+$/.test(error.code) ? error.code : 'UNEXPECTED';
  console.error(`Story Bridge request failed (${req.method}, ${Number.isInteger(error?.status) ? error.status : 'unexpected'}, ${safeCode}, request ${req.id || 'unknown'}).`);
  res.status(500).json(req.id ? { error: `The request could not be completed. Reference: ${req.id}.`, requestId: req.id } : { error: 'The request could not be completed.' });
}
app.use(safeErrorHandler);

export default app;
if (process.env.NODE_ENV !== 'test' && process.env.STORY_NO_LISTEN !== '1') {
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT || 3000);
  app.listen(port, host, () => console.log(`Story Bridge API listening at http://${host}:${port} (${MODE.backend}/${MODE.authMode})`));
}
