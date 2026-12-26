import { useEffect, useState } from 'react';
import { OfferToCheck } from '../components/CheckTranslation.jsx';
import { rememberReadLanguage } from '../components/ReadInMyLanguage.jsx';
import { api } from '../lib/api.js';
import { useUiLanguage } from '../lib/i18n.js';
import { findLanguage, LANGUAGES } from '../lib/languages.js';
import { useChecker } from '../lib/use-checker.js';

// Public stories that no speaker has checked yet, for one language.
export default function CheckersPage({ signedIn, onSignIn, onOpenStory, onEditProfile }) {
  const { t, lang } = useUiLanguage(), checker = useChecker(signedIn);
  const [chosen, setChosen] = useState(''), [data, setData] = useState(null);
  const code = chosen || checker.languages.find(item => item !== 'en') || checker.languages[0] || lang, language = findLanguage(code) || findLanguage('en');
  useEffect(() => { let open = true; setData(null); api(`/api/checkers/needed?language=${encodeURIComponent(language.code)}`).then(value => { if (open) setData(value); }, () => { if (open) setData({ available: false, stories: [] }); }); return () => { open = false; }; }, [language.code]);
  const open = (event, story) => { rememberReadLanguage(language.code); if (event.metaKey || event.ctrlKey || event.shiftKey) return; event.preventDefault(); onOpenStory(story); };
  return <main className="checkers-page">
    <h1>{t('check.pageTitle')}</h1>
    <p className="intro">{t('check.pageIntro')}</p>
    {signedIn ? <OfferToCheck checker={checker} onEditProfile={onEditProfile}/> : <button type="button" className="secondary" onClick={onSignIn}>{t('check.signIn')}</button>}
    <label className="checkers-language">{t('check.language')}<select translate="no" value={language.code} onChange={event => setChosen(event.target.value)}>{LANGUAGES.map(item => <option key={item.code} value={item.code}>{item.nativeName}{item.nativeName === item.name ? '' : ` (${item.name})`}</option>)}</select></label>
    {!data ? <p role="status">…</p> : !data.available ? <p role="status">{t('check.unavailable')}</p> : !data.stories.length ? <p role="status">{t('check.nothing')}</p> : <>
      <p role="status">{t('check.total').replace('{count}', String(data.total))}</p>
      <ul className="checkers-list">{data.stories.map(story => <li key={story.id}><a href={`/stories/${encodeURIComponent(story.id)}`} dir="auto" onClick={event => open(event, story)}>{story.title || t('answer.untitled')}</a><small>{story.originalLanguage} · {t('check.letters').replace('{count}', String(story.length))}</small></li>)}</ul></>}
  </main>;
}
