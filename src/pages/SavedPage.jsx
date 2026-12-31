// Stories saved on this device (/saved).
import { useEffect, useState } from 'react';
import AppIcon from '../components/AppIcon.jsx';
import StoryList, { StorySkeletons } from '../components/StoryList.jsx';
import { api } from '../lib/api.js';
import { savedStories, toggleSaved, useSaved } from '../lib/saved-stories.js';
import { useUiLanguage } from '../lib/i18n.js';

// The saved stories themselves. One that is no longer public to this reader is left out of the list,
// and out of the page's words too: nothing here says what it was.
export function SavedStories({ social, loaded, onDiscover }) {
  const { t } = useUiLanguage(), saved = useSaved(social.owner), [items, setItems] = useState(null), [failed, setFailed] = useState(false), [turn, setTurn] = useState(0);
  const count = saved.length;
  useEffect(() => {
    let open = true; setItems(null); setFailed(false);
    const ids = savedStories(social.owner), known = new Map(loaded.map(story => [story.id, story]));
    // ponytail: one request for each story that is not in the feed; ask for them together if long lists become common.
    Promise.all(ids.map(id => known.get(id) || api(`/api/stories/${encodeURIComponent(id)}`).catch(error => { if (![401, 403, 404].includes(error.status)) throw error; toggleSaved(social.owner, id); return null; })))
      .then(found => { if (open) setItems(found.filter(Boolean)); }, () => { if (open) setFailed(true); });
    return () => { open = false; };
  }, [social.owner, turn]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!count) return <section className="empty"><AppIcon name="bookmark"/><h2>{t('ui.savedEmpty')}</h2><p>{t('ui.savedEmptyHelp')}</p><button type="button" className="secondary" onClick={onDiscover}>{t('nav.discover')}</button></section>;
  if (!failed && !items) return <StorySkeletons count={2}/>;
  return <StoryList social={social} end={false} source={{ state: failed ? 'error' : 'ready', stories: (items || []).filter(story => saved.includes(story.id)), retry: () => setTurn(value => value + 1) }}/>;
}

export default function SavedPage({ social, loaded, onDiscover }) {
  const { t } = useUiLanguage();
  return <main><h1>{t('ui.saved')}</h1><p className="intro">{t('ui.savedDevice')}</p><SavedStories social={social} loaded={loaded} onDiscover={onDiscover}/></main>;
}
