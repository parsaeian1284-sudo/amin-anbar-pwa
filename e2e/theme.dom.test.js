/* ============================================================
   تست خوانایی — انبار امین
   قاعده: کارت «اتصال آنلاین» در هر دو تم زمینهٔ تیره دارد، پس متنش
   باید روشن باشد (نسبت کنتراست ≥ 4.5). پالت رنگ واحد از design.css
   خوانده می‌شود: مخمل و طلا (شب) + کاغذ و لاجورد و زعفران (روز).
   اجرا: node --test e2e/theme.dom.test.js
   ============================================================ */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('./harness');

const css = () => fs.readFileSync(path.join(ROOT, 'design.css'), 'utf8');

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

test('کارت اتصال آنلاین در هر دو تم متن روشن دارد (عنوان و نوار وضعیت)', () => {
  const s = css();
  assert.ok(/#cloudPanel #cloudStatus[^{]*\{[^}]*color:\s*#f4efe6\s*!important/i.test(s),
    'رنگ نوار وضعیت روشن نشده');
  assert.ok(/#cloudPanel \.cloud-login-brand strong[^{]*\{[^}]*color:\s*#f4efe6\s*!important/i.test(s),
    'رنگ عنوان کارت روشن نشده');
});

test('زمینهٔ کارت تیره است، پس متن روشن کنتراست کافی دارد', () => {
  const s = css();
  const m = s.match(/#cloudPanel\s*\{[^}]*background:\s*(#[0-9a-fA-F]{6})/);
  assert.ok(m, 'رنگ زمینهٔ کارت پیدا نشد');
  const panelBg = m[1];
  const r = ratio('#f4efe6', panelBg);
  assert.ok(r >= 4.5, 'کنتراست متن روی کارت ' + r + ' است (کمتر از 4.5)');
});

test('تم شب هم دست‌نخورده مانده (متن روشن روی کارت مخملی)', () => {
  const s = css();
  const m = s.match(/#cloudPanel #cloudStatus[^{]*\{[^}]*color:\s*(#[0-9a-fA-F]{6})\s*!important/);
  assert.ok(m, 'قاعده‌ی نوار وضعیت پیدا نشد');
  const panelBgMatch = s.match(/#cloudPanel\s*\{[^}]*background:\s*(#[0-9a-fA-F]{6})/);
  assert.ok(ratio(m[1], panelBgMatch[1]) >= 4.5, 'کنتراست شب کم است');
});

test('پنجره‌ی بررسی سلامت در هر دو تم رنگ ثابت و خوانا دارد', () => {
  const s = css();
  assert.ok(/\.hc-panel\s*\{[^}]*background:\s*#fffdf8\s*!important/i.test(s), 'زمینه‌ی روز تعیین نشده');
  assert.ok(/\.hc-title\s*\{[^}]*color:\s*#b4232a\s*!important/i.test(s), 'رنگ عنوان روز تعیین نشده');
  assert.ok(/body\.theme-dark \.hc-panel\s*\{[^}]*background:\s*#14120e\s*!important/i.test(s), 'زمینه‌ی شب تعیین نشده');
  assert.ok(/body\.theme-dark \.hc-title\s*\{[^}]*color:\s*#e8837a\s*!important/i.test(s), 'رنگ عنوان شب تعیین نشده');
  assert.ok(ratio('#b4232a', '#fffdf8') >= 4.5, 'کنتراست عنوان در روز کم است');
  assert.ok(ratio('#e8837a', '#14120e') >= 4.5, 'کنتراست عنوان در شب کم است');
});

test('پنجره‌ی سلامت از کلاس استفاده می‌کند، نه رنگ تابع تم', () => {
  const js = fs.readFileSync(path.join(ROOT, 'addons.js'), 'utf8');
  assert.ok(/class="hc-panel"/i.test(js), 'پنل کلاس hc-panel ندارد');
  assert.ok(/class="hc-title"/i.test(js), 'عنوان کلاس hc-title ندارد');
  assert.ok(!/background:#fff;color:#1d1d1f;border-radius:18px 18px 0 0/i.test(js), 'رنگ ثابت قدیمی هنوز داخل تابع است');
});

test.after(() => setTimeout(() => process.exit(0), 50));
