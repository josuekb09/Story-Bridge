import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { useUiLanguage } from '../lib/i18n.js';
import { cleanMessage, MAX_MESSAGE, messageLength, messageProblem } from '../lib/message-text.js';
import CommentChoice from './CommentChoice.jsx';
import ReportPostAction from './ReportPostAction.jsx';
import { LoadFailed, StorySkeletons } from './StoryList.jsx';
import '../styles/components/messages.css';

const post = (url, method, body) => api(url, { method, headers: { 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
const HELD = { hidden: 'messages.hidden', reported: 'messages.reported', waiting: 'messages.waiting' };

// One text field, for a comment, a reply or a correction.
function WordsForm({ label, start = '', help = '', button, busy, onSend, onCancel = null }) {
  const { t } = useUiLanguage(), field = useId(), [text, setText] = useState(start), [problem, setProblem] = useState('');
  const left = MAX_MESSAGE - messageLength(cleanMessage(text));
  async function submit(event) {
    event.preventDefault();
    const words = cleanMessage(text), found = messageProblem(words);
    if (found) { setProblem(`messages.${found}`); return; }
    if (await onSend(words)) setText('');
  }
  return <form onSubmit={submit} className="messages-form" onKeyDown={event => { if (event.key === 'Escape' && onCancel) onCancel(); }}>
    <label htmlFor={field}>{label}</label>
    <textarea id={field} rows={2} dir="auto" autoFocus={!!onCancel} value={text} disabled={busy} aria-describedby={`${field}-help`} onChange={event => { setText(event.target.value); setProblem(''); }}/>
    <p id={`${field}-help`} className="muted">{help} <span className={left < 0 ? 'messages-over' : undefined}>{t('messages.left').replace('{count}', String(left))}</span></p>
    <div className="messages-actions"><button className="primary" disabled={busy}>{button}</button>{onCancel && <button type="button" className="secondary" disabled={busy} onClick={onCancel}>{t('messages.cancel')}</button>}</div>
    {problem && <p className="field-error" role="alert">{t(problem)}</p>}
  </form>;
}

// Comments under a public story, with one level of replies. The author chooses whether they appear at
// once, wait to be accepted, or are off.
// inPanel: over the feed, where waiting and failing must be shown too. startHere: the reader comes back
// from signing in to comment. onCount hears how many comments can be read.
export default function Messages({ storyId, signedIn, onSignIn, onReported, inPanel = false, startHere = false, onStarted = () => {}, onCount = () => {} }) {
  const { t, lang } = useUiLanguage();
  const base = `/api/stories/${encodeURIComponent(storyId)}/messages`, id = useId(), title = useRef(null);
  const [data, setData] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [open, setOpen] = useState(null), [wanted, setWanted] = useState(''); // open: { id, what } is the form or question shown under one comment
  const turn = useRef(0);
  const load = useCallback(async () => { const own = ++turn.current; const answer = await api(base).catch(() => null); if (own === turn.current) setData(answer || { available: false, items: [] }); }, [base]);
  useEffect(() => { setData(null); setError(''); setNotice(''); setOpen(null); load(); return () => { turn.current += 1; }; }, [load, signedIn]);
  const shownCount = data?.available && !data.off ? data.items.filter(item => item.state === 'accepted').length : null;
  useEffect(() => { if (shownCount !== null) onCount(shownCount); }, [shownCount]); // eslint-disable-line react-hooks/exhaustive-deps
  const canStart = startHere && !!data?.available;
  useEffect(() => { if (!canStart) return; title.current?.scrollIntoView({ block: 'start' }); title.current?.focus({ preventScroll: true }); onStarted(); }, [canStart]); // eslint-disable-line react-hooks/exhaustive-deps
  if (inPanel && !data) return <StorySkeletons count={1}/>;
  if (inPanel && !data.available) return <LoadFailed onRetry={() => { setData(null); load(); }}/>;
  if (inPanel && data.off && !data.isAuthor) return <section className="messages"><h2>{t('messages.title')}</h2><p className="muted">{t('messages.closed')}</p></section>;
  if (!data?.available || data.off && !data.isAuthor) return null;

  // The button that was pressed may disappear, so the focus goes to the heading.
  async function run(job, done = '') {
    setBusy(true); setError(''); setNotice('');
    try { const answer = await job(); setOpen(null); await load(); setNotice(typeof done === 'function' ? done(answer) : done); return true; }
    catch (cause) {
      const code = cause.data?.code;
      setError(cause.status === 429 ? 'messages.tooMany' : code === 'late' ? 'messages.late' : cause.status === 404 ? 'messages.gone' : cause.status === 403 ? 'messages.closed' : cause.status === 400 ? 'messages.refusedText' : 'messages.failed');
      return false;
    } finally { setBusy(false); title.current?.focus({ preventScroll: true }); }
  }
  const send = parentId => words => run(() => post(base, 'POST', { text: words, ...(parentId ? { parentId } : {}) }), answer => answer.state === 'accepted' ? 'messages.posted' : 'messages.sent');
  const act = (item, action, done) => run(() => post(`/api/messages/${item.id}${action ? `/${action}` : ''}`, action ? 'POST' : 'DELETE'), done);
  const day = value => { try { return new Date(value).toLocaleDateString(lang, { day: 'numeric', month: 'long' }); } catch { return new Date(value).toLocaleDateString(); } };
  const nameOf = item => item.name || t('messages.member'), show = (item, what) => { setOpen({ id: item.id, what }); setError(''); setNotice(''); };
  const waiting = data.isAuthor && data.items.some(item => item.state === 'waiting');
  const shownAs = t(data.myName ? 'messages.nameShown' : 'messages.memberShown').replace('{name}', () => data.myName);
  const help = `${data.isAuthor && !data.myName ? '' : `${shownAs} `}${t(data.mode === 'open' || data.isAuthor ? 'messages.howOpen' : 'messages.how')}`;

  function comment(item) {
    const name = nameOf(item), is = what => open?.id === item.id && open.what === what, waits = item.state === 'waiting', button = (key, onClick, className = 'secondary') => <button type="button" className={className} disabled={busy} aria-label={`${t(key)}: ${name}`} onClick={onClick}>{t(key)}</button>;
    const replies = item.parentId ? [] : data.items.filter(reply => reply.parentId === item.id);
    return <li key={item.id} className={item.state === 'accepted' ? undefined : 'is-waiting'}>
      <p className="messages-meta"><b dir="auto">{name}</b>{item.byAuthor && <span className="messages-badge">{t('messages.author')}</span>} <time dateTime={item.at}>{day(item.at)}</time>{item.edited && <span className="muted"> · {t('messages.edited')}</span>}</p>
      {is('edit') ? <WordsForm label={t('messages.editLabel')} start={item.text} help={t('messages.editHelp')} button={t('messages.save')} busy={busy} onCancel={() => setOpen(null)} onSend={words => run(() => post(`/api/messages/${item.id}`, 'PUT', { text: words }), answer => answer.state === 'accepted' ? 'messages.changed' : 'messages.changedWaiting')}/> : <p className="messages-text" dir="auto">{item.text}</p>}
      {item.mine && HELD[item.state] && <p className="muted">{t(HELD[item.state])}</p>}
      {!open || open.id !== item.id ? <div className="messages-actions">
        {data.isAuthor && waits && button('messages.accept', () => act(item, 'accept', 'messages.accepted'), 'primary')}
        {data.isAuthor && waits && button('messages.refuse', () => act(item, 'refuse', 'messages.removed'))}
        {signedIn && data.ready && !item.parentId && item.state === 'accepted' && button('messages.reply', () => show(item, 'reply'))}
        {item.canEdit && button('messages.edit', () => show(item, 'edit'))}
        {(item.mine || data.isAuthor && !waits) && button(item.mine ? 'messages.delete' : 'messages.remove', () => show(item, 'delete'))}
        {data.isAuthor && !item.mine && button('messages.block', () => show(item, 'block'))}
        {signedIn && !item.mine && <ReportPostAction postId={item.id} url={`/api/messages/${item.id}/report`} title={t('messages.report')} signedIn onReported={onReported}/>}
      </div> : null}
      {(is('block') || is('delete')) && <div className="messages-ask" role="group" aria-label={t(is('block') ? 'messages.block' : 'messages.remove')}><p>{t(is('block') ? 'messages.blockAsk' : 'messages.deleteAsk')}</p><div className="messages-actions"><button type="button" className="danger" autoFocus disabled={busy} onClick={() => is('block') ? act(item, 'block', 'messages.blocked') : act(item, '', item.mine ? 'messages.deleted' : 'messages.removed')}>{t(is('block') ? 'messages.blockYes' : 'messages.deleteYes')}</button><button type="button" className="secondary" disabled={busy} onClick={() => setOpen(null)}>{t('messages.cancel')}</button></div></div>}
      {is('reply') && <WordsForm label={t('messages.replyTo').replace('{name}', () => name)} help={help} button={t('messages.sendReply')} busy={busy} onCancel={() => setOpen(null)} onSend={send(item.id)}/>}
      {replies.length > 0 && <ul className="messages-list messages-replies">{replies.map(comment)}</ul>}
    </li>;
  }

  return <section className={inPanel ? 'messages' : 'panel messages'} aria-labelledby={`${id}-title`}>
    <h2 id={`${id}-title`} ref={title} tabIndex={-1}>{t('messages.title')}</h2>
    {data.isAuthor && data.ready && <CommentChoice name={`${id}-mode`} legend={t('messages.modeLabel')} value={wanted || data.mode} disabled={busy} onChange={mode => { setWanted(mode); run(() => post(`/api/stories/${encodeURIComponent(storyId)}/comments`, 'PUT', { mode })).finally(() => setWanted('')); }}/>}
    {waiting && <p>{t('messages.decide')}</p>}
    {!data.off && !data.items.length && <p className="muted">{t(data.isAuthor ? 'messages.noneAuthor' : 'messages.none')}</p>}
    {data.items.length > 0 && <ul className="messages-list" aria-live="polite" aria-relevant="additions">{data.items.filter(item => !item.parentId).map(comment)}</ul>}
    {notice && <p className="success" role="status">{t(notice)}</p>}
    {error && <p className="field-error" role="alert">{t(error)}</p>}
    {!data.isAuthor && signedIn && <WordsForm label={t('messages.write')} help={help} button={t('messages.send')} busy={busy} onSend={send('')}/>}
    {!signedIn && <button type="button" className="primary" onClick={() => onSignIn(storyId)}>{t('messages.signIn')}</button>}
  </section>;
}
