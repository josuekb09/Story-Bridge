export function activePassage(passages, seconds) {
  return passages.findIndex(part => seconds >= part.start && seconds < part.end);
}
const timestamp = seconds => new Date(Math.round(seconds * 1000)).toISOString().slice(11, 23);
const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replace(/\r?\n/g, ' ');
export function captionsVtt(passages) {
  return `WEBVTT\n\n${passages.map((part, index) => `${index + 1}\n${timestamp(part.start)} --> ${timestamp(part.end)}\n${escape(part.text)}\n`).join('\n')}`;
}
