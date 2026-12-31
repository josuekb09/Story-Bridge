import AppIcon from './AppIcon.jsx';
import { useUiLanguage } from '../lib/i18n.js';

// The SHA-256 fingerprints of each version, for the few who need them: closed until asked for.
export default function ProofOfAuthorship({ versions = [] }) {
  const { t, lang } = useUiLanguage();
  if (!versions?.length) return null;
  return <details className="proof"><summary><AppIcon name="proof"/>{t('ui.proof')}</summary>
    <p>{t('ui.proofHelp')}</p>
    <ol>{versions.map((version, index) => <li key={`${version.timestamp}-${index}`}><p>{[version.change, version.language].filter(Boolean).join(' · ')} · <time dateTime={version.timestamp}>{new Date(version.timestamp).toLocaleString(lang)}</time></p><code translate="no">SHA-256 {version.fingerprint}</code></li>)}</ol>
  </details>;
}
