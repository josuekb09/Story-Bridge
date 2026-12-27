// Notifications: a bell in the app, web push, and email. Three rules hold everywhere:
// 1. actor_id is used to count people and never leaves the server. A name is given only where the
//    person was told it would be shown (comments, answers, checked translations, and reactions made
//    after 202701110006_named_reactions.sql): see NAMED and createNames. A reaction made before that
//    stays anonymous for ever.
// 2. Only stories that a signed-out visitor can open are named. This is checked again when a
//    message is sent, because a story can become private in between.
// 3. A person gets at most one push and one email a day, never at night, and nothing they have
//    already read. The day is claimed in the database before sending: after a crash or a restart a
//    message can be lost, but never sent twice.
import crypto from 'node:crypto';
import * as webpush from 'web-push';
import en from '../src/locales/en.json' with { type: 'json' };
import fr from '../src/locales/fr.json' with { type: 'json' };
import { notificationText } from '../src/lib/notification-text.js';
import { cleanMessage, messageProblem } from '../src/lib/message-text.js';
import { createAdminEmail, sendEmail } from './admin-notify.js';
import { SITE_ORIGIN } from './seo.js';
import { isNotMigrated } from './tables.js';

const MINUTE = 60_000, DAY = 24 * 60 * MINUTE;
export const WAIT_MS = 10 * MINUTE;          // reactions that arrive together become one message
const TOO_OLD_MS = 3 * DAY;                  // older news is only shown in the bell
const KEEP_MS = 90 * DAY;                    // then the notification is deleted
export const MAX_EMAILS_PER_DAY = 40;
const MAX_DEVICES = 10;
const QUIET_FROM = 21, QUIET_UNTIL = 7;      // hours in Africa/Johannesburg

const locales = { en, fr };
const translator = lang => key => locales[lang]?.[key] ?? en[key] ?? key;
const langOf = value => Object.hasOwn(locales, value) ? value : 'en';

// The clock in South Africa. There is no daylight saving time.
export function johannesburg(now) {
  const local = new Date(now + 2 * 60 * MINUTE).toISOString();
  return { day: local.slice(0, 10), hour: Number(local.slice(11, 13)) };
}
export const isQuiet = now => { const { hour } = johannesburg(now); return hour >= QUIET_FROM || hour < QUIET_UNTIL; };

// Push messages are posted to an address the browser gives. Only the browsers' own services are
// accepted, so nobody can make this server call another address.
const PUSH_HOSTS = /^(fcm\.googleapis\.com|(.+\.)?push\.services\.mozilla\.com|(.+\.)?push\.apple\.com|(.+\.)?notify\.windows\.com)$/;
export function validSubscription(value) {
  const endpoint = value?.endpoint, p256dh = value?.keys?.p256dh, auth = value?.keys?.auth;
  if (![endpoint, p256dh, auth].every(item => typeof item === 'string') || endpoint.length > 1000) return null;
  if (!/^[\w-]{20,200}=*$/.test(p256dh) || !/^[\w-]{10,100}=*$/.test(auth)) return null;
  try { const url = new URL(endpoint); if (url.protocol !== 'https:' || url.port || url.username || !PUSH_HOSTS.test(url.hostname)) return null; } catch { return null; }
  return { endpoint, p256dh, auth };
}

// Why phone notifications are off, or '' when they can be used. A key that is only half copied is
// found here, at start, and not when the first message fails.
export function pushProblem(env) {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim(), privateKey = env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey && !privateKey) return 'VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are not set';
  if (!publicKey || !privateKey) return `${publicKey ? 'VAPID_PRIVATE_KEY' : 'VAPID_PUBLIC_KEY'} is not set`;
  // The library's message can quote the value, so it is never logged.
  try { webpush.getVapidHeaders('https://fcm.googleapis.com', vapidSubject(env), publicKey, privateKey, 'aes128gcm'); return ''; }
  catch { return 'VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY or VAPID_SUBJECT is not valid'; }
}
const vapidSubject = env => env.VAPID_SUBJECT?.trim() || SITE_ORIGIN;
export const pushConfigured = env => !pushProblem(env);
const fromAddress = env => env.USER_NOTIFY_FROM?.trim() || env.NOTIFY_FROM?.trim() || '';
export const emailConfigured = env => !!(env.RESEND_API_KEY?.trim() && fromAddress(env));
// For the /ai page. Says on or off, never why.
export const channelState = env => ({ phone: pushConfigured(env), email: emailConfigured(env) });
// One line for the server log at start.
export function channelReport(env) {
  const problem = pushProblem(env);
  const email = !env.RESEND_API_KEY?.trim() ? 'off (RESEND_API_KEY is not set)' : !fromAddress(env) ? 'off (USER_NOTIFY_FROM and NOTIFY_FROM are not set)'
    : /@resend\.dev\b/i.test(fromAddress(env)) ? 'on, but the sender is a resend.dev test address: only the owner of the Resend account gets these emails' : 'on';
  return `notifications: phone ${problem ? `off (${problem})` : 'on'}; email ${email}`;
}

// "iPhone", "Android" and so on. Enough to recognise a dead subscription in the log.
export const deviceKind = agent => /iPhone|iPad|iPod/.exec(agent)?.[0] || /Android|Windows|Macintosh|Linux/.exec(agent)?.[0] || 'unknown device';

// A name that is safe on a lock screen and in an email: short, one line and never an address.
export const safeName = value => { const name = cleanMessage(value); return !name || name === 'Community member' || messageProblem(name) === 'link' ? '' : Array.from(name).slice(0, 40).join(''); };
// The only events that may carry a name. For a reaction, its own row must also say that it is named.
export const NAMED = ['message', 'comment', 'reply', 'reaction', 'answer', 'checked', 'contact_asked', 'contact_accepted', 'contact_message'];
// Answers the name to show for one notification row, or ''. Each kind follows the same rule as the
// page where that name is already shown.
export function createNames({ tables, publicPosts, profiles }) {
  const profileName = async id => (await profiles([id])).find(row => row.user_id === id)?.display_name || '';
  return async row => {
    if (!row.actor_id || !NAMED.includes(row.type)) return '';
    if (row.type === 'reaction' && !await tables.count('reactions', { post_id: row.post_id, user_id: row.actor_id, kind: row.detail, named: true })) return '';
    if (['message', 'comment', 'reply', 'reaction'].includes(row.type) || row.type.startsWith('contact_')) return safeName(await profileName(row.actor_id));
    const key = String(row.event_key || '').split(':');
    // The author chose whether that story shows their name, so the public story is asked.
    if (row.type === 'answer') return safeName((await publicPosts()).find(post => post.id === key[1])?.author?.name);
    const [version] = await tables.find('checked_translations', { story_id: row.post_id, target: key[2] || '', user_id: row.actor_id });
    return version?.show_name ? safeName(await profileName(row.actor_id)) : '';
  };
}

const sendWebPush = env => (device, payload) => webpush.sendNotification({ endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } }, payload, {
  TTL: DAY / 1000, timeout: 10_000, vapidDetails: { subject: vapidSubject(env), publicKey: env.VAPID_PUBLIC_KEY.trim(), privateKey: env.VAPID_PRIVATE_KEY.trim() },
});

// publicStories(ids) answers a Map of id -> { id, title, owner_user_id }, public stories only.
// emailOf(userId) answers a confirmed address or ''. secret signs the unsubscribe links.
export function createNotifier({ tables, publicStories, emailOf = async () => '', nameOf = async () => '', secret = '', env = process.env, clock = () => Date.now(), sendPush, email = message => sendEmail(message, { env }) }) {
  const push = sendPush || (pushConfigured(env) ? sendWebPush(env) : null);
  const iso = (offset = 0) => new Date(clock() + offset).toISOString();
  const sign = userId => crypto.createHmac('sha256', secret).update(`story-bridge unsubscribe ${userId}`).digest('base64url');
  const unsubscribeUrl = userId => `${SITE_ORIGIN}/api/email/unsubscribe?u=${encodeURIComponent(userId)}&s=${sign(userId)}`;
  let quietUntil = 0, cleanedOn = '', running = null;

  // Something happened to userId's story. Never throws and never makes the caller wait: what the
  // person did (reacting, publishing) must work even when this does not.
  // key: the same event is stored once. by: who did it, when that is not counted or stored (an
  // administrator). Nobody is told about something they did themselves.
  async function event({ userId, type, actorId = null, by = actorId, storyId = null, commentId = null, detail = '', key }) {
    if (!tables || !userId || userId === actorId || userId === by) return false;
    try {
      if (storyId && !(await publicStories([storyId])).has(storyId)) return false;
      return !!await tables.upsert('notifications', { user_id: userId, type, actor_id: actorId, post_id: storyId, comment_id: commentId, detail, event_key: key, created_at: iso() }, ['user_id', 'event_key'], { keep: true });
    } catch (error) { if (!isNotMigrated(error)) console.warn('notification could not be saved'); return false; }
  }
  // Undone before it was read: as if it never happened.
  async function undo({ userId, key }) {
    if (!tables || !userId) return;
    try { await tables.remove('notifications', { user_id: userId, event_key: key, read_at: null }); }
    catch (error) { if (!isNotMigrated(error)) console.warn('notification could not be removed'); }
  }

  // Groups rows by story and kind of event, newest first, and counts different people.
  async function group(rows) {
    const stories = await publicStories([...new Set(rows.map(row => row.post_id).filter(Boolean))]), groups = new Map();
    for (const row of rows) {
      if (row.post_id && !stories.has(row.post_id)) continue;
      const key = [row.type, row.post_id || '', row.detail].join('|');
      if (!groups.has(key)) groups.set(key, { key, type: row.type, detail: row.detail, storyId: row.post_id || '', title: stories.get(row.post_id)?.title || '', at: row.created_at, unread: false, all: [] });
      const item = groups.get(key);
      item.all.push(row);
      if (row.created_at > item.at) item.at = row.created_at;
      if (!row.read_at) item.unread = true;
    }
    return Promise.all([...groups.values()].sort((a, b) => a.at < b.at ? 1 : -1).map(async ({ all, ...item }) => {
      const counted = item.unread ? all.filter(row => !row.read_at) : all, count = new Set(counted.map(row => row.actor_id || row.id)).size;
      // One person: say who, where that is allowed. Several: say how many. No name is not an error.
      const name = count === 1 && NAMED.includes(item.type) ? await Promise.resolve(nameOf(counted[0])).catch(() => '') : '';
      return { ...item, count, ...(name ? { name } : {}) };
    }));
  }
  async function list(userId) {
    const items = await group(await tables.find('notifications', { user_id: userId }, { desc: true }));
    return { unread: items.filter(item => item.unread).length, items: items.slice(0, 50) };
  }
  // until: the newest notification the person saw, so later ones stay unread.
  async function markRead(userId, { key = '', until }) {
    const where = { user_id: userId, read_at: null, created_at: { lte: until } };
    if (key) { const [type, storyId, detail] = key.split('|'); Object.assign(where, { type, post_id: storyId || null, detail: detail || '' }); }
    await tables.update('notifications', where, { read_at: iso() });
  }

  const settingsOf = async userId => (await tables.find('notification_settings', { user_id: userId }))[0] || null;
  async function saveSettings(userId, changes) { return tables.upsert('notification_settings', { user_id: userId, ...changes }, ['user_id']); }

  async function subscribe(userId, subscription, lang, userAgent = '') {
    const row = { user_id: userId, ...subscription, lang: langOf(lang) };
    try { await tables.upsert('push_subscriptions', { ...row, user_agent: cleanMessage(userAgent).slice(0, 300) }, ['endpoint']); }
    // 202701110005_push_user_agent.sql is not applied yet: the phone is connected all the same.
    catch (error) { if (!isNotMigrated(error)) throw error; await tables.upsert('push_subscriptions', row, ['endpoint']); }
    const devices = await tables.find('push_subscriptions', { user_id: userId }, { desc: true });
    if (devices.length > MAX_DEVICES) await tables.remove('push_subscriptions', { id: { in: devices.slice(MAX_DEVICES).map(device => device.id) } });
  }
  const unsubscribe = (userId, endpoint) => tables.remove('push_subscriptions', { user_id: userId, ...(endpoint ? { endpoint } : {}) });

  // Claims today's message for one person. False when it was already claimed, here or by another server.
  const claim = async (userId, column, day) => {
    await tables.upsert('notification_settings', { user_id: userId }, ['user_id'], { keep: true });
    return (await tables.update('notification_settings', { user_id: userId, [column]: { lt: day } }, { [column]: day })).length > 0;
  };
  // Marks what the message is about, and leaves out what was read in the meantime.
  const take = async (rows, column) => {
    const ids = new Set((await tables.update('notifications', { id: { in: rows.map(row => row.id) }, read_at: null, [column]: null }, { [column]: iso() })).map(row => row.id));
    return group(rows.filter(row => ids.has(row.id)));
  };

  async function pushTo(userId, rows, devices, day) {
    if (!(await group(rows)).length || !await claim(userId, 'last_push_on', day)) return;
    const items = await take(rows, 'pushed_at');
    if (!items.length) return;
    for (const device of devices) {
      const t = translator(device.lang), only = items.length === 1 ? items[0] : null;
      const body = only ? notificationText(t, only) : t('notify.several').replace('{count}', String(items.length));
      try { await push(device, JSON.stringify({ title: 'Story Bridge', body, url: only?.storyId ? `/stories/${only.storyId}` : only?.type.startsWith('contact_') ? `/messages/${only.detail}` : '/notifications' })); }
      catch (error) {
        // The person removed the permission or the browser: this address will never work again.
        if ([404, 410].includes(error?.statusCode)) {
          await tables.remove('push_subscriptions', { id: device.id });
          console.log(`push subscription removed: ${error.statusCode}, ${deviceKind(device.user_agent || '')}, added ${String(device.created_at).slice(0, 10)}`);
        }
        else console.warn('push failed', Number(error?.statusCode) || 'network');
      }
    }
  }

  // Answers false when the app has used its emails for today.
  async function emailTo(userId, rows, lang, day) {
    if (!(await group(rows)).length) return true;
    if (await tables.count('notification_settings', { last_email_on: day }) >= MAX_EMAILS_PER_DAY) return false;
    const to = await emailOf(userId);
    if (!to || !await claim(userId, 'last_email_on', day)) return true;
    // Counted again after claiming, so two servers running at once stay under the limit together.
    if (await tables.count('notification_settings', { last_email_on: day }) > MAX_EMAILS_PER_DAY) { await tables.update('notification_settings', { user_id: userId }, { last_email_on: '1970-01-01' }); return false; }
    const items = await take(rows, 'emailed_at');
    if (!items.length) return true;
    const t = translator(lang), url = unsubscribeUrl(userId);
    const message = createAdminEmail({ subject: t('notify.email.subject'), lines: items.slice(0, 8).map(item => notificationText(t, item)), actionLabel: t('notify.email.open'), url: `${SITE_ORIGIN}/notifications`, footer: { text: t('notify.email.why'), linkText: t('notify.email.stop'), linkUrl: url } });
    await email({ from: fromAddress(env), to, ...message, headers: { 'List-Unsubscribe': `<${url}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } });
    return true;
  }

  async function round() {
    const now = clock();
    if (!tables || now < quietUntil || isQuiet(now)) return;
    const { day } = johannesburg(now);
    if (cleanedOn !== day) { await tables.remove('notifications', { created_at: { lt: iso(-KEEP_MS) } }); cleanedOn = day; }
    const recent = { read_at: null, created_at: { gte: iso(-TOO_OLD_MS) } }, people = new Map();
    for (const column of [push && 'pushed_at', emailConfigured(env) && 'emailed_at'].filter(Boolean)) {
      for (const row of await tables.find('notifications', { ...recent, [column]: null })) {
        if (!people.has(row.user_id)) people.set(row.user_id, { pushed_at: [], emailed_at: [] });
        people.get(row.user_id)[column].push(row);
      }
    }
    if (!people.size) return;
    const ids = [...people.keys()], settings = new Map(), devices = new Map();
    for (let at = 0; at < ids.length; at += 100) {
      const some = { user_id: { in: ids.slice(at, at + 100) } };
      for (const row of await tables.find('notification_settings', some)) settings.set(row.user_id, row);
      if (push) for (const row of await tables.find('push_subscriptions', some)) devices.set(row.user_id, [...devices.get(row.user_id) || [], row]);
    }
    const ready = rows => rows.some(row => Date.parse(row.created_at) <= now - WAIT_MS);
    let mail = true;
    for (const [userId, waiting] of people) {
      const own = settings.get(userId);
      try {
        if (devices.has(userId) && ready(waiting.pushed_at) && (own?.last_push_on || '') < day) await pushTo(userId, waiting.pushed_at, devices.get(userId), day);
        if (mail && own?.email && ready(waiting.emailed_at) && own.last_email_on < day) mail = await emailTo(userId, waiting.emailed_at, own.lang, day);
      } catch (error) { console.warn('notification could not be sent', error?.code || 'unexpected'); }
    }
  }
  // Sends what is due. One round at a time.
  function dispatch() {
    running ||= round().catch(error => { if (isNotMigrated(error)) quietUntil = clock() + 60 * MINUTE; else console.warn('notifications failed', error?.code || 'unexpected'); }).finally(() => { running = null; });
    return running;
  }
  // Runs even when nothing can be sent: it also deletes notifications after 90 days, as we promise.
  function start(everyMs) {
    console.log(channelReport(env));
    setTimeout(dispatch, 30_000).unref?.();
    setInterval(dispatch, everyMs).unref?.();
  }
  const validLink = (userId, signature) => { const good = Buffer.from(sign(userId)), given = Buffer.from(String(signature)); return !!secret && good.length === given.length && crypto.timingSafeEqual(good, given); };
  return { event, undo, list, markRead, settingsOf, saveSettings, subscribe, unsubscribe, dispatch, start, validLink, unsubscribeUrl, canPush: !!push, canEmail: emailConfigured(env), publicKey: push ? env.VAPID_PUBLIC_KEY?.trim() || '' : '' };
}

export function mountNotifications(app, { notifier, tables, guards }) {
  const failed = (res, error) => res.status(503).json({ error: 'Notifications are unavailable right now.', ...(isNotMigrated(error) ? { code: 'not_ready' } : {}) });
  app.get('/api/notifications', guards.read, async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const off = { available: false, unread: 0, items: [] };
    if (!tables) return res.json(off);
    try {
      const [found, settings] = await Promise.all([notifier.list(req.account.id), notifier.settingsOf(req.account.id)]);
      return res.json({ available: true, ...found, email: !!settings?.email, emailAsked: !!settings?.email_asked_at, canEmail: notifier.canEmail, canPush: notifier.canPush, publicKey: notifier.publicKey });
    } catch { return res.json(off); }
  });
  app.post('/api/notifications/read', guards.write, async (req, res) => {
    const { key = '', until } = req.body || {};
    if (typeof key !== 'string' || key.length > 200 || typeof until !== 'string' || !/^\d{4}-\d\d-\d\dT[\d:.]+(Z|[+-]\d\d:?\d\d)$/.test(until)) return res.status(400).json({ error: 'Choose what was read.' });
    try { await notifier.markRead(req.account.id, { key, until }); return res.sendStatus(204); } catch (error) { return failed(res, error); }
  });
  app.put('/api/notifications/settings', guards.write, async (req, res) => {
    const { email, lang } = req.body || {};
    if (typeof email !== 'boolean') return res.status(400).json({ error: 'Choose yes or no.' });
    try { await notifier.saveSettings(req.account.id, { email, email_asked_at: new Date().toISOString(), lang: langOf(lang) }); return res.json({ email }); } catch (error) { return failed(res, error); }
  });
  app.post('/api/notifications/devices', guards.write, async (req, res) => {
    const subscription = validSubscription(req.body?.subscription);
    if (!subscription) return res.status(400).json({ error: 'This browser cannot receive notifications.' });
    try { await notifier.subscribe(req.account.id, subscription, req.body.lang, req.get('user-agent') || ''); return res.sendStatus(204); } catch (error) { return failed(res, error); }
  });
  // Without an endpoint: every device of this person, for "sign out of all devices".
  app.delete('/api/notifications/devices', guards.write, async (req, res) => {
    const endpoint = req.body?.endpoint;
    if (endpoint !== undefined && (typeof endpoint !== 'string' || endpoint.length > 1000)) return res.status(400).json({ error: 'Choose a device.' });
    try { await notifier.unsubscribe(req.account.id, endpoint); return res.sendStatus(204); } catch (error) { return failed(res, error); }
  });
  // The link in every email. Works without signing in; mail programs send the POST by themselves.
  const stop = async (req, res) => {
    const userId = String(req.query.u || ''), page = (status, title, text) => res.status(status).set('Cache-Control', 'no-store').type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>${title} — Story Bridge</title></head><body><h1>${title}</h1><p>${text}</p><p><a href="/">Story Bridge</a></p></body></html>`);
    if (!/^[\w-]{1,64}$/.test(userId) || !notifier.validLink(userId, req.query.s || '')) return page(400, 'This link is not valid', 'You can turn emails off in your profile. / Vous pouvez désactiver les e-mails dans votre profil.');
    try { await notifier.saveSettings(userId, { email: false }); return page(200, 'Emails are off', 'You will get no more notification emails. / Vous ne recevrez plus d’e-mails de notification.'); }
    catch { return page(503, 'Please try again', 'This could not be saved. Try again in a minute. / Réessayez dans une minute.'); }
  };
  app.get('/api/email/unsubscribe', guards.link, stop);
  app.post('/api/email/unsubscribe', guards.link, stop);
}
