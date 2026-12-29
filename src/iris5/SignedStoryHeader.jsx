import { Wordmark } from '../Brand.jsx';

export default function SignedStoryHeader({ t, lang, setLanguage }) {
  return <header><a className="header-link" href="/iris5/start" aria-label="Story Bridge · IRIS 5"><Wordmark light/></a><span>IRIS 5 · ASL</span><label className="iris-language">{t('iris.language')}<select aria-label={t('iris.language')} value={lang === 'fr' ? 'fr' : 'en'} onChange={event => setLanguage(event.target.value)}><option value="en">English</option><option value="fr">Français</option></select></label></header>;
}
