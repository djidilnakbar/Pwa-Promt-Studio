/* Obrolan-apps: satu pusat akses instalasi di Setelan > Lainnya. */
(function () {
  'use strict';

  var deferredPrompt = null;
  var installRow = null;
  var installStatus = null;
  var installed = false;
  var iosSafari = /iPhone|iPad|iPod/i.test(navigator.userAgent || '') ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  function isStandalone() {
    try {
      if (window.matchMedia &&
          window.matchMedia('(display-mode: standalone)').matches) {
        return true;
      }
    } catch (error) {
      /* Gunakan pemeriksaan iOS di bawah sebagai fallback. */
    }
    return navigator.standalone === true;
  }

  function setStatus(message, isInstalled) {
    if (!installRow || !installStatus) return;
    installStatus.textContent = message;
    installRow.setAttribute('aria-disabled', isInstalled ? 'true' : 'false');
    installRow.classList.toggle('pwa-installed', !!isInstalled);
    installed = !!isInstalled;
  }

  function showInstalledState() {
    deferredPrompt = null;
    setStatus('Terpasang di perangkat ini.', true);
  }

  function refreshInstallState() {
    if (installed || isStandalone()) {
      showInstalledState();
      return;
    }
    if (deferredPrompt) {
      setStatus('Siap dipasang. Ketuk untuk melanjutkan.', false);
    } else if (iosSafari) {
      setStatus('Ketuk untuk melihat cara menambahkan ke Layar Utama.', false);
    } else {
      setStatus('Ketuk untuk melihat status dan petunjuk instalasi.', false);
    }
  }

  function showManualInstructions() {
    if (iosSafari) {
      setStatus(
        'Di iPhone/iPad: ketuk Bagikan, lalu pilih Tambah ke Layar Utama.',
        false
      );
      return;
    }

    if (!window.isSecureContext) {
      setStatus(
        'Instalasi PWA memerlukan HTTPS atau localhost. Buka situs melalui koneksi aman.',
        false
      );
      return;
    }

    if (!('serviceWorker' in navigator)) {
      setStatus(
        'Browser ini tidak mendukung service worker. Coba browser yang mendukung PWA.',
        false
      );
      return;
    }

    setStatus(
      'Prompt belum tersedia. Periksa HTTPS/localhost, manifest valid, dan service worker aktif. Jika tersedia, gunakan menu browser lalu pilih Instal aplikasi atau Tambahkan ke layar utama.',
      false
    );
  }

  function requestInstall() {
    if (installed || isStandalone()) {
      showInstalledState();
      return;
    }

    if (!deferredPrompt) {
      showManualInstructions();
      return;
    }

    var promptEvent = deferredPrompt;
    deferredPrompt = null;

    try {
      /* Dipanggil langsung dari aktivasi pengguna; event hanya dapat dipakai sekali. */
      var promptPromise = promptEvent.prompt();
      Promise.resolve(promptPromise)
        .then(function () {
          return promptEvent.userChoice;
        })
        .then(function (choice) {
          if (choice && choice.outcome === 'accepted') {
            setStatus(
              'Permintaan diterima browser. Status Terpasang akan muncul setelah instalasi dikonfirmasi.',
              false
            );
          } else {
            setStatus(
              'Instalasi dibatalkan. Ketuk baris ini lagi untuk melihat petunjuk instalasi.',
              false
            );
          }
        })
        .catch(function () {
          setStatus(
            'Browser tidak dapat membuka dialog instalasi. Coba menu browser atau periksa persyaratan PWA.',
            false
          );
        });
    } catch (error) {
      setStatus(
        'Browser tidak dapat membuka dialog instalasi. Coba menu browser atau periksa persyaratan PWA.',
        false
      );
    }
  }

  function onInstallClick(event) {
    if (event) event.preventDefault();
    requestInstall();
  }

  function onInstallKeydown(event) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    requestInstall();
  }

  function bindInstallRow() {
    installRow = document.getElementById('pwaInstallRow');
    installStatus = document.getElementById('pwaInstallStatus');
    if (!installRow || !installStatus) return;

    installRow.addEventListener('click', onInstallClick);
    installRow.addEventListener('keydown', onInstallKeydown);
    refreshInstallState();
  }

  /* Listener harus aktif sinkron sedini mungkin di head. */
  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    if (installed || isStandalone()) return;
    deferredPrompt = event;
    if (installRow) {
      setStatus('Siap dipasang. Ketuk untuk melanjutkan.', false);
    }
  });

  window.addEventListener('appinstalled', showInstalledState);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindInstallRow, { once: true });
  } else {
    bindInstallRow();
  }

  window.addEventListener('pageshow', refreshInstallState);

  try {
    var displayMode = window.matchMedia('(display-mode: standalone)');
    if (displayMode.addEventListener) {
      displayMode.addEventListener('change', refreshInstallState);
    } else if (displayMode.addListener) {
      displayMode.addListener(refreshInstallState);
    }
  } catch (error) {
    /* Deteksi standalone tetap dilakukan saat halaman dibuka dan pageshow. */
  }
})();