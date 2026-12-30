/* ============================================================
   tiny-ava.js — صدای فارسی قشنگ آفلاین MOBO (اختیاری، دانلود یک‌باره)
   ------------------------------------------------------------
   مدل tiny-ava v2 (صدای زنانهٔ «مانا»، استودیویی) + G2P فارسی،
   فقط وقتی پارسا خودش دکمهٔ دانلود را در تنظیمات MOBO می‌زند
   دانلود و در CacheStorage جدا ذخیره می‌شود؛ هنگام باز شدن اپ
   هیچ دانلود/بارگذاری مدلی اتفاق نمی‌افتد. آنلاین همیشه صدای
   سروری مقدم است و اگر این صدا دانلود نشده یا خطا بدهد، مسیر
   قبلی (صدای فارسی گوشی / eSpeak داخل اپ) پشتیبان است.

   Powered by tiny-ava (Mehdi Allahyari / OncillaAI)
   https://github.com/mallahyari/tiny-ava — وزن‌های مدل CC BY 4.0
   موتور اجرا: ONNX Runtime Web 1.20.1 (MIT)
   این فایل پیاده‌سازی خودمان برای انبار امین است.
   ============================================================ */
(function (root) {
  'use strict';

  var CACHE_NAME = 'amin-tiny-ava-v1'; // جدا از کش اپ تا به‌روزرسانی نسخه حذفش نکند
  var FLAG_KEY = 'amin_tiny_ava_v1';
  var VOICE_ID = 2; // mana — زنانهٔ استودیویی؛ parisa=0
  var SAMPLE_RATE = 24000;

  // نشانی‌ها روی نسخهٔ ثابت قفل شده‌اند تا تغییر بالادستی بی‌صدا چیزی را نشکند.
  // اگر روزی فایل‌ها روی دامنهٔ خودمان میزبانی شدند، فقط همین دو پایه عوض می‌شود.
  var MODEL_BASE = 'https://raw.githubusercontent.com/mallahyari/tiny-ava/188fd27/demo/assets/';
  var ORT_BASE = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';

  // حجم دقیق هر فایل (بایت) — برای پیشرفت صادقانه و راستی‌آزمایی دانلود.
  // مدل‌ها ۴۶٫۰ مگابایت + موتور اجرا ۱۰٫۸ مگابایت = حدود ۵۷ مگابایت.
  var FILES = [
    { id: 'ort-js', url: ORT_BASE + 'ort.wasm.min.js', bytes: 49026, type: 'text/javascript', label: 'موتور اجرا' },
    { id: 'ort-mjs', url: ORT_BASE + 'ort-wasm-simd-threaded.mjs', bytes: 24618, type: 'text/javascript', label: 'موتور اجرا' },
    { id: 'ort-wasm', url: ORT_BASE + 'ort-wasm-simd-threaded.wasm', bytes: 11246032, type: 'application/wasm', label: 'موتور اجرا' },
    { id: 'g2p-enc', url: MODEL_BASE + 'g2p/g2p_encoder.onnx', bytes: 3459754, type: 'application/octet-stream', label: 'تلفظ فارسی' },
    { id: 'g2p-dec', url: MODEL_BASE + 'g2p/g2p_decoder.onnx', bytes: 5305604, type: 'application/octet-stream', label: 'تلفظ فارسی' },
    { id: 'lexicon', url: MODEL_BASE + 'lexicon_en.tsv', bytes: 3454357, type: 'text/plain; charset=utf-8', label: 'واژه‌نامهٔ لاتین' },
    { id: 'tts', url: MODEL_BASE + 'tiny-ava-v2.onnx', bytes: 36034045, type: 'application/octet-stream', label: 'مدل صدای مانا' }
  ];
  var TOTAL_BYTES = FILES.reduce(function (a, f) { return a + f.bytes; }, 0);
  var MODEL_BYTES = FILES.filter(function (f) { return f.url.indexOf(MODEL_BASE) === 0; })
    .reduce(function (a, f) { return a + f.bytes; }, 0);

  // جدول ۸۴ نمادی مدل (رابط ورودی مدل؛ از tiny-ava-v2.json)
  var SYMBOLS = [
    '<pad>', '<bos>', '<eos>', '<sp>', '<unk>',
    ',', '.', '?', '!', ';', ':', '"', "'", '(', ')', '—', '…',
    'p', 'b', 't', 'd', 'k', 'ɡ', 'f', 'v', 'θ', 'ð', 's', 'z', 'ʃ', 'ʒ', 'h',
    'm', 'n', 'ŋ', 'l', 'ɹ', 'j', 'w', 'tʃ', 'dʒ', 'ɾ', 'ʔ', 'q', 'x', 'r',
    'ə', 'ɐ', 'ɚ', 'ᵻ', 'ɪ', 'i', 'iː', 'ɛ', 'æ', 'ʌ', 'ɑː', 'ɔ', 'ɔː', 'ʊ', 'uː', 'ɜː',
    'eɪ', 'aɪ', 'ɔɪ', 'oʊ', 'aʊ', 'iə', 'oː',
    'ɑːɹ', 'ɔːɹ', 'oːɹ', 'ɪɹ', 'ɛɹ', 'ʊɹ', 'aɪɚ', 'aɪə', 'əl', 'n̩',
    'a', 'e', 'o', 'u', 'ɑ'
  ];
  var SYMBOL_ID = {};
  SYMBOLS.forEach(function (s, i) { SYMBOL_ID[s] = i; });
  var PHONES = {};
  SYMBOLS.slice(17).forEach(function (s) { PHONES[s] = 1; });
  var VOWELS = {};
  SYMBOLS.slice(46).forEach(function (s) { VOWELS[s] = 1; });
  var PUNCT = { ',': 1, '.': 1, '?': 1, '!': 1, ';': 1, ':': 1, '"': 1, "'": 1, '(': 1, ')': 1, '—': 1, '…': 1 };

  // خروجی G2P فارسی به خط لاتین ساده (repr1) است؛ نگاشت هر نویسه به IPA مدل.
  var REPR1_IPA = {
    a: 'a', A: 'ɑ', e: 'e', o: 'o', i: 'i', u: 'u',
    p: 'p', b: 'b', t: 't', d: 'd', k: 'k', g: 'ɡ', q: 'q', '?': 'ʔ',
    f: 'f', v: 'v', s: 's', z: 'z', S: 'ʃ', Z: 'ʒ', ';': 'ʒ', x: 'x', h: 'h',
    C: 'tʃ', j: 'dʒ', m: 'm', n: 'n', l: 'l', r: 'r', y: 'j'
  };

  var CHAR_FIX = {
    'ي': 'ی', 'ى': 'ی', 'ك': 'ک', 'ة': 'ه', 'ۀ': 'ه',
    'أ': 'ا', 'إ': 'ا', 'ٱ': 'ا', 'ـ': '', '​': '', '‍': '', '﻿': '', ' ': ' ',
    '،': ',', '؟': '?', '؛': ';', '«': '"', '»': '"',
    '‘': "'", '’': "'", '“': '"', '”': '"', '–': '—', '―': '—'
  };

  function normalizeFa(text) {
    var s = String(text || '').normalize('NFC');
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      out += Object.prototype.hasOwnProperty.call(CHAR_FIX, ch) ? CHAR_FIX[ch] : ch;
    }
    out = out.replace(/[ً-ٍْ-ٰٟ]/g, ''); // اعراب، جز فتحه/کسره/ضمهٔ معنادار
    out = out.replace(/\.{3,}/g, '…').replace(/-{2,}|\s-\s/g, '—');
    out = out.replace(/‌+/g, '‌').replace(/\s+‌|‌\s+/g, ' ');
    return out.replace(/\s+/g, ' ').trim();
  }

  function splitSentences(text) {
    var clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return [];
    var parts = clean.split(/(?<=[.!؟?…]["')\]»]?)\s+/)
      .map(function (s) { return s.trim(); })
      .filter(function (s) { return /[\p{L}\p{N}]/u.test(s); });
    var out = [];
    parts.forEach(function (s) {
      if (s.length <= 95) { out.push(s); return; }
      var clauses = s.split(/(?<=[،,؛;:—])\s+/)
        .map(function (c) { return c.trim(); })
        .filter(function (c) { return /[\p{L}\p{N}]/u.test(c); });
      if (clauses.length > 1) out.push.apply(out, clauses);
      else out.push(s);
    });
    return out;
  }

  // «ketAb-e man» -> واژه‌ها با [واج، تکیه]؛ اضافه (e/ye پایانی) تکیهٔ ۲ می‌گیرد.
  function repr1ToWords(repr1) {
    var words = [];
    String(repr1 || '').trim().split(/\s+/).forEach(function (raw) {
      if (!raw) return;
      var m = raw.match(/^(.*?)-(ye|e)$/);
      var stem = (m && m[1] ? m[1] : raw).replace(/-/g, '');
      var ezafe = m && m[1] ? m[2] : '';
      if (stem.length >= 2 && stem[0] === '?' && 'aAeoiu'.indexOf(stem[1]) !== -1) stem = stem.slice(1);
      var phones = [];
      for (var i = 0; i < stem.length; i++) {
        if (stem[i] === 'z' && stem[i + 1] === 'h') { phones.push(['ʒ', 0]); i++; continue; }
        var ipa = REPR1_IPA[stem[i]];
        if (ipa) phones.push([ipa, 0]);
      }
      for (var j = phones.length - 1; j >= 0; j--) {
        if (VOWELS[phones[j][0]]) { phones[j][1] = 1; break; }
      }
      for (var k = 0; k < ezafe.length; k++) {
        var eIpa = REPR1_IPA[ezafe[k]];
        if (eIpa) phones.push([eIpa, VOWELS[eIpa] ? 2 : 0]);
      }
      if (phones.length) words.push(phones);
    });
    return words;
  }

  var LETTER_NAMES = {
    a: 'ˈeɪ', b: 'b ˈiː', c: 's ˈiː', d: 'd ˈiː', e: 'ˈiː', f: 'ˈɛ f', g: 'dʒ ˈiː',
    h: 'ˈeɪ tʃ', i: 'ˈaɪ', j: 'dʒ ˈeɪ', k: 'k ˈeɪ', l: 'ˈɛ l', m: 'ˈɛ m', n: 'ˈɛ n',
    o: 'ˈoʊ', p: 'p ˈiː', q: 'k j ˈuː', r: 'ˈɑːɹ', s: 'ˈɛ s', t: 't ˈiː', u: 'j ˈuː',
    v: 'v ˈiː', w: 'd ˈʌ b əl j uː', x: 'ˈɛ k s', y: 'w ˈaɪ', z: 'z ˈiː'
  };

  function latinFallback(word) {
    var rules = [
      ['tion', 'ʃ ə n'], ['ch', 'tʃ'], ['sh', 'ʃ'], ['th', 'θ'], ['ph', 'f'],
      ['ng', 'ŋ'], ['ee', 'iː'], ['ea', 'iː'], ['oo', 'uː'], ['ou', 'aʊ'],
      ['ow', 'aʊ'], ['ai', 'eɪ'], ['ay', 'eɪ'], ['ck', 'k']
    ];
    var single = {
      a: 'æ', b: 'b', c: 'k', d: 'd', e: 'ɛ', f: 'f', g: 'ɡ', h: 'h', i: 'ɪ',
      j: 'dʒ', k: 'k', l: 'l', m: 'm', n: 'n', o: 'ɑː', p: 'p', q: 'k',
      r: 'ɹ', s: 's', t: 't', u: 'ʌ', v: 'v', w: 'w', x: 'k s', y: 'j', z: 'z'
    };
    var out = [];
    var rest = word;
    while (rest) {
      var hit = null;
      for (var i = 0; i < rules.length; i++) {
        if (rest.indexOf(rules[i][0]) === 0) { hit = rules[i]; break; }
      }
      if (hit) { out.push(hit[1]); rest = rest.slice(hit[0].length); }
      else {
        if (single[rest[0]]) out.push(single[rest[0]]);
        rest = rest.slice(1);
      }
    }
    return out.join(' ');
  }

  function latinToWords(span, lexicon) {
    var spaced = String(span || '').replace(/([a-z])([A-Z])/g, '$1 $2');
    var words = [];
    var matches = spaced.match(/[A-Za-z]+(?:'[A-Za-z]+)?/g) || [];
    matches.forEach(function (w) {
      var low = w.toLowerCase();
      var ipa = lexicon && lexicon.get(low);
      if (!ipa) {
        var acronym = (w.length >= 2 && w.length <= 4 && w === w.toUpperCase() && !/[AEIOU]/.test(w)) ||
          ['AI', 'UI', 'UX', 'ID', 'OS', 'TV', 'PC', 'OK', 'FT'].indexOf(w) !== -1;
        if (acronym) {
          ipa = low.split('').map(function (c) { return LETTER_NAMES[c] || ''; }).filter(Boolean).join(' ');
        } else if (lexicon && low.slice(-1) === 's' && lexicon.has(low.slice(0, -1))) {
          ipa = lexicon.get(low.slice(0, -1)) + ' z';
        } else if (lexicon && low.slice(-3) === 'ing' &&
            (lexicon.has(low.slice(0, -3)) || lexicon.has(low.slice(0, -3) + 'e'))) {
          ipa = (lexicon.get(low.slice(0, -3)) || lexicon.get(low.slice(0, -3) + 'e')) + ' ɪ ŋ';
        } else if (lexicon && low.slice(-2) === 'ed' &&
            (lexicon.has(low.slice(0, -2)) || lexicon.has(low.slice(0, -2) + 'e'))) {
          ipa = (lexicon.get(low.slice(0, -2)) || lexicon.get(low.slice(0, -2) + 'e')) + ' d';
        } else {
          ipa = latinFallback(low);
        }
      }
      var units = [];
      String(ipa).split(/\s+/).forEach(function (u) {
        if (!u) return;
        var lvl = 0;
        if (u[0] === 'ˈ') { lvl = 1; u = u.slice(1); }
        else if (u[0] === 'ˌ') { lvl = 2; u = u.slice(1); }
        if (PHONES[u]) units.push([u, lvl]);
      });
      if (units.length) words.push(units);
    });
    return words;
  }

  function punctChunks(text) {
    var pieces = [];
    var start = 0;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (!PUNCT[ch]) continue;
      var prev = i > 0 ? text[i - 1] : '';
      var next = i + 1 < text.length ? text[i + 1] : '';
      if (ch === "'" && /[A-Za-z0-9]/.test(prev) && /[A-Za-z0-9]/.test(next)) continue;
      if ('.,:'.indexOf(ch) !== -1 && /\d/.test(prev) && /\d/.test(next)) continue;
      var seg = text.slice(start, i).trim();
      if (seg) pieces.push({ punct: false, value: seg });
      pieces.push({ punct: true, value: ch });
      start = i + 1;
    }
    var tail = text.slice(start).trim();
    if (tail) pieces.push({ punct: false, value: tail });
    return pieces;
  }

  function langSpans(piece) {
    var hasFa = /[؀-ۿ]/.test(piece);
    var hasLatin = /[A-Za-z]/.test(piece);
    if (!hasFa || !hasLatin) return [{ lang: hasLatin && !hasFa ? 'en' : 'fa', value: piece }];
    var spans = [];
    var cur = null;
    var buf = [];
    piece.split(/\s+/).forEach(function (tok) {
      var lang = /[؀-ۿ]/.test(tok) ? 'fa' : (/[A-Za-z]/.test(tok) ? 'en' : (cur || 'fa'));
      if (cur && lang !== cur) { spans.push({ lang: cur, value: buf.join(' ') }); buf = []; }
      cur = lang;
      buf.push(tok);
    });
    if (buf.length && cur) spans.push({ lang: cur, value: buf.join(' ') });
    return spans;
  }

  // یک جمله -> شناسهٔ نمادها + تکیه‌ها؛ g2p تابعی است که متن فارسی را repr1 می‌کند.
  async function phonemize(sentence, g2p, lexicon) {
    var s = String(sentence || '').trim();
    if (s && '.!؟?…،,;؛:'.indexOf(s.slice(-1)) === -1) s += '.';
    var norm = normalizeFa(s);
    var syms = ['<bos>'];
    var stress = [0];
    var chunks = punctChunks(norm);
    for (var c = 0; c < chunks.length; c++) {
      var chunk = chunks[c];
      if (chunk.punct) {
        if (syms[syms.length - 1] !== chunk.value && chunk.value in SYMBOL_ID) {
          syms.push(chunk.value);
          stress.push(0);
        }
        continue;
      }
      var spans = langSpans(chunk.value);
      for (var sp = 0; sp < spans.length; sp++) {
        var words = spans[sp].lang === 'fa'
          ? repr1ToWords(await g2p(spans[sp].value))
          : latinToWords(spans[sp].value, lexicon);
        words.forEach(function (word) {
          var prev = syms[syms.length - 1];
          if (PHONES[prev] || prev === '<unk>') { syms.push('<sp>'); stress.push(0); }
          word.forEach(function (pair) {
            var known = Boolean(PHONES[pair[0]]);
            syms.push(known ? pair[0] : '<unk>');
            stress.push(known ? pair[1] : 0);
          });
        });
      }
    }
    syms.push('<eos>');
    stress.push(0);
    if (!syms.some(function (x) { return PHONES[x]; })) return null;
    return {
      syms: syms,
      ids: syms.map(function (x) { return SYMBOL_ID[x]; }),
      stress: stress
    };
  }

  function encodeWav(samples, sampleRate) {
    var n = samples.length;
    var buf = new ArrayBuffer(44 + n * 2);
    var view = new DataView(buf);
    function writeStr(off, str) {
      for (var i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
    }
    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + n * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, n * 2, true);
    for (var i = 0; i < n; i++) {
      var v = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(44 + i * 2, Math.round(v * 32767), true);
    }
    return new Uint8Array(buf);
  }

  function limitPeak(wave) {
    var peak = 0;
    for (var i = 0; i < wave.length; i++) peak = Math.max(peak, Math.abs(wave[i]));
    if (peak <= 0.99 || peak === 0) return wave;
    var scale = 0.99 / peak;
    var out = new Float32Array(wave.length);
    for (var j = 0; j < wave.length; j++) out[j] = wave[j] * scale;
    return out;
  }

  function supportsSimd() {
    try {
      return typeof WebAssembly !== 'undefined' && WebAssembly.validate(new Uint8Array([
        0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0,
        10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11
      ]));
    } catch (e) { return false; }
  }

  function flagOn(storage) {
    try {
      return (storage || root.localStorage).getItem(FLAG_KEY) === '1';
    } catch (e) { return false; }
  }

  async function cacheStatus(cachesObj) {
    var store = await (cachesObj || root.caches).open(CACHE_NAME);
    var hits = 0;
    for (var i = 0; i < FILES.length; i++) {
      if (await store.match(FILES[i].url)) hits++;
    }
    return hits === FILES.length ? 'ready' : (hits > 0 ? 'partial' : 'none');
  }

  // دانلود یک‌باره با پیشرفت؛ فایل کاملِ قبلی دوباره دانلود نمی‌شود (ادامه‌پذیر).
  // deps برای تست تزریق می‌شود: { fetchFn, cachesObj, storage, onProgress, signal }
  async function downloadAll(deps) {
    deps = deps || {};
    var fetchFn = deps.fetchFn || root.fetch.bind(root);
    var cachesObj = deps.cachesObj || root.caches;
    var storage = deps.storage || root.localStorage;
    var onProgress = deps.onProgress || function () {};
    if (!cachesObj) throw new Error('کش مرورگر در دسترس نیست');
    try {
      if (root.navigator && root.navigator.storage && root.navigator.storage.persist) {
        await root.navigator.storage.persist();
      }
    } catch (e) {}
    var store = await cachesObj.open(CACHE_NAME);
    var doneBytes = 0;
    onProgress({ doneBytes: 0, totalBytes: TOTAL_BYTES, label: 'شروع دانلود' });
    for (var i = 0; i < FILES.length; i++) {
      var file = FILES[i];
      var hit = await store.match(file.url);
      if (hit) {
        var hitSize = (await hit.arrayBuffer()).byteLength;
        if (hitSize === file.bytes) {
          doneBytes += file.bytes;
          onProgress({ doneBytes: doneBytes, totalBytes: TOTAL_BYTES, label: file.label });
          continue;
        }
      }
      var res = await fetchFn(file.url, { signal: deps.signal, credentials: 'omit' });
      if (!res || !res.ok) {
        throw new Error('دانلود «' + file.label + '» ناموفق بود' + (res ? ' (' + res.status + ')' : ''));
      }
      var bytes;
      if (res.body && typeof res.body.getReader === 'function') {
        var reader = res.body.getReader();
        var chunks = [];
        var got = 0;
        for (;;) {
          var step = await reader.read();
          if (step.done) break;
          chunks.push(step.value);
          got += step.value.length;
          onProgress({
            doneBytes: Math.min(doneBytes + got, doneBytes + file.bytes),
            totalBytes: TOTAL_BYTES,
            label: file.label
          });
        }
        bytes = new Uint8Array(got);
        var off = 0;
        chunks.forEach(function (c) { bytes.set(c, off); off += c.length; });
      } else {
        bytes = new Uint8Array(await res.arrayBuffer());
      }
      if (bytes.byteLength !== file.bytes) {
        throw new Error('فایل «' + file.label + '» کامل نرسید؛ دوباره تلاش کن عزیزم');
      }
      await store.put(file.url, new Response(bytes, {
        status: 200,
        headers: { 'Content-Type': file.type, 'Content-Length': String(file.bytes) }
      }));
      doneBytes += file.bytes;
      onProgress({ doneBytes: doneBytes, totalBytes: TOTAL_BYTES, label: file.label });
    }
    try { storage.setItem(FLAG_KEY, '1'); } catch (e) {}
    return { totalBytes: TOTAL_BYTES };
  }

  async function removeAll(deps) {
    deps = deps || {};
    var cachesObj = deps.cachesObj || root.caches;
    var storage = deps.storage || root.localStorage;
    if (cachesObj) await cachesObj.delete(CACHE_NAME);
    try { storage.removeItem(FLAG_KEY); } catch (e) {}
    enginePromise = null;
    engine = null;
  }

  // ---- موتور سنتز (تنبل؛ فقط بعد از دانلود و هنگام نیاز) ----
  var engine = null;
  var enginePromise = null;

  async function cachedBytes(store, id) {
    var file = FILES.filter(function (f) { return f.id === id; })[0];
    var hit = await store.match(file.url);
    if (!hit) throw new Error('صدای آفلاین دانلود نشده است');
    return new Uint8Array(await hit.arrayBuffer());
  }

  function loadOrtScript(jsBytes) {
    if (root.ort && root.ort.InferenceSession) return Promise.resolve(root.ort);
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(new Blob([jsBytes], { type: 'text/javascript' }));
      var script = document.createElement('script');
      script.src = url;
      script.onload = function () {
        URL.revokeObjectURL(url);
        if (root.ort && root.ort.InferenceSession) resolve(root.ort);
        else reject(new Error('موتور اجرا بارگذاری نشد'));
      };
      script.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('موتور اجرا بارگذاری نشد'));
      };
      document.head.appendChild(script);
    });
  }

  async function buildEngine() {
    if (!root.caches) throw new Error('کش مرورگر در دسترس نیست');
    var store = await root.caches.open(CACHE_NAME);
    var ortJs = await cachedBytes(store, 'ort-js');
    var ortMjs = await cachedBytes(store, 'ort-mjs');
    var ortWasm = await cachedBytes(store, 'ort-wasm');
    var ort = await loadOrtScript(ortJs);
    var mjsUrl = URL.createObjectURL(new Blob([ortMjs], { type: 'text/javascript' }));
    var wasmUrl = URL.createObjectURL(new Blob([ortWasm], { type: 'application/wasm' }));
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmPaths = { mjs: mjsUrl, wasm: wasmUrl };
    ort.env.wasm.wasmBinary = ortWasm;
    var encBytes = await cachedBytes(store, 'g2p-enc');
    var decBytes = await cachedBytes(store, 'g2p-dec');
    var lexBytes = await cachedBytes(store, 'lexicon');
    var ttsBytes = await cachedBytes(store, 'tts');
    var lexicon = new Map();
    new TextDecoder('utf-8').decode(lexBytes).split('\n').forEach(function (line) {
      var tab = line.indexOf('\t');
      if (tab > 0) lexicon.set(line.slice(0, tab), line.slice(tab + 1).trim());
    });
    var opts = { executionProviders: ['wasm'] };
    var g2pEnc = await ort.InferenceSession.create(encBytes, opts);
    var g2pDec = await ort.InferenceSession.create(decBytes, opts);
    var tts = await ort.InferenceSession.create(ttsBytes, opts);
    return { ort: ort, g2pEnc: g2pEnc, g2pDec: g2pDec, tts: tts, lexicon: lexicon };
  }

  function ensureEngine() {
    if (engine) return Promise.resolve(engine);
    if (!enginePromise) {
      enginePromise = buildEngine().then(function (built) {
        engine = built;
        return built;
      }).catch(function (err) {
        enginePromise = null;
        throw err;
      });
    }
    return enginePromise;
  }

  // G2P فارسی: ByT5 کوچک؛ ورودی بایت‌های UTF-8 ‏(+3) و خروجی حریصانه تا EOS.
  async function runG2p(eng, clause) {
    var ort = eng.ort;
    var utf8 = new TextEncoder().encode(clause);
    var inIds = new BigInt64Array(utf8.length + 1);
    for (var i = 0; i < utf8.length; i++) inIds[i] = BigInt(utf8[i] + 3);
    inIds[utf8.length] = 1n;
    var attn = new BigInt64Array(inIds.length).fill(1n);
    var encOut = await eng.g2pEnc.run({
      input_ids: new ort.Tensor('int64', inIds, [1, inIds.length]),
      attention_mask: new ort.Tensor('int64', attn, [1, inIds.length])
    });
    var decIds = [0];
    for (var step = 0; step < 256; step++) {
      var decOut = await eng.g2pDec.run({
        decoder_input_ids: new ort.Tensor('int64',
          BigInt64Array.from(decIds.map(function (x) { return BigInt(x); })), [1, decIds.length]),
        encoder_hidden_states: encOut.encoder_hidden_states,
        encoder_attention_mask: new ort.Tensor('int64', attn, [1, inIds.length])
      });
      var logits = decOut.logits.data;
      var vocab = decOut.logits.dims[2];
      var base = (decIds.length - 1) * vocab;
      var best = 0;
      var bestVal = -Infinity;
      for (var v = 0; v < vocab; v++) {
        if (logits[base + v] > bestVal) { bestVal = logits[base + v]; best = v; }
      }
      if (best === 1) break;
      decIds.push(best);
    }
    var bytes = [];
    decIds.slice(1).forEach(function (id) {
      if (id >= 3 && id <= 258) bytes.push(id - 3);
    });
    return new TextDecoder('utf-8').decode(new Uint8Array(bytes)).trim();
  }

  async function synthesizeSamples(text) {
    var eng = await ensureEngine();
    var sentences = splitSentences(text);
    if (!sentences.length) throw new Error('متنی برای خواندن نیست');
    var waves = [];
    for (var i = 0; i < sentences.length; i++) {
      var ph = await phonemize(sentences[i], function (clause) {
        return runG2p(eng, clause);
      }, eng.lexicon);
      if (!ph) continue;
      var n = ph.ids.length;
      var out = await eng.tts.run({
        tokens: new eng.ort.Tensor('int64',
          BigInt64Array.from(ph.ids.map(function (x) { return BigInt(x); })), [1, n]),
        stress: new eng.ort.Tensor('int64',
          BigInt64Array.from(ph.stress.map(function (x) { return BigInt(x); })), [1, n]),
        voice: new eng.ort.Tensor('int64', BigInt64Array.from([BigInt(VOICE_ID)]), [1]),
        speed: new eng.ort.Tensor('float32', Float32Array.from([1]), [1]),
        pitch_shift: new eng.ort.Tensor('float32', Float32Array.from([0]), [1]),
        pitch_range: new eng.ort.Tensor('float32', Float32Array.from([1.05]), [1])
      });
      waves.push(limitPeak(out.audio.data));
    }
    if (!waves.length) throw new Error('چیزی برای تلفظ پیدا نشد');
    var gap = Math.round(SAMPLE_RATE * 0.1);
    var total = 0;
    waves.forEach(function (w, idx) { total += w.length + (idx < waves.length - 1 ? gap : 0); });
    var full = new Float32Array(total);
    var off = 0;
    waves.forEach(function (w, idx) {
      full.set(w, off);
      off += w.length + (idx < waves.length - 1 ? gap : 0);
    });
    return { samples: full, sampleRate: SAMPLE_RATE };
  }

  async function synthesizeBlob(text) {
    var result = await synthesizeSamples(text);
    return new Blob([encodeWav(result.samples, result.sampleRate)], { type: 'audio/wav' });
  }

  var api = {
    CACHE_NAME: CACHE_NAME,
    FLAG_KEY: FLAG_KEY,
    VOICE_ID: VOICE_ID,
    SAMPLE_RATE: SAMPLE_RATE,
    FILES: FILES,
    TOTAL_BYTES: TOTAL_BYTES,
    MODEL_BYTES: MODEL_BYTES,
    SYMBOLS: SYMBOLS,
    normalizeFa: normalizeFa,
    splitSentences: splitSentences,
    repr1ToWords: repr1ToWords,
    latinToWords: latinToWords,
    phonemize: phonemize,
    encodeWav: encodeWav,
    supportsSimd: supportsSimd,
    flagOn: flagOn,
    cacheStatus: cacheStatus,
    downloadAll: downloadAll,
    removeAll: removeAll,
    warm: ensureEngine,
    synthesizeSamples: synthesizeSamples,
    synthesizeBlob: synthesizeBlob
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.AminTinyAva = api;
})(typeof window !== 'undefined' ? window : globalThis);
