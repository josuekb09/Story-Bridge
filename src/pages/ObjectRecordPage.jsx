import { say, sayAll } from '../lib/say.js';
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
  const { lang, t } = useUiLanguage();
  const source = OBJECT_RECORDS.find(item => item.id === id);
  useEffect(() => { onTitle(say(source?.title || '')); return () => onTitle(''); }, [source, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!source) return <main><h1>{say('Record unavailable')}</h1><button className="back" onClick={() => navigate('objects')}><AppIcon name="back"/>{t('nav.collections')}</button></main>;
  if (!objectSettings) return <main><p role="status">{say('Loading object access settings…')}</p></main>;
  if (objectSettings.error) return <main><h1>{say('Object record unavailable')}</h1><p role="alert">{say('Access settings could not be loaded. Try returning to Objects.')}</p><button className="back" onClick={() => navigate('objects')}><AppIcon name="back"/>{t('nav.collections')}</button></main>;
  const setting = { ...source, access: objectSettings.objects?.find(item => item.id === source.id)?.access || source.access || 'Public' };
  const access = setting.access, record = sayAll(setting), view = sayAll(objectRecordView(setting, { owner: !!session?.user?.id }));
  return <main className="object-detail">
    <button className="back" onClick={() => navigate('objects')}><AppIcon name="back"/>{t('nav.collections')}</button><p className="eyebrow">{say('Object record')} · {view.access}</p><h1>{view.title}</h1><p className="object-region">{view.region}</p>
    {objectSettings.canManage && <section className="panel access-control"><h2>{say('Manage Access')}</h2><label>{say('Access for {title}', { title: record.title })}<select aria-label={say('Access for {title}', { title: record.title })} value={access} disabled={objectAccessSaving === record.id} onChange={event => saveObjectAccess(record.id, event.target.value)}><option value="Public">{say('Public')}</option><option value="Community only">{say('Community only')}</option></select></label>{objectAccessSaving === record.id && <p role="status">{say('Saving access…')}</p>}{objectAccessError && <p role="alert">{objectAccessError}</p>}</section>}
    {view.communityNote ? <p className="notice">{view.communityNote}</p> : <>
      <div className="museum-layout"><figure className="museum-image"><img {...objectImage(record.image)} sizes="(max-width: 800px) 92vw, 480px" alt={record.imageCaption} width={record.imageWidth} height={record.imageHeight} decoding="async" fetchPriority="high"/><figcaption>{record.imageCaption}<br/><a href={record.commonsUrl} target="_blank" rel="noreferrer">{record.credit}</a> {record.shareAlike && <span>{record.shareAlike}</span>}</figcaption></figure>
        <section className="museum-record"><h2>{say('Museum record')}</h2><p><b>{say('What it is:')}</b> {record.whatItIs}</p><p><b>{say('People:')}</b> {record.people}</p><p><b>{say('Region:')}</b> {record.region}</p><p><b>{say('Who holds it today:')}</b> {record.holderToday}</p>{record.maker && <p><b>{say('Maker:')}</b> {record.maker}</p>}{record.date && <p><b>{say('Date:')}</b> {record.date}</p>}{record.material && <p><b>{say('Material:')}</b> {record.material}</p>}{record.size && <p><b>{say('Size:')}</b> {record.size}</p>}{record.inventory && <p><b>{say('Inventory:')}</b> {record.inventory}</p>}{record.creditLine && <p><b>{say('Credit line:')}</b> {record.creditLine}</p>}{record.provenance && <p><b>{say('Provenance:')}</b> {record.provenance}</p>}{record.collector && <p><b>{say('Collector:')}</b> {record.collector}</p>}{record.acquisitionDates?.length > 0 && <p><b>{say('Acquisition:')}</b> {record.acquisitionDates.join(' / ')}. {say('The sources differ.')} {record.reading}</p>}{record.facts.map(fact => <p key={fact}>{fact}</p>)}<p><b>{say('Licence:')}</b> {record.license} · {record.credit}</p>{record.shareAlike && <p>{record.shareAlike}</p>}</section>
      </div>
      <section className="panel object-knowledge"><h2>{say('What we know')}</h2><p>{record.whatWeKnowEn}</p>{lang !== 'fr' && record.whatWeKnowFr && <details><summary>Lire en français</summary><p lang="fr">{record.whatWeKnowFr}</p></details>}</section>
      <section className="panel object-unknown"><h2>{say('What we do not know')}</h2><p>{record.unknown || say('Not recorded.')}</p>{record.dateUnknown && <p>{say('Date:')} {record.dateUnknown}</p>}{record.id === 'luluwa-mask' && <p>{say('Collector: Not recorded')}</p>}</section>
      {record.id === 'brooklyn-figure' && <p className="museum-contact">{say('The museum invites information about this object:')} <a href="mailto:bkmcollections@brooklynmuseum.org">bkmcollections@brooklynmuseum.org</a></p>}
      <section className="panel"><h2>{say('Sources')}</h2><ul>{record.sources.map(sourceLink => <li key={sourceLink.url}><a href={sourceLink.url} target="_blank" rel="noreferrer">{sourceLink.label}</a></li>)}</ul></section>
      <section className="speaker-stories"><h2>{say('Stories told about this object')}</h2>{linkedStories.length === 0 ? <p>{say('No public speaker stories have been added yet.')}</p> : linkedStories.map(story => <article className="panel speaker-story" key={story.id}><p className="speaker-story-author"><AuthorAvatar story={story} size="small"/> <span>{say('Separate story by {name}', { name: say(authorName(story)) })} · {story.originalLanguage}</span></p><p className="story-text">{story.text}</p>{story.translation && <p><b>{say('Translation')} · {translationOriginLabel(story.translationOrigin)}</b><br/>{story.translation}</p>}<ProofOfAuthorship versions={story.versionLog?.slice(0, 1)}/><button className="secondary" onClick={() => showStory(story)}>{say('Open story')}</button></article>)}</section>
      <section className="panel community-questions"><h2>{say('Questions for the community')}</h2><p>{say('Anyone can answer in their own language, in their own voice.')}</p><ul>{(COMMUNITY_QUESTIONS_BY_OBJECT[record.id] || []).map(question => <li key={question}>{say(question)}</li>)}</ul></section><button className="primary" onClick={() => addVoiceToObject(record)}>{say('Speak about this object')}</button>
    </>}
  </main>;
}
