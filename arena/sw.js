// AIR 5000 Arena Offline Service Worker
// App shell (index.html / navigations): NETWORK-FIRST so installed iPhone Home Screen PWAs get fresh updates when online,
// falling back to cache when offline. QBank JSON shards & images: cache-first with background refresh (fast + offline).
const CACHE_NAME = 'air5000-v20261226essential';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './bank.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('air5000-') && k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function networkFirst(req, cache) {
  try {
    const res = await fetch(req, { cache: 'no-cache' });
    if (res && res.ok) {
      cache.put(req, res.clone()).catch(() => {});
      // keep the plain ./index.html entry fresh too, so offline opens get the latest shell
      const u = new URL(req.url);
      if (u.pathname.endsWith('/index.html') || u.pathname.endsWith('/arena/') || u.pathname.endsWith('/arena')) {
        cache.put('./index.html', res.clone()).catch(() => {});
      }
      return res;
    }
    if (res) return res;
  } catch (e) {}
  const cached = await cache.match(req, { ignoreSearch: true }) || await cache.match('./index.html') || await cache.match('./');
  return cached || new Response('Offline — app not yet cached', { status: 503, statusText: 'Offline' });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isShell = req.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/');
  if (isShell) {
    event.respondWith(caches.open(CACHE_NAME).then((cache) => networkFirst(req, cache)));
    return;
  }

  const isCacheable =
    url.pathname.endsWith('.json') ||
    url.pathname.includes('/img/') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.webp') ||
    url.pathname.endsWith('.jpg') ||
    url.pathname.endsWith('.jpeg');

  if (!isCacheable) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: false }) || await cache.match(req, { ignoreSearch: true });
      const fetchPromise = fetch(req).then((res) => {
        if (res && res.ok) {
          cache.put(req, res.clone()).catch(() => {});
        }
        return res;
      }).catch(() => null);

      if (cached) {
        event.waitUntil(fetchPromise);
        return cached;
      }
      const netRes = await fetchPromise;
      if (netRes) return netRes;
      return new Response('Offline — asset not yet cached', { status: 503, statusText: 'Offline' });
    })
  );
});
