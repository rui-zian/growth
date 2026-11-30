'use strict';

const scope = self.registration.scope;
const family = 'growth-pwa:' + scope + ':';
const cacheName = family + '2';
const index = new URL('index.html', scope).href;
const assets = [
  'index.html', 'style.css', 'app.js', 'manifest.json',
  'apple-touch-icon.png', 'icon-192.png', 'icon-512.png'
].map((path) => new URL(path, scope).href);

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) =>
    cache.addAll(assets.map((url) => new Request(url, { cache: 'reload' })))
  ));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(family) && key !== cacheName) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const path = url.origin + url.pathname;
  if (request.mode === 'navigate' && (path === scope || path === index)) {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      return (await cache.match(index)) ?? fetch(request);
    })());
  } else if (assets.includes(url.href)) {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      return (await cache.match(request)) ?? fetch(request);
    })());
  }
});
