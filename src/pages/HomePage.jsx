// The first page (/): the newest stories, for everyone. A visitor who is signed out also reads, in two
// lines, what this place is.
import AppIcon from '../components/AppIcon.jsx';
import StoryList from '../components/StoryList.jsx';
import { SHOWCASE } from '../data/showcase.js';
import AFRICA_IMAGES from '../data/africa-images.json';
import { cultureThumb } from '../lib/image-variants.js';
import { openHere } from '../lib/story-text.js';
import { useUiLanguage } from '../lib/i18n.js';

export function CultureLinks({ count, onCulture }) {
  return <ul className="culture-links">{SHOWCASE.filter(item => AFRICA_IMAGES[item.id]).slice(0, count).map(item => <li key={item.id}><a href={`/cultures/${encodeURIComponent(item.id)}`} onClick={openHere(() => onCulture(item.id))}><img src={cultureThumb(item.id)} width="48" height="48" alt="" loading="lazy" decoding="async"/><span><b>{item.culture}</b><small>{item.country}</small></span></a></li>)}</ul>;
}

export function EmptyFeed({ onWrite }) {
  const { t } = useUiLanguage();
  return <section className="empty"><AppIcon name="write"/><p>{t('live.empty')}</p><button type="button" className="primary" onClick={onWrite}>{t('ui.write')}</button></section>;
}

export default function HomePage({ source, social, onWrite, onJoin, onStart, onCulture, onNavigate, asideOpen = true }) {
  const { t } = useUiLanguage(), visitor = !social.signedIn;
  return <main className="feed-layout">
    <div className="feed-column">
      {visitor ? <section className="home-intro">
        <h1>{t('hero.title')}</h1>
        <p>{t('hero.lede')}</p>
        <div className="home-actions">{onJoin && <button type="button" className="primary" onClick={onJoin}>{t('ui.join')}</button>}<a className="secondary" href="/start" onClick={openHere(onStart)}>{t('how.eyebrow')}</a></div>
      </section> : <h1 className="visually-hidden">{t('ui.home')}</h1>}
      <button type="button" className="composer" onClick={onWrite}><AppIcon name="write"/><span>{t('feed.composerPlaceholder')}</span></button>
      <StoryList source={source} social={social} empty={<EmptyFeed onWrite={onWrite}/>}/>
    </div>
    {asideOpen && <aside className="feed-side" aria-label={t('feed.exploreCultures')}>
      <section><h2>{t('feed.exploreCultures')}</h2><CultureLinks count={5} onCulture={onCulture}/></section>
      <section><h2>{t('feed.collections')}</h2><p className="muted">{t('collections.lede')}</p><a href="/objects" onClick={openHere(() => onNavigate('objects'))}>{t('feed.browseObjects')}</a></section>
    </aside>}
  </main>;
}
