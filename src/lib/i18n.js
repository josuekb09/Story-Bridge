import { useEffect, useReducer } from 'react';
import en from '../locales/en.json';
import { findLanguage, pickUiLanguage } from './languages.js';
import { say, setWords } from './say.js';

// Existing helpers (used by story pages) — keep their behaviour.
export function translationOriginLabel(origin) {
  return say(origin === 'ai_approved' ? 'AI draft approved by the storyteller' : 'Written by the storyteller');
}

export function browserLanguage() {
  return (typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en').toLowerCase();
}

// Interface translation. English is bundled; other locales load on demand so a
// visitor on mobile data only downloads the language they chose.
const loaders = import.meta.glob(['../locales/*.json', '!../locales/en.json'], { import: 'default' });
const cache = { en };
// The long texts, for the languages that have them. They come after the names of the buttons, so the
// first screen does not wait for them.
const wordLoaders = import.meta.glob('../locales/words/*.json', { import: 'default' });
const words = {};
async function loadWords(code) {
  const loader = wordLoaders[`../locales/words/${code}.json`];
  if (!loader || words[code]) return;
  try { words[code] = await loader(); } catch { /* the page stays in English */ }
}
const STORAGE_KEY = 'story-bridge-ui-language';
const listeners = new Set();

function storedLanguage() {
  try { return localStorage.getItem(STORAGE_KEY) || ''; } catch { return ''; }
}

function initialLanguage() {
  const stored = storedLanguage();
  if (stored && findLanguage(stored)) return findLanguage(stored).code;
  const preferences = typeof navigator !== 'undefined' ? (navigator.languages?.length ? navigator.languages : [navigator.language]) : [];
  return pickUiLanguage(preferences);
}

let current = typeof window === 'undefined' ? 'en' : initialLanguage();
const firstWords = loadWords(current).then(() => { if (words[current]) { setWords(words[current]); listeners.forEach(listener => listener()); } });
export const wordsReady = () => firstWords;

async function load(code) {
  if (cache[code]) return cache[code];
  const loader = loaders[`../locales/${code}.json`];
  if (!loader) return en;
  try { cache[code] = await loader(); } catch { cache[code] = en; }
  return cache[code];
}

function applyDocumentLanguage(code) {
  if (typeof document === 'undefined') return;
  const language = findLanguage(code);
  document.documentElement.lang = code;
  document.documentElement.dir = language?.dir || 'ltr';
}

export async function setUiLanguage(code) {
  const language = findLanguage(code);
  if (!language || language.uiStatus === 'none') return;
  await Promise.all([load(language.code), loadWords(language.code)]);
  current = language.code;
  setWords(words[current]);
  try { localStorage.setItem(STORAGE_KEY, current); } catch { /* storage may be blocked */ }
  applyDocumentLanguage(current);
  listeners.forEach(listener => listener());
}

export function translate(code, key) {
  return cache[code]?.[key] ?? en[key] ?? key;
}

// React hook: returns { lang, t, setLanguage, status } and re-renders on change.
export function useUiLanguage() {
  const [, redraw] = useReducer(count => count + 1, 0), lang = current;
  useEffect(() => {
    listeners.add(redraw);
    if (!cache[current]) load(current).then(() => { applyDocumentLanguage(current); redraw(); });
    else applyDocumentLanguage(current);
    return () => listeners.delete(redraw);
  }, []);
  return {
    lang,
    t: key => translate(lang, key),
    setLanguage: setUiLanguage,
    status: findLanguage(lang)?.uiStatus || 'reviewed',
  };
}
