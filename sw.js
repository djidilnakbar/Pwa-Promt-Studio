/* Service worker Prompt PWA Studio: cache shell dan fallback offline. */
'use strict';

var CACHE_PREFIX = 'prompt-pwa-';
var CACHE_VERSION = 'v2.2.0';
var SHELL_CACHE = CACHE_PREFIX + 'shell-' + CACHE_VERSION;
var SHELL_FILES = [
  './',
  './index.html',
  './manifest.json',
  './offline.html',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(function (cache) {
      return cache.addAll(SHELL_FILES);
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (key) {
        return ((key.indexOf(CACHE_PREFIX) === 0) || key.indexOf('pps-shell-') === 0 || key.indexOf('pps-runtime-') === 0) && key !== SHELL_CACHE;
      }).map(function (key) {
        return caches.delete(key);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;

  var requestUrl = new URL(request.url);
  if (requestUrl.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).then(function (response) {
        if (response && response.ok && response.type === 'basic') {
          var pageCopy = response.clone();
          caches.open(SHELL_CACHE).then(function (cache) {
            return cache.put(request, pageCopy);
          }).catch(function () {});
        }
        return response;
      }).catch(function () {
        return caches.match(request, { ignoreSearch: true }).then(function (samePage) {
          return samePage || caches.match('./index.html');
        }).then(function (cachedPage) {
          return cachedPage || caches.match('./offline.html');
        });
      })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(function (cachedResponse) {
      if (cachedResponse) return cachedResponse;
      return fetch(request).then(function (response) {
        if (!response || !response.ok || response.type !== 'basic') return response;
        var responseCopy = response.clone();
        caches.open(SHELL_CACHE).then(function (cache) {
          cache.put(request, responseCopy).catch(function () {});
        });
        return response;
      });
    }).catch(function () {
      return new Response('Aset tidak tersedia saat offline.', {
        status: 503,
        statusText: 'Service Unavailable',
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    })
  );
});
