import { useEffect, useRef } from 'react';
import AppIcon from './AppIcon.jsx';
import Messages from './Messages.jsx';
import { storyTitle } from '../lib/story-text.js';
import { useUiLanguage } from '../lib/i18n.js';
import '../styles/components/comments-panel.css';

// The comments of one story over the feed: a sheet from the bottom on a phone, a panel at the side on
// a larger screen. A native dialog keeps the focus inside, closes with Escape and gives the focus back.
export default function CommentsPanel({ story, social, onCount, onClose }) {
  const { t } = useUiLanguage(), dialog = useRef(null);
  useEffect(() => { const box = dialog.current; box.showModal(); return () => { if (box.open) box.close(); }; }, []);
  return <dialog className="comments-panel" ref={dialog} aria-label={`${t('messages.title')}: ${storyTitle(story)}`} onClose={onClose} onClick={event => { if (event.target === dialog.current) dialog.current.close(); }}>
    <div className="comments-panel-inside">
      <header><p dir="auto">{storyTitle(story)}</p><button type="button" className="icon-button" aria-label={t('nav.close')} title={t('nav.close')} onClick={() => dialog.current.close()}><AppIcon name="close"/></button></header>
      <Messages inPanel storyId={story.id} signedIn={social.signedIn} onSignIn={social.commentSignIn} onReported={social.reported} onCount={onCount}/>
    </div>
  </dialog>;
}
