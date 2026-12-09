// Cookie-free first-party counts (see server/analytics.js). We only send the event name, a
// traffic source (utm_source or the referring site) and the page path. Nothing is sent when
// the browser asks not to be tracked (Do Not Track or Global Privacy Control).
const FIRST_SOURCE_KEY = 'story-bridge-first-source';
const SESSION_KEY = 'story-bridge-visit-source';

const REFERRERS = [[/(^|\.)tiktok\.com$/, 'tiktok'], [/(^|\.)instagram\.com$/, 'instagram'], [/(^|\.)facebook\.com$|(^|\.)fb\.com$/, 'facebook'], [/(^|\.)(x|twitter)\.com$|^t\.co$/, 'x'], [/(^|\.)whatsapp\.(com|net)$|^wa\.me$/, 'whatsapp'], [/(^|\.)linkedin\.com$|^lnkd\.in$/, 'linkedin'], [/(^|\.)youtube\.com$|^youtu\.be$/, 'youtube'], [/(^|\.)google\.[a-z.]+$/, 'google'], [/(^|\.)bing\.com$/, 'bing'], [/(^|\.)github\.com$/, 'github']];

function optedOut() {
  try { return navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl === true; } catch { return true; }
}

export function sourceFrom(search, referrer, ownHost) {
  const utm = new URLSearchParams(search || '').get('utm_source');
  if (utm) return utm.trim().toLowerCase().slice(0, 32);
  let host = '';
  try { host = referrer ? new URL(referrer).hostname.toLowerCase() : ''; } catch { host = ''; }
  if (!host || host === ownHost) return '';
  const known = REFERRERS.find(([pattern]) => pattern.test(host));
  return known ? known[1] : host.replace(/^www\./, '').slice(0, 32);
}

function send(event, source, path) {
  if (optedOut()) return;
  const body = JSON.stringify({ event, source: source || 'direct', path });
  try {
    if (navigator.sendBeacon?.('/api/collect', new Blob([body], { type: 'application/json' }))) return;
  } catch { /* fall back to fetch */ }
  fetch('/api/collect', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }).catch(() => {});
}

// Call once when the app starts: records the first-ever source on this device and one visit per browser session.
export function trackVisit() {
  if (typeof window === 'undefined' || optedOut()) return;
  const source = sourceFrom(window.location.search, document.referrer, window.location.hostname);
  try { if (!localStorage.getItem(FIRST_SOURCE_KEY)) localStorage.setItem(FIRST_SOURCE_KEY, source || 'direct'); } catch { /* storage blocked */ }
  try {
    if (sessionStorage.getItem(SESSION_KEY) !== null) return;
    sessionStorage.setItem(SESSION_KEY, source || 'direct');
  } catch { /* storage blocked: count the visit anyway */ }
  send('visit', source, window.location.pathname);
}

export function trackView(path) {
  if (typeof window === 'undefined') return;
  let source = '';
  try { source = sessionStorage.getItem(SESSION_KEY) || ''; } catch { source = ''; }
  send('view', source, path);
}

// A new account finished its welcome step: credit the source that first brought this device.
export function trackSignup() {
  let source = '';
  try { source = localStorage.getItem(FIRST_SOURCE_KEY) || ''; } catch { source = ''; }
  send('signup', source, '/welcome');
}
