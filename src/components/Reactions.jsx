import { useEffect, useId, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { useUiLanguage } from '../lib/i18n.js';
import AppIcon from './AppIcon.jsx';
import '../styles/components/reactions.css';

const OTHERS = ['thanks', 'learned', 'my_culture'];
const HOLD_MS = 450, HOVER_MS = 350;

// The names, asked for when the list is opened. An anonymous reaction is only counted.
function People({ storyId, id, counts }) {
  const { t } = useUiLanguage(), [answer, setAnswer] = useState(null), total = Object.values(counts).join();
  useEffect(() => { let open = true; api(`/api/stories/${encodeURIComponent(storyId)}/reactions`).then(data => { if (open) setAnswer(data); }, () => { if (open) setAnswer({ failed: true }); }); return () => { open = false; }; }, [storyId, total]);
  const others = count => t(count === 1 ? 'reactions.othersOne' : 'reactions.others').replace('{count}', String(count));
  return <div className="reactions-people" id={id}>
    {!answer && <p role="status">{t('ui.loading')}</p>}
    {(answer?.failed || answer && !answer.available) && <p role="alert">{t('reactions.peopleFailed')}</p>}
    {answer?.available && <>
      <dl>{answer.kinds.map(item => <div key={item.kind}><dt><AppIcon name={item.kind}/> {t(`reactions.${item.kind}`)}</dt>
        <dd>{item.names.map((name, at) => <span key={at}>{at > 0 && ', '}<bdi>{name || t('messages.member')}</bdi></span>)}{item.others > 0 && <> {item.names.length ? others(item.others) : <span className="muted">{t('reactions.onlyAnonymous').replace('{count}', String(item.others))}</span>}</>}</dd></div>)}</dl>
      {answer.kinds.some(item => item.others) && <p className="muted">{t('reactions.anonymous')}</p>}
    </>}
  </div>;
}

// The bar under a story: Like, the other reactions in a small menu, and what is passed as children
// (comment, share, save). `reactions` comes from useReactions(); without it only the children show.
export default function Reactions({ storyId, reactions, signedIn, onSignIn, showWho = false, children = null }) {
  const { t } = useUiLanguage(), id = useId(), [people, setPeople] = useState(false), [menu, setMenu] = useState(false), [said, setSaid] = useState(''), [popped, setPopped] = useState(false);
  const row = useRef(null), timer = useRef(0), held = useRef(false), pressed = useRef(''), hovered = useRef(0);
  const item = reactions ? reactions.items[storyId] : null, error = reactions?.errors[storyId], notice = reactions?.notices[storyId];
  const counts = item?.counts || {}, total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  // Before the names exist there is no "like" either, and nothing to open.
  const named = Object.hasOwn(counts, 'like'), others = OTHERS.reduce((sum, kind) => sum + (counts[kind] || 0), 0);
  const button = kind => row.current?.querySelector(`[data-kind="${kind}"]`) || row.current?.querySelector('.reactions-open');
  // hovered: when the pointer opened the menu. The press that follows at once must not close it.
  const wait = (ms, run) => { clearTimeout(timer.current); timer.current = setTimeout(run, ms); };

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!menu) return undefined;
    const outside = event => { if (!row.current?.contains(event.target)) setMenu(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [menu]);
  // What a person just pressed is said once the number has changed.
  useEffect(() => { if (pressed.current && item) { setSaid(`${t(`reactions.${pressed.current}`)}: ${counts[pressed.current] || 0}`); pressed.current = ''; } }, [item]); // eslint-disable-line react-hooks/exhaustive-deps

  function press(kind) {
    if (!signedIn) { onSignIn(storyId); return; }
    pressed.current = kind; if (kind === 'like') setPopped(!item.mine.includes('like'));
    reactions.toggle(storyId, kind);
  }
  const closeMenu = () => { clearTimeout(timer.current); setMenu(false); row.current?.querySelector('.reactions-open')?.focus(); };
  const settle = yes => { const kind = notice.kind; setMenu(false); reactions.answer(storyId, yes); button(kind)?.focus(); };
  const mouse = run => event => { if (event.pointerType === 'mouse') run(); };

  const who = named && total > 0 && <button type="button" className="reactions-who" aria-expanded={people} aria-controls={people ? `${id}-people` : undefined} onClick={() => setPeople(value => !value)}>{t(total === 1 ? 'reactions.one' : 'reactions.many').replace('{count}', String(total))}</button>;
  const list = named && people && total > 0 && <People storyId={storyId} id={`${id}-people`} counts={counts}/>;
  return <div className="reactions-block">
    <div className="actionbar" ref={row}>
      {/* While loading, the buttons keep their place but are hidden from everyone, so nothing jumps. */}
      {item !== null && <div className="reactions" role="group" aria-label={t('reactions.label')} style={item ? undefined : { visibility: 'hidden' }}
        onPointerEnter={mouse(() => wait(HOVER_MS, () => setMenu(open => { if (!open) hovered.current = Date.now(); return true; })))} onPointerLeave={mouse(() => wait(HOVER_MS, () => setMenu(false)))}
        onKeyDown={event => { if (event.key === 'Escape' && menu) { event.stopPropagation(); closeMenu(); } }}
        onBlur={event => { if (menu && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setMenu(false); }}>
        {(named || !item) && <button type="button" data-kind="like" className={`action action-like${popped ? ' is-popped' : ''}`} aria-pressed={!!item?.mine.includes('like')} title={t('reactions.like')}
          onPointerDown={event => { held.current = false; if (event.pointerType !== 'mouse') wait(HOLD_MS, () => { held.current = true; setMenu(true); }); }}
          onPointerUp={event => { if (event.pointerType !== 'mouse') clearTimeout(timer.current); }} onPointerCancel={() => clearTimeout(timer.current)}
          onContextMenu={event => { if (held.current) event.preventDefault(); }}
          onClick={() => { if (held.current) { held.current = false; return; } press('like'); }}>
          <AppIcon name="like"/><span className="action-label">{t('reactions.like')}</span>{counts.like > 0 && <span className="reactions-count">{counts.like}</span>}
        </button>}
        <button type="button" className={`action reactions-open${OTHERS.some(kind => item?.mine.includes(kind)) ? ' is-mine' : ''}`} aria-expanded={menu} aria-controls={menu ? `${id}-menu` : undefined} title={t('ui.react')} onClick={() => { clearTimeout(timer.current); if (menu && Date.now() - hovered.current < 600) return; setMenu(value => !value); }}>
          <AppIcon name="react"/><span className="action-label">{t('ui.react')}</span>{others > 0 && <span className="reactions-count">{others}</span>}
        </button>
        {menu && item && <div className="reactions-menu" id={`${id}-menu`}>
          {OTHERS.map(kind => <button type="button" key={kind} data-kind={kind} aria-pressed={item.mine.includes(kind)} onClick={() => press(kind)}><AppIcon name={kind}/><span>{t(`reactions.${kind}`)}</span>{counts[kind] > 0 && <span className="reactions-count">{counts[kind]}</span>}</button>)}
          {!showWho && who}
          {!showWho && list}
        </div>}
      </div>}
      {children}
    </div>
    {notice && <div className="reactions-notice" role="group" aria-labelledby={`${id}-notice`} onKeyDown={event => { if (event.key === 'Escape') settle(false); }}>
      <p id={`${id}-notice`}><b>{t('reactions.noticeTitle')}</b></p>
      <p id={`${id}-text`}>{t(notice.name ? 'reactions.notice' : 'reactions.noticeMember').replace('{name}', () => notice.name)}</p>
      <div className="reactions-choices"><button type="button" className="primary" autoFocus aria-describedby={`${id}-notice ${id}-text`} onClick={() => settle(true)}>{t('reactions.noticeYes')}</button>
        <button type="button" className="secondary" onClick={() => settle(false)}>{t('reactions.noticeNo')}</button></div>
    </div>}
    {showWho && who}
    {showWho && list}
    {error && <p className="reactions-error" role="alert" dir="auto">{t(error)}</p>}
    <span className="visually-hidden" role="status">{said}</span>
  </div>;
}
