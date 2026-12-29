import { useEffect, useRef, useState } from 'react';
import { useUiLanguage } from '../lib/i18n.js';
import { authorizedObjectUrl } from '../lib/api.js';
import { signedApi } from './api.js';
import SignedStoryCapture from './SignedStoryCapture.jsx';
import SignedStoryPlayer from './SignedStoryPlayer.jsx';
import SignedStoryReview from './SignedStoryReview.jsx';
import SignedStorySharing from './SignedStorySharing.jsx';
import SignedStoryHeader from './SignedStoryHeader.jsx';
import { useSignedConfig, textFor, fill } from './trial.js';
import Loading from './Loading.jsx';
import './signed-stories.css';
import './signed-reader.css';

// The last draft opened in this browser, so that a reload reopens it (never sends its video again).
const LAST = 'iris5-last-draft';
const remembered = () => { try { return localStorage.getItem(LAST) || ''; } catch { return ''; } };
const remember = id => { try { if (id) localStorage.setItem(LAST, id); else localStorage.removeItem(LAST); } catch { /* storage may be blocked */ } };
// A file refused before anything is sent: only the alert is shown, never its preview or the consent.
const REFUSED = ['VIDEO_SIZE', 'VIDEO_FORMAT', 'VIDEO_DURATION'];

export default function SignedStoryPage() {
  const { lang, t: base, setLanguage, ready } = useUiLanguage();
  const config = useSignedConfig(), t = textFor(base, config);
  const [file, setFile] = useState(null), [src, setSrc] = useState(''), [duration, setDuration] = useState(null), [consent, setConsent] = useState(false);
  const [draft, setDraft] = useState(null), [drafts, setDrafts] = useState([]), [segments, setSegments] = useState([]), [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false), [stage, setStage] = useState(''), [error, setError] = useState(''), [expanded, setExpanded] = useState(false), [deletion, setDeletion] = useState(null);
  const [restoring, setRestoring] = useState(() => Boolean(remembered())), [lost, setLost] = useState(false), [left, setLeft] = useState(null);
  const video = useRef(null), dialog = useRef(null), source = useRef(''), selection = useRef(0), working = useRef(false);
  const setSource = url => { if (source.current) URL.revokeObjectURL(source.current); source.current = url; setSrc(url); };
  // The list of drafts: asked for at once, again when the page comes back into view, and every few seconds while no
  // draft is open. It used to be asked for only once, so a draft saved a moment later stayed hidden until another action.
  const refresh = () => signedApi('/drafts').then(rows => { setDrafts(rows); return rows; }).catch(() => null);
  useEffect(() => {
    document.title = 'IRIS 5 · Story Bridge';
    refresh();
    const last = remembered();
    if (last) open({ id: last }, true).finally(() => setRestoring(false));
    const again = () => { if (document.visibilityState === 'visible') refresh(); };
    window.addEventListener('focus', again); document.addEventListener('visibilitychange', again);
    return () => { selection.current++; window.removeEventListener('focus', again); document.removeEventListener('visibilitychange', again); if (source.current) URL.revokeObjectURL(source.current); };
  }, []);
  useEffect(() => {
    if (draft) return;
    const timer = setInterval(refresh, 5000);
    return () => clearInterval(timer);
  }, [draft]);
  useEffect(() => { if (config?.left) setLeft(config.left); }, [config]);
  useEffect(() => { if (draft?.left) setLeft(draft.left); }, [draft]);
  useEffect(() => { if (!['en', 'fr'].includes(lang)) setLanguage('en'); }, [lang, setLanguage]);
  useEffect(() => { const warn = event => { if (dirty || busy) { event.preventDefault(); event.returnValue = ''; } }; window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn); }, [dirty, busy]);
  useEffect(() => { if (!dirty) setSegments(draft?.edited || []); }, [draft?.id, draft?.revision, draft?.phase, dirty]);
  useEffect(() => {
    if (!draft || !['uploading', 'analyzing'].includes(draft.phase)) return;
    let stopped = false, timer;
    const poll = async () => {
      try { const next = await signedApi(`/drafts/${draft.id}`); if (!stopped) { setDraft(next); setError(''); } }
      catch (cause) { if (!stopped) { setError(cause.code); timer = setTimeout(poll, 3000); } }
    };
    timer = setTimeout(poll, 2000);
    return () => { stopped = true; clearTimeout(timer); };
  }, [draft]);
  useEffect(() => {
    if (!deletion || deletion.remoteDeletion !== 'pending') return;
    const timer = setTimeout(async () => { try { const result = await signedApi(`/drafts/${deletion.id}/deletion`); setDeletion({ id: deletion.id, ...result }); } catch { setDeletion(previous => ({ ...previous, remoteDeletion: 'failed' })); } }, 2000);
    return () => clearTimeout(timer);
  }, [deletion]);
  async function perform(operation) {
    if (working.current) return;
    working.current = true; setBusy(true); setError('');
    try { await operation(); } catch (cause) { setError(cause.code || 'LOCAL_ERROR'); }
    finally { working.current = false; setBusy(false); setStage(''); }
  }
  function choose(next) {
    selection.current++; setError(''); setConsent(false); setDuration(null); setFile(null); setSource(''); setDeletion(null);
    if (next.size > 10 * 1024 * 1024) return setError('VIDEO_SIZE');
    if (!next.size || !/\.(mp4|webm)$/i.test(next.name)) return setError('VIDEO_FORMAT');
    setFile(next); setSource(URL.createObjectURL(next));
  }
  function metadata() {
    const player = video.current;
    if (!player || draft) return;
    if (player.duration === Infinity && player.currentTime < 1e9) { player.currentTime = 1e10; return; }
    if (Number.isFinite(player.duration) && player.duration > 0) {
      if (player.currentTime > player.duration) player.currentTime = 0;
      if (player.duration > 30) { setError('VIDEO_DURATION'); setDuration(null); } else setDuration(player.duration);
    }
  }
  // Trial site without a key: the video can be saved and shared without text; nothing goes to Sign-Speak.
  const noAnalysis = Boolean(config?.trial && !config.trial.analysis);
  const start = () => perform(async () => {
    if (!consent) return setError('CONSENT_REQUIRED');
    let current = draft;
    if (!current) {
      if (!file || !duration) return setError('VIDEO_FORMAT');
      setStage('localUpload'); setDeletion(null); const form = new FormData(); form.append('video', file);
      current = await signedApi('/drafts', { method: 'POST', body: form, consent: true }); setDraft(current); remember(current.id); await refresh();
    }
    if (noAnalysis) return;
    setDraft(await signedApi(`/drafts/${current.id}/analyze`, { method: 'POST', consent: true }));
  });
  // restoring: reopening the last draft after a reload. If that fails, the list is shown first, with a short note.
  async function open(row, restoring = false) {
    if (!restoring && dirty && !window.confirm(t('iris.leaveEdits'))) return;
    await perform(async () => {
      const request = ++selection.current;
      let current, url;
      try {
        current = await signedApi(`/drafts/${row.id}`);
        url = await authorizedObjectUrl(`/api/iris5/drafts/${row.id}/video`);
      } catch (cause) {
        if (!restoring) throw cause;
        if (cause.code === 'NOT_FOUND') remember(''); else setLost(true);
        return;
      }
      if (request !== selection.current) { URL.revokeObjectURL(url); return; }
      setDraft(current); setDirty(false); setFile(null); setConsent(false); setSource(url); setLost(false); remember(current.id);
    });
  }
  async function saveEdits() {
    if (!dirty) return draft;
    const current = await signedApi(`/drafts/${draft.id}`, { method: 'PATCH', body: JSON.stringify({ revision: draft.revision, segments: segments.map(({ sourceKeys, text }) => ({ sourceKeys, text })) }) });
    setDraft(current); setDirty(false); return current;
  }
  function reset() { selection.current++; remember(''); setDraft(null); setFile(null); setDirty(false); setConsent(false); setDuration(null); setSource(''); setError(''); refresh(); }
  const refused = !draft && REFUSED.includes(error);
  useEffect(() => { if (refused && (file || source.current)) { selection.current++; setFile(null); setDuration(null); setConsent(false); setSource(''); } }, [refused, file]);
  const phase = stage || draft?.phase || (src ? 'preview' : 'choose');
  const shown = error || (draft?.phase === 'failed' && !busy ? draft.errorCode || '' : '');
  // A failed analysis: its real cause comes first, once, with no general sentence before it.
  const causeFirst = phase === 'failed' && Boolean(shown);
  const errorKey = `iris.error.${shown}`;
  // A limit, or no key: the trial can still show the example, and the video can still be shared without text.
  const offerExample = code => /_LIMIT$|^KEY_MISSING$|^BUSY$/.test(code || '');
  // Where the storyteller is: 1. choose or record, 2. send with consent, 3. correct and approve.
  const step = draft ? (draft.phase === 'ready' ? 2 : 1) : file ? 1 : 0;
  const settled = ['ready', 'empty'].includes(draft?.phase);
  const list = !draft && drafts.length > 0 && <section className="panel" data-testid="iris-drafts"><h2>{t('iris.myDrafts')}</h2>{lost && <p className="notice" role="status">{t('iris.draftSaved')}</p>}<ul>{drafts.map((row, index) => <li key={row.id}><button className="link-button" disabled={busy} onClick={() => open(row)}>{t('iris.draft')} {index + 1} · {new Date(row.createdAt).toLocaleString(lang)} · {t(`iris.list.${row.phase}`)}</button></li>)}</ul></section>;
  // Nothing in the wrong language or with the wrong site's words, and no empty page before a draft is reopened.
  if (!config || !ready || restoring) return <Loading/>;
  return <div className="app iris-page">
    <SignedStoryHeader t={t} lang={lang} setLanguage={setLanguage}/>
    <main><p className="eyebrow">{t('iris.prototype')}</p><h1>{t('iris.title')}</h1><p className="intro">{t('iris.intro')}</p><p className="notice">{t('iris.private')}</p>
      {config?.trial && <p className="notice" data-testid="iris-retention">{t('iris.retention')}</p>}
      {noAnalysis && <p className="iris-nokey" data-testid="iris-nokey">{t('iris.trial.noKeyNotice')} <a href="/iris5/example">{t('iris.start.example')}</a></p>}
      <ol className="iris-steps" aria-label={t('iris.steps')}>{['stepVideo', 'stepAnalysis', 'stepReview'].map((key, index) => <li key={key} className={index === step ? 'iris-step-current' : index < step ? 'iris-step-past' : undefined} aria-current={index === step ? 'step' : undefined}>{t(`iris.${key}`)}</li>)}</ol>
      {lost && list}
      <p role="status" aria-live="polite" aria-atomic="true" data-testid="iris-state">{causeFirst || refused ? '' : t(`iris.state.${phase}`)}</p>
      {!noAnalysis && ['localUpload', 'uploading', 'analyzing'].includes(phase) && <section className="iris-progress" aria-labelledby="iris-progress-title">
        <h2 id="iris-progress-title">{t('iris.progress.title')}</h2>
        <ol>{['send', 'read', 'check'].map((step, index) => {
          const current = phase === 'analyzing' ? 1 : 0;
          const state = index < current ? 'done' : index === current ? 'now' : 'next';
          return <li key={step} className={`iris-step-${state}`} aria-current={state === 'now' ? 'step' : undefined}><span className="iris-step-mark" aria-hidden="true">{state === 'done' ? '✓' : index + 1}</span><span>{t(`iris.progress.${step}`)}<small>{t(`iris.progress.${state}`)}</small></span></li>;
        })}</ol>
        <p>{t('iris.progress.minute')}</p>
      </section>}
      {shown && <div className="notice" role="alert"><p>{t(errorKey) === errorKey ? t('iris.error.LOCAL_ERROR') : t(errorKey)}</p>{causeFirst && <p>{t('iris.failedKeep')}</p>}{offerExample(shown) && <p>{t('iris.limitOffer')} <a href="/iris5/example">{t('iris.start.example')}</a></p>}{draft && draft.phase !== 'ready' && !noAnalysis && <button className="secondary" disabled={busy} onClick={() => perform(async () => setDraft(await signedApi(`/drafts/${draft.id}`)))}>{t('iris.checkStatus')}</button>}</div>}
      {deletion && <section className="notice" aria-live="polite"><p>{t(`iris.deletion.${deletion.remoteDeletion}`)}</p><p>{t('iris.retention')}</p>{['failed', 'partial'].includes(deletion.remoteDeletion) && <button className="secondary" disabled={busy} onClick={() => perform(async () => { const result = await signedApi(`/drafts/${deletion.id}`, { method: 'DELETE' }); setDeletion({ id: deletion.id, ...result }); })}>{t('iris.retryDeletion')}</button>}</section>}
      {!draft && <SignedStoryCapture t={t} onFile={choose} onError={setError} disabled={busy}/>}
      <div className={`iris-review${expanded ? ' iris-expanded' : ''}`}>
        {src && <SignedStoryPlayer t={t} videoRef={video} src={src} expanded={expanded} setExpanded={setExpanded} onMetadata={metadata} onError={setError}/>}
        {draft?.phase === 'ready' && <SignedStoryReview t={t} draft={draft} segments={segments} change={next => { setSegments(next); setDirty(true); }} dirty={dirty} busy={busy} save={() => perform(saveEdits)} approve={() => perform(async () => { const current = await saveEdits(); setDraft(await signedApi(`/drafts/${current.id}/approve`, { method: 'POST', body: JSON.stringify({ revision: current.revision }) })); await refresh(); })} seek={time => { if (video.current) { video.current.currentTime = time; video.current.play().catch(() => setError('PLAYBACK')); } }}/>}
      </div>
      {draft && !draft.active && !['uploading', 'analyzing'].includes(draft.phase) && <SignedStorySharing key={draft.id} draft={draft} dirty={dirty} busy={busy} t={t} config={config} perform={perform} update={setDraft} src={src}/>}
      {((file && !draft && !refused) || draft && !settled && !noAnalysis) && <section className="form">
        <label className="check"><input type="checkbox" checked={consent} aria-describedby="iris-consent-retention" disabled={busy || Boolean(draft?.active)} onChange={event => setConsent(event.target.checked)}/><span>{t('iris.consent')}</span></label>
        <p id="iris-consent-retention" className="muted">{t('iris.retention')}</p>
        {config.trial && !noAnalysis && left && <p data-testid="iris-left">{fill(t('iris.trial.left'), left)}</p>}
        <div className="actions"><button type="button" className="primary" disabled={busy || !consent || (!draft && !duration) || Boolean(draft?.active)} onClick={start}>{draft ? t('iris.retry') : noAnalysis ? t('iris.saveOnly') : t('iris.analyze')}</button>{!draft && <button type="button" className="secondary" disabled={busy} onClick={() => { setFile(null); setDuration(null); setConsent(false); setSource(''); }}>{t('iris.restart')}</button>}</div>
        <p>{t('iris.noPublication')}</p>
      </section>}
      {draft && <section className="panel"><p>{t('iris.deleteHelp')}</p><div className="actions"><button className="danger" disabled={busy} onClick={() => dialog.current.showModal()}>{t('iris.deleteDraft')}</button><button className="secondary" disabled={busy || dirty} onClick={reset}>{t('iris.newDraft')}</button></div></section>}
      {!lost && list}
      <dialog ref={dialog} aria-labelledby="iris-delete-title"><h2 id="iris-delete-title">{t('iris.deleteDraft')}</h2><p>{t('iris.deleteHelp')}</p><p>{t('iris.retention')}</p><div className="actions"><button className="secondary" autoFocus onClick={() => dialog.current.close()}>{t('iris.cancel')}</button><button className="danger" onClick={() => { dialog.current.close(); perform(async () => { const id = draft.id; const result = await signedApi(`/drafts/${id}`, { method: 'DELETE' }); reset(); setDeletion({ id, ...result }); }); }}>{t('iris.confirmDelete')}</button></div></dialog>
    </main><footer>{t('iris.prototype')} · ASL · {t('iris.localOnly')}</footer>
  </div>;
}
