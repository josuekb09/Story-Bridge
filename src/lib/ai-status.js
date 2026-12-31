// Asks the server whether AI is switched on, and with which models. Asked once per page load.
// Any failure counts as off, so nothing on the page waits for or depends on this.
let pending;

export function getAiStatus() {
  pending ||= fetch('/api/ai/status', { signal: AbortSignal.timeout?.(4000) })
    .then(response => { if (!response.ok) throw new Error(`http-${response.status}`); return response.json(); })
    .catch(() => { pending = undefined; return null; });
  return pending;
}

export const usesNebius = status => status?.active === 'nebius';
