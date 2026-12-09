import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './lib/queries';
import App from './App.jsx';
import './index.css';
import { registerSW } from 'virtual:pwa-register';
import { browserReloadDeps, reloadOnceForStaleChunk } from './lib/staleChunk';

// A tab opened before a deploy asks for chunks that no longer exist: reload once to the new version.
window.addEventListener('vite:preloadError', (event) => {
  if (reloadOnceForStaleChunk(browserReloadDeps())) event.preventDefault();
});

// Installable app + offline reading (production only). Automated browsers (UI tests) are skipped so
// their request guards keep seeing every request.
if (import.meta.env.PROD && !navigator.webdriver) registerSW({ immediate: true });

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>
);
