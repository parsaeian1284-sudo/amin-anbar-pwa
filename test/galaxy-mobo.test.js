const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('MOBO: چهره و نام روی دکمه شناور و پنل، صدای فارسی و میکروفون', () => {
  const a = read('assistant.js');
  assert.match(a, /mobo-face\.svg/);
  assert.match(a, /dir="ltr">MOBO</);
  assert.match(a, /سلام پارسا عزیزم، من اینجام\. کدوم قسمت بریم و چکار کنیم؟/);
  assert.match(a, /SpeechSynthesisUtterance/);
  assert.match(a, /rec\.lang = 'fa-IR'/);
  assert.ok(fs.existsSync(path.join(root, 'mobo-face.svg')));
  assert.match(read('sw.js'), /mobo-face\.svg/);
});

test('کهکشان لوزی‌ها: عدد زنده و درخشش کار فوری در addons و CSS', () => {
  const addons = read('addons.js');
  assert.match(addons, /__aminGalaxyLiveNumbers/);
  assert.match(addons, /منتظر بارگیری/);
  assert.match(addons, /کم‌موجود/);
  const css = read('tools/design.src.css');
  assert.match(css, /galaxyPulse/);
  assert.match(css, /orbit2-live/);
  assert.match(css, /prefers-reduced-motion/);
});
