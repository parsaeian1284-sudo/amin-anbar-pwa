const CACHE = 'amin-anbar-v5.18.28-r1';
const CDN_CACHE = 'amin-anbar-cdn-v1';
const XLSX_CDN_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
const FILES = [
  './',
  './index.html',
  './styles.css',
  './design.css',
  './fonts/vazirmatn.css',
  './fonts/Vazirmatn-Variable.woff2',
  './app.js',
  './addons.js',
  './scanner.js',
  './assistant.js',
  './logo.js',
  './amin-emblem.png',
  './splash-logo.webp',
  './cloud-config.js',
  './lib/health.js',
  './lib/stock.js',
  './lib/assistant.js',
  './manifest.json',
  './viewer.html',
  './share.html',
  './icon-192.png',
  './icon-512.png',
  './lock.js',
  './screenshots/home-night.png',
  './screenshots/home-day.png',
  './vendor/supabase-2.45.4.js',
  './vendor/591.supabase.js'
];

const REQUIRED_FILES = [
  './', './index.html', './styles.css', './app.js', './addons.js', './fonts/vazirmatn.css', './fonts/Vazirmatn-Variable.woff2',
  './scanner.js', './assistant.js', './logo.js', './lock.js', './cloud-config.js',
  './lib/health.js', './lib/stock.js', './lib/assistant.js', './manifest.json'
];
const OPTIONAL_FILES = FILES.filter(url => !REQUIRED_FILES.includes(url));

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Do not install a partial app shell: keep the previous active cache intact on failure.
    await cache.addAll(REQUIRED_FILES);
    await Promise.all(OPTIONAL_FILES.map(url => cache.add(url).catch(err => {
      console.warn('[SW] optional precache failed:', url, err && err.message ? err.message : err);
    })));
    try {
      const cc = await caches.open(CDN_CACHE);
      if (typeof cc.add === 'function') await cc.add(new Request(XLSX_CDN_URL, { mode: 'cors' })).catch(() => {});
    } catch (err) {}
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(ks => Promise.all(
    ks.filter(k => k.startsWith('amin-anbar-') && k !== CACHE && k !== CDN_CACHE).map(k => caches.delete(k))
  )).then(() => self.clients.claim()).catch(err => {
    console.warn('[SW] activate cleanup failed:', err && err.message ? err.message : err);
  }));
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  let url;
  try { url = new URL(e.request.url); } catch (err) { return; }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (url.origin === self.location.origin && (url.pathname === '/api' || url.pathname.startsWith('/api/') || url.pathname.includes('/api/'))) return;

  // کش امن برای کتابخانهٔ اکسل (فقط URL ثابت و مشخص)
  if (e.request.url === XLSX_CDN_URL) {
    e.respondWith(
      caches.open(CDN_CACHE).then(async (cc) => {
        const cached = await cc.match(e.request);
        if (cached) return cached;
        const res = await fetch(e.request);
        if (res && res.ok) { try { await cc.put(e.request, res.clone()); } catch (err) {} }
        return res;
      }).catch(() => caches.match(e.request, { cacheName: CDN_CACHE }))
    );
    return;
  }
  if (url.origin !== self.location.origin) return;

  e.respondWith(
    fetch(e.request).then((res) => {
      const cc = String(res && res.headers && res.headers.get ? (res.headers.get('cache-control') || '') : '').toLowerCase();
      if (res && res.ok && res.type === 'basic' && !cc.includes('no-store') && !url.search) {
        const copy = res.clone();
        caches.open(CACHE)
          .then((c) => c.put(e.request, copy))
          .catch((err) => console.warn('[SW] cache put failed:', e.request.url, err && err.message ? err.message : err));
      }
      return res;
    }).catch(() =>
      caches.match(e.request, { cacheName: CACHE }).then((m) =>
        m || (e.request.mode === 'navigate'
          ? caches.match('./index.html', { cacheName: CACHE }).then(idx => idx || caches.match('./index.html'))
          : Promise.reject(new Error('offline')))
      )
    )
  );
});
