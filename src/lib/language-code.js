// Maps a story's language label ("English", "isiZulu", "Tshiluba", "fr") to a code, or '' when
// we do not know it. Used by the browser and the server.
import { LANGUAGES } from './languages.js';

const bare = value => value.replace(/^isi|^si|^chi|^se/, '');

export function languageCode(label) {
  const value = String(label || '').trim().toLowerCase();
  if (!value) return '';
  return LANGUAGES.find(language => language.code === value || language.name.toLowerCase() === value || language.nativeName.toLowerCase() === value || bare(language.name.toLowerCase()) === bare(value))?.code || '';
}
