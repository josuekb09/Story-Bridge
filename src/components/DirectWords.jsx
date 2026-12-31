import { useId, useState } from 'react';
import { useUiLanguage } from '../lib/i18n.js';
import { cleanWords, messageLength, wordsProblem } from '../lib/message-text.js';
import '../styles/components/conversations.css';

// The field for a message to one person. links: whether the text may contain one.
export default function DirectWords({ label, max, links = true, help = '', button, busy, onSend, onCancel = null }) {
  const { t } = useUiLanguage(), id = useId(), [text, setText] = useState(''), [problem, setProblem] = useState('');
  const left = max - messageLength(cleanWords(text));
  async function submit(event) {
    event.preventDefault();
    const words = cleanWords(text), found = wordsProblem(words, { max, links });
    if (found) { setProblem(`dm.${found}`); return; }
    if (await onSend(words)) setText('');
  }
  return <form className="messages-form dm-form" onSubmit={submit} onKeyDown={event => { if (event.key === 'Escape' && onCancel) onCancel(); }}>
    <label htmlFor={id}>{label}</label>
    <textarea id={id} rows={3} dir="auto" autoFocus={!!onCancel} value={text} disabled={busy} aria-describedby={`${id}-help`} onChange={event => { setText(event.target.value); setProblem(''); }}/>
    <p id={`${id}-help`} className="muted">{help} <span className={left < 0 ? 'messages-over' : undefined}>{t('messages.left').replace('{count}', String(left))}</span></p>
    <div className="messages-actions"><button className="primary" disabled={busy}>{button}</button>{onCancel && <button type="button" className="secondary" disabled={busy} onClick={onCancel}>{t('messages.cancel')}</button>}</div>
    {problem && <p className="field-error" role="alert">{t(problem)}</p>}
  </form>;
}
