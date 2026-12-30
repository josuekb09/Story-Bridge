// What this place is, for a visitor who is signed out: the photo, one line, two buttons, the languages.
// It stays small (tokens --hero and --hero-wide), so that the first stories show without scrolling.
import AFRICA_IMAGES from '../data/africa-images.json';
import { say } from '../lib/say.js';
import { LANGUAGES } from '../lib/languages.js';
import { openHere } from '../lib/story-text.js';
import { useUiLanguage } from '../lib/i18n.js';

const PHOTO = AFRICA_IMAGES['za-table-mountain'];
// The same two sizes and the same `sizes` as the preload in server/index.js, so the photo is loaded once.
const SOURCES = PHOTO.srcset.split(',').map(item => item.trim()).filter(item => /\s(?:640|1280)w$/.test(item)).join(', ');

export default function HomeHero({ onJoin, onStart }) {
  const { t } = useUiLanguage();
  return <section className="home-hero" aria-labelledby="home-hero-title">
    <div className="home-hero-photo">
      <img src={PHOTO.src} srcSet={SOURCES} sizes="100vw" width={PHOTO.width} height={PHOTO.height} alt={say('Table Mountain above Cape Town')} fetchPriority="high" decoding="async"/>
      <div className="home-hero-words">
        <h1 id="home-hero-title">{t('hero.title')}</h1>
        <p className="home-hero-lede">{t('hero.lede')}</p>
        <div className="home-actions">{onJoin && <button type="button" className="primary" onClick={onJoin}>{t('ui.join')}</button>}<a className="secondary" href="/start" onClick={openHere(onStart)}>{t('how.eyebrow')}</a></div>
        <p className="home-hero-credit">{t('photo')}: <a href={PHOTO.sourceUrl} target="_blank" rel="noreferrer">{PHOTO.author}</a>, <a href={PHOTO.licenceUrl} target="_blank" rel="noreferrer">{PHOTO.licence}</a></p>
      </div>
    </div>
    <div className="home-languages" role="region" aria-label={t('langs.eyebrow')} tabIndex={0}>
      <ul>{LANGUAGES.map(language => <li key={language.code} lang={language.code} dir={language.dir}>{language.nativeName}</li>)}</ul>
    </div>
  </section>;
}
