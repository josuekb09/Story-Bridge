// Search (/search?q=…). Owner: Claude (see docs/COLLAB.md).
// Client-side search over public stories and the culture showcase; no API change needed.
import { useEffect, useMemo, useRef, useState } from 'react';
import AuthorAvatar, { authorName } from '../components/AuthorAvatar.jsx';
import PostImage from '../components/PostImage.jsx';
import { SHOWCASE } from '../data/showcase.js';
import AFRICA_IMAGES from '../data/africa-images.json';
import { cultureHref } from './CulturesPage.jsx';
import '../styles/components/cultures.css';
import { cultureThumb } from '../lib/image-variants.js';
import { api } from '../lib/api.js';
import { getAiStatus, usesNebius } from '../lib/ai-status.js';
import { useUiLanguage } from '../lib/i18n.js';
import '../styles/components/bridge.css';

const normalise = value => String(value || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
// The controller may rewrite the URL to a bare /search before this page mounts, so also
// accept the query from the referrer-free history state and from the initial entry URL.
const INITIAL_QUERY = (() => { try { return new URLSearchParams(window.location.search).get('q') || ''; } catch { return ''; } })();
const readQuery = () => new URLSearchParams(window.location.search).get('q') || window.history.state?.searchQuery || INITIAL_QUERY;

function matches(terms, fields) {
  const haystack = normalise(fields.filter(Boolean).join(' '));
  return terms.every(term => haystack.includes(term));
}

function StoryList({ stories, showStory }) {
  return <ul className="culture-stories">{stories.map(story => <li key={story.id}><button type="button" onClick={() => showStory(story)}>
        {story.images?.[0]?.url && <PostImage className="culture-story-thumb" image={story.images[0]} story={story} variant="thumbnail" sizes="56px"/>}<span className="culture-story-author"><AuthorAvatar story={story} size="small"/><span>{authorName(story)}</span></span><span className="culture-story-lang">{story.originalLanguage}</span>
        <span className="culture-story-title">{story.title || String(story.text || '').slice(0, 90)}</span>
        {story.region && <small>{story.region}</small>}
      </button></li>)}</ul>;
}

// Search by meaning. It runs only when the visitor asks, because it sends their words to Nebius.
function MeaningSearch({ query, showStory }) {
  const { t } = useUiLanguage();
  const [on, setOn] = useState(false);
  const [state, setState] = useState({ step: 'idle', results: [], message: '' });
  const request = useRef(0);
  useEffect(() => { let mounted = true; getAiStatus().then(value => { if (mounted) setOn(usesNebius(value)); }); return () => { mounted = false; }; }, []);
  // Results belong to the words that were searched; other words remove them.
  useEffect(() => { request.current += 1; setState({ step: 'idle', results: [], message: '' }); }, [query]);
  if (!on || !query) return null;
  async function search() {
    const id = ++request.current;
    setState({ step: 'busy', results: [], message: '' });
    try {
      const data = await api('/api/search/meaning', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ q: query }) });
      if (id === request.current) setState({ step: 'done', results: data.results, message: '' });
    } catch (error) { if (id === request.current) setState({ step: 'error', results: [], message: error.message }); }
  }
  return <section aria-labelledby="search-meaning" className="culture-section search-meaning">
    <h2 id="search-meaning">{t('nebius.search.title')}</h2>
    <button type="button" className="secondary" disabled={state.step === 'busy'} onClick={search}>{state.step === 'busy' ? t('nebius.search.searching') : t('nebius.search.button')}</button>
    <p className="muted">{t('nebius.search.consent')}</p>
    <div role="status">{state.step === 'done' && !state.results.length && <p>{t('nebius.search.none')}</p>}{state.step === 'error' && <p className="field-error">{state.message}</p>}</div>
    {state.results.length > 0 && <StoryList stories={state.results} showStory={showStory}/>}
  </section>;
}

export default function SearchPage({ stories: loaded = [], showStory = () => {} }) {
  const { t } = useUiLanguage();
  // The rest of the site loads stories page by page; a search needs all the public ones.
  const [all, setAll] = useState(null);
  useEffect(() => { let open = true; api('/api/stories').then(value => { if (open && Array.isArray(value)) setAll(value); }, () => { if (open) setAll([]); }); return () => { open = false; }; }, []);
  const stories = useMemo(() => { const ids = new Set((all || []).map(story => story.id)); return [...(all || []), ...loaded.filter(story => !ids.has(story.id))]; }, [all, loaded]);
  const [query, setQuery] = useState(readQuery);
  const input = useRef(null);
  useEffect(() => { input.current?.focus(); document.title = 'Search — Story Bridge'; }, []);
  useEffect(() => {
    const url = query.trim() ? `/search?q=${encodeURIComponent(query.trim())}` : '/search';
    window.history.replaceState({ ...(window.history.state || {}), storyBridgePage: 'search', searchQuery: query.trim() }, '', url);
  }, [query]);

  const terms = normalise(query).split(/\s+/).filter(Boolean);
  const results = useMemo(() => {
    if (!terms.length) return { stories: [], cultures: [] };
    return {
      stories: stories.filter(story => matches(terms, [story.title, story.text, story.region, story.originalLanguage, Array.isArray(story.tags) ? story.tags.join(' ') : story.tags, story.people, story.storytellerName])).slice(0, 30),
      cultures: SHOWCASE.filter(item => matches(terms, [item.culture, item.country, item.region, item.subject])),
    };
  }, [query, stories]); // eslint-disable-line react-hooks/exhaustive-deps

  const total = results.stories.length + results.cultures.length;
  return <main className="cultures-main search-main">
    <h1>{t('visit.search')}</h1>
    <form role="search" className="search-form" onSubmit={event => event.preventDefault()}>
      <label htmlFor="search-input" className="visually-hidden">{t('visit.searchLabel')}</label>
      <input id="search-input" ref={input} type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={t('visit.searchHint')} autoComplete="off" maxLength="120"/>
    </form>

    {!terms.length && <div className="search-hints">
      <p className="muted">{t('visit.searchTry')}</p>
      <div className="cultures-chips">{['Ndebele', 'Kasai', 'Ethiopia', 'Ghana', 'Morocco', 'Zanzibar'].map(hint => <button type="button" key={hint} onClick={() => setQuery(hint)}>{hint}</button>)}</div>
    </div>}

    {terms.length > 0 && <p className="muted" role="status" aria-live="polite">{all === null && total === 0 ? t('visit.searching') : total === 0 ? t('visit.noResults').replace('{query}', () => query.trim()) : t(total === 1 ? 'visit.oneResult' : 'visit.results').replace('{count}', String(total))}</p>}

    {results.cultures.length > 0 && <section aria-labelledby="search-cultures" className="culture-section">
      <h2 id="search-cultures">{t('nav.cultures')}</h2>
      <ul className="search-cultures">{results.cultures.map(item => { const image = AFRICA_IMAGES[item.id] || item.local; return <li key={item.id}><a href={cultureHref(item.id)}>
        {image ? <img src={cultureThumb(item.id) || image.src} alt="" loading="lazy" decoding="async" width="56" height="56"/> : <span className="search-culture-letter" aria-hidden="true">{item.culture.slice(0, 1)}</span>}
        <span><b>{item.culture}</b><small>{item.country} · {item.region}</small></span>
      </a></li>; })}</ul>
    </section>}

    {results.stories.length > 0 && <section aria-labelledby="search-stories" className="culture-section">
      <h2 id="search-stories">{t('visit.stories')}</h2>
      <StoryList stories={results.stories} showStory={showStory}/>
    </section>}
    <MeaningSearch query={query.trim()} showStory={showStory}/>
  </main>;
}
