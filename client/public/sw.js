const CACHE_NAME = 'sgkpp-shell-v4';
const APP_SHELL = [
  '/', '/index.html', '/manifest.webmanifest?v=shree-sundha-plast-v2',
  '/icons/icon-192.png?v=shree-sundha-plast-v1', '/icons/icon-512.png?v=shree-sundha-plast-v1',
  '/icons/icon-512-maskable.png?v=shree-sundha-plast-v1', '/icons/apple-touch-icon.png?v=shree-sundha-plast-v1',
  '/icons/app-logo-transparent.png?v=shree-sundha-plast-v2',
  '/icons/apple-startup-1170x2532-day.png?v=shree-sundha-plast-v2', '/icons/apple-startup-1170x2532-night.png?v=shree-sundha-plast-v2',
  '/icons/apple-startup-1179x2556-day.png?v=shree-sundha-plast-v2', '/icons/apple-startup-1179x2556-night.png?v=shree-sundha-plast-v2',
  '/icons/apple-startup-1206x2622-day.png?v=shree-sundha-plast-v2', '/icons/apple-startup-1206x2622-night.png?v=shree-sundha-plast-v2',
  '/icons/apple-startup-1284x2778-day.png?v=shree-sundha-plast-v2', '/icons/apple-startup-1284x2778-night.png?v=shree-sundha-plast-v2',
  '/icons/apple-startup-1290x2796-day.png?v=shree-sundha-plast-v2', '/icons/apple-startup-1290x2796-night.png?v=shree-sundha-plast-v2'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('sgkpp-shell-') && key !== CACHE_NAME).map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Catalog, stock, pickup slots, sessions, orders, and admin data always go
  // directly to the network and never enter a service worker cache.
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(response => {
      if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put('/index.html', response.clone()));
      return response;
    }).catch(async () => (await caches.match('/index.html')) || Response.error()));
    return;
  }

  if (['script', 'style', 'image', 'font'].includes(request.destination)) {
    event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
      if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone()));
      return response;
    })));
  }
});
