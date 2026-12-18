(function () {
  'use strict';

  if (!('serviceWorker' in navigator)) {
    console.info('PWA: browser ini tidak mendukung Service Worker.');
    return;
  }
  if (!/^https?:$/.test(window.location.protocol)) {
    console.info('PWA: Service Worker memerlukan HTTPS atau localhost.');
    return;
  }

  window.addEventListener('load', function () {
    var serviceWorkerUrl = new URL('./sw.js', document.baseURI);
    navigator.serviceWorker.register(serviceWorkerUrl.href, {
      scope: new URL('./', document.baseURI).pathname
    }).catch(function (error) {
      console.error('PWA: pendaftaran Service Worker gagal.', error);
    });
  }, { once: true });
})();
