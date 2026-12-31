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
    const off = onChange((t, only) => { if (only ? only === table + key : watch.includes(t)) load(); });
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

// In-app history. Every page the person opens gets a number in the browser's own history, so the Back button
// on the screen and the Back button of the phone do exactly the same, and each page remembers where it was scrolled to.
const readTrail = () => { try { return JSON.parse(sessionStorage.getItem('oa-trail')) || []; } catch { return []; } };
const saveTrail = () => { try { sessionStorage.setItem('oa-trail', JSON.stringify(trail)); } catch { /* private mode */ } };
const hashNow = () => window.location.hash || '#/';
let at = window.history.state?.oa ?? 0;
let trail = window.history.state?.oa != null ? readTrail() : []; // [{ h: address, y: scroll }]
trail[at] = { y: 0, ...trail[at], h: hashNow() };
window.history.replaceState({ ...window.history.state, oa: at }, '', window.location.pathname + window.location.search + hashNow());
if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
const backListeners = new Set();
let leaving = 0; // a Back is on its way (a double tap must not go back twice)

// Return to the same spot. Lists load a moment later, so keep trying shortly, unless the person scrolls.
// With an element id (one part of a service, one song in the library) that element goes to the top instead.
let settle = null;
let nextSpot = ''; // element id to show on the page that opens next
let spot = ''; // element id the open page was asked to show
export const spotNow = () => spot;
function scrollBackTo(y, id = '') {
  clearInterval(settle);
  const t0 = Date.now();
  const stop = () => { clearInterval(settle); settle = null; if (trail[at]?.h === hashNow()) trail[at].y = window.scrollY; ['touchstart', 'wheel', 'keydown', 'pointerdown'].forEach((e) => window.removeEventListener(e, stop)); };
  ['touchstart', 'wheel', 'keydown', 'pointerdown'].forEach((e) => window.addEventListener(e, stop, { passive: true }));
  const step = () => {
    const el = id && document.getElementById(id);
    const to = el ? Math.max(0, Math.min(el.getBoundingClientRect().top + window.scrollY - 12, document.documentElement.scrollHeight - window.innerHeight)) : y;
    const there = Math.abs(window.scrollY - to) < 2;
    if (!there) window.scrollTo(0, to);
    if (Date.now() - t0 > (id && !el ? 8000 : there ? 1200 : 3000)) stop();
  };
  settle = setInterval(step, 40);
}
window.addEventListener('scroll', () => { if (!settle && trail[at]?.h === hashNow()) trail[at].y = window.scrollY; }, { passive: true });
window.addEventListener('pagehide', saveTrail);

// Tapping a link to the page that is already open wipes the browser's note of the number: write it again.
const restamp = () => { if (window.history.state?.oa == null && trail[at]?.h === hashNow()) window.history.replaceState({ oa: at }, ''); };
window.addEventListener('popstate', restamp);
window.addEventListener('click', restamp, true);
window.addEventListener('hashchange', () => {
  leaving = 0;
  spot = nextSpot; nextSpot = '';
  const known = window.history.state?.oa;
  if (known != null) { // back or forward to a page that was open before
    at = known;
    trail[at] = { y: 0, ...trail[at], h: hashNow() };
    scrollBackTo(trail[at].y, spot);
  } else {
    at += 1;
    trail = [...trail.slice(0, at), { h: hashNow(), y: 0 }];
    window.history.replaceState({ oa: at }, '');
    clearInterval(settle); settle = null;
    window.scrollTo(0, 0);
    if (spot) scrollBackTo(0, spot);
  }
  saveTrail();
  backListeners.forEach((fn) => fn(at));
});
// Show another address without a new step in the history (used when the app opens).
export function openAt(hash) {
  window.history.replaceState({ oa: at }, '', window.location.pathname + window.location.search + hash);
  trail[at] = { h: hash, y: 0 };
}
// Open a page with one element at the top. If the person came from that page (only its own songs in between),
// this goes back to it, so the Back button afterwards does not lead into the song again.
export function backTo(hash, id) {
  if (Date.now() - leaving < 600) return;
  let i = at - 1;
  while (i >= 0 && trail[i]?.h?.startsWith(hash + '/')) i--;
  nextSpot = id;
  if (i >= 0 && trail[i]?.h === hash) { leaving = Date.now(); window.history.go(i - at); } else window.location.hash = hash;
}
// Something a page remembers for Back (search words, an opened box). A page opened anew starts fresh.
export function usePageState(key, initial) {
  const [v, setV] = useState(() => trail[at]?.keep?.[key] ?? initial);
  const set = (nv) => { setV(nv); trail[at].keep = { ...trail[at].keep, [key]: nv }; };
  return [v, set];
}
const inAdmin = (h) => /^#\/admin(\/|$)/.test(h || '');
export function useCanGoBack() {
  const [n, setN] = useState(at);
  useEffect(() => { backListeners.add(setN); return () => backListeners.delete(setN); }, []);
  return n > 0 || hashNow() !== '#/';
}
// Back from any Admin tab leaves Admin tools (to the page before them), not to the previous tab.
// After leaving Admin tools with Back, the menu opens so the person can go straight to another place.
let menuAfterBack = false;
export function takeMenuAfterBack() { const v = menuAfterBack; menuAfterBack = false; return v; }
export function goBack() {
  if (Date.now() - leaving < 600) return;
  let i = at - 1;
  if (inAdmin(hashNow())) { menuAfterBack = true; while (i >= 0 && inAdmin(trail[i]?.h)) i--; }
  leaving = Date.now();
  if (i >= 0) window.history.go(i - at);
  else window.location.hash = '#/';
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
