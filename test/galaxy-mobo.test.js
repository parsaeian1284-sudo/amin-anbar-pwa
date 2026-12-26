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
  assert.match(a, /سلام پارسا عزیزم، من اینجام و ساکت گوش می‌دم/);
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
  assert.match(a, /کنارتم عزیزم؛ میکروفن خودکار باز می‌شود و ساکت گوش می‌دهم/);
  assert.match(a, /id="aiProvBar"[^>]*style="display:none"/);
  assert.match(a, /تنظیمات موتور/);
  assert.match(a, /MOBO · هوشمند/);
  assert.doesNotMatch(a, /formatEngineTag_[\s\S]{0,300}Gemini \(پشتیبان\)/);
});

test('صدای MOBO: بازشدن ساکت و میکروفن پیوسته، پاسخ‌ها خوانده می‌شوند و fallback صدای سروری هست', () => {
  const a = read('assistant.js');
  assert.doesNotMatch(a, /speak_\('سلام پارسا عزیزم/);
  assert.match(a, /function open\(\) \{[\s\S]*?startListening_\(\);/);
  assert.match(a, /rec\.continuous = true/);
  assert.match(a, /rec\.interimResults = true/);
  assert.match(a, /if \(ctx\.micWanted\) return;/);
  assert.match(a, /speakOffline_/);
  assert.match(a, /navigator\.onLine === false/);
  assert.match(a, /u\.lang = 'fa-IR'/);
  assert.match(a, /kind: 'tts'/);
  assert.match(a, /speakServer_/);
  assert.doesNotMatch(a, /صدای فارسی روی این گوشی پیدا نشد؛ پاسخ‌ها را متنی می‌بینی/);
  assert.match(a, /صدا روشن/);
  assert.match(a, /صدا خاموش/);
  assert.match(a, /if \(!ctx\.suppressSpeak\) speak_\(\(opts && opts\.speakText\) \|\| div\.textContent, false, opts && opts\.speakDone\);/);
});
