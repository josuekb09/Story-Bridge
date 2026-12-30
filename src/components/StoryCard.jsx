import { say } from '../lib/say.js';
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import AppIcon from './AppIcon.jsx';
import AuthorAvatar, { authorName } from './AuthorAvatar.jsx';
import PostImage from './PostImage.jsx';
import ReadInMyLanguage from './ReadInMyLanguage.jsx';
import ReportPostAction from './ReportPostAction.jsx';
import StoryActions from './StoryActions.jsx';
import { useUiLanguage } from '../lib/i18n.js';
import { openHere, storyTitle, timeAgo } from '../lib/story-text.js';
import { shouldShowMachineTranslation } from '../share-validation.js';

const AudioPlayer = lazy(() => import('./AudioPlayer.jsx'));
const USUAL_LABEL = 'Told by a community member';

// Three lines of the story. The button appears only when there is more to read, right under the words.
function Excerpt({ text }) {
  const { t } = useUiLanguage(), words = useRef(null), [open, setOpen] = useState(false), [cut, setCut] = useState(false);
  useLayoutEffect(() => { const box = words.current; if (box && !open) setCut(box.scrollHeight > box.clientHeight + 1); }, [text, open]);
  useEffect(() => {
    if (open || !words.current || typeof ResizeObserver === 'undefined') return undefined;
    const box = words.current, watch = new ResizeObserver(() => setCut(box.scrollHeight > box.clientHeight + 1));
    watch.observe(box); return () => watch.disconnect();
  }, [open, text]);
  return <>
    <p ref={words} className={`post-text${open ? '' : ' is-clamped'}`} dir="auto">{text}</p>
    {(cut || open) && <button type="button" className="post-more" onClick={() => setOpen(value => !value)} aria-expanded={open}>{open ? t('feed.seeLess') : t('feed.seeMore')}</button>}
  </>;
}

// One story in a list. `social` holds what every card needs, see StoryBridgeController.
export default function StoryCard({ story, social, reactions, onComment, priority = false }) {
  const { lang, t } = useUiLanguage(), [listening, setListening] = useState(false), [translated, setTranslated] = useState(false);
  const text = String(story.text || ''), images = story.images || [], id = `post-title-${story.id}`, address = `/stories/${encodeURIComponent(story.id)}`;
  const open = openHere(() => social.open(story)), byAuthor = String(story.translation || '').trim();
  return <article className="post" aria-labelledby={id}>
    <header className="post-head">
      <AuthorAvatar className="post-avatar" story={story}/>
      <div className="post-who"><b dir="auto">{authorName(story)}</b><span>{[story.originalLanguage, timeAgo(story.createdAt, lang), story.trustLabel && story.trustLabel !== USUAL_LABEL && say(story.trustLabel)].filter(Boolean).join(' · ')}</span></div>
      <ReportPostAction postId={story.id} signedIn={social.signedIn} isAuthor={social.isMine(story.id)} onSignIn={social.reportSignIn} onReported={social.reported}/>
    </header>
    <h2 id={id} className="post-title" dir="auto"><a href={address} onClick={open}>{storyTitle(story)}</a></h2>
    {text && <Excerpt text={text}/>}
    {shouldShowMachineTranslation(story, lang) && <ReadInMyLanguage story={story} className="is-compact"/>}
    {byAuthor && <button type="button" className="post-more" aria-expanded={translated} onClick={() => setTranslated(value => !value)}>{translated ? t('feed.original') : story.translationLanguage?.trim() ? t('feed.translationByAuthor').replace('{language}', () => story.translationLanguage) : t('feed.translationByAuthorNoLanguage')}</button>}
    {byAuthor && translated && <div className="post-translation">
      <p className="post-translation-label">{story.translationLanguage || t('feed.translation')} · {t(story.translationOrigin === 'ai_approved' ? 'ui.aiDraft' : 'ui.byTeller')}{!story.translationChecked && ` · ${t('ui.notChecked')}`}</p>
      <p dir="auto">{story.translation}</p>
      {shouldShowMachineTranslation(story, lang, story.translation) && <ReadInMyLanguage story={story} field="translation" className="is-compact"/>}
    </div>}
    {images.length > 0 && <a className="post-photo" href={address} tabIndex={-1} onClick={open}>
      <PostImage variant="card" image={images[0]} story={story} priority={priority} sizes="(max-width: 700px) 100vw, 640px"/>
      {images.length > 1 && <span className="post-photo-count"><AppIcon name="images"/>{t('ui.photos').replace('{count}', String(images.length))}</span>}
    </a>}
    {story.audio && (listening ? <Suspense fallback={<p className="muted">{t('visit.recordingLoading')}</p>}><AudioPlayer story={story}/></Suspense> : <button type="button" className="secondary post-listen" onClick={() => setListening(true)}><AppIcon name="audio"/>{t('feed.listen')}</button>)}
    <StoryActions story={story} social={social} reactions={reactions} onComment={social.canReact ? () => onComment(story) : null}/>
  </article>;
}
