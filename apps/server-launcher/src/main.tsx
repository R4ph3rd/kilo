import '@kilo/design-system/styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { createMockBridge, type MockOptions } from './mock';

// Plain browser (dev mode, screenshots): a mock stands in for Tauri. `?scenario=running|error-port|error-db`.
if (!window.__TAURI__ && (import.meta.env.DEV || location.search.includes('mock'))) {
  const scenario = new URLSearchParams(location.search).get('scenario') as MockOptions['scenario'];
  window.__TAURI__ = createMockBridge(scenario ? { scenario } : {});
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
