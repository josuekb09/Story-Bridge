import { useEffect, useRef, useState } from 'react';
import { useUiLanguage } from '../lib/i18n.js';
import { LANGUAGES, findLanguage } from '../lib/languages.js';
import { activePassage, captionsVtt, clock } from './reader-timing.js';
import { takeEarly } from './early.js';
import Loading from './Loading.jsx';
import { diffWords } from './word-diff.js';
import { posterUrl } from './poster.js';
import SignedStoryHeader from './SignedStoryHeader.jsx';
import { useSignedConfig, textFor, fill } from './trial.js';
import './signed-stories.css';
import './signed-reader.css';

// A shared story answers only at the address of the share that is live now: /api/iris5/reading/<id>/<version>.
async function request(id, version, body) {
  const url = id === 'example' ? '/api/iris5/example' : body ? `/api/iris5/reading/${id}/translation` : `/api/iris5/reading/${id}/${version}`;
  if (id !== 'example' && !body && !version) throw new Error('READER_UNAVAILABLE');
  const response = (!body && await takeEarly(url)) || await fetch(url, { cache: 'no-store', ...(body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) });
  if (!response.ok) throw new Error('READER_UNAVAILABLE');
  return response.json();
}
// One side of a pair: changed words are struck through (what IRIS 5 read) or bold on yellow (what the story says).
function Words({ words, tag: Tag }) {
  return words.map((word, index) => <span key={index}>{index > 0 && ' '}{word.changed ? <Tag>{word.text}</Tag> : word.text}</span>);
}
function Pair({ pair, t }) {
  const { left, right } = diffWords(pair.read, pair.says);
  return <dl className="iris-pair">
    <div><dt>{t('iris.reader.read')}</dt><dd lang="en"><Words words={left} tag="del"/></dd></div>
    <div><dt>{t('iris.reader.says')}</dt><dd lang="en"><Words words={right} tag="ins"/></dd></div>
  </dl>;
}

export default function SignedStoryReader({ id: given, version: address = null, example = false }) {
  const id = example ? 'example' : given;
  const { lang, t: base, setLanguage, ready } = useUiLanguage();
  const config = useSignedConfig(), t = textFor(base, config);
  const [story, setStory] = useState(null), [state, setState] = useState('loading');
  const [translation, setTranslation] = useState(null), [target, setTarget] = useState('en'), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  const [time, setTime] = useState(0), [captions, setCaptions] = useState(false), [trackUrl, setTrackUrl] = useState(''), [playError, setPlayError] = useState(false);
  const [poster, setPoster] = useState('');
  const video = useRef(null), version = useRef(null), sequence = useRef(0);
  useEffect(() => { if (!['en', 'fr'].includes(lang)) setLanguage('en'); }, [lang, setLanguage]);
  useEffect(() => {
    document.title = 'IRIS 5 · ASL';
    let stopped = false, checking = false;
    async function check() {
      if (checking) return; checking = true;
      try {
        const next = await request(id, address);
        if (stopped) return;
        if (version.current !== next.version) {
          sequence.current++; version.current = next.version; setTranslation(null); setTarget('en'); setBusy(false); setFailed(false); setTime(0);
          setCaptions(Boolean(next.withText)); setStory(next);
        }
        setState('ready');
      } catch {
        if (!stopped) { sequence.current++; version.current = null; video.current?.pause(); setStory(null); setTranslation(null); setBusy(false); setState('unavailable'); }
      } finally { checking = false; }
    }
    check();
    if (example) return () => { stopped = true; }; // stored example: never changes, no polling
    const timer = setInterval(check, 1500);
    window.addEventListener('focus', check);
    return () => { stopped = true; sequence.current++; clearInterval(timer); window.removeEventListener('focus', check); };
  }, [id, address, example]);
  const parts = translation?.passages || story?.passages || [];
  const textLanguage = translation?.target || 'en', active = activePassage(parts, time);
  const pairs = new Map((story?.pairs || []).map(pair => [pair.key, pair]));
  const team = story?.checkedBy === 'team';
  useEffect(() => {
    if (example) { setPoster('/api/iris5/example/poster'); return; }
    const url = posterUrl(story?.poster); setPoster(url);
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [story, example]);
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
      const result = await request(id, story.version, { target: next, version: story.version });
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
  const videoSrc = example ? '/api/iris5/example/video' : `/api/iris5/reading/${id}/${story?.version}/video`;
  const spotlight = story?.highlight && pairs.get(story.highlight);
  const spotlightIndex = story?.highlight ? parts.findIndex(part => part.key === story.highlight) : -1;
  // Nothing in the wrong language or with the wrong site's words: wait for the settings and the language.
  if (!config || !ready) return <Loading reading/>;
  return <div className="app iris-page iris-reader">
    <SignedStoryHeader t={t} lang={lang} setLanguage={setLanguage}/>
    <main><p className="eyebrow">{t('iris.prototype')}</p><h1>{example ? t('iris.reader.exampleTitle') : t('iris.reader.title')}</h1>
      {state !== 'ready' && <p role="status">{t(`iris.reader.${state}`)}</p>}
      {story && <>
        {story.signer === 'avatar' && <p className="iris-avatar-label"><strong>{t('iris.reader.avatar')}</strong></p>}
        <div className={`iris-stage${story.withText ? '' : ' iris-stage-single'}`}>
          <section className="iris-reader-player" aria-label={t('iris.originalVideo')}>
            <video key={story.version} ref={video} className="iris-video" src={videoSrc} poster={poster || undefined} controls muted playsInline preload="metadata" aria-label={t('iris.originalVideo')} onTimeUpdate={event => setTime(event.currentTarget.currentTime)} onSeeked={event => setTime(event.currentTarget.currentTime)} onError={() => setPlayError(true)}>
              {trackUrl && <track key={trackUrl} kind="subtitles" label={findLanguage(textLanguage)?.nativeName || textLanguage} srcLang={textLanguage} src={trackUrl} default={captions} onLoad={trackMode}/>}
            </video>
            <div className="iris-controls">
              <label className="iris-control">{t('iris.speed')}<select aria-label={t('iris.speed')} defaultValue="1" onChange={event => { video.current.playbackRate = Number(event.target.value); }}><option value="0.5">0.5×</option><option value="0.75">0.75×</option><option value="1">1×</option></select></label>
              {story.withText && <button className="secondary" onClick={() => play(active < 0 ? 0 : active)}>{t('iris.reader.replay')}</button>}
              <button className="secondary" onClick={() => { const node = video.current; const run = node.requestFullscreen || node.webkitEnterFullscreen; if (!run) setPlayError(true); else Promise.resolve(run.call(node)).catch(() => setPlayError(true)); }}>{t('iris.reader.fullscreen')}</button>
              {story.withText && <label className="check iris-control"><input type="checkbox" checked={captions} onChange={event => setCaptions(event.target.checked)}/>{t('iris.reader.captions')}</label>}
            </div>
            {playError && <p role="alert">{t('iris.error.PLAYBACK')}</p>}
            {!example && <p>{t('iris.reader.displayName')}: <bdi>{story.displayName || t('iris.reader.unnamed')}</bdi></p>}
            {!story.withText && <p className="notice">{t('iris.reader.videoOnlyNote')}</p>}
          </section>
          {story.withText && <section className="iris-side" aria-labelledby="iris-reader-text">
            {spotlight && <aside className="iris-spotlight" aria-labelledby="iris-spotlight-title">
              <h2 id="iris-spotlight-title">{t('iris.reader.spotlightTitle')}</h2>
              <p>{t('iris.reader.spotlight')}</p>
              <Pair pair={spotlight} t={t}/>
              {spotlightIndex >= 0 && <button className="secondary" onClick={() => play(spotlightIndex)}>{`${t('iris.reader.playPassage')} ${spotlightIndex + 1}`}</button>}
              <p className="iris-fair">{t('iris.reader.fair')}</p>
            </aside>}
            <h2 id="iris-reader-text">{team ? t('iris.reader.approvedTeam') : t('iris.reader.approved')}</h2>
            <p data-testid="iris-changed">{fill(team ? t('iris.reader.changedTeam') : t('iris.reader.changed'), { changed: story.changed, proposed: story.proposed })}</p>
            {pairs.size > 0 && <p className="iris-legend">{t('iris.reader.legend')}</p>}
            {story.translations && <div className="iris-controls"><label className="iris-control">{t('iris.reader.readIn')}<select aria-label={t('iris.reader.readIn')} value={target} onChange={event => choose(event.target.value)}>{LANGUAGES.map(item => <option key={item.code} value={item.code} lang={item.code}>{item.nativeName}</option>)}</select></label><button className="secondary" onClick={() => choose('en')}>{t('iris.reader.original')}</button></div>}
            {busy && <p role="status">{t('iris.reader.translating')}</p>}
            {failed && <p role="alert">{t('iris.reader.failed')}</p>}
            {translation && <p className="notice">{t('iris.reader.machine')}</p>}
            <ol className="iris-reader-passages">{parts.map((part, index) => <li key={part.key} className="iris-passage" aria-current={index === active ? 'true' : undefined} onClick={event => { if (!event.target.closest('button')) play(index); }}>
              <div className="iris-passage-head">
                <button className="link-button" onClick={() => play(index)} aria-label={`${t('iris.reader.playPassage')} ${index + 1}`}><span aria-hidden="true">▶ </span>{t('iris.passage')} {index + 1} · {clock(part.start)} – {clock(part.end)}</button>
                {index === active && <strong className="iris-current">{t('iris.reader.current')}</strong>}
              </div>
              {pairs.has(part.key) && !translation ? <Pair pair={pairs.get(part.key)} t={t}/> : <p lang={textLanguage} dir={findLanguage(textLanguage)?.dir || 'ltr'}>{part.text}</p>}
            </li>)}</ol>
          </section>}
        </div>
        {example && <><p>{t('iris.reader.exampleText')}</p><p className="actions"><a className="primary" href="/iris5">{t('iris.start.own')}</a></p></>}
      </>}
      {!example && story && <p className="notice">{t('iris.reader.local')}</p>}
    </main><footer>{t('iris.prototype')} · ASL · {t('iris.localOnly')}</footer>
  </div>;
}
