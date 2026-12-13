/* Platform app service worker: lets the site be installed as an app and shows re-shoot alerts. No caching of pages. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = e.notification.data && e.notification.data.url;
  if (url) { e.waitUntil(self.clients.openWindow(url)); return; }
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((l) => (l[0] ? l[0].focus() : self.clients.openWindow('/platform.html'))));
});
/* Phone alerts sent by the server (re-shoot requested, site completed, sites stuck). */
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = { title: 'PPT platform', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'PPT platform', { body: d.body || '', tag: d.tag, data: { url: d.url || '/platform.html' }, icon: '/favicon.ico' }));
});
