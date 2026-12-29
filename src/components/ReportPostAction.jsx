import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { useUiLanguage } from '../lib/i18n.js';
import AppIcon from './AppIcon.jsx';
import '../styles/components/report.css';

const REASONS = ['wrong_or_harmful_information', 'disrespectful', 'sacred_or_restricted', 'privacy', 'spam', 'other'];

// The "more" menu of a story or a comment, with one entry: report it. Nobody reports their own words.
export default function ReportPostAction({ postId, url = `/api/posts/${encodeURIComponent(postId)}/report`, title = '', signedIn = false, isAuthor = false, onSignIn = () => {}, onReported = () => {} }) {
  const { t } = useUiLanguage(), menu = useRef(null), dialog = useRef(null);
  const [open, setOpen] = useState(false), [reason, setReason] = useState(''), [details, setDetails] = useState(''), [busy, setBusy] = useState(false), [failed, setFailed] = useState('');
  useEffect(() => { if (open) dialog.current?.showModal(); }, [open]);
  useEffect(() => {
    const close = event => { if (menu.current?.open && !menu.current.contains(event.target)) menu.current.open = false; };
    document.addEventListener('pointerdown', close); return () => document.removeEventListener('pointerdown', close);
  }, []);
  if (isAuthor) return null;

  function start() {
    menu.current.open = false;
    if (!signedIn) { onSignIn(); return; }
    setReason(''); setDetails(''); setFailed(''); setOpen(true);
  }
  async function submit(event) {
    event.preventDefault();
    if (!reason || busy) return;
    setBusy(true); setFailed('');
    try { await api(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ reason, details }) }); dialog.current?.close(); onReported(); }
    catch (cause) { setFailed(cause.message || t('card.report.failed')); }
    finally { setBusy(false); }
  }

  return <>
    <details className="post-menu" ref={menu} onKeyDown={event => { if (event.key === 'Escape' && menu.current.open) { event.stopPropagation(); menu.current.open = false; menu.current.querySelector('summary').focus(); } }}>
      <summary aria-label={title || t('ui.more')} title={title || t('ui.more')}><AppIcon name="more"/></summary>
      <button type="button" className="report-menu-action" onClick={start}><AppIcon name="flag"/>{t('ui.report')}</button>
    </details>
    {open && <dialog className="report-dialog" ref={dialog} aria-labelledby={`report-title-${postId}`} onClose={event => { event.stopPropagation(); setOpen(false); }}>
      <form onSubmit={submit}>
        <h2 id={`report-title-${postId}`}>{title || t('card.report.post')}</h2>
        <fieldset><legend>{t('card.report.why')}</legend>{REASONS.map(value => <label className="report-reason" key={value}><input type="radio" name={`report-reason-${postId}`} value={value} checked={reason === value} onChange={() => setReason(value)}/>{t(`card.report.${value}`)}</label>)}</fieldset>
        <label className="report-details">{t('card.report.details')}<textarea value={details} maxLength={1000} rows={3} onChange={event => setDetails(event.target.value)}/><small>{details.length}/1000</small></label>
        {failed && <p className="field-error" role="alert">{failed}</p>}
        <div className="actions"><button type="submit" className="primary" disabled={!reason || busy}>{t('messages.send')}</button><button type="button" className="secondary" disabled={busy} onClick={() => dialog.current.close()}>{t('messages.cancel')}</button></div>
      </form>
    </dialog>}
  </>;
}
