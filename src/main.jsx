import React from 'react';import{createRoot}from'react-dom/client';import App from'./App.jsx';import ErrorBoundary from './ErrorBoundary.jsx';import { installErrorReporting } from './lib/error-report.js';import'./styles.css';installErrorReporting();createRoot(document.getElementById('root')).render(<ErrorBoundary><App/></ErrorBoundary>);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
