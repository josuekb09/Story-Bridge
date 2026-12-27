import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { supabaseTables } from './tables.js';
import { createCircuitBreaker, createTimedFetch, PROBE_HEADER } from './resilience.js';

function stablePostReportId(reporterId,postId){
  const hex=crypto.createHash('sha256').update(`story-bridge\0post-report\0${reporterId}\0${postId}`).digest('hex').slice(0,32).split('');
  hex[12]='5';hex[16]=((parseInt(hex[16],16)&3)|8).toString(16);
  const value=hex.join('');return `${value.slice(0,8)}-${value.slice(8,12)}-${value.slice(12,16)}-${value.slice(16,20)}-${value.slice(20)}`;
}

// All methods are async so the route layer does not depend on a particular storage engine.
// Every request goes through a timed fetch with a circuit breaker (server/resilience.js), so an
// unreachable or paused project fails in about 3 s once and then instantly, never in 7–11 s.
export function createSupabaseStore(config, client, { breaker = createCircuitBreaker(), fetchImpl = globalThis.fetch } = {}) {
  const timedFetch = createTimedFetch({ fetchImpl, breaker });
  client ||= createClient(config.url, config.secretKey, { auth: { autoRefreshToken: false, persistSession: false }, global: { fetch: timedFetch }, db: { retry: false } });
  const fail = (error) => { if (error) throw new Error('storage-unavailable', { cause:error }); };
  // The Nebius tables come from a migration the owner applies by hand. Until then PostgREST answers
  // with one of these codes, and the caller gets "nothing saved" instead of an error.
  const notMigrated = error => ['42P01', 'PGRST205'].includes(error?.code);
  const orMissing = (result, missing) => { if (notMigrated(result.error)) return missing; fail(result.error); return result.data; };
  const storageHeaders = extra => ({ apikey: config.secretKey, authorization: `Bearer ${config.secretKey}`, ...extra });
  let authUserMetadataCache = new Map(), authUserMetadataCacheUntil = 0, authUserMetadataLoad = null;
  async function allAuthUserMetadata() {
    if (authUserMetadataCacheUntil > Date.now()) return authUserMetadataCache;
    if (!authUserMetadataLoad) authUserMetadataLoad = (async () => {
      const names = new Map(); let page = 1, userCount = 0; const perPage = 1000;
      while (true) {
        const { data, error } = await client.auth.admin.listUsers({ page, perPage }); fail(error);
        const users = data?.users || [];
        userCount += users.length;
        for (const user of users) {
          const metadata = user.user_metadata || {};
          const fullName = typeof metadata.full_name === 'string' ? metadata.full_name.trim().slice(0, 120) : '';
          const name = typeof metadata.name === 'string' ? metadata.name.trim().slice(0, 120) : '';
          if (fullName || name) names.set(user.id, { full_name: fullName, name });
        }
        if (users.length < perPage || data?.total != null && userCount >= data.total) break;
        page++;
      }
      return names;
    })();
    try {
      authUserMetadataCache = await authUserMetadataLoad;
      authUserMetadataCacheUntil = Date.now() + 60_000;
      return authUserMetadataCache;
    } finally { authUserMetadataLoad = null; }
  }
  return {
    breaker,
    tables: supabaseTables(client),
    // When this account was made, or null.
    async accountSince(userId) { const { data, error } = await client.auth.admin.getUserById(userId); if (error?.status === 404) return null; fail(error); return data?.user?.created_at || null; },
    // The address to write to, only when the person has confirmed it. Never sent to a browser.
    async contactEmail(userId) { const { data, error } = await client.auth.admin.getUserById(userId); if (error?.status === 404) return ''; fail(error); return data?.user?.email_confirmed_at ? data.user.email || '' : ''; },
    // Quick, secret-free check used by /api/health. Probes bypass the open circuit so a
    // recovered project is noticed straight away.
    // Analytics counts. Returns false / null when the analytics migration is not applied yet,
    // so the caller keeps counts in memory instead of failing.
    async trackAnalytics(rows) {
      const { error } = await client.rpc('story_bridge_track_analytics', { p_rows: rows });
      return !error;
    },
    async analyticsSince(day) {
      const { data, error } = await client.from('analytics_daily').select('day,event,source,path,count').gte('day', day).limit(5000);
      return error ? null : data || [];
    },
    async health() {
      const probe = { [PROBE_HEADER]: '1' };
      const check = async run => { try { await run(); return 'ok'; } catch { return 'down'; } };
      const [db, storage] = await Promise.all([
        check(async () => { const response = await timedFetch(`${config.url}/rest/v1/stories?select=id&limit=1`, { headers: { ...storageHeaders(), ...probe } }); if (!response.ok) throw new Error('db'); await response.arrayBuffer(); }),
        check(async () => { const response = await timedFetch(`${config.url}/storage/v1/bucket/${encodeURIComponent(config.bucket)}`, { headers: { ...storageHeaders(), ...probe } }); if (!response.ok) throw new Error('storage'); await response.arrayBuffer(); }),
      ]);
      return { db, storage };
    },
    async listPublic() { const { data, error } = await client.from('stories').select('*').eq('status', 'shared').eq('visibility', 'public'); fail(error); return data; },
    async listMine(userId) { const { data, error } = await client.from('stories').select('*').eq('owner_user_id', userId); fail(error); return data; },
    async listPending() { const { data, error } = await client.from('stories').select('*').eq('moderation_status','pending_review'); fail(error); return data || []; },
    // Only what the access rule needs, for a page of stories.
    async listAccess(ids) {
      const rows = [];
      for (let at = 0; at < ids.length; at += 100) { const { data, error } = await client.from('stories').select('id,owner_user_id,status,visibility,moderation_status,access,object_id,title').in('id', ids.slice(at, at + 100)); fail(error); rows.push(...data || []); }
      return rows;
    },
    // Reactions. Each answers null or false when the table does not exist. One query covers a page of
    // stories; more are needed only past 1,000 reactions, the most PostgREST returns at once.
    async listReactions(storyIds) {
      const rows = [];
      for (let from = 0; ; from += 1000) {
        const page = orMissing(await client.from('reactions').select('post_id,user_id,kind').in('post_id', storyIds).order('post_id').order('user_id').order('kind').range(from, from + 999), null);
        if (page === null) return null;
        rows.push(...page);
        if (page.length < 1000) return rows;
      }
    },
    // One that exists stays as it is: an anonymous reaction never becomes a named one.
    async addReaction(storyId, userId, kind, named = false) { return orMissing(await client.from('reactions').upsert({ post_id: storyId, user_id: userId, kind, ...(named ? { named: true } : {}) }, { onConflict: 'post_id,user_id,kind', ignoreDuplicates: true }).select('kind'), null) !== null; },
    async removeReaction(storyId, userId, kind) { return orMissing(await client.from('reactions').delete().eq('post_id', storyId).eq('user_id', userId).eq('kind', kind).select('kind'), null) !== null; },
    async get(id) { const { data, error } = await client.from('stories').select('*').eq('id', id).maybeSingle(); fail(error); return data; },
    async create(record) { const { data, error } = await client.from('stories').insert(record).select('*').single(); fail(error); return data; },
    async listObjectAccess() { const { data, error } = await client.from('object_records').select('id,access'); fail(error); return data || []; },
    async setObjectAccess(id, access) { const { data, error } = await client.from('object_records').upsert({ id, access, updated_at:new Date().toISOString() }, { onConflict:'id' }).select('id,access').single(); fail(error); return data; },
    async update(id, userId, changes) { const { data, error } = await client.from('stories').update(changes).eq('id', id).eq('owner_user_id', userId).select('*').maybeSingle(); fail(error); return data; },
    async updateAdminStory(id,changes) { const {data,error}=await client.from('stories').update(changes).eq('id',id).select('*').maybeSingle();fail(error);return data; },
    async approvePending(id,changes) { const {data,error}=await client.from('stories').update(changes).eq('id',id).eq('moderation_status','pending_review').select('*').maybeSingle();fail(error);return data; },
    async claim(id, ownerHash, userId) {
      const { data, error } = await client.from('stories').update({ owner_user_id: userId, owner_hash: null }).eq('id', id).is('owner_user_id', null).eq('owner_hash', ownerHash).select('id');
      fail(error); return Array.isArray(data) && data.length === 1;
    },
    async claimLegacy(ownerHash, userId) {
      const { data, error } = await client.from('stories').update({ owner_user_id: userId, owner_hash: null }).is('owner_user_id', null).eq('owner_hash', ownerHash).select('id');
      fail(error); return data?.length || 0;
    },
    async countMine(userId) { const { count, error } = await client.from('stories').select('id', { count:'exact', head:true }).eq('owner_user_id',userId); fail(error); return count || 0; },
    async getAudio(id) { const { data, error } = await client.storage.from(config.bucket).download(id); fail(error); return data; },
    async audioResponse(id) {
      const response = await timedFetch(`${config.url}/storage/v1/object/${encodeURIComponent(config.bucket)}/${encodeURIComponent(id)}`, { headers: storageHeaders() });
      if (!response.ok || !response.body) throw new Error('storage-unavailable');
      return response;
    },
    async putAudio(id, file, contentType = 'application/octet-stream') { const { error } = await client.storage.from(config.bucket).upload(id, file, { upsert: false, contentType }); fail(error); },
    async removeAudio(id) { const { error } = await client.storage.from(config.bucket).remove([id]); fail(error); },
    async putPostImage(key,buffer) { const {error}=await client.storage.from(config.bucket).upload(`posts/${key}.webp`,buffer,{upsert:false,contentType:'image/webp'});fail(error); },
    async createPostMedia(rows) { const {data,error}=await client.from('post_media').insert(rows).select('*');fail(error);return data||[]; },
    // One query for a whole feed page instead of one per post.
    async listPostMediaForPosts(postIds) {
      const ids=[...new Set(postIds)].filter(Boolean);const rows=[];
      for(let index=0;index<ids.length;index+=100){const {data,error}=await client.from('post_media').select('*').in('post_id',ids.slice(index,index+100)).eq('kind','image').order('created_at');fail(error);rows.push(...(data||[]));}
      return rows;
    },
    async listPostMedia(postId) { const {data,error}=await client.from('post_media').select('*').eq('post_id',postId).eq('kind','image').order('created_at');fail(error);return data||[]; },
    async getPostImage(key) { const response=await timedFetch(`${config.url}/storage/v1/object/${encodeURIComponent(config.bucket)}/posts/${encodeURIComponent(key)}.webp`,{headers:storageHeaders()});if(!response.ok)throw new Error('storage-unavailable');return{buffer:Buffer.from(await response.arrayBuffer()),mime:'image/webp'}; },
    async audioUsage() {
      let offset = 0, total = 0;
      while (true) {
        const { data, error } = await client.storage.from(config.bucket).list('', { limit: 1000, offset }); fail(error);
        total += (data || []).reduce((sum, item) => sum + (item.metadata?.size || 0), 0);
        if (!data || data.length < 1000) return total;
        offset += data.length;
      }
    },
    async profile(userId) { const { data, error } = await client.from('profiles').select('*').eq('user_id', userId).maybeSingle(); fail(error); return data; },
    async profilesByUserIds(userIds) { if(!userIds.length)return[];const {data,error}=await client.from('profiles').select('user_id,display_name,avatar_key').in('user_id',userIds);fail(error);return data||[]; },
    async authUserMetadataByUserIds(userIds) { if(!userIds.length||!client.auth?.admin?.listUsers)return new Map();const all=await allAuthUserMetadata();return new Map(userIds.filter(id=>all.has(id)).map(id=>[id,all.get(id)])); },
    async listOpenPostReports() { const {data,error}=await client.from('reports').select('id,target_id,reason,details,created_at').eq('target_type','post').eq('status','open').order('created_at',{ascending:false});fail(error);return data||[]; },
    async createPostReport(record) {
      const id=stablePostReportId(record.reporter_id,record.target_id);
      const {data:existing,error:lookupError}=await client.from('reports').select('id,status').eq('id',id).maybeSingle();fail(lookupError);
      if(existing?.status==='open')return{created:false,report:existing};
      if(existing){
        const {data:reopened,error}=await client.from('reports').update({reason:record.reason,details:record.details,status:'open',created_at:new Date().toISOString()}).eq('id',id).eq('status',existing.status).select('id').maybeSingle();fail(error);
        if(reopened)return{created:true,report:reopened};
        const {data:latest,error:latestError}=await client.from('reports').select('id,status').eq('id',id).maybeSingle();fail(latestError);
        if(latest?.status==='open')return{created:false,report:latest};
      }
      const {data,error}=await client.from('reports').upsert({...record,id},{onConflict:'id',ignoreDuplicates:true}).select('id').maybeSingle();fail(error);
      return data?{created:true,report:data}:{created:false,report:{id}};
    },
    async dismissReport(id) { const {data,error}=await client.from('reports').update({status:'dismissed'}).eq('id',id).eq('status','open').select('id').maybeSingle();fail(error);return !!data; },
    async actionReportsForPost(postId) { const {data,error}=await client.from('reports').update({status:'actioned'}).eq('target_type','post').eq('target_id',postId).eq('status','open').select('id');fail(error);return data?.length||0; },
    async adminStats() {
      let accounts=0,page=1;const perPage=1000;
      while(true){const {data,error}=await client.auth.admin.listUsers({page,perPage});fail(error);const users=data?.users||[];accounts+=users.length;if(users.length<perPage||data?.total!=null&&accounts>=data.total)break;page++;}
      const [profiles,posts,pending,reports]=await Promise.all([
        client.from('profiles').select('user_id',{count:'exact',head:true}).not('display_name','is',null).neq('display_name',''),
        client.from('stories').select('id',{count:'exact',head:true}).eq('status','shared').eq('visibility','public'),
        client.from('stories').select('id',{count:'exact',head:true}).eq('first_post',true).eq('moderation_status','pending_review'),
        client.from('reports').select('id',{count:'exact',head:true}).eq('status','open'),
      ]);
      for(const result of [profiles,posts,pending,reports])fail(result.error);
      return{accounts,profilesCompleted:profiles.count||0,publicPosts:posts.count||0,pendingFirstPosts:pending.count||0,openReports:reports.count||0};
    },
    async saveProfile(userId, profile) { const { data, error } = await client.from('profiles').upsert({ user_id: userId, ...profile }, { onConflict: 'user_id' }).select('*').single(); fail(error); return data; },
    async putProfileAvatar(key, buffer) { const { error }=await client.storage.from(config.bucket).upload(`profiles/${key}.webp`,buffer,{upsert:false,contentType:'image/webp'});fail(error);return{key,mime:'image/webp'}; },
    async getProfileAvatar(key) { const {data,error}=await client.storage.from(config.bucket).download(`profiles/${key}.webp`);fail(error);return{buffer:Buffer.from(await data.arrayBuffer()),mime:'image/webp'}; },
    async removeProfileAvatar(key) { const {error}=await client.storage.from(config.bucket).remove([`profiles/${key}.webp`]);fail(error); },
    // --- Nebius tables (supabase/migrations/202701100001_nebius.sql) ---
    async getStoryTranslation(storyId, field, target) { return orMissing(await client.from('story_translations').select('*').eq('story_id', storyId).eq('field', field).eq('target', target).maybeSingle(), null); },
    // The save methods return false when the table is not there yet.
    async saveStoryTranslation(row) { return orMissing(await client.from('story_translations').upsert({ ...row, created_at: new Date().toISOString() }, { onConflict: 'story_id,field,target' }).select('story_id'), null) !== null; },
    async listKeeps(storyIds) {
      const ids = [...new Set(storyIds)].filter(Boolean), rows = [];
      for (let index = 0; index < ids.length; index += 100) rows.push(...(orMissing(await client.from('story_keeps').select('story_id,term,kind,note,sort').in('story_id', ids.slice(index, index + 100)).order('sort'), []) || []));
      return rows;
    },
    // Saves the new list first and removes old words after, so a failure half way never loses a note.
    async replaceKeeps(storyId, keeps) {
      const existing = orMissing(await client.from('story_keeps').select('id,term').eq('story_id', storyId), null);
      if (existing === null) return false;
      if (keeps.length) fail((await client.from('story_keeps').upsert(keeps.map((keep, sort) => ({ story_id: storyId, term: keep.term, kind: keep.kind, note: keep.note, sort })), { onConflict: 'story_id,term' })).error);
      const wanted = new Set(keeps.map(keep => keep.term)), gone = existing.filter(row => !wanted.has(row.term)).map(row => row.id);
      if (gone.length) fail((await client.from('story_keeps').delete().in('id', gone)).error);
      return true;
    },
    // PostgREST answers at most 1,000 rows a page, and vectors are large, so read in pages.
    async listEmbeddings() {
      const rows = [], size = 100;
      for (let from = 0; ; from += size) {
        const page = orMissing(await client.from('story_embeddings').select('story_id,model,source_hash,vector,gist').order('story_id').range(from, from + size - 1), null);
        if (page === null) return null;
        rows.push(...page);
        if (page.length < size) return rows;
      }
    },
    async saveEmbedding(row) { return orMissing(await client.from('story_embeddings').upsert({ ...row, created_at: new Date().toISOString() }, { onConflict: 'story_id' }).select('story_id'), null) !== null; },
    async getBridge(fromId) { return orMissing(await client.from('story_bridges').select('*').eq('from_id', fromId).maybeSingle(), null); },
    // Never writes "hidden", so rebuilding a bridge cannot undo an administrator's choice.
    async saveBridge(row) { const { hidden: _hidden, ...rest } = row; return orMissing(await client.from('story_bridges').upsert({ ...rest, created_at: new Date().toISOString() }, { onConflict: 'from_id' }).select('from_id'), null) !== null; },
    async setBridgeHidden(fromId, hidden) { return (orMissing(await client.from('story_bridges').update({ hidden }).eq('from_id', fromId).select('from_id'), []) || []).length === 1; },
    // Permanently removes one story owned by userId: its audio, its post images (files and
    // rows) and the story row. Returns false if the story is not the user's.
    async deleteStory(id, userId) {
      const { data: row, error } = await client.from('stories').select('id,audio_key').eq('id', id).eq('owner_user_id', userId).maybeSingle(); fail(error);
      if (!row) return false;
      const { data: media, error: mediaError } = await client.from('post_media').select('storage_key,sha256').eq('post_id', id); fail(mediaError);
      const files = [...(row.audio_key ? [row.audio_key] : []), ...(media || []).flatMap(item => [`posts/${item.storage_key}.webp`, ...(item.sha256 ? [`posts/${item.sha256}-${item.storage_key}-640-v1.webp`,`posts/${item.sha256}-${item.storage_key}-1280-v1.webp`] : [])])];
      if (files.length) { const { error: storageError } = await client.storage.from(config.bucket).remove(files); fail(storageError); }
      const { error: deleteError } = await client.from('stories').delete().eq('id', id).eq('owner_user_id', userId); fail(deleteError);
      return true;
    },
    async deleteAccount(userId) { const {data,error:listError}=await client.from('stories').select('id,audio_key').eq('owner_user_id',userId);fail(listError);orMissing(await client.from('reactions').delete().eq('user_id',userId),null);for(const row of data||[])if(row.audio_key)await client.storage.from(config.bucket).remove([row.audio_key]);const storyIds=(data||[]).map(row=>row.id).filter(Boolean);if(storyIds.length){const {data:media,error:mediaError}=await client.from('post_media').select('storage_key,sha256').in('post_id',storyIds);fail(mediaError);const images=(media||[]).flatMap(item=>[`posts/${item.storage_key}.webp`,...(item.sha256?[`posts/${item.sha256}-${item.storage_key}-640-v1.webp`,`posts/${item.sha256}-${item.storage_key}-1280-v1.webp`]:[])]);if(images.length){const {error:imageError}=await client.storage.from(config.bucket).remove(images);fail(imageError);}}const {error:storyError}=await client.from('stories').delete().eq('owner_user_id',userId);fail(storyError);const profile=await this.profile(userId);if(profile?.avatar_key)await this.removeProfileAvatar(profile.avatar_key);const {error:profileError}=await client.from('profiles').delete().eq('user_id',userId);fail(profileError);const {error:authError}=await client.auth.admin.deleteUser(userId);fail(authError);return true; },
  };
}
