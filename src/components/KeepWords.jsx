// The author chooses which words stay unchanged in every translation, and may explain them.
// A model can point at words and ask about them. It never says what a word means.
import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { getAiStatus, usesNebius } from '../lib/ai-status.js';
import { useUiLanguage } from '../lib/i18n.js';
import { cleanTerm, inText, MAX_KEEPS, MAX_NOTE_CHARS, MAX_TERM_CHARS } from '../lib/keeps.js';
import '../styles/components/keeps.css';

export default function KeepWords({ text, originalLanguage, keeps = [], onChange, disabled = false }) {
  const { t } = useUiLanguage();
  const [nebius, setNebius] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [status, setStatus] = useState('idle'); // idle | busy | done | error
  const [message, setMessage] = useState('');
  const [word, setWord] = useState('');
  const [wordError, setWordError] = useState('');
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    getAiStatus().then(value => { if (mounted.current) setNebius(usesNebius(value)); });
    return () => { mounted.current = false; };
  }, []);

  if (!String(text || '').trim()) return null;
  // A word the author has taken out of the story is not shown, and is dropped when they save.
  const shown = keeps.filter(keep => inText(text, keep.term));
  const open = suggestions.filter(item => inText(text, item.term) && !keeps.some(keep => keep.term === item.term));
  const full = shown.length >= MAX_KEEPS;

  async function find() {
    setStatus('busy'); setMessage('');
    try {
      const data = await api('/api/keeps/suggest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, originalLanguage: originalLanguage || '' }) });
      if (!mounted.current) return;
      setSuggestions(data?.suggestions || []); setStatus('done');
    } catch (error) {
      if (!mounted.current) return;
      setMessage(error.message); setStatus('error');
    }
  }
  const keep = item => { if (!full) onChange([...shown, { term: item.term, kind: item.kind || 'other', note: '' }]); };
  const setNote = (term, note) => onChange(shown.map(item => item.term === term ? { ...item, note } : item));
  function addWord() {
    const term = cleanTerm(word);
    if (!term) return;
    if (!inText(text, term)) return setWordError(t('nebius.keep.notInText'));
    if (!shown.some(item => item.term === term)) keep({ term });
    setWord(''); setWordError('');
  }

  return <section className="keep-words" aria-labelledby="keep-words-title">
    <h2 id="keep-words-title">{t('nebius.keep.title')}</h2>
    <p className="muted">{t('nebius.keep.intro')}</p>
    {nebius && <>
      <button type="button" className="secondary" disabled={disabled || status === 'busy'} onClick={find}>{status === 'busy' ? t('nebius.keep.finding') : t('nebius.keep.find')}</button>
      <p className="muted keep-words-consent">{t('nebius.keep.consent')}</p>
    </>}
    <div role="status">
      {status === 'done' && !open.length && <p className="muted">{t('nebius.keep.none')}</p>}
      {status === 'error' && <p className="field-error">{message}</p>}
    </div>
    {open.length > 0 && <ul className="keep-words-list" aria-label={t('nebius.keep.suggestions')}>{open.map(item => <li key={item.term}>
      <p><b translate="no">{item.term}</b></p>
      <p>{item.question ? <span lang="en">{item.question}</span> : t('nebius.keep.ask')}</p>
      <div className="actions">
        <button type="button" className="secondary" disabled={full} onClick={() => keep(item)} aria-label={`${t('nebius.keep.keep')}: ${item.term}`}>{t('nebius.keep.keep')}</button>
        <button type="button" className="link-button" onClick={() => setSuggestions(list => list.filter(other => other.term !== item.term))} aria-label={`${t('nebius.keep.skip')}: ${item.term}`}>{t('nebius.keep.skip')}</button>
      </div>
    </li>)}</ul>}
    {shown.length > 0 && <ul className="keep-words-list keep-words-kept" aria-label={t('nebius.keep.kept')}>{shown.map((item, index) => <li key={item.term}>
      <p><b translate="no">{item.term}</b> <button type="button" className="link-button" disabled={disabled} onClick={() => onChange(shown.filter(other => other.term !== item.term))} aria-label={`${t('nebius.keep.remove')}: ${item.term}`}>{t('nebius.keep.remove')}</button></p>
      <label htmlFor={`keep-note-${index}`}>{t('nebius.keep.note')}</label>
      <textarea id={`keep-note-${index}`} rows="2" maxLength={MAX_NOTE_CHARS} disabled={disabled} value={item.note || ''} onChange={event => setNote(item.term, event.target.value)}/>
    </li>)}</ul>}
    {full ? <p className="muted">{t('nebius.keep.full').replace('{count}', MAX_KEEPS)}</p> : <div className="keep-words-add">
      <label htmlFor="keep-word">{t('nebius.keep.add')}</label>
      <div>
        <input id="keep-word" autoComplete="off" maxLength={MAX_TERM_CHARS} disabled={disabled} value={word} onChange={event => { setWord(event.target.value); setWordError(''); }} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); addWord(); } }} aria-invalid={!!wordError} aria-describedby={wordError ? 'keep-word-error' : undefined}/>
        <button type="button" className="secondary" disabled={disabled || !word.trim()} onClick={addWord}>{t('nebius.keep.addButton')}</button>
      </div>
      {wordError && <p className="field-error" id="keep-word-error" role="alert">{wordError}</p>}
    </div>}
  </section>;
}
