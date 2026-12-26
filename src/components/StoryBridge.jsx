// One story from elsewhere that shares something with this one, or nothing at all.
import { useEffect, useState } from 'react';
import { authorName } from './AuthorAvatar.jsx';
import { api } from '../lib/api.js';
import { useUiLanguage } from '../lib/i18n.js';
import ShareImageLater from './ShareImageLater.jsx';
import { languageCode } from '../lib/language-code.js';
import '../styles/components/bridge.css';

export default function StoryBridge({ story, title, isAuthor = false, onOpen }) {
  const { t } = useUiLanguage();
  const [data, setData] = useState(null);
  const [message, setMessage] = useState('');
  const [image, setImage] = useState(false);
  const url = `/api/stories/${encodeURIComponent(story.id)}/bridge`;
  useEffect(() => {
    let current = true;
    setData(null); setMessage(''); setImage(false);
    api(url).then(value => { if (current) setData(value); }, () => { /* no bridge is a normal state */ });
    return () => { current = false; };
  }, [url]);

  async function setHidden(hidden) {
    setMessage('');
    try {
      await api(`/api/admin/stories/${encodeURIComponent(story.id)}/bridge`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ hidden }) });
      setData(await api(url));
    } catch { setMessage(t('nebius.bridge.changeFailed')); }
  }

  if (!data || (!data.match && !data.hidden && !message)) return null;
  const { match } = data;
  const quote = (text, label) => <q lang={languageCode(label) || undefined} dir="auto">{text}</q>;
  return <section className="panel story-bridge" aria-labelledby="story-bridge-title">
    <h2 id="story-bridge-title">{t(!match ? 'nebius.bridge.title' : isAuthor ? 'nebius.bridge.twinYours' : 'nebius.bridge.twin')}</h2>
    {match && <>
      <p className="eyebrow">{match.theme}</p>
      <p lang="en">{match.reason}</p>
      <div className="story-bridge-quotes">
        <blockquote><p>{quote(match.quoteFrom, story.originalLanguage)}</p><footer>{t('nebius.bridge.thisStory')} · {story.originalLanguage}</footer></blockquote>
        <blockquote><p>{quote(match.quoteTo, match.originalLanguage)}</p><footer>{match.title || t('nebius.bridge.otherStory')} · {authorName(match)} · {match.originalLanguage}</footer></blockquote>
      </div>
      <a className="secondary story-bridge-open" href={`/stories/${encodeURIComponent(match.id)}`} onClick={event => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.button) return; event.preventDefault(); onOpen(match); }}>{t('nebius.bridge.open')}</a>
      {!image && <button type="button" className="secondary story-bridge-image" onClick={() => setImage(true)}>{t('card.twin')}</button>}
      <p className="muted">{t('nebius.bridge.label').replace('{model}', () => match.model)}</p>
    </>}
    {match && image && <ShareImageLater story={story} title={title} twin={match} onClose={() => setImage(false)}/>}
    {data.canHide && (match ? <button type="button" className="text-button" onClick={() => setHidden(true)}>{t('nebius.bridge.hide')}</button>
      : data.hidden && <p className="muted">{t('nebius.bridge.hidden')} <button type="button" className="text-button" onClick={() => setHidden(false)}>{t('nebius.bridge.show')}</button></p>)}
    {message && <p className="field-error" role="alert">{message}</p>}
  </section>;
}
