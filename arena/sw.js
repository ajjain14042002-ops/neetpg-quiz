// AIR 5000 Arena Offline Service Worker
// App shell: network-first, with offline fallback.
// Versioned question banks and images: cache-first; a new version URL fetches fresh data.
const CACHE_NAME = 'air5000-v20270102overseas3';
const VERSION = 'v=20270102overseas3';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './doubts_resolved.json',
  './img/b_acb86f56d2be8a.jpg',
  './img/b_4e7f973eb13be0.jpg',
  './img/b_8bb8c3ee92694e.jpg',
  './icon-192.png',
  './icon-512.png',
  './bank.json?' + VERSION,
  './bank_neetpg.json?' + VERSION,
  './bank_beyond_pyq.json?' + VERSION,
  './bank_inicet.json?' + VERSION,
  './bank_upsccms.json?' + VERSION,
  './bank_amc.json?' + VERSION,
  './bank_pres.json?' + VERSION,
  './bank_plab.json?' + VERSION,
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Reuse data already fetched by the page during this first load.
    await Promise.all(CORE_ASSETS.map(async (asset) => {
      const url = new URL(asset, self.registration.scope).href;
      if (asset.includes('.json?') && await cache.match(url)) return;
      const res = await fetch(new Request(url, { cache: 'no-cache' }));
      if (!res.ok) throw new Error('Could not cache ' + asset + ': HTTP ' + res.status);
      await cache.put(url, res);
    }));
    // Keep previously viewed images available after an update, including offline.
    const oldKeys = (await caches.keys()).filter((k) => k.startsWith('air5000-') && k !== CACHE_NAME);
    for (const k of oldKeys) {
      const old = await caches.open(k);
      for (const req of await old.keys()) {
        const u = new URL(req.url);
        if (/\.(?:png|jpe?g|webp|gif|svg)$/i.test(u.pathname) && !(await cache.match(req))) {
          const res = await old.match(req);
          if (res) await cache.put(req, res);
        }
      }
    }
    await self.skipWaiting();
  })());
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
      await cache.put(req, res.clone()).catch(() => {});
      const u = new URL(req.url);
      const scope = new URL(self.registration.scope);
      if (u.pathname === scope.pathname + 'index.html' || u.pathname === scope.pathname) {
        await cache.put(new URL('./index.html', self.registration.scope).href, res.clone()).catch(() => {});
      }
      return res;
    }
    if (res && res.status < 500) return res;
    const cached = await cache.match(req, { ignoreSearch: true });
    if (cached) return cached;
    if (res) return res;
  } catch (e) {}
  const cached = await cache.match(req, { ignoreSearch: true });
  if (cached) return cached;
  const u = new URL(req.url);
  const scope = new URL(self.registration.scope);