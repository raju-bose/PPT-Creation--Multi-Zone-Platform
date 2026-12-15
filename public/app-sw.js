/* Platform app service worker: installable app, re-shoot alerts, and a faster start.
   - Versioned files (/assets/...?v=..., /assets/vendor/...) are served from a local cache after the first visit.
   - The app pages are fetched fresh; if the network takes over 4 s (or is down) the last copy opens instead.
   API calls are never cached. */
const CACHE = 'ppt-shell-v2';
/* Auto clean-up: when a newer version of a file is cached, older copies of it are deleted; at most 150 files are kept. */
async function trim(c, keep) {
  const keys = await c.keys(); const u = new URL(keep.url);
  for (const k of keys) { const ku = new URL(k.url); if (ku.pathname === u.pathname && ku.search !== u.search) await c.delete(k); }
  const left = await c.keys(); for (let i = 0; i < left.length - 150; i++) await c.delete(left[i]);
}
const PAGES = ['/platform.html', '/projects.html'];
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const versioned = url.pathname.startsWith('/assets/') && (url.searchParams.has('v') || url.pathname.startsWith('/assets/vendor/'));
  if (versioned) {
    e.respondWith(caches.open(CACHE).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) { await c.put(req, res.clone()); trim(c, req).catch(() => {}); }
      return res;
    }));
    return;
  }
  if (req.mode === 'navigate' && PAGES.includes(url.pathname)) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      const net = fetch(req).then((res) => { if (res.ok) c.put(url.pathname, res.clone()); return res; });
      const old = await c.match(url.pathname);
      if (!old) return net;
      const timeout = new Promise((r) => setTimeout(() => r(null), 4000));
      try { return (await Promise.race([net, timeout])) || old; } catch (_) { return old; }
    })());
  }
});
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
