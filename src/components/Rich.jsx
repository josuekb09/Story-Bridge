import { say } from '../lib/say.js';

const MARK = /(\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\))/;

// A sentence with **bold words** and [links](/address), in the language of the reader.
// `newTab` keeps a form open while the person reads the page behind the link.
export default function Rich({ text, values, newTab = false }) {
  return say(text, values).split(MARK).map((part, index) => {
    if (part.startsWith('**')) return <b key={index}>{part.slice(2, -2)}</b>;
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (!link) return part;
    return <a key={index} href={link[2]} {...(newTab || link[2].startsWith('https:') ? { target: '_blank', rel: 'noreferrer' } : {})}>{link[1]}</a>;
  });
}
