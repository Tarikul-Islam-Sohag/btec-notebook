const CACHE_NAME = 'btec-notebook-shell-v5';
const SHELL_ASSETS = ['/', '/index.html', '/icon.svg', '/icon-192.png', '/icon-512.png', '/manifest.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Network-first strategy that also caches JS/CSS/SPA navigations for real offline PWA loads
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (
    url.pathname.startsWith('/healthz') ||
    url.pathname.startsWith('/download/') ||
    url.pathname.startsWith('/.well-known/') ||
    url.pathname.startsWith('/proxy-drive-pdf')
  ) {
    return;
  }

  const isNav = event.request.mode === 'navigate';
  const isStatic =
    url.pathname === '/' ||
    url.pathname.startsWith('/assets/') ||
    /\.(js|mjs|css|png|svg|webp|woff2?)$/i.test(url.pathname);

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.ok && (isNav || isStatic)) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(event.request);
        if (cached) return cached;
        if (isNav) {
          return (await caches.match('/')) || (await caches.match('/index.html'));
        }
        return Response.error();
      })
  );
});
