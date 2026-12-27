import { useEffect, useId, useState } from 'react';
import { api } from '../lib/api.js';
import { checkLink, hasContactDetails, LINK_EXAMPLES, LINK_KINDS, LINK_NAMES, MAX_LINK } from '../lib/profile-links.js';
import { useUiLanguage } from '../lib/i18n.js';
import '../styles/components/author-links.css';

// Says so when somebody types a phone number or an email address into their profile. It does not stop them.
export function ContactWarning({ values }) {
  const { t } = useUiLanguage();
  return <div role="status">{values.some(hasContactDetails) && <p className="contact-warning">{t('contact.warning')}</p>}</div>;
}

// The optional links on a profile. All empty at first. Hidden until the server can keep them.
export default function ProfileLinks() {
  const { t } = useUiLanguage(), id = useId();
  const [values, setValues] = useState(null), [problems, setProblems] = useState({}), [state, setState] = useState('');
  useEffect(() => { let open = true; api('/api/account/links').then(data => { if (open && data?.available) setValues(data.links); }, () => {}); return () => { open = false; }; }, []);
  if (!values) return null;
  async function save(event) {
    event.preventDefault();
    const found = Object.fromEntries(LINK_KINDS.map(kind => [kind, checkLink(kind, values[kind]).problem]).filter(([, problem]) => problem));
    setProblems(found);
    const first = LINK_KINDS.find(kind => found[kind]);
    if (first) { setState(''); document.getElementById(`${id}-${first}`)?.focus(); return; }
    setState('saving');
    try { setValues((await api('/api/account/links', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ links: values }) })).links); setState('saved'); }
    catch { setState('failed'); }
  }
  return <form className="profile-links-form" noValidate onSubmit={save} aria-labelledby={`${id}-title`}>
    <h2 id={`${id}-title`}>{t('contact.title')}</h2><p className="muted">{t('contact.help')}</p>
    {LINK_KINDS.map(kind => <label key={kind} htmlFor={`${id}-${kind}`}>{LINK_NAMES[kind] || t('contact.website')}
      <input id={`${id}-${kind}`} type="text" inputMode="url" dir="ltr" autoCapitalize="none" autoComplete="off" spellCheck="false" maxLength={MAX_LINK} disabled={state === 'saving'} value={values[kind] || ''} aria-invalid={!!problems[kind]} aria-describedby={`${id}-${kind}-help`} onChange={event => { setValues(all => ({ ...all, [kind]: event.target.value })); setProblems(all => ({ ...all, [kind]: undefined })); setState(''); }}/>
      <small id={`${id}-${kind}-help`}>{problems[kind] ? <span className="field-error">{t(`contact.problem.${problems[kind]}`)}</span> : t('contact.example').replace('{url}', LINK_EXAMPLES[kind])}</small></label>)}
    <button className="secondary" disabled={state === 'saving'}>{t('contact.save')}</button>
    {state === 'saved' && <p className="success" role="status">{t('contact.saved')}</p>}
    {state === 'failed' && <p className="field-error" role="alert">{t('contact.failed')}</p>}
  </form>;
}
