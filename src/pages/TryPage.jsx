// /try: the same passage translated twice, plainly and with the author's words kept.
import { useEffect, useRef, useState } from 'react';
import KeptText, { KeptCount } from '../components/KeptText.jsx';
import { api } from '../lib/api.js';
import { useUiLanguage } from '../lib/i18n.js';
import '../styles/components/legal.css';
import '../styles/components/keeps.css';

export default function TryPage() {
  const { t, lang } = useUiLanguage();
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [passageId, setPassageId] = useState('');
  const [target, setTarget] = useState('');
  const [keep, setKeep] = useState([]);
  const [state, setState] = useState('idle'); // idle | running | done | error
  const [result, setResult] = useState(null);
  const [message, setMessage] = useState('');
  const request = useRef(0);
  useEffect(() => {
    let mounted = true;
    document.title = 'Try it — Story Bridge';
    api('/api/try').then(value => { if (!mounted) return; setData(value); const first = value.passages.find(item => !item.placeholder) || value.passages[0]; if (first) choose(first, value, ''); }, () => { if (mounted) setFailed(true); });
    return () => { mounted = false; request.current += 1; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function choose(item, from = data, current = target) {
    setPassageId(item.id); setKeep((item.keeps || []).map((_, index) => index)); clear();
    const codes = from.languages.filter(language => language.code !== item.languageCode).map(language => language.code);
    if (!codes.includes(current)) setTarget(codes.includes(lang) ? lang : codes.includes('en') ? 'en' : codes[0]);
  }
  // A result belongs to one set of choices. Changing a choice removes it from the screen.
  function clear() { request.current += 1; setResult(null); setState('idle'); }

  async function run() {
    const id = ++request.current;
    setState('running'); setResult(null);
    const ask = extra => api('/api/try', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ passageId, target, keep, ...extra }) });
    const show = value => { if (id === request.current) { setResult(value); setState('done'); } };
    // While a live run is slow, show a saved result if there is one. The live one replaces it.
    const slow = passage.saved?.includes(target) && setTimeout(() => ask({ savedOnly: true }).then(value => { if (id === request.current) setResult(current => current || value); }, () => {}), 4000);
    try { show(await ask()); }
    catch (error) { if (id === request.current) { setMessage(error.message); setState('error'); } }
    finally { clearTimeout(slow); }
  }

  const passage = data?.passages.find(item => item.id === passageId);
  const language = data?.languages.find(item => item.code === target);
  return <main className="legal-page info-page try-page">
    <h1>{t('nebius.try.title')}</h1>
    <p className="legal-lede">{t('nebius.try.intro')}</p>
    {failed && <p role="alert">{t('nebius.try.loadFailed')}</p>}
    {!data && !failed && <p role="status">{t('nebius.try.loading')}</p>}
    {passage && <>
      {data.passages.length > 1 && <label>{t('nebius.try.passage')} <select value={passageId} onChange={event => choose(data.passages.find(item => item.id === event.target.value))}>{data.passages.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>}
      <section className={`panel ${passage.placeholder ? 'try-placeholder' : ''}`}>
        <h2>{passage.placeholder ? passage.title : `${t('nebius.try.original')} · ${passage.language}`}</h2>
        {passage.placeholder ? <p>{passage.text}</p> : <>
          <KeptText className="story-text" text={passage.text} keeps={passage.keeps} author={passage.author}/>
          <p className="muted">{t('nebius.try.permission').replace('{name}', () => passage.author)}</p>
        </>}
      </section>
      {passage.placeholder ? <p className="notice" role="status">{t('nebius.try.notReady')}</p> : <>
        <fieldset className="try-choices"><legend>{t('nebius.try.words')}</legend>{passage.keeps.map((item, index) => <label className="check" key={item.term}><input type="checkbox" checked={keep.includes(index)} onChange={event => { setKeep(event.target.checked ? [...keep, index] : keep.filter(other => other !== index)); clear(); }}/> <span translate="no" dir="auto">{item.term}</span></label>)}</fieldset>
        <label>{t('nebius.try.language')} <select value={target} onChange={event => { setTarget(event.target.value); clear(); }}>{data.languages.filter(item => item.code !== passage.languageCode).map(item => <option key={item.code} value={item.code}>{item.nativeName}{item.nativeName !== item.name ? ` (${item.name})` : ''}</option>)}</select></label>
        <div className="actions"><button type="button" className="primary" disabled={state === 'running'} onClick={run}>{state === 'running' ? t('nebius.try.running') : t('nebius.try.run')}</button></div>
        <p className="muted">{t('nebius.try.limit')}</p>
        <div role="status">
          {state === 'done' && <p>{result.saved ? t('nebius.try.savedDone') : t('nebius.try.done')}{result.allWords && keep.length < passage.keeps.length ? ` ${t('nebius.try.allWords')}` : ''}</p>}
          {state === 'running' && result && <p>{t('nebius.try.savedWhileWaiting')}</p>}
        </div>
        {state === 'error' && <p className="field-error" role="alert">{message}</p>}
        {result && <div className="try-results">
          <section className="panel"><h2>{t('nebius.try.plain')}</h2><p className="story-text" lang={target} dir={language?.dir}>{result.plain}</p><KeptCount kept={result.plainKept}/></section>
          <section className="panel"><h2>{t('nebius.try.kept')}</h2><div lang={target} dir={language?.dir}><KeptText className="story-text" dir={language?.dir} text={result.translation} keeps={result.notes} author={passage.author}/></div><KeptCount kept={result.kept}/></section>
        </div>}
        {result && <p className="muted">{t('nebius.read.label').replace('{model}', () => result.model || '')} {language?.status === 'experimental' && t('nebius.read.experimental')}</p>}
      </>}
    </>}
  </main>;
}
