/* Keeps a copy of the whole app, so it works without a connection. The build fills in the two constants. */
const CACHE = 'move-first-__VERSION__', FILES = __FILES__;
// Some servers add a Vary header, which would make saved files look like different ones.
const SAVED = { cacheName: CACHE, ignoreVary: true };

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k.startsWith('move-first-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (e.request.mode === 'navigate') {
    // The newest version when there is a connection, the saved one when there isn't or it is slow.
    const saved = () => caches.match('/', SAVED).then((r) => r ?? Response.error());
    const slow = new Promise((ok) => setTimeout(ok, 3000)).then(saved);
    e.respondWith(Promise.race([fetch(e.request).then((r) => (r.ok ? r : saved())).catch(saved), slow]));
  } else e.respondWith(caches.match(e.request, SAVED).then((r) => r ?? fetch(e.request)));
});
