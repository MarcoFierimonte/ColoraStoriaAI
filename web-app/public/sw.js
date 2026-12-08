const CACHE_VERSION = '__CS_SW_VERSION__';
const CACHE_NAME = `coloraricordi-shell-${CACHE_VERSION}`;
const OFFLINE_URL = '/offline.html';
const PRECACHE_URLS = [
  OFFLINE_URL,
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                (key.startsWith('coloraricordi-') ||
                  key.startsWith('colorastoria-')) &&
                key !== CACHE_NAME
            )
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isCacheableHtmlResponse(response) {
  if (!response || !response.ok || response.type !== 'basic') {
    return false;
  }
  const contentType = response.headers.get('content-type') || '';
  return contentType.toLowerCase().includes('text/html');
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return;
  if (url.pathname === '/sw.js') return;

  if (request.mode === 'navigate') {
    const isAdminRoute =
      url.pathname === '/admin' || url.pathname.startsWith('/admin/');

    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (!isAdminRoute && !url.search && isCacheableHtmlResponse(response)) {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(url.pathname, response.clone());
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          if (!isAdminRoute && !url.search) {
            const cachedRoute = await cache.match(url.pathname);
            if (cachedRoute) return cachedRoute;
            const cachedRoot = await cache.match('/');
            if (cachedRoot) return cachedRoot;
          }
          const offlineFallback = await cache.match(OFFLINE_URL);
          if (offlineFallback) return offlineFallback;
          return new Response(
            'Sei offline. Controlla la connessione internet e riprova.',
            {
              status: 503,
              headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            }
          );
        })
    );
    return;
  }

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response && response.ok && response.type === 'basic') {
          await cache.put(request, response.clone());
        }
        return response;
      })
    );
    return;
  }

  if (
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/favicon.svg' ||
    url.pathname === '/manifest.webmanifest'
  ) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request).then(async (response) => {
          if (response && response.ok && response.type === 'basic') {
            await cache.put(request, response.clone());
          }
          return response;
        });

        if (cached) {
          event.waitUntil(networkPromise.catch(() => undefined));
          return cached;
        }

        return networkPromise;
      })
    );
  }
});
