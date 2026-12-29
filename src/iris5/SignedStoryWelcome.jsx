import { useEffect } from 'react';
import { useUiLanguage } from '../lib/i18n.js';
import SignedStoryHeader from './SignedStoryHeader.jsx';
import { useSignedConfig, fill, textFor } from './trial.js';
import Loading from './Loading.jsx';
import './signed-stories.css';
import './signed-reader.css';

// First page of the trial site: no account. The signed example is visible at once, with two choices.
export default function SignedStoryWelcome() {
  const { lang, t, setLanguage, ready } = useUiLanguage();
  const config = useSignedConfig();
  useEffect(() => { document.title = 'IRIS 5 · Story Bridge'; }, []);
  useEffect(() => { if (!['en', 'fr'].includes(lang)) setLanguage('en'); }, [lang, setLanguage]);
  const trial = config?.trial;
  // Nothing in the wrong language or with the wrong site's words.
  if (!config || !ready) return <Loading/>;
  return <div className="app iris-page iris-welcome">
    <SignedStoryHeader t={t} lang={lang} setLanguage={setLanguage}/>
    <main>
      <div className="iris-hero">
        <div className="iris-hero-text">
          <p className="eyebrow">{t('iris.prototype')}</p>
          <h1>{t('iris.start.title')}</h1>
          <p className="intro">{t('iris.start.intro')}</p>
          <div className="iris-hero-actions">
            <a className="primary iris-cta" href="/iris5/example">{t('iris.start.example')}</a>
            <a className="secondary" href="/iris5">{t('iris.start.own')}</a>
          </div>
          {trial && !trial.analysis && <p className="iris-nokey" data-testid="iris-nokey">{t('iris.trial.noKeyNotice')}</p>}
          {trial && <details className="iris-details">
            <summary>{fill(t('iris.start.line'), trial.limits)} <span className="iris-details-label">{t('iris.start.details')}</span></summary>
            <p>{textFor(t, config)('iris.retention')}</p>
            <p>{fill(t('iris.start.limits'), trial.limits)}</p>
            <p>{t('iris.start.exampleHelp')}</p>
          </details>}
        </div>
        <figure className="iris-hero-video">
          <video className="iris-video" src="/api/iris5/example/video#t=1.2" poster="/api/iris5/example/poster" controls muted playsInline preload="metadata" aria-label={t('iris.start.videoLabel')}/>
          <figcaption>{t('iris.reader.avatar')}</figcaption>
        </figure>
      </div>
    </main>
    <footer>{t('iris.prototype')} · ASL · {trial ? t('iris.trial.localOnly') : t('iris.localOnly')}</footer>
  </div>;
}
