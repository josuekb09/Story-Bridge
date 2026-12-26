// The sentence for one notification, for the bell, push and email. t(key) gives the text in the
// reader's language. It never contains who reacted: the server does not send that.
const clip = title => { const text = String(title || '').replace(/\s+/g, ' ').trim(); return text.length > 60 ? `${text.slice(0, 59).trimEnd()}…` : text; };

export function notificationText(t, { type, detail, count = 1, title = '' }) {
  const base = `notify.${type}${type === 'reaction' ? `.${detail}` : ''}`;
  const known = key => t(key) !== key;
  let key = known(`${base}.many`) ? `${base}.${count > 1 ? 'many' : 'one'}` : base;
  if (!known(key)) key = 'notify.other';
  return t(key).replace('{count}', String(count)).replace('{story}', () => clip(title) ? t('notify.quote').replace('{title}', () => clip(title)) : t('notify.yourStory'));
}
