// The sentence for one notification, for the bell, push and email. t(key) gives the text in the
// reader's language. name is there only for a message, an answer or a checked translation by a person
// who agreed to show it. It never says who reacted: the server does not send that.
const clip = title => { const text = String(title || '').replace(/\s+/g, ' ').trim(); return text.length > 60 ? `${text.slice(0, 59).trimEnd()}…` : text; };

export function notificationText(t, { type, detail, count = 1, title = '', name = '' }) {
  const base = `notify.${type}${type === 'reaction' ? `.${detail}` : ''}`;
  const known = key => t(key) !== key;
  let key = known(`${base}.many`) ? `${base}.${count > 1 ? 'many' : 'one'}` : base;
  if (name && count === 1 && known(`${base}.named`)) key = `${base}.named`;
  if (!known(key)) key = 'notify.other';
  // In one pass, so a title or a name that contains "{count}" stays as it was written.
  const values = { count: () => String(count), name: () => name, story: () => clip(title) ? t('notify.quote').replace('{title}', () => clip(title)) : t('notify.yourStory') };
  return t(key).replace(/\{(count|name|story)\}/g, (_all, word) => values[word]());
}
