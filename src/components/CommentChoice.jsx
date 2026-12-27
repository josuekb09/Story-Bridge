import { useUiLanguage } from '../lib/i18n.js';
import '../styles/components/messages.css';

export const COMMENT_MODES = ['open', 'approve', 'off'];

// Who may comment on one story: asked when it is published, and changed later under the story.
export default function CommentChoice({ name, legend, value, onChange, disabled = false }) {
  const { t } = useUiLanguage();
  return <fieldset className="comment-choice" disabled={disabled}><legend>{legend}</legend>{COMMENT_MODES.map(mode => <label className="check" key={mode}><input type="radio" name={name} value={mode} checked={value === mode} onChange={() => onChange(mode)}/><span><b>{t(`messages.mode.${mode}`)}</b><small>{t(`messages.mode.${mode}Help`)}</small></span></label>)}</fieldset>;
}
