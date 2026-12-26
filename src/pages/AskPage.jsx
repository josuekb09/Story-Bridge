import { useEffect, useRef, useState } from 'react';
import { AUDIENCE_CHOICES, audienceLabelKey } from '../audience.js';
import { cleanElderIds, ELDER_THEMES, elderLanguage, elderText } from '../lib/elder-questions.js';
import { useUiLanguage } from '../lib/i18n.js';
import '../styles/components/ask.css';

// Questions to ask a parent or grandparent, then a consent step, then the usual recorder.
// The chosen questions are in the address, so a link or a reload keeps them. The name that is typed
// here goes nowhere until the story is saved.
const KEY = 'story-bridge-ask';
const saved = () => { try { return sessionStorage.getItem(KEY) || ''; } catch { return ''; } };

export default function AskPage({ signedIn, onSignIn, onStart }) {
  const { t, lang } = useUiLanguage(), text = item => elderText(item, lang), written = elderLanguage(lang);
  const [chosen, setChosen] = useState(() => cleanElderIds(new URLSearchParams(window.location.search).get('q') || saved()));
  const [name, setName] = useState(''), [audience, setAudience] = useState('private'), [agreed, setAgreed] = useState(false);
  const [problem, setProblem] = useState(''), [message, setMessage] = useState('');
  const nameBox = useRef(null), agreeBox = useRef(null);
  const link = `${window.location.origin}/ask${chosen.length ? `?q=${chosen.join(',')}` : ''}`;
  useEffect(() => {
    try { sessionStorage.setItem(KEY, chosen.join(',')); } catch { /* private mode */ }
    if (window.location.pathname === '/ask') window.history.replaceState(window.history.state, '', chosen.length ? `/ask?q=${chosen.join(',')}` : '/ask');
  }, [chosen]);
  const toggle = id => { setMessage(''); setChosen(all => cleanElderIds(all.includes(id) ? all.filter(item => item !== id) : [...all, id])); };
  async function share() {
    try { if (navigator.share) { await navigator.share({ title: t('ask.title'), url: link }); return; } } catch (error) { if (error?.name === 'AbortError') return; }
    setMessage(await navigator.clipboard?.writeText(link).then(() => true, () => false) ? 'card.copied' : 'card.copyFailed');
  }
  function start(event) {
    event.preventDefault();
    if (!name.trim()) { setProblem('name'); nameBox.current?.focus(); return; }
    if (!agreed) { setProblem('agree'); agreeBox.current?.focus(); return; }
    onStart({ name: name.trim(), audience, questions: chosen });
  }
  return <main className={`ask-page${chosen.length ? ' has-choice' : ''}`}>
    <h1>{t('ask.title')}</h1>
    <p className="intro">{t('ask.intro')}</p>
    <ul className="ask-tips">{['tip1', 'tip2', 'tip3'].map(key => <li key={key}>{t(`ask.${key}`)}</li>)}</ul>
    {ELDER_THEMES.map(theme => <fieldset key={theme.id} className={`ask-theme${theme.questions.some(question => chosen.includes(question.id)) ? ' is-chosen' : ''}`}><legend lang={written}>{text(theme)}</legend>
      {theme.questions.map(question => <label key={question.id} className={chosen.includes(question.id) ? 'is-chosen' : ''}><input type="checkbox" checked={chosen.includes(question.id)} onChange={() => toggle(question.id)}/><span lang={written}>{text(question)}</span></label>)}
    </fieldset>)}
    <div className="ask-tools">
      <p role="status">{message ? t(message) : t('ask.count').replace('{count}', String(chosen.length))}</p>
      <div className="actions"><button type="button" className="secondary" onClick={() => window.print()}>{t(chosen.length ? 'ask.print' : 'ask.printAll')}</button><button type="button" className="secondary" onClick={share}>{t('ask.share')}</button></div>
    </div>
    <section className="ask-consent" aria-labelledby="ask-consent-title">
      <h2 id="ask-consent-title">{t('ask.consentTitle')}</h2>
      <p>{t('ask.consentIntro')}</p>
      {!signedIn ? <><p className="muted">{t('ask.signInHelp')}</p><button type="button" className="primary" onClick={onSignIn}>{t('ask.signIn')}</button></> : <form onSubmit={start} noValidate>
        <label htmlFor="ask-name">{t('ask.name')}</label>
        <input id="ask-name" ref={nameBox} maxLength={120} autoComplete="off" value={name} aria-invalid={problem === 'name'} aria-describedby={problem === 'name' ? 'ask-name-help ask-name-error' : 'ask-name-help'} onChange={event => { setName(event.target.value); setProblem(''); }}/>
        <p className="muted" id="ask-name-help">{t('ask.nameHelp')}</p>
        {problem === 'name' && <p className="field-error" id="ask-name-error" role="alert">{t('ask.nameMissing')}</p>}
        <fieldset><legend>{t('ask.audience')}</legend>{[...AUDIENCE_CHOICES].reverse().map(choice => <label key={choice}><input type="radio" name="ask-audience" checked={audience === choice} onChange={() => { setAudience(choice); setAgreed(false); }}/><span><b>{t(audienceLabelKey(choice))}</b> <span className="muted">{t(`${audienceLabelKey(choice)}Description`)}</span></span></label>)}</fieldset>
        <blockquote><b>{t('ask.sayAloud')}</b><p>{t(`ask.say.${audience}`)}</p></blockquote>
        <label className="ask-agree"><input type="checkbox" ref={agreeBox} checked={agreed} aria-invalid={problem === 'agree'} aria-describedby={problem === 'agree' ? 'ask-agree-error' : undefined} onChange={event => { setAgreed(event.target.checked); setProblem(''); }}/><span>{t('ask.agreed').replace('{name}', () => name.trim() || t('ask.thisPerson'))}</span></label>
        {problem === 'agree' && <p className="field-error" id="ask-agree-error" role="alert">{t('ask.agreeMissing')}</p>}
        <button className="primary">{t('ask.start')}</button>
      </form>}
    </section>
  </main>;
}
