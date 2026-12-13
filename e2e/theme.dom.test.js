/* ============================================================
   تست خوانایی — انبار امین
   قاعده: کارت «اتصال آنلاین» در هر دو تم زمینهٔ تیره دارد، پس متنش
   باید روشن باشد (نسبت کنتراست ≥ 4.5). در نسخه‌ی قبل در تم روز،
   عنوان کارت و نوار وضعیت با رنگ تیره روی زمینه‌ی تیره دیده نمی‌شدند.
   v5.17.4: رنگ‌ها با پالت مشکی خالص هماهنگ شد (#f4f4f4 متن روشن، #0c0c0c پنجرهٔ سلامت در شب).
   اجرا: node --test e2e/theme.dom.test.js
   ============================================================ */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('./harness');

const css = () => fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');

function relLum(hex) {
  const h = hex.replace('#', '');
  const ch = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255)
    .map(v => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
function ratio(a, b) {
  const l1 = relLum(a), l2 = relLum(b);
  return +(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2));
}

test('کارت اتصال آنلاین در تم روز متن روشن دارد (عنوان و نوار وضعیت)', () => {
  const s = css();
  const block = s.match(/\/\* v5\.9\.0[^]*$/);
  assert.ok(block, 'بلوک اصلاح v5.9.0 در styles.css نیست');
  assert.ok(/#cloudPanel #cloudStatus[^{]*\{[^}]*color:\s*#f4f4f4\s*!important/i.test(block[0]),
    'رنگ نوار وضعیت روشن نشده');
  assert.ok(/#cloudPanel \.cloud-login-brand strong[^{]*\{[^}]*color:\s*#f4f4f4\s*!important/i.test(block[0]),
    'رنگ عنوان کارت روشن نشده');
});

test('زمینهٔ کارت تیره است، پس متن روشن کنتراست کافی دارد', () => {
  const s = css();
  const m = s.match(/#cloudPanel\s*\{[^}]*background:\s*(#[0-9a-fA-F]{6})/);
  assert.ok(m, 'رنگ زمینهٔ کارت پیدا نشد');
  const panelBg = m[1];
  const r = ratio('#f4f4f4', panelBg);
  assert.ok(r >= 4.5, 'کنتراست متن روی کارت ' + r + ' است (کمتر از 4.5)');
});

test('تم شب هم دست‌نخورده مانده (متن روشن روی کارت)', () => {
  const s = css();
  const m = s.match(/body\.theme-dark #cloudPanel #cloudStatus\s*\{[^}]*color:\s*(#[0-9a-fA-F]{6})\s*!important/);
  assert.ok(m, 'قاعده‌ی شب برای نوار وضعیت پیدا نشد');
  const panelBgMatch = s.match(/#cloudPanel\s*\{[^}]*background:\s*(#[0-9a-fA-F]{6})/);
  assert.ok(ratio(m[1], panelBgMatch[1]) >= 4.5, 'کنتراست شب کم است');
});

test('پنجره‌ی بررسی سلامت در هر دو تم رنگ ثابت و خوانا دارد', () => {
  const s = css();
  const block = s.match(/\/\* v5\.9\.1[^]*$/);
  assert.ok(block, 'بلوک v5.9.1 در styles.css نیست');
  const b = block[0];
  assert.ok(/\.hc-panel\s*\{[^}]*background:\s*#ffffff\s*!important/i.test(b), 'زمینه‌ی روز تعیین نشده');
  assert.ok(/\.hc-title\s*\{[^}]*color:\s*#8f1d2c\s*!important/i.test(b), 'رنگ عنوان روز تعیین نشده');
  assert.ok(/body\.theme-dark \.hc-panel\s*\{[^}]*background:\s*#0c0c0c\s*!important/i.test(b), 'زمینه‌ی شب تعیین نشده');
  assert.ok(/body\.theme-dark \.hc-title\s*\{[^}]*color:\s*#f2a9b3\s*!important/i.test(b), 'رنگ عنوان شب تعیین نشده');
  assert.ok(ratio('#8f1d2c', '#ffffff') >= 4.5, 'کنتراست عنوان در روز کم است');
  assert.ok(ratio('#f2a9b3', '#0c0c0c') >= 4.5, 'کنتراست عنوان در شب کم است');
});

test('پنجره‌ی سلامت از کلاس استفاده می‌کند، نه رنگ تابع تم', () => {
  const js = fs.readFileSync(path.join(ROOT, 'addons.js'), 'utf8');
  assert.ok(/class="hc-panel"/i.test(js), 'پنل کلاس hc-panel ندارد');
  assert.ok(/class="hc-title"/i.test(js), 'عنوان کلاس hc-title ندارد');
  assert.ok(!/background:#fff;color:#1d1d1f;border-radius:18px 18px 0 0/i.test(js), 'رنگ ثابت قدیمی هنوز داخل تابع است');
});

test.after(() => setTimeout(() => process.exit(0), 50));
