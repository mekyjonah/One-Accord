// Personal settings, kept on this phone: colours, size, language, start view…
import { useEffect, useState } from 'react';
import { store } from './store.js';
import { setLanguage } from './i18n.js';

const KEY = 'choir-prefs';
export const DEFAULT_PREFS = { theme: 'light', zoom: 100, lang: 'en', translations: true, motion: true };
let prefs = (() => { try { return { ...DEFAULT_PREFS, ...JSON.parse(store.get(KEY) || '{}') }; } catch { return { ...DEFAULT_PREFS }; } })();
const listeners = new Set();

export function applyPrefs() {
  const r = document.documentElement;
  r.dataset.theme = prefs.theme;
  r.dataset.trans = prefs.translations ? 'on' : 'off';
  r.dataset.motion = prefs.motion ? 'on' : 'off';
  r.style.zoom = prefs.zoom === 100 ? '' : String(prefs.zoom / 100);
  r.lang = prefs.lang;
  setLanguage(prefs.lang);
}
function save(next) {
  prefs = next;
  store.set(KEY, JSON.stringify(prefs));
  applyPrefs();
  listeners.forEach((f) => f(prefs));
}
export function setPref(k, v) { save({ ...prefs, [k]: v }); }
export function resetPrefs() { save({ ...DEFAULT_PREFS }); }
export function usePrefs() {
  const [p, setP] = useState(prefs);
  useEffect(() => { listeners.add(setP); return () => listeners.delete(setP); }, []);
  return p;
}
