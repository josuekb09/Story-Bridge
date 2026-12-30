import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import AuthorAvatar from '../components/AuthorAvatar.jsx';
import { LinkList } from '../components/AuthorLinks.jsx';
import { StorySkeletons } from '../components/StoryList.jsx';
import { useUiLanguage } from '../lib/i18n.js';
import AppIcon from '../components/AppIcon.jsx';
import { StoryLinks } from '../components/StoryLinks.jsx';

// The public page of the person who tells one story: their name, photo, links (for signed-in people)
// and the public stories that show the same name.
export default function StorytellerPage({ storyId, signedIn, onSignIn, onOpenStory }) {
  const { t } = useUiLanguage(), [person, setPerson] = useState(null), [failed, setFailed] = useState(false);
  useEffect(() => { let open = true; setPerson(null); setFailed(false); api(`/api/stories/${encodeURIComponent(storyId)}/author`).then(data => { if (open) setPerson(data); }, () => { if (open) setFailed(true); }); return () => { open = false; }; }, [storyId, signedIn]);
  const back = <button type="button" className="back" onClick={() => onOpenStory({ id: storyId })}><AppIcon name="back"/>{t('ui.back')}</button>;
  if (failed || person?.anonymous) return <main>{!failed && back}<section className="panel"><h1>{t('contact.unavailable')}</h1>{!failed && <p>{t('contact.anonymous')}</p>}</section></main>;
  if (!person) return <main><StorySkeletons count={1}/></main>;
  return <main>
    {back}
    <header className="storyteller-head"><AuthorAvatar className="storyteller-avatar" story={{ author: person }}/><h1 dir="auto">{person.name}</h1></header>
    {Object.keys(person.links).length > 0 && <section className="author-links-row" aria-labelledby="storyteller-links"><h2 id="storyteller-links" dir="auto">{t('contact.heading').replace('{name}', () => person.name)}</h2><LinkList links={person.links}/></section>}
    {!signedIn && <p><button type="button" className="secondary" onClick={onSignIn}>{t('contact.signIn')}</button></p>}
    <section aria-labelledby="storyteller-stories"><h2 id="storyteller-stories" dir="auto">{t('contact.stories').replace('{name}', () => person.name)}</h2>
      {person.stories.length ? <StoryLinks stories={person.stories.map(story => ({ ...story, author: { name: person.name, avatarUrl: person.avatarUrl } }))} onOpen={onOpenStory}/> : <p>{t('contact.noStories')}</p>}
    </section>
  </main>;
}
