import AppIcon from '../components/AppIcon.jsx';
import { StorySkeletons } from '../components/StoryList.jsx';
import { useEffect, useState } from 'react';
import { useUiLanguage } from '../lib/i18n.js';
import { notificationText } from '../lib/notification-text.js';
import '../styles/components/notifications.css';
import '../styles/components/conversations.css';

export default function NotificationsPage({ notifications, onOpenStory, onOpenMessages = () => {} }) {
  const { t, lang } = useUiLanguage();
  const [error, setError] = useState('');
  const { items, unread, status, load, markRead } = notifications;
  useEffect(() => { load(); }, [load]);
  const day = value => { try { return new Date(value).toLocaleDateString(lang, { day: 'numeric', month: 'long' }); } catch { return new Date(value).toLocaleDateString(); } };
  // Opening the story never waits for this, and still works when it fails.
  const open = item => { markRead(item).catch(() => {}); onOpenStory(item.storyId); };
  const read = item => { setError(''); markRead(item).catch(() => setError('notify.failed')); };
  return <main className="notifications-page">
    <div className="notifications-head"><h1>{t('notify.title')}</h1>{unread > 0 && <button type="button" className="secondary" onClick={() => read()}>{t('notify.markAll')}</button>}</div>
    <p><a className="notifications-messages" href="/messages" onClick={event => { event.preventDefault(); onOpenMessages(''); }}><AppIcon name="mail"/>{t('dm.title')}</a></p>
    {error && <p className="field-error" role="alert">{t(error)}</p>}
    {status === 'loading' && !items.length ? <StorySkeletons count={1}/>
      : status === 'unavailable' && !items.length ? <p role="status">{t('notify.unavailable')}</p>
        : !items.length ? <section className="empty"><AppIcon name="bell"/><p>{t('notify.none')}</p></section>
          : <ul className="notifications-list">{items.map(item => {
            const content = <><span dir="auto">{notificationText(t, item)}</span><small>{item.unread && <b>{t('notify.new')} · </b>}<time dateTime={item.at}>{day(item.at)}</time></small></>;
            if (item.type.startsWith('contact_')) return <li key={item.key} className={item.unread ? 'is-unread' : ''}><a href={`/messages/${item.detail}`} onClick={event => { if (event.metaKey || event.ctrlKey || event.shiftKey) return; event.preventDefault(); markRead(item).catch(() => {}); onOpenMessages(item.detail); }}>{content}</a></li>;
            return <li key={item.key} className={item.unread ? 'is-unread' : ''}>{item.storyId
              ? <a href={`/stories/${encodeURIComponent(item.storyId)}`} onClick={event => { if (event.metaKey || event.ctrlKey || event.shiftKey) return; event.preventDefault(); open(item); }}>{content}</a>
              : <div>{content}</div>}</li>;
          })}</ul>}
    <p className="muted">{t('notify.private')}</p>
  </main>;
}
