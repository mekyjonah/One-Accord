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
export function useCanGoBack() {
  const [n, setN] = useState(stack.length);
  useEffect(() => { backListeners.add(setN); return () => backListeners.delete(setN); }, []);
  return n > 1;
}
export function goBack() {
  if (stack.length > 1) window.location.hash = stack[stack.length - 2];
}
