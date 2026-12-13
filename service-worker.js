// FindIt service worker: prefer fresh files, fall back to cache when offline.
const CACHE_NAME = 'findit-v5';
const APP_FILES = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './firebase.js',
  './manifest.webmanifest?v=7',
  './icon.svg',
  './assets/Gemini_Generated_Image_jxcqs3jxcqs3jxcq%20(1).png?v=7'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_FILES))
      .catch(error => console.warn('FindIt precache incomplete:', error))
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(key => key.startsWith('findit-') && key !== CACHE_NAME)
        .map(key => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Let Firebase, Cloudinary, Google Fonts and other third-party services use the network directly.
  if (url.origin !== self.location.origin) return;

  // Network-first prevents stale HTML/JS/CSS from hiding new deployments.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      const freshResponse = await fetch(request);
      if (freshResponse && freshResponse.ok) {
        await cache.put(request, freshResponse.clone());
      }
      return freshResponse;
    } catch (error) {
      const cachedResponse = await cache.match(request);
      if (cachedResponse) return cachedResponse;

      if (request.mode === 'navigate') {
        return (await cache.match('./index.html')) || Response.error();
      }
      return Response.error();
    }
  })());
});
