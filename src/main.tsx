import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { getStagePreferences } from './lib/deviceIdentity';
import { initPwaRuntime } from './lib/pwaRuntime';

const prefs = getStagePreferences();
document.documentElement.classList.remove('dark', 'light');
document.documentElement.classList.add(prefs.theme);

initPwaRuntime();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
