/**
 * Progressive Web App integration:
 * - registers the service worker (offline support);
 * - shows an "Install" button when the browser allows installing the app;
 * - offers a reload when a new version of the app has been downloaded.
 */
(() => {
  'use strict';

  const installButton = document.getElementById('install-button');
  const updateBanner = document.getElementById('update-banner');
  const updateButton = document.getElementById('update-button');
  const updateDismissButton = document.getElementById('update-dismiss');

  let deferredInstallPrompt = null;
  let waitingWorker = null;

  /* ---------------------------------------------------------------------- */
  /* Install                                                                */
  /* ---------------------------------------------------------------------- */

  const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

  window.addEventListener('beforeinstallprompt', (event) => {
    // Replace the browser's mini-infobar with our own install button.
    event.preventDefault();
    deferredInstallPrompt = event;
    if (!isStandalone()) installButton.hidden = false;
  });

  installButton.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    installButton.hidden = true;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    installButton.hidden = true;
  });

  /* ---------------------------------------------------------------------- */
  /* Updates                                                                */
  /* ---------------------------------------------------------------------- */

  function showUpdateBanner(worker) {
    waitingWorker = worker;
    updateBanner.hidden = false;
  }

  function trackInstallingWorker(worker) {
    worker.addEventListener('statechange', () => {
      // A controller already exists, so this is an update rather than the first install.
      if (worker.state === 'installed' && navigator.serviceWorker.controller) showUpdateBanner(worker);
    });
  }

  updateButton.addEventListener('click', () => {
    if (!waitingWorker) return;
    updateButton.disabled = true;
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  });

  updateDismissButton.addEventListener('click', () => {
    updateBanner.hidden = true;
  });

  /* ---------------------------------------------------------------------- */
  /* Registration                                                           */
  /* ---------------------------------------------------------------------- */

  // Service workers require HTTPS or localhost; opening index.html from disk still works without them.
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(window.location.protocol)) return;

  let isReloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Reload only when the player accepted the update (not on the very first install).
    if (isReloading || !waitingWorker) return;
    isReloading = true;
    window.location.reload();
  });

  window.addEventListener('load', async () => {
    try {
      const registration = await navigator.serviceWorker.register('sw.min.js');
      if (registration.waiting && navigator.serviceWorker.controller) showUpdateBanner(registration.waiting);
      if (registration.installing) trackInstallingWorker(registration.installing);
      registration.addEventListener('updatefound', () => trackInstallingWorker(registration.installing));
    } catch (error) {
      console.warn('Service worker registration failed:', error);
    }
  });
})();
