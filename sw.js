const CACHE = 'amin-anbar-v5.18.44';
const FILES = [
  './',
  './index.html',
  './styles.css',
  './design.css',
  './fonts/vazirmatn.css',
  './fonts/Vazirmatn-Variable.woff2',
  './fonts/Vazirmatn-Variable.woff',
  './app.js',
  './addons.js',
  './scanner.js',
  './assistant.js',
  // پوستهٔ کوچک صدای قشنگ آفلاین؛ خود مدل‌ها (~۵۷MB) هرگز پیش‌کش نمی‌شوند و
  // فقط با ضربهٔ دانلود پارسا در کش جدا ('amin-tiny-ava-v1') می‌نشینند.
  './tiny-ava.js',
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
  './', './index.html', './styles.css', './design.css', './app.js', './addons.js', './fonts/vazirmatn.css', './fonts/Vazirmatn-Variable.woff2', './fonts/Vazirmatn-Variable.woff',
  './scanner.js', './assistant.js',
  './mobo-face.svg', './logo.js', './lock.js', './cloud-config.js',
  './lib/backup.js', './lib/health.js', './lib/stock.js', './lib/assistant.js', './manifest.json'
];
const OPTIONAL_FILES = FILES.filter(url => !REQUIRED_FILES.includes(url));

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Do not install a partial app shell: keep the previous active cache intact on failure.
    // v5.18.43: فقط پوستهٔ اصلی هنگام نصب می‌آید؛ فایل‌های اختیاری (صدای آفلاین و…)
    // بعداً و یکی‌یکی در پس‌زمینه پیش‌کش می‌شوند تا نصب/به‌روزرسانی با MOBO رقابت نکند.
    await cache.addAll(REQUIRED_FILES);
  })());
});

self.addEventListener('activate', (e) => {
  // فقط کش‌های خود اپ پاک می‌شوند؛ کش صدای آفلاین ('amin-tiny-ava-v1') می‌ماند.
  e.waitUntil(caches.keys().then(ks => Promise.all(
    ks.filter(k => k.startsWith('amin-anbar-') && k !== CACHE).map(k => caches.delete(k))
  )).then(() => self.clients.claim()).catch(err => {
    console.warn('[SW] activate cleanup failed:', err && err.message ? err.message : err);
  }));
});

let optionalPrecacheStarted = false;
async function precacheOptional_() {
  if (optionalPrecacheStarted) return;
  optionalPrecacheStarted = true;
  const cache = await caches.open(CACHE);
  for (const url of OPTIONAL_FILES) {
    try {
      if (await cache.match(url)) continue;
      await cache.add(url);
    } catch (err) {
      console.warn('[SW] optional precache failed:', url, err && err.message ? err.message : err);
    }
  }
}

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
  if (e.data && e.data.type === 'PRECACHE_OPTIONAL' && e.waitUntil) e.waitUntil(precacheOptional_());
});

function putInCache_(request, res) {
  if (!res || !res.ok || res.type !== 'basic') return;
  const copy = res.clone();
  caches.open(CACHE)
    .then((c) => c.put(request, copy))
    .catch((err) => console.warn('[SW] cache put failed:', request.url, err && err.message ? err.message : err));
}

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) {
    // فونت‌ها کاملاً محلی‌اند؛ درخواست‌های خارجی دست‌نخورده می‌مانند
    return;
  }
  if (url.pathname.startsWith('/api/')) return;
  // مدل‌های tiny-ava (اگر روزی هم‌دامنه شدند) نباید وارد کش اپ شوند؛
  // کش جدای خودشان را صفحه مدیریت می‌کند.
  if (url.pathname.includes('/vendor/tiny-ava/')) return;

  const isNavigation = e.request.mode === 'navigate' || url.pathname.endsWith('/index.html') || url.pathname.endsWith('/');
  if (isNavigation) {
    // صفحهٔ اصلی شبکه‌اول با سقف انتظار: روی شبکهٔ کند، نسخهٔ کش‌شده فوری باز می‌شود
    // و پاسخ تازه در پس‌زمینه کش را به‌روز می‌کند؛ روی شبکهٔ خوب همیشه نسخهٔ تازه می‌آید.
    e.respondWith((async () => {
      const cached = await caches.match(e.request) || await caches.match('./index.html');
      const network = fetch(e.request).then((res) => { putInCache_(e.request, res); return res; });
      if (!cached) return network;
      let timer = null;
      const slow = new Promise((resolve) => { timer = setTimeout(() => resolve(cached), 2500); });
      try {
        return await Promise.race([network, slow]);
      } catch (err) {
        return cached;
      } finally {
        if (timer) clearTimeout(timer);
        network.catch(() => {});
      }
    })());
    return;
  }

  // فایل‌های ثابت (JS/CSS/فونت/تصویر/صدای آفلاین): اول کش، بعد تازه‌سازی پس‌زمینه.
  // قبلاً شبکه‌اول بود و هر باز شدن روی شبکهٔ کند منتظر دانلود دوبارهٔ همه می‌ماند.
  e.respondWith((async () => {
    const cached = await caches.match(e.request);
    const network = fetch(e.request).then((res) => { putInCache_(e.request, res); return res; });
    if (cached) {
      if (e.waitUntil) e.waitUntil(network.catch(() => {}));
      return cached;
    }
    return network;
  })());
});
