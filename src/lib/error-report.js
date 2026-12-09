// Reports browser errors to our own server (never a third party) so problems seen by real
// visitors show up in the server log. Only the error message (emails, long numbers and URL
// queries removed), the page path and the app build are sent; at most 5 per page load.
let sent = 0;
const clean = value => String(value || '')
  .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[email]')
  .replace(/\?[^\s)]*/g, '')
  .replace(/\b[a-f0-9]{24,}\b/gi, '[id]')
  .replace(/\d{6,}/g, '[number]')
  .slice(0, 300);

export function reportError(kind, error) {
  if (sent >= 5 || typeof window === 'undefined') return '';
  sent += 1;
  const reference = Math.random().toString(16).slice(2, 10);
  const body = JSON.stringify({ kind, reference, message: clean(error?.message || error), route: window.location.pathname.replace(/\/stories\/[^/]+/, '/stories/:id').slice(0, 80) });
  try { if (navigator.sendBeacon?.('/api/client-error', new Blob([body], { type: 'application/json' }))) return reference; } catch { /* fall through */ }
  fetch('/api/client-error', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }).catch(() => {});
  return reference;
}

export function installErrorReporting() {
  window.addEventListener('error', event => { if (event.error || event.message) reportError('error', event.error || event.message); });
  window.addEventListener('unhandledrejection', event => reportError('promise', event.reason));
}
