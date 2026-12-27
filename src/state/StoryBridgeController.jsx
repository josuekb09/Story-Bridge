import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import FeedPage from '../pages/FeedPage.jsx';
import { AppHeader, AppMobileNav } from '../components/AppHeader.jsx';
import { api, apiResponse, apiUpload, ownerToken, setAccountSessionToken, authorizedObjectUrl } from '../lib/api.js';
import { forgetReturnStory, rememberReturnStory, returnStory, RETURN_TO_ASK, takeReturnStory } from '../lib/return-story.js';
import { useNotifications } from '../lib/use-notifications.js';
import { turnOffPhone } from '../lib/phone-notifications.js';
import { ContactQuestion } from '../components/ContactChoice.jsx';
import { EmailQuestion } from '../components/NotificationSettings.jsx';
import { keepsInText } from '../lib/keeps.js';
import { editAiTranslationDraft, translationApprovalCanContinue } from '../translation-draft.js';
import { OBJECT_RECORDS, CULTURAL_GROUP_RECORD, OBJECT_IDS, objectRecordView } from '../object-records.js';
import { prepareImageMetadata, validateTranslationEntry } from '../share-validation.js';
import { useUiLanguage } from '../lib/i18n.js';
import { trackSignup, trackView, trackVisit } from '../lib/analytics.js';
import { audienceFields, requestedAudienceFromStory } from '../audience.js';

const Landing = lazy(() => import('../pages/LandingPage.jsx'));
const SignInPage = lazy(() => import('../pages/SignInPage.jsx'));
const WelcomePage = lazy(() => import('../pages/WelcomePage.jsx'));
const LegalPage = lazy(() => import('../pages/LegalPage.jsx'));
const InfoPage = lazy(() => import('../pages/InfoPage.jsx'));
const AiPage = lazy(() => import('../pages/AiPage.jsx'));
const TryPage = lazy(() => import('../pages/TryPage.jsx'));
const ProfilePage = lazy(() => import('../pages/ProfilePage.jsx'));
const StoryDetailPage = lazy(() => import('../pages/StoryDetailPage.jsx'));
const ObjectsPage = lazy(() => import('../pages/ObjectsPage.jsx'));
const CulturalGroupPage = lazy(() => import('../pages/CulturalGroupPage.jsx'));
const ObjectRecordPage = lazy(() => import('../pages/ObjectRecordPage.jsx'));
const SharePage = lazy(() => import('../pages/SharePage.jsx'));
const ReviewPage = lazy(() => import('../pages/ReviewPage.jsx'));
const WorkspacePage = lazy(() => import('../pages/WorkspacePage.jsx'));
const MyStoriesPage = lazy(() => import('../pages/MyStoriesPage.jsx'));
const AskPage = lazy(() => import('../pages/AskPage.jsx'));
const CheckersPage = lazy(() => import('../pages/CheckersPage.jsx'));
const NotificationsPage = lazy(() => import('../pages/NotificationsPage.jsx'));
const CulturesPage = lazy(() => import('../pages/CulturesPage.jsx'));
const SearchPage = lazy(() => import('../pages/SearchPage.jsx'));
const AdminPostsPage = lazy(() => import('../pages/AdminPostsPage.jsx'));
const ConversationsPage = lazy(() => import('../pages/ConversationsPage.jsx'));
const StorytellerPage = lazy(() => import('../pages/StorytellerPage.jsx'));
const pageLoading = <main className="page-loading" aria-busy="true"><p role="status">Loading page…</p></main>;

// Unsaved share text is kept on this device per account (never files or audio), so a dropped
// connection, a closed tab or a sign-in detour does not lose it. Cleared after saving and on sign-out.
const SHARE_DRAFT_PREFIX = 'story-bridge-share-draft:';
function readShareDraft(userId) { try { const value = JSON.parse(localStorage.getItem(SHARE_DRAFT_PREFIX + userId) || 'null'); return value && typeof value === 'object' && value.form && value.postMeta ? value : null; } catch { return null; } }
function writeShareDraft(userId, value) { try { if (value) localStorage.setItem(SHARE_DRAFT_PREFIX + userId, JSON.stringify(value)); else localStorage.removeItem(SHARE_DRAFT_PREFIX + userId); } catch { /* storage full or blocked */ } }
const EMPTY_POST_META = {title:'',kind:'story',section:'stories',trustLabel:'Told by a community member',licence:'All rights reserved',region:'',people:'',tags:'',sources:'',access:'Public',audience:'private',consentConfirmed:false};
const googleDisplayName = session => {
  const user = session?.user;
  if (user?.app_metadata?.provider !== 'google' && !user?.identities?.some(identity => identity.provider === 'google')) return '';
  const metadata = user.user_metadata || {};
  return [metadata.full_name, metadata.name].find(value => typeof value === 'string' && value.trim())?.trim() || '';
};

export default function App() {
  const { t } = useUiLanguage();
  const pathPage = () => {
    const path = window.location.pathname;
    if (path === '/') return window.history.state?.storyBridgePage || 'landing';
    if (path === '/discover') return 'discover';
    if (path.startsWith('/cultures')) return 'cultures';
    if (path === '/search') return 'search';
    if (path === '/admin') return 'admin';
    if (path === '/listen') return 'listen';
    if (path === '/mine') return 'mine';
    if (path === '/workspace') return 'workspace';
    if (path === '/notifications') return 'notifications';
    if (/^\/messages(\/[^/]+)?$/.test(path)) return 'messages';
    if (path === '/checkers') return 'checkers';
    if (path === '/ask') return 'ask';
    if (path === '/profile') return 'profile';
    if (path === '/share') return 'share';
    if (path === '/objects') return 'objects';
    if (path.startsWith('/objects/')) return `object:${decodeURIComponent(path.slice('/objects/'.length))}`;
    if (path === '/terms') return 'terms';
    if (path === '/privacy') return 'privacy';
    if (path === '/guidelines') return 'guidelines';
    if (path === '/about') return 'about';
    if (path === '/ai') return 'ai';
    if (path === '/try') return 'try';
    if (path === '/start') return 'start';
    if (/^\/stories\/[^/]+$/.test(path)) return 'detail';
    if (/^\/storyteller\/[^/]+$/.test(path)) return 'storyteller';
    return 'not-found';
  };
  const storyIdFromPath = () => {
    const match = window.location.pathname.match(/^\/(?:stories|storyteller)\/([^/]+)$/);
    if (!match) return '';
    try { return decodeURIComponent(match[1]); } catch { return ''; }
  };
  const conversationFromPath = () => { try { return decodeURIComponent(window.location.pathname.match(/^\/messages\/([^/]+)$/)?.[1] || ''); } catch { return ''; } };
  const [page, setPage] = useState(pathPage);
  const [conversationId, setConversationId] = useState(conversationFromPath);
  const [stories, setStories] = useState([]);
  const [storiesCursor, setStoriesCursor] = useState('');
  const [storiesMoreLoading, setStoriesMoreLoading] = useState(false);
  const [storiesMoreError, setStoriesMoreError] = useState('');
  const [mine, setMine] = useState([]);
  const [current, setCurrent] = useState(null);
  const [detailReturnPage, setDetailReturnPage] = useState('discover');
  const [translationStoryId, setTranslationStoryId] = useState('');
  const [error, setError] = useState('');
  const [form, setForm] = useState({ originalLanguage: '', text: '', translationLanguage: '', translation: '', translationOrigin: 'storyteller', translationApproved: false, postAsCommunityMember: false });
  const [translationBusy, setTranslationBusy] = useState(false);
  const [translationError, setTranslationError] = useState('');
  const [file, setFile] = useState(null);
  const [fileKind, setFileKind] = useState('');
  const [audioSaved, setAudioSaved] = useState(false);
  const [captureBusy, setCaptureBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [draftRestored, setDraftRestored] = useState(false);
  const mutationBusyRef = useRef(false), publishingRef = useRef(false);
  const [review, setReview] = useState(null);
  const [reviewAudience, setReviewAudience] = useState('private');
  const [withdrawConfirmationId, setWithdrawConfirmationId] = useState('');
  const [deleteConfirmationId, setDeleteConfirmationId] = useState('');
  const [deletingId, setDeletingId] = useState('');
  const [toast, setToast] = useState('');
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [checkedBy, setCheckedBy] = useState('');
  const [accountConfig, setAccountConfig] = useState(null);
  const [supabase, setSupabase] = useState(null);
  const [session, setSession] = useState(null);
  const [sessionResolved, setSessionResolved] = useState(false);
  const [authEmail, setAuthEmail] = useState('');
  const [authCode, setAuthCode] = useState('');
  const [authStep, setAuthStep] = useState('email');
  const [profileName, setProfileName] = useState('');
  const [profileCountry,setProfileCountry]=useState('');
  const [profileLanguages,setProfileLanguages]=useState('');
  const [profileAvatar,setProfileAvatar]=useState('');
  const [savedProfileName, setSavedProfileName] = useState('');
  const [profileState, setProfileState] = useState('idle');
  const [profileError, setProfileError] = useState('');
  const [listState, setListState] = useState({ stories: 'loading', mine: 'loading' });
  const [listErrors, setListErrors] = useState({ stories: '', mine: '' });
  const [listOwner, setListOwner] = useState('');
  const [profileNotice, setProfileNotice] = useState('');
  const [collectionFilter, setCollectionFilter] = useState('all');
  const [configError, setConfigError] = useState('');
  const [configAttempt, setConfigAttempt] = useState(0);
  const [showSignIn, setShowSignIn] = useState(false);
  const [profileAccountOpen, setProfileAccountOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine);
  const [feedSavedAt, setFeedSavedAt] = useState('');
  const [languageFilter, setLanguageFilter] = useState('all');
  const [regionFilter, setRegionFilter] = useState('all');
  const [audioOnly, setAudioOnly] = useState(false);
  const [shareStep,setShareStep]=useState(1);
  const [shareSubmitError,setShareSubmitError]=useState('');
  const [elder,setElder]=useState(null); // an elder is recorded: { name, audience, questions }, see AskPage
  const [postMeta,setPostMeta]=useState(EMPTY_POST_META);
  const [postImages,setPostImages]=useState([]);
  const [imageDetails,setImageDetails]=useState([]);
  const [objectContext,setObjectContext]=useState(null);
  const [answerContext,setAnswerContext]=useState(null); // the story that the new one answers: { id, title }
  const [objectSettings,setObjectSettings]=useState(null);
  const [objectAccessSaving,setObjectAccessSaving]=useState('');
  const [objectAccessError,setObjectAccessError]=useState('');
  const [museumFilter,setMuseumFilter]=useState('all');
  const [objectTypeFilter,setObjectTypeFilter]=useState('all');
  const [pendingPosts,setPendingPosts]=useState([]);
  const [pendingPostsError,setPendingPostsError]=useState('');
  const [adminAccess,setAdminAccess]=useState('unavailable');
  const [adminBusyId,setAdminBusyId]=useState('');
  const [adminRetry,setAdminRetry]=useState(0);
  const [reviewBaseline, setReviewBaseline] = useState(null);
  const generation = useRef(0);
  const listRequest = useRef({ stories: 0, mine: 0 });
  const storiesCursorRef = useRef('');
  const storiesMoreRequest = useRef(0);
  const storiesMoreSequence = useRef(0);
  const currentSession = useRef('');
  const identityEpoch = useRef(0);
  const pageRef = useRef(page);
  const viewEpoch = useRef(0);
  const detailRequest = useRef(0);
  const profileRequest = useRef(0);
  const mutationRequest = useRef(0);
  const translationRequest = useRef(0);
  const translationBusyRef = useRef(false);
  const emptyForm = { originalLanguage: '', text: '', translationLanguage: '', translation: '', translationOrigin: 'storyteller', translationApproved: false, postAsCommunityMember: false, keeps: [] };
  const [authBusy, setAuthBusy] = useState(false);
  const [welcomeBusy,setWelcomeBusy]=useState(false);
  const [welcomeError,setWelcomeError]=useState('');
  const captureBusyRef = useRef(false);
  const activeIdentity = session?.user?.id || (accountConfig?.account ? '' : 'legacy');

  useEffect(() => {
    if (!accountConfig) return;
    let live=true;
    queueMicrotask(()=>api('/api/objects').then(value=>{if(live)setObjectSettings(value)}).catch(()=>{if(live)setObjectSettings({objects:[],canManage:false,error:true})}));
    return()=>{live=false};
  }, [accountConfig, session?.user?.id, session?.access_token, page]);

  useEffect(()=>{
    let live=true;
    if(!accountConfig?.account||!session?.access_token){setAdminAccess('unavailable');setPendingPosts([]);setPendingPostsError('');return()=>{live=false};}
    setAdminAccess('checking');setPendingPostsError('');setAccountSessionToken(session.access_token);
    api('/api/admin/posts/pending').then(rows=>{if(!Array.isArray(rows))throw new Error('Invalid admin response');if(live){setPendingPosts(rows);setAdminAccess('available');}}).catch(()=>{if(live){setPendingPosts([]);setAdminAccess('unavailable');}});
    return()=>{live=false};
  },[accountConfig?.account,session?.user?.id,session?.access_token,adminRetry,page==='admin']);

  async function moderatePendingPost(postId,action){
    setPendingPostsError('');setAdminBusyId(postId);
    try{await api(`/api/admin/posts/${encodeURIComponent(postId)}/${action}`,{method:'POST'});setPendingPosts(items=>items.filter(item=>item.id!==postId));setToast(action==='approve'?'Published':'Kept private');}
    catch(error){setPendingPostsError(error.message||'The post could not be updated.');}
    finally{setAdminBusyId('');}
  }

  function transitionTo(nextPage, targetStoryId = '') {
    if (pageRef.current !== nextPage) { pageRef.current = nextPage; viewEpoch.current += 1; }
    const currentPath = window.location.pathname;
    const routes = { landing:'/', discover:'/discover', listen:'/listen', mine:'/mine', notifications:'/notifications', checkers:'/checkers', ask:'/ask', workspace:'/workspace', profile:'/profile', share:'/share', objects:'/objects', cultures:'/cultures', search:'/search', admin:'/admin', terms:'/terms', privacy:'/privacy', guidelines:'/guidelines', about:'/about', ai:'/ai', try:'/try', start:'/start' };
    const storyId = targetStoryId || current?.id || storyIdFromPath();
    const route = nextPage === 'not-found'
      ? currentPath
      : nextPage === 'cultures' && currentPath.startsWith('/cultures/')
        ? currentPath
        : nextPage === 'messages' ? (targetStoryId === null ? '/messages' : targetStoryId ? `/messages/${encodeURIComponent(targetStoryId)}` : currentPath.startsWith('/messages/') ? currentPath : '/messages')
        : nextPage === 'storyteller' ? (targetStoryId ? `/storyteller/${encodeURIComponent(targetStoryId)}` : currentPath)
        : nextPage === 'detail' && storyId ? `/stories/${encodeURIComponent(storyId)}` : routes[nextPage] || (nextPage.startsWith('object:') ? `/objects/${encodeURIComponent(nextPage.slice(7))}` : '/');
    // Keep the OAuth callback (?code=… / ?error=…) until Supabase has read it; it is removed after getSession().
    const oauthCallback = /[?&](code|error|error_description)=/.test(window.location.search) ? window.location.search : '';
    const keepSearchQuery = nextPage === 'search' && currentPath === '/search';
    const routeSearch = keepSearchQuery || currentPath === route ? window.location.search : '';
    if (currentPath !== route || window.history.state?.storyBridgePage !== nextPage) window.history[oauthCallback ? 'replaceState' : 'pushState']({ storyBridgePage: nextPage }, '', route + (oauthCallback || routeSearch));
    setPage(nextPage); setConversationId(conversationFromPath());
    if(nextPage==='mine'&&session?.access_token)api('/api/objects').then(setObjectSettings).catch(()=>setObjectSettings({objects:[],canManage:false,error:true}));
  }

  useEffect(() => {
    const onPopState = () => { const next = pathPage(); setConversationId(conversationFromPath()); pageRef.current = next; viewEpoch.current += 1; setPage(next); };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => { window.removeEventListener('online', onOnline); window.removeEventListener('offline', onOffline); };
  }, []);

  useEffect(() => { if (!toast) return undefined; const timer = setTimeout(() => setToast(''), 3500); return () => clearTimeout(timer); }, [toast]);

  function scopeIsCurrent(scope, requireView = true) {
    return activeIdentity === scope.identity && currentSession.current === scope.identity && identityEpoch.current === scope.epoch &&
      (!requireView || (pageRef.current === scope.page && viewEpoch.current === scope.view));
  }

  function captureScope() {
    return { identity: currentSession.current, epoch: identityEpoch.current, page: pageRef.current, view: viewEpoch.current };
  }

  function clearPrivateState(nextPage, storyId = '') {
    mutationRequest.current += 1; profileRequest.current += 1; detailRequest.current += 1;
    setObjectContext(null); setAnswerContext(null); setElder(null);
    mutationBusyRef.current = false; captureBusyRef.current = false;
    translationRequest.current += 1; translationBusyRef.current = false; setTranslationBusy(false); setTranslationError('');
    setCurrent(null); setTranslationStoryId(''); setReview(null); setReviewBaseline(null);
    setForm(emptyForm); setFile(null); setFileKind(''); setAudioSaved(false); setCaptureBusy(false);
    setReviewAudience('private'); setCheckedBy(''); setWithdrawConfirmationId('');
    setProfileName(''); setSavedProfileName(''); setProfileState('idle'); setProfileError(''); setProfileNotice('');
    setError(''); setShareSubmitError(''); setSaving(false);
    transitionTo(nextPage, storyId);
  }

  // The avatar endpoint needs the session token, which an <img src> cannot send.
  // Fetch it with the token and show it from a short-lived blob URL instead.
  async function showAvatar(url) {
    if (!url) { setProfileAvatar(previous => { if (previous?.startsWith('blob:')) URL.revokeObjectURL(previous); return ''; }); return; }
    try {
      const objectUrl = await authorizedObjectUrl(`${url}?v=${Date.now()}`);
      setProfileAvatar(previous => { if (previous?.startsWith('blob:')) URL.revokeObjectURL(previous); return objectUrl; });
    } catch { setProfileAvatar(''); }
  }

  async function loadProfile(identity = currentSession.current, epoch = identityEpoch.current, viewScoped = false) {
    const requestId = ++profileRequest.current;
    const scope = captureScope();
    setProfileState('loading'); setProfileError(''); setProfileNotice('');
    try {
      let profile = await api('/api/account/profile');
      if (currentSession.current !== identity || identityEpoch.current !== epoch || profileRequest.current !== requestId || (viewScoped && !scopeIsCurrent(scope))) return;
      let name = typeof profile?.display_name === 'string' ? profile.display_name.trim() : '';
      const googleName = googleDisplayName(session);
      if (!name && googleName) {
        try {
          const currentProfile = profile;
          const savedProfile = await api('/api/account/profile', { method:'PUT', headers:{'content-type':'application/json'}, body:JSON.stringify({displayName:googleName,country:profile?.country||'',languages:Array.isArray(profile?.languages)?profile.languages:[]}) });
          profile = { ...currentProfile, ...savedProfile, avatar_url:currentProfile?.avatar_url||'' };
          name = typeof profile?.display_name === 'string' ? profile.display_name.trim() : '';
        } catch { name = googleName; }
        if (currentSession.current !== identity || identityEpoch.current !== epoch || profileRequest.current !== requestId || (viewScoped && !scopeIsCurrent(scope))) return;
        if (!name) name = googleName;
      }
      setSavedProfileName(name); setProfileName(name);setProfileCountry(profile.country||'');setProfileLanguages(Array.isArray(profile.languages)?profile.languages.join(', '):'');showAvatar(profile.avatar_url||''); setProfileState('ready');
    } catch {
      if (currentSession.current !== identity || identityEpoch.current !== epoch || profileRequest.current !== requestId || (viewScoped && !scopeIsCurrent(scope))) return;
      setProfileState('error'); setProfileError('Your profile could not be loaded. Try again.');
    }
  }

  useEffect(() => {
    ownerToken();
    if (pageRef.current === 'cultures' || pageRef.current === 'search') refresh('', 'stories');
    let unsubscribe = () => {};
    setConfigError('');
    fetch('/api/account/config').then(response => { if (!response.ok) throw Error('Configuration unavailable'); return response.json(); }).then(async config => {
      if (!config || typeof config.account !== 'boolean') throw Error('Invalid configuration');
      setAccountConfig(config);
      if (config.account) {
        refresh('','stories');
        const { createClient } = await import('@supabase/supabase-js');
        const client = createClient(config.url, config.publishableKey, { auth: { flowType: 'pkce' } });
        setSupabase(client);
        client.auth.getSession().then(({ data,error }) => { const params=new URLSearchParams(window.location.search);const callbackError=params.get('error_description')||params.get('error');if(callbackError)setError('Google sign-in could not be completed. Try again.');if(params.has('code')||params.has('access_token')||params.has('refresh_token')||params.has('error')){history.replaceState(history.state,'',window.location.pathname+window.location.hash)}if(error)setError('Sign-in could not be completed. Try again.');setSession(data.session);setSessionResolved(true); }).catch(() => setSessionResolved(true));
        const { data } = client.auth.onAuthStateChange((_event, next) => { setSession(next); setSessionResolved(true); });
        unsubscribe = () => data.subscription.unsubscribe();
      } else refresh();
    }).catch(() => { setAccountConfig(null); setConfigError('Story Bridge could not load its configuration. Try again.'); });
    return () => unsubscribe();
  }, [configAttempt]);
  useEffect(() => {
    const sessionKey = session?.user?.id || (accountConfig?.account ? '' : 'legacy');
    const identityChanged = currentSession.current !== sessionKey;
    setAccountSessionToken(session?.access_token || '');
    if (identityChanged) {
      currentSession.current = sessionKey;
      identityEpoch.current += 1;
      const initialPublicPage = ['landing','ask','checkers','discover','listen','detail','storyteller','objects','group-record','cultures','search','terms','privacy','guidelines','about','ai','try','start','not-found'].includes(pageRef.current) || pageRef.current.startsWith('object:') ? pageRef.current : ['profile','mine','workspace','notifications','messages','share','admin'].includes(pageRef.current) ? pageRef.current : 'discover';
      const keepPublicObjectRoute = initialPublicPage === 'objects' || initialPublicPage === 'group-record' || initialPublicPage.startsWith('object:');
      const needsWelcome=!!session&&!session.user?.user_metadata?.story_bridge_welcome_completed;
      // Someone who pressed a reaction while signed out goes back to that story. New members answer the welcome page first.
      const backTo = accountConfig?.account && session && !needsWelcome ? takeReturnStory() : '';
      if (backTo === RETURN_TO_ASK) clearPrivateState('ask');
      else if (backTo) clearPrivateState('detail', backTo);
      else clearPrivateState(accountConfig?.account && session && !keepPublicObjectRoute ? (needsWelcome?'welcome':initialPublicPage==='landing'?'discover':initialPublicPage) : initialPublicPage);
      setStories([]); setMine([]); setListOwner('');
      setListState({ stories: 'loading', mine: 'loading' });
      setListErrors({ stories: '', mine: '' });
    }
    generation.current += 1;
    if (session) {
      api('/api/account/claim', { method:'POST' }).catch(() => {});
      refresh(sessionKey);
      if (identityChanged) loadProfile(sessionKey, identityEpoch.current);
    }
    else if (accountConfig && !accountConfig.account) refresh(sessionKey);
    else if (accountConfig?.account) { setListState({ stories: 'loading', mine: 'idle' }); refresh('', 'stories'); }
  }, [session, accountConfig]);
  useEffect(() => {
    if (!accountConfig || page !== 'detail') return undefined;
    if (accountConfig.account && !sessionResolved) return undefined;
    const id = storyIdFromPath();
    if (!id) { setError('This story link is invalid.'); return undefined; }
    if (current?.id === id) return undefined;
    let live = true;
    const requestId = ++detailRequest.current;
    const identity = currentSession.current;
    const epoch = identityEpoch.current;
    setCurrent(null);
    api(`/api/stories/${encodeURIComponent(id)}`).then(story => {
      if (live && currentSession.current === identity && identityEpoch.current === epoch && detailRequest.current === requestId) {
        const activeSessionKey = session?.user?.id || (accountConfig.account ? '' : 'legacy');
        setCurrent({ ...story, _own: !!story.isOwner || listOwner === activeSessionKey && mine.some(item => item.id === id) });
      }
    }).catch(() => {
      if (live && currentSession.current === identity && identityEpoch.current === epoch && detailRequest.current === requestId) setError('This story could not be loaded. It may be private or no longer available.');
    });
    return () => { live = false; };
  }, [page, window.location.pathname, accountConfig, session?.access_token, sessionResolved]);
  useEffect(() => { captureBusyRef.current = captureBusy; }, [captureBusy]);
  useEffect(() => {
    const beforeUnload = event => {
      if (hasUnsavedChanges()) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [page, captureBusy, file, audioSaved, form, review, reviewBaseline, reviewAudience]);

  async function refresh(sessionKey = currentSession.current, onlyKind = '') {
    const loadStories = async () => {
      const requestGeneration = generation.current;
      const requestId = ++listRequest.current.stories;
      setListState(previous => ({ ...previous, stories: 'loading' }));
      setListErrors(previous => ({ ...previous, stories: '' }));
      setStoriesCursor(''); storiesCursorRef.current = ''; setStoriesMoreError(''); storiesMoreRequest.current = 0; setStoriesMoreLoading(false);
      try {
        const response = await apiResponse('/api/stories?limit=12');
        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          throw Error(data.error || `Request failed (${response.status})`);
        }
        const data = await response.json();
        if (!Array.isArray(data)) throw Error('Invalid list response');
        if (generation.current !== requestGeneration || listRequest.current.stories !== requestId || currentSession.current !== sessionKey) return;
        const nextCursor = response.headers.get('x-next-cursor') || '';
        setFeedSavedAt(response.headers.get('x-story-bridge-saved') || '');
        setStories(data); setStoriesCursor(nextCursor); storiesCursorRef.current = nextCursor;
        setListOwner(sessionKey); setListState(previous => ({ ...previous, stories: 'ready' }));
      } catch {
        if (generation.current !== requestGeneration || listRequest.current.stories !== requestId || currentSession.current !== sessionKey) return;
        setListErrors(previous => ({ ...previous, stories: 'This list could not be loaded.' })); setListState(previous => ({ ...previous, stories: 'error' }));
      }
    };
    const load = async (kind, url, setter) => {
      const requestGeneration = generation.current;
      const requestId = ++listRequest.current[kind];
      setListState(previous => ({ ...previous, [kind]: 'loading' }));
      setListErrors(previous => ({ ...previous, [kind]: '' }));
      try {
        const data = await api(url);
        if (!Array.isArray(data)) throw Error('Invalid list response');
        if (generation.current !== requestGeneration || listRequest.current[kind] !== requestId || currentSession.current !== sessionKey) return;
        setter(data); setListOwner(sessionKey); setListState(previous => ({ ...previous, [kind]: 'ready' }));
      } catch {
        if (generation.current !== requestGeneration || listRequest.current[kind] !== requestId || currentSession.current !== sessionKey) return;
        setListErrors(previous => ({ ...previous, [kind]: 'This list could not be loaded.' })); setListState(previous => ({ ...previous, [kind]: 'error' }));
      }
    };
    const jobs = [];
    if (!onlyKind || onlyKind === 'stories') jobs.push(loadStories());
    if (!onlyKind || onlyKind === 'mine') jobs.push(load('mine', '/api/mine', setMine));
    await Promise.all(jobs);
  }

  async function loadMoreStories() {
    const cursor = storiesCursorRef.current;
    if (!cursor || storiesMoreRequest.current) return;
    const moreRequestId = ++storiesMoreSequence.current;
    const requestGeneration = generation.current;
    const requestId = listRequest.current.stories;
    const sessionKey = currentSession.current;
    storiesMoreRequest.current = moreRequestId; setStoriesMoreLoading(true); setStoriesMoreError('');
    try {
      const response = await apiResponse(`/api/stories?limit=12&cursor=${encodeURIComponent(cursor)}`);
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw Error(data.error || `Request failed (${response.status})`);
      }
      const data = await response.json();
      if (!Array.isArray(data)) throw Error('Invalid list response');
      if (generation.current !== requestGeneration || listRequest.current.stories !== requestId || currentSession.current !== sessionKey) return;
      const nextCursor = response.headers.get('x-next-cursor') || '';
      setStories(previous => [...previous, ...data.filter(item => !previous.some(existing => existing.id === item.id))]);
      setStoriesCursor(nextCursor); storiesCursorRef.current = nextCursor;
    } catch {
      if (generation.current === requestGeneration && listRequest.current.stories === requestId && currentSession.current === sessionKey) setStoriesMoreError('More stories could not be loaded. Try again.');
    } finally {
      if (storiesMoreRequest.current === moreRequestId) { storiesMoreRequest.current = 0; setStoriesMoreLoading(false); }
    }
  }

  useEffect(() => {
    if ((page === 'cultures' || page === 'search') && storiesCursor) void loadMoreStories();
  }, [page, storiesCursor]);

  const onCaptureBusyChange = useCallback(busy => setCaptureBusy(busy), []);
  const onAudioChange = useCallback((nextFile, kind) => {
    setFile(nextFile);
    setFileKind(kind || '');
    setAudioSaved(false);
  }, []);

  async function sendEmailCode(event) {
    event.preventDefault(); setError(''); setAuthBusy(true);
    try{const {error:cause}=await supabase.auth.signInWithOtp({email:authEmail.trim(),options:{shouldCreateUser:true,emailRedirectTo:window.location.origin}});if(cause)throw cause;setAuthStep('code')}catch(cause){setError(/rate|too many/i.test(cause.message)?'Too many code requests. Wait before trying again.':'If this address can receive a sign-in code, it will arrive shortly. Check the address and try again.')}finally{setAuthBusy(false)}
  }
  async function verifyEmailCode(event) {
    event.preventDefault(); setError(''); setAuthBusy(true);
    try{const {error:cause}=await supabase.auth.verifyOtp({email:authEmail.trim(),token:authCode.trim(),type:'email'});if(cause)throw cause;}catch(cause){setError(/rate|too many/i.test(cause.message)?'Too many attempts. Wait before trying again.':'That code is incorrect or expired. Request a new code and try again.')}finally{setAuthBusy(false)}
  }
  async function resendEmailCode(){await sendEmailCode({preventDefault(){}})}
  async function saveShareAuthorName(value) {
    const displayName = String(value || '').trim();
    if (!displayName) throw new Error('Display name is required.');
    const profile = await api('/api/account/profile', { method:'PUT', headers:{'content-type':'application/json'}, body:JSON.stringify({displayName,country:profileCountry,languages:profileLanguages.split(',').map(item=>item.trim()).filter(Boolean)}) });
    const savedName = typeof profile?.display_name === 'string' ? profile.display_name.trim() : '';
    if (!savedName) throw new Error('Display name could not be saved.');
    setSavedProfileName(savedName); setProfileName(savedName); setProfileCountry(profile.country||''); setProfileLanguages((profile.languages||[]).join(', '));
    return savedName;
  }
  async function completeWelcome(values){setWelcomeBusy(true);setWelcomeError('');try{const profile=await api('/api/account/profile',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({displayName:values.displayName,country:values.country,languages:values.languages})});if(values.photo){const body=new FormData();body.append('avatar',values.photo);await api('/api/account/profile/avatar',{method:'POST',body});}trackSignup();const {error:cause}=await supabase.auth.updateUser({data:{story_bridge_welcome_completed:true,terms_accepted_at:new Date().toISOString(),privacy_accepted_at:new Date().toISOString()}});if(cause)throw cause;await api('/api/account/welcome-complete',{method:'POST'}).catch(()=>{});setSavedProfileName(profile.display_name||'');setProfileName(profile.display_name||'');setProfileCountry(profile.country||'');setProfileLanguages((profile.languages||[]).join(', '));(values.photo&&showAvatar('/api/account/profile/avatar'));setShowSignIn(false);const backTo=takeReturnStory();if(backTo===RETURN_TO_ASK)transitionTo('ask');else if(backTo)transitionTo('detail',backTo);else transitionTo('discover')}catch{setWelcomeError('Your welcome details could not be saved. Try again.');}finally{setWelcomeBusy(false)}}
  async function signOut(global=false) {
    if (hasUnsavedChanges() && !window.confirm('You have unsaved changes. Sign out and discard them?')) return;
    if (!supabase) return;
    // This phone stops receiving messages for the account that leaves. Signing out never waits long for it.
    await Promise.race([turnOffPhone({ everywhere: global === true }), new Promise(resolve => setTimeout(resolve, 3000))]);
    const oldIdentity = currentSession.current;
    currentSession.current = ''; identityEpoch.current += 1; setAccountSessionToken('');
    setAuthStep('email'); setAuthEmail(''); setAuthCode('');
    setStories([]); setMine([]); setListOwner('');
    clearPrivateState('landing');
    try {
      const { error: cause } = await supabase.auth.signOut(global?{scope:'global'}:undefined);
      if (cause) {
        currentSession.current = oldIdentity; identityEpoch.current += 1; setAccountSessionToken(session?.access_token || '');
        clearPrivateState('workspace'); setListState({ stories:'loading', mine:'loading' }); setListOwner('');
        setError('Sign out could not be completed. Try again.'); refresh(oldIdentity); loadProfile(oldIdentity, identityEpoch.current);
        return;
      }
      if (oldIdentity) writeShareDraft(oldIdentity, null);
      setSession(null); setShowSignIn(true); transitionTo('landing');
    } catch {
      currentSession.current = oldIdentity; identityEpoch.current += 1; setAccountSessionToken(session?.access_token || '');
      clearPrivateState('workspace'); setListState({ stories:'loading', mine:'loading' }); setListOwner('');
      setError('Sign out could not be completed. Try again.'); refresh(oldIdentity); loadProfile(oldIdentity, identityEpoch.current);
    }
  }
  async function deleteAccount() {
    try { await api('/api/account',{method:'DELETE'}); void turnOffPhone(); writeShareDraft(session?.user?.id || '', null); }
    catch(cause) { setProfileError(cause.message||'Your account could not be deleted. Try again.');return false; }
    try { await supabase?.auth.signOut({scope:'local'}); } catch { /* The server already deleted this account. */ }
    currentSession.current='';identityEpoch.current+=1;setAccountSessionToken('');setSession(null);setShowSignIn(true);
    setStories([]);setMine([]);setListOwner('');setListState({stories:'loading',mine:'idle'});
    clearPrivateState('landing');setToast('Account deleted');return true;
  }
  async function saveProfile(event) {
    event.preventDefault();
    if (profileState !== 'ready') return;
    const scope = captureScope(); const requestId = ++profileRequest.current; const submittedName = profileName;
    setProfileState('saving'); setProfileError(''); setProfileNotice('');
    try {
      const profile = await api('/api/account/profile', { method:'PUT', headers:{'content-type':'application/json'}, body:JSON.stringify({displayName:submittedName,country:profileCountry,languages:profileLanguages.split(',').map(item=>item.trim()).filter(Boolean)}) });
      // Always leave the saving state for the latest request, even if the view changed meanwhile.
      if (profileRequest.current !== requestId) return false;
      const savedName = typeof profile?.display_name === 'string' ? profile.display_name : '';
      setSavedProfileName(savedName); setProfileName(savedName);
      if (typeof profile?.country === 'string') setProfileCountry(profile.country);
      if (Array.isArray(profile?.languages)) setProfileLanguages(profile.languages.join(', '));
      setProfileState('ready');
      if (scopeIsCurrent(scope)) { await refresh(scope.identity); setProfileNotice('Profile saved.'); setToast('Profile saved'); }
      return true;
    } catch {
      if (profileRequest.current !== requestId) return false;
      setProfileState('ready'); setProfileError('Your profile could not be saved. Try again.');
      return false;
    }
  }
  function openSettings() { setProfileAccountOpen(true); navigate('profile'); }
  const objectTitle = page.startsWith('object:') ? OBJECT_RECORDS.find(record => record.id === page.slice(7))?.title : '';
  const documentTitle = showSignIn && !session ? 'Sign in — Story Bridge' : page === 'detail' && current?.status === 'shared' && current?.visibility === 'public'
    ? `${current.title || 'Story'} — Story Bridge`
    : page.startsWith('object:') ? `${objectTitle || 'Objects'} — Story Bridge`
      : ({ landing: 'Story Bridge — Your story, in your own voice', messages: 'Messages — Story Bridge', storyteller: 'A storyteller — Story Bridge', discover: 'Discover — Story Bridge', listen: 'Discover — Story Bridge', try: 'Try it — Story Bridge', cultures: 'Cultures — Story Bridge', search: 'Search — Story Bridge', admin: 'Admin — Story Bridge', share: 'Share a story — Story Bridge', mine: 'My stories — Story Bridge', workspace: 'My workspace — Story Bridge', profile: 'Profile — Story Bridge', review: 'Review — Story Bridge', detail: 'Story — Story Bridge', objects: 'Objects — Story Bridge', 'group-record': 'Luluwa — Story Bridge', terms: 'Terms — Story Bridge', privacy: 'Privacy — Story Bridge', guidelines: 'Community guidelines — Story Bridge', about: 'About — Story Bridge', start: 'Start here — Story Bridge', 'not-found': 'Page not found — Story Bridge', welcome: 'Welcome — Story Bridge' }[page] || 'Story Bridge');
  useEffect(() => { document.title = documentTitle; }, [documentTitle]);
  useEffect(() => { trackVisit(); }, []);
  useEffect(() => { trackView(window.location.pathname); }, [page]);
  // Autosave share text (debounced) and restore it when the share page opens empty.
  const shareUserId = session?.user?.id || '';
  useEffect(() => {
    if (page !== 'share' || !shareUserId) return undefined;
    const hasText = Object.values(form).some(value => typeof value === 'string' && value.trim()) || ['title','region','people','tags','sources'].some(key => String(postMeta[key] || '').trim());
    const timer = setTimeout(() => writeShareDraft(shareUserId, hasText ? { form: { ...form, translationApproved: false }, postMeta, answersTo: answerContext, elder, savedAt: Date.now() } : null), 500);
    return () => clearTimeout(timer);
  }, [page, shareUserId, form, postMeta, answerContext, elder]);
  useEffect(() => {
    if (page !== 'share' || !shareUserId) return;
    if (JSON.stringify(form) !== JSON.stringify(emptyForm) || JSON.stringify(postMeta) !== JSON.stringify(EMPTY_POST_META)) return;
    const saved = readShareDraft(shareUserId);
    if (!saved) return;
    setForm({ ...emptyForm, ...saved.form, translationApproved: false });
    setPostMeta({ ...EMPTY_POST_META, ...saved.postMeta });
    setAnswerContext(current => current || (typeof saved.answersTo?.id === 'string' ? { id: saved.answersTo.id, title: String(saved.answersTo.title || '') } : null));
    setElder(current => current || (typeof saved.elder?.name === 'string' && Array.isArray(saved.elder.questions) ? { ...saved.elder, applied: true, restored: true } : null));
    setDraftRestored(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, shareUserId]);
  // What was agreed with the person fills the form once, after any saved draft is back.
  useEffect(() => {
    if (page !== 'share' || !elder || elder.applied) return;
    setPostMeta(meta => ({ ...meta, people: elder.name, audience: elder.audience }));
    setElder({ ...elder, applied: true });
  }, [page, elder]);
  const notifications = useNotifications(session?.user?.id || '');
  const policyFooter = <footer className="site-policy-footer"><span>{t('footer.tagline')}</span><nav aria-label={t('policy.navLabel')}><a href="/about">{t('footer.about')}</a><span aria-hidden="true"> · </span><a href="/ai">{t('footer.ai')}</a><span aria-hidden="true"> · </span><a href="/ask">{t('ask.footer')}</a><span aria-hidden="true"> · </span><a href="/checkers">{t('check.footer')}</a><span aria-hidden="true"> · </span><a href="/guidelines">{t('policy.guidelines')}</a><span aria-hidden="true"> · </span><a href="/terms">{t('policy.terms')}</a><span aria-hidden="true"> · </span><a href="/privacy">{t('policy.privacy')}</a></nav></footer>;
  const signInToReact = storyId => { rememberReturnStory(storyId); setShowSignIn(true); window.scrollTo(0, 0); };
  const appHeader = <AppHeader page={page} signedIn={!!session} accountEnabled={!!accountConfig?.account} adminEnabled={adminAccess==='available'} profileName={profileName || savedProfileName} profileAvatar={profileAvatar} onNavigate={navigate} onSignIn={() => setShowSignIn(true)} onSignOut={signOut} onSettings={openSettings} notifications={notifications}/>;
  const mobileNav = <AppMobileNav page={page} onNavigate={navigate}/>;
  if (!accountConfig) return <div className="app">{appHeader}{!isOnline && <p className="offline-banner" role="status">You’re offline. Some app files may still be available on this device.</p>}<main>{configError ? <section className="panel" role="alert"><h1>Story Bridge is unavailable</h1><p>{configError}</p><button className="secondary" onClick={() => setConfigAttempt(value => value + 1)}>Try again</button></section> : <p>Loading Story Bridge…</p>}</main>{policyFooter}{mobileNav}</div>;
  if(page==='about'||page==='start')return <div className="app">{appHeader}<Suspense fallback={pageLoading}><InfoPage type={page} navigate={navigate}/></Suspense>{policyFooter}{mobileNav}</div>;
  if(page==='ai')return <div className="app">{appHeader}<Suspense fallback={pageLoading}><AiPage/></Suspense>{policyFooter}{mobileNav}</div>;
  if(page==='try')return <div className="app">{appHeader}<Suspense fallback={pageLoading}><TryPage/></Suspense>{policyFooter}{mobileNav}</div>;
  if(page==='terms'||page==='privacy'||page==='guidelines')return <div className="app">{appHeader}<Suspense fallback={pageLoading}><LegalPage type={page} onBack={()=>transitionTo('landing')}/></Suspense>{policyFooter}{mobileNav}</div>;
  // Private pages need a session: show the sign-in screen instead of an empty "could not be loaded" list.
  const privatePage = ['workspace', 'notifications', 'messages', 'mine', 'review', 'profile', 'share','admin'].includes(page);
  if (accountConfig.account && !session && (showSignIn || privatePage)) return <div className="app">{appHeader}<Suspense fallback={pageLoading}><SignInPage accountConfig={accountConfig} authStep={authStep} authBusy={authBusy} authEmail={authEmail} setAuthEmail={setAuthEmail} setAuthCode={setAuthCode} authCode={authCode} sendEmailCode={sendEmailCode} resendEmailCode={resendEmailCode} verifyEmailCode={verifyEmailCode} supabase={supabase} setError={setError} setAuthBusy={setAuthBusy} setAuthStep={setAuthStep} toReact={!!returnStory() && returnStory() !== RETURN_TO_ASK} setShowSignIn={value => { setShowSignIn(value); if (!value) forgetReturnStory(); if (!value && privatePage) transitionTo('landing'); }} error={error} dismissError={() => setError('')}/></Suspense>{policyFooter}{mobileNav}</div>;
  if (page === 'not-found') return <div className="app">{appHeader}<main><section className="panel"><h1>{t('visit.notFound')}</h1><p>{t('visit.notFoundHelp')}</p><a href="/discover" onClick={event => { event.preventDefault(); transitionTo('discover'); }}><span>{t('visit.toStories')}</span></a></section></main>{policyFooter}{mobileNav}</div>;
  if (accountConfig.account&&session&&page==='welcome')return <div className="app">{appHeader}<Suspense fallback={pageLoading}><WelcomePage saving={welcomeBusy} error={welcomeError} initialDisplayName={profileName||googleDisplayName(session)} onComplete={completeWelcome}/></Suspense>{policyFooter}{mobileNav}</div>;
   if (accountConfig.account && !session && page==='landing') return <div className="app">{appHeader}<Suspense fallback={pageLoading}><Landing showSignIn repoUrl="https://github.com/josuekb09/Story-Bridge" onListen={()=>transitionTo('listen')} onStory={showStory} onObjects={()=>transitionTo('objects')} onShare={()=>setShowSignIn(true)} onCulture={openCulture} onSignIn={()=>setShowSignIn(true)}/></Suspense>{policyFooter}{mobileNav}</div>;
  if (currentSession.current !== activeIdentity) return <div className="app">{appHeader}<main><p role="status">Loading your account…</p></main>{policyFooter}{mobileNav}</div>;

  function navigate(nextPage) {
    if (nextPage === 'messages' && page === 'messages') { openConversation(''); return; }
    if (nextPage === page) return;
    if (saving || profileState === 'saving') return;
    if (hasUnsavedChanges()) {
      const message = page === 'share' && (captureBusy || captureBusyRef.current)
        ? 'A recording is in progress. Leaving will stop and discard this unsaved audio and other changes. Continue?'
        : page === 'share' && file && !audioSaved
          ? 'You have unsaved audio and story changes. Leaving this screen will discard it and those changes. Continue?'
          : 'You have unsaved changes. Leaving this screen will discard them. Continue?';
      if (!window.confirm(message)) return;
      if (page === 'share') { setAnswerContext(null); setElder(null); setForm(emptyForm); setFile(null); setFileKind(''); setAudioSaved(false); setShareStep(1);setPostMeta(EMPTY_POST_META);setPostImages([]);setImageDetails([]);setShareSubmitError(''); }
      if (page === 'review') setReviewBaseline({ text: review?.text || '', translation: review?.translation || '', audience: reviewAudience });
      if (page === 'profile') setProfileName(savedProfileName);
    }

    if (page === 'profile' && nextPage !== 'profile' && profileState === 'loading') { profileRequest.current += 1; setProfileState('idle'); }
    forgetReturnStory();
    transitionTo(nextPage);
    setError('');
    if (nextPage !== 'share') setShareSubmitError('');
    if (nextPage === 'listen' || nextPage === 'discover' || nextPage === 'mine' || nextPage === 'workspace' || nextPage === 'cultures' || nextPage === 'search') refresh();
    if (nextPage === 'profile' && profileState === 'idle') loadProfile(currentSession.current, identityEpoch.current, true);
  }

  function openCulture(id) {
    const route = `/cultures/${encodeURIComponent(id)}`;
    if (pageRef.current !== 'cultures') { pageRef.current = 'cultures'; viewEpoch.current += 1; }
    window.history.pushState({ storyBridgePage: 'cultures' }, '', route);
    setPage('cultures');
    window.scrollTo?.(0, 0);
  }

  function hasUnsavedChanges() {
    if (page === 'share') return captureBusy || captureBusyRef.current || JSON.stringify(form) !== JSON.stringify(emptyForm) || JSON.stringify(postMeta)!==JSON.stringify(EMPTY_POST_META) || postImages.length>0 || !!(file && !audioSaved);
    if (page === 'review' && review && reviewBaseline) return review.text !== reviewBaseline.text || review.translation !== reviewBaseline.translation || JSON.stringify(review.keeps || []) !== JSON.stringify(reviewBaseline.keeps || []) || reviewAudience !== reviewBaseline.audience;
    if (page === 'profile' && ['ready','saving'].includes(profileState)) return profileName !== savedProfileName;
    return false;
  }

  function discardRestoredDraft() {
    writeShareDraft(shareUserId, null);
    setForm(emptyForm); setPostMeta(EMPTY_POST_META); setShareStep(1); setDraftRestored(false); setAnswerContext(null);
    setElder(current => current && !current.restored ? { ...current, applied: false } : null);
  }

  function change(key, value) {
    setForm(previous => {
      if (key === 'translation' && previous.translationOrigin === 'ai_draft') return editAiTranslationDraft(previous, value);
      if (key === 'translation') return { ...previous, translation: value, translationOrigin: 'storyteller', translationApproved: false };
      if (key === 'translationLanguage') return { ...previous, translationLanguage: value, translationApproved: false };
      return { ...previous, [key]: value };
    });
  }

  async function requestTranslationDraft() {
    if (translationBusyRef.current) return;
    translationBusyRef.current = true;
    const scope = captureScope(); const requestId = ++translationRequest.current;
    setTranslationBusy(true); setTranslationError('');
    try {
      const draft = await api('/api/translation-draft', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: form.text, originalLanguage: form.originalLanguage, targetLanguage: form.translationLanguage, ...(form.keeps?.length ? { keeps: keepsInText(form.text, form.keeps) } : {}) }) });
      if (!scopeIsCurrent(scope) || requestId !== translationRequest.current || shareStep !== 3) return;
      setForm(previous => ({ ...previous, translation: draft.translation, translationOrigin: 'ai_draft', translationApproved: false }));
    } catch (cause) { if (scopeIsCurrent(scope) && requestId === translationRequest.current) setTranslationError(cause.status === 502 ? `${cause.message}\nTip: readers can still read your story in their language with the 'Read in…' button.` : cause.message); }
    finally { if (requestId === translationRequest.current) { translationBusyRef.current = false; setTranslationBusy(false); } }
  }

  async function deleteStory(story) {
    setDeletingId(story.id); setError('');
    try {
      await api(`/api/stories/${story.id}`, { method: 'DELETE' });
      setMine(list => list.filter(item => item.id !== story.id));
      setStories(list => list.filter(item => item.id !== story.id));
      setDeleteConfirmationId(''); setWithdrawConfirmationId('');
      if (current?.id === story.id) { setCurrent(null); transitionTo('mine'); }
      setToast('Story deleted');
    } catch (cause) { setError(cause.message || 'The story could not be deleted. Try again.'); }
    finally { setDeletingId(''); }
  }

  async function changeAvatar(file) {
    if (!file) return;
    setAvatarBusy(true); setProfileError('');
    try {
      const body = new FormData(); body.append('avatar', file);
      await api('/api/account/profile/avatar', { method: 'POST', body });
      await showAvatar('/api/account/profile/avatar');
      await refresh(currentSession.current);
      setToast('Photo updated');
    } catch { setProfileError('Your photo could not be saved. Use a JPEG, PNG or WebP under 2 MB.'); }
    finally { setAvatarBusy(false); }
  }

  async function withdrawStory(story) {
    const scope = captureScope();
    try { const updated = await update(story.id, { withdraw: true }); if (updated && scopeIsCurrent(scope)) setWithdrawConfirmationId(''); }
    catch (cause) { if (scopeIsCurrent(scope)) setError(cause.message); }
  }

  async function createDraft(event) {
    event.preventDefault();
    if (mutationBusyRef.current) return;
    const scope = captureScope(); const requestId = ++mutationRequest.current;
    mutationBusyRef.current = true;
    setError('');
    setShareSubmitError('');
    setSaving(true);
    if (form.translationOrigin === 'ai_draft' && !form.translationApproved) { setShareSubmitError('Approve the AI draft before saving it.'); mutationBusyRef.current = false; setSaving(false); return; }
    const formData = new FormData();
    Object.entries(form).filter(([key]) => !['translationOrigin','translationApproved','keeps'].includes(key)).forEach(([key, value]) => formData.append(key, String(value)));
    formData.append('translationOrigin', form.translationOrigin === 'ai_draft' ? 'ai_approved' : 'storyteller');
    formData.append('translationApproved', String(form.translationApproved));
    const keeps = keepsInText(form.text, form.keeps);
    if (keeps.length) formData.append('keeps', JSON.stringify(keeps));
    Object.entries(postMeta).filter(([key])=>!['sources','access','audience'].includes(key)).forEach(([key,value])=>formData.append(key,String(value)));
    const selectedAudience = audienceFields(postMeta.audience || 'private');
    formData.append('access', selectedAudience.access);
    formData.append('requestedVisibility', selectedAudience.requestedVisibility);
    const sources=postMeta.sources.split('\n').map(line=>line.trim()).filter(Boolean).map(line=>{const split=line.indexOf('|');return split<0?{label:line,url:line}:{label:line.slice(0,split).trim(),url:line.slice(split+1).trim()};});
    formData.append('sources',JSON.stringify(sources));
    formData.append('imageMetadata',JSON.stringify(prepareImageMetadata(imageDetails, postMeta.title)));
    postImages.forEach(image=>formData.append('images',image));
    if (objectContext && OBJECT_IDS.includes(objectContext.id)) formData.append('objectId', objectContext.id);
    if (answerContext) formData.append('answersTo', answerContext.id);
    if (file) formData.append('audio', file);
    const userAtSubmit = session?.user?.id || '';
    try {
      const withFiles = !!file || postImages.length > 0;
      if (withFiles) setUploadProgress(0);
      const story = withFiles ? await apiUpload('/api/stories', formData, value => setUploadProgress(value)) : await api('/api/stories', { method: 'POST', body: formData });
      if (userAtSubmit) writeShareDraft(userAtSubmit, null);
      setDraftRestored(false); setAnswerContext(null); setElder(null);
      if (!scopeIsCurrent(scope) || mutationRequest.current !== requestId) return;
      const savedAudio = !!file && !!story.audio;
      setForm(emptyForm); setFile(null); setFileKind(''); setPostImages([]); setImageDetails([]);setPostMeta(EMPTY_POST_META);setShareStep(1);setShareSubmitError('');
      setAudioSaved(savedAudio);
      setReview({ ...story, audioSaved: savedAudio, ...(story.keepsSaved === false ? { keeps } : {}) });
      setReviewBaseline({ text: story.text || '', translation: story.translation || '', keeps: story.keeps || [], audience: postMeta.audience || 'private' });
      setReviewAudience(postMeta.audience || 'private');
      // Open the review straight away: the draft is saved. Waiting for refresh() first let the
      // view scope change, so the user was sent back to step 1 and thought nothing was saved.
      transitionTo('review');
      if (story.keepsSaved === false) setError(t('nebius.keep.notSaved'));
      setToast('Draft saved');
      refresh().catch(() => {});
    } catch (cause) {
      if (scopeIsCurrent(scope) && mutationRequest.current === requestId) setShareSubmitError(cause.message || 'Your story could not be saved. Try again.');
    } finally {
      setUploadProgress(null);
      if (identityEpoch.current === scope.epoch && currentSession.current === scope.identity && mutationRequest.current === requestId) {
        mutationBusyRef.current = false; setSaving(false);
      }
    }
  }

  async function update(id, body) {
    if (mutationBusyRef.current) return null;
    const scope = captureScope(); const requestId = ++mutationRequest.current;
    mutationBusyRef.current = true;
    setSaving(true);
    try {
      const story = await api(`/api/stories/${id}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      if (!scopeIsCurrent(scope) || mutationRequest.current !== requestId) return null;
      if (scope.page === 'review' && review?.id === id) {
        setReview(story.keepsSaved === false ? { ...story, keeps: body.keeps || review.keeps } : story); setReviewBaseline({ text: story.text || '', translation: story.translation || '', keeps: story.keeps || [], audience: requestedAudienceFromStory(story) });
      }
      if (current?.id === id) setCurrent({ ...story, _own: current._own });
      await refresh(scope.identity);
      return story;
    } finally {
      if (identityEpoch.current === scope.epoch && currentSession.current === scope.identity && mutationRequest.current === requestId) {
        mutationBusyRef.current = false; setSaving(false);
      }
    }
  }

  async function changeAuthorVisibility(story, showName) {
    try {
      const saved = await update(story.id, { showName });
      if (saved) setToast(showName ? 'Your name and photo now appear on this post' : 'This post will appear as Community member');
    } catch (cause) { setError(cause.message || 'The author choice could not be saved.'); }
  }

  function pendingReviewEdits() {
    if (!review) return {};
    const saved = reviewBaseline;
    const edits = {};
    if (!saved || review.text !== saved.text) edits.text = review.text;
    if (!saved || review.translation !== saved.translation) { edits.translation = review.translation; edits.translationOrigin = 'storyteller'; }
    if (!saved || review.translationLanguage !== saved.translationLanguage) edits.translationLanguage = review.translationLanguage;
    const keeps = keepsInText(review.text, review.keeps);
    if (JSON.stringify(keeps) !== JSON.stringify(saved?.keeps || [])) edits.keeps = keeps;
    return edits;
  }

  async function saveReviewChanges(extra = {}) {
    const translationError = validateTranslationEntry({
      originalText: review?.text,
      originalLanguage: review?.originalLanguage,
      translation: review?.translation,
      translationLanguage: review?.translationLanguage,
    });
    if (translationError) throw new Error(translationError);
    return update(review.id, { ...pendingReviewEdits(), ...extra });
  }

  async function saveReviewEdits(extra = {}) {
    const scope = captureScope();
    try {
      const saved = await saveReviewChanges(extra);
      if (saved?.keepsSaved === false && scopeIsCurrent(scope)) setError(t('nebius.keep.notSaved'));
      return saved;
    }
    catch (cause) { if (scopeIsCurrent(scope)) setError(cause.message); return null; }
  }

  async function saveReview(approve, openToAnyone = '', comments = '') {
    if (mutationBusyRef.current || publishingRef.current) return;
    const scope = captureScope();
    publishingRef.current = true;
    try {
      setError('');
      // Saved first: a story must never be public for a moment with another rule for comments.
      if (approve && comments) {
        setSaving(true);
        try { await api(`/api/stories/${review.id}/comments`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode: comments }) }); }
        catch (cause) { if (cause.data?.code !== 'not_ready') throw Error(t('messages.modeFailed')); }
        if (!scopeIsCurrent(scope)) return;
      }
      const saved = await saveReviewChanges({ ...audienceFields(openToAnyone === 'not_sure' ? 'private' : reviewAudience), approve, ...(openToAnyone ? { openToAnyone } : {}) });
      if (saved && scopeIsCurrent(scope)) { transitionTo('mine'); if (saved.keepsSaved === false) setError(t('nebius.keep.notSaved')); }
    } catch (cause) { if (scopeIsCurrent(scope)) { setSaving(false); setError(cause.message); } }
    finally { publishingRef.current = false; }
  }

  async function startReview(story) {
    const scope=captureScope(); const requestId=++detailRequest.current;
    try {
      const fullStory=await api(`/api/stories/${story.id}`);
      if(!scopeIsCurrent(scope)||detailRequest.current!==requestId)return;
      const requestedAudience = requestedAudienceFromStory(fullStory);
      setReview(fullStory);setCurrent(fullStory);setReviewAudience(requestedAudience);
      setReviewBaseline({text:fullStory.text||'',translation:fullStory.translation||'',translationLanguage:fullStory.translationLanguage||'',keeps:fullStory.keeps||[],audience:requestedAudience});
      setWithdrawConfirmationId('');setCheckedBy(fullStory.checkedBy||'');transitionTo('review');
    } catch(cause) { if(scopeIsCurrent(scope)&&detailRequest.current===requestId)setError(cause.message); }
  }

  async function showStory(story, own = false) {
    setDetailReturnPage(pageRef.current === 'detail' ? detailReturnPage : pageRef.current);
    const scope = captureScope(); const requestId = ++detailRequest.current;
    try {
      const fullStory = await api(`/api/stories/${story.id}`);
      if (!scopeIsCurrent(scope) || detailRequest.current !== requestId) return;
      const activeKey = session?.user?.id || (accountConfig?.account ? '' : 'legacy');
      const ownsPost = own || !!fullStory.isOwner || (listOwner === activeKey && mine.some(item => item.id === fullStory.id));
      setCurrent({ ...fullStory, _own: ownsPost });
      setTranslationStoryId('');
      transitionTo('detail', story.id);
    } catch (cause) { if (scopeIsCurrent(scope) && detailRequest.current === requestId) setError(cause.message); }
  }

  const activeSessionKey = session?.user?.id || (accountConfig.account ? '' : 'legacy');
  const visibleMine = listOwner === activeSessionKey ? mine : [];
  const visibleStories = listOwner === activeSessionKey ? stories : [];
  const publicStories = visibleStories;
  const ownedStoryIds = new Set(visibleMine.map(story=>story.id));
  const category = story => story.status === 'withdrawn' ? 'withdrawn' : story.status === 'shared' && story.visibility === 'public' ? 'public' : story.status === 'shared' ? 'private' : 'draft';
  const sortedMine = [...visibleMine].sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  const counts = { drafts: visibleMine.filter(item => category(item) === 'draft').length, public: visibleMine.filter(item => category(item) === 'public').length, private: visibleMine.filter(item => category(item) === 'private').length, withdrawn: visibleMine.filter(item => category(item) === 'withdrawn').length };
  const draftStories = sortedMine.filter(item => category(item) === 'draft');
  const retryList = kind => refresh(currentSession.current, kind);
  const filteredStories=visibleStories.filter(story=>(languageFilter==='all'||story.originalLanguage===languageFilter)&&(regionFilter==='all'||story.region===regionFilter)&&(audioOnly?story.audio:true));
  const objectAccess = id => objectSettings?.objects?.find(item=>item.id===id)?.access || OBJECT_RECORDS.find(item=>item.id===id)?.access || 'Public';
  const publicObjects=OBJECT_RECORDS.map(record=>objectRecordView({...record,access:objectAccess(record.id)}, { owner: !!session?.user?.id }));
  const visibleObjects=publicObjects.filter(record=>(museumFilter==='all'||record.holderToday===museumFilter)&&(objectTypeFilter==='all'||record.whatItIs===objectTypeFilter));
  const museumChoices=[...new Set(OBJECT_RECORDS.map(record=>record.holderToday))];
  const typeChoices=[...new Set(OBJECT_RECORDS.map(record=>record.whatItIs))];
  const objectStories = objectId => [...new Map([...visibleMine,...visibleStories].filter(story=>story.objectId===objectId).map(story=>[story.id,story])).values()];
  function openConversation(id) { transitionTo('messages', id || null); window.scrollTo?.(0, 0); }
  async function saveObjectAccess(id, access) {
    setObjectAccessSaving(id); setObjectAccessError('');
    try { await api(`/api/objects/${id}/access`,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({access})}); setObjectSettings(value=>({...value,objects:value.objects.map(item=>item.id===id?{...item,access}:item)})); }
    catch(cause){setObjectAccessError(cause.message)} finally{setObjectAccessSaving('')}
  }
  function addVoiceToObject(record) {
    setObjectContext(record);
    setForm({ ...emptyForm, originalLanguage: '' });
    setShareStep(1);
    setError('');
    transitionTo('share');
  }

  // The link is saved with the new story, and shown once that story is public.
  function recordElder(value) {
    setObjectContext(null); setAnswerContext(null); setElder(value); setShareStep(1); setError('');
    transitionTo('share'); window.scrollTo?.(0, 0);
  }

  function answerStory(story) {
    if (accountConfig?.account && !session) { signInToReact(story.id); return; }
    setObjectContext(null); setElder(null); setAnswerContext(story); setShareStep(1); setError('');
    transitionTo('share');
  }

  return page === 'landing'
    ? <div className="app">{appHeader}{!isOnline && <p className="offline-banner" role="status">You’re offline. Some app files may still be available on this device.</p>}{feedSavedAt && isOnline && <p className="offline-banner saved-feed-banner" role="status">{t('savedFeed.banner')}</p>}<Suspense fallback={pageLoading}><Landing showSignIn={!!accountConfig.account} repoUrl="https://github.com/josuekb09/Story-Bridge" onListen={()=>navigate('listen')} onStory={showStory} onObjects={()=>navigate('objects')} onShare={()=>navigate('share')} onCulture={openCulture} onSignIn={()=>setShowSignIn(true)}/></Suspense>{policyFooter}{mobileNav}</div>
    : <div className="app">
      {appHeader}
      {!isOnline && <p className="offline-banner" role="status">You’re offline. Some app files may still be available on this device.</p>}
      {feedSavedAt && isOnline && <p className="offline-banner saved-feed-banner" role="status">{t('savedFeed.banner')}</p>}
      {error && page !== 'share' && <div className="error" role="alert">{error}<button onClick={() => setError('')} aria-label="Dismiss">Dismiss</button></div>}

      <Suspense fallback={pageLoading}>
      {session && ['discover','listen','mine','notifications'].includes(page) && <EmailQuestion notifications={notifications}/>}
      {session && ['discover','listen','mine','notifications'].includes(page) && counts.public > 0 && (!notifications.available || !notifications.canEmail || notifications.emailAsked) && <ContactQuestion userId={session.user.id}/>}
      {page === 'messages' && accountConfig.account && session && <ConversationsPage id={conversationId} onOpen={openConversation} onBack={() => openConversation('')} onOpenStory={showStory} onRead={notifications.load} onReported={() => setToast('Thanks. A moderator will review this.')}/>}
      {page === 'ask' && <AskPage signedIn={!!session} onSignIn={() => signInToReact(RETURN_TO_ASK)} onStart={recordElder}/>}
      {page === 'checkers' && <CheckersPage signedIn={!!session} onSignIn={() => setShowSignIn(true)} onOpenStory={showStory} onEditProfile={() => navigate('profile')}/>}
      {page === 'notifications' && accountConfig.account && <NotificationsPage notifications={notifications} onOpenStory={id => showStory({ id })} onOpenMessages={openConversation}/>}
      {page === 'workspace' && accountConfig.account && <WorkspacePage savedProfileName={savedProfileName} profileState={profileState} navigate={navigate} listState={listState} listErrors={listErrors} retryList={retryList} counts={counts} setCollectionFilter={setCollectionFilter} draftStories={draftStories} startReview={startReview}/>}
      {(page === 'listen' || page === 'discover') && <FeedPage accountConfig={accountConfig} onReactSignIn={signInToReact} visibleStories={visibleStories} ownedStoryIds={ownedStoryIds} languageFilter={languageFilter} setLanguageFilter={setLanguageFilter} regionFilter={regionFilter} setRegionFilter={setRegionFilter} audioOnly={audioOnly} setAudioOnly={setAudioOnly} listState={listState} listErrors={listErrors} retryList={retryList} filteredStories={filteredStories} hasMoreStories={!!storiesCursor} storiesMoreLoading={storiesMoreLoading} storiesMoreError={storiesMoreError} loadMoreStories={loadMoreStories} navigate={navigate} translationStoryId={translationStoryId} setTranslationStoryId={setTranslationStoryId} showStory={showStory} transitionTo={transitionTo} signedIn={!!session} onReportSignIn={()=>setShowSignIn(true)} onReported={()=>setToast('Thanks. A moderator will review this.')} onCulture={openCulture}/>}
      {page === 'profile' && accountConfig.account && <ProfilePage navigate={navigate} profileState={profileState} profileError={profileError} loadProfile={loadProfile} identity={currentSession.current} epoch={identityEpoch.current} profileName={profileName} setProfileName={setProfileName} profileCountry={profileCountry} setProfileCountry={setProfileCountry} profileLanguages={profileLanguages} setProfileLanguages={setProfileLanguages} profileAvatar={profileAvatar} profileNotice={profileNotice} saveProfile={saveProfile} signOut={signOut} deleteAccount={deleteAccount} changeAvatar={changeAvatar} avatarBusy={avatarBusy} storyCount={visibleMine.length} publicCount={counts.public} email={session?.user?.email || ''} notifications={notifications} accountOpen={profileAccountOpen} onAccountToggle={setProfileAccountOpen}/>}
      {page === 'detail' && current && <StoryDetailPage onConversation={openConversation} onStoryteller={id => { transitionTo('storyteller', id); window.scrollTo?.(0, 0); }} onAnswer={answerStory} story={current} canReact={!!accountConfig.account} onReactSignIn={signInToReact} onOpenStory={showStory} navigate={navigate} backPage={detailReturnPage} signedIn={!!session} isAuthor={!!current._own||!!session&&listState.mine==='loading'} profileAvatar={profileAvatar} onChangeAuthorVisibility={showName=>changeAuthorVisibility(current,showName)} saving={saving} onReportSignIn={()=>setShowSignIn(true)} onReported={()=>setToast('Thanks. A moderator will review this.')}/>}
      {page === 'detail' && !current && <main>{error ? <section className="panel"><h1>{t('visit.gone')}</h1><p role="alert">{t('visit.goneHelp')}</p><button className="primary" onClick={() => navigate(accountConfig.account ? 'discover' : 'listen')}>{t('visit.toStories')}</button></section> : <p role="status">{t('visit.loading')}</p>}</main>}
      {page === 'storyteller' && <StorytellerPage storyId={storyIdFromPath()} signedIn={!!session} onSignIn={() => setShowSignIn(true)} onOpenStory={showStory}/>}
      {page === 'objects' && <ObjectsPage objectSettings={objectSettings} visibleObjects={visibleObjects} museumFilter={museumFilter} setMuseumFilter={setMuseumFilter} museumChoices={museumChoices} objectTypeFilter={objectTypeFilter} setObjectTypeFilter={setObjectTypeFilter} typeChoices={typeChoices} transitionTo={transitionTo} retry={() => setObjectSettings(null)}/>}
      {page === 'group-record' && <CulturalGroupPage record={CULTURAL_GROUP_RECORD} navigate={navigate} onAddVoice={addVoiceToObject}/>}
      {page.startsWith('object:') && <ObjectRecordPage source={OBJECT_RECORDS.find(item => item.id === page.slice(7))} objectSettings={objectSettings} session={session} objectAccessSaving={objectAccessSaving} objectAccessError={objectAccessError} saveObjectAccess={saveObjectAccess} linkedStories={objectStories(page.slice(7))} showStory={showStory} addVoiceToObject={addVoiceToObject} navigate={navigate}/>}
      {page === 'share' && <SharePage elder={elder} answerContext={answerContext} onForgetAnswer={() => setAnswerContext(null)} objectContext={objectContext} form={form} setForm={setForm} change={change} postMeta={postMeta} setPostMeta={setPostMeta} file={file} fileKind={fileKind} audioSaved={audioSaved} saving={saving} captureBusy={captureBusy} onAudioChange={onAudioChange} onCaptureBusyChange={onCaptureBusyChange} shareStep={shareStep} setShareStep={setShareStep} postImages={postImages} setPostImages={setPostImages} imageDetails={imageDetails} setImageDetails={setImageDetails} translationBusy={translationBusy} translationError={translationError} requestTranslationDraft={requestTranslationDraft} translationApprovalCanContinue={translationApprovalCanContinue} createDraft={createDraft} profileName={profileName || savedProfileName} profileAvatar={profileAvatar} requireAuthorName={!!accountConfig.account} onSaveAuthorName={saveShareAuthorName} submissionError={shareSubmitError} clearSubmissionError={()=>setShareSubmitError('')} onEditProfile={()=>navigate('profile')} uploadProgress={uploadProgress} draftRestored={draftRestored} onDiscardDraft={discardRestoredDraft}/>}
      {page === 'review' && review && <ReviewPage review={review} setReview={setReview} saving={saving} saveReviewEdits={saveReviewEdits} checkedBy={checkedBy} setCheckedBy={setCheckedBy} reviewAudience={reviewAudience} setReviewAudience={setReviewAudience} saveReview={saveReview} keepsEnabled={!!accountConfig.account} objectContext={objectContext} transitionTo={transitionTo} navigate={navigate}/>}
      {page === 'mine' && <MyStoriesPage onShare={() => navigate('share')} accountConfig={accountConfig} listState={listState} listErrors={listErrors} retryList={retryList} collectionFilter={collectionFilter} setCollectionFilter={setCollectionFilter} visibleMine={visibleMine} sortedMine={sortedMine} counts={counts} category={category} showStory={showStory} startReview={startReview} withdrawConfirmationId={withdrawConfirmationId} setWithdrawConfirmationId={setWithdrawConfirmationId} saving={saving} withdrawStory={withdrawStory} onChangeAuthorVisibility={changeAuthorVisibility} deleteConfirmationId={deleteConfirmationId} setDeleteConfirmationId={setDeleteConfirmationId} deleteStory={deleteStory} deletingId={deletingId} profileAvatar={profileAvatar}/>}
      {page === 'cultures' && <CulturesPage stories={publicStories} showStory={showStory} navigate={navigate}/>}
      {page === 'search' && <SearchPage stories={publicStories} showStory={showStory}/>}
      {page === 'admin' && adminAccess==='available' && <AdminPostsPage posts={pendingPosts} error={pendingPostsError} busyId={adminBusyId} onAction={moderatePendingPost} onRetry={()=>setAdminRetry(value=>value+1)}/>}
      {page === 'admin' && adminAccess==='checking' && <main><p className="panel" role="status">Checking admin access…</p></main>}
      {page === 'admin' && adminAccess==='unavailable' && <main><section className="panel"><h1>Admin review is unavailable</h1><p>This account does not have access to pending posts.</p><button className="secondary" onClick={()=>navigate('discover')}>Back to Discover</button></section></main>}
      </Suspense>
      {toast && <div className="app-toast" role="status" aria-live="polite">✓ {toast}</div>}
      <AppMobileNav page={page} onNavigate={navigate}/>
      {policyFooter}
    </div>;
}
