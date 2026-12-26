// Web push on this phone or browser. Permission is asked only when the person presses the button.
// The account is remembered next to the subscription, because a browser has one subscription and
// more than one person may use it: messages for one person must not appear for the next.
import { api } from './api.js';

const OWNER_KEY = 'story-bridge-push-owner';
const remember = userId => { try { if (userId) localStorage.setItem(OWNER_KEY, userId); else localStorage.removeItem(OWNER_KEY); } catch { /* storage blocked */ } };
const owner = () => { try { return localStorage.getItem(OWNER_KEY) || ''; } catch { return ''; } };
const json = body => ({ headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
async function current() {
  const registration = supported() ? await navigator.serviceWorker.getRegistration() : null;
  return { registration, subscription: await registration?.pushManager.getSubscription() || null };
}

// 'on', 'off', 'blocked', 'ios' (add to the Home Screen first) or 'unsupported'.
export async function phoneState(userId) {
  if (!supported()) return isIos() ? 'ios' : 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  try {
    const { registration, subscription } = await current();
    if (!registration) return 'unsupported';
    if (subscription && owner() !== userId) { await subscription.unsubscribe(); remember(''); return 'off'; }
    return subscription && Notification.permission === 'granted' ? 'on' : 'off';
  } catch { return 'unsupported'; }
}

export async function turnOnPhone(userId, publicKey, lang) {
  if (await Notification.requestPermission() !== 'granted') return Notification.permission === 'denied' ? 'blocked' : 'off';
  const { registration, subscription: old } = await current();
  if (old) await old.unsubscribe(); // it may belong to earlier keys or to another account
  const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey });
  try { await api('/api/notifications/devices', { method: 'POST', ...json({ subscription, lang }) }); }
  catch (error) { await subscription.unsubscribe().catch(() => {}); throw error; }
  remember(userId);
  return 'on';
}

// everywhere: this account on every device ("Sign out of all devices").
export async function turnOffPhone({ everywhere = false } = {}) {
  const { subscription } = await current().catch(() => ({}));
  remember('');
  await Promise.allSettled([
    subscription?.unsubscribe(),
    (everywhere || subscription) && api('/api/notifications/devices', { method: 'DELETE', ...json(everywhere ? {} : { endpoint: subscription.endpoint }) }),
  ]);
}
