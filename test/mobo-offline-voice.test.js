/* صدای فارسی آفلاین MOBO: اولویت سرور آنلاین، fallback داخل اپ، کش و سنتز واقعی */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { pathToFileURL } = require('node:url');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

const OFFLINE_FILES = [
  'vendor/spellophone/dist/browser.js',
  'vendor/spellophone/dist/core-w4y-vCu9.js',
  'vendor/spellophone/wasm/espeak-ng.js',
  'vendor/spellophone/wasm/espeak-ng.wasm.b64.txt',
  'vendor/spellophone/espeak-ng-data/manifest.json',
  'vendor/spellophone/espeak-ng-data/core.bin.gz.b64.txt',
  'vendor/spellophone/espeak-ng-data/fa_dict.gz.b64.txt',
  'vendor/spellophone/espeak-ng-data/en_dict.gz.b64.txt'
];

test('صدای MOBO: آنلاین سرور مقدم است و آفلاین/خطای سرور به صدای داخل اپ می‌رسد', () => {
  const a = read('assistant.js');
  // آنلاین حتی با صدای فارسی گوشی، اول سرور؛ آفلاین مستقیم صدای داخل اپ
  assert.match(a, /navigator\.onLine === false\) speakOffline_\(clean, seq\);\s*\n\s*else speakServer_\(clean, seq\);/);
  // هر شکست مسیر سرور (بدون توکن، پاسخ ناموفق، صوت خالی، خطای پخش/شبکه) fallback آفلاین دارد
  assert.match(a, /var fallback = function \(\) \{ speakOffline_\(clean, seq\); \};/);
  assert.match(a, /if \(!token\) \{ fallback\(\); return; \}/);
  assert.match(a, /if \(!res\.ok\) \{ fallback\(\); return; \}/);
  assert.match(a, /playSpeakBlob_\(blob, seq, fallback\);/);
  // موتور آفلاین تنبل و فقط هنگام نیاز بارگذاری می‌شود، با صدای فارسی
  assert.match(a, /import\(moduleUrl\)/);
  assert.match(a, /languages: \['fa'\]/);
  assert.match(a, /loadVoice\('fa\+f1'\)/);
  assert.match(a, /synthesize\(chunk, \{ voice: 'fa\+f1', rate: 145, pitch: 52 \}\)/);
  assert.match(a, /function unlockSpeakAudio_\(\)/);
  assert.match(a, /faNumberWords/);
  // دکمه صدا و بستن پنل همهٔ مسیرها را از یک نقطه قطع می‌کنند
  assert.match(a, /if \(!ctx\.speakOn\) stopSpeak_\(\);/);
  assert.match(a, /function close\(\) \{[\s\S]*?stopSpeak_\(\);/);
  assert.doesNotMatch(a, /speak_\('سلام پارسا عزیزم/);
  assert.match(a, /function open\(\) \{[\s\S]*?startListening_\(\);/);
});

test('فایل‌های صدای آفلاین: در assistant و کش سرویس‌ورکر یکسان و روی دیسک‌اند، حجم معقول است', () => {
  const a = read('assistant.js');
  const sw = read('sw.js');
  let total = 0;
  for (const f of OFFLINE_FILES) {
    assert.ok(a.includes("'" + f + "'"), 'assistant.js فایل آفلاین را نمی‌شناسد: ' + f);
    assert.ok(sw.includes("'./" + f + "'"), 'sw.js فایل آفلاین را پیش‌کش نمی‌کند: ' + f);
    const p = path.join(root, f);
    assert.ok(fs.existsSync(p), 'فایل صدای آفلاین نیست: ' + f);
    total += fs.statSync(p).size;
  }
  assert.ok(total < 1600000, 'حجم صدای آفلاین بیش از حد شد: ' + total);
  const manifest = JSON.parse(read('vendor/spellophone/espeak-ng-data/manifest.json'));
  assert.strictEqual(manifest.dictionaries.fa.file, 'fa_dict.gz');
  assert.strictEqual(manifest.dictionaries.en.file, 'en_dict.gz');
  assert.match(read('vendor/spellophone/LICENSE'), /GNU GENERAL PUBLIC LICENSE/);
  assert.match(read('vendor/spellophone/README-fa.md'), /GPL-3\.0-or-later/);
  assert.match(read('vendor/spellophone/README-fa.md'), /spellophone/);
});

test('موتور آفلاین داخل اپ واقعاً فارسی سنتز می‌کند (بدون شبکهٔ بیرونی)', async () => {
  // باینری‌ها در مخزن base64 متنی‌اند (مسیر انتشار باینری قبول نمی‌کند)؛
  // برای تست، از همان فایل‌های متنی در پوشهٔ موقت بازسازی می‌شوند.
  const os = require('node:os');
  const srcDir = path.join(root, 'vendor', 'spellophone');
  const vendorDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spellophone-'));
  fs.cpSync(srcDir, vendorDir, { recursive: true });
  for (const rel of ['wasm/espeak-ng.wasm', 'espeak-ng-data/core.bin.gz', 'espeak-ng-data/fa_dict.gz', 'espeak-ng-data/en_dict.gz']) {
    const b64 = fs.readFileSync(path.join(srcDir, rel + '.b64.txt'), 'utf8');
    fs.writeFileSync(path.join(vendorDir, rel), Buffer.from(b64.replace(/\s+/g, ''), 'base64'));
  }
  const server = http.createServer((req, res) => {
    const p = path.join(vendorDir, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!p.startsWith(vendorDir) || !fs.existsSync(p) || !fs.statSync(p).isFile()) {
      res.writeHead(404); res.end(); return;
    }
    res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
    res.end(fs.readFileSync(p));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = server.address().port;
    const mod = await import(pathToFileURL(path.join(vendorDir, 'dist', 'browser.js')).href);
    const espeak = await mod.createEspeak({
      dataUrl: 'http://127.0.0.1:' + port + '/espeak-ng-data/',
      languages: ['fa']
    });
    await espeak.loadVoice('fa+f1');
    const result = espeak.synthesize('سلام پارسا عزیزم، من اینجام. موجودی آبادیس بیست و یک متر است.', {
      voice: 'fa+f1', rate: 145, pitch: 52
    });
    assert.ok(result.samples.length > result.sampleRate, 'صدای فارسی آفلاین کوتاه‌تر از یک ثانیه شد');
    const wav = mod.encodeWav(result.samples, result.sampleRate);
    assert.strictEqual(Buffer.from(wav.slice(0, 4)).toString('ascii'), 'RIFF');
  } finally {
    server.close();
    fs.rmSync(vendorDir, { recursive: true, force: true });
  }
});
