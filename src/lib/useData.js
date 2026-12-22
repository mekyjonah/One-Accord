import { store } from './store.js';
import { useEffect, useState, useCallback } from 'react';
import { select, onChange } from './db.js';

// Live table rows; refetches whenever one of the watched tables changes.
export function useRows(table, match = {}, watch = [table]) {
  const key = JSON.stringify(match);
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(() => {
    select(table, JSON.parse(key)).then((r) => { setRows(r); setError(null); }).catch((e) => setError(e.message || String(e)));
  }, [table, key]);
  useEffect(() => {
    load();
    const off = onChange((t) => { if (watch.includes(t)) load(); });
    return off;
  }, [load]); // eslint-disable-line
  return { rows, error, reload: load };
}

export function useHashRoute() {
  const get = () => (window.location.hash.replace(/^#\/?/, '') || '').split('/');
  const [route, setRoute] = useState(get);
  useEffect(() => {
    const on = () => setRoute(get());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
export const go = (path) => { window.location.hash = '/' + path; };

export function useLocal(key, initial) {
  const [v, setV] = useState(() => {
    try { const s = store.get(key); return s ? JSON.parse(s) : initial; } catch { return initial; }
  });
  const set = (nv) => { setV(nv); store.set(key, JSON.stringify(nv)); };
  return [v, set];
}

// In-app history so a Back button always returns to the previous place.
const stack = [window.location.hash || '#/'];
const backListeners = new Set();
window.addEventListener('hashchange', () => {
  const h = window.location.hash || '#/';
  if (stack.length > 1 && stack[stack.length - 2] === h) stack.pop();
  else if (stack[stack.length - 1] !== h) stack.push(h);
  backListeners.forEach((fn) => fn(stack.length));
});
const inAdmin = (h) => /^#\/admin(\/|$)/.test(h || '');
export function useCanGoBack() {
  const [n, setN] = useState(stack.length);
  useEffect(() => { backListeners.add(setN); return () => backListeners.delete(setN); }, []);
  return n > 1 || inAdmin(window.location.hash);
}
// Back from any Admin tab leaves Admin tools (to the page before them), not to the previous tab.
// After leaving Admin tools with Back, the menu opens so the person can go straight to another place.
let menuAfterBack = false;
export function takeMenuAfterBack() { const v = menuAfterBack; menuAfterBack = false; return v; }
export function goBack() {
  let i = stack.length - 2;
  if (inAdmin(stack[stack.length - 1])) { menuAfterBack = true; while (i >= 0 && inAdmin(stack[i])) i--; }
  const target = i >= 0 ? stack[i] : '#/';
  stack.splice(Math.max(i, 0) + 1);
  if (i < 0) stack[0] = target;
  window.location.hash = target;
}

// One chosen year for the whole app: stays the same on every page until someone picks another year.
const yearListeners = new Set();
let chosenYear = (() => { const v = Number(store.get('choir-year')); return v > 2000 ? v : null; })();
let fallbackYear = null; // until someone picks a year: the year of the next service
const shownYear = () => chosenYear ?? fallbackYear ?? new Date().getFullYear();
export function setDefaultYear(v) { if (fallbackYear === v) return; fallbackYear = v; if (chosenYear === null) yearListeners.forEach((f) => f(shownYear())); }
export function useYear() {
  const [y, setY] = useState(shownYear);
  useEffect(() => { const f = (v) => setY(v); yearListeners.add(f); setY(shownYear()); return () => yearListeners.delete(f); }, []);
  const set = (v) => { chosenYear = v; store.set('choir-year', String(v)); yearListeners.forEach((f) => f(v)); };
  return [y, set];
}

// The choir / church name under "One Accord", set by the admin (Admin › Settings). Remembered on the phone for the sign-in page.
export function useChoirName() {
  const { rows } = useRows('settings');
  const v = rows?.find((r) => r.id === 'choir_name')?.value;
  useEffect(() => { if (v !== undefined) store.set('choir-name', v); }, [v]);
  return v !== undefined ? v : (store.get('choir-name') ?? '');
}
