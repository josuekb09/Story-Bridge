import { lazy, Suspense } from 'react';
import { useUiLanguage } from '../lib/i18n.js';

function Failed({ onClose }) {
  const { t } = useUiLanguage();
  return <p role="alert">{t('card.failed')} <button type="button" className="secondary" onClick={onClose}>{t('nav.close')}</button></p>;
}
// Loaded when someone asks for a picture, so that reading a story does not wait for it. If it cannot
// be loaded, only the picture is missing: the story stays on the page.
const ShareImage = lazy(() => import('./ShareImage.jsx').catch(() => ({ default: Failed })));

export default function ShareImageLater(props) {
  const { t } = useUiLanguage();
  return <Suspense fallback={<p role="status">{t('visit.loadingPicture')}</p>}><ShareImage {...props}/></Suspense>;
}
