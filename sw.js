/**
 * Service worker: makes the game installable and fully playable offline.
 *
 * Strategy: "app shell" cache-first. Every release must bump CACHE_VERSION so that
 * browsers install the new files; the page then offers the update to the player.
 */
'use strict';

const CACHE_VERSION = 'v1.0.1';
const CACHE_NAME = `sudoku-${CACHE_VERSION}`;

/** Files required to run the game offline (paths relative to the service worker scope). */
const APP_SHELL = [
  './',
  'index.min.html',
  'manifest.webmanifest',
  'css/styles.min.css',
  'js/i18n.min.js',
  'js/sudoku-engine.min.js',
  'js/app.min.js',
  'js/pwa.min.js',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'images/flags/en.svg',
  'images/flags/it.svg',
  'images/flags/es.svg',
  'images/flags/fr.svg',
  'images/flags/de.svg',
  'images/flags/pt.svg'
];

const toScopeUrl = (path) => new URL(path, self.registration.scope).href;

self.addEventListener('install', (event) => {
  // `cache: 'reload'` bypasses the HTTP cache so a new release never stores stale files.
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(APP_SHELL.map((path) => new Request(toScopeUrl(path), { cache: 'reload' }))))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith('sudoku-') && key !== CACHE_NAME)
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

// The page asks the waiting worker to take over when the player accepts an update.
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    // Single-page app: every navigation inside the scope is served by the cached index.html.
    event.respondWith(
      caches.match(toScopeUrl('index.html')).then((cached) => cached || fetch(request))
    );
    return;
  }

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});
