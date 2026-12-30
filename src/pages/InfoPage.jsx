// About (/about) and Start (/start). Start is the short landing page for visitors arriving from
// TikTok or Instagram. About only states what the app really does.
import Rich from '../components/Rich.jsx';
import { LANGUAGES } from '../lib/languages.js';
import { useUiLanguage } from '../lib/i18n.js';
import { say } from '../lib/say.js';
import '../styles/components/legal.css';

function About({ navigate }) {
  return <main className="legal-page info-page">
    <h1>{say('About Story Bridge')}</h1>
    <p className="legal-lede">{say('Story Bridge is a social network where people share stories from their cultures in their own language, with context, credit and control. It starts with African cultures.')}</p>
    <h2>{say('Why it exists')}</h2>
    <p>{say('Cultural knowledge often lives in families and communities, in languages that get little support online. Stories are sometimes written about people rather than by them, or shown without their source. Story Bridge lets people tell their own stories, in their own words and voice.')}</p>
    <h2>{say('What you can do')}</h2>
    <ul>
      <li><Rich text="**Read and listen** to stories, proverbs, recipes, songs and places, written or recorded in the storyteller's language."/></li>
      <li><Rich text="**Read in your language:** any post can be shown in one of {count} languages. These translations are made by machine and are always labelled; the original is never replaced." values={{ count: LANGUAGES.length }}/></li>
      <li><Rich text='**Share** something from your culture, with sources, photo credits, a licence and a trust label (for example "Told by a community member" or "Research note").'/></li>
      <li><Rich text="**Choose your audience:** public, members only, or private. You can withdraw or delete your posts and your account at any time."/></li>
    </ul>
    <h2>{say('How it stays safe')}</h2>
    <p><Rich text="A new member's first post is reviewed before it becomes public. Anyone signed in can report a post, and moderators can hide posts that break the [community guidelines](/guidelines). Museum object records are kept separate from community stories and say what is known, uncertain and sourced."/></p>
    <h2>{say('Who runs it')}</h2>
    <p><Rich text="Story Bridge is an independent project. Its source code is public on [GitHub](https://github.com/josuekb09/Story-Bridge), where you can also report a problem. Read the [privacy notice](/privacy) and [terms](/terms)."/></p>
    <div className="actions"><button type="button" className="primary" onClick={() => navigate('discover')}>{say('Explore stories')}</button><button type="button" className="secondary" onClick={() => navigate('share')}>{say('Share yours')}</button></div>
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
    <p className="muted"><a href="/about">{say('About Story Bridge')}</a></p>
  </main>;
}

export default function InfoPage({ type, navigate }) {
  return type === 'start' ? <Start navigate={navigate}/> : <About navigate={navigate}/>;
}
