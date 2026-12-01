const CACHE = 'amin-anbar-v4.2';
const FILES = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './addons.js',
  './logo.js',
  './cloud-config.js',
  './manifest.json',
  './viewer.html',
  './share.html',
  './icon-192.png',
  './icon-512.png'
];
const LIBS = [
  'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) =>
      Promise.all([
        c.addAll(FILES),
        ...LIBS.map((u) =>
          fetch(new Request(u, { mode: 'no-cors' }))
            .then((r) => c.put(u, r))
            .catch(() => {})
        )
      ])
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);

  // CDN libs: cache-first
  if (LIBS.includes(e.request.url)) {
    e.respondWith(
      caches.match(e.request).then((m) =>
        m ||
        fetch(e.request).then((r) => {
          const copy = r.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
          return r;
        }).catch(() => caches.match(e.request))
      )
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  const path = url.pathname;
  const isStatic = /\.(css|js|png|jpg|jpeg|webp|svg|woff2?|json)$/i.test(path) ||
    FILES.some((f) => path.endsWith(f.replace('./', '')) || path.endsWith('/'));

  // Static assets: cache-first (fast)
  if (isStatic && !path.endsWith('.html') && path.indexOf('index.html') === -1) {
    e.respondWith(
      caches.match(e.request).then((m) =>
        m ||
        fetch(e.request).then((r) => {
          if (r && r.ok) {
            const copy = r.clone();
            caches.open(CACHE).then((c) => c.put(e.request, copy));
          }
          return r;
        })
      )
    );
    return;
  }

  // HTML / navigate: network-first, fallback cache
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() =>
        caches.match(e.request).then((m) =>
          m ||
          (e.request.mode === 'navigate'
            ? caches.match('./index.html')
            : new Response('', { status: 504 }))
        )
      )
  );
});
