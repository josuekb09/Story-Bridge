// Discover (/discover): find a story by words, language, place or sound.
import { useMemo, useState } from 'react';
import AppIcon from '../components/AppIcon.jsx';
import StoryList from '../components/StoryList.jsx';
import { useUiLanguage } from '../lib/i18n.js';
import { CultureLinks, EmptyFeed } from './HomePage.jsx';

export default function FeedPage({ source, social, onSearch, onWrite, onCulture }) {
  const { t } = useUiLanguage(), [language, setLanguage] = useState(''), [region, setRegion] = useState(''), [audio, setAudio] = useState(false), [words, setWords] = useState('');
  const all = source.stories, choices = key => [...new Set(all.map(story => story[key]).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const languages = useMemo(() => choices('originalLanguage'), [all]), regions = useMemo(() => choices('region'), [all]); // eslint-disable-line react-hooks/exhaustive-deps
  const stories = all.filter(story => (!language || story.originalLanguage === language) && (!region || story.region === region) && (!audio || story.audio)), filtered = !!(language || region || audio);
  const clear = () => { setLanguage(''); setRegion(''); setAudio(false); };
  const picker = (label, everything, value, set, options) => <label><span className="visually-hidden">{label}</span><select aria-label={label} value={value} onChange={event => set(event.target.value)}><option value="">{everything}</option>{options.map(option => <option key={option}>{option}</option>)}</select></label>;
  return <main>
    <h1>{t('nav.discover')}</h1>
    <form role="search" className="search-form" onSubmit={event => { event.preventDefault(); onSearch(words.trim()); }}>
      <input type="search" value={words} maxLength="120" aria-label={t('nav.search')} placeholder={t('nav.search')} onChange={event => setWords(event.target.value)}/>
      <button className="primary" aria-label={t('nav.search')} title={t('nav.search')}><AppIcon name="search"/></button>
    </form>
    <section aria-labelledby="discover-cultures"><h2 id="discover-cultures" className="feed-heading">{t('feed.exploreCultures')}</h2><div className="culture-strip"><CultureLinks count={8} onCulture={onCulture}/></div></section>
    <h2 className="feed-heading">{t('live.latest')}</h2>
    {all.length > 0 && <div className="chips feed-chips">
      {picker(t('nav.language'), t('feed.allLanguages'), language, setLanguage, languages)}
      {regions.length > 0 && picker(t('feed.region'), t('feed.allRegions'), region, setRegion, regions)}
      <button type="button" aria-pressed={audio} onClick={() => setAudio(value => !value)}><AppIcon name="audio"/>{t('feed.withAudio')}</button>
    </div>}
    <StoryList key={`${language}|${region}|${audio}`} source={{ ...source, stories }} social={social} end={!filtered} empty={filtered ? <section className="empty"><AppIcon name="search"/><p>{t('ui.noMatch')}</p><button type="button" className="secondary" onClick={clear}>{t('ui.clear')}</button></section> : <EmptyFeed onWrite={onWrite}/>}/>
  </main>;
}
