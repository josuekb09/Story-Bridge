import { useState } from 'react';
import { OBJECT_RECORDS, objectRecordView, OBJECTS_CONTEXT } from '../object-records.js';
import AppIcon from '../components/AppIcon.jsx';
import { LoadFailed, StorySkeletons } from '../components/StoryList.jsx';
import { objectImage } from '../lib/image-variants.js';
import { sayAll } from '../lib/say.js';
import { useUiLanguage } from '../lib/i18n.js';
import { openHere } from '../lib/story-text.js';
import '../styles/components/objects.css';

export default function ObjectsPage({ objectSettings, owner, transitionTo, retry }) {
  const [museumFilter, setMuseumFilter] = useState('all'), [objectTypeFilter, setObjectTypeFilter] = useState('all');
  const access = record => objectSettings?.objects?.find(item => item.id === record.id)?.access || record.access || 'Public';
  const visibleObjects = OBJECT_RECORDS.map(record => objectRecordView({ ...record, access: access(record) }, { owner }))
    .filter(record => (museumFilter === 'all' || record.holderToday === museumFilter) && (objectTypeFilter === 'all' || record.whatItIs === objectTypeFilter));
  const museumChoices = [...new Set(OBJECT_RECORDS.map(record => record.holderToday))], typeChoices = [...new Set(OBJECT_RECORDS.map(record => record.whatItIs))];
  const { t, lang } = useUiLanguage(), context = sayAll(OBJECTS_CONTEXT);
  const filter = (label, everything, value, set, choices) => <label>{label}<select value={value} onChange={event => set(event.target.value)}><option value="all">{everything}</option>{choices.map(choice => <option key={choice} value={choice}>{sayAll(choice)}</option>)}</select></label>;
  const nothing = <section className="empty"><AppIcon name="collections"/><h2>{t('ui.noMatch')}</h2><div className="actions"><button type="button" className="primary" onClick={() => { setMuseumFilter('all'); setObjectTypeFilter('all'); }}>{t('ui.clear')}</button><button type="button" className="secondary" onClick={() => transitionTo('discover')}>{t('hero.explore')}</button></div></section>;
  return <main className="objects-page">
    <h1>{t('nav.collections')}</h1><p className="intro">{t('collections.lede')}</p>
    {!objectSettings ? <StorySkeletons count={2}/> : objectSettings.error ? <LoadFailed onRetry={retry}/> : <>
      <div className="object-filters">{filter(t('visit.museum'), t('visit.allMuseums'), museumFilter, setMuseumFilter, museumChoices)}{filter(t('visit.type'), t('visit.allTypes'), objectTypeFilter, setObjectTypeFilter, typeChoices)}</div>
      {!visibleObjects.length ? nothing : <div className="object-grid">{visibleObjects.map(sayAll).map(record => <article className="object-card" key={record.id}>
        {record.image && <img {...objectImage(record.image)} sizes="(max-width: 600px) 92vw, 300px" alt={record.imageCaption} width={record.imageWidth} height={record.imageHeight} loading="lazy" decoding="async"/>}
        <div><h2>{record.title}</h2><p className="object-meta">{record.holderToday || 'Museum'} · {record.region}</p><span className="object-access-badge">{record.access}</span>{record.communityNote && <p>{record.communityNote}</p>}<a className="secondary" href={`/objects/${record.id}`} aria-label={`${t('visit.openRecord')}: ${record.title}`} onClick={openHere(() => transitionTo(`object:${record.id}`))}>{t('visit.openRecord')}</a></div>
      </article>)}</div>}
    </>}
    <section className="panel"><h2>{t('visit.context')}</h2><p>{lang === 'fr' ? context.fr : context.en}</p><h3>{t('visit.unknown')}</h3><p>{lang === 'fr' ? context.unknownFr : context.unknownEn}</p><details><summary>{t('visit.sources')}</summary><ul>{OBJECTS_CONTEXT.sources.map(item => <li key={item.url}><a href={item.url} target="_blank" rel="noreferrer">{item.label}</a></li>)}</ul></details></section>
  </main>;
}
