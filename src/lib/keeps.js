// Kept words: words the author asked to leave unchanged in every translation.
// The rules live here once, for the browser and the server.

export const KEEP_KINDS = ['name', 'place', 'food', 'object', 'ritual', 'title', 'greeting', 'other'];
export const MAX_KEEPS = 20;
export const MAX_TERM_CHARS = 80;
export const MAX_NOTE_CHARS = 280;

export const nfc = value => String(value ?? '').normalize('NFC');
export const cleanTerm = value => nfc(value).replace(/\s+/g, ' ').trim();

// The author's own text must contain the word exactly, including capitals and accents.
export const inText = (text, term) => !!term && nfc(text).includes(nfc(term));

// Same length in, same length out, so a position found here is a position in the text.
// Capitals are ignored, and curly and straight apostrophes count as the same letter.
export function fold(value) {
  return Array.from(nfc(value), char => {
    if ('’‘ʼ`´'.includes(char)) return "'";
    const lower = char.toLowerCase();
    return lower.length === char.length ? lower : char;
  }).join('');
}

const WORD = /[\p{L}\p{N}\p{M}]/u;
const before = (text, index) => index > 0 ? Array.from(text.slice(Math.max(0, index - 2), index)).at(-1) : '';
const after = (text, index) => index < text.length ? Array.from(text.slice(index, index + 2))[0] : '';

// Every place a kept word appears in a text, as [start, end]. A longer word may carry the term
// ("ilobola" keeps "lobola"), because many African languages add to the front of a noun. A term
// of three letters or fewer must stand alone, or "Ra" would be found inside "brave".
export function findTerm(text, term) {
  const haystack = fold(text), needle = fold(cleanTerm(term)), found = [];
  if (!needle) return found;
  const alone = Array.from(needle).length <= 3;
  for (let at = haystack.indexOf(needle); at >= 0; at = haystack.indexOf(needle, at + needle.length)) {
    const end = at + needle.length;
    if (alone && (WORD.test(before(haystack, at)) || WORD.test(after(haystack, end)))) continue;
    found.push([at, end]);
  }
  return found;
}

// Which kept words survived. Checked in code, never by asking a model.
export const checkKept = (translation, terms) => terms.map(term => ({ term, ok: findTerm(translation, term).length > 0 }));

// Keeps that still belong to a text: when the author removes a word, its keep goes too.
export const keepsInText = (text, keeps) => (keeps || []).filter(keep => inText(text, keep?.term));

// Checks a list sent by a browser. Returns { keeps } or { error }.
export function validateKeeps(value, text) {
  if (!Array.isArray(value)) return { error: 'The words to keep could not be read.' };
  if (value.length > MAX_KEEPS) return { error: `Keep up to ${MAX_KEEPS} words.` };
  const keeps = [], seen = new Set();
  for (const item of value) {
    if (!item || typeof item !== 'object' || typeof item.term !== 'string' || (item.note !== undefined && typeof item.note !== 'string')) return { error: 'The words to keep could not be read.' };
    const term = cleanTerm(item.term), note = nfc(item.note ?? '').trim();
    if (!term || term.length > MAX_TERM_CHARS) return { error: `Each word to keep can be up to ${MAX_TERM_CHARS} characters.` };
    if (note.length > MAX_NOTE_CHARS) return { error: `Each explanation can be up to ${MAX_NOTE_CHARS} characters.` };
    if (seen.has(term)) continue;
    seen.add(term);
    keeps.push({ term, kind: KEEP_KINDS.includes(item.kind) ? item.kind : 'other', note });
  }
  return { keeps: keepsInText(text, keeps) };
}
