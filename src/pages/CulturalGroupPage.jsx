import { say, sayAll } from '../lib/say.js';
import { CULTURAL_GROUP_RECORD } from '../object-records.js';
import AppIcon from '../components/AppIcon.jsx';
import { useUiLanguage } from '../lib/i18n.js';
import '../styles/components/objects.css';

export default function CulturalGroupPage({ navigate, onAddVoice }) {
  const { lang, t } = useUiLanguage(), record = sayAll(CULTURAL_GROUP_RECORD);
  return <main className="object-detail"><button className="back" onClick={() => navigate('objects')}><AppIcon name="back"/>{t('nav.collections')}</button><p className="eyebrow">{say('Cultural record · Public')}</p><h1>{record.title}</h1><p className="notice">{record.attribution}</p><p><b>{say('People:')}</b> {record.people}</p><p><b>{say('Region:')}</b> {record.region}</p><p><b>{say('Who holds it today:')}</b> {record.holderToday}</p><section className="panel"><h2>{say('Summary')}</h2><p className="story-text">{record.summary.en}</p><h2>Tshiluba</h2><p>{record.summary.tshiluba || say('Empty placeholder for a speaker to fill.')}</p></section><section className="panel"><h2>{say('Sources')}</h2><ul>{record.sources.map(source => <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.label}</a></li>)}</ul></section><button className="primary" onClick={() => onAddVoice(CULTURAL_GROUP_RECORD)}>{say('Add a speaker’s voice')}</button></main>;
}
