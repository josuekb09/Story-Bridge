// The long texts of the site (pages, explanations, error messages) are written once, in English, where
// they are used: say('Delete this story for good?'). A reader who chose French or Swahili gets the
// sentence from src/locales/words/fr.json or sw.json, where the English sentence is the key, so both
// can be read side by side. A sentence that is not in the file is shown in English.
// Short names of buttons and menus are in src/locales/*.json instead, for all twenty languages.
let words = {};
export function setWords(value) { words = value || {}; }

// say('Accept and trust for {language}', { language }) fills in the names between braces.
export function say(text, values) {
  const found = typeof text === 'string' && Object.hasOwn(words, text) ? words[text] : text;
  return values ? found.replace(/\{(\w+)\}/g, (all, name) => (name in values ? String(values[name]) : all)) : found;
}

// The same for every sentence inside a record. What has no translation (an id, an address, a name) stays as it is.
export function sayAll(value) {
  if (typeof value === 'string') return say(value);
  if (Array.isArray(value)) return value.map(sayAll);
  return value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, sayAll(item)])) : value;
}
