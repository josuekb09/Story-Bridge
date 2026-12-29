// The IRIS 5 pages on their own: none of Story Bridge's screens, data or account code is loaded here.
// Used by iris5.html (the trial site). The main site still reaches the same pages through src/iris5/entry.jsx.
import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import ErrorBoundary from '../ErrorBoundary.jsx';
import { installErrorReporting } from '../lib/error-report.js';
import './base.css';
import { irisRoute } from './route.js';
import { prefetchStory } from './early.js';
import { loadSignedConfig } from './trial.js';
import Loading from './Loading.jsx';

const SignedStoryPage = lazy(() => import('./SignedStoryPage.jsx'));
const SignedStoryReader = lazy(() => import('./SignedStoryReader.jsx'));
const SignedStoryWelcome = lazy(() => import('./SignedStoryWelcome.jsx'));

installErrorReporting();
const route = irisRoute(window.location.pathname) || { page: 'start' };
// Settings and the story are asked for now, in parallel with the page's code.
loadSignedConfig();
if (route.page === 'read' && route.version) prefetchStory(route.id, route.version);
const page = route.page === 'read' ? <SignedStoryReader id={route.id} version={route.version}/>
  : route.page === 'example' ? <SignedStoryReader example/>
  : route.page === 'author' ? <SignedStoryPage/> : <SignedStoryWelcome/>;
createRoot(document.getElementById('root')).render(<ErrorBoundary><Suspense fallback={<Loading reading={route.page === 'read' || route.page === 'example'}/>}>{page}</Suspense></ErrorBoundary>);
