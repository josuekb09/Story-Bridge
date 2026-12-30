import { say } from '../lib/say.js';
import { useEffect, useRef } from 'react';
import AudioPlayer from '../components/AudioPlayer.jsx';
import ContactAuthor from '../components/ContactAuthor.jsx';
import AuthorLinks from '../components/AuthorLinks.jsx';
import AuthorAvatar, { authorName } from '../components/AuthorAvatar.jsx';
import ReadInMyLanguage from '../components/ReadInMyLanguage.jsx';
import KeptText from '../components/KeptText.jsx';
import StoryBridge from '../components/StoryBridge.jsx';
import StoryAnswers from '../components/StoryAnswers.jsx';
import Messages from '../components/Messages.jsx';
import AppIcon from '../components/AppIcon.jsx';
import ProofOfAuthorship from '../components/ProofOfAuthorship.jsx';
import StoryActions from '../components/StoryActions.jsx';
import { StoryLinks } from '../components/StoryLinks.jsx';
import ReportPostAction from '../components/ReportPostAction.jsx';
import PostImage from '../components/PostImage.jsx';
import { useChecker } from '../lib/use-checker.js';
import { useReactions } from '../lib/use-reactions.js';
import { useUiLanguage } from '../lib/i18n.js';
import { shouldShowMachineTranslation } from '../share-validation.js';
import { openHere, relatedStories, storyTitle, timeAgo } from '../lib/story-text.js';
import { audienceLine } from '../audience.js';
import '../styles/components/story-detail.css';

function excerpt(value, max = 200) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
}

function setMeta(selector, attribute, key, content) {
  let element = document.head.querySelector(`${selector}[${attribute}="${key}"]`);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.setAttribute('content', content);
}

export default function StoryDetailPage({ story, onBack, isAuthor = !!story._own, profileAvatar = '', onChangeAuthorVisibility = () => {}, saving = false, social, stories = [], startAt = '', onStarted = () => {}, onOpenStory = () => {}, onAnswer = null, onStoryteller = () => {}, onConversation = () => {} }) {
  const { lang: uiLanguage, t } = useUiLanguage();
  const { canReact, signedIn } = social, onReported = social.reported, comments = useRef(null);
  const privateAudio = !!story._own && !(story.status === 'shared' && story.visibility === 'public');
  const title = storyTitle(story);
  const publicStory = story.status === 'shared' && story.visibility === 'public';
  const reactions = useReactions([story.id], { enabled: canReact && publicStory, signedIn });
  const checker = useChecker(signedIn && canReact && publicStory);
  const whoCanSee = audienceLine(story, t);
  const date = story.createdAt && !Number.isNaN(new Date(story.createdAt).getTime()) ? new Date(story.createdAt) : null;
  const showMachineTranslation = shouldShowMachineTranslation(story, uiLanguage);

  useEffect(() => {
    const pageTitle = publicStory ? `${title} — Story Bridge` : `${say('Private story')} — Story Bridge`;
    const description = publicStory ? excerpt(story.text) || `${story.originalLanguage} story on Story Bridge.` : say('A private story on Story Bridge.');
    const storyUrl = new URL(`/stories/${encodeURIComponent(story.id)}`, window.location.origin).href;
    document.title = pageTitle;
    setMeta('meta','property','og:type','article');
    setMeta('meta','property','og:title',pageTitle);
    setMeta('meta','property','og:description',description);
    setMeta('meta','property','og:url',publicStory ? storyUrl : window.location.origin);
    setMeta('meta','name','description',description);
    setMeta('meta','name','twitter:title',pageTitle);
    setMeta('meta','name','twitter:description',description);
    const imageUrl = publicStory && story.images?.[0]?.url ? new URL(story.images[0].url, window.location.origin).href : 'https://story-bridge.onrender.com/assets/social/story-bridge-share.jpg';
    setMeta('meta','property','og:image',imageUrl);
    setMeta('meta','name','twitter:card',story.images?.length ? 'summary_large_image' : 'summary');
    let canonical = document.head.querySelector('link[rel="canonical"]');
    if (!canonical) { canonical = document.createElement('link'); canonical.rel = 'canonical'; document.head.appendChild(canonical); }
    canonical.href = publicStory ? storyUrl : window.location.origin;
  }, [story, title, publicStory]);

  const toComments = () => { const heading = comments.current?.querySelector('h2'); heading?.scrollIntoView({ block: 'start', behavior: 'smooth' }); heading?.focus({ preventScroll: true }); };
  const related = publicStory ? relatedStories(story, stories) : [];

  return <main className="story-detail-main">
    <button type="button" className="back" onClick={onBack}><AppIcon name="back"/>{t('ui.back')}</button>
    <article className="story-detail" aria-labelledby="story-detail-title">
      <header className="story-detail-head">
        <p className="eyebrow">{say(story.trustLabel || 'Told by a community member')}</p>
        <h1 id="story-detail-title">{title}</h1>
        <p className="story-detail-meta">
          <span className="story-detail-author"><AuthorAvatar className="story-detail-author-avatar" size="small" story={story} avatarUrl={story._own && story.showName ? profileAvatar || undefined : undefined}/>{canReact && publicStory && story.author && !story.author.anonymous ? <a className="storyteller-link" href={`/storyteller/${encodeURIComponent(story.id)}`} aria-label={t('contact.page').replace('{name}', () => authorName(story))} onClick={openHere(() => onStoryteller(story.id))}><b>{authorName(story)}</b></a> : <b>{authorName(story)}</b>}</span>
          <span>{[story.originalLanguage, story.region].filter(Boolean).join(' · ')}{date && <> · <time dateTime={date.toISOString()} title={date.toLocaleString(uiLanguage)}>{timeAgo(date, uiLanguage)}</time></>}</span>
        </p>
        <ReportPostAction postId={story.id} signedIn={signedIn} isAuthor={isAuthor} onSignIn={social.reportSignIn} onReported={onReported}/>
        {story._own && <label className="check story-author-toggle"><input type="checkbox" checked={story.showName !== false} disabled={saving} onChange={event => onChangeAuthorVisibility(event.target.checked)}/> {t('visit.showName')}</label>}
      </header>

      <section className="story-detail-original" aria-labelledby="story-original">
        {showMachineTranslation && <ReadInMyLanguage story={story} checker={checker} isPrivate={!publicStory || story.access === 'Community only'}/>}
        <h2 id="story-original" className="eyebrow">{t('feed.original').replace('{language}', story.originalLanguage || t('feed.translation'))}</h2>
        {story.audio && <AudioPlayer story={story} privateAudio={privateAudio}/>}
        {story.text ? <KeptText className="story-text" text={story.text} keeps={story.keeps} author={authorName(story)}/> : <p className="story-text">{t('visit.noText')}</p>}
      </section>

      {story.images?.length > 0 && <section className="post-gallery" aria-label={t('photo')}>
        {story.images.map(image => <figure key={image.id}>
          <PostImage image={image} story={story} className="story-detail-post-image" sizes="(max-width: 720px) 100vw, 860px" variant="full"/>
          <figcaption>{image.altText && <span>{image.altText}</span>}<span>{image.credit || t('visit.noCredit')}{image.licence ? ` · ${image.licence}` : ''}</span></figcaption>
        </figure>)}
      </section>}


      {publicStory && <StoryActions story={story} social={social} reactions={canReact ? reactions : null} onComment={canReact ? toComments : null} showWho/>}

      {canReact && publicStory && <div ref={comments}><Messages key={story.id} storyId={story.id} signedIn={signedIn} onSignIn={social.commentSignIn} startHere={startAt === 'comments'} onStarted={onStarted} onReported={onReported} onCount={count => reactions.setCommentCount(story.id, count)}/></div>}
      {canReact && publicStory && signedIn && story.author && !story.author.anonymous && <><AuthorLinks storyId={story.id}/>{!isAuthor && <ContactAuthor key={story.id} storyId={story.id} onOpen={onConversation}/>}</>}
      {publicStory && story.access !== 'Community only' && onAnswer && <StoryAnswers story={story} title={title} isAuthor={isAuthor} onOpen={onOpenStory} onAnswer={onAnswer}/>}

      <section className="panel story-detail-documentation">
        <h2>{t('visit.about')}</h2>
        {story.people && <p><b>{t('visit.people')}</b> {story.people}</p>}
        {story.region && <p><b>{t('visit.region')}</b> {story.region}</p>}
        {story.tags?.length > 0 && <p><b>{t('visit.tags')}</b> {story.tags.join(', ')}</p>}
        {story.sources?.length > 0 && <div><h3>{t('visit.sources')}</h3><ul>{story.sources.map(source => <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.label || source.url}</a></li>)}</ul></div>}
        {story.licence && <p><b>{t('visit.licence')}</b> {say(story.licence)}</p>}
        <p>{whoCanSee}</p>
      </section>

      {String(story.translation || '').trim() && <section className="panel translation-panel story-detail-translation">
        <h2>{story.translationLanguage ? t('feed.translationByAuthor').replace('{language}', story.translationLanguage) : t('feed.translationByAuthorNoLanguage')}</h2>
        <p className="notice">{story.translationChecked ? t('visit.checkedBy').replace('{name}', () => story.checkedBy) : t('visit.notCheckedYet')}</p>
        <p className="translation-credit">{t(story.translationOrigin === 'ai_approved' ? 'ui.aiDraft' : 'ui.byTeller')}</p>
        <KeptText className="story-text" text={story.translation} keeps={story.keeps} author={authorName(story)}/>
      </section>}

      {publicStory && story.access !== 'Community only' && <StoryBridge story={story} title={title} isAuthor={isAuthor} onOpen={onOpenStory}/>}

      {related.length > 0 && <section className="story-related" aria-labelledby="story-related"><h2 id="story-related">{t('ui.related')}</h2><StoryLinks stories={related} onOpen={social.open}/></section>}
      <ProofOfAuthorship versions={story.versionLog}/>
    </article>
  </main>;
}
