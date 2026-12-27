const CACHE = 'amin-anbar-v5.18.41';
const FILES = [
  './',
  './index.html',
  './styles.css',
  './design.css',
  './fonts/Vazirmatn-Variable.woff2',
  './app.js',
  './addons.js',
  './scanner.js',
  './assistant.js',
  './mobo-face.svg',
  './logo.js',
  './amin-emblem.png',
  './splash-logo.webp',
  './cloud-config.js',
  './lib/backup.js',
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
  './vendor/591.supabase.js',
  // صدای فارسی آفلاین MOBO (eSpeak NG/WASM): پیش‌کش پس‌زمینه تا بدون اینترنت هم حرف بزند؛
  // خود موتور در صفحه تنبل بارگذاری می‌شود و اپ را کند نمی‌کند.
  './vendor/spellophone/dist/browser.js',
  './vendor/spellophone/dist/core-w4y-vCu9.js',
  './vendor/spellophone/wasm/espeak-ng.js',
  './vendor/spellophone/wasm/espeak-ng.wasm.b64.txt',
  './vendor/spellophone/espeak-ng-data/manifest.json',
  './vendor/spellophone/espeak-ng-data/core.bin.gz.b64.txt',
  './vendor/spellophone/espeak-ng-data/fa_dict.gz.b64.txt',
  './vendor/spellophone/espeak-ng-data/en_dict.gz.b64.txt'
];

const REQUIRED_FILES = [
  './', './index.html', './styles.css', './app.js', './addons.js', './fonts/vazirmatn.css', './fonts/Vazirmatn-Variable.woff2', './fonts/Vazirmatn-Variable.woff',
  './scanner.js', './assistant.js',
  './mobo-face.svg', './logo.js', './lock.js', './cloud-config.js',
  './lib/backup.js',
  './lib/backup.js', './lib/health.js', './lib/stock.js', './lib/assistant.js', './manifest.json'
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
    // فونت‌ها کاملاً محلی‌اند؛ درخواست‌های خارجی دست‌نخورده می‌مانند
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
