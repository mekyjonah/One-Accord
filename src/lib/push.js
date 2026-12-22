// Phone notifications (Web Push). The server job "send-reminders" sends them; this file only
// asks the phone for permission and registers it, so the server knows where to send.
import { useEffect, useState } from 'react';
import { rpc, select, DEMO, FUNCTIONS_URL } from './db.js';

const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const b64ToBytes = (b64) => { const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(s, (c) => c.charCodeAt(0)); };

async function registration() {
  if (!('serviceWorker' in navigator)) return null;
  const reg = (await navigator.serviceWorker.getRegistration()) || (await navigator.serviceWorker.register('./sw.js').catch(() => null));
  return reg ? navigator.serviceWorker.ready : null;
}
async function serverKey() {
  const [row] = await select('settings', { id: 'vapid_public' });
  if (row?.value) return row.value;
  const res = await fetch(FUNCTIONS_URL + '/send-reminders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"key":true}' });
  return (await res.json()).key;
}
const save = (sub) => { const j = sub.toJSON(); return rpc('save_push_sub', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_agent: navigator.userAgent }); };

// 'unsupported' | 'ios-install' | 'denied' | 'on' | 'off' | 'demo'
export async function pushState() {
  if (DEMO) return 'demo';
  if (!pushSupported()) return isIOS() && !standalone() ? 'ios-install' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await registration();
  const sub = reg && (await reg.pushManager.getSubscription());
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}
export function usePushState() {
  const [state, setState] = useState(null);
  const refresh = () => pushState().then(setState).catch(() => setState('unsupported'));
  useEffect(() => { refresh(); }, []);
  return [state, refresh];
}
export async function enablePush() {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error(perm === 'denied' ? 'Notifications are blocked for this app in the phone settings.' : 'Notifications were not allowed.');
  const reg = await registration();
  if (!reg) throw new Error('This browser cannot receive notifications.');
  const key = await serverKey();
  const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) }));
  const ok = await save(sub);
  if (!ok) throw new Error('Please sign in first.');
}
export async function disablePush() {
  const reg = await registration();
  const sub = reg && (await reg.pushManager.getSubscription());
  if (sub) { await rpc('delete_push_sub', { p_endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }
}
export async function testPush() {
  const reg = await registration();
  const sub = reg && (await reg.pushManager.getSubscription());
  if (!sub) throw new Error('Turn notifications on first.');
  await save(sub);
  const res = await fetch(FUNCTIONS_URL + '/send-reminders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ test: sub.endpoint }) });
  const j = await res.json();
  if (!j.ok) throw new Error(j.error || 'The test could not be sent.');
}
// On every start: keep this phone linked to whoever is signed in now.
export async function refreshPushOwner() {
  try {
    if (DEMO || !pushSupported() || Notification.permission !== 'granted') return;
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg && (await reg.pushManager.getSubscription());
    if (sub) await save(sub);
  } catch { /* offline: next time */ }
}
