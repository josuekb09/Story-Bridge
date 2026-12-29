import { useEffect } from 'react';
import { useUiLanguage } from '../lib/i18n.js';
import SignedStoryHeader from './SignedStoryHeader.jsx';
import { useSignedConfig, fill } from './trial.js';
import './signed-stories.css';

// First page of the trial site: no account, two choices.
export default function SignedStoryWelcome() {
  const { lang, t, setLanguage } = useUiLanguage();
  const config = useSignedConfig();
  useEffect(() => { document.title = 'IRIS 5 · Story Bridge'; }, []);
  useEffect(() => { if (!['en', 'fr'].includes(lang)) setLanguage('en'); }, [lang, setLanguage]);
  const trial = config?.trial;
  return <div className="app iris-page iris-welcome">
    <SignedStoryHeader t={t} lang={lang} setLanguage={setLanguage}/>
    <main>
      <p className="eyebrow">{t('iris.prototype')}</p>
      <h1>{t('iris.start.title')}</h1>
      <p className="intro">{t('iris.start.intro')}</p>
      <div className="iris-choices">
        <section className="panel" aria-labelledby="iris-start-example">
          <h2 id="iris-start-example">{t('iris.start.example')}</h2>
          <p>{t('iris.start.exampleHelp')}</p>
          <a className="primary" href="/iris5/example">{t('iris.start.example')}</a>
        </section>
        <section className="panel" aria-labelledby="iris-start-own">
          <h2 id="iris-start-own">{t('iris.start.own')}</h2>
          <p>{t('iris.start.ownHelp')}</p>
          <a className="primary" href="/iris5">{t('iris.start.own')}</a>
        </section>
      </div>
      {trial && <section className="notice" aria-label={t('iris.trial.localOnly')}>
        <p>{t('iris.trial.retentionNotice')}</p>
        <p>{fill(t('iris.start.limits'), trial.limits)}</p>
        {!trial.analysis && <p>{t('iris.start.noKey')}</p>}
      </section>}
    </main>
    <footer>{t('iris.prototype')} · ASL · {trial ? t('iris.trial.localOnly') : t('iris.localOnly')}</footer>
  </div>;
}
