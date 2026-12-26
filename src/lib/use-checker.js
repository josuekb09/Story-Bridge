import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';

const OFF = { available: false, offers: false, languages: [], trusted: [] };

// Whether this member offers to check translations, and into which languages.
export function useChecker(signedIn) {
  const [state, setState] = useState(OFF);
  useEffect(() => {
    let open = true; setState(OFF);
    if (signedIn) api('/api/account/checker').then(value => { if (open && value?.available) setState({ ...OFF, ...value }); }, () => {});
    return () => { open = false; };
  }, [signedIn]);
  const setOffers = useCallback(async offers => {
    await api('/api/account/checker', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ offers }) });
    setState(all => ({ ...all, offers }));
  }, []);
  return { ...state, setOffers };
}
