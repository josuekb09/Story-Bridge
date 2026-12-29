import { useEffect, useRef, useState } from 'react';
import { Wordmark } from '../Brand.jsx';
import { useUiLanguage } from '../lib/i18n.js';
import { LANGUAGES, findLanguage } from '../lib/languages.js';
import { activePassage, captionsVtt } from './reader-timing.js';
import './signed-stories.css';
import './signed-reader.css';

async function request(id, suffix = '', body) {
  const response = await fetch(`/api/iris5/reading/${id}${suffix}`, { cache: 'no-store', ...(body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) });
  if (!response.ok) throw new Error('READER_UNAVAILABLE');
  return response.json();
}
export default function SignedStoryReader({ id }) {
  const { lang, t, setLanguage } = useUiLanguage();
  const [story, setStory] = useState(null), [state, setState] = useState('loading');
  const [translation, setTranslation] = useState(null), [target, setTarget] = useState('en'), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  const [time, setTime] = useState(0), [captions, setCaptions] = useState(false), [trackUrl, setTrackUrl] = useState(''), [playError, setPlayError] = useState(false);
  const video = useRef(null), version = useRef(null), sequence = useRef(0);
  useEffect(() => { if (!['en', 'fr'].includes(lang)) setLanguage('en'); }, [lang, setLanguage]);
  useEffect(() => {
    document.title = 'IRIS 5 · ASL';
    let stopped = false, checking = false;
    async function check() {
      if (checking) return; checking = true;
      try {
        const next = await request(id);
        if (stopped) return;
        if (version.current !== next.version) {
          sequence.current++; version.current = next.version; setTranslation(null); setTarget('en'); setBusy(false); setFailed(false); setTime(0); setStory(next);
        }
        setState('ready');
      } catch {
        if (!stopped) { sequence.current++; version.current = null; video.current?.pause(); setStory(null); setTranslation(null); setBusy(false); setState('unavailable'); }
      } finally { checking = false; }
    }
    check(); const timer = setInterval(check, 1500);
    window.addEventListener('focus', check);
    return () => { stopped = true; sequence.current++; clearInterval(timer); window.removeEventListener('focus', check); };
  }, [id]);
  const parts = translation?.passages || story?.passages || [];
  const textLanguage = translation?.target || 'en', active = activePassage(parts, time);
  useEffect(() => {
    if (!story) { setTrackUrl(''); return; }
    const url = URL.createObjectURL(new Blob([captionsVtt(parts)], { type: 'text/vtt' }));
    setTrackUrl(url); return () => URL.revokeObjectURL(url);
  }, [story, translation]);
  function trackMode() {
    if (video.current) for (const track of video.current.textTracks) track.mode = captions ? 'showing' : 'disabled';
  }
  useEffect(trackMode, [captions, trackUrl]);
  async function choose(next) {
    const token = ++sequence.current; setTarget(next); setFailed(false); setTranslation(null);
    if (next === 'en') { setBusy(false); return; }
    setBusy(true);
    try {
      const result = await request(id, '/translation', { target: next, version: story.version });
      if (token !== sequence.current) return;
      if (result.failed) { setFailed(true); setTarget('en'); } else setTranslation(result);
    } catch { if (token === sequence.current) { setFailed(true); setTarget('en'); } }
    finally { if (token === sequence.current) setBusy(false); }
  }
  function play(index) {
    if (!video.current || !parts[index]) return;
    video.current.currentTime = parts[index].start; setTime(parts[index].start); setPlayError(false);
    video.current.play().catch(() => setPlayError(true));
  }
  return <div className="app iris-page iris-reader">
    <header><a className="header-link" href="/iris5"><Wordmark light/></a><span>IRIS 5 · ASL</span><label className="iris-language">{t('iris.language')}<select aria-label={t('iris.language')} value={lang === 'fr' ? 'fr' : 'en'} onChange={event => setLanguage(event.target.value)}><option value="en">English</option><option value="fr">Français</option></select></label></header>
    <main><p className="eyebrow">{t('iris.prototype')}</p><h1>{t('iris.reader.title')}</h1><p className="notice">{t('iris.reader.local')}</p>
      {state !== 'ready' && <p role="status">{t(`iris.reader.${state}`)}</p>}
      {story && <>
        <p>{t('iris.reader.displayName')}: <bdi>{story.displayName || t('iris.reader.unnamed')}</bdi></p>
        <section className="iris-reader-player" aria-label={t('iris.originalVideo')}>
          <video key={story.version} ref={video} className="iris-video" src={`/api/iris5/reading/${id}/video?version=${story.version}`} controls muted playsInline preload="metadata" aria-label={t('iris.originalVideo')} onTimeUpdate={event => setTime(event.currentTarget.currentTime)} onSeeked={event => setTime(event.currentTarget.currentTime)} onError={() => setPlayError(true)}>
            {trackUrl && <track key={trackUrl} kind="subtitles" label={findLanguage(textLanguage)?.nativeName || textLanguage} srcLang={textLanguage} src={trackUrl} onLoad={trackMode}/>}
          </video>
          <div className="actions">
            <label>{t('iris.speed')}<select aria-label={t('iris.speed')} defaultValue="1" onChange={event => { video.current.playbackRate = Number(event.target.value); }}><option value="0.5">0.5×</option><option value="0.75">0.75×</option><option value="1">1×</option></select></label>
            <button className="secondary" onClick={() => play(active < 0 ? 0 : active)}>{t('iris.reader.replay')}</button>
            <button className="secondary" onClick={() => { const node = video.current; const run = node.requestFullscreen || node.webkitEnterFullscreen; if (!run) setPlayError(true); else Promise.resolve(run.call(node)).catch(() => setPlayError(true)); }}>{t('iris.reader.fullscreen')}</button>
            <label className="check"><input type="checkbox" checked={captions} onChange={event => setCaptions(event.target.checked)}/>{t('iris.reader.captions')}</label>
          </div>
          {playError && <p role="alert">{t('iris.error.PLAYBACK')}</p>}
        </section>
        <section aria-labelledby="iris-reader-text">
          <h2 id="iris-reader-text">{t('iris.reader.approved')}</h2>
          <div className="actions"><label>{t('iris.reader.readIn')}<select aria-label={t('iris.reader.readIn')} value={target} onChange={event => choose(event.target.value)}>{LANGUAGES.map(item => <option key={item.code} value={item.code} lang={item.code}>{item.nativeName}</option>)}</select></label><button className="secondary" onClick={() => choose('en')}>{t('iris.reader.original')}</button></div>
          {busy && <p role="status">{t('iris.reader.translating')}</p>}
          {failed && <p role="alert">{t('iris.reader.failed')}</p>}
          <p className="notice">{translation ? t('iris.reader.machine') : t('iris.reader.originalLabel')}</p>
          <ol className="iris-reader-passages">{parts.map((part, index) => <li key={part.key} className="iris-passage" aria-current={index === active ? 'true' : undefined}>
            <button className="link-button" onClick={() => play(index)} aria-label={`${t('iris.reader.playPassage')} ${index + 1}`}>{t('iris.passage')} {index + 1} · {part.start.toFixed(2)}–{part.end.toFixed(2)} s</button>
            {index === active && <strong className="iris-current">{t('iris.reader.current')}</strong>}
            <p lang={textLanguage} dir={findLanguage(textLanguage)?.dir || 'ltr'}>{part.text}</p>
          </li>)}</ol>
        </section>
      </>}
    </main><footer>{t('iris.prototype')} · ASL · {t('iris.localOnly')}</footer>
  </div>;
}
