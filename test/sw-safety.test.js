const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');

function makeWorker(cacheImpl, keys = []) {
  const listeners = {};
  const deleted = [];
  const self = {
    location: { origin: 'https://warehouse.example' },
    clients: { claim: async () => {} },
    addEventListener(type, fn) { listeners[type] = fn; },
    skipWaiting() {}
  };
  const caches = {
    open: async () => cacheImpl,
    keys: async () => keys,
    delete: async key => { deleted.push(key); return true; },
    match: async () => null
  };
  vm.runInNewContext(source, { self, caches, URL, fetch: async () => ({}), console });
  return { listeners, deleted };
}

test('Service Worker نصب کامل را رد می‌کند اگر فایل اصلی cache نشود', async () => {
  const cache = {
    addAll: async files => { assert.ok(files.includes('./app.js')); throw new Error('offline core failure'); },
    add: async () => {}
  };
  const { listeners } = makeWorker(cache);
  let pending;
  listeners.install({ waitUntil(promise) { pending = promise; } });
  await assert.rejects(pending, /offline core failure/);
});

test('پاک‌سازی Service Worker فقط cacheهای متعلق به همین برنامه را حذف می‌کند', async () => {
  const { listeners, deleted } = makeWorker({}, ['amin-anbar-v5.16.1', 'different-app', 'another-pwa', 'amin-anbar-legacy']);
  let pending;
  listeners.activate({ waitUntil(promise) { pending = promise; } });
  await pending;
  assert.deepEqual(deleted.sort(), ['amin-anbar-legacy', 'amin-anbar-v5.16.1']);
});
