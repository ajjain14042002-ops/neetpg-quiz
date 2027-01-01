// AIR 5000 Arena Offline Service Worker
// App shell: network-first, with offline fallback.
// Versioned question banks and images: cache-first; a new version URL fetches fresh data.
const CACHE_NAME = 'air5000-v20270101audit174';
const VERSION = 'v=20270101audit174';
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
  if (u.pathname === scope.pathname || u.pathname === scope.pathname + 'index.html') {
    const shell = await cache.match('./index.html') || await cache.match('./');
    if (shell) return shell;
  }
  return new Response('Offline — app not yet cached', { status: 503, statusText: 'Offline' });
}

async function doubtFeedFetch(cache) {
  const url = new URL('./doubts_resolved.json', self.registration.scope).href;
  try {
    const res = await fetch(new Request(url + '?t=' + Date.now(), { cache: 'no-store' }));
    if (res && res.ok) {
      await cache.put(url, res.clone()).catch(() => {});
      return res;
    }
    const cached = await cache.match(url, { ignoreSearch: true });
    if (cached) return cached;
    return res;
  } catch (e) {
    const cached = await cache.match(url, { ignoreSearch: true });
    return cached || new Response('Offline — answers not yet cached', { status: 503, statusText: 'Offline' });
  }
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

  // Answers can be published independently of app releases.
  if (url.pathname.endsWith('/doubts_resolved.json')) {
    event.respondWith(caches.open(CACHE_NAME).then((cache) => doubtFeedFetch(cache)));
    return;
  }

  const isJson = url.pathname.endsWith('.json');
  const isImage = url.pathname.includes('/img/') || /\.(?:png|jpe?g|webp|gif|svg)$/i.test(url.pathname);
  if (!isJson && !isImage) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(req, { ignoreSearch: false });
    if (cached) return cached;
    try {
      const res = await fetch(req);
      if (res && res.ok) {
        await cache.put(req, res.clone()).catch(() => {});
        return res;
      }
      const fallback = await cache.match(req, { ignoreSearch: true });
      return fallback || res;
    } catch (e) {
      const fallback = await cache.match(req, { ignoreSearch: true });
      return fallback || new Response('Offline — asset not yet cached', { status: 503, statusText: 'Offline' });
    }
  })());
});
