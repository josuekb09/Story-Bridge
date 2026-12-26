import { useEffect, useId, useState } from 'react';
import { api } from '../lib/api.js';
import { useUiLanguage } from '../lib/i18n.js';
import { findLanguage } from '../lib/languages.js';
import { checkKept, keepsInText } from '../lib/keeps.js';
import { KeptCount } from './KeptText.jsx';
import '../styles/components/checkers.css';

// The switch "I offer to check translations", in the profile and on the page of stories to check.
export function OfferToCheck({ checker, onEditProfile }) {
  const { t } = useUiLanguage();
  const [wanted, setWanted] = useState(null), [error, setError] = useState(false);
  if (!checker.available) return null;
  if (!checker.languages.length) return <p className="muted">{t('check.noLanguages')} {onEditProfile && <button type="button" className="link-button" onClick={onEditProfile}>{t('check.toProfile')}</button>}</p>;
  const names = checker.languages.map(code => findLanguage(code)?.nativeName || code).join(', ');
  async function change(offers) { setWanted(offers); setError(false); try { await checker.setOffers(offers); } catch { setError(true); } finally { setWanted(null); } }
  return <div className="check-offer"><label className="notify-check"><input type="checkbox" checked={wanted ?? checker.offers} disabled={wanted !== null} onChange={event => change(event.target.checked)}/><span>{t('check.offer').replace('{languages}', () => names)}</span></label>{error && <p className="field-error" role="alert">{t('check.failed')}</p>}</div>;
}

// Correct the translation on screen, or write one. draft: the text that is shown now, if any.
export default function CheckTranslation({ story, language, draft = '', onSaved }) {
  const { t } = useUiLanguage(), id = useId();
  const [open, setOpen] = useState(false), [mine, setMine] = useState(null), [text, setText] = useState('');
  const [showName, setShowName] = useState(false), [forBench, setForBench] = useState(false);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState('');
  const url = `/api/stories/${encodeURIComponent(story.id)}/checked/${language.code}`;
  useEffect(() => { setOpen(false); setMessage(''); setError(''); setMine(null); }, [url]);
  const load = async () => (await api(url).catch(() => null))?.mine || null;
  async function start() {
    setBusy(true); setMessage(''); setError('');
    const own = await load();
    setMine(own); setText(own?.translation || draft); setShowName(!!own?.showName); setForBench(!!own?.forBench); setOpen(true); setBusy(false);
  }
  async function send(event) {
    event.preventDefault();
    if (!text.trim()) { setError('check.empty'); return; }
    setBusy(true); setError('');
    try {
      const answer = await api(url, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ translation: text, showName, forBench }) });
      setOpen(false); setMessage(answer.state === 'accepted' ? 'check.shown' : 'check.sent'); if (answer.state === 'accepted') onSaved?.();
    } catch (cause) { setError(cause.status === 400 ? 'check.notAccepted' : cause.status === 429 ? 'check.tooMany' : 'check.failed'); }
    finally { setBusy(false); }
  }
  async function remove() { setBusy(true); try { await api(`/api/checked/${mine.id}`, { method: 'DELETE' }); setOpen(false); setMine(null); setMessage('check.deleted'); onSaved?.(); } catch { setError('check.failed'); } finally { setBusy(false); } }
  const terms = keepsInText(story.text, story.keeps).map(keep => keep.term);
  if (!open) return <div className="check-translation"><button type="button" className="secondary" disabled={busy} onClick={start}>{t(draft ? 'check.correct' : 'check.write').replace('{language}', () => language.nativeName)}</button>{message && <p className="success" role="status">{t(message)}</p>}</div>;
  return <form className="check-translation" onSubmit={send}>
    <label htmlFor={id}>{t('check.version').replace('{language}', () => language.nativeName)}</label>
    <p className="muted" id={`${id}-help`}>{t('check.help')}{mine && ` ${t(`check.state.${mine.state}`)}`}</p>
    <textarea id={id} autoFocus rows={8} maxLength={12000} lang={language.code} dir={language.dir || 'ltr'} value={text} disabled={busy} aria-describedby={`${id}-help`} onChange={event => { setText(event.target.value); setError(''); }}/>
    {terms.length > 0 && text.trim() && <><KeptCount kept={checkKept(text, terms)}/><p className="muted">{t('check.kept')}</p></>}
    <label className="notify-check"><input type="checkbox" checked={showName} disabled={busy} onChange={event => setShowName(event.target.checked)}/><span>{t('check.showName')}</span></label>
    <label className="notify-check"><input type="checkbox" checked={forBench} disabled={busy} onChange={event => setForBench(event.target.checked)}/><span>{t('check.forBench')}</span></label>
    {error && <p className="field-error" role="alert">{t(error)}</p>}
    <div className="actions"><button className="primary" disabled={busy}>{t('check.send')}</button><button type="button" className="secondary" disabled={busy} onClick={() => setOpen(false)}>{t('check.cancel')}</button>{mine && <button type="button" className="secondary" disabled={busy} onClick={remove}>{t('check.delete')}</button>}</div>
  </form>;
}
