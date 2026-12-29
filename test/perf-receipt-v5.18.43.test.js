/* v5.18.43 — سرعت MOBO/شروع + رسید خروجی همیشه سفید با امضای راننده */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('نسخه 5.18.43 همه‌جا هم‌گام است', () => {
  assert.match(read('package.json'), /"version": "5\.18\.43"/);
  assert.match(read('app.js'), /APP_VERSION = '5\.18\.43'/);
  assert.match(read('index.html'), /v5\.18\.43/);
  assert.match(read('sw.js'), /amin-anbar-v5\.18\.43/);
});

test('کتابخانه‌های سنگین اکسل/PDF پیش‌بارگذاری نمی‌شوند و ابر جدا بارگذاری می‌شود', () => {
  const html = read('index.html');
  assert.ok(!html.includes('requestIdleCallback(function () { window.loadHeavyLibs(); }'));
  assert.ok(html.includes('window.loadCloudLib'));
  const app = read('app.js');
  assert.ok(app.includes('ensureCloudLib_'));
});

test('سرویس‌ورکر: نصب فقط پوسته، اختیاری تنبل، ثابت‌ها کش‌اول، بدون اسکرین‌شات', () => {
  const sw = read('sw.js');
  assert.ok(sw.includes('await cache.addAll(REQUIRED_FILES)'));
  assert.ok(!sw.includes('OPTIONAL_FILES.map'));
  assert.ok(sw.includes('PRECACHE_OPTIONAL'));
  assert.ok(!sw.includes('screenshots/home-night.png'));
  assert.ok(sw.includes('2500'));
});

test('تایمرها و ناظرهای سراسری محدود شده‌اند', () => {
  const addons = read('addons.js');
  assert.ok(!addons.includes('setInterval(clean, 900)'));
  assert.ok(!addons.includes('setInterval(swapAssistant, 1500)'));
  assert.ok(!addons.includes('setInterval(ensureCard, 2000)'));
  assert.ok(!addons.includes('setInterval(paint, 4000)'));
  assert.ok(!addons.includes('setInterval(function () { try { flip(); }'));
  const app = read('app.js');
  assert.ok(app.includes('pendingRoots_'), 'ارقام فقط روی گره‌های تغییرکرده اعمال می‌شود');
});

test('MOBO: تایم‌اوت مشتری و کش توکن دارد؛ سرور روی تایم‌اوت مدل بعدی را تکرار نمی‌کند', () => {
  const assistant = read('assistant.js');
  assert.ok(assistant.includes('fetchWithTimeout_'));
  assert.ok(assistant.includes('authTokenCache_'));
  assert.ok(assistant.includes('}, 20000);'), 'چت متنی سقف انتظار دارد');
  assert.ok(assistant.includes('}, 9000);'), 'صدا سقف انتظار دارد');
  const api = read('api/assistant.js');
  assert.ok((api.match(/AbortError'\) break/g) || []).length >= 4);
});

test('رسید حواله خروجی همیشه سفید/مشکی است و امضای راننده دارد', () => {
  const app = read('app.js');
  assert.ok(app.includes('wb-paper wb-paper-out'));
  assert.ok(app.includes("sigBlock('امضای راننده / تحویل‌گیرنده', driverSig, driverSigName)"));
  assert.ok(app.includes('pdf-paper-root'));
  assert.ok(app.includes('{ paper: true }'));
  // گزارش موجودی/روزانه مسیر تیرهٔ قبلی را نگه می‌دارد
  assert.ok(app.includes('pdf-dark-root'));
  const styles = read('styles.css');
  assert.ok(styles.includes('.wb-paper-out'));
  assert.ok(styles.includes(':not(.wb-paper-out)'));
  const design = read('design.css');
  assert.ok(design.includes('.wb-paper-out'));
  const addons = read('addons.js');
  assert.ok(addons.includes('wb-paper wb-paper-out'), 'برگه بارگیری هم کاغذی است');
  assert.ok(addons.includes("{ paper: true }"));
});

test('تصویر اشتراک رسید امضاها را روی بوم می‌کشد', () => {
  const app = read('app.js');
  assert.ok(app.includes('drawSigImages'));
  assert.ok(app.includes("label: 'امضای راننده / تحویل‌گیرنده'"));
});
