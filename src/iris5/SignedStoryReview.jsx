import { useEffect, useRef } from 'react';
import { clock, doubtful } from './reader-timing.js';
export default function SignedStoryReview({ t, draft, segments, change, dirty, busy, save, approve, seek }) {
  const heading = useRef(null);
  useEffect(() => { heading.current?.focus(); }, [draft.id]);
  function update(next, focusIndex) {
    change(next);
    if (focusIndex !== undefined) requestAnimationFrame(() => (document.getElementById(`iris-passage-${focusIndex}`) || heading.current)?.focus());
  }
  return <section className="form iris-editor" aria-labelledby="iris-correct-heading">
    <h2 id="iris-correct-heading" ref={heading} tabIndex={-1}>{t('iris.correct')}</h2>
    <p>{t('iris.authorDecides')}</p>
    <p className="notice" role="status">{draft.publication ? t('iris.reader.shared') : draft.approvedAt && !dirty ? t('iris.approved') : t('iris.needsApproval')}</p>
    {draft.publication && <p>{t('iris.reader.editWithdraw')}</p>}
    {segments.map((part, index) => <fieldset key={part.key} className="iris-passage" disabled={busy || Boolean(draft.publication)}>
      <legend>{t('iris.passage')} {index + 1}</legend>
      <button type="button" className="text-button" onClick={() => seek(part.start)} aria-label={`${t('iris.playAt')} ${clock(part.start)}`}>{clock(part.start)} – {clock(part.end)}</button>
      {doubtful(part) && <p className="iris-flag" data-testid="iris-doubtful">{t('iris.flagShort')}</p>}
      <label htmlFor={`iris-passage-${index}`}>{t('iris.yourText')} {index + 1}</label>
      <textarea id={`iris-passage-${index}`} lang="en" rows={3} maxLength={12000} value={part.text} onChange={event => update(segments.map((item, at) => at === index ? { ...item, text: event.target.value } : item))}/>
      <div className="actions"><button type="button" className="secondary" disabled={index === segments.length - 1} onClick={() => { const next = [...segments], right = next[index + 1]; next.splice(index, 2, { ...part, sourceKeys: [...part.sourceKeys, ...right.sourceKeys], end: right.end, text: `${part.text.trim()} ${right.text.trim()}`.trim() }); update(next, index); }}>{t('iris.merge')}</button><button type="button" className="danger" onClick={() => update(segments.filter((_, at) => at !== index), Math.max(0, index - 1))}>{t('iris.removePassage')}</button></div>
    </fieldset>)}
    {!segments.length && <p>{t('iris.noPassages')}</p>}
    <div className="actions"><button type="button" className="secondary" disabled={busy || !dirty} onClick={save}>{t('iris.save')}</button><button type="button" className="primary" disabled={busy || !segments.length || segments.some(part => !part.text.trim()) || Boolean(draft.approvedAt && !dirty)} onClick={approve}>{t('iris.approve')}</button></div>
    <p role="status">{dirty ? t('iris.unsaved') : t('iris.saved')}</p>
    <details><summary>{t('iris.machineProposal')}</summary><p>{t('iris.machineKept')}</p><ol lang="en">{draft.machine.map(part => <li key={part.key}><button type="button" className="link-button" onClick={() => seek(part.start)}>{clock(part.start)} – {clock(part.end)}</button><p>{part.text}</p></li>)}</ol></details>
  </section>;
}
