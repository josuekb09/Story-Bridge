import { useCallback, useEffect, useState } from 'react';
import { api, apiResponse } from '../lib/api.js';
import { findLanguage } from '../lib/languages.js';
import { KeptCount } from './KeptText.jsx';

const name = code => findLanguage(code)?.name || code;

// The queue of versions sent by speakers, and the people trusted for a language.
export default function AdminChecked() {
  const [data, setData] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState('');
  const load = useCallback(() => api('/api/admin/checked').then(value => { setData(value); setError(''); }, cause => setError(cause.message)), []);
  useEffect(() => { load(); }, [load]);
  async function run(key, job) { setBusy(key); setError(''); try { await job(); await load(); } catch (cause) { setError(cause.message || 'This could not be saved.'); } finally { setBusy(''); } }
  async function download() {
    const response = await apiResponse('/api/admin/checked/export'); if (!response.ok) throw Error('The file could not be made.');
    const url = URL.createObjectURL(await response.blob()), link = document.createElement('a'); link.href = url; link.download = 'story-bridge-checked-translations.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <section className="admin-checked" aria-label="Translations sent by speakers">
    {error && <p className="field-error" role="alert">{error}</p>}
    {!data && !error && <p role="status">Loading…</p>}
    {data && <>
      {!data.waiting.length && <p className="admin-empty">No translations are waiting.</p>}
      <ul className="admin-post-list">{data.waiting.map(row => <li key={row.id}><article className="admin-post">
        <div className="admin-post-heading"><div><h2><a href={`/stories/${encodeURIComponent(row.storyId)}`}>{row.title || 'Untitled post'}</a></h2><p>{row.originalLanguage} / {name(row.target)} · sent by {row.name || 'Community member'}</p></div></div>
        <h3>Original</h3><p className="admin-checked-text" dir="auto">{row.original}</p>
        <h3>Their version</h3><p className="admin-checked-text" lang={row.target} dir={findLanguage(row.target)?.dir || 'auto'}>{row.translation}</p>
        <KeptCount kept={row.kept}/>
        <div className="admin-actions">{[['accept', 'Accept', 'primary'], ['trust', `Accept and trust for ${name(row.target)}`, 'secondary'], ['refuse', 'Refuse', 'secondary']].map(([decision, label, style]) => <button key={decision} type="button" className={style} disabled={!!busy} onClick={() => run(row.id, () => api(`/api/admin/checked/${row.id}/${decision}`, { method: 'POST' }))}>{label}</button>)}</div>
      </article></li>)}</ul>
      {data.trusted.length > 0 && <><h2>Trusted speakers</h2><p className="muted">Their versions appear at once.</p><ul className="checkers-list">{data.trusted.map(row => <li key={row.id}><span>{row.name || 'Community member'} · {name(row.language)}</span><button type="button" className="secondary" disabled={!!busy} onClick={() => run(row.id, () => api(`/api/admin/trust/${row.id}`, { method: 'DELETE' }))}>Stop trusting</button></li>)}</ul></>}
      <h2>For the bench</h2><p className="muted">Accepted versions whose writer agreed. Names are left out. Ask the story's author before using a text.</p>
      <button type="button" className="secondary" disabled={!!busy} onClick={() => run('export', download)}>Download the file</button>
    </>}
  </section>;
}
