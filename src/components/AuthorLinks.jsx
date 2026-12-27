import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { LINK_KINDS, LINK_NAMES } from '../lib/profile-links.js';
import { useUiLanguage } from '../lib/i18n.js';
import '../styles/components/author-links.css';

export function LinkList({ links }) {
  const { t } = useUiLanguage();
  return <ul className="author-links">{LINK_KINDS.filter(kind => links[kind]).map(kind => <li key={kind}><a href={links[kind]} target="_blank" rel="nofollow ugc noopener noreferrer">{LINK_NAMES[kind] || t('contact.website')} <span className="author-links-hidden">{t('contact.newTab')}</span></a></li>)}</ul>;
}

// The links of the person who tells this story. Only for signed-in people, and nothing at all when
// there are none. The server sends none for a story told as "Community member".
export default function AuthorLinks({ storyId }) {
  const { t } = useUiLanguage(), [person, setPerson] = useState(null);
  useEffect(() => { let open = true; setPerson(null); api(`/api/stories/${encodeURIComponent(storyId)}/author`).then(data => { if (open) setPerson(data); }, () => {}); return () => { open = false; }; }, [storyId]);
  if (!person || person.anonymous || !Object.keys(person.links).length) return null;
  return <section className="author-links-row" aria-labelledby="author-links-title"><h2 id="author-links-title" dir="auto">{t('contact.heading').replace('{name}', () => person.name)}</h2><LinkList links={person.links}/></section>;
}
