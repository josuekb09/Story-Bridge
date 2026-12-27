import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { useUiLanguage } from '../lib/i18n.js';
import { cleanMessage, MAX_MESSAGE, messageLength, messageProblem } from '../lib/message-text.js';
import ReportPostAction from './ReportPostAction.jsx';
import '../styles/components/messages.css';

const post = (url, method, body) => api(url, { method, headers: { 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });

// Short messages under a public story. The author accepts each one before others can read it.
export default function Messages({ storyId, signedIn, onSignIn, onReported }) {
  const { t, lang } = useUiLanguage();
  const base = `/api/stories/${encodeURIComponent(storyId)}/messages`, field = useId(), title = useRef(null);
  const [data, setData] = useState(null), [text, setText] = useState(''), [busy, setBusy] = useState(false);
  const [error, setError] = useState(''), [notice, setNotice] = useState(''), [asking, setAsking] = useState(null), [wantOff, setWantOff] = useState(null);
  const turn = useRef(0);
  const load = useCallback(async () => { const own = ++turn.current; const answer = await api(base).catch(() => null); if (own === turn.current) setData(answer); }, [base]);
  useEffect(() => { setData(null); setError(''); setNotice(''); setAsking(null); load(); return () => { turn.current += 1; }; }, [load, signedIn]);
  if (!data?.available || data.off && !data.isAuthor) return null;

  // The button that was pressed may disappear, so the focus goes to the heading.
  async function run(job, done = '') {
    setBusy(true); setError(''); setNotice('');
    try { await job(); setAsking(null); await load(); setNotice(done); return true; }
    catch (cause) { setError(cause.status === 429 ? 'messages.tooMany' : cause.status === 403 ? 'messages.closed' : cause.status === 400 ? 'messages.refusedText' : 'messages.failed'); return false; }
    finally { setBusy(false); title.current?.focus({ preventScroll: true }); }
  }
  async function send(event) {
    event.preventDefault();
    const words = cleanMessage(text), problem = messageProblem(words);
    if (problem) { setError(`messages.${problem}`); return; }
    if (await run(() => post(base, 'POST', { text: words }), 'messages.sent')) setText('');
  }
  const act = (item, action, done) => run(() => post(`/api/messages/${item.id}${action ? `/${action}` : ''}`, action ? 'POST' : 'DELETE'), done);
  const day = value => { try { return new Date(value).toLocaleDateString(lang, { day: 'numeric', month: 'long' }); } catch { return new Date(value).toLocaleDateString(); } };
  const nameOf = item => item.name || t('messages.member'), waiting = data.items.filter(item => item.state !== 'accepted');
  const left = MAX_MESSAGE - messageLength(cleanMessage(text));

  return <section className="panel messages" aria-labelledby={`${field}-title`}>
    <h2 id={`${field}-title`} ref={title} tabIndex={-1}>{t('messages.title')}</h2>
    {data.isAuthor && <label className="messages-switch"><input type="checkbox" checked={!(wantOff ?? data.off)} disabled={busy} onChange={event => { const off = !event.target.checked; setWantOff(off); run(() => post(`${base}/off`, 'PUT', { off })).finally(() => setWantOff(null)); }}/><span>{t('messages.allow')}</span></label>}
    {data.isAuthor && waiting.length > 0 && <p>{t('messages.decide')}</p>}
    {!data.off && !data.items.length && <p className="muted">{t(data.isAuthor ? 'messages.noneAuthor' : 'messages.none')}</p>}
    {data.items.length > 0 && <ul className="messages-list">{data.items.map(item => <li key={item.id} className={item.state === 'accepted' ? '' : 'is-waiting'}>
      <p className="messages-meta"><b dir="auto">{nameOf(item)}</b> <time dateTime={item.at}>{day(item.at)}</time></p>
      <p className="messages-text" dir="auto">{item.text}</p>
      {item.mine && item.state !== 'accepted' && <p className="muted">{t(item.state === 'hidden' ? 'messages.hidden' : 'messages.waiting')}</p>}
      <div className="messages-actions">
        {data.isAuthor && item.state === 'waiting' && <button type="button" className="primary" disabled={busy} aria-label={`${t('messages.accept')}: ${nameOf(item)}`} onClick={() => act(item, 'accept', 'messages.accepted')}>{t('messages.accept')}</button>}
        {data.isAuthor && <button type="button" className="secondary" disabled={busy} aria-label={`${t(item.state === 'waiting' ? 'messages.refuse' : 'messages.remove')}: ${nameOf(item)}`} onClick={() => act(item, 'refuse', 'messages.removed')}>{t(item.state === 'waiting' ? 'messages.refuse' : 'messages.remove')}</button>}
        {data.isAuthor && asking !== item.id && <button type="button" className="secondary" disabled={busy} aria-label={`${t('messages.block')}: ${nameOf(item)}`} onClick={() => setAsking(item.id)}>{t('messages.block')}</button>}
        {item.mine && <button type="button" className="secondary" disabled={busy} onClick={() => act(item, '', 'messages.deleted')}>{t('messages.delete')}</button>}
        {signedIn && !item.mine && <ReportPostAction postId={item.id} url={`/api/messages/${item.id}/report`} title={t('messages.report')} signedIn onReported={onReported}/>}
      </div>
      {asking === item.id && <div className="messages-ask" role="group" aria-label={t('messages.block')}><p>{t('messages.blockAsk')}</p><div className="messages-actions"><button type="button" className="danger" autoFocus disabled={busy} onClick={() => act(item, 'block', 'messages.blocked')}>{t('messages.blockYes')}</button><button type="button" className="secondary" disabled={busy} onClick={() => setAsking(null)}>{t('messages.cancel')}</button></div></div>}
    </li>)}</ul>}
    {notice && <p className="success" role="status">{t(notice)}</p>}
    {!data.isAuthor && signedIn && <form onSubmit={send} className="messages-form">
      <label htmlFor={field}>{t('messages.write')}</label>
      <textarea id={field} rows={2} dir="auto" value={text} disabled={busy} aria-describedby={`${field}-help`} onChange={event => { setText(event.target.value); setError(''); }}/>
      <p id={`${field}-help`} className="muted">{t(data.myName ? 'messages.nameShown' : 'messages.memberShown').replace('{name}', () => data.myName)} {t('messages.how')} <span className={left < 0 ? 'messages-over' : undefined}>{t('messages.left').replace('{count}', String(left))}</span></p>
      <button className="primary" disabled={busy}>{t('messages.send')}</button>
    </form>}
    {error && <p className="field-error" role="alert">{t(error)}</p>}
    {!signedIn && <button type="button" className="secondary" onClick={() => onSignIn(storyId)}>{t('messages.signIn')}</button>}
  </section>;
}
