// The rules for a short message, once, for the browser and the server.
export const MAX_MESSAGE = 300;
const LINK = /https?:|www\.|\/\/|@[\p{L}\d-]+\.\p{L}|[\p{L}\d-]+\.(com|org|net|info|biz|io|co|app|dev|me|ly|gg|tv|xyz|site|shop|online|link|africa|za|ng|ke|gh|cd|fr|uk|ru)(?![\p{L}\d-])/iu;

// One line of text. Characters that are invisible or change the direction of other text are removed;
// joiners stay, because emoji and several scripts need them.
export const cleanMessage = value => String(value ?? '').normalize('NFC').replace(/\s+/gu, ' ').replace(/[\p{Cc}\u202A-\u202E\u2066-\u2069\uFEFF]/gu, '').trim();
export const messageLength = text => Array.from(text).length;
// '' when it can be sent, else what is wrong: 'empty', 'long' or 'link'.
export function messageProblem(text) {
  if (!/[\p{L}\p{N}\p{S}]/u.test(text)) return 'empty';
  if (messageLength(text) > MAX_MESSAGE) return 'long';
  return LINK.test(text) ? 'link' : '';
}
