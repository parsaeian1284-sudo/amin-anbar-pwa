const CACHE = 'amin-anbar-v5.18.21';
const FILES = [
  './',
  './index.html',
  './styles.css',
  './design.css',
  './app.js',
  './addons.js',
  './scanner.js',
  './assistant.js',
  './html5-qrcode.min.js',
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
  './icon-512.png'
];

const REQUIRED_FILES = [
  './', './index.html', './styles.css', './app.js', './addons.js', './fonts/vazirmatn.css', './fonts/Vazirmatn-Variable.woff',
  './scanner.js', './assistant.js', './logo.js', './cloud-config.js',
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
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(ks => Promise.all(
    ks.filter(k => k.startsWith('amin-anbar-') && k !== CACHE).map(k => caches.delete(k))
  )).then(() => self.clients.claim()).catch(err => {
    console.warn('[SW] activate cleanup failed:', err && err.message ? err.message : err);
  }));
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) {
    // فونت وزیرمتن (نسخهٔ ثابت از jsDelivr): بعد از اولین بار آفلاین هم کار کند
    if (url.hostname === 'cdn.jsdelivr.net' && /vazirmatn/i.test(url.pathname)) {
      e.respondWith(caches.open('amin-fonts-v1').then((c) => c.match(e.request).then((hit) =>
        hit || fetch(e.request).then((res) => {
          if (res && (res.ok || res.type === 'opaque')) c.put(e.request, res.clone()).catch(() => {});
          return res;
        })
      )));
    }
    return;
  }
  if (url.pathname.startsWith('/api/')) return;

  e.respondWith(
    fetch(e.request).then((res) => {
      if (res && res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE)
          .then((c) => c.put(e.request, copy))
          .catch((err) => console.warn('[SW] cache put failed:', e.request.url, err && err.message ? err.message : err));
      }
      return res;
    }).catch(() =>
      caches.match(e.request).then((m) =>
        m || (e.request.mode === 'navigate' ? caches.match('./index.html') : Promise.reject(new Error('offline')))
      )
    )
  );
});
