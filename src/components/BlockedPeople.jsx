import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { useUiLanguage } from '../lib/i18n.js';
import '../styles/components/messages.css';

// The people who cannot write under this author's stories, with a way back. Hidden when there are none.
export default function BlockedPeople() {
  const { t } = useUiLanguage();
  const [people, setPeople] = useState([]), [error, setError] = useState('');
  useEffect(() => { let open = true; api('/api/account/blocked').then(rows => { if (open && Array.isArray(rows)) setPeople(rows); }, () => {}); return () => { open = false; }; }, []);
  if (!people.length) return null;
  async function unblock(person) { setError(''); try { await api(`/api/account/blocked/${person.id}`, { method: 'DELETE' }); setPeople(all => all.filter(item => item.id !== person.id)); } catch { setError('messages.failed'); } }
  return <section className="blocked-people" aria-labelledby="blocked-title"><h2 id="blocked-title">{t('messages.blockedList')}</h2>
    <ul>{people.map(person => { const name = person.name || t('messages.member'); return <li key={person.id}><span dir="auto">{name}</span><button type="button" className="secondary" aria-label={`${t('messages.unblock')}: ${name}`} onClick={() => unblock(person)}>{t('messages.unblock')}</button></li>; })}</ul>
    {error && <p className="field-error" role="alert">{t(error)}</p>}
  </section>;
}
