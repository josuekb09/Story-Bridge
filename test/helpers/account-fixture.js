// Shared synthetic fixtures for account API tests. No network, no real keys.
import crypto from 'node:crypto';
import express from 'express';
import { createTokenVerifier, signTestToken } from '../../server/auth.js';
import { mountAccountRoutes } from '../../server/account-routes.js';

const pair = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = pair.publicKey.export({ format:'jwk' }); jwk.kid = 'local-test-key'; jwk.alg = 'RS256';
export const config = { backend:'supabase', authMode:'account', account:true, url:'https://story-bridge-test.supabase.co', publishableKey:'sb_publishable_fake_local_test_key_123456', secretKey:'sb_secret_fake_local_test_key_123456', bucket:'story-bridge-audio', google:false, email:false, jwks:JSON.stringify({keys:[jwk]}) };
const baseClaims = (sub, extra={}) => ({ sub, iss:`${config.url}/auth/v1`, aud:'authenticated', exp:Math.floor(Date.now()/1000)+3600, email:`${sub}@example.test`, ...extra });
export const token = (sub, extra) => signTestToken(baseClaims(sub, extra), pair.privateKey);
export const auth = user => ({authorization:`Bearer ${token(user)}`});
export const storyRow = (id,owner,status='draft',visibility='private',audio_key=null) => ({id,owner_user_id:owner,owner_hash:null,original_language:'Synthetic',text:'Synthetic story',translation_language:'',translation:'',translation_checked:false,checked_by:'',storyteller_name:'Private name',show_name:false,visibility,status,created_at:new Date().toISOString(),audio_key});

export function fixtureStore() {
  const rows = new Map(); const profiles = new Map();const authMetadata = new Map();const reports=new Map();const media=[];const images=new Map();const avatars=new Map(); let lock = Promise.resolve();
  const store = {
    rows,
    authMetadata,
    reports,
    images,
    publicListCalls: 0,
    profileBatchCalls: 0,
    async listPublic() { this.publicListCalls++;return [...rows.values()].filter(row => row.status==='shared' && row.visibility==='public'); },
    async listMine(userId) { return [...rows.values()].filter(row => row.owner_user_id===userId); },
    async listPending() { return [...rows.values()].filter(row=>row.moderation_status==='pending_review'); },
    async get(id) { return rows.get(id) || null; },
    async create(row) { const saved={id:crypto.randomUUID(),created_at:new Date().toISOString(),...row};rows.set(saved.id,saved);return saved; },
    async update(id,userId,changes) { const row=rows.get(id);if(!row||row.owner_user_id!==userId)return null;Object.assign(row,changes);return row; },
    async updateAdminStory(id,changes) { const row=rows.get(id);if(!row)return null;Object.assign(row,changes);return row; },
    async listOpenPostReports() { return [...reports.values()].filter(row=>row.target_type==='post'&&row.status==='open').sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at)); },
    async createPostReport(record) { const existing=[...reports.values()].find(row=>row.reporter_id===record.reporter_id&&row.target_type==='post'&&row.target_id===record.target_id&&row.status==='open');if(existing)return{created:false,report:existing};const report={id:crypto.randomUUID(),created_at:new Date().toISOString(),...record};reports.set(report.id,report);return{created:true,report}; },
    async dismissReport(id) { const report=reports.get(id);if(!report||report.status!=='open')return false;report.status='dismissed';return true; },
    async actionReportsForPost(postId) { let changed=0;for(const report of reports.values())if(report.target_type==='post'&&report.target_id===postId&&report.status==='open'){report.status='actioned';changed++;}return changed; },
    async adminStats() { return{accounts:profiles.size,profilesCompleted:[...profiles.values()].filter(row=>row.display_name?.trim()).length,publicPosts:[...rows.values()].filter(row=>row.status==='shared'&&row.visibility==='public').length,pendingFirstPosts:[...rows.values()].filter(row=>row.first_post&&row.moderation_status==='pending_review').length,openReports:[...reports.values()].filter(row=>row.status==='open').length}; },
    async countMine(userId) { return [...rows.values()].filter(row=>row.owner_user_id===userId).length; },
    async putPostImage(key,buffer){images.set(key,buffer);},async createPostMedia(list){media.push(...list);return list;},async listPostMedia(id){return media.filter(item=>item.post_id===id);},async getPostImage(key){const buffer=images.get(key);if(!buffer)throw new Error('missing-image');return{buffer,mime:'image/webp'};},
    async claimLegacy(ownerHash,userId) {
      let release; const prior=lock;lock=new Promise(resolve=>release=resolve);await prior;
      try { const matches=[...rows.values()].filter(row=>row.owner_user_id===null&&row.owner_hash===ownerHash);for(const row of matches){row.owner_user_id=userId;row.owner_hash=null;}return matches.length; }
      finally { release(); }
    },
    async claim(id,ownerHash,userId) { const row=rows.get(id);if(!row||row.owner_user_id!==null||row.owner_hash!==ownerHash)return false;row.owner_user_id=userId;row.owner_hash=null;return true; },
    async profile(id) { return profiles.get(id)||null; },
    async profilesByUserIds(ids) { this.profileBatchCalls++;const wanted=new Set(ids);return [...profiles.values()].filter(profile=>wanted.has(profile.user_id)); },
    async authUserMetadataByUserIds(ids) { return new Map(ids.filter(id=>authMetadata.has(id)).map(id=>[id,authMetadata.get(id)])); },
    async saveProfile(id,profile) { const result={user_id:id,...(profiles.get(id)||{}),...profile};profiles.set(id,result);return result; },
    async putProfileAvatar(key,buffer){avatars.set(key,buffer);},async getProfileAvatar(key){return{buffer:avatars.get(key),mime:'image/webp'};},async removeProfileAvatar(key){avatars.delete(key);},
    async putAudio() {}, async removeAudio() {}, async audioUsage(){return 0;}, async audioResponse(){return new Response(new Uint8Array([1,2,3]),{headers:{'content-type':'audio/webm'}});},
  };
  return store;
}

export async function serverFor(store=fixtureStore(),options={}) {
  const app=express();app.use(express.json());mountAccountRoutes(app,config,{store,verify:createTokenVerifier(config),objectAdminId:options.objectAdminId||'',...(options.routeOptions||{})});app.use((_req,res)=>res.status(503).end());
  const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  return {base:`http://127.0.0.1:${server.address().port}`,server,store};
}
