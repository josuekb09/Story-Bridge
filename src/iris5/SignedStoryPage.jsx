import { useEffect, useRef, useState } from 'react';
import { useUiLanguage } from '../lib/i18n.js';
import { authorizedObjectUrl } from '../lib/api.js';
import { signedApi } from './api.js';
import SignedStoryCapture from './SignedStoryCapture.jsx';
import SignedStoryPlayer from './SignedStoryPlayer.jsx';
import SignedStoryReview from './SignedStoryReview.jsx';
import SignedStorySharing from './SignedStorySharing.jsx';
import SignedStoryHeader from './SignedStoryHeader.jsx';
import { useSignedConfig, textFor } from './trial.js';
import './signed-stories.css';
import './signed-reader.css';

export default function SignedStoryPage() {
  const { lang, t: base, setLanguage } = useUiLanguage();
  const config = useSignedConfig(), t = textFor(base, config);
  const [file, setFile] = useState(null), [src, setSrc] = useState(''), [duration, setDuration] = useState(null), [consent, setConsent] = useState(false);
  const [draft, setDraft] = useState(null), [drafts, setDrafts] = useState([]), [segments, setSegments] = useState([]), [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false), [stage, setStage] = useState(''), [error, setError] = useState(''), [expanded, setExpanded] = useState(false), [deletion, setDeletion] = useState(null);
  const video = useRef(null), dialog = useRef(null), source = useRef(''), selection = useRef(0), working = useRef(false);
  const setSource = url => { if (source.current) URL.revokeObjectURL(source.current); source.current = url; setSrc(url); };
  const refresh = () => signedApi('/drafts').then(setDrafts).catch(() => setError('LOCAL_ERROR'));
  useEffect(() => { document.title = 'IRIS 5 · Story Bridge'; refresh(); return () => { selection.current++; if (source.current) URL.revokeObjectURL(source.current); }; }, []);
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
    selection.current++; setError(''); setConsent(false); setDuration(null); setFile(null); setSource('');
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
      setStage('localUpload'); const form = new FormData(); form.append('video', file);
      current = await signedApi('/drafts', { method: 'POST', body: form, consent: true }); setDraft(current); await refresh();
    }
    if (noAnalysis) return;
    setDraft(await signedApi(`/drafts/${current.id}/analyze`, { method: 'POST', consent: true }));
  });
  async function open(row) {
    if (dirty && !window.confirm(t('iris.leaveEdits'))) return;
    await perform(async () => {
      const request = ++selection.current;
      const current = await signedApi(`/drafts/${row.id}`);
      const url = await authorizedObjectUrl(`/api/iris5/drafts/${row.id}/video`);
      if (request !== selection.current) { URL.revokeObjectURL(url); return; }
      setDraft(current); setDirty(false); setFile(null); setConsent(false); setSource(url);
    });
  }
  async function saveEdits() {
    if (!dirty) return draft;
    const current = await signedApi(`/drafts/${draft.id}`, { method: 'PATCH', body: JSON.stringify({ revision: draft.revision, segments: segments.map(({ sourceKeys, text }) => ({ sourceKeys, text })) }) });
    setDraft(current); setDirty(false); return current;
  }
  function reset() { selection.current++; setDraft(null); setFile(null); setDirty(false); setConsent(false); setDuration(null); setSource(''); setError(''); refresh(); }
  const phase = stage || draft?.phase || (src ? 'preview' : 'choose');
  const shown = error || (draft?.phase === 'failed' && !busy ? draft.errorCode || '' : '');
  // A failed analysis: its real cause comes first, once, with no general sentence before it.
  const causeFirst = phase === 'failed' && Boolean(shown);
  const errorKey = `iris.error.${shown}`;
  // A limit, or no key: the trial can still show the example, and the video can still be shared without text.
  const offerExample = code => /_LIMIT$|^KEY_MISSING$|^BUSY$/.test(code || '');
  return <div className="app iris-page">
    <SignedStoryHeader t={t} lang={lang} setLanguage={setLanguage}/>
    <main><p className="eyebrow">{t('iris.prototype')}</p><h1>{t('iris.title')}</h1><p className="intro">{t('iris.intro')}</p><p className="notice">{t('iris.private')}</p>
      {config?.trial && <p className="notice" data-testid="iris-retention">{t('iris.trial.retentionNotice')}</p>}
      {noAnalysis && <p className="iris-nokey" data-testid="iris-nokey">{t('iris.trial.noKeyNotice')} <a href="/iris5/example">{t('iris.start.example')}</a></p>}
      <ol className="iris-steps" aria-label={t('iris.steps')}><li>{t('iris.stepVideo')}</li><li>{t('iris.stepAnalysis')}</li><li>{t('iris.stepReview')}</li></ol>
      <p role="status" aria-live="polite" aria-atomic="true" data-testid="iris-state">{causeFirst ? '' : t(`iris.state.${phase}`)}</p>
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
      {((file && !draft) || draft && draft.phase !== 'ready' && !noAnalysis) && <section className="form">
        <label className="check"><input type="checkbox" checked={consent} disabled={busy || Boolean(draft?.active)} onChange={event => setConsent(event.target.checked)}/><span>{t('iris.consent')}</span></label>
        <div className="actions"><button type="button" className="primary" disabled={busy || !consent || (!draft && !duration) || Boolean(draft?.active)} onClick={start}>{draft ? t('iris.retry') : noAnalysis ? t('iris.saveOnly') : t('iris.analyze')}</button>{!draft && <button type="button" className="secondary" disabled={busy} onClick={() => { setFile(null); setDuration(null); setConsent(false); setSource(''); }}>{t('iris.restart')}</button>}</div>
        <p>{t('iris.noPublication')}</p>
      </section>}
      {draft && <section className="panel"><p>{t('iris.deleteHelp')}</p><div className="actions"><button className="danger" disabled={busy} onClick={() => dialog.current.showModal()}>{t('iris.deleteDraft')}</button><button className="secondary" disabled={busy || dirty} onClick={reset}>{t('iris.newDraft')}</button></div></section>}
      {!draft && drafts.length > 0 && <section className="panel"><h2>{t('iris.myDrafts')}</h2><ul>{drafts.map((row, index) => <li key={row.id}><button className="link-button" disabled={busy} onClick={() => open(row)}>{t('iris.draft')} {index + 1} · {new Date(row.createdAt).toLocaleString(lang)} · {t(`iris.list.${row.phase}`)}</button></li>)}</ul></section>}
      <dialog ref={dialog} aria-labelledby="iris-delete-title"><h2 id="iris-delete-title">{t('iris.deleteDraft')}</h2><p>{t('iris.deleteHelp')}</p><p>{t('iris.retention')}</p><div className="actions"><button className="secondary" autoFocus onClick={() => dialog.current.close()}>{t('iris.cancel')}</button><button className="danger" onClick={() => { dialog.current.close(); perform(async () => { const id = draft.id; const result = await signedApi(`/drafts/${id}`, { method: 'DELETE' }); reset(); setDeletion({ id, ...result }); }); }}>{t('iris.confirmDelete')}</button></div></dialog>
    </main><footer>{t('iris.prototype')} · ASL · {t('iris.localOnly')}</footer>
  </div>;
}
