import { useEffect, useState } from 'react';
import { useUiLanguage } from '../lib/i18n.js';
import { phoneState, turnOffPhone, turnOnPhone } from '../lib/phone-notifications.js';
import '../styles/components/notifications.css';

// One switch for this phone and one for email. Hidden while notifications are not available.
export function NotificationSettings({ notifications, userId }) {
  const { t, lang } = useUiLanguage();
  const [phone, setPhone] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState(''), [wanted, setWanted] = useState(null);
  const { available, canPush, canEmail, publicKey, email } = notifications;
  useEffect(() => { let open = true; if (available && canPush) phoneState(userId).then(value => { if (open) setPhone(value); }); return () => { open = false; }; }, [available, canPush, userId]);
  if (!available || !canPush && !canEmail) return null;
  async function run(job) { setBusy(true); setError(''); try { await job(); } catch { setError('notify.failed'); } finally { setBusy(false); } }
  const help = { ios: 'notify.phoneIos', blocked: 'notify.phoneBlocked', unsupported: 'notify.phoneUnsupported' }[phone] || 'notify.phoneOn';
  return <section className="notify-settings" aria-labelledby="notify-settings-title">
    <h2 id="notify-settings-title">{t('notify.settings')}</h2>
    {canPush && phone && <div className="notify-setting">
      {['on', 'off'].includes(phone) && <button type="button" className="secondary" disabled={busy} aria-describedby="notify-phone-help" onClick={() => run(async () => { if (phone === 'on') { await turnOffPhone(); setPhone('off'); } else setPhone(await turnOnPhone(userId, publicKey, lang)); })}>{t(phone === 'on' ? 'notify.phoneOff' : 'notify.phone')}</button>}
      <p id="notify-phone-help" className="muted" role={phone === 'blocked' ? 'status' : undefined}>{t(help)}</p>
    </div>}
    {canEmail && <div className="notify-setting">
      <label className="notify-check"><input type="checkbox" checked={wanted ?? !!email} disabled={busy} aria-describedby="notify-email-help" onChange={event => { const on = event.target.checked; setWanted(on); run(() => notifications.setEmail(on, lang)).finally(() => setWanted(null)); }}/><span>{t('notify.email')}</span></label>
      <p id="notify-email-help" className="muted">{t('notify.emailHelp')}</p>
    </div>}
    {error && <p className="field-error" role="alert">{t(error)}</p>}
  </section>;
}

// Asked once per account. Either answer, or closing it, is remembered.
export function EmailQuestion({ notifications }) {
  const { t, lang } = useUiLanguage();
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  if (!notifications.available || !notifications.canEmail || notifications.emailAsked) return null;
  const answer = async yes => { setBusy(true); setError(''); try { await notifications.setEmail(yes, lang); } catch { setError('notify.failed'); setBusy(false); } };
  return <section className="notify-ask" aria-label={t('notify.title')}>
    <p>{t('notify.ask')} <span className="muted">{t('notify.emailHelp')}</span></p>
    <div className="actions"><button type="button" className="secondary" disabled={busy} onClick={() => answer(true)}>{t('notify.askYes')}</button><button type="button" className="secondary" disabled={busy} onClick={() => answer(false)}>{t('notify.askNo')}</button></div>
    {error && <p className="field-error" role="alert">{t(error)}</p>}
  </section>;
}
