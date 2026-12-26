import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { authorName } from '../lib/author-avatar.js';
import { useUiLanguage } from '../lib/i18n.js';
import ShareImageLater from './ShareImageLater.jsx';
import '../styles/components/share-image.css';

// Sharing a story, and the stories told in answer to it. The server says whether a signed-out
// visitor can open this story; only then can it be shared as a picture or answered.
export default function StoryAnswers({ story, title, isAuthor, onOpen, onAnswer }) {
  const { t } = useUiLanguage();
  const [data, setData] = useState(null), [image, setImage] = useState(false);
  useEffect(() => { let open = true; setData(null); setImage(false); api(`/api/stories/${encodeURIComponent(story.id)}/around`).then(value => { if (open) setData(value); }, () => {}); return () => { open = false; }; }, [story.id]);
  if (!data?.public) return null;
  const { answersTo, answers = [] } = data, address = `${window.location.origin}/stories/${encodeURIComponent(story.id)}`;
  const link = item => <a href={`/stories/${encodeURIComponent(item.id)}`} dir="auto" onClick={event => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.button) return; event.preventDefault(); onOpen(item); }}>{item.title || t('answer.untitled')}</a>;
  return <>
    <div className="story-share-row">
      <a className="secondary share-image-link" href={`https://wa.me/?text=${encodeURIComponent(`${title} ${address}`)}`} target="_blank" rel="noreferrer">{t('card.whatsapp')}</a>
      {!image && <button type="button" className="secondary" onClick={() => setImage(true)}>{t('card.open')}</button>}
    </div>
    {image && <ShareImageLater story={story} title={title} onClose={() => setImage(false)}/>}
    <section className="panel story-answers" aria-labelledby="story-answers-title">
      <h2 id="story-answers-title">{t('answer.title')}</h2>
      {answersTo && <p>{t('answer.to')} {link(answersTo)} · <span dir="auto">{authorName(answersTo)}</span></p>}
      {answers.length > 0 && <><p>{t('answer.list')}</p><ul>{answers.map(item => <li key={item.id}>{link(item)} · <span dir="auto">{authorName(item)}</span>{item.originalLanguage && ` · ${item.originalLanguage}`}</li>)}</ul></>}
      {!isAuthor && <><p className="muted">{t('answer.help')}</p><button type="button" className="secondary" onClick={() => onAnswer({ id: story.id, title })}>{t('answer.button')}</button></>}
      {isAuthor && !answersTo && !answers.length && <p className="muted">{t('answer.none')}</p>}
    </section>
  </>;
}
