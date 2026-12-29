import { useEffect } from 'react';
import { COMMUNITY_QUESTIONS_BY_OBJECT, OBJECT_RECORDS, objectRecordView } from '../object-records.js';
import AuthorAvatar, { authorName } from '../components/AuthorAvatar.jsx';
import AppIcon from '../components/AppIcon.jsx';
import ProofOfAuthorship from '../components/ProofOfAuthorship.jsx';
import '../styles/components/objects.css';
import '../styles/components/story-detail.css';
import { translationOriginLabel, useUiLanguage } from '../lib/i18n.js';
import { objectImage } from '../lib/image-variants.js';

export default function ObjectRecordPage({ id, onTitle, objectSettings, session, objectAccessSaving, objectAccessError, saveObjectAccess, linkedStories, showStory, addVoiceToObject, navigate }) {
  const { t } = useUiLanguage();
  const source = OBJECT_RECORDS.find(item => item.id === id);
  useEffect(() => { onTitle(source?.title || ''); return () => onTitle(''); }, [source]);
  if (!source) return <main><h1>Record unavailable</h1><button className="back" onClick={() => navigate('objects')}><AppIcon name="back"/>{t('nav.collections')}</button></main>;
  if (!objectSettings) return <main><p role="status">Loading object access settings…</p></main>;
  if (objectSettings.error) return <main><h1>Object record unavailable</h1><p role="alert">Access settings could not be loaded. Try returning to Objects.</p><button className="back" onClick={() => navigate('objects')}><AppIcon name="back"/>{t('nav.collections')}</button></main>;
  const record = { ...source, access: objectSettings.objects?.find(item => item.id === source.id)?.access || source.access || 'Public' };
  const view = objectRecordView(record, { owner: !!session?.user?.id });
  return <main className="object-detail">
    <button className="back" onClick={() => navigate('objects')}><AppIcon name="back"/>{t('nav.collections')}</button><p className="eyebrow">Object record · {view.access}</p><h1>{view.title}</h1><p className="object-region">{view.region}</p>
    {objectSettings.canManage && <section className="panel access-control"><h2>Manage Access</h2><label>Access for {record.title}<select aria-label={`Access for ${record.title}`} value={record.access} disabled={objectAccessSaving === record.id} onChange={event => saveObjectAccess(record.id, event.target.value)}><option>Public</option><option>Community only</option></select></label>{objectAccessSaving === record.id && <p role="status">Saving access…</p>}{objectAccessError && <p role="alert">{objectAccessError}</p>}</section>}
    {view.communityNote ? <p className="notice">{view.communityNote}</p> : <>
      <div className="museum-layout"><figure className="museum-image"><img {...objectImage(record.image)} sizes="(max-width: 800px) 92vw, 480px" alt={record.imageCaption} width={record.imageWidth} height={record.imageHeight} decoding="async" fetchPriority="high"/><figcaption>{record.imageCaption}<br/><a href={record.commonsUrl} target="_blank" rel="noreferrer">{record.credit}</a> {record.shareAlike && <span>{record.shareAlike}</span>}</figcaption></figure>
        <section className="museum-record"><h2>Museum record</h2><p><b>What it is:</b> {record.whatItIs}</p><p><b>People:</b> {record.people}</p><p><b>Region:</b> {record.region}</p><p><b>Who holds it today:</b> {record.holderToday}</p>{record.maker && <p><b>Maker:</b> {record.maker}</p>}{record.date && <p><b>Date:</b> {record.date}</p>}{record.material && <p><b>Material:</b> {record.material}</p>}{record.size && <p><b>Size:</b> {record.size}</p>}{record.inventory && <p><b>Inventory:</b> {record.inventory}</p>}{record.creditLine && <p><b>Credit line:</b> {record.creditLine}</p>}{record.provenance && <p><b>Provenance:</b> {record.provenance}</p>}{record.collector && <p><b>Collector:</b> {record.collector}</p>}{record.acquisitionDates?.length > 0 && <p><b>Acquisition:</b> {record.acquisitionDates.join(' and ')}. The sources differ. {record.reading}</p>}{record.facts.map(fact => <p key={fact}>{fact}</p>)}<p><b>Licence:</b> {record.license} · {record.credit}</p>{record.shareAlike && <p>{record.shareAlike}</p>}</section>
      </div>
      <section className="panel object-knowledge"><h2>What we know</h2><p>{record.whatWeKnowEn}</p>{record.whatWeKnowFr && <details><summary>Lire en français</summary><p>{record.whatWeKnowFr}</p></details>}</section>
      <section className="panel object-unknown"><h2>What we do not know</h2><p>{record.unknown || 'Not recorded.'}</p>{record.dateUnknown && <p>Date: {record.dateUnknown}</p>}{record.id === 'luluwa-mask' && <p>Collector: Not recorded</p>}</section>
      {record.id === 'brooklyn-figure' && <p className="museum-contact">The museum invites information about this object: <a href="mailto:bkmcollections@brooklynmuseum.org">bkmcollections@brooklynmuseum.org</a></p>}
      <section className="panel"><h2>Sources</h2><ul>{record.sources.map(sourceLink => <li key={sourceLink.url}><a href={sourceLink.url} target="_blank" rel="noreferrer">{sourceLink.label}</a></li>)}</ul></section>
      <section className="speaker-stories"><h2>Stories told about this object</h2>{linkedStories.length === 0 ? <p>No public speaker stories have been added yet.</p> : linkedStories.map(story => <article className="panel speaker-story" key={story.id}><p className="speaker-story-author"><AuthorAvatar story={story} size="small"/> <span>Separate story by {authorName(story)} · {story.originalLanguage}</span></p><p className="story-text">{story.text}</p>{story.translation && <p><b>Translation · {translationOriginLabel(story.translationOrigin)}</b><br/>{story.translation}</p>}<ProofOfAuthorship versions={story.versionLog?.slice(0, 1)}/><button className="secondary" onClick={() => showStory(story)}>Open story</button></article>)}</section>
      <section className="panel community-questions"><h2>Questions for the community</h2><p>Anyone can answer in their own language, in their own voice.</p><ul>{(COMMUNITY_QUESTIONS_BY_OBJECT[record.id] || []).map(question => <li key={question}>{question}</li>)}</ul></section><button className="primary" onClick={() => addVoiceToObject(record)}>Speak about this object</button>
    </>}
  </main>;
}
