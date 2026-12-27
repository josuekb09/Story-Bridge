import { useEffect, useId, useRef, useState } from 'react';
import { authorName } from '../lib/author-avatar.js';
import { useUiLanguage } from '../lib/i18n.js';
import { drawStory, sentencesOf } from '../lib/story-image.js';
import '../styles/components/share-image.css';

const short = text => text.length > 70 ? `${text.slice(0, 69).trimEnd()}…` : text;

// A picture of a public story, made on this device. twin: the match of a bridge, for a picture of
// two stories. Only what the page already shows is used: public words and names.
export default function ShareImage({ story, title, twin = null, onClose }) {
  const { t } = useUiLanguage();
  const id = useId(), heading = useRef(null), blob = useRef(null);
  const lines = sentencesOf(story.text), words = (story.keeps || []).filter(keep => keep.note);
  const [format, setFormat] = useState('portrait'), [line, setLine] = useState(0), [word, setWord] = useState(0);
  const [url, setUrl] = useState(''), [message, setMessage] = useState('');
  const address = `${window.location.host}/stories/${story.id}`, link = `${window.location.origin}/stories/${encodeURIComponent(story.id)}`;
  const byline = item => `${authorName(item)}${item.originalLanguage ? ` · ${item.originalLanguage}` : ''}`;
  const keep = words[word];
  const blocks = twin ? [{ kind: 'title', text: t('card.twinTitle') }, { kind: 'quote', text: twin.quoteFrom }, { kind: 'byline', text: byline(story) }, { kind: 'quote', text: twin.quoteTo }, { kind: 'byline', text: byline(twin) }, { kind: 'address', text: address }]
    : [{ kind: 'title', text: title }, { kind: 'quote', text: lines[line] || '' }, ...(keep ? [{ kind: 'word', text: keep.term }, { kind: 'note', text: keep.note }] : []), { kind: 'byline', text: byline(story) }, { kind: 'address', text: address }];
  const key = JSON.stringify([format, blocks]);

  useEffect(() => { heading.current?.focus(); }, []);
  useEffect(() => {
    let open = true, made = '';
    (async () => {
      const canvas = document.createElement('canvas');
      await drawStory(canvas, format, blocks);
      const file = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!open || !file) return;
      blob.current = file; made = URL.createObjectURL(file); setUrl(made);
    })().catch(() => { if (open) setMessage('card.failed'); });
    return () => { open = false; if (made) URL.revokeObjectURL(made); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const name = `story-bridge-${twin ? 'twin-' : ''}${format}.png`;
  async function share() {
    setMessage('');
    const files = [new File([blob.current], name, { type: 'image/png' })];
    try {
      if (navigator.canShare?.({ files })) { await navigator.share({ files, title, text: `${title} — ${link}` }); return; }
    } catch (error) { if (error?.name === 'AbortError') return; }
    // No share sheet for files here: save the picture and copy the link instead.
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = name; anchor.click();
    setMessage(await navigator.clipboard?.writeText(link).then(() => true, () => false) ? 'card.savedCopied' : 'card.saved');
  }
  async function copy() { setMessage(await navigator.clipboard?.writeText(link).then(() => true, () => false) ? 'card.copied' : 'card.copyFailed'); }

  return <section className="panel share-image" aria-labelledby={`${id}-title`} onKeyDown={event => { if (event.key === 'Escape') onClose(); }}>
    <h2 id={`${id}-title`} ref={heading} tabIndex={-1}>{t(twin ? 'card.twin' : 'card.title')}</h2>
    <fieldset className="share-image-format"><legend>{t('card.format')}</legend>{['portrait', 'square'].map(value => <label key={value}><input type="radio" name={`${id}-format`} checked={format === value} onChange={() => setFormat(value)}/><span>{t(`card.${value}`)}</span></label>)}</fieldset>
    {!twin && lines.length > 1 && <label className="share-image-field">{t('card.line')}<select value={line} onChange={event => setLine(Number(event.target.value))}>{lines.map((text, index) => <option key={text} value={index}>{short(text)}</option>)}</select></label>}
    {!twin && words.length > 0 && <label className="share-image-field">{t('card.word')}<select value={word} onChange={event => setWord(Number(event.target.value))}>{words.map((item, index) => <option key={item.term} value={index}>{item.term}</option>)}<option value={-1}>{t('card.noWord')}</option></select></label>}
    <div className={`share-image-preview is-${format}`} aria-busy={!url}>{url && <img src={url} alt={blocks.map(block => block.text).filter(Boolean).join('. ')}/>}</div>
    <div className="actions"><button type="button" className="primary" disabled={!url} onClick={share}>{t('card.share')}</button><a className="secondary share-image-link" href={url || undefined} download={name} aria-disabled={!url}>{t('card.download')}</a><button type="button" className="secondary" onClick={copy}>{t('card.copy')}</button><button type="button" className="secondary" onClick={onClose}>{t('card.close')}</button></div>
    <p className="muted" role="status">{message ? t(message) : ''}</p>
  </section>;
}
