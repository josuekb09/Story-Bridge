import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { useUiLanguage } from '../lib/i18n.js';
import '../styles/components/notifications.css';

const save = open => api('/api/account/contact', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ open }) });
function useContact(userId) {
  const [state, setState] = useState(null);
  useEffect(() => { let open = true; setState(null); if (userId) api('/api/account/contact').then(data => { if (open && data?.available) setState(data); }, () => {}); return () => { open = false; }; }, [userId]);
  return [state, setState];
}

// "People may ask to contact me", in the profile. Off until the person says yes.
export function ContactSetting({ userId }) {
  const { t } = useUiLanguage(), [state, setState] = useContact(userId), [busy, setBusy] = useState(false), [error, setError] = useState(false);
  if (!state) return null;
  async function change(open) { setBusy(true); setError(false); try { setState(await save(open)); } catch { setError(true); } finally { setBusy(false); } }
  return <section className="notify-settings contact-setting" aria-labelledby="contact-setting"><h2 id="contact-setting">{t('dm.title')}</h2>
    <label className="notify-check"><input type="checkbox" checked={state.open} disabled={busy} aria-describedby="contact-setting-help" onChange={event => change(event.target.checked)}/><span>{t('dm.setting')}</span></label>
    <p id="contact-setting-help" className="muted">{t('dm.settingHelp')}</p>
    {error && <p className="field-error" role="alert">{t('dm.failed')}</p>}
  </section>;
}

// Asked once, to people who have a public story. Either answer is remembered.
export function ContactQuestion({ userId }) {
  const { t } = useUiLanguage(), [state, setState] = useContact(userId), [busy, setBusy] = useState(false), [error, setError] = useState(false);
  if (!state || state.asked) return null;
  const answer = async open => { setBusy(true); setError(false); try { setState(await save(open)); } catch { setError(true); setBusy(false); } };
  return <section className="notify-ask contact-ask" aria-label={t('dm.title')}><p><b>{t('dm.question')}</b> <span className="muted">{t('dm.settingHelp')}</span></p>
    <div className="actions"><button type="button" className="secondary" disabled={busy} onClick={() => answer(true)}>{t('dm.questionYes')}</button><button type="button" className="secondary" disabled={busy} onClick={() => answer(false)}>{t('dm.questionNo')}</button></div>
    {error && <p className="field-error" role="alert">{t('dm.failed')}</p>}
  </section>;
}
