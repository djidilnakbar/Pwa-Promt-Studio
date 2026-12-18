/* Prompt PWA service worker: cache shell same-origin dan fallback offline. */
'use strict';

var CACHE_VERSION = 'prompt-pwa-v2';
var SHELL_CACHE = CACHE_VERSION + '-shell';
var RUNTIME_CACHE = CACHE_VERSION + '-runtime';

var SHELL_FILES = [
  './',
  './index.html',
  './offline.html',
  './manifest.webmanifest',
  './pwa-install.css',
  './pwa-install.js',
  './pwa-register.js',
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
      var urls = SHELL_FILES.map(function (path) {
        return new URL(path, self.registration.scope).href;
      });
      return cache.addAll(urls);
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (cacheNames) {
      return Promise.all(cacheNames.map(function (cacheName) {
        var isLegacyAppCache = cacheName.indexOf('pps-shell-') === 0 ||
          cacheName.indexOf('pps-runtime-') === 0;
        var isOldPromptPwaCache = cacheName.indexOf('prompt-pwa-') === 0 &&
          cacheName !== SHELL_CACHE && cacheName !== RUNTIME_CACHE;
        if (isLegacyAppCache || isOldPromptPwaCache) {
          return caches.delete(cacheName);
        }
        return Promise.resolve(false);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

function isCacheableSameOriginResponse(response, requestUrl) {
  return Boolean(
    response &&
    response.ok &&
    response.type === 'basic' &&
    requestUrl.origin === self.location.origin
  );
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (!request || request.method !== 'GET') return;

  var requestUrl = new URL(request.url);
  if (requestUrl.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(function () {
        return caches.match(request).then(function (cachedPage) {
          if (cachedPage) return cachedPage;
          return caches.match(new URL('./index.html', self.registration.scope).href)
            .then(function (cachedIndex) {
              return cachedIndex || caches.match(
                new URL('./offline.html', self.registration.scope).href
              );
            });
        });
      })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(function (cachedResponse) {
      if (cachedResponse) return cachedResponse;

      return fetch(request).then(function (networkResponse) {
        if (!isCacheableSameOriginResponse(networkResponse, requestUrl)) {
          return networkResponse;
        }
        var responseCopy = networkResponse.clone();
        return caches.open(RUNTIME_CACHE).then(function (cache) {
          return cache.put(request, responseCopy).then(function () {
            return networkResponse;
          });
        });
      });
    })
  );
});
