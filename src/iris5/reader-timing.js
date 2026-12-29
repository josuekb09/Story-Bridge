export function activePassage(passages, seconds) {
  return passages.findIndex(part => seconds >= part.start && seconds < part.end);
}
const timestamp = seconds => new Date(Math.round(seconds * 1000)).toISOString().slice(11, 23);
const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replace(/\r?\n/g, ' ');
export function captionsVtt(passages) {
  return `WEBVTT\n\n${passages.map((part, index) => `${index + 1}\n${timestamp(part.start)} --> ${timestamp(part.end)}\n${escape(part.text)}\n`).join('\n')}`;
}
// One way to write a time, for the storyteller and the reader alike: 0:00.30 – 0:01.87.
export const clock = value => `${Math.floor(value / 60)}:${(value % 60).toFixed(2).padStart(5, '0')}`;
// A passage shorter than half a second that holds more than 3 words is doubtful: shown to the storyteller to check, never removed.
export const doubtful = part => part.end - part.start < .5 && String(part.text).trim().split(/\s+/).filter(Boolean).length > 3;
