import { useEffect, useState } from 'react';
import AppIcon from './AppIcon.jsx';
import Reactions from './Reactions.jsx';
import { toggleSaved, useSaved } from '../lib/saved-stories.js';
import { shareStory, storyAddress } from '../lib/story-text.js';
import { useUiLanguage } from '../lib/i18n.js';

// Like, react, comment, share, save: the same bar on a card and on the story page.
// onComment is left out for a story that takes no comments from here.
export default function StoryActions({ story, social, reactions, onComment = null, showWho = false }) {
  const { t } = useUiLanguage(), [shared, setShared] = useState('');
  const saved = useSaved(social.owner).includes(story.id), count = reactions?.comments[story.id];
  useEffect(() => { if (!shared) return undefined; const timer = setTimeout(() => setShared(''), 6000); return () => clearTimeout(timer); }, [shared]);
  return <>
    <Reactions storyId={story.id} reactions={reactions} signedIn={social.signedIn} onSignIn={social.reactSignIn} showWho={showWho}>
      {onComment && <button type="button" className="action" data-action="comment" title={t('ui.comment')} onClick={onComment}><AppIcon name="comment"/><span className="action-label">{t('ui.comment')}</span>{count > 0 && <span className="reactions-count">{count}</span>}</button>}
      <button type="button" className="action" data-action="share" title={t('feed.share')} onClick={async () => setShared(await shareStory(story))}><AppIcon name="share"/><span className="action-label">{t('feed.share')}</span></button>
      <button type="button" className="action action-save" data-action="save" aria-pressed={saved} title={t('ui.save')} onClick={() => toggleSaved(social.owner, story.id)}><AppIcon name="bookmark"/><span className="action-label">{t(saved ? 'ui.saved' : 'ui.save')}</span></button>
    </Reactions>
    <p className="share-said" role="status">{shared === 'copied' && t('ui.copied')}{shared === 'failed' && <span translate="no">{storyAddress(story.id)}</span>}</p>
  </>;
}
