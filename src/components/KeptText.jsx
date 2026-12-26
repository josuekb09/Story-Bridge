// Shows a text with the author's kept words as buttons. Everything is a React text node: nothing
// from a story, a note or a model is ever read as HTML.
import { useEffect, useId, useRef, useState } from 'react';
import { findTerm, nfc } from '../lib/keeps.js';
import { useUiLanguage } from '../lib/i18n.js';
import '../styles/components/keeps.css';

// Splits a text into plain strings and { term, text } pieces. The longest word wins an overlap.
export function splitKept(text, terms) {
  const value = nfc(text), hits = [];
  for (const term of [...terms].sort((a, b) => b.length - a.length)) {
    for (const [start, end] of findTerm(value, term)) if (!hits.some(hit => start < hit.end && end > hit.start)) hits.push({ start, end, term });
  }
  const pieces = []; let at = 0;
  for (const { start, end, term } of hits.sort((a, b) => a.start - b.start)) {
    if (start > at) pieces.push(value.slice(at, start));
    pieces.push({ term, text: value.slice(start, end) });
    at = end;
  }
  if (at < value.length) pieces.push(value.slice(at));
  return pieces;
}

// keeps: [{ term, note, original }]. note is what the reader sees; original is set when note is a
// machine translation of the author's explanation, so both can be shown. Pass dir for a
// translation: "auto" would read a text that opens with a kept Latin word as left to right.
export default function KeptText({ text, keeps = [], author = '', className = '', dir = 'auto' }) {
  const { t, lang } = useUiLanguage();
  const [open, setOpen] = useState(-1);
  const root = useRef(null), id = useId();
  useEffect(() => { setOpen(-1); }, [text]);
  useEffect(() => {
    if (open < 0) return undefined;
    const outside = event => { if (!event.target.closest?.('.kept-word, .kept-note') || !root.current?.contains(event.target)) setOpen(-1); };
    const escape = event => { if (event.key === 'Escape') { root.current?.querySelector('.kept-word[aria-expanded="true"]')?.focus(); setOpen(-1); } };
    document.addEventListener('pointerdown', outside); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);
  const by = new Map(keeps.map(keep => [keep.term, keep]));
  // The note is in the reader's interface language around the author's words, so it sets its own direction.
  const uiDirection = lang === 'ar' ? 'rtl' : 'ltr';
  return <p className={className} dir={dir} ref={root}>{splitKept(text, keeps.map(keep => keep.term)).map((piece, index) => {
    if (typeof piece === 'string') return piece;
    const keep = by.get(piece.term), shown = open === index;
    const translated = keep.note && keep.original && keep.note !== keep.original;
    return <span key={index}>
      <button type="button" className="kept-word" translate="no" aria-expanded={shown} aria-controls={shown ? `${id}-${index}` : undefined} onClick={() => setOpen(shown ? -1 : index)}>{piece.text}</button>
      {shown && <span className="kept-note" id={`${id}-${index}`} role="note" dir={uiDirection}>
        {keep.note || keep.original ? <>
          <span className="kept-note-text" dir="auto">{keep.note || keep.original}</span>
          {translated && <span className="kept-note-text" dir="auto">{t('nebius.read.authorWrote')} {keep.original}</span>}
          <span className="kept-note-by">{t('nebius.read.explainedBy').replace('{name}', () => author)}{translated && ` ${t('nebius.read.noteTranslated')}`}</span>
        </> : <span>{t('nebius.read.keptNoNote')}</span>}
      </span>}
    </span>;
  })}</p>;
}

// "5 of 5 words kept.", and each word the translation changed. A failure is never hidden.
export function KeptCount({ kept = [] }) {
  const { t } = useUiLanguage();
  if (!kept.length) return null;
  return <div className="kept-count">
    <p dir="auto">{t('nebius.read.count').replace('{kept}', kept.filter(item => item.ok).length).replace('{total}', kept.length)}</p>
    {kept.filter(item => !item.ok).map(item => <p key={item.term} className="kept-lost" dir="auto">{t('nebius.read.changed')} <b translate="no" dir="auto">{item.term}</b></p>)}
  </div>;
}
