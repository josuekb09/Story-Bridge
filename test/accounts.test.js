import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import express from 'express';
import sharp from 'sharp';
import { parseAccountConfig, createTokenVerifier, signTestToken } from '../server/auth.js';
import { mountAccountRoutes } from '../server/account-routes.js';
import { createFileAccountStore } from '../server/file-account-store.js';
import { createSupabaseStore } from '../server/supabase-store.js';
import { contentSecurityPolicy } from '../server/csp.js';
import { notifyAdmin, scheduleAdminNotification } from '../server/admin-notify.js';
import { OBJECT_IDS } from '../src/object-records.js';

const pair = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = pair.publicKey.export({ format:'jwk' }); jwk.kid = 'local-test-key'; jwk.alg = 'RS256';
const config = { backend:'supabase', authMode:'account', account:true, url:'https://story-bridge-test.supabase.co', publishableKey:'sb_publishable_fake_local_test_key_123456', secretKey:'sb_secret_fake_local_test_key_123456', bucket:'story-bridge-audio', google:false, email:false, jwks:JSON.stringify({keys:[jwk]}) };
const baseClaims = (sub, extra={}) => ({ sub, iss:`${config.url}/auth/v1`, aud:'authenticated', exp:Math.floor(Date.now()/1000)+3600, email:`${sub}@example.test`, ...extra });
const token = (sub, extra) => signTestToken(baseClaims(sub, extra), pair.privateKey);
const hash = value => crypto.createHash('sha256').update(value).digest('hex');

function fixtureStore() {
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
async function serverFor(store=fixtureStore(),draftTranslation=async()=> 'Synthetic mock translation',options={}) {
  const app=express();app.use(express.json());mountAccountRoutes(app,config,{store,verify:createTokenVerifier(config),draftTranslation,objectAdminId:options.objectAdminId||'',...(options.routeOptions||{})});app.use((_req,res)=>res.status(503).end());
  const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  return {base:`http://127.0.0.1:${server.address().port}`,server,store};
}
const auth = user => ({authorization:`Bearer ${token(user)}`});
const storyRow = (id,owner,status='draft',visibility='private',audio_key=null) => ({id,owner_user_id:owner,owner_hash:null,original_language:'Synthetic',text:'Synthetic story',translation_language:'',translation:'',translation_checked:false,checked_by:'',storyteller_name:'Private name',show_name:false,visibility,status,created_at:new Date().toISOString(),audio_key});

test('account sitemap includes public stories and omits private or community-only stories',async t=>{
  const store=fixtureStore();
  store.rows.set('public-sitemap', {...storyRow('public-sitemap','reader','shared','public'),access:'Public'});
  store.rows.set('private-sitemap', {...storyRow('private-sitemap','reader','draft','private'),access:'Public'});
  store.rows.set('community-sitemap', {...storyRow('community-sitemap','reader','shared','public'),access:'Community only'});
  store.listObjectAccess=async()=>[{id:OBJECT_IDS[0],access:'Community only'}];
  const {base,server}=await serverFor(store);t.after(()=>new Promise(resolve=>server.close(resolve)));
  const response=await fetch(`${base}/sitemap.xml`);const xml=await response.text();
  assert.equal(response.status,200);assert.match(response.headers.get('cache-control')||'',/max-age=3600/);
  assert.ok(xml.includes('https://story-bridge.onrender.com/guidelines'));
  assert.ok(xml.includes('/stories/public-sitemap'));assert.ok(!xml.includes('/stories/private-sitemap'));assert.ok(!xml.includes('/stories/community-sitemap'));
});

test('account config fails closed and production never silently selects file storage', () => {
  assert.throws(()=>parseAccountConfig({STORY_BACKEND:'supabase',STORY_AUTH_MODE:'account',NODE_ENV:'production'}),/Supabase/);
  assert.throws(()=>parseAccountConfig({STORY_BACKEND:'file',STORY_AUTH_MODE:'legacy',NODE_ENV:'production'}),/local development/);
  const valid=parseAccountConfig({STORY_BACKEND:'supabase',STORY_AUTH_MODE:'account',NODE_ENV:'production',SUPABASE_URL:config.url,SUPABASE_PUBLISHABLE_KEY:config.publishableKey,SUPABASE_SECRET_KEY:config.secretKey,SUPABASE_BUCKET:config.bucket,STORY_EMAIL_CODE_SIGN_IN:'true'});
  assert.equal(valid.backend,'supabase');assert.equal(valid.account,true);assert.equal(valid.email,true);
  assert.equal(parseAccountConfig({STORY_BACKEND:'supabase',STORY_AUTH_MODE:'account',NODE_ENV:'test',SUPABASE_URL:config.url,SUPABASE_PUBLISHABLE_KEY:config.publishableKey,SUPABASE_SECRET_KEY:config.secretKey,SUPABASE_BUCKET:config.bucket,STORY_GOOGLE_SIGN_IN:'true'}).google,true);
  assert.throws(()=>parseAccountConfig({STORY_BACKEND:'file',STORY_AUTH_MODE:'account',NODE_ENV:'development'}),/Supabase URL/);
  assert.throws(()=>parseAccountConfig({STORY_BACKEND:'supabase',STORY_AUTH_MODE:'account',NODE_ENV:'test',STORY_TEST_JWKS:'{'}),/key set is invalid/);
  const child=spawnSync(process.execPath,['-e',"import('./server/index.js')"],{cwd:process.cwd(),encoding:'utf8',env:{...process.env,NODE_ENV:'production',STORY_BACKEND:'supabase',STORY_AUTH_MODE:'account',SUPABASE_URL:'',SUPABASE_PUBLISHABLE_KEY:'',SUPABASE_SECRET_KEY:'',STORY_NO_LISTEN:'1'}});
  assert.notEqual(child.status,0);assert.match(child.stderr,/Supabase/);
});

test('local environment loader reads placeholders and preserves process overrides', async()=>{
  fs.mkdirSync(path.join(process.cwd(),'_tmp'),{recursive:true}); // a fresh checkout has no such folder
  const folder=fs.mkdtempSync(path.join(process.cwd(),'_tmp',`env-loader-${process.pid}-`));
  const file=path.join(folder,'fixture.env');fs.writeFileSync(file,'STORY_TEST_LOADER_A="synthetic-value"\nSTORY_TEST_LOADER_B=from-file\n');
  const priorSkip=process.env.STORY_SKIP_DOTENV;process.env.STORY_SKIP_DOTENV='1';
  const {loadLocalEnv}=await import(`../server/env.js?loader-test=${Date.now()}`);
  const priorA=process.env.STORY_TEST_LOADER_A,priorB=process.env.STORY_TEST_LOADER_B;
  try { process.env.STORY_TEST_LOADER_A='process-value';delete process.env.STORY_TEST_LOADER_B;loadLocalEnv(file);assert.equal(process.env.STORY_TEST_LOADER_A,'process-value');assert.equal(process.env.STORY_TEST_LOADER_B,'from-file'); }
  finally { for(const [key,value] of [['STORY_TEST_LOADER_A',priorA],['STORY_TEST_LOADER_B',priorB],['STORY_SKIP_DOTENV',priorSkip]]) if(value===undefined)delete process.env[key];else process.env[key]=value; }
});

test('local account file adapter serializes claim checks and writes', async()=>{
  fs.mkdirSync(path.join(process.cwd(),'.test-data'),{recursive:true}); // a fresh checkout has no such folder
  const directory=fs.mkdtempSync(path.join(process.cwd(),'.test-data',`account-file-${process.pid}-`));
  const store=createFileAccountStore(directory);const legacy='f'.repeat(64);
  await store.create({owner_user_id:null,owner_hash:legacy,original_language:'Synthetic',text:'Synthetic fixture',translation_language:'',translation:'',translation_checked:false,checked_by:'',storyteller_name:'',show_name:false,visibility:'private',status:'draft',audio_key:null});
  const outcomes=await Promise.all([store.claimLegacy(legacy,'user-a'),store.claimLegacy(legacy,'user-b')]);
  assert.deepEqual(outcomes.sort(),[0,1]);
  const row=(await store.listMine('user-a'))[0] || (await store.listMine('user-b'))[0];
  assert.ok(row);assert.equal(row.owner_hash,null);assert.ok(['user-a','user-b'].includes(row.owner_user_id));
  assert.equal(await store.claimLegacy(legacy,row.owner_user_id),0);
  await store.setObjectAccess('luluwa-mask','Community only');
  assert.equal((await createFileAccountStore(directory).listObjectAccess()).find(item=>item.id==='luluwa-mask').access,'Community only');
});

test('CSP origins are scoped to configured account and Google sign-in',()=>{
  const legacy=contentSecurityPolicy({backend:'file',authMode:'legacy',google:false,url:''});
  assert.ok(!legacy.includes('supabase.co')&&!legacy.includes('accounts.google.com'));
  const account=contentSecurityPolicy({backend:'supabase',authMode:'account',google:false,url:config.url});
  assert.ok(account.includes(config.url));assert.ok(!account.includes('accounts.google.com'));
  const google=contentSecurityPolicy({...config,google:true});assert.ok(google.includes('accounts.google.com'));assert.ok(google.includes('oauth2.googleapis.com'));
});

test('Supabase claim adapter uses one conditional update and migration denies browser table grants',async()=>{
  const calls=[];
  const query={update(value){calls.push(['update',value]);return this;},is(...value){calls.push(['is',...value]);return this;},eq(...value){calls.push(['eq',...value]);return this;},select(value){calls.push(['select',value]);return Promise.resolve({data:[{id:'synthetic'}],error:null});}};
  const client={from(table){calls.push(['from',table]);return query;}};
  const store=createSupabaseStore({...config},client);
  assert.equal(await store.claimLegacy('a'.repeat(64),'user-a'),1);
  assert.deepEqual(calls,[['from','stories'],['update',{owner_user_id:'user-a',owner_hash:null}],['is','owner_user_id',null],['eq','owner_hash','a'.repeat(64)],['select','id']]);
  const sql=readFileSync(path.resolve('supabase/migrations/202611070001_story_bridge_accounts.sql'),'utf8');
  assert.match(sql,/alter table public\.stories enable row level security/i);assert.match(sql,/alter table public\.profiles enable row level security/i);
  assert.match(sql,/revoke all on public\.profiles, public\.stories from anon, authenticated/i);assert.match(sql,/public\s*=\s*false/i);assert.match(sql,/for all to service_role/i);
});

test('Supabase author metadata uses the service client cache and keeps emails out of its result',async()=>{
  let calls=0;
  const client={auth:{admin:{async listUsers(){calls++;return{data:{users:[{id:'user-a',email:'private@example.test',user_metadata:{full_name:'Google Full',name:'Google Name'}},{id:'user-b',email:'other@example.test',user_metadata:{name:'Google Alias'}}],total:2},error:null};}}}};
  const store=createSupabaseStore({...config},client);
  const first=await store.authUserMetadataByUserIds(['user-a','user-b']);
  assert.deepEqual([...first.entries()],[['user-a',{full_name:'Google Full',name:'Google Name'}],['user-b',{full_name:'',name:'Google Alias'}]]);
  assert.equal(JSON.stringify([...first.values()]).includes('@example.test'),false);
  await store.authUserMetadataByUserIds(['user-b']);
  assert.equal(calls,1,'The short-lived process cache avoids another full auth-user listing.');
});

test('verifier checks signature, expiry, issuer and audience using a fake local JWKS', async()=>{
  const verify=createTokenVerifier(config);
  assert.equal((await verify(token('user-a'))).id,'user-a');
  await assert.rejects(verify('unsigned.token.value'));
  await assert.rejects(verify(token('user-a',{exp:1})));
  await assert.rejects(verify(token('user-a',{iss:'https://wrong.example/auth/v1'})));
  await assert.rejects(verify(token('user-a',{aud:'anon'})));
  const broken=createTokenVerifier({...config,jwks:'{}'});await assert.rejects(broken(token('user-a')));
  const malformed=createTokenVerifier({...config,jwks:'{' });await assert.rejects(malformed(token('user-a')),/key-discovery-failed/);
});

test('account isolation covers private, draft, withdrawn and public stories plus audio', async t=>{
  const {base,server,store}=await serverFor();t.after(()=>new Promise(resolve=>server.close(resolve)));
  store.rows.set('b-draft',storyRow('b-draft','user-b','draft','private','audio-b'));
  store.rows.set('b-private',storyRow('b-private','user-b','shared','private'));
  store.rows.set('b-withdrawn',storyRow('b-withdrawn','user-b','withdrawn','private'));
  store.rows.set('b-public',storyRow('b-public','user-b','shared','public'));
  for(const id of ['b-draft','b-private','b-withdrawn']){
    assert.equal((await fetch(`${base}/api/stories/${id}`,{headers:auth('user-a')})).status,404,id);
    for(const body of [{text:'Changed'},{approve:true},{withdraw:true}]) assert.equal((await fetch(`${base}/api/stories/${id}`,{method:'PUT',headers:{...auth('user-a'),'content-type':'application/json'},body:JSON.stringify(body)})).status,404,`${id} ${JSON.stringify(body)}`);
    assert.equal((await fetch(`${base}/api/stories/${id}/audio`,{headers:auth('user-a')})).status,404);
  }
  assert.equal((await fetch(`${base}/api/stories/b-draft`,{headers:{'x-owner-token':'a'.repeat(48)}})).status,404);
  assert.equal((await fetch(`${base}/api/stories/b-draft`,{method:'PUT',headers:{'x-owner-token':'a'.repeat(48),'content-type':'application/json'},body:'{"approve":true}'})).status,401);
  assert.equal((await fetch(`${base}/api/stories/b-public`)).status,200);
  assert.equal((await fetch(`${base}/api/stories/b-public/audio`)).status,404);
  assert.equal((await fetch(`${base}/api/stories/b-draft`,{headers:auth('user-b')})).status,200);
  assert.equal((await fetch(`${base}/api/stories/b-draft/audio`,{headers:auth('user-b')})).status,200);
  assert.equal((await fetch(`${base}/api/mine`,{headers:auth('user-a')})).status,200);
  assert.equal((await fetch(`${base}/api/mine`,{headers:{authorization:`Bearer ${token('user-a',{exp:1})}`}})).status,401);
  assert.equal((await fetch(`${base}/api/mine`,{headers:{authorization:`Bearer ${token('user-a',{iss:'https://wrong.example/auth/v1'})}`}})).status,401);
  assert.equal((await fetch(`${base}/api/stories/b-public`,{headers:{authorization:`Bearer ${token('user-a',{exp:1})}`}})).status,200);
});

test('account stories expose version fingerprints on creation and append a version after edits',async t=>{
  const {base,server,store}=await serverFor();t.after(()=>new Promise(resolve=>server.close(resolve)));
  const audio=Buffer.concat([Buffer.from('RIFF'),Buffer.alloc(4),Buffer.from('WAVEfmt synthetic version audio')]);const form=new FormData();for(const [key,value] of Object.entries({title:'Synthetic post',kind:'story',section:'stories',trustLabel:'Told by a community member',licence:'All rights reserved',region:'',people:'',tags:'',sources:'[]',access:'Public',consentConfirmed:'true'}))form.append(key,value);form.append('originalLanguage','Synthetic language');form.append('text','Synthetic account story');form.append('translationLanguage','English');form.append('translation','Synthetic translation');form.append('audio',new Blob([audio],{type:'audio/webm'}),'synthetic.webm');
  const created=await fetch(`${base}/api/stories`,{method:'POST',headers:auth('user-a'),body:form});assert.equal(created.status,201);
  const story=await created.json();assert.equal(story.versionLog.length,1);assert.equal(story.versionLog[0].change,'Story created');assert.match(story.versionLog[0].fingerprint,/^[a-f0-9]{64}$/);assert.equal(store.rows.get(story.id).audio_sha256,hash(audio));
  const edited=await fetch(`${base}/api/stories/${story.id}`,{method:'PUT',headers:{...auth('user-a'),'content-type':'application/json'},body:JSON.stringify({text:'Synthetic account story edited'})});assert.equal(edited.status,200);
  const saved=await edited.json();assert.equal(saved.versionLog.length,2);assert.equal(saved.versionLog[1].change,'Original story edited');assert.notEqual(saved.versionLog[0].fingerprint,saved.versionLog[1].fingerprint);assert.equal(store.rows.get(story.id).version_log.length,2);
});

test('public, members-only and private audience choices persist through first-post review',async t=>{
  const {base,server,store}=await serverFor();t.after(()=>new Promise(resolve=>server.close(resolve)));
  const form=new FormData();
  for(const [key,value] of Object.entries({title:'Members-only audience fixture',kind:'story',section:'stories',trustLabel:'Told by a community member',licence:'All rights reserved',region:'',people:'',tags:'',sources:'[]',access:'Community only',requestedVisibility:'public',consentConfirmed:'true'}))form.append(key,value);
  form.append('originalLanguage','Synthetic');form.append('text','Audience visibility test story.');
  const createdResponse=await fetch(`${base}/api/stories`,{method:'POST',headers:auth('audience-user'),body:form});assert.equal(createdResponse.status,201);
  const created=await createdResponse.json();assert.equal(created.requestedVisibility,'public');assert.equal(created.visibility,'private');assert.equal(created.access,'Community only');
  const submitted=await fetch(`${base}/api/stories/${created.id}`,{method:'PUT',headers:{...auth('audience-user'),'content-type':'application/json'},body:JSON.stringify({visibility:'public',access:'Community only',requestedVisibility:'public',approve:true})});
  assert.equal(submitted.status,200);const pending=await submitted.json();assert.equal(pending.visibility,'private');assert.equal(pending.requestedVisibility,'public');assert.equal(pending.moderationStatus,'pending_review');
  assert.equal(store.rows.get(created.id).requested_visibility,'public');assert.equal(store.rows.get(created.id).access,'Community only');
  const invalid=await fetch(`${base}/api/stories/${created.id}`,{method:'PUT',headers:{...auth('audience-user'),'content-type':'application/json'},body:JSON.stringify({requestedVisibility:'members'})});assert.equal(invalid.status,400);
});

test('multipart story text fields preserve UTF-8 on write and read',async t=>{
  const {base,server,store}=await serverFor();t.after(()=>new Promise(resolve=>server.close(resolve)));
  const title='identité — test';const storytellerName='Josué Kabuya';const form=new FormData();
  for(const [key,value] of Object.entries({title,kind:'story',section:'stories',trustLabel:'Told by a community member',licence:'All rights reserved',region:'',people:'',tags:'',sources:'[]',access:'Public',consentConfirmed:'true',showName:'true'}))form.append(key,value);
  form.append('originalLanguage','Français');form.append('text','Une histoire de test.');form.append('storytellerName',storytellerName);
  const response=await fetch(`${base}/api/stories`,{method:'POST',headers:auth('user-a'),body:form});assert.equal(response.status,201);
  const created=await response.json();assert.equal(created.title,title);assert.equal(created.storytellerName,storytellerName);
  const read=await fetch(`${base}/api/stories/${created.id}`,{headers:auth('user-a')});assert.equal(read.status,200);
  const saved=await read.json();assert.equal(saved.title,title);assert.equal(saved.storytellerName,storytellerName);
  assert.equal(store.rows.get(created.id).title,title);assert.equal(store.rows.get(created.id).storyteller_name,storytellerName);
});

test('AI translation draft route requires an account and stores origin only after explicit approval',async t=>{
  const {base,server,store}=await serverFor();t.after(()=>new Promise(resolve=>server.close(resolve)));
  const denied=await fetch(`${base}/api/translation-draft`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({text:'Private synthetic story',originalLanguage:'Synthetic',targetLanguage:'English'})});
  assert.equal(denied.status,401);
  const draft=await fetch(`${base}/api/translation-draft`,{method:'POST',headers:{...auth('user-a'),'content-type':'application/json'},body:JSON.stringify({text:'Private synthetic story',originalLanguage:'Synthetic',targetLanguage:'English'})});
  const draftBody=await draft.json();assert.equal(draft.status,200);assert.equal(draftBody.origin,'ai_draft_unapproved');assert.equal(draftBody.translation,'Synthetic mock translation');
  const form=new FormData();for(const [key,value] of Object.entries({title:'Synthetic post',kind:'story',section:'stories',trustLabel:'Told by a community member',licence:'All rights reserved',region:'',people:'',tags:'',sources:'[]',access:'Public',consentConfirmed:'true'}))form.append(key,value);form.append('originalLanguage','Synthetic');form.append('text','Private synthetic story');form.append('translationLanguage','English');form.append('translation','Synthetic mock translation');form.append('translationOrigin','ai_approved');form.append('translationApproved','false');
  const blocked=await fetch(`${base}/api/stories`,{method:'POST',headers:auth('user-a'),body:form});assert.equal(blocked.status,400);assert.equal(store.rows.size,0);
  form.set('translationApproved','true');
  const saved=await fetch(`${base}/api/stories`,{method:'POST',headers:auth('user-a'),body:form});assert.equal(saved.status,201);
  const story=await saved.json();assert.equal(story.translationOrigin,'ai_approved');assert.match(story.versionLog[0].fingerprint,/^[a-f0-9]{64}$/);
  const edited=await fetch(`${base}/api/stories/${story.id}`,{method:'PUT',headers:{...auth('user-a'),'content-type':'application/json'},body:JSON.stringify({translation:'Storyteller-edited translation'})});
  assert.equal(edited.status,200);assert.equal((await edited.json()).translationOrigin,'storyteller');
});

test('account post creation and editing reject incomplete or duplicated translations',async t=>{
  const {base,server}=await serverFor();t.after(()=>new Promise(resolve=>server.close(resolve)));
  const formFor=({originalLanguage='English',text='A synthetic original story.',translationLanguage='',translation=''}={})=>{
    const form=new FormData();
    const fields={title:'Synthetic translation check',kind:'story',section:'stories',trustLabel:'Told by a community member',licence:'All rights reserved',region:'',people:'',tags:'',sources:'[]',access:'Public',consentConfirmed:'true',originalLanguage,text,translationLanguage,translation};
    for(const [key,value] of Object.entries(fields))form.append(key,value);
    return form;
  };
  const submit=form=>fetch(`${base}/api/stories`,{method:'POST',headers:auth('translation-user'),body:form});

  let response=await submit(formFor({translation:'A translated story.'}));
  assert.equal(response.status,400);assert.equal((await response.json()).error,'Choose a language for the translation.');
  response=await submit(formFor({translationLanguage:'English',translation:'A translated story.'}));
  assert.equal(response.status,400);assert.match((await response.json()).error,/differ from the original/);
  response=await submit(formFor({text:'This is the original story.',translationLanguage:'French',translation:'This is the original story!'}));
  assert.equal(response.status,400);assert.equal((await response.json()).error,'This looks like the original text. Paste the translation, or leave it empty.');

  response=await submit(formFor());assert.equal(response.status,201);
  const story=await response.json();
  const edited=await fetch(`${base}/api/stories/${story.id}`,{method:'PUT',headers:{...auth('translation-user'),'content-type':'application/json'},body:JSON.stringify({translation:'A translation without its language.'})});
  assert.equal(edited.status,400);assert.equal((await edited.json()).error,'Choose a language for the translation.');
  const languageOnly=await fetch(`${base}/api/stories/${story.id}`,{method:'PUT',headers:{...auth('translation-user'),'content-type':'application/json'},body:JSON.stringify({translationLanguage:'French'})});
  assert.equal(languageOnly.status,400);assert.equal((await languageOnly.json()).error,'Enter the translation or clear its language.');
  const sameLanguage=await fetch(`${base}/api/stories/${story.id}`,{method:'PUT',headers:{...auth('translation-user'),'content-type':'application/json'},body:JSON.stringify({translation:'A different translation.',translationLanguage:'English'})});
  assert.equal(sameLanguage.status,400);assert.match((await sameLanguage.json()).error,/differ from the original/);
  const copiedText=await fetch(`${base}/api/stories/${story.id}`,{method:'PUT',headers:{...auth('translation-user'),'content-type':'application/json'},body:JSON.stringify({translation:'A synthetic original story!',translationLanguage:'French'})});
  assert.equal(copiedText.status,400);assert.equal((await copiedText.json()).error,'This looks like the original text. Paste the translation, or leave it empty.');
});

test('post creation requires consent and image alt text, and first approved post waits for admin review',async t=>{
  const {base,server,store}=await serverFor(fixtureStore(),undefined,{objectAdminId:'admin-user'});t.after(()=>new Promise(resolve=>server.close(resolve)));
  const sharp=(await import('sharp')).default;const png=await sharp({create:{width:12,height:8,channels:3,background:'#3f7a5c'}}).png().toBuffer();
  const form=new FormData();for(const [key,value] of Object.entries({title:'A documented synthetic post',kind:'story',section:'stories',trustLabel:'Told by a community member',licence:'CC BY 4.0',region:'Synthetic region',people:'Synthetic community',tags:'memory,learning',sources:JSON.stringify([{label:'Synthetic source',url:'https://example.org/source'}]),access:'Public',consentConfirmed:'true',imageMetadata:JSON.stringify([{altText:'A green square fixture',credit:'Synthetic fixture'}])}))form.append(key,value);
  form.append('originalLanguage','Synthetic language');form.append('text','Synthetic post body.');form.append('images',new Blob([png],{type:'image/png'}),'untrusted-name.png');
  const created=await fetch(`${base}/api/stories`,{method:'POST',headers:auth('new-user'),body:form});assert.equal(created.status,201);const post=await created.json();assert.equal(post.title,'A documented synthetic post');assert.equal(post.consentConfirmed,true);assert.equal(post.images.length,1);assert.equal(post.images[0].altText,'A green square fixture');assert.match(post.images[0].sha256,/^[a-f0-9]{64}$/);assert.match(post.images[0].url,/\/[a-f0-9]{64}-[\da-f-]{36}$/);assert.match(post.images[0].thumbnailUrl,/\?variant=640$/);assert.equal(store.rows.get(post.id).first_post,true);
  const publish=await fetch(`${base}/api/stories/${post.id}`,{method:'PUT',headers:{...auth('new-user'),'content-type':'application/json'},body:JSON.stringify({visibility:'public',approve:true})});assert.equal(publish.status,200);const pending=await publish.json();assert.equal(pending.status,'draft');assert.equal(pending.visibility,'private');assert.equal(pending.moderationStatus,'pending_review');assert.deepEqual((await fetch(`${base}/api/stories`).then(r=>r.json())),[]);
  const secondForm=new FormData();for(const [key,value] of form.entries())secondForm.append(key,key==='title'?'Second synthetic post':key==='text'?'Also waits for the first moderation decision.':value);const secondCreated=await fetch(`${base}/api/stories`,{method:'POST',headers:auth('new-user'),body:secondForm});assert.equal(secondCreated.status,201);const secondPost=await secondCreated.json();assert.equal(store.rows.get(secondPost.id).first_post,true);const secondPublish=await fetch(`${base}/api/stories/${secondPost.id}`,{method:'PUT',headers:{...auth('new-user'),'content-type':'application/json'},body:JSON.stringify({visibility:'public',approve:true})});assert.equal((await secondPublish.json()).moderationStatus,'pending_review');
  const notAdmin=await fetch(`${base}/api/admin/posts/pending`,{headers:auth('new-user')});assert.equal(notAdmin.status,403);
  const queue=await fetch(`${base}/api/admin/posts/pending`,{headers:auth('admin-user')});assert.equal((await queue.json()).length,2);
  const approve=await fetch(`${base}/api/admin/posts/${post.id}/approve`,{method:'POST',headers:auth('admin-user')});assert.equal(approve.status,200);assert.equal((await approve.json()).status,'shared');
  const publicPosts=await fetch(`${base}/api/stories`).then(r=>r.json());assert.equal(publicPosts.length,1);assert.equal(publicPosts[0].title,'A documented synthetic post');
  const approveSecond=await fetch(`${base}/api/admin/posts/${secondPost.id}/approve`,{method:'POST',headers:auth('admin-user')});assert.equal(approveSecond.status,200);assert.equal((await fetch(`${base}/api/stories`).then(r=>r.json())).length,2);
  const image=await fetch(`${base}${post.images[0].url}`);assert.equal(image.status,200);assert.match(image.headers.get('content-type'),/image\/webp/);assert.equal(image.headers.get('cache-control'),'public, max-age=31536000, immutable');assert.equal(image.headers.get('x-content-type-options'),'nosniff');
  const thumbnail=await fetch(`${base}${post.images[0].thumbnailUrl}`);assert.equal(thumbnail.status,200);const thumbnailMeta=await sharp(Buffer.from(await thumbnail.arrayBuffer())).metadata();assert.ok(thumbnailMeta.width<=640&&thumbnailMeta.height<=640);assert.equal(thumbnail.headers.get('cache-control'),'public, max-age=31536000, immutable');
  const noConsent=new FormData();noConsent.append('originalLanguage','Synthetic language');noConsent.append('title','No consent');const denied=await fetch(`${base}/api/stories`,{method:'POST',headers:auth('other-user'),body:noConsent});assert.equal(denied.status,400);
  const noAlt=new FormData();for(const [key,value] of Object.entries({title:'Image without alt',kind:'story',section:'stories',trustLabel:'Told by a community member',licence:'All rights reserved',region:'',people:'',tags:'',sources:'[]',access:'Public',consentConfirmed:'true',imageMetadata:'[{}]'}))noAlt.append(key,value);noAlt.append('originalLanguage','Synthetic language');noAlt.append('images',new Blob([png],{type:'image/png'}),'fixture.png');const altDenied=await fetch(`${base}/api/stories`,{method:'POST',headers:auth('alt-user'),body:noAlt});assert.equal(altDenied.status,400);
});

test('members-only post media requires a session and uses private caching; public media remains public',async t=>{
  const store=fixtureStore();
  const members=storyRow('members-media','post-owner','shared','public','members-audio');
  members.access='Community only';members.moderation_status='approved';
  store.rows.set(members.id,members);
  await store.putPostImage('members-image',Buffer.from('synthetic image bytes'));
  await store.createPostMedia([{id:'members-media-row',post_id:members.id,kind:'image',storage_key:'members-image'}]);
  const publicPost=storyRow('public-media','post-owner','shared','public','public-audio');
  publicPost.access='Public';publicPost.moderation_status='approved';
  store.rows.set(publicPost.id,publicPost);
  await store.putPostImage('public-image',Buffer.from('synthetic public image bytes'));
  await store.createPostMedia([{id:'public-media-row',post_id:publicPost.id,kind:'image',storage_key:'public-image'}]);
  const {base,server}=await serverFor(store);t.after(()=>new Promise(resolve=>server.close(resolve)));

  const membersImagePath=`/api/posts/${members.id}/media/members-image`;
  const anonymousImage=await fetch(`${base}${membersImagePath}`);assert.equal(anonymousImage.status,404);
  const memberImage=await fetch(`${base}${membersImagePath}`,{headers:auth('signed-in-member')});assert.equal(memberImage.status,200);assert.equal(memberImage.headers.get('cache-control'),'private, no-store');
  assert.equal((await fetch(`${base}/api/stories/${members.id}/audio`)).status,404);
  const memberAudio=await fetch(`${base}/api/stories/${members.id}/audio`,{headers:auth('signed-in-member')});assert.equal(memberAudio.status,200);assert.equal(memberAudio.headers.get('cache-control'),'no-store');

  const publicImage=await fetch(`${base}/api/posts/${publicPost.id}/media/public-image`);assert.equal(publicImage.status,200);assert.equal(publicImage.headers.get('cache-control'),'public, max-age=31536000, immutable');
  const publicAudio=await fetch(`${base}/api/stories/${publicPost.id}/audio`);assert.equal(publicAudio.status,200);
});

test('legacy public images lazily backfill 640 WebP variants',async t=>{
  const store=fixtureStore();
  const original=await sharp({create:{width:1500,height:900,channels:3,background:'#37664f'}}).webp().toBuffer();
  const story=storyRow('legacy-thumbnail','image-owner','shared','public');story.access='Public';story.moderation_status='approved';store.rows.set(story.id,story);
  await store.putPostImage('legacy-image-key',original);
  await store.createPostMedia([{id:'legacy-image-row',post_id:story.id,kind:'image',storage_key:'legacy-image-key',sha256:hash(original),width:1500,height:900,alt_text:'Fixture',credit:'Fixture'}]);
  const {base,server}=await serverFor(store);t.after(()=>new Promise(resolve=>server.close(resolve)));
  const response=await fetch(`${base}/api/posts/${story.id}/media/legacy-image-key?variant=640`);
  assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'public, max-age=31536000, immutable');
  const variant=Buffer.from(await response.arrayBuffer()),metadata=await sharp(variant).metadata();
  assert.equal(metadata.width,640);assert.ok(metadata.height<=640);
  assert.ok(store.images.has(`${hash(original)}-legacy-image-key-640-v1`),'the generated variant is stored for later requests');
  const medium=await fetch(`${base}/api/posts/${story.id}/media/legacy-image-key?variant=1280`);assert.equal(medium.status,200);
  const mediumMetadata=await sharp(Buffer.from(await medium.arrayBuffer())).metadata();assert.equal(mediumMetadata.width,1280);
  assert.ok(store.images.has(`${hash(original)}-legacy-image-key-1280-v1`),'the 1280w srcset variant is also backfilled lazily for older large images');
});

test('public stories are cached for 30 seconds, paged by cursor and return 304 for an unchanged page',async t=>{
  const store=fixtureStore();
  for(let index=0;index<12;index++){
    const id=`page-${String(index).padStart(2,'0')}`;
    const row=storyRow(id,`owner-${index}`,'shared','public');row.access='Public';row.created_at=new Date(Date.UTC(2026,0,1,0,0,index)).toISOString();
    store.rows.set(id,row);
  }
  const {base,server}=await serverFor(store);t.after(()=>new Promise(resolve=>server.close(resolve)));
  const firstResponse=await fetch(`${base}/api/stories?limit=10`),first=await firstResponse.json();
  assert.equal(first.length,10);assert.equal(first[0].id,'page-11');assert.ok(firstResponse.headers.get('etag'));
  const cursor=firstResponse.headers.get('x-next-cursor');assert.ok(cursor);
  const secondResponse=await fetch(`${base}/api/stories?limit=10&cursor=${encodeURIComponent(cursor)}`),second=await secondResponse.json();
  assert.equal(second.length,2);assert.deepEqual(second.map(item=>item.id),['page-01','page-00']);assert.equal(secondResponse.headers.get('x-next-cursor'),null);
  const unchanged=await fetch(`${base}/api/stories?limit=10`,{headers:{'if-none-match':firstResponse.headers.get('etag')}});
  assert.equal(unchanged.status,304);assert.equal(store.publicListCalls,1,'public story rows are reused from the in-memory cache');
  assert.equal((await fetch(`${base}/api/stories?cursor=not-a-valid-cursor`)).status,400);
});

test('admin post approval survives repeated and concurrent requests using file storage',async t=>{
  const tempDir=path.join(process.cwd(),'_tmp',`admin-approval-${crypto.randomUUID()}`);fs.mkdirSync(tempDir,{recursive:true});
  const store=createFileAccountStore(tempDir);const {base,server}=await serverFor(store,undefined,{objectAdminId:'admin-user'});
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));fs.rmSync(tempDir,{recursive:true,force:true});});
  const approvals=[];
  for(let index=0;index<32;index++){
    const row=await store.create({owner_user_id:`member-${index}`,original_language:'Synthetic',text:`Synthetic approval fixture ${index}`,translation_language:'',translation:'',translation_origin:'storyteller',status:'draft',visibility:'private',requested_visibility:'public',first_post:true,moderation_status:'pending_review',version_log:[{timestamp:new Date().toISOString(),language:'Synthetic',change:'Fixture created',fingerprint:'a'.repeat(64)}]});
    const response=await fetch(`${base}/api/admin/posts/${row.id}/approve`,{method:'POST',headers:auth('admin-user')});
    assert.equal(response.status,200,`Approval ${index} should succeed.`);const saved=await response.json();assert.equal(saved.status,'shared');assert.equal(saved.moderationStatus,'approved');assert.equal(saved.versionLog.at(-1).change,'Admin approved first post');approvals.push(row.id);
  }
  const concurrent=await store.create({owner_user_id:'concurrent-member',original_language:'Synthetic',text:'Synthetic concurrency fixture',translation_language:'',translation:'',translation_origin:'storyteller',status:'draft',visibility:'private',requested_visibility:'public',first_post:true,moderation_status:'pending_review',version_log:[{timestamp:new Date().toISOString(),language:'Synthetic',change:'Fixture created',fingerprint:'b'.repeat(64)}]});
  const duplicateResponses=await Promise.all(Array.from({length:20},()=>fetch(`${base}/api/admin/posts/${concurrent.id}/approve`,{method:'POST',headers:auth('admin-user')})));
  assert.ok(duplicateResponses.every(response=>response.status===200),'Concurrent retries should converge to the same approved result.');
  assert.equal((await store.get(concurrent.id)).version_log.length,2,'Concurrent retries must append only one approval version.');
  assert.equal((await store.listPublic()).length,33);
  assert.equal(approvals.length,32);
});

test('admin queue includes private post photos and Keep private clears review without publishing',async t=>{
  const store=fixtureStore();
  await store.saveProfile('admin-user',{display_name:'Admin Member',email:'admin@example.test'});
  const row={...storyRow('admin-own-pending','admin-user'),title:'Synthetic own pending post',first_post:true,requested_visibility:'public',moderation_status:'pending_review',version_log:[{timestamp:new Date().toISOString(),language:'Synthetic',change:'Created',fingerprint:'c'.repeat(64)}]};
  store.rows.set(row.id,row);
  const key='synthetic-admin-image';
  await store.putPostImage(key,Buffer.from('fixture image bytes'));
  await store.createPostMedia([{id:'admin-image-id',post_id:row.id,kind:'image',storage_key:key,alt_text:'Synthetic test photo',credit:'Synthetic credit',licence:'CC0',width:3,height:2,sha256:'d'.repeat(64)}]);
  const {base,server}=await serverFor(store,undefined,{objectAdminId:'admin-user'});t.after(()=>new Promise(resolve=>server.close(resolve)));
  assert.equal((await fetch(`${base}/api/admin/posts/pending`,{headers:auth('other-user')})).status,403);
  const queueResponse=await fetch(`${base}/api/admin/posts/pending`,{headers:auth('admin-user')});assert.equal(queueResponse.status,200);
  const queue=await queueResponse.json();assert.equal(queue.length,1);assert.equal(queue[0].images[0].altText,'Synthetic test photo');assert.equal(queue[0].author.name,'Admin Member');assert.doesNotMatch(JSON.stringify(queue[0]),/admin-user|admin@example\.test/);
  const privateImage=await fetch(`${base}${queue[0].images[0].url}`);assert.equal(privateImage.status,404);
  const adminImage=await fetch(`${base}${queue[0].images[0].url}`,{headers:auth('admin-user')});assert.equal(adminImage.status,200);assert.equal(adminImage.headers.get('cache-control'),'private, no-store');
  assert.equal((await fetch(`${base}/api/admin/posts/${row.id}/keep-private`,{method:'POST',headers:auth('other-user')})).status,403);
  const response=await fetch(`${base}/api/admin/posts/${row.id}/keep-private`,{method:'POST',headers:auth('admin-user')});assert.equal(response.status,200);
  const kept=await response.json();assert.equal(kept.status,'draft');assert.equal(kept.visibility,'private');assert.equal(kept.moderationStatus,'approved');assert.equal(kept.versionLog.at(-1).change,'Admin kept first post private');
  assert.equal((await fetch(`${base}/api/admin/posts/pending`,{headers:auth('admin-user')}).then(r=>r.json())).length,0);
  const resubmitted=await fetch(`${base}/api/stories/${row.id}`,{method:'PUT',headers:{...auth('admin-user'),'content-type':'application/json'},body:JSON.stringify({visibility:'public',approve:true})});
  assert.equal((await resubmitted.json()).moderationStatus,'pending_review','A first post must still request admin review before becoming public.');
});

test('admin approval logs stage and safe error code without story or identity data',async t=>{
  const store=fixtureStore();store.get=async()=>{throw new Error('storage-unavailable',{cause:Object.assign(new Error('private fixture detail'),{code:'EIO'})});};
  const {base,server}=await serverFor(store,undefined,{objectAdminId:'admin-user'});t.after(()=>new Promise(resolve=>server.close(resolve)));
  const original=console.error;const logs=[];console.error=value=>logs.push(String(value));
  try{
    const response=await fetch(`${base}/api/admin/posts/synthetic-id/approve`,{method:'POST',headers:auth('admin-user')});
    assert.equal(response.status,503);assert.deepEqual(await response.json(),{error:'Post could not be approved.'});
  }finally{console.error=original;}
  assert.equal(logs.length,1);const event=JSON.parse(logs[0]);assert.deepEqual(event,{event:'admin_post_approval_failed',stage:'load_post',errorCode:'EIO'});
  assert.ok(!logs[0].includes('admin-user')&&!logs[0].includes('private fixture detail'));
});

test('legacy claim is conditional, single-owner, token-bound and race-safe', async t=>{
  const {base,server,store}=await serverFor();t.after(()=>new Promise(resolve=>server.close(resolve)));
  const legacy='l'.repeat(48);store.rows.set('old',storyRow('old',null,'draft','private'));store.rows.get('old').owner_hash=hash(legacy);
  const claim=(user,provided=legacy,headers={})=>fetch(`${base}/api/account/claim`,{method:'POST',headers:{...auth(user),'x-owner-token':provided,...headers}});
  const [first,second]=await Promise.all([claim('user-a'),claim('user-b')]);
  assert.deepEqual([first.status,second.status].sort(),[200,409]);
  const outcomes=await Promise.all([first.json(),second.json()]);assert.equal(outcomes.filter(x=>x.claimed===1).length,1);
  const row=store.rows.get('old');const winner=row.owner_user_id;assert.equal(row.owner_hash,null);
  assert.equal((await claim(winner)).status,409);assert.equal((await claim(winner)).status,409);
  assert.equal((await claim('user-c','x'.repeat(48))).status,409);
  assert.equal((await fetch(`${base}/api/account/claim`,{method:'POST',headers:{'x-owner-token':legacy}})).status,401);
  assert.equal((await fetch(`${base}/api/account/claim`,{method:'POST',headers:{authorization:`Bearer ${token('user-c',{exp:1})}`,'x-owner-token':legacy}})).status,401);
  assert.equal((await claim('user-d','')).status,400);
  assert.equal((await fetch(`${base}/api/stories/old`,{headers:{'x-owner-token':legacy}})).status,404);
  assert.equal((await fetch(`${base}/api/stories/old`,{method:'PUT',headers:{'x-owner-token':legacy,'content-type':'application/json'},body:'{"approve":true}'})).status,401);
  assert.equal((await fetch(`${base}/api/stories/old`,{method:'PUT',headers:{'x-owner-token':legacy,'content-type':'application/json'},body:'{"text":"edit"}'})).status,401);
  assert.equal((await fetch(`${base}/api/stories/old`,{method:'PUT',headers:{'x-owner-token':legacy,'content-type':'application/json'},body:'{"withdraw":true}'})).status,401);
  assert.equal((await fetch(`${base}/api/stories/old/audio`,{headers:{'x-owner-token':legacy}})).status,404);
});

test('account draft transition hides a formerly public story and audio, while owner access and republishing remain available',async t=>{
  const {base,server,store}=await serverFor();t.after(()=>new Promise(resolve=>server.close(resolve)));
  store.rows.set('workflow',storyRow('workflow','user-a','shared','public','synthetic-audio'));
  const url=`${base}/api/stories/workflow`,audioUrl=`${url}/audio`;
  assert.equal((await fetch(url)).status,200);assert.equal((await fetch(audioUrl)).status,200);
  const edit=body=>fetch(url,{method:'PUT',headers:{...auth('user-a'),'content-type':'application/json'},body:JSON.stringify(body)});
  await edit({text:'Synthetic public edit without a status request.'});
  let row=store.rows.get('workflow');assert.equal(row.status,'shared');
  await edit({visibility:'public',approve:false});
  row=store.rows.get('workflow');assert.equal(row.status,'draft');assert.equal(row.visibility,'public');
  assert.equal((await (await fetch(`${base}/api/stories`)).json()).some(item=>item.id==='workflow'),false);
  assert.equal((await fetch(url)).status,404);assert.equal((await fetch(audioUrl)).status,404);
  assert.equal((await fetch(url,{headers:auth('user-a')})).status,200);assert.equal((await fetch(audioUrl,{headers:auth('user-a')})).status,200);
  await edit({text:'Synthetic draft edit without a status request.'});assert.equal(store.rows.get('workflow').status,'draft');
  await edit({visibility:'public',approve:true});
  row=store.rows.get('workflow');assert.equal(row.status,'shared');assert.equal(row.visibility,'public');
  assert.equal((await fetch(url)).status,200);assert.equal((await fetch(audioUrl)).status,200);
});

test('profile is per-account and stores welcome fields without exposing avatar storage keys', async t=>{
  const {base,server}=await serverFor();t.after(()=>new Promise(resolve=>server.close(resolve)));
  const response=await fetch(`${base}/api/account/profile`,{method:'PUT',headers:{...auth('user-a'),'content-type':'application/json'},body:JSON.stringify({displayName:'A Storyteller'})});
  assert.equal(response.status,200);assert.deepEqual(await response.json(),{user_id:'user-a',display_name:'A Storyteller',country:'',languages:[]});
  const other=await fetch(`${base}/api/account/profile`,{headers:auth('user-b')});assert.equal(other.status,200);assert.deepEqual(await other.json(),{display_name:'',country:'',languages:[],avatar_url:''});
  assert.equal((await fetch(`${base}/api/account/profile`,{method:'PUT',headers:{...auth('user-a'),'content-type':'application/json'},body:JSON.stringify({displayName:'x'.repeat(81)})})).status,400);
  assert.equal((await fetch(`${base}/api/account/profile`,{method:'PUT',headers:{...auth('user-a'),'content-type':'application/json'},body:JSON.stringify({displayName:'Name',country:'x'.repeat(101)})})).status,400);
});

test('profile avatar upload verifies image bytes, is private, and serves nosniff WebP',async t=>{
  const {base,server,store}=await serverFor();t.after(()=>new Promise(resolve=>server.close(resolve)));
  const png=await sharp({create:{width:2,height:2,channels:3,background:'#1f4d3a'}}).png().toBuffer();
  const form=new FormData();form.append('avatar',new Blob([png],{type:'image/png'}),'anything.png');
  const uploaded=await fetch(`${base}/api/account/profile/avatar`,{method:'POST',headers:auth('user-a'),body:form});assert.equal(uploaded.status,200);assert.equal((await uploaded.json()).avatar_url,'/api/account/profile/avatar');
  const image=await fetch(`${base}/api/account/profile/avatar`,{headers:auth('user-a')});assert.equal(image.status,200);assert.equal(image.headers.get('x-content-type-options'),'nosniff');assert.match(image.headers.get('content-type'),/image\/webp/);
  assert.equal((await fetch(`${base}/api/account/profile/avatar`,{headers:auth('user-b')})).status,404);
  const invalid=new FormData();invalid.append('avatar',new Blob([Buffer.from('not an image')],{type:'image/png'}),'fake.png');assert.equal((await fetch(`${base}/api/account/profile/avatar`,{method:'POST',headers:auth('user-a'),body:invalid})).status,400);
  const profile=await store.profile('user-a');assert.ok(profile.avatar_key);assert.equal(await store.profile('user-b'),null);
});

test('public posts use current profile identity unless a community-member choice is recorded',async t=>{
  const {base,server,store}=await serverFor();t.after(()=>new Promise(resolve=>server.close(resolve)));
  const image=Buffer.from('synthetic webp avatar');
  await store.putProfileAvatar('avatar-key',image);
  await store.saveProfile('user-a',{display_name:'Dan Example',avatar_key:'avatar-key',email:'dan@example.test'});
  store.rows.set('named-public',{...storyRow('named-public','user-a','shared','public'),show_name:true,access:'Public'});
  store.rows.set('friend-like-public',{...storyRow('friend-like-public','user-a','shared','public'),show_name:false,access:'Public'});
  store.rows.set('explicit-community-public',{...storyRow('explicit-community-public','user-a','shared','public'),show_name:false,access:'Public',version_log:[{timestamp:new Date().toISOString(),language:'Synthetic',change:'Posted as Community member',fingerprint:'a'.repeat(64)}]});
  store.rows.set('community-public',{...storyRow('community-public','user-a','shared','public'),show_name:true,access:'Community only'});
  store.rows.set('restricted-object',{...storyRow('restricted-object','user-a','shared','public'),show_name:true,access:'Public',object_id:OBJECT_IDS[0]});
  store.rows.set('private-story',{...storyRow('private-story','user-a','draft','private'),show_name:true,access:'Public'});
  store.listObjectAccess=async()=>[{id:OBJECT_IDS[0],access:'Community only'}];

  const publicStories=await fetch(`${base}/api/stories`).then(response=>response.json());
  const named=publicStories.find(story=>story.id==='friend-like-public');
  assert.equal(named.author.name,'Dan Example');
  assert.equal(named.storytellerName,named.author.name);
  assert.equal(named.author.avatarUrl,named.authorAvatarUrl);
  assert.match(named.authorAvatarUrl,/^\/api\/stories\/friend-like-public\/author-avatar\?v=[a-f0-9]{12}$/);
  assert.equal(named.owner_user_id,undefined);
  const anonymous=publicStories.find(story=>story.id==='explicit-community-public');
  assert.deepEqual(anonymous.author,{name:'Community member',anonymous:true});
  assert.equal(anonymous.storytellerName,'Community member');
  assert.equal(anonymous.authorAvatarUrl,undefined);
  assert.equal(publicStories.some(story=>['community-public','restricted-object','private-story'].includes(story.id)),false);
  assert.equal(store.profileBatchCalls,1,'Public story lists batch profile lookups.');
  assert.doesNotMatch(JSON.stringify(publicStories),/user-a|dan@example\.test/);

  const photo=await fetch(`${base}${named.authorAvatarUrl}`);
  assert.equal(photo.status,200);assert.match(photo.headers.get('content-type'),/image\/webp/);assert.equal(photo.headers.get('cache-control'),'public, max-age=604800');assert.equal(photo.headers.get('x-content-type-options'),'nosniff');
  assert.deepEqual(Buffer.from(await photo.arrayBuffer()),image);
  for(const id of ['explicit-community-public','community-public','restricted-object','private-story']) assert.equal((await fetch(`${base}/api/stories/${id}/author-avatar`)).status,404,id);

  // Profile changes go through the routes, which refresh the cached public feed.
  assert.equal((await fetch(`${base}/api/account/profile`,{method:'PUT',headers:{...auth('user-a'),'content-type':'application/json'},body:JSON.stringify({displayName:'Dan Renamed'})})).status,200);
  const renamed=await fetch(`${base}/api/stories`).then(response=>response.json());
  const renamedStory=renamed.find(story=>story.id==='friend-like-public');
  assert.equal(renamedStory.author.name,'Dan Renamed');
  const newAvatar=await sharp({create:{width:8,height:8,channels:3,background:'#336699'}}).png().toBuffer();
  const avatarForm=new FormData();avatarForm.set('avatar',new Blob([newAvatar],{type:'image/png'}),'avatar.png');
  assert.equal((await fetch(`${base}/api/account/profile/avatar`,{method:'POST',headers:auth('user-a'),body:avatarForm})).status,200);
  const newAvatarKey=(await store.profile('user-a')).avatar_key;
  const updated=await fetch(`${base}/api/stories`).then(response=>response.json());
  const updatedStory=updated.find(story=>story.id==='friend-like-public');
  assert.notEqual(updatedStory.authorAvatarUrl,named.authorAvatarUrl,'Profile photo changes produce a fresh cache URL on existing posts.');
  const updatedPhoto=await fetch(`${base}${updatedStory.authorAvatarUrl}`);
  assert.equal(updatedPhoto.status,200);assert.ok(newAvatarKey&&newAvatarKey!=='avatar-key');
  const detail=await fetch(`${base}/api/stories/friend-like-public`).then(response=>response.json());
  assert.equal(detail.author.name,'Dan Renamed');
  assert.doesNotMatch(JSON.stringify(detail),/user-a|dan@example\.test/);
});

test('public authors fall back from profile to Google metadata to the stored storyteller name',async t=>{
  const {base,server,store}=await serverFor();t.after(()=>new Promise(resolve=>server.close(resolve)));
  await store.saveProfile('profile-owner',{display_name:'Profile Display Name'});
  await store.saveProfile('google-owner',{display_name:'',avatar_key:'google-avatar'});
  await store.putProfileAvatar('google-avatar',Buffer.from('synthetic google avatar'));
  await store.saveProfile('metadata-name-owner',{display_name:''});
  store.authMetadata.set('profile-owner',{full_name:'Google Name Must Lose',name:'Google Alias',email:'private@example.test'});
  store.authMetadata.set('google-owner',{full_name:'Google Full Name',name:'Google Short Name',email:'private@example.test'});
  store.authMetadata.set('metadata-name-owner',{full_name:'',name:'Google Name Field',email:'private@example.test'});
  store.rows.set('profile-name-post',{...storyRow('profile-name-post','profile-owner','shared','public'),show_name:true,storyteller_name:'Stored Name'});
  store.rows.set('google-full-name-post',{...storyRow('google-full-name-post','google-owner','shared','public'),show_name:true,storyteller_name:'Stored Name'});
  store.rows.set('google-name-post',{...storyRow('google-name-post','metadata-name-owner','shared','public'),show_name:true,storyteller_name:'Stored Name'});
  store.rows.set('stored-name-post',{...storyRow('stored-name-post','stored-owner','shared','public'),show_name:true,storyteller_name:'Stored Storyteller Name'});

  const posts=await fetch(`${base}/api/stories`).then(response=>response.json());
  assert.equal(posts.find(post=>post.id==='profile-name-post').author.name,'Profile Display Name');
  const googleFull=posts.find(post=>post.id==='google-full-name-post');
  assert.equal(googleFull.author.name,'Google Full Name');
  assert.match(googleFull.authorAvatarUrl,/^\/api\/stories\/google-full-name-post\/author-avatar/);
  assert.equal(posts.find(post=>post.id==='google-name-post').author.name,'Google Name Field');
  assert.equal(posts.find(post=>post.id==='stored-name-post').author.name,'Stored Storyteller Name');
  assert.doesNotMatch(JSON.stringify(posts),/user-a|profile-owner|google-owner|private@example\.test|user_metadata/);
  const detail=await fetch(`${base}/api/stories/google-full-name-post`).then(response=>response.json());
  assert.equal(detail.author.name,'Google Full Name');
  const avatar=await fetch(`${base}${googleFull.authorAvatarUrl}`);
  assert.equal(avatar.status,200);assert.deepEqual(Buffer.from(await avatar.arrayBuffer()),Buffer.from('synthetic google avatar'));
});

test('new Community member choice is recorded and owner can toggle post identity',async t=>{
  const {base,server,store}=await serverFor();t.after(()=>new Promise(resolve=>server.close(resolve)));
  await store.saveProfile('user-a',{display_name:'Dan Example'});
  const form=new FormData();
  for(const [key,value] of Object.entries({title:'Synthetic private story',kind:'story',section:'stories',trustLabel:'Told by a community member',licence:'All rights reserved',region:'',people:'',tags:'',sources:'[]',access:'Public',consentConfirmed:'true',postAsCommunityMember:'true'}))form.append(key,value);
  form.append('originalLanguage','Synthetic');form.append('text','A synthetic story.');
  const created=await fetch(`${base}/api/stories`,{method:'POST',headers:auth('user-a'),body:form});assert.equal(created.status,201);
  let story=await created.json();assert.equal(story.showName,false);assert.equal(story.author.name,'Community member');assert.ok(story.versionLog.some(version=>version.change==='Posted as Community member'));
  const show=await fetch(`${base}/api/stories/${story.id}`,{method:'PUT',headers:{...auth('user-a'),'content-type':'application/json'},body:JSON.stringify({showName:true})});assert.equal(show.status,200);
  story=await show.json();assert.equal(story.showName,true);assert.equal(story.author.name,'Dan Example');
  const hide=await fetch(`${base}/api/stories/${story.id}`,{method:'PUT',headers:{...auth('user-a'),'content-type':'application/json'},body:JSON.stringify({showName:false})});assert.equal(hide.status,200);
  story=await hide.json();assert.equal(story.showName,false);assert.equal(story.author.name,'Community member');
  assert.ok(store.rows.get(story.id).version_log.some(version=>version.change==='Posted as Community member'));
});

test('post reports are saved, idempotent per reporter and post, reject authors and validate reasons',async t=>{
  const store=fixtureStore();
  store.rows.set('reported-post',{...storyRow('reported-post','author','shared','public'),title:'Reportable post'});
  store.rows.set('private-post',{...storyRow('private-post','author','draft','private'),title:'Private post'});
  const {base,server}=await serverFor(store);t.after(()=>new Promise(resolve=>server.close(resolve)));
  const send=(user,body,id='reported-post')=>fetch(`${base}/api/posts/${id}/report`,{method:'POST',headers:{...auth(user),'content-type':'application/json'},body:JSON.stringify(body)});
  const created=await send('reader',{reason:'privacy',details:'  A phone number is visible.  '});assert.equal(created.status,201);
  assert.deepEqual(await created.json(),{ok:true});
  const saved=[...store.reports.values()][0];assert.equal(saved.reporter_id,'reader');assert.equal(saved.target_type,'post');assert.equal(saved.target_id,'reported-post');assert.equal(saved.details,'A phone number is visible.');
  assert.equal((await send('reader',{reason:'spam',details:'A second attempt'})).status,200);assert.equal(store.reports.size,1);
  assert.equal((await send('author',{reason:'spam'})).status,403);
  assert.equal((await send('reader',{reason:'not-a-reason'})).status,400);
  assert.equal((await send('reader',{reason:'spam',details:'x'.repeat(1001)})).status,400);
  assert.equal((await send('reader',{reason:'spam'},'private-post')).status,404);
});

test('admin reports queue hides reporter identity and supports hide and dismiss with admin-only access',async t=>{
  const store=fixtureStore();
  store.rows.set('reported-one',{...storyRow('reported-one','author','shared','public'),title:'First reported title'});
  store.rows.set('reported-two',{...storyRow('reported-two','author','shared','public'),title:'Second reported title'});
  const first=await store.createPostReport({reporter_id:'reader-one',target_type:'post',target_id:'reported-one',reason:'disrespectful',details:'Please review this.',status:'open'});
  await store.createPostReport({reporter_id:'reader-two',target_type:'post',target_id:'reported-one',reason:'spam',details:null,status:'open'});
  const second=await store.createPostReport({reporter_id:'reader-three',target_type:'post',target_id:'reported-two',reason:'privacy',details:'Private data.',status:'open'});
  const {base,server}=await serverFor(store,undefined,{objectAdminId:'admin-user'});t.after(()=>new Promise(resolve=>server.close(resolve)));
  assert.equal((await fetch(`${base}/api/admin/reports`,{headers:auth('reader-one')})).status,403);
  assert.equal((await fetch(`${base}/api/admin/posts/reported-one/hide`,{method:'POST',headers:{...auth('reader-one'),'content-type':'application/json'},body:JSON.stringify({note:'Reviewed'})})).status,403);
  assert.equal((await fetch(`${base}/api/admin/reports/${second.report.id}/dismiss`,{method:'POST',headers:auth('reader-one')})).status,403);
  const queue=await fetch(`${base}/api/admin/reports`,{headers:auth('admin-user')});assert.equal(queue.status,200);
  const queued=await queue.json();assert.equal(queued.length,3);assert.equal(queued.find(row=>row.postId==='reported-one').reportCount,2);assert.ok(queued.some(row=>row.postTitle==='Second reported title'));assert.equal('reporter_id' in queued[0],false);assert.equal('email' in queued[0],false);
  const hidden=await fetch(`${base}/api/admin/posts/reported-one/hide`,{method:'POST',headers:{...auth('admin-user'),'content-type':'application/json'},body:JSON.stringify({note:'Contains identifying information.'})});assert.equal(hidden.status,200);
  const row=store.rows.get('reported-one');assert.equal(row.status,'withdrawn');assert.equal(row.visibility,'private');assert.ok(row.version_log.some(version=>version.change==='Hidden by moderator: Contains identifying information.'));
  assert.equal([...store.reports.values()].filter(report=>report.target_id==='reported-one').every(report=>report.status==='actioned'),true);
  assert.equal((await fetch(`${base}/api/admin/posts/reported-one/hide`,{method:'POST',headers:{...auth('admin-user'),'content-type':'application/json'},body:JSON.stringify({note:''})})).status,400);
  const dismissed=await fetch(`${base}/api/admin/reports/${second.report.id}/dismiss`,{method:'POST',headers:auth('admin-user')});assert.equal(dismissed.status,204);assert.equal(store.reports.get(second.report.id).status,'dismissed');
});

test('admin statistics return file-store counts and reject non-admin accounts',async t=>{
  const directory=path.join(process.cwd(),'_tmp',`admin-stats-${crypto.randomUUID()}`);const store=createFileAccountStore(directory);
  await store.saveProfile('complete-user',{display_name:'A complete profile'});await store.saveProfile('empty-user',{display_name:''});
  await store.create({...storyRow('public-stat','author','shared','public'),title:'Public post'});
  await store.create({...storyRow('pending-stat','new-user','draft','private'),first_post:true,moderation_status:'pending_review'});
  await store.createPostReport({reporter_id:'reader',target_type:'post',target_id:'public-stat',reason:'other',details:null,status:'open'});
  const {base,server}=await serverFor(store,undefined,{objectAdminId:'admin-user'});t.after(()=>{server.close();fs.rmSync(directory,{recursive:true,force:true});});
  assert.equal((await fetch(`${base}/api/admin/stats`,{headers:auth('reader')})).status,403);
  const response=await fetch(`${base}/api/admin/stats`,{headers:auth('admin-user')});assert.equal(response.status,200);
  const {traffic,...counts}=await response.json();assert.deepEqual(counts,{accounts:2,profilesCompleted:1,publicPosts:1,pendingFirstPosts:1,openReports:1});assert.deepEqual(traffic.sources,[]);
});

test('admin notifier sends a branded Resend payload with private configuration omitted from logs',async()=>{
  const env={RESEND_API_KEY:'synthetic-resend-key',NOTIFY_FROM:'Story Bridge <alerts@example.test>',ADMIN_NOTIFY_EMAIL:'admin@example.test'};
  const log=[];let request;
  const status=await notifyAdmin({subject:'Story Bridge — test alert',text:'Review now',html:'<b>Review</b>'},{env,logger:value=>log.push(value),fetchImpl:async(url,options)=>{request={url,options};return{ok:true,status:200};}});
  assert.equal(status,'sent');assert.equal(request.url,'https://api.resend.com/emails');assert.equal(request.options.method,'POST');
  assert.equal(request.options.headers.Authorization,'Bearer synthetic-resend-key');
  assert.deepEqual(JSON.parse(request.options.body),{from:env.NOTIFY_FROM,to:env.ADMIN_NOTIFY_EMAIL,subject:'Story Bridge — test alert',text:'Review now',html:'<b>Review</b>'});
  assert.deepEqual(log,['{"adminNotify":"sent"}']);assert.ok(!log.join('').includes(env.RESEND_API_KEY));assert.ok(!log.join('').includes(env.ADMIN_NOTIFY_EMAIL));
});

test('admin notifier silently skips missing settings and deduplicates each event within the process',async()=>{
  let calls=0;const log=[];
  assert.equal(await notifyAdmin({subject:'skip'},{env:{},fetchImpl:async()=>{calls++;},logger:value=>log.push(value)}),'skipped');
  assert.equal(calls,0);assert.deepEqual(log,[]);
  const env={RESEND_API_KEY:'key',NOTIFY_FROM:'from@example.test',ADMIN_NOTIFY_EMAIL:'to@example.test'};
  let startedResolve;const started=new Promise(resolve=>startedResolve=resolve);
  const options={env,logger:value=>log.push(value),fetchImpl:async()=>{calls++;startedResolve();return{ok:true};}};
  scheduleAdminNotification('test-dedupe-event',()=>({subject:'once',text:'x',html:'x'}),options);
  scheduleAdminNotification('test-dedupe-event',()=>({subject:'twice',text:'x',html:'x'}),options);
  await started;await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(calls,1);
});

test('reporting still succeeds while Resend is unavailable and alert omits reporter identity',async t=>{
  const store=fixtureStore();store.rows.set('alert-report-post',{...storyRow('alert-report-post','author','shared','public'),title:'Safe synthetic title',text:'Private body must not be mailed.'});
  const env={RESEND_API_KEY:'test-key',NOTIFY_FROM:'Story Bridge <alerts@example.test>',ADMIN_NOTIFY_EMAIL:'admin@example.test'};
  const logs=[];let emailPayload;let fetchStartedResolve;const fetchStarted=new Promise(resolve=>fetchStartedResolve=resolve);
  const routeOptions={scheduleAdminNotify:(key,builder)=>scheduleAdminNotification(`report-test:${key}`,builder,{env,logger:value=>logs.push(value),fetchImpl:async(_url,options)=>{emailPayload=JSON.parse(options.body);fetchStartedResolve();throw new Error('mock Resend failure');}})};
  const {base,server}=await serverFor(store,undefined,{routeOptions});t.after(()=>new Promise(resolve=>server.close(resolve)));
  const response=await fetch(`${base}/api/posts/alert-report-post/report`,{method:'POST',headers:{...auth('private-reporter'),'content-type':'application/json'},body:JSON.stringify({reason:'privacy',details:'Reporter note must not be emailed.'})});
  assert.equal(response.status,201);assert.deepEqual(await response.json(),{ok:true});
  await fetchStarted;await new Promise(resolve=>setTimeout(resolve,0));
  assert.ok(logs.includes('{"adminNotify":"failed"}'));
  assert.match(emailPayload.text,/Safe synthetic title/);assert.match(emailPayload.text,/Private information/);
  assert.ok(!emailPayload.text.includes('Private body must not be mailed.'));assert.ok(!emailPayload.text.includes('Reporter note must not be emailed.'));
  assert.ok(!emailPayload.text.includes('private-reporter@example.test'));assert.ok(!emailPayload.text.includes('private-reporter'));
});

test('first-post review alert uses profile name and test-alert endpoint is admin-only',async t=>{
  const store=fixtureStore();
  store.rows.set('alert-first-post',{...storyRow('alert-first-post','member','draft','private'),first_post:true,requested_visibility:'public',moderation_status:'approved',title:'First post title',text:'Story body is excluded from email.'});
  await store.saveProfile('member',{display_name:'Member Profile',country:'South Africa'});
  const sent=[];const tasks=[];
  const routeOptions={
    adminNotifyConfigured:()=>true,
    adminNotify:message=>{sent.push(message);return Promise.resolve('sent');},
    scheduleAdminNotify:(key,builder)=>{const task=Promise.resolve().then(builder).then(message=>sent.push(message));tasks.push(task);},
  };
  const {base,server}=await serverFor(store,undefined,{objectAdminId:'admin-user',routeOptions});t.after(()=>new Promise(resolve=>server.close(resolve)));
  const submit=await fetch(`${base}/api/stories/alert-first-post`,{method:'PUT',headers:{...auth('member'),'content-type':'application/json'},body:JSON.stringify({approve:true,visibility:'public'})});
  assert.equal(submit.status,200);assert.equal((await submit.json()).moderationStatus,'pending_review');
  await Promise.all(tasks);
  const firstPostEmail=sent.find(message=>message.subject==='Story Bridge — a first post awaits your approval');
  assert.ok(firstPostEmail);assert.match(firstPostEmail.text,/First post title/);assert.match(firstPostEmail.text,/Synthetic/);assert.match(firstPostEmail.text,/Member Profile/);assert.match(firstPostEmail.text,/Time:/);assert.ok(!firstPostEmail.text.includes('Story body is excluded'));
  assert.equal((await fetch(`${base}/api/admin/notify-test`,{method:'POST',headers:auth('member')})).status,403);
  const testResponse=await fetch(`${base}/api/admin/notify-test`,{method:'POST',headers:auth('admin-user')});
  assert.equal(testResponse.status,200);assert.deepEqual(await testResponse.json(),{configured:true});
  assert.ok(sent.some(message=>message.subject==='Story Bridge — test alert'));
  const welcomeResponse=await fetch(`${base}/api/account/welcome-complete`,{method:'POST',headers:auth('member')});
  assert.equal(welcomeResponse.status,204);await Promise.all(tasks);
  const welcomeEmail=sent.find(message=>message.subject==='Story Bridge — new member joined');
  assert.ok(welcomeEmail);assert.match(welcomeEmail.text,/Member Profile/);assert.match(welcomeEmail.text,/South Africa/);
  assert.ok(!welcomeEmail.text.includes('member@example.test'));
});

test('account deletion requires a session and removes profile, stories, media files and submitted reports',async t=>{
  const directory=path.join(process.cwd(),'_tmp',`account-delete-${crypto.randomUUID()}`);const store=createFileAccountStore(directory);
  const audioKey=crypto.randomUUID(),imageKey=crypto.randomUUID(),avatarKey=crypto.randomUUID();
  const story=await store.create({...storyRow('account-story','delete-user','shared','public',audioKey),title:'Story to remove'});
  await store.putAudio(audioKey,Buffer.from('audio'));
  await store.putPostImage(imageKey,Buffer.from('image'));
  await store.createPostMedia([{id:crypto.randomUUID(),post_id:story.id,kind:'image',storage_key:imageKey}]);
  await store.putProfileAvatar(avatarKey,Buffer.from('avatar'));
  await store.saveProfile('delete-user',{display_name:'Delete this profile',avatar_key:avatarKey});
  await store.createPostReport({reporter_id:'delete-user',target_type:'post',target_id:'other-post',reason:'other',details:null,status:'open'});
  const {base,server}=await serverFor(store);t.after(()=>{server.close();fs.rmSync(directory,{recursive:true,force:true});});
  assert.equal((await fetch(`${base}/api/stories`).then(r=>r.json())).some(post=>post.id===story.id),true);
  assert.equal((await fetch(`${base}/api/account`,{method:'DELETE'})).status,401);
  const response=await fetch(`${base}/api/account`,{method:'DELETE',headers:auth('delete-user')});assert.equal(response.status,204);
  assert.equal(await store.get(story.id),null);assert.equal(await store.profile('delete-user'),null);assert.deepEqual(await store.listPostMedia(story.id),[]);assert.deepEqual(await store.listOpenPostReports(),[]);
  assert.equal((await fetch(`${base}/api/stories`).then(r=>r.json())).some(post=>post.id===story.id),false,'the cached public feed drops the deleted post at once');
  for(const [folder,key,extension] of [['account-audio',audioKey,'.audio'],['post-media',imageKey,'.webp'],['profile-avatars',avatarKey,'.webp']])assert.equal(fs.existsSync(path.join(directory,folder,`${key}${extension}`)),false);
});
