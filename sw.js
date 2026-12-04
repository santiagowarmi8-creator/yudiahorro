/* Yudiahorro service worker: app shell + push */
const VERSION = 'yudiahorro-2026-12-03-safearea';
const SHELL = [
  './', './index.html', './app.js', './styles.css', './manifest.json',
  './icon-192.png', './icon-512.png', './icon-512-maskable.png', './apple-touch-icon.png', './logo.png'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(VERSION).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith((async () => {
    try {
      const fresh = await fetch(event.request);
      if (fresh.ok) {
        const cache = await caches.open(VERSION);
        cache.put(event.request, fresh.clone());
      }
      return fresh;
    } catch {
      return (await caches.match(event.request)) || (await caches.match('./index.html'));
    }
  })());
});
self.addEventListener('push', event => {
  let data = { title: 'Yudiahorro', body: 'Tienes un recordatorio', url: './' };
  try { if (event.data) data = Object.assign(data, event.data.json()); } catch { /* ignore */ }
  event.waitUntil(self.registration.showNotification(data.title || 'Yudiahorro', {
    body: data.body || 'Tienes un recordatorio',
    icon: './icon-192.png',
    badge: './icon-192.png',
    lang: 'es',
    data: { url: data.url || './' }
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const dest = new URL(event.notification.data && event.notification.data.url || './', self.registration.scope).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (client.url.startsWith(self.registration.scope) && 'focus' in client) {
        if (client.navigate) try { await client.navigate(dest); } catch { /* ignore */ }
        return client.focus();
      }
    }
    if (self.clients.openWindow) return self.clients.openWindow(dest);
  })());
});
