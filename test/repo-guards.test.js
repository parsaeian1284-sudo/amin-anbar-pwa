/* ============================================================
   نگهبان‌های مخزن — انبار امین
   - design.css باید دقیقاً خروجی tools/design.src.css باشد
   - همهٔ فایل‌های پیش‌کش sw.js باید روی دیسک موجود باشند
   - فونت باید محلی باشد (بدون وابستگی jsDelivr) و فایلش موجود باشد
   اجرا: node --test test/repo-guards.test.js
   ============================================================ */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('design.css با خروجی tools/build-design.py از tools/design.src.css هم‌خوان است', () => {
  const r = spawnSync('python3', [path.join(ROOT, 'tools', 'build-design.py'), '--check'], { encoding: 'utf8' });
  if (r.error && r.error.code === 'ENOENT') {
    console.warn('python3 در دسترس نیست؛ بررسی هم‌خوانی design.css رد شد');
    return;
  }
  assert.equal(r.status, 0, 'design.css از tools/design.src.css عقب است — python3 tools/build-design.py را اجرا کنید\n' + r.stdout + r.stderr);
});

test('همهٔ فایل‌های sw.js روی دیسک موجودند و requiredها کامل‌اند', () => {
  const sw = read('sw.js');
  const files = [...sw.matchAll(/^\s*'(\.\/[^']*)'/gm)].map(m => m[1].slice(2)).filter(Boolean);
  assert.ok(files.length >= 15, 'لیست FILES خیلی کوتاه است: ' + files.length);
  for (const f of new Set(files)) {
    if (f === '') continue;
    assert.ok(fs.existsSync(path.join(ROOT, f)), 'فایل پیش‌کش sw.js موجود نیست: ' + f);
  }
  assert.ok(sw.includes("'./design.css'"), 'design.css باید پیش‌کش شود');
  assert.ok(sw.includes("'./fonts/vazirmatn.css'"), 'css فونت محلی باید پیش‌کش شود');
  assert.ok(sw.includes("'./fonts/Vazirmatn-Variable.woff2'"), 'فایل فونت محلی باید پیش‌کش شود');
  assert.ok(!sw.includes('html5-qrcode.min.js'), 'کتابخانهٔ ۳۷۵KB اسکنر نباید در پیش‌کش اولیه باشد');
  assert.ok(!/cdn\.jsdelivr\.net/.test(sw), 'وابستگی فونت به jsDelivr باید حذف شده باشد');
});

test('فونت وزیرمتن محلی است و هیچ صفحه‌ای به jsDelivr فونت وصل نمی‌شود', () => {
  const css = read('fonts/vazirmatn.css');
  assert.match(css, /@font-face/);
  assert.match(css, /Vazirmatn-Variable\.woff2/);
  assert.match(css, /font-weight:\s*100 900/);
  const woff = fs.statSync(path.join(ROOT, 'fonts/Vazirmatn-Variable.woff2'));
  assert.ok(woff.size > 40000 && woff.size < 400000, 'حجم فونت غیرعادی است: ' + woff.size);
  for (const f of ['index.html', 'viewer.html', 'share.html', 'docs/preview.html']) {
    const h = read(f);
    assert.ok(h.includes('./fonts/vazirmatn.css'), f + ' باید فونت محلی را لود کند');
    assert.ok(!/rastikerdar\/vazirmatn/.test(h), f + ' هنوز به jsDelivr فونت وصل است');
  }
  const html = read('index.html');
  assert.ok(html.includes('rel="preload"') && html.includes('Vazirmatn-Variable.woff2'), 'فونت باید preload شود');
});

test('کنتراست placeholder تم روز به AA می‌رسد و fallback شفافیت تعریف شده است', () => {
  const design = read('design.css');
  assert.ok(!/#6B7A99/.test(design), 'رنگ placeholder کم‌کنتراست #6B7A99 نباید برگردد');
  assert.ok(/input::placeholder[^{]*\{[^}]*#5E6B88/.test(design), 'placeholder تم روز باید #5E6B88 باشد');
  assert.ok(design.includes('prefers-reduced-transparency'), 'fallback شفافیت کمتر وجود ندارد');
  assert.ok(design.includes('@supports not ((backdrop-filter'), 'fallback برای نبود backdrop-filter وجود ندارد');
});
