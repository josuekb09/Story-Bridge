// How far each target language can be trusted for machine translation by Nebius.
//   checked      a fluent speaker rated the bench results and found them usable
//   experimental offered, and labelled as not yet rated
//   off          not offered; the reader gets a link that opens Google Translate in a new tab
// Nobody has rated any language yet, so everything is experimental. Change a line only after
// speakers have filled in the bench rating sheets (docs/nebius/nebius-spec.md, section 9).
import { LANGUAGES } from './languages.js';

const RATED = {}; // for example: { fr: 'checked', xx: 'off' }

export const nebiusStatus = code => RATED[code] || 'experimental';
export const nebiusOffers = code => LANGUAGES.some(language => language.code === code) && nebiusStatus(code) !== 'off';
export const NEBIUS_LANGUAGES = LANGUAGES.filter(language => nebiusOffers(language.code)).map(({ code, name, nativeName, dir }) => ({ code, name, nativeName, dir: dir || 'ltr', status: nebiusStatus(code) }));
