import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import App from './App.jsx';
import { applyPrefs } from './lib/prefs.js';

applyPrefs();

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);

// Offline start + "install as app" on the real website (not inside the Claude demo preview).
import { DEMO } from './lib/db.js';
if ('serviceWorker' in navigator && import.meta.env.PROD && (!DEMO || location.hostname === 'localhost')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
