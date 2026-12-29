/* الماس‌های شیشه‌ای مایع + حباب انتخاب داخل برنامه (v5.18.40، محلی/پیش‌نمایش) */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('الماس مایع: شناور، فشرده‌شدن لمس، کش‌آمدن و برگشت فنری در CSS', () => {
  const css = read('tools/design.src.css');
  assert.match(css, /liquidDiamondFloat/);
  assert.match(css, /liquidDiamondSpring/);
  assert.match(css, /\.orbit2-item\.liquid-press/);
  assert.match(css, /\.orbit2-item\.liquid-drag/);
  assert.match(css, /--liquid-y:-5px/);
  assert.match(css, /backdrop-filter:blur\(10px\) saturate\(1\.35\)/);
});

test('هویت کهکشان الماس حفظ شده: عدد زنده و درخشش طلایی کار فوری', () => {
  const css = read('tools/design.src.css');
  assert.match(css, /\.orbit2-item\.urgent \{[^}]*galaxyPulse/);
  assert.match(css, /orbit2-live/);
  const addons = read('addons.js');
  assert.match(addons, /__aminGalaxyLiveNumbers/);
  assert.match(addons, /منتظر بارگیری/);
});

test('لمس و کشیدن الماس در addons: فنر برگشت و لغو کلیک بعد از کشیدن واقعی', () => {
  const addons = read('addons.js');
  assert.match(addons, /liquid-press/);
  assert.match(addons, /liquid-spring/);
  assert.match(addons, /suppressClickUntil/);
  assert.match(addons, /--drag-x/);
});

test('حباب انتخاب liquid glass داخل برنامه مثل ستاره', () => {
  const css = read('tools/design.src.css');
  assert.match(css, /\.liquid-selection \{/);
  assert.match(css, /\.liquid-select > \.chip\.active/);
  const addons = read('addons.js');
  assert.ok(addons.includes('liquid-selection'), 'حباب انتخاب نیست');
  assert.ok(addons.includes('bubble.animate'), 'سر خوردن حباب نیست');
  assert.ok(addons.includes('__aminLiquidSelectionRefresh'), 'تازه‌سازی حباب نیست');
});

test('reduced motion حرکت مایع را خاموش می‌کند', () => {
  const css = read('tools/design.src.css');
  assert.match(css, /prefers-reduced-motion: reduce[\s\S]*liquidDiamondSpring|prefers-reduced-motion: reduce[\s\S]*\.liquid-selection/);
  const tail = css.slice(css.lastIndexOf('prefers-reduced-motion'));
  assert.match(tail, /animation:none/);
  assert.match(tail, /\.liquid-selection/);
});

test('نسخه 5.18.43 همه‌جا هم‌گام است', () => {
  assert.match(read('package.json'), /"version": "5\.18\.43"/);
  assert.match(read('app.js'), /APP_VERSION = '5\.18\.43'/);
  assert.match(read('sw.js'), /amin-anbar-v5\.18\.43/);
});
