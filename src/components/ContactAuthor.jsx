import AppIcon from './AppIcon.jsx';
import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { useUiLanguage } from '../lib/i18n.js';
import { MAX_REQUEST } from '../lib/message-text.js';
import DirectWords from './DirectWords.jsx';
import '../styles/components/messages.css';

// "Message the storyteller", for signed-in people. The server answers "no" without a reason when this
// person cannot be written to, and then nothing is shown.
export default function ContactAuthor({ storyId, onOpen }) {
  const { t } = useUiLanguage(), url = `/api/stories/${encodeURIComponent(storyId)}/contact`, start = useRef(null);
  const [data, setData] = useState(null), [writing, setWriting] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), [sent, setSent] = useState(false);
  useEffect(() => { let open = true; setData(null); api(url).then(answer => { if (open) setData(answer); }, () => {}); return () => { open = false; }; }, [url]);
  if (!data || data.state === 'no') return null;
  async function send(text) {
    setBusy(true); setError('');
    try { setData(await api(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }) })); setWriting(false); setSent(true); return true; }
    catch (cause) {
      if (cause.data?.code === 'already') { setData({ state: 'asked', conversationId: cause.data.conversationId }); setWriting(false); return true; }
      setError(cause.status === 429 ? 'dm.tooMany' : cause.status === 403 ? 'dm.closedPerson' : cause.status === 400 ? 'dm.refusedText' : 'dm.failed'); return false;
    } finally { setBusy(false); }
  }
  const cancel = () => { setWriting(false); setError(''); setTimeout(() => start.current?.focus()); };
  return <section className="contact-author" aria-label={t('dm.write')}>
    {data.state === 'can' && !writing && <button type="button" className="secondary" ref={start} onClick={() => setWriting(true)}><AppIcon name="mail"/>{t('dm.write')}</button>}
    {writing && <DirectWords label={t('dm.first')} max={MAX_REQUEST} links={false} busy={busy} button={t('dm.sendRequest')} onSend={send} onCancel={cancel} help={`${t(data.myName ? 'messages.nameShown' : 'messages.memberShown').replace('{name}', () => data.myName)} ${t('dm.firstHelp')}`}/>}
    {sent && <p className="success" role="status">{t('dm.requestSent')}</p>}
    {data.conversationId && <a className="contact-author-open" href={`/messages/${data.conversationId}`} onClick={event => { event.preventDefault(); onOpen(data.conversationId); }}><AppIcon name="mail"/>{t('dm.open')}</a>}
    {error && <p className="field-error" role="alert">{t(error)}</p>}
  </section>;
}
