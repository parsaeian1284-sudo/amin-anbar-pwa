const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Core = require('../lib/assistant');

const ROOT = path.join(__dirname, '..');

test('redactKnownEntities: نام مشتری/راننده/پلاک و تلفن را ماسک می‌کند و در حالت strict بازنمی‌گرداند', () => {
  const state = {
    book: { customers: { 'رضا محمدی': { phone: '09131234567' } }, drivers: {} },
    drivers: [{ name: 'حسین کریمی', plate: '۱۲ب۳۴۵-۲۲', phone: '09121112233' }],
    waybills: [{ id: 'w1', no: '1001', customer: 'رضا محمدی', driverName: 'حسین کریمی', driverInfo: '۱۲ب۳۴۵-۲۲' }]
  };
  const raw = 'برای رضا محمدی با راننده حسین کریمی پلاک ۱۲ب۳۴۵-۲۲ شماره 09131234567 پیام بده';

  const normal = Core.redactKnownEntities(raw, state, { strict: false });
  assert.ok(!normal.text.includes('رضا محمدی'), 'نام مشتری باید ماسک شود');
  assert.ok(!normal.text.includes('حسین کریمی'), 'نام راننده باید ماسک شود');
  assert.ok(!normal.text.includes('09131234567'), 'تلفن باید ماسک شود');
  assert.match(normal.text, /__PERSON_1__/);
  assert.match(normal.text, /__DRIVER_1__/);
  assert.match(normal.text, /__PLATE_1__/);
  const restored = Core.restorePhones(normal.text, normal.map);
  assert.ok(restored.includes('رضا محمدی') && restored.includes('حسین کریمی') && restored.includes('12ب345-22') && restored.includes('09131234567'), 'در حالت عادی باید همه موجودیت‌ها بازگردانی شوند: ' + restored);

  const strict = Core.redactKnownEntities(raw, state, { strict: true });
  assert.ok(!strict.text.includes('رضا محمدی'));
  assert.ok(!strict.text.includes('حسین کریمی'));
  assert.ok(!strict.text.includes('09131234567'));
  assert.match(strict.text, /\[مخفی\]/);
  assert.deepEqual(Object.keys(strict.map), [], 'در حالت BYO نقشه بازگردانی باید خالی باشد');
});

test('redactPhones: موبایل ۱۰ رقمی بدون صفر را ماسک می‌کند ولی شماره حواله را خراب نمی‌کند', () => {
  const r = Core.redactPhones('حواله 9131234567 با موبایل 9131234568 ثبت شد');
  assert.match(r.text, /حواله 9131234567/, 'عدد ۱۰ رقمی داخل شماره حواله نباید ماسک شود');
  assert.match(r.text, /موبایل __PHONE_1__/, 'موبایل ۱۰ رقمی بدون صفر باید ماسک شود');
  assert.equal(Core.restorePhones(r.text, r.map), 'حواله 9131234567 با موبایل 9131234568 ثبت شد');
});

test('findPhoneByName و searchWaybills: تطبیق تک‌حرفی کاذب نمی‌دهند و سایز x/× را یکسان می‌کنند', () => {
  const state = {
    items: [{ id: 'i1', code: 'A100', name: 'نیلوفر طلایی', size: '30x60', grade: '1' }],
    waybills: [{ id: 'w1', no: '5001', customer: 'احمد رضایی', phone: '09131112233', date: '2026-12-01', items: [{ itemId: 'i1', cartons: 5 }] }],
    book: { customers: { 'احمد رضایی': { phone: '09131112233' }, 'مهدی کاظمی': { phone: '09132224455' } } }
  };
  assert.equal(Core.findPhoneByName(state, 'ا').length, 0, 'نام تک‌حرفی نباید کل دفترچه را برگرداند');
  const hits = Core.findPhoneByName(state, 'احمد رضایی');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].phone.display, '09131112233');

  assert.equal(Core.searchWaybills(state, 'ا').length, 0, 'جستجوی تک‌حرفی نباید حواله نامرتبط برگرداند');
  assert.equal(Core.searchWaybills(state, '30×60').length, 1, 'سایز 30×60 باید 30x60 را پیدا کند');
});

test('api/assistant: خطاهای upstream پاک‌سازی می‌شوند و محدودیت نرخ حافظه را محدود نگه می‌دارد', () => {
  const apiSrc = fs.readFileSync(path.join(ROOT, 'api', 'assistant.js'), 'utf8');
  const fnMatch = /function sanitizeAttemptError\([\s\S]*?\n\}/.exec(apiSrc);
  assert.ok(fnMatch, 'sanitizeAttemptError باید تعریف شده باشد');
  const sanitize = new Function(fnMatch[0] + '; return sanitizeAttemptError;')();
  const dirty = 'Bad key AIzaSySecretKey1234567890abcdef and gsk_abcdef1234567890 with Authorization: Bearer secret.tok';
  const clean = sanitize(dirty);
  assert.ok(!clean.includes('AIzaSySecretKey'), 'کلید Gemini باید حذف شود');
  assert.ok(!clean.includes('gsk_abcdef'), 'کلید Groq باید حذف شود');
  assert.ok(!/Bearer\s+secret/.test(clean), 'توکن Bearer باید حذف شود');
  assert.match(apiSrc, /MAX_RATE_BUCKETS\s*=\s*\d+/, 'ظرفیت سطل نرخ باید محدود باشد');
});

test('sw.js: پیش‌کش سبک است و کش‌خوانی به همین CACHE محدود می‌شود', () => {
  const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const reqBlock = /const REQUIRED_FILES\s*=\s*\[([\s\S]*?)\];/.exec(swSrc)[1];
  assert.ok(!reqBlock.includes('Vazirmatn-Variable.woff\''), 'فایل woff سنگین نباید جزو پیش‌کش اجباری باشد');
  assert.ok(reqBlock.includes('Vazirmatn-Variable.woff2'));
  assert.ok(reqBlock.includes('vazirmatn.css'));
  assert.ok(swSrc.includes('{ cacheName: CACHE }'), 'caches.match باید به cacheName محدود شود');
  assert.ok(!swSrc.includes('html5-qrcode.min.js'));
  assert.ok(!swSrc.includes('self.skipWaiting())'));
});

test('scanner.js: بستن اسکنر حین انتظار getUserMedia دوربین را فوراً آزاد می‌کند', async () => {
  const src = fs.readFileSync(path.join(ROOT, 'scanner.js'), 'utf8');
  assert.ok(src.includes('startSeq_'), 'scanner.js باید شمارنده لغو startSeq_ داشته باشد');
  assert.ok(src.includes("referrerPolicy = 'no-referrer'"), 'اسکریپت اسکنر باید بدون referrer بارگذاری شود');

  let resolveGum;
  let stopped = 0;
  const track = { stop() { stopped++; }, getCapabilities() { return {}; } };
  const stream = { getTracks() { return [track]; }, getVideoTracks() { return [track]; } };
  const els = {};
  function mkEl(id) {
    return els[id] || (els[id] = {
      id, style: {}, dataset: {},
      classList: { add() {}, remove() {}, toggle() {} },
      addEventListener() {}, appendChild() {},
      querySelector(sel) { return mkEl(id + ':' + sel); },
      play: async () => {}, pause() {}, srcObject: null, innerHTML: '', textContent: ''
    });
  }
  const doc = {
    body: { appendChild() {}, style: {} },
    createElement(tag) { return mkEl('dyn:' + tag); },
    getElementById(id) { return mkEl(id); },
    querySelector() { return null; },
    addEventListener() {}
  };
  const win = {
    document: doc,
    navigator: { mediaDevices: { getUserMedia() { return new Promise(r => { resolveGum = r; }); } } },
    AudioContext: null,
    addEventListener() {}
  };
  const ctx = vm.createContext({ window: win, document: doc, navigator: win.navigator, setTimeout, clearTimeout, Promise, Error });
  vm.runInContext(src, ctx);
  win.openScanner();
  win.closeScanner();
  resolveGum(stream);
  await new Promise(r => setTimeout(r, 20));
  assert.ok(stopped >= 1, 'ترک دوربین باید بعد از closeScanner فوراً متوقف شود');
});

test('نگهبان‌های امنیتی ایستا: بدون new Function در addons.js و با SRI برای xlsx در index.html', () => {
  const addonsSrc = fs.readFileSync(path.join(ROOT, 'addons.js'), 'utf8');
  assert.ok(!/new\s+Function\s*\(/.test(addonsSrc), 'addons.js نباید از new Function استفاده کند');

  const indexSrc = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(indexSrc.includes('sha512-r22gChDnGvBylk90+2e/ycr3RVrDi8DIOkIGNhJlKfuyQM4tIRAI062MaV8sfjQKYVGjOBaZBOA87z+IhZE9DA=='));
  assert.ok(indexSrc.includes("crossOrigin = 'anonymous'"));
  assert.ok(!indexSrc.includes('html2pdf.bundle.min.js'), 'html2pdf بلااستفاده نباید در CDN loader باشد');
});
