import { useUiLanguage } from '../lib/i18n.js';
import '../styles/components/reactions.css';

const KINDS = [['thanks', '🙏'], ['learned', '💡'], ['my_culture', '🤝']];

// Three buttons under a story. `reactions` comes from useReactions().
export default function Reactions({ storyId, reactions, signedIn, onSignIn }) {
  const { t } = useUiLanguage();
  const item = reactions.items[storyId], error = reactions.errors[storyId];
  if (item === null) return null;
  // While loading, the row keeps its place but is hidden from everyone, so the page does not jump.
  return <div className="reactions-block" style={item ? undefined : { visibility: 'hidden' }}>
    <div className="reactions" role="group" aria-label={t('reactions.label')}>
      {KINDS.map(([kind, icon]) => <button type="button" key={kind} aria-pressed={!!item?.mine.includes(kind)} onClick={() => signedIn ? reactions.toggle(storyId, kind) : onSignIn(storyId)}>
        <span aria-hidden="true">{icon}</span> {t(`reactions.${kind}`)}{item?.counts[kind] > 0 && <> <span className="reactions-count">{item.counts[kind]}</span></>}
      </button>)}
    </div>
    {error && <p className="reactions-error" role="alert" dir="auto">{t(error)}</p>}
  </div>;
}
