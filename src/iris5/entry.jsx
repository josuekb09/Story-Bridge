import React, { lazy, Suspense } from 'react';
// Keep the original static import so existing stylesheet precedence stays identical.
import ExistingApp from '../state/StoryBridgeController.jsx';
const SignedStoryPage = lazy(() => import('./SignedStoryPage.jsx'));
const SignedStoryReader = lazy(() => import('./SignedStoryReader.jsx'));
export default function App() {
  const signed = /^\/iris5\/?$/.test(window.location.pathname);
  const reading = /^\/iris5\/read\/([a-f0-9-]{36})\/?$/.exec(window.location.pathname);
  return <Suspense fallback={<main aria-busy="true">Story Bridge…</main>}>{reading ? <SignedStoryReader id={reading[1]}/> : signed ? <SignedStoryPage/> : <ExistingApp/>}</Suspense>;
}
