import AppIcon from '../components/AppIcon.jsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import DirectWords from '../components/DirectWords.jsx';
import ReportPostAction from '../components/ReportPostAction.jsx';
import { useUiLanguage } from '../lib/i18n.js';
import { MAX_WORDS } from '../lib/message-text.js';
import '../styles/components/notifications.css';
import '../styles/components/messages.css';
import '../styles/components/conversations.css';

const EVERY = 20_000; // an open conversation looks for news while its tab is visible
const post = (url, body) => api(url, { method: 'POST', headers: { 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
const when = (value, lang) => { const options = { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }; try { return new Date(value).toLocaleString(lang, options); } catch { return new Date(value).toLocaleString(undefined, options); } };

function List({ onOpen }) {
  const { t, lang } = useUiLanguage(), [data, setData] = useState(null);
  useEffect(() => { let open = true; api('/api/conversations').then(answer => { if (open) setData(answer); }, () => { if (open) setData({ available: false }); }); return () => { open = false; }; }, []);
  const status = item => item.toAnswer ? 'dm.toAnswer' : item.state === 'asked' ? 'dm.waiting' : item.state === 'closed' ? 'dm.closed' : '';
  return <main className="notifications-page"><div className="notifications-head"><h1>{t('dm.title')}</h1></div>
    {!data ? <p role="status">{t('dm.loading')}</p> : !data.available ? <p role="status">{t('dm.unavailable')}</p> : !data.items.length ? <p>{t('dm.none')}</p>
      : <ul className="notifications-list">{data.items.map(item => <li key={item.id} className={item.unread ? 'is-unread' : ''}><a href={`/messages/${item.id}`} onClick={event => { if (event.metaKey || event.ctrlKey || event.shiftKey) return; event.preventDefault(); onOpen(item.id); }}>
        <span dir="auto">{item.name || t('messages.member')}</span><small>{item.unread && <b>{t('notify.new')} · </b>}{status(item) && <>{t(status(item))} · </>}<time dateTime={item.at}>{when(item.at, lang)}</time></small></a></li>)}</ul>}
    <p className="muted">{t('dm.private')} <a href="/privacy">{t('policy.privacy')}</a></p>
  </main>;
}

function Conversation({ id, onBack, onOpenStory, onReported, onRead }) {
  const { t, lang } = useUiLanguage(), url = `/api/conversations/${encodeURIComponent(id)}`;
  const [data, setData] = useState(null), [gone, setGone] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState(''), [asking, setAsking] = useState(false);
  const title = useRef(null), end = useRef(null), turn = useRef(0), read = useRef(onRead); read.current = onRead;
  const load = useCallback(async () => {
    const own = ++turn.current;
    try { const answer = await api(url); if (own === turn.current) { setData(answer); setGone(false); setError(before => before === 'dm.offline' ? '' : before); } }
    catch (cause) { if (own === turn.current && cause.status === 404) setGone(true); else if (own === turn.current) setError('dm.offline'); }
  }, [url]);
  useEffect(() => {
    setData(null); setGone(false); setError(''); setNotice(''); setAsking(false);
    load().then(() => read.current?.());
    const look = () => { if (document.visibilityState === 'visible') load(); }, timer = setInterval(look, EVERY);
    document.addEventListener('visibilitychange', look);
    return () => { turn.current += 1; clearInterval(timer); document.removeEventListener('visibilitychange', look); };
  }, [load]);
  const last = data?.messages.at(-1)?.id;
  useEffect(() => { if (last) end.current?.scrollIntoView?.({ block: 'nearest' }); }, [last]);
  const back = <button type="button" className="back" onClick={onBack}><AppIcon name="back"/>{t('dm.back')}</button>;
  if (gone) return <main className="notifications-page">{back}<h1>{t('dm.gone')}</h1></main>;
  if (!data) return <main className="notifications-page">{back}<p role={error ? 'alert' : 'status'}>{t(error || 'dm.loading')}</p></main>;
  const name = data.name || t('messages.member');
  async function run(job, done = '', leave = false) {
    setBusy(true); setError(''); setNotice('');
    try { await job(); setAsking(false); if (leave) onBack(); else { await load(); setNotice(done); } return true; }
    catch (cause) { setError(cause.status === 403 ? 'dm.cannotWrite' : cause.status === 429 ? 'dm.tooMany' : cause.status === 400 ? 'dm.refusedText' : 'dm.failed'); if (cause.status === 403) load(); return false; }
    finally { setBusy(false); if (!leave && done) title.current?.focus({ preventScroll: true }); }
  }
  const state = data.blocked ? 'dm.youBlocked' : data.state === 'closed' ? 'dm.closedHelp' : data.state === 'asked' && !data.toAnswer ? 'dm.waitingHelp' : data.state === 'accepted' && !data.canWrite ? 'dm.cannotWrite' : '';
  return <main className="notifications-page conversation">{back}
    <h1 ref={title} tabIndex={-1} dir="auto">{name}</h1>
    {data.story && <p className="muted">{t('dm.about')} <a href={`/stories/${encodeURIComponent(data.story.id)}`} dir="auto" onClick={event => { event.preventDefault(); onOpenStory({ id: data.story.id }); }}>{data.story.title || t('contact.untitled')}</a></p>}
    <ol className="conversation-list" aria-live="polite" aria-label={t('dm.with').replace('{name}', () => name)}>{data.messages.map(message => <li key={message.id} className={message.mine ? 'is-mine' : undefined}><b className="visually-hidden">{message.mine ? t('dm.you') : name}</b><p dir="auto">{message.text}</p><time dateTime={message.at}>{when(message.at, lang)}</time></li>)}</ol><span ref={end}/>
    {data.toAnswer && <section className="panel conversation-answer"><p>{t('dm.answerHelp').replace('{name}', () => name)}</p><div className="messages-actions"><button type="button" className="primary" disabled={busy} onClick={() => run(() => post(`${url}/accept`), 'dm.accepted')}>{t('dm.accept')}</button><button type="button" className="secondary" disabled={busy} onClick={() => run(() => post(`${url}/decline`), '', true)}>{t('dm.decline')}</button></div></section>}
    {state && <p role="status">{t(state)}</p>}
    {notice && <p className="success" role="status">{t(notice)}</p>}
    {data.canWrite && <DirectWords label={t('dm.message')} max={MAX_WORDS} button={t('messages.send')} busy={busy} onSend={text => run(() => post(`${url}/messages`, { text }))}/>}
    {error && <p className="field-error" role="alert">{t(error)}</p>}
    <div className="messages-actions conversation-tools">{!data.blocked && !asking && <button type="button" className="secondary" disabled={busy} onClick={() => setAsking(true)}>{t('messages.block')}</button>}<ReportPostAction postId={data.id} url={`${url}/report`} title={t('dm.report')} signedIn onReported={() => { setNotice('dm.reported'); onReported(); }}/></div>
    {asking && <div className="messages-ask" role="group" aria-label={t('messages.block')}><p>{t('dm.blockAsk')}</p><div className="messages-actions"><button type="button" className="danger" autoFocus disabled={busy} onClick={() => run(() => post(`${url}/block`), 'messages.blocked', data.toAnswer)}>{t('messages.blockYes')}</button><button type="button" className="secondary" disabled={busy} onClick={() => setAsking(false)}>{t('messages.cancel')}</button></div></div>}
    <p className="muted conversation-note">{t('dm.private')} <a href="/privacy">{t('policy.privacy')}</a></p>
  </main>;
}

// The list of conversations, or one of them.
export default function ConversationsPage({ id, onOpen, onBack, ...rest }) { return id ? <Conversation id={id} onBack={onBack} {...rest}/> : <List onOpen={onOpen}/>; }
