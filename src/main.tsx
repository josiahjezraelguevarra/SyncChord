import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './index.css';
import App from './App';
import { getStagePreferences } from './lib/deviceIdentity';

const prefs = getStagePreferences();
document.documentElement.classList.remove('dark', 'light');
document.documentElement.classList.add(prefs.theme);

registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
