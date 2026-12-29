import { uiLanguage } from '../lib/i18n.js';
import './loading.css';
// Shown while the page's code, its settings or its language are still on the way: no English, no "local version".
const OPENING = { en: 'Opening the story. This can take a few seconds.', fr: 'Ouverture de l’histoire. Cela peut prendre quelques secondes.' };
export default function Loading({ reading = false }) {
  const lang = uiLanguage() === 'fr' ? 'fr' : 'en';
  return <main className="iris-loading" aria-busy="true" lang={lang}>
    <span className="iris-spinner" aria-hidden="true"/>
    {reading ? <p role="status">{OPENING[lang]}</p> : <p role="status" className="iris-visually-hidden">…</p>}
  </main>;
}
