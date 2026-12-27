// About (/about) and Start (/start). Start is the short landing page for visitors arriving from
// TikTok or Instagram: it reuses translated strings, so it appears in the visitor's language.
// About is plain English, like the policy pages, and only states what the app really does.
import { LANGUAGES } from '../lib/languages.js';
import { useUiLanguage } from '../lib/i18n.js';
import '../styles/components/legal.css';

const REPO = 'https://github.com/josuekb09/Story-Bridge';

function About({ navigate }) {
  return <main className="legal-page info-page">
    <h1>About Story Bridge</h1>
    <p className="legal-lede">Story Bridge is a social network where people share stories from their cultures in their own language, with context, credit and control. It starts with African cultures.</p>
    <h2>Why it exists</h2>
    <p>Cultural knowledge often lives in families and communities, in languages that get little support online. Stories are sometimes written about people rather than by them, or shown without their source. Story Bridge lets people tell their own stories, in their own words and voice.</p>
    <h2>What you can do</h2>
    <ul>
      <li><b>Read and listen</b> to stories, proverbs, recipes, songs and places, written or recorded in the storyteller's language.</li>
      <li><b>Read in your language:</b> any post can be shown in one of {LANGUAGES.length} languages. These translations are made by machine and are always labelled; the original is never replaced.</li>
      <li><b>Share</b> something from your culture, with sources, photo credits, a licence and a trust label (for example "Told by a community member" or "Research note").</li>
      <li><b>Choose your audience:</b> public, members only, or private. You can withdraw or delete your posts and your account at any time.</li>
    </ul>
    <h2>How it stays safe</h2>
    <p>A new member's first post is reviewed before it becomes public. Anyone signed in can report a post, and moderators can hide posts that break the <a href="/guidelines">community guidelines</a>. Museum object records are kept separate from community stories and say what is known, uncertain and sourced.</p>
    <h2>Who runs it</h2>
    <p>Story Bridge is an independent project. Its source code is public on <a href={REPO} target="_blank" rel="noreferrer">GitHub</a>, where you can also report a problem. Read the <a href="/privacy">privacy notice</a> and <a href="/terms">terms</a>.</p>
    <div className="actions"><button type="button" className="primary" onClick={() => navigate('discover')}>Explore stories</button><button type="button" className="secondary" onClick={() => navigate('share')}>Share yours</button></div>
  </main>;
}

function Start({ navigate }) {
  const { t } = useUiLanguage();
  return <main className="legal-page info-page start-page">
    <p className="home-eyebrow">{t('hero.eyebrow')}</p>
    <h1>{t('hero.title')}</h1>
    <p className="legal-lede">{t('hero.lede')}</p>
    <ol className="start-steps">{[1, 2, 3].map(step => <li key={step}>{t(`explainer.s${step}`)}</li>)}</ol>
    <div className="actions"><button type="button" className="primary" onClick={() => navigate('discover')}>{t('hero.explore')}</button><button type="button" className="secondary" onClick={() => navigate('share')}>{t('hero.share')}</button></div>
    <p className="muted"><a href="/about">About Story Bridge</a></p>
  </main>;
}

export default function InfoPage({ type, navigate }) {
  return type === 'start' ? <Start navigate={navigate}/> : <About navigate={navigate}/>;
}
