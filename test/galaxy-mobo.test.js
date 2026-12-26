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

test('MOBO جلوست: زیرعنوان و برچسب موتورها جلوی کاربر نیست و تنظیمات موتور پنهان است', () => {
  const a = read('assistant.js');
  assert.doesNotMatch(a, /Gemini · Groq/);
  assert.match(a, /کنارتم عزیزم؛ با صدا یا تایپ باهام حرف بزن/);
  assert.match(a, /id="aiProvBar"[^>]*style="display:none"/);
  assert.match(a, /تنظیمات موتور/);
  assert.match(a, /MOBO · هوشمند/);
  assert.doesNotMatch(a, /formatEngineTag_[\s\S]{0,300}Gemini \(پشتیبان\)/);
});

test('صدای MOBO: سلام در هر بازشدن، پاسخ‌ها خوانده می‌شوند و fallback صدای سروری هست', () => {
  const a = read('assistant.js');
  assert.match(a, /speak_\('سلام پارسا عزیزم[^']*', true\);/);
  assert.doesNotMatch(a, /if \(firstOpen\) speak_/);
  assert.match(a, /speakOffline_/);
  assert.match(a, /navigator\.onLine === false/);
  assert.match(a, /u\.lang = 'fa-IR'/);
  assert.match(a, /kind: 'tts'/);
  assert.match(a, /speakServer_/);
  assert.doesNotMatch(a, /صدای فارسی روی این گوشی پیدا نشد؛ پاسخ‌ها را متنی می‌بینی/);
  assert.match(a, /صدا روشن/);
  assert.match(a, /صدا خاموش/);
  assert.match(a, /if \(!ctx\.suppressSpeak\) speak_\(div\.textContent, false\);/);
});
