import { useEffect, useState } from 'react';

// Server settings: trial site or local prototype, limits, reader translations. Fetched once per page.
let pending;
export function useSignedConfig() {
  const [config, setConfig] = useState(null);
  useEffect(() => {
    pending ||= fetch('/api/iris5/config', { cache: 'no-store' }).then(response => response.ok ? response.json() : {}).catch(() => ({}));
    let live = true; pending.then(value => { if (live) setConfig(value); });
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
