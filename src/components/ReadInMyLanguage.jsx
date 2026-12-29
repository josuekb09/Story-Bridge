// "Read in my language": every reader can read any post in any of the languages in lib/languages.js.
// Owner: Claude (see docs/COLLAB.md).
// With AI_PROVIDER=nebius the server translates first (/api/read-translate) and the browser asks
// Google only if the server has no answer. With legacy, the browser goes first, then the server. Output is always labelled as
// machine translation and never replaces the original. The server keeps Nebius answers so the same
// text is not paid for twice.
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { findLanguage, LANGUAGES } from '../lib/languages.js';
import { languageCode } from '../lib/language-code.js';
import { api } from '../lib/api.js';
import { useUiLanguage } from '../lib/i18n.js';
import { getAiStatus, usesNebius } from '../lib/ai-status.js';
import { checkKept, keepsInText } from '../lib/keeps.js';
import { nebiusStatus } from '../lib/nebius-languages.js';
import { authorName } from './AuthorAvatar.jsx';
import AppIcon from './AppIcon.jsx';
import KeptText, { KeptCount } from './KeptText.jsx';

const CheckTranslation = lazy(() => import('./CheckTranslation.jsx'));
const MAX_CHARS = 5000;

// Translate in the reader's own browser first (Google's public endpoint; works from home and
// mobile networks), then fall back to our server. Chunked so long posts work too.
function chunks(text, size = 600) {
  const out = []; let rest = String(text);
  while (rest.length > size) {
    let cut = Math.max(rest.lastIndexOf('\n', size), rest.lastIndexOf('. ', size));
    if (cut < size * 0.4) cut = rest.lastIndexOf(' ', size);
    if (cut < 1) cut = size;
    out.push(rest.slice(0, cut + 1)); rest = rest.slice(cut + 1);
  }
  if (rest) out.push(rest);
  return out;
}
async function translateInBrowser(text, source, target) {
  const parts = [];
  for (const part of chunks(text)) {
    if (!part.trim()) { parts.push(part); continue; }
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&sl=${encodeURIComponent(source || 'auto')}&tl=${encodeURIComponent(target)}&q=${encodeURIComponent(part)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined });
    if (!res.ok) throw new Error(`google-${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data?.[0])) throw new Error('google-shape');
    parts.push(data[0].map(row => row?.[0] || '').join(''));
  }
  const value = parts.join(' ').replace(/ +\n/g, '\n').trim();
  if (!value) throw new Error('empty');
  return value;
}
// The server is told which story and which of its texts, never the text itself. It checks that
// this reader may see the story, so the session goes with the request.
async function translateOnServer(storyId, field, target) {
  const data = await api('/api/read-translate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ storyId, field, target }) });
  if (!data?.translation) throw new Error('empty');
  return data;
}

// A version that a speaker has checked comes before any machine translation. Without one, or without
// an answer, the reader gets the machine translation as before.
async function checkedVersion(story, target) {
  const { checked } = await api(`/api/stories/${encodeURIComponent(story.id)}/checked/${target}`);
  if (!checked) return null;
  return { translation: checked.translation, provider: 'speaker', name: checked.name, kept: checked.kept, notes: keepsInText(story.text, story.keeps).map(keep => ({ term: keep.term, original: keep.note, note: '' })) };
}

const PREF_KEY = 'story-bridge-read-language';
function savedTarget() { try { return localStorage.getItem(PREF_KEY) || ''; } catch { return ''; } }
export const rememberReadLanguage = code => saveTarget(code);
function saveTarget(code) { try { localStorage.setItem(PREF_KEY, code); } catch { /* private mode */ } }

function defaultTarget(uiLang, source) {
  const saved = findLanguage(savedTarget());
  if (saved && saved.code !== source) return saved.code;
  const ui = findLanguage(uiLang);
  if (ui && ui.code !== source) return ui.code;
  return source === 'en' ? 'fr' : 'en';
}

// field: "text" for the story, "translation" for the author's own translation of it.
// checker: from useChecker(), where a member may correct the translation.
// isPrivate: the story is not public, so the reader is told before its text leaves the site.
export default function ReadInMyLanguage({ story, field = 'text', className = '', isPrivate = false, checker = null }) {
  const text = story?.[field] || '';
  const sourceLanguage = field === 'translation' ? story?.translationLanguage : story?.originalLanguage;
  const { lang: uiLang, t } = useUiLanguage();
  const tr = (key, fallback) => {
    // The reader controls use reviewed English/French labels; unreviewed machine drafts of these few words fall back to English.
    if (key === 'showOriginal' && uiLang !== 'en' && uiLang !== 'fr') return fallback;
    const value = t(key);
    return !value || value === key ? fallback : value;
  };
  const source = languageCode(sourceLanguage);
  const [target, setTarget] = useState(() => defaultTarget(uiLang, source));
  const [state, setState] = useState('idle'); // idle | translating | done | error
  const [output, setOutput] = useState(null); // { translation, provider, model, kept, notes }
  const request = useRef(0); // only the newest answer may be shown, whatever order they arrive in
  const lang = findLanguage(target) || findLanguage('en');

  useEffect(() => { request.current += 1; setState('idle'); setOutput(null); }, [text]);
  useEffect(() => { setTarget(defaultTarget(uiLang, source)); }, [uiLang, source]);

  if (!text || !String(text).trim()) return null;

  const off = nebiusStatus(lang.code) === 'off';
  const googleUrl = `https://translate.google.com/?sl=${encodeURIComponent(source || 'auto')}&tl=${encodeURIComponent(lang.code)}&op=translate&text=${encodeURIComponent(String(text).slice(0, MAX_CHARS))}`;

  async function translate(code = target) {
    const id = ++request.current;
    setState('translating');
    try {
      let value = field === 'text' && !isPrivate ? await checkedVersion(story, code).catch(() => null) : null;
      if (id !== request.current) return;
      const server = () => translateOnServer(story.id, field, code);
      const browser = async () => {
        const sent = String(text).slice(0, MAX_CHARS), translation = await translateInBrowser(sent, source, code);
        // This route knows nothing about kept words, so say honestly which ones it changed.
        const keeps = keepsInText(sent, story.keeps);
        return { translation, provider: 'google', kept: checkKept(translation, keeps.map(keep => keep.term)), notes: keeps.map(keep => ({ term: keep.term, original: keep.note, note: '' })) };
      };
      if (!value && nebiusStatus(code) === 'off') { setOutput(null); setState('unchecked'); return; }
      const [first, second] = value ? [() => value] : usesNebius(await getAiStatus()) ? [server, browser] : [browser, server];
      try { value = await first(); }
      catch (error) { console.warn('read-in-my-language: first route failed, trying the other', error?.message); value = await second(); }
      if (id !== request.current) return;
      setOutput(value); setState('done');
    } catch (error) {
      if (id !== request.current) return;
      console.warn('read-in-my-language', error?.message || error);
      setState('error');
    }
  }

  function choose(code) { setTarget(code); saveTarget(code); if (state === 'done' || state === 'error') translate(code); }

  const picker = <select className="read-in-language-select" aria-label={tr('readLanguagePicker', 'Language to read in')} value={target} onChange={event => choose(event.target.value)} translate="no">
    {LANGUAGES.filter(l => l.code !== source).map(l => <option key={l.code} value={l.code}>{l.nativeName}{l.nativeName !== l.name ? ` (${l.name})` : ''}</option>)}
  </select>;

  return <div className={`read-in-language ${className}`.trim()}>
    <div className="read-in-language-bar">
      {off && state === 'unchecked' ? <a href={googleUrl} target="_blank" rel="noreferrer noopener">{tr('openInGoogleTranslate', 'Open in Google Translate').replace('{language}', () => lang.nativeName)}<AppIcon name="external"/></a> : <button type="button" className="read-in-language-button" onClick={() => state === 'done' ? (setState('idle'), setOutput(null)) : translate()} disabled={state === 'translating'} aria-expanded={state === 'done'}>
        <AppIcon name="languages"/>{state === 'done' ? tr('showOriginal', 'Hide translation') : state === 'translating' ? tr('translating', 'Translating…') : tr('ui.readIn', 'Read in')}
      </button>}
      {picker}
    </div>
    {isPrivate && <p className="muted read-in-language-private">{t('nebius.privateRead')}</p>}
    {state === 'done' && <div className="read-in-language-output" lang={lang.code} dir={lang.dir}>
      <p className="post-translation-label"><bdi>{lang.nativeName}</bdi> · <bdi>{output.provider === 'speaker' ? <><b>{t('check.label')}</b>{output.name && <> · {output.name}</>}</> : output.provider === 'nebius' ? `${t('nebius.read.label').replace('{model}', () => output.model)}${nebiusStatus(lang.code) === 'experimental' ? ` ${t('nebius.read.experimental')}` : ''}` : tr('machineTranslationLabel', 'Machine translation, not checked by a speaker')}</bdi></p>
      <KeptText dir={lang.dir || 'ltr'} text={output.translation} keeps={output.notes} author={authorName(story)}/>
      <KeptCount kept={output.kept}/>
    </div>}
    {state === 'error' && <p className="muted read-in-language-fallback" role="status">
      {tr('translationUnavailable', 'Translation is not available right now.')} {t('ui.translationHelp')}{' '}
      <button type="button" className="text-button" onClick={() => translate()}>{t('ui.retry')}</button>{' '}
      <a href={googleUrl} target="_blank" rel="noreferrer noopener">{tr('openInGoogleTranslate', 'Open in Google Translate').replace('{language}', () => lang.nativeName)}<AppIcon name="external"/></a>
    </p>}
    {checker?.offers && checker.languages.includes(lang.code) && !isPrivate && field === 'text' && <Suspense fallback={null}><CheckTranslation story={story} language={lang} draft={state === 'done' ? output.translation : ''} onSaved={() => translate()}/></Suspense>}
  </div>;
}
