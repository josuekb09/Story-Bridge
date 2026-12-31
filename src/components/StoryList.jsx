import { lazy, Suspense, useEffect, useState } from 'react';
import AppIcon from './AppIcon.jsx';
import StoryCard from './StoryCard.jsx';
import { useReactions } from '../lib/use-reactions.js';
import { useUiLanguage } from '../lib/i18n.js';
import '../styles/components/feed.css';

const CommentsPanel = lazy(() => import('./CommentsPanel.jsx'));
const STEP = 6; // cards added at a time: the page stays short, and the photos below are not loaded yet

export function StorySkeletons({ count = 3 }) {
  const { t } = useUiLanguage();
  return <div aria-busy="true"><p className="visually-hidden" role="status">{t('ui.loading')}</p>{Array.from({ length: count }, (_, at) => <div className="post skeleton" key={at} aria-hidden="true"><div className="skeleton-line short"/><div className="skeleton-line wide"/><div className="skeleton-line"/><div className="skeleton-box"/></div>)}</div>;
}
export function LoadFailed({ onRetry }) {
  const { t } = useUiLanguage();
  return <section className="empty" role="alert"><AppIcon name="offline"/><p>{t('ui.loadFailed')}</p><button type="button" className="secondary" onClick={onRetry}>{t('ui.retry')}</button></section>;
}

// The feed. source: { state, stories, retry, hasMore, more, moreBusy, moreFailed }. empty is shown when nothing is there.
export default function StoryList({ source, social, empty = null, end = true }) {
  const { t } = useUiLanguage(), [shown, setShown] = useState(STEP), [talk, setTalk] = useState(null);
  const { stories, state } = source, visible = stories.slice(0, shown);
  const reactions = useReactions(visible.map(story => story.id), { enabled: social.canReact, signedIn: social.signedIn });
  // A filter can hide every loaded story while the server still has others.
  useEffect(() => { if (state === 'ready' && shown > stories.length && source.hasMore && !source.moreBusy && !source.moreFailed) source.more(); }, [state, shown, stories.length, source.hasMore, source.moreBusy, source.moreFailed]); // eslint-disable-line react-hooks/exhaustive-deps
  if (state === 'error') return <LoadFailed onRetry={source.retry}/>;
  if (state !== 'ready') return <StorySkeletons/>;
  if (!stories.length && !source.hasMore) return empty;
  return <>
    <div className="feed-list">{visible.map((story, at) => <StoryCard key={story.id} story={story} social={social} reactions={social.canReact ? reactions : null} onComment={setTalk} priority={at === 0}/>)}</div>
    {source.moreFailed ? <LoadFailed onRetry={source.more}/>
      : shown < stories.length || source.hasMore ? <button type="button" className="secondary feed-more" disabled={source.moreBusy} onClick={() => setShown(value => value + STEP)}>{t(source.moreBusy ? 'ui.loading' : 'ui.showMore')}</button>
        : end && <p className="feed-end">{t('ui.end')}</p>}
    {talk && <Suspense fallback={null}><CommentsPanel story={talk} social={social} onCount={count => reactions.setCommentCount(talk.id, count)} onClose={() => setTalk(null)}/></Suspense>}
  </>;
}
