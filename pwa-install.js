(function () {
  'use strict';

  var deferredPrompt = null;
  var isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var isStandalone = Boolean(
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    navigator.standalone === true
  );

  var pageLoaded = false;
  var displayDelayElapsed = false;
  var installed = isStandalone;
  var state = 'hidden';
  var notice = null;
  var progressFill = null;
  var installButton = null;
  var timerId = null;
  var displayTimerId = null;
  var entranceFallbackTimerId = null;
  var exitFallbackTimerId = null;
  var dragResetTimerId = null;
  var deadline = 0;
  var countdownStarted = false;
  var progressAnimation = null;
  var entranceAnimation = null;
  var exitAnimation = null;
  var pointerState = null;
  var suppressClickUntil = 0;
  var reduceMotion = Boolean(
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  function createSvgIcon() {
    var namespace = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(namespace, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');

    var path = document.createElementNS(namespace, 'path');
    path.setAttribute('d', 'M12 3v12m-5-5 5 5 5-5M5 20h14');
    svg.appendChild(path);
    return svg;
  }

  function createNotice(manual) {
    var card = document.createElement('div');
    card.className = 'pwa-install-notice' + (manual ? ' is-manual' : '');
    card.setAttribute('role', 'status');
    card.setAttribute('aria-live', 'polite');
    card.setAttribute('aria-atomic', 'true');
    card.setAttribute('aria-hidden', 'true');
    card.setAttribute('inert', '');
    card.hidden = true;

    var iconWrap = document.createElement('span');
    iconWrap.className = 'pwa-install-icon';
    iconWrap.appendChild(createSvgIcon());

    var text = document.createElement('span');
    text.className = 'pwa-install-text';
    text.textContent = manual
      ? 'Bagikan, lalu Tambah ke Layar Utama'
      : 'Pasang aplikasi ini';

    card.appendChild(iconWrap);
    card.appendChild(text);

    var button = null;
    if (!manual) {
      button = document.createElement('button');
      button.type = 'button';
      button.className = 'pwa-install-action';
      button.textContent = 'Install';
      button.setAttribute('aria-label', 'Install Prompt PWA');
      card.appendChild(button);
    }

    var track = document.createElement('span');
    track.className = 'pwa-install-progress-track';
    track.setAttribute('aria-hidden', 'true');
    var fill = document.createElement('span');
    fill.className = 'pwa-install-progress-fill';
    track.appendChild(fill);
    card.appendChild(track);

    return { card: card, button: button, fill: fill };
  }

  function hideImmediately() {
    if (!notice) return;
    var cardToRemove = notice;
    cardToRemove.hidden = true;
    cardToRemove.setAttribute('aria-hidden', 'true');
    cardToRemove.setAttribute('inert', '');
    cardToRemove.style.pointerEvents = 'none';
    cardToRemove.style.willChange = 'auto';
    if (cardToRemove.parentNode) cardToRemove.parentNode.removeChild(cardToRemove);
    notice = null;
    progressFill = null;
    installButton = null;
  }

  function cleanupPointerListeners() {
    if (!notice) return;
    notice.removeEventListener('pointerdown', onPointerDown);
    notice.removeEventListener('pointermove', onPointerMove);
    notice.removeEventListener('pointerup', onPointerUp);
    notice.removeEventListener('pointercancel', onPointerCancel);
    notice.removeEventListener('lostpointercapture', onPointerCancel);
    notice.removeEventListener('click', onNoticeClickCapture, true);

    if (pointerState && pointerState.pointerId != null && notice.hasPointerCapture &&
        notice.hasPointerCapture(pointerState.pointerId)) {
      try { notice.releasePointerCapture(pointerState.pointerId); } catch (error) {}
    }
    pointerState = null;
  }

  function closeNotification(reason, swipeX, swipeY) {
    if (state === 'closed' || state === 'closing') {
      if (reason === 'appinstalled') {
        if (timerId !== null) window.clearTimeout(timerId);
        if (displayTimerId !== null) window.clearTimeout(displayTimerId);
        if (entranceFallbackTimerId !== null) window.clearTimeout(entranceFallbackTimerId);
        if (exitFallbackTimerId !== null) window.clearTimeout(exitFallbackTimerId);
        if (dragResetTimerId !== null) window.clearTimeout(dragResetTimerId);
        timerId = null;
        displayTimerId = null;
        entranceFallbackTimerId = null;
        exitFallbackTimerId = null;
        dragResetTimerId = null;
        if (progressAnimation) {
          try { progressAnimation.cancel(); } catch (error) {}
          progressAnimation = null;
        }
        if (entranceAnimation) {
          try { entranceAnimation.cancel(); } catch (error) {}
          entranceAnimation = null;
        }
        if (exitAnimation) {
          try { exitAnimation.cancel(); } catch (error) {}
          exitAnimation = null;
        }
        cleanupPointerListeners();
        hideImmediately();
      }
      return;
    }
    state = 'closed';

    if (timerId !== null) {
      window.clearTimeout(timerId);
      timerId = null;
    }
    if (displayTimerId !== null) {
      window.clearTimeout(displayTimerId);
      displayTimerId = null;
    }
    if (entranceFallbackTimerId !== null) {
      window.clearTimeout(entranceFallbackTimerId);
      entranceFallbackTimerId = null;
    }
    if (exitFallbackTimerId !== null) {
      window.clearTimeout(exitFallbackTimerId);
      exitFallbackTimerId = null;
    }
    if (dragResetTimerId !== null) {
      window.clearTimeout(dragResetTimerId);
      dragResetTimerId = null;
    }

    if (progressAnimation) {
      try { progressAnimation.cancel(); } catch (error) {}
      progressAnimation = null;
    }
    if (entranceAnimation) {
      try { entranceAnimation.cancel(); } catch (error) {}
      entranceAnimation = null;
    }
    if (exitAnimation) {
      try { exitAnimation.cancel(); } catch (error) {}
      exitAnimation = null;
    }

    cleanupPointerListeners();

    if (!notice) return;
    notice.style.pointerEvents = 'none';
    notice.setAttribute('aria-hidden', 'true');
    notice.setAttribute('inert', '');

    if (reason !== 'swipe' || reduceMotion) {
      hideImmediately();
      return;
    }

    var dx = Number.isFinite(swipeX) ? swipeX : 0;
    var dy = Number.isFinite(swipeY) ? swipeY : -80;
    var currentOpacity = notice.style.opacity ? Number.parseFloat(notice.style.opacity) : 1;
    if (!Number.isFinite(currentOpacity)) currentOpacity = 1;
    var distance = Math.max(window.innerWidth, window.innerHeight) + 100;
    var endX = dx;
    var endY = dy;

    if (Math.abs(dx) >= Math.abs(dy)) {
      endX = dx < 0 ? -distance : distance;
    } else {
      endY = dy < 0 ? -distance : distance;
    }

    notice.style.willChange = 'transform, opacity';
    if (typeof notice.animate === 'function') {
      try {
        exitAnimation = notice.animate([
          { transform: 'translate3d(calc(-50% + ' + dx + 'px), ' + dy + 'px, 0) scale(1)', opacity: currentOpacity },
          { transform: 'translate3d(calc(-50% + ' + endX + 'px), ' + endY + 'px, 0) scale(.98)', opacity: 0 }
        ], {
          duration: 300,
          easing: 'cubic-bezier(.4, 0, 1, 1)',
          fill: 'forwards'
        });
        exitAnimation.finished.then(hideImmediately, hideImmediately);
        return;
      } catch (error) {
        exitAnimation = null;
      }
    }

    notice.style.transition = 'transform 300ms cubic-bezier(.4, 0, 1, 1), opacity 300ms cubic-bezier(.4, 0, 1, 1)';
    requestAnimationFrame(function () {
      if (!notice || state !== 'closed') return;
      notice.style.transform = 'translate3d(' + endX + 'px, ' + endY + 'px, 0) scale(.98)';
      notice.style.opacity = '0';
      exitFallbackTimerId = window.setTimeout(function () {
        exitFallbackTimerId = null;
        hideImmediately();
      }, 300);
    });
  }

  function scheduleDeadlineCheck() {
    if (state !== 'visible' || deadline <= 0) return;
    var remaining = deadline - performance.now();
    if (remaining <= 0) {
      timerId = null;
      closeNotification('timeout');
      return;
    }
    timerId = window.setTimeout(scheduleDeadlineCheck, remaining);
  }

  function startCountdown() {
    if (countdownStarted || state !== 'visible') return;
    countdownStarted = true;

    requestAnimationFrame(function () {
      if (state !== 'visible' || !progressFill) return;

      var startTime = performance.now();
      deadline = startTime + 2000;
      progressFill.style.transform = 'scaleX(1)';
      progressFill.style.transformOrigin = 'left center';

      if (typeof progressFill.animate === 'function') {
        try {
          progressAnimation = progressFill.animate([
            { transform: 'scaleX(1)' },
            { transform: 'scaleX(0)' }
          ], {
            duration: 2000,
            easing: 'linear',
            fill: 'forwards'
          });
        } catch (error) {
          progressAnimation = null;
        }
      }

      if (!progressAnimation) {
        progressFill.style.setProperty('transition', 'none', 'important');
        progressFill.style.transform = 'scaleX(1)';
        requestAnimationFrame(function () {
          if (state !== 'visible' || !progressFill) return;
          progressFill.style.setProperty('transition', 'transform 2000ms linear', 'important');
          progressFill.style.transform = 'scaleX(0)';
        });
      }

      scheduleDeadlineCheck();
    });
  }

  function onInstallClick(event) {
    event.preventDefault();
    event.stopPropagation();

    if (state !== 'visible' || !deferredPrompt) {
      closeNotification('install');
      return;
    }

    var promptEvent = deferredPrompt;
    deferredPrompt = null;
    closeNotification('install');

    try {
      var promptResult = promptEvent.prompt();
      Promise.resolve(promptResult)
        .then(function () {
          return promptEvent.userChoice;
        })
        .catch(function () {
          /* Prompt dapat ditolak browser; kartu tetap tertutup sampai kunjungan berikutnya. */
        });
    } catch (error) {
      /* Browser menolak pemanggilan prompt; kartu tetap tertutup dan tidak dibuka ulang. */
    }
  }

  function onNoticeClickCapture(event) {
    if (performance.now() < suppressClickUntil && event.target !== installButton) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  function onPointerDown(event) {
    if (state !== 'visible' || event.button !== 0) return;
    if (event.target && event.target.closest && event.target.closest('button')) return;
    if (dragResetTimerId !== null) {
      window.clearTimeout(dragResetTimerId);
      dragResetTimerId = null;
    }

    pointerState = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      currentX: 0,
      currentY: 0,
      moved: false
    };

    try { notice.setPointerCapture(event.pointerId); } catch (error) {}
    notice.style.transition = 'none';
    notice.style.willChange = 'transform, opacity';
  }

  function onPointerMove(event) {
    if (!pointerState || pointerState.pointerId !== event.pointerId || state !== 'visible') return;

    var dx = event.clientX - pointerState.startX;
    var dy = event.clientY - pointerState.startY;
    pointerState.currentX = dx;
    pointerState.currentY = dy;
    pointerState.moved = pointerState.moved || Math.abs(dx) + Math.abs(dy) > 4;

    if (event.cancelable) event.preventDefault();

    var distance = Math.hypot(dx, dy);
    var opacity = Math.max(.55, 1 - distance / 260);
    notice.style.transform = 'translate3d(calc(-50% + ' + dx + 'px), ' + dy + 'px, 0) scale(1)';
    notice.style.opacity = String(opacity);
  }

  function onPointerUp(event) {
    if (!pointerState || pointerState.pointerId !== event.pointerId || state !== 'visible') return;

    var dx = pointerState.currentX;
    var dy = pointerState.currentY;
    var bounds = notice.getBoundingClientRect();
    var width = bounds.width;
    var height = bounds.height;
    var threshold = Math.min(60, Math.max(1, .25 * (Math.abs(dx) >= Math.abs(dy) ? width : height)));
    var validSwipe = Math.max(Math.abs(dx), Math.abs(dy)) >= threshold;

    if (pointerState.moved) suppressClickUntil = performance.now() + 350;
    try { notice.releasePointerCapture(event.pointerId); } catch (error) {}
    pointerState = null;

    if (validSwipe) {
      closeNotification('swipe', dx, dy);
      return;
    }

    notice.style.transition = 'transform 380ms cubic-bezier(.22, 1, .36, 1), opacity 380ms cubic-bezier(.22, 1, .36, 1)';
    notice.style.transform = 'translate3d(-50%, 0, 0) scale(1)';
    notice.style.opacity = '1';
    dragResetTimerId = window.setTimeout(function () {
      dragResetTimerId = null;
      if (state === 'visible' && notice) {
        notice.style.transition = 'none';
        notice.style.willChange = 'auto';
      }
    }, 400);
  }

  function onPointerCancel(event) {
    if (!pointerState || (event && pointerState.pointerId !== event.pointerId)) return;
    pointerState = null;
    if (state !== 'visible' || !notice) return;
    notice.style.transition = 'transform 380ms cubic-bezier(.22, 1, .36, 1), opacity 380ms cubic-bezier(.22, 1, .36, 1)';
    notice.style.transform = 'translate3d(-50%, 0, 0) scale(1)';
    notice.style.opacity = '1';
    dragResetTimerId = window.setTimeout(function () {
      dragResetTimerId = null;
      if (state === 'visible' && notice) {
        notice.style.transition = 'none';
        notice.style.willChange = 'auto';
      }
    }, 400);
  }

  function attachPointerListeners() {
    notice.addEventListener('pointerdown', onPointerDown);
    notice.addEventListener('pointermove', onPointerMove, { passive: false });
    notice.addEventListener('pointerup', onPointerUp);
    notice.addEventListener('pointercancel', onPointerCancel);
    notice.addEventListener('lostpointercapture', onPointerCancel);
    notice.addEventListener('click', onNoticeClickCapture, true);
  }

  function showNotification(manual) {
    if (state !== 'hidden' || installed || isStandalone || (!manual && !deferredPrompt)) return;

    var elements = createNotice(manual);
    notice = elements.card;
    installButton = elements.button;
    progressFill = elements.fill;
    document.body.appendChild(notice);

    notice.hidden = false;
    notice.removeAttribute('inert');
    notice.setAttribute('aria-hidden', 'false');
    notice.style.transform = 'translate3d(-50%, -120%, 0) scale(.98)';
    notice.style.opacity = '0';
    notice.style.pointerEvents = 'auto';

    if (installButton) installButton.addEventListener('click', onInstallClick);
    attachPointerListeners();
    state = 'entering';

    requestAnimationFrame(function () {
      if (state !== 'entering' || !notice) return;

      if (reduceMotion) {
        notice.style.transform = 'translate3d(-50%, 0, 0) scale(1)';
        notice.style.opacity = '1';
        state = 'visible';
        startCountdown();
        return;
      }

      if (typeof notice.animate === 'function') {
        try {
          entranceAnimation = notice.animate([
            { transform: 'translate3d(-50%, -120%, 0) scale(.98)', opacity: 0 },
            { transform: 'translate3d(-50%, 0, 0) scale(1)', opacity: 1 }
          ], {
            duration: 480,
            easing: 'cubic-bezier(.22, 1, .36, 1)',
            fill: 'forwards'
          });
          entranceAnimation.finished.then(function () {
            if (state !== 'entering' || !notice) return;
            notice.style.transform = 'translate3d(-50%, 0, 0) scale(1)';
            notice.style.opacity = '1';
            try { entranceAnimation.cancel(); } catch (error) {}
            entranceAnimation = null;
            state = 'visible';
            startCountdown();
          }, function () {});
          return;
        } catch (error) {
          entranceAnimation = null;
        }
      }

      notice.style.transition = 'transform 480ms cubic-bezier(.22, 1, .36, 1), opacity 480ms cubic-bezier(.22, 1, .36, 1)';
      notice.style.transform = 'translate3d(-50%, 0, 0) scale(1)';
      notice.style.opacity = '1';
      entranceFallbackTimerId = window.setTimeout(function () {
        entranceFallbackTimerId = null;
        if (state !== 'entering') return;
        state = 'visible';
        startCountdown();
      }, 480);
    });
  }

  function maybeShowNotification() {
    if (!pageLoaded || !displayDelayElapsed || installed || isStandalone || state !== 'hidden') return;
    if (deferredPrompt) {
      showNotification(false);
    } else if (isIOS) {
      showNotification(true);
    }
  }

  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    if (installed || isStandalone || state === 'closed') return;
    deferredPrompt = event;
    maybeShowNotification();
  });

  window.addEventListener('appinstalled', function () {
    installed = true;
    deferredPrompt = null;
    closeNotification('appinstalled');
  });

  window.addEventListener('load', function () {
    pageLoaded = true;
    displayTimerId = window.setTimeout(function () {
      displayTimerId = null;
      displayDelayElapsed = true;
      maybeShowNotification();
    }, 1000);
  }, { once: true });
})();
