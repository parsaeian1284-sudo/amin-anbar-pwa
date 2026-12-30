/* v5.18.44 — صدای قشنگ آفلاین tiny-ava (مانا): دانلود اختیاری، بدون بارگذاری هنگام باز شدن */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const tiny = require(path.join(ROOT, 'tiny-ava.js'));

test('نسخه 5.18.44 همه‌جا هم‌گام است', () => {
  assert.match(read('package.json'), /"version": "5\.18\.44"/);
  assert.match(read('app.js'), /APP_VERSION = '5\.18\.44'/);
  assert.match(read('index.html'), /v5\.18\.44/);
  assert.match(read('sw.js'), /amin-anbar-v5\.18\.44/);
  assert.match(read('manifest.json'), /v5\.18\.44/);
});

test('فایل‌های دانلود: مدل ۴۶MB + موتور اجرا، صدای مانا، نشانی قفل‌شده', () => {
  assert.equal(tiny.VOICE_ID, 2); // mana
  assert.ok(tiny.MODEL_BYTES > 45 * 1048576 && tiny.MODEL_BYTES < 47 * 1048576,
    'حجم مدل‌ها باید حدود ۴۶ مگابایت باشد: ' + tiny.MODEL_BYTES);
  assert.ok(tiny.TOTAL_BYTES > 56 * 1048576 && tiny.TOTAL_BYTES < 58 * 1048576,
    'حجم کل دانلود باید حدود ۵۷ مگابایت باشد: ' + tiny.TOTAL_BYTES);
  for (const f of tiny.FILES) {
    assert.match(f.url, /^https:\/\//);
    assert.ok(f.bytes > 0);
  }
  assert.ok(tiny.FILES.some((f) => f.url.includes('raw.githubusercontent.com/mallahyari/tiny-ava/188fd27/')));
  assert.ok(tiny.FILES.some((f) => f.url.includes('onnxruntime-web@1.20.1')));
  assert.equal(tiny.SYMBOLS.length, 84);
});

test('هنگام باز شدن اپ هیچ دانلود/بارگذاری مدلی نیست', () => {
  const html = read('index.html');
  assert.ok(!html.includes('tiny-ava'), 'index.html نباید tiny-ava را بارگذاری کند');
  const a = read('assistant.js');
  // دانلود فقط داخل گردانندهٔ ضربهٔ دکمه صدا زده می‌شود
  assert.equal((a.match(/downloadAll\(/g) || []).length, 1);
  assert.match(a, /aiTinyDownloadBtn'\)\.addEventListener\('click', startTinyDownload_\)/);
  assert.ok(!/DOMContentLoaded[\s\S]{0,200}tiny/i.test(a));
  const sw = read('sw.js');
  assert.ok(!sw.includes('.onnx'), 'سرویس‌ورکر نباید مدل پیش‌کش کند');
  assert.ok(!sw.includes('raw.githubusercontent.com'));
  assert.ok(!sw.includes('cdn.jsdelivr.net'));
  assert.ok(sw.includes("'./tiny-ava.js'"), 'پوستهٔ کوچک باید در فایل‌های اختیاری باشد');
  const required = sw.slice(sw.indexOf('REQUIRED_FILES'), sw.indexOf('OPTIONAL_FILES'));
  assert.ok(!required.includes('tiny-ava'), 'tiny-ava نباید جزو پوستهٔ اجباری نصب باشد');
  assert.match(sw, /amin-tiny-ava-v1/); // کش جدا در پاک‌سازی activate می‌ماند
  assert.match(sw, /vendor\/tiny-ava/); // مدل هم‌دامنه وارد کش اپ نمی‌شود
});

test('مسیریابی صدا: آنلاین سرور اول، آفلاین مانا و در خطا/نبود دانلود eSpeak', () => {
  const a = read('assistant.js');
  assert.match(a, /navigator\.onLine === false\) speakOffline_\(clean, seq\);\s*\n\s*else speakServer_\(clean, seq\);/);
  assert.match(a, /if \(tinyDownloaded_\(\)\) \{\s*\n\s*speakTiny_\(clean, seq, function \(\) \{ speakOfflineLegacy_\(clean, seq\); \}\);/);
  assert.match(a, /speakOfflineLegacy_\(clean, seq\);\s*\n  \}/);
  // مسیر قبلی دست‌نخورده مانده: صدای گوشی و eSpeak با fa+f1
  assert.match(a, /loadVoice\('fa\+f1'\)/);
  assert.match(a, /speakPhoneVoice_\(clean, seq/);
  // کارت دانلود فارسی با حجم، پیشرفت، وضعیت و اعتبار مدل
  assert.match(a, /صدای قشنگ آفلاین MOBO/);
  assert.match(a, /حدود 57 مگابایت/);
  assert.match(a, /مدل صدا 46 \+ موتور اجرا 11/);
  assert.match(a, /id="aiTinyBar"/);
  assert.match(a, /id="aiTinyStatus"/);
  assert.match(a, /Powered by <a href="https:\/\/github\.com\/mallahyari\/tiny-ava"/);
  assert.match(a, /Mehdi Allahyari \/ OncillaAI/);
  // MOBO همچنان جابه‌جا می‌شود
  assert.match(a, /makeDraggable_\(fab, fab, FAB_POS_KEY\)/);
  assert.match(a, /makeDraggable_\(panel, sheet\.querySelector\('\.ai-head'\), POS_KEY\)/);
});

test('تلفظ: نرمال‌سازی، اضافه، واژهٔ لاتین و ساخت شناسه‌ها', async () => {
  assert.equal(tiny.normalizeFa('يك كتابِ من، چطوري؟'), 'یک کتابِ من, چطوری?');
  assert.deepEqual(tiny.splitSentences('سلام عزیزم. موجودی چقدر است؟'),
    ['سلام عزیزم.', 'موجودی چقدر است؟']);
  const words = tiny.repr1ToWords('ketAb-e man');
  assert.equal(words.length, 2);
  assert.deepEqual(words[0].map((p) => p[0]), ['k', 'e', 't', 'ɑ', 'b', 'e']);
  assert.equal(words[0][3][1], 1); // تکیهٔ اصلی روی آخرین واکهٔ بن
  assert.equal(words[0][5][1], 2); // اضافه
  const lex = new Map([['hello', 'h ə ˈl oʊ']]);
  const latin = tiny.latinToWords('hello TV', lex);
  assert.deepEqual(latin[0].map((p) => p[0]), ['h', 'ə', 'l', 'oʊ']);
  assert.equal(latin[0][2][1], 1);
  assert.ok(latin.length >= 2); // TV حرف‌به‌حرف خوانده می‌شود
  const ph = await tiny.phonemize('سلام پارسا', async () => 'salAm-e pArsA', lex);
  assert.equal(ph.ids[0], 1); // <bos>
  assert.equal(ph.ids[ph.ids.length - 1], 2); // <eos>
  assert.ok(ph.syms.includes('<sp>'));
  assert.ok(ph.stress.includes(2));
  assert.equal(ph.ids.length, ph.stress.length);
  const wav = tiny.encodeWav(new Float32Array([0, 0.5, -0.5]), 24000);
  assert.equal(Buffer.from(wav.slice(0, 4)).toString('ascii'), 'RIFF');
  assert.equal(wav.length, 44 + 6);
  assert.equal(typeof tiny.supportsSimd(), 'boolean');
});

function fakeDeps(sizes) {
  const store = new Map();
  const cachesObj = {
    async open() {
      return {
        async match(url) {
          const hit = store.get(url);
          if (!hit) return undefined;
          return { arrayBuffer: async () => hit.buffer.slice(hit.byteOffset, hit.byteOffset + hit.byteLength) };
        },
        async put(url, res) { store.set(url, new Uint8Array(await res.arrayBuffer())); }
      };
    },
    async delete() { store.clear(); return true; }
  };
  const flags = new Map();
  const storage = {
    getItem: (k) => (flags.has(k) ? flags.get(k) : null),
    setItem: (k, v) => flags.set(k, String(v)),
    removeItem: (k) => flags.delete(k)
  };
  let fetches = 0;
  const fetchFn = async (url) => {
    fetches++;
    const size = sizes[url];
    const bytes = new Uint8Array(size).fill(7);
    let sent = false;
    return {
      ok: true,
      status: 200,
      body: {
        getReader() {
          return {
            async read() {
              if (sent) return { done: true };
              sent = true;
              return { done: false, value: bytes };
            }
          };
        }
      },
      arrayBuffer: async () => bytes.buffer
    };
  };
  return { store, cachesObj, storage, fetchFn, fetches: () => fetches };
}

test('دانلود: پیشرفت، پرچم فقط بعد از تکمیل، ادامه بدون دانلود دوباره، حذف', async () => {
  const originals = tiny.FILES.map((f) => f.bytes);
  const sizes = {};
  tiny.FILES.forEach((f, i) => { f.bytes = 100 + i; sizes[f.url] = f.bytes; });
  try {
    const deps = fakeDeps(sizes);
    const progress = [];
    await tiny.downloadAll({ ...deps, onProgress: (p) => progress.push(p.doneBytes) });
    assert.equal(deps.fetches(), tiny.FILES.length);
    assert.equal(tiny.flagOn(deps.storage), true);
    assert.equal(await tiny.cacheStatus(deps.cachesObj), 'ready');
    for (let i = 1; i < progress.length; i++) assert.ok(progress[i] >= progress[i - 1]);
    // دانلود دوباره: همه از کش می‌آید و شبکه‌ای در کار نیست
    const before = deps.fetches();
    await tiny.downloadAll({ ...deps, onProgress: () => {} });
    assert.equal(deps.fetches(), before);
    await tiny.removeAll(deps);
    assert.equal(tiny.flagOn(deps.storage), false);
    assert.equal(await tiny.cacheStatus(deps.cachesObj), 'none');
  } finally {
    tiny.FILES.forEach((f, i) => { f.bytes = originals[i]; });
  }
});

test('دانلود ناقص: خطا می‌دهد و پرچم آماده نمی‌نشیند', async () => {
  const originals = tiny.FILES.map((f) => f.bytes);
  const sizes = {};
  tiny.FILES.forEach((f, i) => { f.bytes = 100 + i; sizes[f.url] = f.bytes; });
  sizes[tiny.FILES[3].url] = 5; // فایل کوتاه می‌رسد
  try {
    const deps = fakeDeps(sizes);
    await assert.rejects(() => tiny.downloadAll({ ...deps, onProgress: () => {} }), /کامل نرسید/);
    assert.equal(tiny.flagOn(deps.storage), false);
    assert.equal(await tiny.cacheStatus(deps.cachesObj), 'partial');
  } finally {
    tiny.FILES.forEach((f, i) => { f.bytes = originals[i]; });
  }
});
