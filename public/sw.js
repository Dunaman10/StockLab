// StockLab service worker: membuat aplikasi bisa dibuka tanpa sinyal.
// Tidak pernah menyimpan halaman berisi data pengguna maupun balasan API;
// data offline ada di IndexedDB.
const CACHE = 'stocklab-v3';
const SHELL = '/offline';
const SLOW_NETWORK_MS = 6000;

async function cacheShell() {
  const res = await fetch(SHELL, { cache: 'no-store' });
  if (!res.ok || res.redirected) throw new Error('shell tidak tersedia');
  const html = await res.clone().text();
  const assets = [...new Set(html.match(/\/_next\/static\/[^"'\\\s)]+/g) || [])];
  const cache = await caches.open(CACHE);
  const missing = [];
  for (const url of assets) {
    if (!(await cache.match(url))) missing.push(url);
  }
  // Halaman baru diganti hanya jika semua asetnya berhasil disimpan.
  await cache.addAll(missing);
  await cache.put(SHELL, res);
}

self.addEventListener('install', (event) => {
  event.waitUntil(cacheShell().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'refresh-shell') event.waitUntil(cacheShell().catch(() => {}));
});

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const res = await fetch(request);
  if (res.ok) await cache.put(request, res.clone());
  return res;
}

async function navigate(request) {
  const { pathname } = new URL(request.url);
  const network = fetch(request);
  const shell = await caches.match(SHELL);
  if (!shell) return network;

  // Di lab: halaman yang punya versi offline tidak perlu ditunggu lama.
  // Daftar ini sama dengan hasOfflineView() di src/lib/offline-nav.ts.
  if (
    pathname.startsWith('/q/') ||
    ['/', '/dashboard', '/scan', '/items', '/locations'].includes(pathname)
  ) {
    const slow = new Promise((resolve) => setTimeout(() => resolve(shell), SLOW_NETWORK_MS));
    return Promise.race([network.catch(() => shell), slow]);
  }
  return network.catch(() => shell);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(cacheFirst(request));
  } else if (request.mode === 'navigate' && url.pathname !== '/login') {
    event.respondWith(navigate(request));
  }
});
