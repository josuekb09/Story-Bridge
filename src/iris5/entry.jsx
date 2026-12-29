import React, { lazy, Suspense } from 'react';
// Keep the original static import so existing stylesheet precedence stays identical.
import ExistingApp from '../state/StoryBridgeController.jsx';
const SignedStoryPage = lazy(() => import('./SignedStoryPage.jsx'));
const SignedStoryReader = lazy(() => import('./SignedStoryReader.jsx'));
const SignedStoryWelcome = lazy(() => import('./SignedStoryWelcome.jsx'));
export default function App() {
  const where = window.location.pathname;
  const reading = /^\/iris5\/read\/([a-f0-9-]{36})\/?$/.exec(where);
  const page = reading ? <SignedStoryReader id={reading[1]}/>
    : /^\/iris5\/example\/?$/.test(where) ? <SignedStoryReader example/>
    : /^\/iris5\/start\/?$/.test(where) ? <SignedStoryWelcome/>
    : /^\/iris5\/?$/.test(where) ? <SignedStoryPage/> : <ExistingApp/>;
  return <Suspense fallback={<main aria-busy="true">Story Bridge…</main>}>{page}</Suspense>;
}
