import React, { lazy, Suspense } from 'react';
// Keep the original static import so existing stylesheet precedence stays identical.
import ExistingApp from '../state/StoryBridgeController.jsx';
const SignedStoryPage = lazy(() => import('./SignedStoryPage.jsx'));
export default function App() {
  const signed = /^\/iris5\/?$/.test(window.location.pathname);
  return <Suspense fallback={<main aria-busy="true">Story Bridge…</main>}>{signed ? <SignedStoryPage/> : <ExistingApp/>}</Suspense>;
}
