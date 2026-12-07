const cachePrefix = 'campushr-offline-';
// Bump the cache version when offline.html changes.
const cacheName = `${cachePrefix}v1`;
const offlinePage = '/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(cacheName).then((cache) => cache.add(offlinePage)),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith(cachePrefix) && key !== cacheName)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.mode !== 'navigate') return;

  const url = new URL(request.url);
  if (
    url.origin !== self.location.origin ||
    /^\/(api|socket\.io|uploads)(\/|$)/.test(url.pathname)
  ) {
    return;
  }

  // Only the public offline page is stored. App pages and data always go through the network.
  event.respondWith(
    fetch(request).catch(async () => {
      const fallback = await caches.match(offlinePage, { cacheName });
      return fallback ?? Response.error();
    }),
  );
});
