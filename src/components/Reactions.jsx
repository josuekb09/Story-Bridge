import { useEffect, useId, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { useUiLanguage } from '../lib/i18n.js';
import '../styles/components/reactions.css';

const KINDS = [['like', '❤️'], ['thanks', '🙏'], ['learned', '💡'], ['my_culture', '🤝']];

// The names, asked for when the list is opened. An anonymous reaction is only counted.
function People({ storyId, id, counts }) {
  const { t } = useUiLanguage(), [answer, setAnswer] = useState(null), total = Object.values(counts).join();
  useEffect(() => { let open = true; api(`/api/stories/${encodeURIComponent(storyId)}/reactions`).then(data => { if (open) setAnswer(data); }, () => { if (open) setAnswer({ failed: true }); }); return () => { open = false; }; }, [storyId, total]);
  const others = count => t(count === 1 ? 'reactions.othersOne' : 'reactions.others').replace('{count}', String(count));
  return <div className="reactions-people" id={id}>
    {!answer && <p role="status">{t('reactions.loading')}</p>}
    {(answer?.failed || answer && !answer.available) && <p role="alert">{t('reactions.peopleFailed')}</p>}
    {answer?.available && <>
      <dl>{answer.kinds.map(item => <div key={item.kind}><dt><span aria-hidden="true">{KINDS.find(([kind]) => kind === item.kind)?.[1]}</span> {t(`reactions.${item.kind}`)}</dt>
        <dd>{item.names.map((name, at) => <span key={at}>{at > 0 && ', '}<bdi>{name || t('messages.member')}</bdi></span>)}{item.others > 0 && <> {item.names.length ? others(item.others) : <span className="muted">{t('reactions.onlyAnonymous').replace('{count}', String(item.others))}</span>}</>}</dd></div>)}</dl>
      {answer.kinds.some(item => item.others) && <p className="muted">{t('reactions.anonymous')}</p>}
    </>}
  </div>;
}

// The buttons under a story. `reactions` comes from useReactions().
export default function Reactions({ storyId, reactions, signedIn, onSignIn }) {
  const { t } = useUiLanguage(), id = useId(), [open, setOpen] = useState(false), row = useRef(null);
  const item = reactions.items[storyId], error = reactions.errors[storyId], notice = reactions.notices[storyId];
  if (item === null) return null;
  const counts = item?.counts || {}, total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  // Before the names exist there is no "like" either, and nothing to open.
  const named = Object.hasOwn(counts, 'like');
  const close = kind => row.current?.querySelector(`[data-kind="${kind}"]`)?.focus();
  // While loading, the row keeps its place but is hidden from everyone, so the page does not jump.
  return <div className="reactions-block" style={item ? undefined : { visibility: 'hidden' }}>
    <div className="reactions" role="group" aria-label={t('reactions.label')} ref={row}>
      {KINDS.filter(([kind]) => kind !== 'like' || named || !item).map(([kind, icon]) => <button type="button" key={kind} data-kind={kind} className={kind === 'like' ? 'is-main' : undefined} aria-pressed={!!item?.mine.includes(kind)} onClick={() => signedIn ? reactions.toggle(storyId, kind) : onSignIn(storyId)}>
        <span aria-hidden="true">{icon}</span> {t(`reactions.${kind}`)}{counts[kind] > 0 && <> <span className="reactions-count">{counts[kind]}</span></>}
      </button>)}
    </div>
    {notice && <div className="reactions-notice" role="group" aria-labelledby={`${id}-notice`} onKeyDown={event => { if (event.key === 'Escape') { reactions.answer(storyId, false); close(notice.kind); } }}>
      <p id={`${id}-notice`}><b>{t('reactions.noticeTitle')}</b></p>
      <p id={`${id}-text`}>{t(notice.name ? 'reactions.notice' : 'reactions.noticeMember').replace('{name}', () => notice.name)}</p>
      <div className="reactions-choices"><button type="button" className="primary" autoFocus aria-describedby={`${id}-notice ${id}-text`} onClick={() => { reactions.answer(storyId, true); close(notice.kind); }}>{t('reactions.noticeYes')}</button>
        <button type="button" className="secondary" onClick={() => { reactions.answer(storyId, false); close(notice.kind); }}>{t('reactions.noticeNo')}</button></div>
    </div>}
    {named && total > 0 && <button type="button" className="reactions-who" aria-expanded={open} aria-controls={open ? `${id}-people` : undefined} onClick={() => setOpen(value => !value)}>{t(total === 1 ? 'reactions.one' : 'reactions.many').replace('{count}', String(total))}</button>}
    {named && open && total > 0 && <People storyId={storyId} id={`${id}-people`} counts={counts}/>}
    {error && <p className="reactions-error" role="alert" dir="auto">{t(error)}</p>}
  </div>;
}
