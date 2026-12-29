import { useEffect, useState } from 'react';

// Server settings: trial site or local prototype, limits, reader translations. Fetched once per page.
let pending, loaded = null;
export function loadSignedConfig() {
  pending ||= fetch('/api/iris5/config', { cache: 'no-store' }).then(response => response.ok ? response.json() : {}).catch(() => ({})).then(value => { loaded = value; return value; });
  return pending;
}
export function useSignedConfig() {
  const [config, setConfig] = useState(loaded);
  useEffect(() => {
    let live = true; loadSignedConfig().then(value => { if (live) setConfig(value); });
    return () => { live = false; };
  }, []);
  return config;
}
// On the trial site, `iris.trial.<key>` replaces `iris.<key>` when it exists ("this site", not "this computer").
export function textFor(t, config) {
  return key => {
    if (config?.trial) { const trialKey = key.replace(/^iris\./, 'iris.trial.'); const value = t(trialKey); if (value !== trialKey) return value; }
    return t(key);
  };
}
export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (match, name) => name in values ? String(values[name]) : match);
