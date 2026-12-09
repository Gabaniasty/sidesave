import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App';
import { installBrowserShell } from './lib/browserShell';
import { initTheme } from './lib/theme';

installBrowserShell(); // the browser version for macOS and Linux only (before anything reads window.sidesave)
initTheme();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
