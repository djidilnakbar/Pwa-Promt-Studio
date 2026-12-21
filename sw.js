/* Service worker Prompt PWA Studio: cache shell dan fallback offline. */
'use strict';

var CACHE_PREFIX = 'prompt-pwa-';
var CACHE_VERSION = 'v3.0.3';
var SHELL_CACHE = CACHE_PREFIX + 'shell-' + CACHE_VERSION;

/* Wajib: satu kegagalan membuat install gagal agar terlihat saat pengujian. */
var REQUIRED_FILES = [
  './',
  './offline.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png'
];
/* Opsional: kegagalan diabaikan. */
var OPTIONAL_FILES = [
  './index.html',
  './icons/icon.svg',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png'
];

/* Respons hasil redirect tidak boleh dipakai untuk navigasi, jadi disalin menjadi respons biasa. */
function cleanResponse(response) {
  if (!response.redirected) return Promise.resolve(response);
  return response.blob().then(function (body) {
    return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
  });
}

function precache(cache, url) {
  return fetch(new Request(url, { cache: 'reload' })).then(function (response) {
    if (!response || !response.ok) throw new Error('Precache gagal: ' + url + ' (' + (response ? response.status : 'tanpa respons') + ')');
    return cleanResponse(response);
  }).then(function (response) {
    return cache.put(url, response);
  });
}

self.addEventListener('install', function (event) {
  self.skipWaiting();
  event.waitUntil(
    caches.open(SHELL_CACHE).then(function (cache) {
      return Promise.all(REQUIRED_FILES.map(function (url) { return precache(cache, url); })).then(function () {
        return Promise.all(OPTIONAL_FILES.map(function (url) { return precache(cache, url).catch(function () {}); }));
      });
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (key) {
        return (key.indexOf(CACHE_PREFIX) === 0 || key.indexOf('pps-shell-') === 0 || key.indexOf('pps-runtime-') === 0) && key !== SHELL_CACHE;
      }).map(function (key) {
        return caches.delete(key);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

function offlineFallback(request) {
  return caches.match(request, { ignoreSearch: true }).then(function (cached) {
    return cached || caches.match('./');
  }).then(function (cached) {
    return cached || caches.match('./offline.html');
  }).then(function (cached) {
    return cached || new Response('Anda sedang offline.', {
      status: 503,
      statusText: 'Service Unavailable',
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  });
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;

  var requestUrl = new URL(request.url);
  if (requestUrl.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    var scopePath = new URL(self.registration.scope).pathname;
    var isShell = requestUrl.pathname === scopePath || requestUrl.pathname === scopePath + 'index.html';
    event.respondWith(
      fetch(request).then(function (response) {
        if (isShell && response && response.ok && response.type === 'basic' && !response.redirected) {
          var copy = response.clone();
          caches.open(SHELL_CACHE).then(function (cache) { return cache.put(request, copy); }).catch(function () {});
        }
        return response;
      }).catch(function () {
        return offlineFallback(request);
      })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(function (cachedResponse) {
      if (cachedResponse) return cachedResponse;
      return fetch(request).then(function (response) {
        if (response && response.ok && response.type === 'basic') {
          var copy = response.clone();
          caches.open(SHELL_CACHE).then(function (cache) { return cache.put(request, copy); }).catch(function () {});
        }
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
