import React, { lazy, Suspense } from 'react';
// Keep the original static import so existing stylesheet precedence stays identical.
import ExistingApp from '../state/StoryBridgeController.jsx';
import { irisRoute } from './route.js';
const SignedStoryPage = lazy(() => import('./SignedStoryPage.jsx'));
const SignedStoryReader = lazy(() => import('./SignedStoryReader.jsx'));
const SignedStoryWelcome = lazy(() => import('./SignedStoryWelcome.jsx'));
// The main site's copy of the IRIS 5 addresses. The trial site uses src/iris5/main.jsx (iris5.html) instead.
export default function App() {
  const route = irisRoute(window.location.pathname);
  const page = route?.page === 'read' ? <SignedStoryReader id={route.id} version={route.version}/>
    : route?.page === 'example' ? <SignedStoryReader example/>
    : route?.page === 'start' ? <SignedStoryWelcome/>
    : route?.page === 'author' ? <SignedStoryPage/> : <ExistingApp/>;
  return <Suspense fallback={<main aria-busy="true">Story Bridge…</main>}>{page}</Suspense>;
}
