import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/ibm-plex-sans-thai/thai-400.css';
import '@fontsource/ibm-plex-sans-thai/latin-400.css';
import '@fontsource/ibm-plex-sans-thai/thai-600.css';
import '@fontsource/ibm-plex-sans-thai/latin-600.css';
import './styles.css';
import { App } from './App.tsx';
import { registerServiceWorker } from './pwa.ts';
import { SettingsProvider } from './settings.tsx';

registerServiceWorker();
createRoot(document.getElementById('root')!).render(<StrictMode><SettingsProvider><App /></SettingsProvider></StrictMode>);
