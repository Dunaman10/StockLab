self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

// Minimal fetch listener agar tetap memenuhi syarat PWA installable
// tanpa mencegat atau menahan request jaringan.
self.addEventListener('fetch', () => {});
