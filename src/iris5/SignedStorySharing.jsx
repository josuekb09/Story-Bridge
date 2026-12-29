import { useState } from 'react';
import { signedApi } from './api.js';
import { firstFrame } from './poster.js';
import { readAddress } from './route.js';

// Two choices. A signed story is complete without English: "video only" needs no analysis or approval.
export default function SignedStorySharing({ draft, dirty, busy, t, config, perform, update, src }) {
  const textReady = draft.phase === 'ready' && Boolean(draft.approvedAt) && !dirty;
  const [name, setName] = useState(''), [content, setContent] = useState(textReady ? 'video_text' : 'video');
  const choice = content === 'video_text' && !textReady ? 'video' : content;
  // Each share has its own address; after a withdrawal it never works again, even if the story is shared once more.
  const address = draft.publication ? readAddress(draft.id, draft.publication.version) : '', link = `${window.location.origin}${address}`;
  return <section className="panel iris-sharing" aria-labelledby="iris-sharing-title">
    <h2 id="iris-sharing-title">{t('iris.reader.shareTitle')}</h2>
    {/* Only a story that is shared right now can be watched by anyone with the link. */}
    {draft.publication ? <p className="notice">{t('iris.reader.local')}</p> : <p className="notice" data-testid="iris-not-shared">{t('iris.reader.notShared')} {t('iris.reader.ifShared')}</p>}
    {draft.publication ? <>
      <p role="status">{t('iris.reader.shared')} {t(draft.publication.content === 'video' ? 'iris.reader.sharedVideo' : 'iris.reader.sharedVideoText')}</p>
      <p>{t('iris.reader.displayName')}: {draft.publication.displayName || t('iris.reader.unnamed')}</p>
      <p className="iris-share-link"><a href={address} target="_blank" rel="noreferrer">{t('iris.reader.open')}</a><br/><code>{link}</code></p>
      <p>{t('iris.reader.editWithdraw')}</p>
      <button type="button" className="secondary" disabled={busy} onClick={() => perform(async () => {
        await signedApi(`/drafts/${draft.id}/withdraw`, { method: 'POST' });
        update(await signedApi(`/drafts/${draft.id}`));
      })}>{t('iris.reader.withdraw')}</button>
    </> : <>
      <fieldset className="audience-choice">
        <legend>{t('iris.reader.chooseContent')}</legend>
        <label className="check audience-option"><input type="radio" name="iris-share-content" value="video" checked={choice === 'video'} disabled={busy} onChange={() => setContent('video')}/><span>{t('iris.reader.videoOnly')}<small>{t('iris.reader.videoOnlyHelp')}</small></span></label>
        <label className="check audience-option"><input type="radio" name="iris-share-content" value="video_text" checked={choice === 'video_text'} disabled={busy || !textReady} onChange={() => setContent('video_text')}/><span>{t('iris.reader.videoText')}<small>{textReady ? t('iris.reader.videoTextHelp') : t('iris.reader.videoTextNeedsApproval')}</small></span></label>
      </fieldset>
      <p>{t('iris.reader.summary')}</p>
      <label htmlFor="iris-display-name">{t('iris.reader.displayName')}</label>
      <input id="iris-display-name" maxLength={80} value={name} disabled={busy} onChange={event => setName(event.target.value)}/>
      <p>{t('iris.reader.nameHelp')} <strong>{name.trim() || t('iris.reader.unnamed')}</strong></p>
      {config?.translations && choice === 'video_text' && <p>{t('iris.reader.translationDisclosure')}</p>}
      <button type="button" className="primary" disabled={busy || Boolean(draft.active)} onClick={() => perform(async () => {
        const poster = await firstFrame(src);
        await signedApi(`/drafts/${draft.id}/share`, { method: 'POST', body: JSON.stringify({ revision: draft.revision, displayName: name, confirm: true, content: choice, ...(poster ? { poster } : {}) }) });
        update(await signedApi(`/drafts/${draft.id}`));
      })}>{t('iris.reader.share')}</button>
    </>}
  </section>;
}
