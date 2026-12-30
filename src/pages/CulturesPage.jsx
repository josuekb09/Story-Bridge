import { say } from '../lib/say.js';
// Cultures directory (/cultures) and culture page (/cultures/:id).
// Owner: Claude (see docs/COLLAB.md). Self-contained: it reads and updates its own URL,
// so the controller only needs to render it for any path that starts with /cultures.
// Text here is limited to place, country, region and the photo's subject; nothing about
// beliefs or meanings is invented. Community stories carry that knowledge.
import { useEffect, useMemo, useState } from 'react';
import AppIcon from '../components/AppIcon.jsx';
import { StoryLinks } from '../components/StoryLinks.jsx';
import { useUiLanguage } from '../lib/i18n.js';
import { SHOWCASE, REGIONS } from '../data/showcase.js';
import AFRICA_IMAGES from '../data/africa-images.json';
import { COUNTRY_LANGUAGES } from '../data/country-languages.js';
import { findLanguage } from '../lib/languages.js';
import '../styles/components/cultures.css';
import { objectImage } from '../lib/image-variants.js';

function imageFor(item) {
  const image = AFRICA_IMAGES[item.id] || (item.local ? { ...item.local, srcset: '' } : null);
  if (!image || image.srcset) return image;
  const variant = objectImage(image.src);
  return variant.srcSet ? { ...image, src: variant.src, srcset: variant.srcSet } : image;
}

function idFromPath() {
  const match = window.location.pathname.match(/^\/cultures\/([^/]+)\/?$/);
  return match ? decodeURIComponent(match[1]) : '';
}

const normalise = value => String(value || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// A story belongs to a culture when its region, tags, people or title name the culture
// (country alone is too broad). This is a client-side match until stories carry an explicit culture field.
export function storiesForCulture(item, stories = []) {
  const needles = [item.culture].map(normalise).filter(Boolean)
    .flatMap(value => value.split(/\s*(?:\(|\)|,| and )\s*/)).filter(value => value.length > 2);
  return stories.filter(story => {
    const tags = Array.isArray(story.tags) ? story.tags.join(' ') : story.tags;
    const haystack = normalise([story.region, tags, story.people, story.title, story.culture, story.country].filter(Boolean).join(' '));
    return needles.some(needle => haystack.includes(needle));
  });
}

export function cultureHref(id) { return `/cultures/${encodeURIComponent(id)}`; }

function Credit({ image }) {
  if (!image) return null;
  return <p className="culture-credit">{say('Photo:')} <a href={image.sourceUrl} target="_blank" rel="noreferrer">{image.author}</a> · {image.licenceUrl ? <a href={image.licenceUrl} target="_blank" rel="noreferrer">{image.licence}</a> : image.licence}</p>;
}

function CultureCard({ item, open }) {
  const image = imageFor(item);
  return <li className="culture-card">
    <a href={cultureHref(item.id)} onClick={event => { event.preventDefault(); open(item.id); }}>
      <div className={`culture-card-media${image ? '' : ' is-empty'}`} data-region={item.region}>
        {image ? <img src={image.src} srcSet={image.srcset || undefined} sizes="(max-width: 700px) 92vw, 340px" width={image.width} height={image.height} alt={`${say(item.subject)}, ${say(item.country)}`} loading="lazy" decoding="async"/> : <span aria-hidden="true">{item.culture.slice(0, 1)}</span>}
      </div>
      <div className="culture-card-body">
        <p className="culture-meta">{say(item.country)} · {say(item.region)}</p>
        <h2>{say(item.culture)}</h2>
        <p>{say(item.subject)}</p>
      </div>
    </a>
  </li>;
}

function CultureDetail({ item, stories, showStory, navigate, back }) {
  const { t } = useUiLanguage(), image = imageFor(item);
  const related = useMemo(() => storiesForCulture(item, stories), [item, stories]);
  const neighbours = SHOWCASE.filter(other => other.region === item.region && other.id !== item.id).slice(0, 4);
  useEffect(() => { document.title = `${say(item.culture)} — Story Bridge`; }, [item]);
  return <article className="culture-detail" aria-labelledby="culture-title">
    <button type="button" className="back" onClick={back}><AppIcon name="back"/>{t('nav.cultures')}</button>
    <header className={`culture-hero${image ? '' : ' is-empty'}`}>
      {image && <img src={image.src} srcSet={image.srcset || undefined} sizes="100vw" width={image.width} height={image.height} alt={`${say(item.subject)}, ${say(item.country)}`} decoding="async" fetchPriority="high"/>}
      <div className="culture-hero-text">
        <p className="culture-meta">{say(item.country)} · {say(item.region)}</p>
        <h1 id="culture-title">{say(item.culture)}</h1>
        <p>{say(item.subject)}</p>
      </div>
    </header>
    <Credit image={image}/>

    <section className="culture-section" aria-labelledby="culture-about">
      <h2 id="culture-about">{say('About')}</h2>
      <p className="culture-undocumented"><b>{related.length > 0 ? say('No summary yet — read the member stories below.') : say('Not yet documented — add what you know.')}</b> {say('We only publish cultural knowledge that comes from people of this culture or from sources we can cite; we do not invent facts. Share a story, a word, a song, an object or a place.')}</p>
      <button type="button" className="primary" onClick={() => navigate('share')}>{say('Share a story about {culture}', { culture: say(item.culture) })}</button>
    </section>

    {(COUNTRY_LANGUAGES[item.countryCode] || []).length > 0 && <section className="culture-section" aria-labelledby="culture-languages">
      <h2 id="culture-languages">{say('Languages: {country}', { country: say(item.country) })}</h2>
      <p className="muted">{say('Stories can be told in any of these. Tap one to look for stories in that language.')}</p>
      <div className="chips">{COUNTRY_LANGUAGES[item.countryCode].map(findLanguage).filter(Boolean).map(language => <a key={language.code} href={`/search?q=${encodeURIComponent(language.name)}`} lang={language.code}>{language.nativeName}</a>)}</div>
    </section>}

    <section className="culture-section" aria-labelledby="culture-stories">
      <h2 id="culture-stories">{say('Stories')} {related.length > 0 && <span className="culture-count">{related.length}</span>}</h2>
      {related.length === 0
        ? <p className="muted">{say('No public story mentions {culture} yet. Yours could be the first.', { culture: say(item.culture) })}</p>
        : <StoryLinks stories={related} onOpen={showStory}/>}
    </section>

    {neighbours.length > 0 && <section className="culture-section" aria-labelledby="culture-more">
      <h2 id="culture-more">{say('More from this region: {region}', { region: say(item.region) })}</h2>
      <ul className="culture-grid culture-grid-small">{neighbours.map(other => <CultureCard key={other.id} item={other} open={id => window.dispatchEvent(new CustomEvent('story-bridge:open-culture', { detail: id }))}/>)}</ul>
    </section>}
  </article>;
}

export default function CulturesPage({ stories = [], showStory = () => {}, navigate = () => {} }) {
  const { t } = useUiLanguage();
  const [selectedId, setSelectedId] = useState(idFromPath);
  const [region, setRegion] = useState('all');
  const selected = SHOWCASE.find(item => item.id === selectedId) || null;

  useEffect(() => {
    const sync = () => setSelectedId(idFromPath());
    const openFromEvent = event => open(event.detail);
    window.addEventListener('popstate', sync);
    window.addEventListener('story-bridge:open-culture', openFromEvent);
    return () => { window.removeEventListener('popstate', sync); window.removeEventListener('story-bridge:open-culture', openFromEvent); };
  }, []);

  useEffect(() => { if (!selected) document.title = `${say('Cultures')} — Story Bridge`; window.scrollTo?.(0, 0); }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

  function open(id) {
    window.history.pushState({ storyBridgePage: 'cultures' }, '', cultureHref(id));
    setSelectedId(id);
  }
  function back() {
    window.history.pushState({ storyBridgePage: 'cultures' }, '', '/cultures');
    setSelectedId('');
  }

  if (selectedId && selected) return <main className="cultures-main"><CultureDetail item={selected} stories={stories} showStory={showStory} navigate={navigate} back={back}/></main>;

  const items = SHOWCASE.filter(item => region === 'all' || item.region === region);
  return <main className="cultures-main">
    {selectedId && !selected && <p className="panel" role="alert">{say('This culture page does not exist yet. Here are the cultures we have so far.')}</p>}
    <header className="cultures-head">
      <h1>{t('cultures.title')}</h1>
      <p className="muted">{say('Open a culture to see the stories people have shared about it — or be the first to add one.')}</p>
    </header>
    <div className="chips" role="group" aria-label={say('Filter by region')}>
      <button type="button" aria-pressed={region === 'all'} onClick={() => setRegion('all')}>{say('All of Africa')}</button>
      {REGIONS.map(name => <button type="button" key={name} aria-pressed={region === name} onClick={() => setRegion(name)}>{say(name)}</button>)}
    </div>
    <ul className="culture-grid">{items.map(item => <CultureCard key={item.id} item={item} open={open}/>)}</ul>
    <p className="muted cultures-foot">{say('Is your culture missing? It starts here with a first story.')} <button type="button" className="text-button" onClick={() => navigate('share')}>{say('Share a story')}</button></p>
  </main>;
}
