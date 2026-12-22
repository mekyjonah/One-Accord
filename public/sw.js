// Keeps the app opening when the church Wi-Fi is weak: the app itself is cached,
// the data (Supabase) always comes fresh from the internet.
const CACHE = 'choir-app-v3';
self.addEventListener('install', (e) => { self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const own = url.origin === self.location.origin;
  const fonts = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!own && !fonts) return; // database, flyers, everything else: straight to the internet
  // Network first, cached copy when offline
  e.respondWith(fetch(req).then((res) => {
    if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req).then((hit) => hit || (req.mode === 'navigate' ? caches.match('./index.html').then((h) => h || caches.match('./')) : undefined))));
});

// Phone notifications sent by the reminder job
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data && e.data.text() }; }
  const badge = self.navigator && self.navigator.setAppBadge ? (d.badge ? self.navigator.setAppBadge(d.badge) : self.navigator.setAppBadge()).catch(() => {}) : Promise.resolve();
  e.waitUntil(Promise.all([badge, self.registration.showNotification(d.title || 'One Accord', {
    body: d.body || '', tag: d.tag, icon: './icon-192.png', badge: './icon-192.png', data: { url: d.url || '#/' },
  })]));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = new URL('./' + (e.notification.data?.url || '#/'), self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const open = list.find((c) => c.url.startsWith(self.registration.scope));
    if (open) return open.navigate(target).then((c) => (c || open).focus()).catch(() => open.focus());
    return self.clients.openWindow(target);
  }));
});
