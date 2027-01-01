// Réseau d'abord, copie locale si le réseau est absent ou trop lent (sous-sol de bar).
const CACHE = 'flechettes-1';
const SHELL = ['/', '/app.js', '/engine.js', '/style.css', '/manifest.webmanifest', '/icon.svg', '/icon-180.png',
  '/fonts/barlow-condensed-latin-500-normal.woff2', '/fonts/barlow-condensed-latin-700-normal.woff2'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((k) => Promise.all(k.filter((x) => x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  const net = fetch(e.request).then(async (r) => {
    if (r.ok) await (await caches.open(CACHE)).put(url.pathname, r.clone());
    return r;
  });
  e.waitUntil(net.catch(() => {}));
  e.respondWith((async () => {
    const hit = await caches.match(url.pathname);
    if (!hit) return net;
    const slow = new Promise((r) => setTimeout(r, 2500, hit));
    return Promise.race([net.catch(() => hit), slow]);
  })());
});
