import { useState } from 'react';
import { signedApi } from './api.js';

export default function SignedStorySharing({ draft, dirty, busy, t, perform, update }) {
  const [name, setName] = useState('');
  return <section className="panel iris-sharing" aria-labelledby="iris-sharing-title">
    <h2 id="iris-sharing-title">{t('iris.reader.shareTitle')}</h2>
    <p className="notice">{t('iris.reader.local')}</p>
    {draft.publication ? <>
      <p role="status">{t('iris.reader.shared')}</p>
      <p>{t('iris.reader.displayName')}: {draft.publication.displayName || t('iris.reader.unnamed')}</p>
      <p><a href={`/iris5/read/${draft.id}`} target="_blank" rel="noreferrer">{t('iris.reader.open')}</a></p>
      <p>{t('iris.reader.editWithdraw')}</p>
      <button type="button" className="secondary" disabled={busy} onClick={() => perform(async () => {
        await signedApi(`/drafts/${draft.id}/withdraw`, { method: 'POST' });
        update(await signedApi(`/drafts/${draft.id}`));
      })}>{t('iris.reader.withdraw')}</button>
    </> : <>
      <p>{t('iris.reader.summary')}</p>
      <label htmlFor="iris-display-name">{t('iris.reader.displayName')}</label>
      <input id="iris-display-name" maxLength={80} value={name} disabled={busy} onChange={event => setName(event.target.value)}/>
      <p>{t('iris.reader.nameHelp')} <strong>{name.trim() || t('iris.reader.unnamed')}</strong></p>
      <p>{t('iris.reader.translationDisclosure')}</p>
      <button type="button" className="primary" disabled={busy || dirty || !draft.approvedAt} onClick={() => perform(async () => {
        await signedApi(`/drafts/${draft.id}/share`, { method: 'POST', body: JSON.stringify({ revision: draft.revision, displayName: name, confirm: true }) });
        update(await signedApi(`/drafts/${draft.id}`));
      })}>{t('iris.reader.share')}</button>
    </>}
  </section>;
}
