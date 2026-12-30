/* ============================================================
   assistant.js — رابط کاربری دستیار هوشمند هیبریدی انبار امین
   پشتیبانی هم‌زمان از Gemini + Groq (آنلاین با Failover) + آفلاین
   متصل به توابع اصلی app.js و addons.js (بدون ثبت خودکار بدون تأیید)
   ============================================================ */
(function () {
  'use strict';

  var Core = window.AminAssistantCore;
  if (!Core) return;

  var PROV_KEY = 'amin_ai_provider_v1';
  var VALID_PROVS = { auto: 1, gemini: 1, groq: 1, offline: 1 };

  function loadProvider_() {
    try {
      var v = String(localStorage.getItem(PROV_KEY) || 'auto');
      return VALID_PROVS[v] ? v : 'auto';
    } catch (e) { return 'auto'; }
  }

  var ctx = {
    mode: 'idle',          // 'idle' | 'waybill'
    provider: loadProvider_(),
    serverStatus: null,    // { gemini: bool, groq: bool, vision: bool, primary: string }
    statusChecked: false,
    notConfiguredHintShown: false,
    activeEngineTag: '',
    pendingChoices: Object.create(null),
    shareBoxes: Object.create(null),
    seq: 0,
    micRec: null,
    micActive: false,       // تشخیص گفتار همین حالا در حال اجراست
    micWanted: false,       // کاربر می‌خواهد میکروفن باز بماند (شنیدن پیوسته)
    micRestartTimer: null,
    micErrorCount: 0,
    micLastFinal: '',
    micLastFinalAt: 0,
    dictation: null,
    ocrHighlight: false,        // { kind:'waybill'|'incoming', notes:[], pendingQuery:'', pendingQty:null }
    wbLocationAsk: null,    // بعد از «تمام شد»: صف ردیف‌هایی که طرحشان در چند جایگاه موجود است
    speakDone: null,
    speakOn: (function(){ try { return localStorage.getItem('amin_mobo_speak_v1') !== '0'; } catch(e){ return true; } })(),
    lastVoice: false,
    initialized: false
  };

  function getCloudClient_() {
    try {
      if (typeof cloudClient !== 'undefined' && cloudClient) return cloudClient;
    } catch (e) {}
    return window.cloudClient || null;
  }

  var authTokenCache_ = { token: '', expiresAt: 0 };
  async function getAuthToken_() {
    // v5.18.43: توکن تا نزدیک انقضا کش می‌شود؛ قبلاً برای هر پاسخ/صدا/وضعیت
    // یک getSession جدا زده می‌شد.
    if (authTokenCache_.token && Date.now() < authTokenCache_.expiresAt - 60000) return authTokenCache_.token;
    var cl = getCloudClient_();
    if (!cl || !cl.auth || typeof cl.auth.getSession !== 'function') return '';
    try {
      var r = await cl.auth.getSession();
      var session = r && r.data && r.data.session;
      var token = (session && session.access_token) || '';
      authTokenCache_ = {
        token: token,
        expiresAt: session && session.expires_at ? Number(session.expires_at) * 1000 : Date.now() + 5 * 60 * 1000
      };
      return token;
    } catch (e) { return ''; }
  }
  function fetchWithTimeout_(url, init, timeoutMs) {
    if (typeof AbortController === 'undefined') return fetch(url, init);
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, timeoutMs);
    var opts = Object.assign({}, init || {}, { signal: controller.signal });
    return fetch(url, opts).finally(function () { clearTimeout(timer); });
  }

  function compactCatalog_() {
    var st = getState_();
    return (st.items || [])
      .filter(function (i) { return i && !i.archived; })
      .slice(0, 150)
      .map(function (i) {
        return {
          code: String(i.code || ''),
          name: String(i.name || ''),
          size: String(i.size || ''),
          grade: String(i.grade || ''),
          brand: String(i.brand || ''),
          m2PerCarton: Number(i.m2PerCarton) || 0,
          cartonsPerPallet: Number(i.cartonsPerPallet) || 0,
          sheetsPerCarton: Number(i.sheetsPerCarton) || 0,
          stockM2: Number(i.stockM2) || 0,
          locations: Core.itemLocationStocks(i)
        };
      });
  }

  function engineTagHtml_(tag) {
    if (!tag) return '';
    return '<div class="ai-engine-tag">' + esc_(tag) + '</div>';
  }

  function formatEngineTag_(provider, failover) {
    // هویت جلوی کاربر همیشه MOBO است؛ نام موتورهای پشت صحنه فقط در تنظیمات موتور دیده می‌شود.
    if (provider === 'offline') return failover ? 'MOBO · آفلاین (پشتیبان)' : 'MOBO · آفلاین';
    return failover ? 'MOBO · هوشمند (پشتیبان)' : 'MOBO · هوشمند';
  }

  function getState_() {
    try {
      if (typeof state !== 'undefined' && state) return state;
    } catch (e) {}
    return { items: [], waybills: [], incomings: [], returns: [], settings: {} };
  }

  function esc_(s) {
    if (typeof window.esc === 'function') return window.esc(s);
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function num_(n, dec) {
    if (typeof window.faNum === 'function') return window.faNum(n, dec);
    var v = Number(n) || 0;
    return dec === 0 ? String(Math.round(v)) : String(Math.round(v * 100) / 100);
  }

  function ctn_(n) {
    if (typeof window.fmtC === 'function') return window.fmtC(n);
    return num_(n);
  }

  function todayIso_() {
    if (typeof window.todayISO === 'function') return window.todayISO();
    return new Date().toISOString().slice(0, 10);
  }

  function dateLbl_(iso) {
    if (!iso) return '—';
    try {
      if (typeof window.dateTextOf === 'function') return window.dateTextOf(iso);
    } catch (e) {}
    return String(iso);
  }

  function gradeLbl_(g) {
    if (typeof window.gradeShow === 'function') return window.gradeShow(g);
    return String(g == null ? '' : g).replace(/^درجه\s*/, '');
  }

  function toast_(msg) {
    if (typeof window.toast === 'function') window.toast(msg);
  }

  function headerName_() {
    var st = getState_();
    return (st.settings && st.settings.headerMain) || 'انبار کاشی امین میبد';
  }

  function unitFa_(u) {
    if (u === 'm2') return 'متر مربع';
    if (u === 'sheet') return 'برگ';
    return 'کارتن';
  }

  function itemStockParts_(it) {
    var m2 = Number(it.stockM2) || 0;
    var rate = Number(it.m2PerCarton) || 0;
    var parts = null;
    try {
      if (window.Stock && typeof window.Stock.remainderParts === 'function') {
        var sm = typeof window.sheetM2 === 'function' ? window.sheetM2(it.size) : 0;
        parts = window.Stock.remainderParts(m2, rate, sm, it.sheetsPerCarton);
      }
    } catch (e) {}
    if (!parts) {
      var c = rate > 0 ? Math.floor((m2 + 1e-6) / rate) : 0;
      parts = { cartons: c, sheets: 0, looseM2: Math.max(0, m2 - c * rate) };
    }
    var cpp = Number(it.cartonsPerPallet) || 0;
    var pallets = (cpp > 0 && parts.cartons > 0) ? Math.floor(parts.cartons / cpp) : 0;
    var remC = (cpp > 0 && parts.cartons > 0) ? (parts.cartons - pallets * cpp) : parts.cartons;
    return {
      m2: m2,
      rate: rate,
      cartons: parts.cartons || 0,
      sheets: parts.sheets || 0,
      looseM2: parts.looseM2 || 0,
      pallets: pallets,
      remCartons: remC,
      cpp: cpp
    };
  }

  function wbTotals_(wb) {
    var st = getState_();
    var byId = Object.create(null);
    (st.items || []).forEach(function (i) { if (i && i.id) byId[i.id] = i; });
    var cartons = 0, loaded = 0, m2 = 0;
    (wb.items || []).forEach(function (l) {
      if (!l) return;
      var it = byId[l.itemId] || {};
      var c = Number(l.cartons) || 0;
      var ld = Number(l.loaded) || 0;
      var rate = Number(l.m2PerCarton || it.m2PerCarton) || 0;
      var lm2 = (Number(l.m2PerCarton) > 0) ? c * rate : (Number(l.m2) > 0 ? Number(l.m2) : c * rate);
      cartons += c;
      loaded += ld;
      m2 += lm2;
    });
    return { cartons: cartons, loaded: loaded, remaining: Math.max(0, cartons - loaded), m2: m2 };
  }

  function incTotals_(rec) {
    var st = getState_();
    var byId = Object.create(null);
    (st.items || []).forEach(function (i) { if (i && i.id) byId[i.id] = i; });
    var cartons = 0, m2 = 0;
    (rec.items || []).forEach(function (l) {
      if (!l) return;
      var it = byId[l.itemId] || {};
      var c = Number(l.cartons) || 0;
      var rate = Number(l.m2PerCarton || it.m2PerCarton) || 0;
      cartons += c;
      m2 += Number(l.m2) > 0 ? Number(l.m2) : (c * rate);
    });
    return { cartons: cartons, m2: m2 };
  }

  function minStockThreshold_(it) {
    var st = getState_();
    var map = (st.settings && st.settings.minStock) || {};
    var v = Number(map[it.id] != null ? map[it.id] : map[it.code]);
    if (isFinite(v) && v > 0) return v;
    return 0;
  }

  // ---- صدای MOBO: آنلاین صدای سروری قشنگ مقدم است؛ آفلاین/خطای سرور، صدای فارسی داخل خود اپ ----
  // صدای آفلاین داخل اپ: eSpeak NG (WASM) با فقط دادهٔ فارسی+انگلیسی در vendor/spellophone
  // تنبل بارگذاری می‌شود و سرویس‌ورکر فایل‌هایش را برای آفلاین پیش‌کش می‌کند؛
  // پس به صدای فارسی نصب‌شده روی گوشی نیازی نیست. کیفیتش رباتیک است، برای همین آنلاین سرور مقدم است.
  // فایل‌های باینری (wasm و داده‌های gz) به فرم متنی base64 در مخزن‌اند چون مسیر انتشار
  // باینری قبول نمی‌کند؛ هنگام بارگذاری داخل اپ به بایت برگردانده می‌شوند.
  var OFFLINE_TTS_FILES_ = [
    'vendor/spellophone/dist/browser.js',
    'vendor/spellophone/dist/core-w4y-vCu9.js',
    'vendor/spellophone/wasm/espeak-ng.js',
    'vendor/spellophone/wasm/espeak-ng.wasm.b64.txt',
    'vendor/spellophone/espeak-ng-data/manifest.json',
    'vendor/spellophone/espeak-ng-data/core.bin.gz.b64.txt',
    'vendor/spellophone/espeak-ng-data/fa_dict.gz.b64.txt',
    'vendor/spellophone/espeak-ng-data/en_dict.gz.b64.txt'
  ];
  function fetchB64Bytes_(url) {
    return fetch(url).then(function (res) {
      if (!res.ok) throw new Error('offline tts asset ' + res.status);
      return res.text();
    }).then(function (text) {
      var bin = atob(String(text).replace(/\s+/g, ''));
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return bytes;
    });
  }
  function pickFaVoice_() {
    try {
      var voices = (window.speechSynthesis && speechSynthesis.getVoices) ? speechSynthesis.getVoices() : [];
      return voices.find(function (v) { return /^fa([_-]|$)/i.test(v.lang || ''); }) ||
        voices.find(function (v) { return /persian|farsi|فارسی/i.test(v.name || ''); }) || null;
    } catch (e) { return null; }
  }
  function speakError_(msg) {
    var now = Date.now();
    if (ctx.lastSpeakErrorAt && now - ctx.lastSpeakErrorAt < 10000) return;
    ctx.lastSpeakErrorAt = now;
    toast_(msg || 'موبو: صدایم الان پخش نشد؛ پاسخ را متنی می‌بینی.');
  }
  var SILENT_WAV_ = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
  function unlockSpeakAudio_() {
    if (!ctx.speakOn || ctx.speakPlaying || typeof Audio === 'undefined') return;
    try {
      if (!ctx.speakAudio) ctx.speakAudio = new Audio();
      if (ctx.speakUnlocked) return;
      ctx.speakAudio.src = SILENT_WAV_;
      ctx.speakUnlocked = true;
      var pr = ctx.speakAudio.play();
      if (pr && typeof pr.catch === 'function') pr.catch(function () { ctx.speakUnlocked = false; });
    } catch (e) {}
  }
  function finishSpeak_(seq) {
    if (seq !== ctx.speakSeq || !ctx.speakDone) return;
    var done = ctx.speakDone;
    ctx.speakDone = null;
    try { done(); } catch (e) {}
  }
  function stopSpeak_() {
    ctx.speakSeq = (ctx.speakSeq || 0) + 1;
    ctx.speakDone = null;
    ctx.speakPlaying = false;
    if (ctx.speakAudio) {
      try { ctx.speakAudio.pause(); } catch (e) {}
      try { ctx.speakAudio.removeAttribute('src'); } catch (e) {}
    }
    if (ctx.speakAudioUrl) {
      try { URL.revokeObjectURL(ctx.speakAudioUrl); } catch (e) {}
      ctx.speakAudioUrl = '';
    }
    if ('speechSynthesis' in window) { try { speechSynthesis.cancel(); } catch (e) {} }
  }
  // پخش یک Blob صوتی (سروری یا آفلاین) با همان مسیر قطع/خاموش مشترک.
  function playSpeakBlob_(blob, seq, onFail) {
    var fail = function () {
      if (seq === ctx.speakSeq && ctx.speakOn && onFail) onFail();
    };
    try {
      var url = URL.createObjectURL(blob);
      if (!ctx.speakAudio) ctx.speakAudio = new Audio();
      var audio = ctx.speakAudio;
      ctx.speakAudioUrl = url;
      ctx.speakPlaying = true;
      var cleanup = function () {
        ctx.speakPlaying = false;
        if (ctx.speakAudioUrl === url) ctx.speakAudioUrl = '';
        try { URL.revokeObjectURL(url); } catch (e) {}
      };
      audio.onended = function () { cleanup(); finishSpeak_(seq); };
      audio.onerror = function () { cleanup(); if (onFail) fail(); else finishSpeak_(seq); };
      audio.src = url;
      var playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(function () { cleanup(); if (onFail) fail(); else finishSpeak_(seq); });
      }
      return true;
    } catch (e) { fail(); return false; }
  }
  function speakPhoneVoice_(clean, seq, onFail) {
    var fa = pickFaVoice_();
    if (!fa || typeof SpeechSynthesisUtterance === 'undefined') return false;
    var u = new SpeechSynthesisUtterance(clean);
    u.lang = 'fa-IR';
    u.voice = fa;
    u.onend = function () { finishSpeak_(seq); };
    u.onerror = function (ev) {
      var err = ev && ev.error;
      if (err === 'interrupted' || err === 'canceled' || err === 'cancelled') return;
      if (seq === ctx.speakSeq && ctx.speakOn && onFail) onFail();
      else finishSpeak_(seq);
    };
    try { if (speechSynthesis.resume) speechSynthesis.resume(); } catch (e) {}
    speechSynthesis.cancel();
    // روی اندروید cancel و speak پشت سر هم گاهی صدا را بی‌صدا می‌کند؛ مکث کوتاه لازم است.
    setTimeout(function () {
      if (seq !== ctx.speakSeq || !ctx.speakOn) return;
      try { speechSynthesis.speak(u); } catch (e) { if (onFail) onFail(); }
    }, 80);
    return true;
  }

  function faNumberWords(n) {
    var ones=['صفر','یک','دو','سه','چهار','پنج','شش','هفت','هشت','نه','ده','یازده','دوازده','سیزده','چهارده','پانزده','شانزده','هفده','هجده','نوزده'];
    var tens=['','','بیست','سی','چهل','پنجاه','شصت','هفتاد','هشتاد','نود'];
    var hundreds=['','یکصد','دویست','سیصد','چهارصد','پانصد','ششصد','هفتصد','هشتصد','نهصد'];
    function under1000(x){var p=[];if(x>=100){p.push(hundreds[Math.floor(x/100)]);x%=100}if(x>=20){p.push(tens[Math.floor(x/10)]);if(x%10)p.push(ones[x%10])}else if(x>0)p.push(ones[x]);return p.join(' و ')}
    n=Math.floor(Math.abs(n)); if(n===0)return ones[0];
    var parts=[]; var scales=[[1000000,'میلیون'],[1000,'هزار']];
    for(var i=0;i<scales.length;i++){var q=Math.floor(n/scales[i][0]);if(q){parts.push((q===1&&scales[i][0]===1000?'یک':under1000(q))+' '+scales[i][1]);n%=scales[i][0]}}
    if(n)parts.push(under1000(n)); return parts.join(' و ');
  }

  function offlineTtsText_(clean, keepZwnj) {
    var text=String(clean||'')
      .replace(/MOBO/gi,'موبو').replace(/https?:\/\/\S+/g,' ');
    // eSpeak نیم‌فاصله را نمی‌خواهد؛ tiny-ava با نیم‌فاصله بهتر تلفظ می‌کند
    if (!keepZwnj) text=text.replace(/[\u200c\u200d]/g,' ');
    text=text
      .replace(/[۰-۹]/g,function(d){return '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)})
      .replace(/[٠-٩]/g,function(d){return '٠١٢٣٤٥٦٧٨٩'.indexOf(d)})
      .replace(/\u066C/g,'').replace(/(\d),(\d{3})/g,'$1$2')
      .replace(/(\d+)\.(\d+)/g,function(_,a,b){return faNumberWords(+a)+' ممیز '+b.split('').map(function(d){return faNumberWords(+d)}).join(' ')})
      .replace(/\d+/g,function(d){return d.length>7?d.split('').map(function(x){return faNumberWords(+x)}).join(' '):faNumberWords(+d)})
      .replace(/%/g,' درصد ').replace(/\//g,' ').replace(/[-–—]/g,'، ')
      .replace(/[\u{1F000}-\u{1FAFF}\u2600-\u27BF\uFE0F]/gu,' ')
      .replace(/[_#*`~|<>()\[\]{}]/g,' ')
      .replace(/([.!؟?؛:])\s*/g,'$1 ')
      .replace(/\s+/g,' ').trim();
    return text;
  }
  function offlineSentences_(text) { return text.split(/(?<=[.!؟?؛])\s+/).map(function(x){return x.trim()}).filter(Boolean); }
  function loadOfflineTts_() {
    if (ctx.offlineTts) return Promise.resolve(ctx.offlineTts);
    if (ctx.offlineTtsPromise) return ctx.offlineTtsPromise;
    var base = window.location.href;
    var moduleUrl = new URL('vendor/spellophone/dist/browser.js', base).href;
    var dataUrl = new URL('vendor/spellophone/espeak-ng-data/', base).href;
    var wasmB64Url = new URL('vendor/spellophone/wasm/espeak-ng.wasm.b64.txt', base).href;
    // داده‌های .gz در مخزن base64 متنی‌اند؛ درخواستشان را به فایل متنی برگردان و بایت تحویل بده.
    var dataFetch = function (url) {
      var href = String(url);
      if (/\.gz$/.test(href)) {
        return fetchB64Bytes_(href + '.b64.txt').then(function (bytes) {
          return new Response(bytes, { status: 200, headers: { 'Content-Type': 'application/gzip' } });
        });
      }
      return fetch(url);
    };
    ctx.offlineTtsPromise = Promise.all([
      Promise.resolve().then(function () { return import(moduleUrl); }),
      fetchB64Bytes_(wasmB64Url)
    ]).then(function (parts) {
      var mod = parts[0];
      var wasmUrl = URL.createObjectURL(new Blob([parts[1]], { type: 'application/wasm' }));
      return mod.createEspeak({ dataUrl: dataUrl, languages: ['fa'], wasmUrl: wasmUrl, fetch: dataFetch }).then(function (espeak) {
        return espeak.loadVoice('fa+f1').then(function () {
          ctx.offlineTts = { espeak: espeak, encodeWav: mod.encodeWav };
          return ctx.offlineTts;
        });
      });
    }).catch(function (e) {
      ctx.offlineTtsPromise = null;
      throw e;
    });
    return ctx.offlineTtsPromise;
  }
  // ---- صدای قشنگ آفلاین tiny-ava (اختیاری؛ فقط با دانلود خود پارسا) ----
  // هنگام باز شدن اپ هیچ‌چیز دانلود/بارگذاری نمی‌شود؛ پرچم محلی فقط می‌گوید
  // دانلود قبلاً کامل شده. آنلاین همچنان سرور مقدم است (speakServer_).
  var TINY_FLAG_KEY_ = 'amin_tiny_ava_v1';
  function tinyDownloaded_() {
    try { return localStorage.getItem(TINY_FLAG_KEY_) === '1'; } catch (e) { return false; }
  }
  function loadTinyAva_() {
    if (window.AminTinyAva) return Promise.resolve(window.AminTinyAva);
    if (ctx.tinyAvaPromise) return ctx.tinyAvaPromise;
    ctx.tinyAvaPromise = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = new URL('tiny-ava.js', window.location.href).href;
      script.onload = function () {
        if (window.AminTinyAva) resolve(window.AminTinyAva);
        else { ctx.tinyAvaPromise = null; reject(new Error('tiny-ava load failed')); }
      };
      script.onerror = function () {
        ctx.tinyAvaPromise = null;
        reject(new Error('tiny-ava load failed'));
      };
      document.head.appendChild(script);
    });
    return ctx.tinyAvaPromise;
  }
  async function speakTiny_(clean, seq, onFail) {
    try {
      var tiny = await loadTinyAva_();
      if (seq !== ctx.speakSeq || !ctx.speakOn) return;
      var blob = await tiny.synthesizeBlob(offlineTtsText_(clean, true));
      if (seq !== ctx.speakSeq || !ctx.speakOn) return;
      if (!blob || !blob.size) throw new Error('empty tiny-ava audio');
      playSpeakBlob_(blob, seq, onFail);
    } catch (e) {
      if (seq === ctx.speakSeq && ctx.speakOn && onFail) onFail();
    }
  }
  // آفلاین: اگر صدای قشنگ دانلود شده همان (مانا)؛ خطا داد یا دانلود نشده بود،
  // مسیر قبلی: صدای فارسی گوشی، وگرنه eSpeak داخل اپ.
  async function speakOffline_(clean, seq) {
    if (seq !== ctx.speakSeq || !ctx.speakOn) return;
    if (tinyDownloaded_()) {
      speakTiny_(clean, seq, function () { speakOfflineLegacy_(clean, seq); });
      return;
    }
    speakOfflineLegacy_(clean, seq);
  }
  async function speakOfflineLegacy_(clean, seq) {
    if (seq !== ctx.speakSeq || !ctx.speakOn) return;
    var wasmFail = function () {
      if (seq !== ctx.speakSeq || !ctx.speakOn) return;
      if (!speakPhoneVoice_(clean, seq, null)) { speakError_(); finishSpeak_(seq); }
    };
    if (speakPhoneVoice_(clean, seq, function () { speakWasm_(clean, seq, wasmFail); })) return;
    speakWasm_(clean, seq, wasmFail);
  }
  async function speakWasm_(clean, seq, onFail) {
    try {
      var tts = await loadOfflineTts_();
      if (seq !== ctx.speakSeq || !ctx.speakOn) return;
      var chunks = offlineSentences_(offlineTtsText_(clean));
      var pieces = []; var sampleRate = 22050; var peak = 0;
      chunks.forEach(function (chunk, idx) {
        var r = tts.espeak.synthesize(chunk, { voice: 'fa+f1', rate: 145, pitch: 52 });
        if (!r || !r.samples || !r.samples.length) return;
        sampleRate = r.sampleRate || sampleRate;
        for (var i=0;i<r.samples.length;i++) peak=Math.max(peak,Math.abs(r.samples[i]));
        pieces.push(r.samples);
        if (idx < chunks.length-1) pieces.push(new Int16Array(Math.floor(sampleRate*0.22)));
      });
      var totalLen = pieces.reduce(function(a,x){return a+x.length},0);
      var merged = new Int16Array(totalLen); var off=0; var gain = peak>0 ? Math.min(1.25, 30000/peak) : 1;
      pieces.forEach(function(piece){ for(var i=0;i<piece.length;i++) merged[off+i]=Math.max(-32767,Math.min(32767,Math.round(piece[i]*gain))); off+=piece.length; });
      var result = { samples: merged, sampleRate: sampleRate };
      if (seq !== ctx.speakSeq || !ctx.speakOn) return;
      if (!result || !result.samples || !result.samples.length) throw new Error('empty offline tts');
      var wav = tts.encodeWav(result.samples, result.sampleRate);
      var blob = new Blob([wav], { type: 'audio/wav' });
      playSpeakBlob_(blob, seq, onFail);
    } catch (e) {
      if (seq === ctx.speakSeq && ctx.speakOn && onFail) onFail();
    }
  }
  async function speakServer_(clean, seq) {
    var fallback = function () { speakOffline_(clean, seq); };
    try {
      if (typeof fetch !== 'function' || typeof Audio === 'undefined') { fallback(); return; }
      var token = await getAuthToken_();
      if (seq !== ctx.speakSeq || !ctx.speakOn) return;
      if (!token) { fallback(); return; }
      var res = await fetchWithTimeout_('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
        body: JSON.stringify({ kind: 'tts', text: clean.slice(0, 240) })
      }, 9000);
      if (seq !== ctx.speakSeq || !ctx.speakOn) return;
      if (!res.ok) { fallback(); return; }
      var blob = await res.blob();
      if (seq !== ctx.speakSeq || !ctx.speakOn) return;
      if (!blob || !blob.size) { fallback(); return; }
      playSpeakBlob_(blob, seq, fallback);
    } catch (e) {
      if (seq === ctx.speakSeq && ctx.speakOn) fallback();
    }
  }
  function speak_(text, interrupt, onDone) {
    try {
      if (!ctx.speakOn) {
        if (onDone) setTimeout(onDone, 0);
        return;
      }
      // وقتی میکروفن باز است MOBO ساکت می‌ماند تا صدای خودش را نشنود و وسط حرف پارسا نپرد؛
      // فقط خلاصهٔ پایانیِ «تمام شد» و سؤال جایگاه بعد از بستن میکروفن خوانده می‌شود.
      if (ctx.micWanted) return;
      var clean = String(text || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 240);
      if (!clean) {
        if (onDone) setTimeout(onDone, 0);
        return;
      }
      // پاسخ تازه همیشه پخش قبلی (سروری، آفلاین یا گوشی) را قطع می‌کند.
      stopSpeak_();
      var seq = ctx.speakSeq;
      ctx.speakDone = onDone || null;
      // آنلاین: صدای سروری قشنگ مقدم است، حتی اگر گوشی صدای فارسی (رباتیک) داشته باشد.
      // آفلاین یا خطای سرور: صدای فارسی داخل خود اپ.
      if (typeof navigator !== 'undefined' && navigator.onLine === false) speakOffline_(clean, seq);
      else speakServer_(clean, seq);
    } catch (e) {
      speakError_();
      if (onDone) setTimeout(onDone, 0);
    }
  }
  function syncSpeakBtn_() {
    var b = document.getElementById('aiSpeakBtn');
    if (!b) return;
    b.textContent = ctx.speakOn ? '🔊 صدا روشن' : '🔇 صدا خاموش';
    b.setAttribute('aria-pressed', ctx.speakOn ? 'true' : 'false');
    b.setAttribute('title', ctx.speakOn ? 'صدای موبو روشن است؛ برای خاموش کردن بزن' : 'صدای موبو خاموش است؛ برای روشن کردن بزن');
    b.setAttribute('aria-label', ctx.speakOn ? 'صدای موبو روشن' : 'صدای موبو خاموش');
    b.classList.toggle('active', Boolean(ctx.speakOn));
  }

  // ---- ساخت DOM دستیار ----
  function ensureUI_() {
    ensureOcrFormInputs_();
    if (ctx.initialized && document.getElementById('aiFab') && document.getElementById('aiSheet')) return;
    ctx.initialized = true;

    var fab = document.getElementById('aiFab');
    if (!fab) {
      fab = document.createElement('button');
      fab.id = 'aiFab';
      fab.type = 'button';
      fab.className = 'ai-fab no-print';
      fab.setAttribute('aria-label', 'باز کردن MOBO');
      fab.innerHTML = '<img class="mobo-face" src="./mobo-face.svg" alt="" aria-hidden="true"><span dir="ltr">MOBO</span><span class="ai-listen-dot" id="aiFabListenDot" aria-hidden="true" style="display:none">●</span>';
      fab.addEventListener('click', function () { if (ctx.dragMoved) return; toggle(); });
      makeDraggable_(fab, fab, FAB_POS_KEY);
      var fp = loadPos_(FAB_POS_KEY);
      if (fp) placeEl_(fab, fp);
      document.body.appendChild(fab);
    }

    var sheet = document.getElementById('aiSheet');
    if (!sheet) {
      sheet = document.createElement('div');
      sheet.id = 'aiSheet';
      sheet.className = 'ai-sheet-backdrop no-print';
      sheet.style.display = 'none';
      sheet.setAttribute('role', 'dialog');
      sheet.setAttribute('aria-modal', 'false');
      sheet.setAttribute('aria-label', 'MOBO — دستیار انبار امین');
      sheet.innerHTML =
        '<div class="ai-sheet">' +
          '<div class="ai-head">' +
            '<div class="ai-head-info">' +
              '<div class="ai-title"><img class="mobo-face mobo-face-head" src="./mobo-face.svg" alt="" aria-hidden="true"> <span dir="ltr">MOBO</span></div>' +
              '<div class="ai-sub" id="aiSubText">کنارتم عزیزم؛ میکروفن خودکار باز می‌شود و ساکت گوش می‌دهم</div>' +
            '</div>' +
            '<div class="ai-head-acts">' +
              '<button type="button" class="ai-icon-btn ai-mic-stop" id="aiMicStopBtn" title="توقف شنیدن" aria-label="توقف شنیدن" style="display:none">■ توقف</button>' +
              '<button type="button" class="ai-icon-btn ai-speak-btn" id="aiSpeakBtn" title="صدای موبو" aria-label="صدای موبو">🔊 صدا روشن</button>' +
              '<button type="button" class="ai-icon-btn" id="aiClearBtn" title="پاک کردن گفتگو">پاک</button>' +
              '<button type="button" class="ai-icon-btn" id="aiMinBtn" title="کوچک کردن" aria-label="کوچک کردن">–</button>' +
              '<button type="button" class="ai-icon-btn ai-close-btn" id="aiCloseBtn" aria-label="بستن">×</button>' +
            '</div>' +
          '</div>' +
          '<div class="ai-prov-toggle-row"><button type="button" class="ai-prov-toggle" id="aiProvToggle" aria-expanded="false" aria-controls="aiProvBar">⚙️ تنظیمات موتور</button></div>' +
          '<div class="ai-prov-bar" id="aiProvBar" role="group" aria-label="تنظیمات موتور MOBO" style="display:none">' +
            '<div class="ai-prov-row">' +
              '<span class="ai-prov-lbl">موتور MOBO:</span>' +
              '<button type="button" class="ai-prov-btn" data-prov="auto">خودکار</button>' +
              '<button type="button" class="ai-prov-btn" data-prov="gemini"><span class="ai-dot" data-dot="gemini"></span>Gemini</button>' +
              '<button type="button" class="ai-prov-btn" data-prov="groq"><span class="ai-dot" data-dot="groq"></span>Groq</button>' +
              '<button type="button" class="ai-prov-btn" data-prov="offline">آفلاین</button>' +
            '</div>' +
            '<div class="ai-tiny-card" id="aiTinyCard">' +
              '<div class="ai-tiny-title">صدای قشنگ آفلاین MOBO</div>' +
              '<p class="ai-tiny-desc" id="aiTinyDesc">یک بار حدود 57 مگابایت دانلود می‌شود (مدل صدا 46 + موتور اجرا 11)؛ بعد بدون اینترنت هم MOBO با صدای زنانهٔ قشنگ «مانا» حرف می‌زند. آنلاین همیشه صدای سروری اول است و تا وقتی دانلود نکنی، صدای آفلاین فعلی می‌ماند.</p>' +
              '<div class="ai-tiny-prog" id="aiTinyProg" style="display:none"><div class="ai-tiny-bar" id="aiTinyBar"></div></div>' +
              '<div class="ai-tiny-status" id="aiTinyStatus" role="status" aria-live="polite"></div>' +
              '<div class="ai-tiny-acts">' +
                '<button type="button" class="ai-tiny-btn ai-tiny-main" id="aiTinyDownloadBtn">دانلود صدای آفلاین (حدود 57 مگابایت)</button>' +
                '<button type="button" class="ai-tiny-btn" id="aiTinyCancelBtn" style="display:none">لغو دانلود</button>' +
                '<button type="button" class="ai-tiny-btn ai-tiny-main" id="aiTinyTestBtn" style="display:none">آزمایش صدا</button>' +
                '<button type="button" class="ai-tiny-btn ai-tiny-danger" id="aiTinyDeleteBtn" style="display:none">حذف دانلود</button>' +
              '</div>' +
              '<div class="ai-tiny-credit" dir="ltr">Powered by <a href="https://github.com/mallahyari/tiny-ava" target="_blank" rel="noopener noreferrer">tiny-ava</a> (Mehdi Allahyari / OncillaAI)</div>' +
            '</div>' +
          '</div>' +
          '<div class="ai-mode-bar" id="aiModeBar" style="display:none">' +
            '<span id="aiModeText">🔴 دیکته فعال است؛ ساکتم، قسمت‌قسمت بگو</span>' +
            '<div class="ai-mode-btns">' +
              '<button type="button" class="ai-mini-btn" id="aiGoWbBtn">مشاهده فرم</button>' +
              '<button type="button" class="ai-mini-btn" id="aiExitModeBtn">تمام شد</button>' +
            '</div>' +
          '</div>' +
          '<div class="ai-chips" id="aiChips">' +
            '<button type="button" class="ai-chip" data-cmd="خلاصه امروز">خلاصه امروز</button>' +
            '<button type="button" class="ai-chip" data-cmd="کم موجودها">کم‌موجودها</button>' +
            '<button type="button" class="ai-chip" data-cmd="بارگیری مانده">بارگیری مانده</button>' +
            '<button type="button" class="ai-chip" data-cmd="حواله خروجی جدید بیار">حواله خروجی جدید</button>' +
            '<button type="button" class="ai-chip" data-cmd="حواله ورودی جدید بیار">حواله ورودی جدید</button>' +
            '<button type="button" class="ai-chip" data-cmd="لیست حواله ها">حواله‌های خروجی</button>' +
            '<button type="button" class="ai-chip" data-cmd="رسیدهای ورودی">حواله‌های ورودی</button>' +
            '<button type="button" class="ai-chip" data-cmd="گزارش روزانه">گزارش روزانه</button>' +
            '<button type="button" class="ai-chip" data-cmd="راهنما">راهنما</button>' +
          '</div>' +
          '<div class="ai-msgs" id="aiMsgs"></div>' +
          '<form class="ai-bar" id="aiForm">' +
            '<button type="button" class="ai-mic-btn" id="aiMicBtn" title="میکروفن پیوسته: روشن/خاموش" aria-label="میکروفن پیوسته" aria-pressed="false"><svg class="ds-mic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" width="20" height="20"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21"/></svg></button>' +
            '<button type="button" class="ai-mic-btn" id="aiImgBtn" title="خواندن عکس حواله با MOBO" aria-label="خواندن عکس حواله">📷</button>' +
            '<input type="file" id="aiImgInput" accept="image/jpeg,image/png,image/webp,image/*" style="display:none" />' +
            '<input id="aiInput" type="text" autocomplete="off" placeholder="بگو یا بنویس: حواله خروجی جدید بیار…" />' +
            '<button type="submit" class="ai-send-btn" id="aiSendBtn">ارسال</button>' +
          '</form>' +
        '</div>';

      // پنجرهٔ شناور (غیرمودال): کلیک بیرون از آن به صفحهٔ اصلی می‌رسد و بسته نمی‌شود
      var panel = sheet.querySelector('.ai-sheet');
      makeDraggable_(panel, sheet.querySelector('.ai-head'), POS_KEY);
      sheet.querySelector('#aiMinBtn').addEventListener('click', function () {
        panel.classList.toggle('collapsed');
      });
      sheet.querySelector('#aiCloseBtn').addEventListener('click', close);
      sheet.querySelector('#aiSpeakBtn').addEventListener('click', function () {
        ctx.speakOn = !ctx.speakOn;
        try { localStorage.setItem('amin_mobo_speak_v1', ctx.speakOn ? '1' : '0'); } catch (e) {}
        if (!ctx.speakOn) stopSpeak_();
        syncSpeakBtn_();
        if (ctx.speakOn) { unlockSpeakAudio_(); speak_('صدای موبو روشن شد عزیزم', true); }
      });
      syncSpeakBtn_();
      sheet.querySelector('#aiClearBtn').addEventListener('click', function () {
        reset();
      });
      sheet.querySelector('#aiGoWbBtn').addEventListener('click', function () {
        showDictationForm_(ctx.dictation ? ctx.dictation.kind : (ctx.mode === 'incoming' ? 'incoming' : 'waybill'));
        dock_();
      });
      sheet.querySelector('#aiExitModeBtn').addEventListener('click', function () {
        finishDictation_();
      });
      sheet.querySelector('#aiMicStopBtn').addEventListener('click', function () {
        stopListening_('manual');
        toast_('میکروفن بسته شد');
      });
      sheet.querySelector('#aiChips').addEventListener('click', function (e) {
        var btn = e.target.closest('.ai-chip');
        if (!btn) return;
        var cmd = btn.getAttribute('data-cmd');
        if (cmd) ask(cmd, { command: true });
      });
      sheet.querySelector('#aiForm').addEventListener('submit', function (e) {
        e.preventDefault();
        var inp = document.getElementById('aiInput');
        if (!inp) return;
        var val = inp.value.trim();
        if (!val) return;
        inp.value = '';
        ask(val);
      });
      sheet.querySelector('#aiProvToggle').addEventListener('click', function () {
        var bar = sheet.querySelector('#aiProvBar');
        var show = bar.style.display === 'none';
        bar.style.display = show ? 'flex' : 'none';
        this.setAttribute('aria-expanded', show ? 'true' : 'false');
        if (show) refreshTinyCard_();
      });
      sheet.querySelector('#aiTinyDownloadBtn').addEventListener('click', startTinyDownload_);
      sheet.querySelector('#aiTinyCancelBtn').addEventListener('click', function () {
        if (ctx.tinyAbort) ctx.tinyAbort.abort();
      });
      sheet.querySelector('#aiTinyTestBtn').addEventListener('click', testTinyVoice_);
      sheet.querySelector('#aiTinyDeleteBtn').addEventListener('click', deleteTinyVoice_);
      sheet.querySelector('#aiProvBar').addEventListener('click', function (e) {
        var b = e.target.closest('.ai-prov-btn');
        if (!b) return;
        setProvider(b.getAttribute('data-prov'));
      });
      sheet.querySelector('#aiMicBtn').addEventListener('click', toggleMic_);
      sheet.querySelector('#aiImgBtn').addEventListener('click', function () {
        var fi = document.getElementById('aiImgInput');
        if (fi) { fi.value = ''; fi.click(); }
      });
      sheet.querySelector('#aiImgInput').addEventListener('change', function (e) {
        var f = e.target && e.target.files && e.target.files[0];
        if (f) handleImageFile(f);
      });
      sheet.querySelector('#aiMsgs').addEventListener('click', onMsgAction_);
      document.body.appendChild(sheet);
      syncProviderUI_();
      syncTinyCard_();
    }
  }

  function syncProviderUI_() {
    document.querySelectorAll('#aiProvBar .ai-prov-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-prov') === ctx.provider);
    });
    if (ctx.serverStatus) {
      ['gemini', 'groq'].forEach(function (k) {
        var dot = document.querySelector('#aiProvBar .ai-dot[data-dot="' + k + '"]');
        if (!dot) return;
        dot.classList.toggle('on', Boolean(ctx.serverStatus[k]));
        dot.classList.toggle('off', !ctx.serverStatus[k]);
      });
    }
  }

  // ---- کارت دانلود صدای قشنگ آفلاین در تنظیمات MOBO ----
  function tinyMb_(bytes) {
    return num_(Math.round(bytes / 104857.6) / 10);
  }
  function syncTinyCard_(state, statusText) {
    var card = document.getElementById('aiTinyCard');
    if (!card) return;
    var st = state || (ctx.tinyDownloading ? 'downloading' : (tinyDownloaded_() ? 'ready' : 'none'));
    var status = document.getElementById('aiTinyStatus');
    var prog = document.getElementById('aiTinyProg');
    var dlBtn = document.getElementById('aiTinyDownloadBtn');
    var cancelBtn = document.getElementById('aiTinyCancelBtn');
    var testBtn = document.getElementById('aiTinyTestBtn');
    var delBtn = document.getElementById('aiTinyDeleteBtn');
    var desc = document.getElementById('aiTinyDesc');
    if (desc) {
      desc.textContent = 'یک بار حدود ' + num_(57) + ' مگابایت دانلود می‌شود (مدل صدا ' + num_(46) +
        ' + موتور اجرا ' + num_(11) + ')؛ بعد بدون اینترنت هم MOBO با صدای زنانهٔ قشنگ «مانا» حرف می‌زند. ' +
        'آنلاین همیشه صدای سروری اول است و تا وقتی دانلود نکنی، صدای آفلاین فعلی می‌ماند.';
    }
    if (dlBtn) dlBtn.textContent = 'دانلود صدای آفلاین (حدود ' + num_(57) + ' مگابایت)';
    if (prog) prog.style.display = st === 'downloading' ? 'block' : 'none';
    if (dlBtn) dlBtn.style.display = (st === 'none' || st === 'partial' || st === 'error') ? '' : 'none';
    if (cancelBtn) cancelBtn.style.display = st === 'downloading' ? '' : 'none';
    if (testBtn) testBtn.style.display = st === 'ready' ? '' : 'none';
    if (delBtn) {
      delBtn.style.display = (st === 'ready' || st === 'partial') ? '' : 'none';
      if (!ctx.tinyDeleteArmed) delBtn.textContent = 'حذف دانلود';
    }
    if (status) {
      status.textContent = statusText || (
        st === 'ready' ? 'دانلود شده است؛ صدای آفلاین قشنگ آماده است.' :
        st === 'partial' ? 'دانلود ناتمام مانده؛ ادامه‌اش فقط بخش‌های مانده را می‌آورد.' :
        st === 'downloading' ? 'در حال دانلود…' :
        'هنوز دانلود نشده؛ صدای آفلاین فعلی فعال است.');
    }
  }
  async function refreshTinyCard_() {
    if (ctx.tinyDownloading) return;
    syncTinyCard_();
    try {
      var tiny = await loadTinyAva_();
      var state = await tiny.cacheStatus();
      if (state === 'ready' && !tinyDownloaded_()) {
        try { localStorage.setItem(TINY_FLAG_KEY_, '1'); } catch (e) {}
      }
      if (state !== 'ready' && tinyDownloaded_()) {
        try { localStorage.removeItem(TINY_FLAG_KEY_); } catch (e) {}
      }
      syncTinyCard_(state);
    } catch (e) { /* وضعیت پرچم محلی می‌ماند */ }
  }
  async function startTinyDownload_() {
    if (ctx.tinyDownloading) return;
    var tiny;
    try {
      tiny = await loadTinyAva_();
    } catch (e) {
      syncTinyCard_('error', 'فایل صدا بارگذاری نشد؛ اینترنت را بررسی کن و دوباره بزن عزیزم.');
      return;
    }
    if (!tiny.supportsSimd()) {
      syncTinyCard_('error', 'این گوشی/مرورگر موتور صدای قشنگ را پشتیبانی نمی‌کند؛ صدای آفلاین فعلی می‌ماند.');
      return;
    }
    ctx.tinyDownloading = true;
    ctx.tinyAbort = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    syncTinyCard_('downloading', 'در حال دانلود…');
    try {
      await tiny.downloadAll({
        signal: ctx.tinyAbort ? ctx.tinyAbort.signal : undefined,
        onProgress: function (p) {
          var bar = document.getElementById('aiTinyBar');
          var pct = p.totalBytes ? Math.floor(p.doneBytes * 100 / p.totalBytes) : 0;
          if (bar) bar.style.width = pct + '%';
          syncTinyCard_('downloading',
            'در حال دانلود ' + p.label + '… ' + tinyMb_(p.doneBytes) + ' از ' +
            tinyMb_(p.totalBytes) + ' مگابایت (' + num_(pct) + '٪)');
        }
      });
      ctx.tinyDownloading = false;
      ctx.tinyAbort = null;
      syncTinyCard_('ready', 'تمام شد عزیزم؛ صدای آفلاین قشنگ آماده است. دکمهٔ «آزمایش صدا» را بزن.');
      toast_('صدای قشنگ آفلاین MOBO آماده شد');
      try { tiny.warm().catch(function () {}); } catch (e) {}
    } catch (e) {
      ctx.tinyDownloading = false;
      var aborted = ctx.tinyAbort && ctx.tinyAbort.signal && ctx.tinyAbort.signal.aborted;
      ctx.tinyAbort = null;
      if (aborted) {
        syncTinyCard_('partial', 'دانلود لغو شد؛ هر وقت خواستی ادامه‌اش را بزن.');
      } else {
        syncTinyCard_('error', 'دانلود کامل نشد؛ اینترنت را بررسی کن و دوباره بزن. بخش‌های آمده نگه داشته می‌شوند.');
      }
    }
  }
  function testTinyVoice_() {
    if (!tinyDownloaded_()) return;
    // میکروفن بسته شود تا MOBO صدای خودش را نشنود
    stopListening_('manual');
    ctx.speakOn = true;
    try { localStorage.setItem('amin_mobo_speak_v1', '1'); } catch (e) {}
    syncSpeakBtn_();
    unlockSpeakAudio_();
    stopSpeak_();
    var seq = ctx.speakSeq;
    ctx.speakDone = null;
    syncTinyCard_('ready', 'در حال آماده‌کردن صدای مانا…');
    speakTiny_('سلام پارسا عزیزم، من موبو هستم و حالا بدون اینترنت هم با صدای قشنگ کنارت حرف می‌زنم.', seq, function () {
      syncTinyCard_('ready', 'صدای قشنگ این بار پخش نشد؛ یک بار دیگر «آزمایش صدا» را بزن.');
    });
    setTimeout(function () {
      if (!ctx.tinyDownloading) syncTinyCard_('ready');
    }, 6000);
  }
  async function deleteTinyVoice_() {
    var delBtn = document.getElementById('aiTinyDeleteBtn');
    if (!ctx.tinyDeleteArmed) {
      ctx.tinyDeleteArmed = true;
      if (delBtn) delBtn.textContent = 'مطمئنی؟ حذف شود';
      setTimeout(function () {
        ctx.tinyDeleteArmed = false;
        syncTinyCard_();
      }, 4000);
      return;
    }
    ctx.tinyDeleteArmed = false;
    try {
      var tiny = await loadTinyAva_();
      await tiny.removeAll();
    } catch (e) {
      try { localStorage.removeItem(TINY_FLAG_KEY_); } catch (err) {}
    }
    syncTinyCard_('none', 'دانلود حذف شد؛ صدای آفلاین فعلی دوباره فعال است.');
    toast_('صدای قشنگ آفلاین حذف شد');
  }

  function setProvider(p) {
    if (!VALID_PROVS[p]) return ctx.provider;
    ctx.provider = p;
    try { localStorage.setItem(PROV_KEY, p); } catch (e) {}
    syncProviderUI_();
    return ctx.provider;
  }

  async function refreshServerStatus_(force) {
    if (ctx.statusChecked && !force) return ctx.serverStatus;
    if (ctx.statusPromise) return ctx.statusPromise;
    if (!force && ctx.statusAttemptAt && Date.now() - ctx.statusAttemptAt < 30000) return ctx.serverStatus;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
    if (typeof fetch !== 'function') return null;
    ctx.statusAttemptAt = Date.now();
    ctx.statusPromise = (async function () {
    var token = await getAuthToken_();
    if (!token) return null;
    try {
      var r = await fetchWithTimeout_('/api/assistant', {
        method: 'GET',
        headers: { 'Authorization': 'Bearer ' + token }
      }, 6000);
      if (!r.ok) return null;
      var j = await r.json().catch(function () { return null; });
      if (j && j.ok && j.providers) {
        ctx.serverStatus = {
          gemini: Boolean(j.providers.gemini),
          groq: Boolean(j.providers.groq),
          vision: Boolean(j.vision),
          ocr: j.ocr || null,
          primary: j.primary || 'gemini'
        };
        syncProviderUI_();
        if (ctx.serverStatus.ocr) updateOcrCapUI_(ctx.serverStatus.ocr);
        ctx.statusChecked = true;
        return ctx.serverStatus;
      }
    } catch (e) {}
    return null;
    })();
    try { return await ctx.statusPromise; } finally { ctx.statusPromise = null; }
  }

  function setMode_(m) {
    ctx.mode = m;
    var bar = document.getElementById('aiModeBar');
    if (bar) bar.style.display = (m === 'waybill' || m === 'incoming') ? 'flex' : 'none';
    var txt = document.getElementById('aiModeText');
    if (txt) {
      txt.textContent = m === 'incoming'
        ? '🔴 دیکتهٔ حواله ورودی؛ ساکتم، قسمت‌قسمت بگو، آخرش «تمام شد»'
        : '🔴 دیکتهٔ حواله خروجی؛ ساکتم، قسمت‌قسمت بگو، آخرش «تمام شد»';
    }
  }

  function scrollBottom_() {
    var box = document.getElementById('aiMsgs');
    if (box) box.scrollTop = box.scrollHeight;
  }

  function appendUser_(text) {
    var box = document.getElementById('aiMsgs');
    if (!box) return;
    var div = document.createElement('div');
    div.className = 'ai-msg ai-msg-user';
    div.textContent = text;
    box.appendChild(div);
    scrollBottom_();
  }

  function appendBot_(html, opts) {
    var box = document.getElementById('aiMsgs');
    if (!box) return null;
    var div = document.createElement('div');
    div.className = 'ai-msg ai-msg-bot';
    div.innerHTML = engineTagHtml_(ctx.activeEngineTag) + html;
    box.appendChild(div);
    scrollBottom_();
    refreshChips_(false);
    ctx.lastVoice = false;
    if (!ctx.suppressSpeak) speak_((opts && opts.speakText) || div.textContent, false, opts && opts.speakDone);
    else if (opts && opts.speakDone) setTimeout(opts.speakDone, 0);
    return div;
  }

  function renderWelcome_() {
    var prevTag = ctx.activeEngineTag;
    ctx.suppressSpeak = true;
    ctx.activeEngineTag = '';
    var exNum = num_(1, 0);
    var exQty = num_(20, 0);
    var exNo = num_(8850, 0);
    var exM2 = num_(50, 0);
    appendBot_(
      '<div class="ai-lead">سلام پارسا عزیزم، من اینجام و ساکت گوش می‌دم؛ میکروفن بازه، لازم نیست هی روش بزنی. بگو «حواله خروجی جدید بیار» تا کل فرم جلوت بیاد، قسمت‌قسمت تندتند بگو تا پر بشه، آخرش بگو «تمام شد» تا فقط خلاصه بدم و خودت تأیید بزنی:</div>' +
      '<ul class="ai-help-list">' +
        '<li><b>استعلام کالا:</b> «آبادیس درجه ' + esc_(exNum) + ' چقدره؟» یا کد/سایز کالا</li>' +
        '<li><b>حواله خروجی:</b> «حواله خروجی جدید بیار» بعد «شماره حواله ' + esc_(exNo) + '»، «مشتری رضایی»، «شهر یزد»، «' + esc_(exQty) + ' کارتن آبادیس درجه ' + esc_(exNum) + '»، آخرش «تمام شد»</li>' +
         '<li><b>حواله ورودی:</b> «حواله ورودی جدید بیار» بعد شماره رسید، شرکت، راننده و کالاها را قسمت‌قسمت بگو و «تمام شد»</li>' +
        '<li><b>عکس حواله کاغذی:</b> دکمهٔ 📷 داخل فرم خروجی یا ورودی؛ عکس بگیر یا از گالری انتخاب کن تا فرم پر و روشن شود، بعد خودت چک و ثبت کن</li>' +
        '<li><b>بارگیری:</b> «بارگیری مانده» یا «بارگیری حواله ' + esc_(exNo) + '»</li>' +
        '<li><b>جستجو:</b> «حواله رضایی» یا «حواله ورودی امین»</li>' +
        '<li><b>همه قسمت‌ها:</b> «برو به صندوق»، «دفترچه تلفن»، «نقشه انبار»، «تنظیمات» یا «اسکنر رو باز کن»</li>' +
        '<li><b>جایگاه:</b> «جایگاه‌های خالی کدومان؟» یا «آبادیس رو کجا بذارم؟»</li>' +
        '<li><b>گزارش و ارسال:</b> «گزارش روزانه بالای ' + esc_(exM2) + ' چاپ کن» یا «حواله ' + esc_(exNo) + ' بفرست برای مشتری»</li>' +
      '</ul>'
    );
    ctx.activeEngineTag = prevTag;
    ctx.suppressSpeak = false;
  }

  function renderHelp_() {
    var n1 = num_(1, 0), n2 = num_(2, 0), n10 = num_(10, 0), n50 = num_(50, 0), n100 = num_(100, 0);
    var exPhone = num_(9131234567, 0);
    if (exPhone.length === 10) exPhone = num_(0, 0) + exPhone;
    appendBot_(
      '<div class="ai-lead"><b>راهنمای سریع دستورها</b></div>' +
      '<div class="ai-card">' +
        '<div class="ai-card-title">استعلام و تشخیص کالا</div>' +
        '<div class="ai-muted">• طرح آبادیس درجه ' + esc_(n1) + ' چقدر هست؟<br>• کد AM1<br>• سایز ' + esc_(num_(60, 0)) + '×' + esc_(num_(60, 0)) + ' چیا داریم؟<br>• کم‌موجودها / زیر ' + esc_(n50) + ' متر</div>' +
      '</div>' +
      '<div class="ai-card">' +
        '<div class="ai-card-title">دیکتهٔ حواله (میکروفن پیوسته و ساکت)</div>' +
        '<div class="ai-muted">• «حواله خروجی جدید بیار» یا «حواله ورودی جدید بیار»؛ کل فرم جلوت می‌آید و پنل کوچک می‌شود<br>• قسمت‌قسمت و تندتند بگو: «شماره حواله ' + esc_(num_(8850, 0)) + '»، «مشتری علی رضایی»، «شهر یزد»، «تلفن ...»، «راننده ...»، «ماشین ...»؛ بدون برچسب هم به ترتیب پر می‌شود<br>• کالا: «' + esc_(n10) + ' کارتن آبادیس درجه ' + esc_(n1) + '» یا اول اسم/کد کالا بعد «' + esc_(n10) + ' کارتن»؛ سایز، متراژ کارتن/پالت و جایگاه طرح از موجودی خوانده و در فرم نشان داده می‌شود<br>• وسط دیکته سؤال نمی‌پرسم و حرف نمی‌زنم. آخرش بگو «تمام شد»؛ اگر طرحی فقط در یک جایگاه موجود باشد خودش همان را می‌گذارد، اگر در چند جایگاه باشد همان آخر می‌پرسم از کدام جایگاه کم شود (با صدا، نوشته یا دکمه جواب بده) و اگر موجودی/جایگاه یا مشخصات طرح ناقص باشد در خلاصه هشدار می‌دهم. ثبت فقط با دکمهٔ خودت است. توقف میکروفن: دکمهٔ «■ توقف»</div>' +
      '</div>' +
      '<div class="ai-card">' +
        '<div class="ai-card-title">بارگیری و جستجو</div>' +
        '<div class="ai-muted">• بارگیری مانده · بارگیری حواله WB-101<br>• حواله WB-101 رو ' + esc_(n2) + ' کارتن آبادیس بارگیری کن<br>• حواله‌های رضایی · حواله‌های امروز · رسیدهای ورودی امین</div>' +
      '</div>' +
      '<div class="ai-card">' +
        '<div class="ai-card-title">پرسش آماری از داده‌های خود انبار (بدون اینترنت)</div>' +
        '<div class="ai-muted">• پرفروش‌ترین این ماه؟<br>• فروش امروز چقدر؟<br>• بیشترین مشتری این ماه؟<br>• ورودی این ماه چند کارتن؟<br>• تعداد حواله‌های امروز<br>• ارزش موجودی چقدره؟</div>' +
      '</div>' +
      '<div class="ai-card">' +
        '<div class="ai-card-title">همه قسمت‌ها و جایگاه‌ها</div>' +
        '<div class="ai-muted">• برو به صندوق / دفتر حساب / دفترچه تلفن / نقشه انبار / تنظیمات / کالای دستی / فایل Base / پشتیبان / قفل / اتصال ابری<br>• صندوق امروز چقدره؟ · گزارش ماهانه چقدره؟ · سلامت داده چطوره؟ · دفتر حساب رضایی چقدره؟<br>• جایگاه‌های خالی کدومان؟<br>• آبادیس رو کجا بذارم؟ · آبادیس رو بذار جایگاه BR3 (ثبت فقط با تأیید تو)</div>' +
      '</div>' +
      '<div class="ai-card">' +
        '<div class="ai-card-title">گزارش روزانه و ارسال برای مشتری</div>' +
        '<div class="ai-muted">• گزارش روزانه بالای ' + esc_(n50) + ' چاپ کن<br>• گزارش ' + esc_(num_(20, 0)) + ' تا ' + esc_(n100) + ' شرکت امین<br>• گزارش روزانه بفرست کانال تلگرام<br>• گزارش روزانه بفرست به ' + esc_(exPhone) + '<br>• حواله WB-101 بفرست برای مشتری</div>' +
      '</div>'
    );
  }

  // ---- کارت‌های نمایشی امن ----
  function itemCardHtml_(it) {
    var p = itemStockParts_(it);
    var g = gradeLbl_(it.grade);
    var loc = it.location || it.place || '';
    var thr = minStockThreshold_(it);
    var badges = '';
    if (it.archived) badges += '<span class="ai-badge ai-badge-muted">بایگانی</span>';
    else if (p.m2 <= 0.0001) badges += '<span class="ai-badge ai-badge-err">ناموجود</span>';
    else if (thr > 0 && p.m2 <= thr) badges += '<span class="ai-badge ai-badge-warn">کم‌موجود</span>';
    if (p.rate <= 0 && p.m2 > 0.0001) badges += '<span class="ai-badge ai-badge-err">بدون نرخ کارتن</span>';

    var detail = '<b>' + esc_(num_(p.m2)) + ' متر مربع</b>';
    if (p.rate > 0) {
      detail += ' · ' + esc_(num_(p.cartons, 0)) + ' کارتن';
      if (p.sheets > 0) detail += ' و ' + esc_(num_(p.sheets, 0)) + ' برگ';
      if (p.looseM2 > 0.009) detail += ' (+ ' + esc_(num_(p.looseM2)) + ' متر)';
      if (p.pallets > 0) detail += ' · ' + esc_(num_(p.pallets, 0)) + ' پالت' + (p.remCartons > 0 ? (' و ' + esc_(num_(p.remCartons, 0)) + ' کارتن') : '');
    }

    var specs = Core.itemSpecs(it, p.cartons);
    var locStocks = Core.itemLocationStocks(it);
    var metaParts = [];
    if (it.code) metaParts.push('کد ' + it.code);
    metaParts.push(it.size ? ('سایز ' + it.size) : '⚠ سایز ثبت نشده');
    if (g) metaParts.push('درجه ' + g);
    if (it.brand) metaParts.push(it.brand);
    if (locStocks.length) metaParts.push('جایگاه‌ها: ' + locStocks.map(function (s) { return s.code + ' (' + num_(s.m2) + ' متر)'; }).join('، '));
    else metaParts.push('⚠ جایگاه معتبر ثبت نشده');

    var quickAdd = (!it.archived && p.m2 > 0.0001 && p.rate > 0)
      ? '<button type="button" class="ai-btn ai-btn-gold" data-action="item-add-wb" data-id="' + esc_(it.id) + '">+ به حواله</button>'
      : '';

    return (
      '<div class="ai-card">' +
        '<div class="ai-card-top">' +
          '<div class="ai-card-title">' + esc_(it.name || it.code || 'کالا') + '</div>' +
          '<div class="ai-badges">' + badges + '</div>' +
        '</div>' +
        '<div class="ai-muted">' + esc_(metaParts.join(' · ')) + '</div>' +
        '<div class="ai-stock-val">' + detail + '</div>' +
        '<div class="ai-tiny">مشخصات طرح: ' +
          (specs.m2PerCarton > 0 ? ('هر کارتن ' + esc_(num_(specs.m2PerCarton)) + ' متر') : '⚠ متراژ کارتن ثبت نشده') +
          (specs.cartonsPerPallet > 0 ? (' · هر پالت ' + esc_(num_(specs.cartonsPerPallet, 0)) + ' کارتن' + (specs.m2PerPallet > 0 ? ' (' + esc_(num_(specs.m2PerPallet)) + ' متر)' : '')) : ' · ⚠ کارتن در پالت ثبت نشده') +
          (specs.sheetsPerCarton > 0 ? (' · هر کارتن ' + esc_(num_(specs.sheetsPerCarton, 0)) + ' برگ') : '') +
          (it.weightPerCarton > 0 ? (' · وزن هر کارتن ' + esc_(num_(it.weightPerCarton)) + ' کیلو') : '') +
        '</div>' +
        '<div class="ai-acts">' +
          quickAdd +
          '<button type="button" class="ai-btn" data-action="item-kardex" data-id="' + esc_(it.id) + '">کارتکس</button>' +
          '<button type="button" class="ai-btn" data-action="item-share" data-id="' + esc_(it.id) + '">ارسال به مشتری</button>' +
          '<button type="button" class="ai-btn" data-action="item-go" data-code="' + esc_(it.code || it.name || '') + '">در انبار</button>' +
        '</div>' +
        '<div class="ai-inline-add" data-add-box="' + esc_(it.id) + '" style="display:none">' +
          '<input type="number" min="0.01" step="0.01" class="ai-inline-qty" placeholder="تعداد" />' +
          '<select class="ai-inline-unit">' +
            '<option value="carton">کارتن</option>' +
            '<option value="m2">متر مربع</option>' +
            '<option value="sheet">برگ</option>' +
          '</select>' +
          '<button type="button" class="ai-btn ai-btn-primary" data-action="item-add-confirm" data-id="' + esc_(it.id) + '">افزودن</button>' +
        '</div>' +
      '</div>'
    );
  }

  function wbCardHtml_(wb) {
    var t = wbTotals_(wb);
    var isRet = wb.kind === 'return';
    var badge = isRet
      ? '<span class="ai-badge ai-badge-muted">برگشتی</span>'
      : (t.remaining > 0.001
        ? '<span class="ai-badge ai-badge-warn">مانده ' + esc_(ctn_(t.remaining)) + ' کارتن</span>'
        : '<span class="ai-badge ai-badge-ok">بارگیری کامل</span>');
    var meta = [dateLbl_(wb.date)];
    if (wb.city) meta.push(wb.city);
    if (wb.colleague) meta.push('همکار: ' + wb.colleague);
    if (wb.phone) meta.push(wb.phone);
    if (wb.isBreak) meta.push('شکستگی/ضایعات');
    var stWb = getState_();
    var byIdWb = Object.create(null);
    (stWb.items || []).forEach(function (i) { if (i && i.id) byIdWb[i.id] = i; });
    var wbLinesHtml = (wb.items || []).length
      ? '<div class="ai-wb-lines">' + (wb.items || []).map(function (l) {
          var it = byIdWb[l.itemId] || {};
          var specs = Core.itemSpecs(Object.assign({}, it, {
            size: l.size || it.size,
            m2PerCarton: Number(l.m2PerCarton) || it.m2PerCarton,
            cartonsPerPallet: Number(l.cartonsPerPallet) || it.cartonsPerPallet
          }), Number(l.cartons) || 0);
          var loc = Core.parseLocationCells(l.location || '')[0] || '';
          return '<div>• ' + esc_(it.name || l.name || it.code || 'کالا') +
            (specs.size ? ' · سایز ' + esc_(specs.size) : ' · ⚠ سایز ثبت نشده') +
            ': <b>' + esc_(ctn_(l.cartons)) + ' کارتن</b>' +
            (specs.m2PerCarton > 0 ? ' × ' + esc_(num_(specs.m2PerCarton)) + ' = <b>' + esc_(num_(specs.totalM2)) + ' متر</b>' : ' · ⚠ متراژ کارتن ثبت نشده') +
            (specs.cartonsPerPallet > 0 ? ' · هر پالت ' + esc_(num_(specs.cartonsPerPallet, 0)) + ' کارتن (' + esc_(num_(specs.m2PerPallet)) + ' متر)' : ' · ⚠ کارتن در پالت ثبت نشده') +
            (loc ? ' · جایگاه خروج: <b>' + esc_(loc) + '</b>' : ' · ⚠ جایگاه خروج ثبت نشده') +
          '</div>';
        }).join('') + '</div>'
      : '';

    return (
      '<div class="ai-card">' +
        '<div class="ai-card-top">' +
          '<div class="ai-card-title">حواله ' + esc_(wb.no || '—') + ' · ' + esc_(wb.customer || '—') + '</div>' +
          '<div class="ai-badges">' + badge + '</div>' +
        '</div>' +
        '<div class="ai-muted">' + esc_(meta.join(' · ')) + '</div>' +
        '<div class="ai-tiny">' + esc_(num_((wb.items || []).length, 0)) + ' ردیف · ' + esc_(ctn_(t.cartons)) + ' کارتن · ' + esc_(num_(t.m2)) + ' متر مربع</div>' +
        wbLinesHtml +
        '<div class="ai-acts">' +
          '<button type="button" class="ai-btn" data-action="wb-view" data-id="' + esc_(wb.id) + '">مشاهده</button>' +
          (!isRet && t.remaining > 0.001 ? '<button type="button" class="ai-btn ai-btn-gold" data-action="wb-load" data-id="' + esc_(wb.id) + '">ثبت بارگیری</button>' : '') +
          '<button type="button" class="ai-btn" data-action="wb-print" data-id="' + esc_(wb.id) + '">چاپ رسید</button>' +
          '<button type="button" class="ai-btn" data-action="wb-share" data-id="' + esc_(wb.id) + '">ارسال به مشتری</button>' +
        '</div>' +
      '</div>'
    );
  }

  function incCardHtml_(rec) {
    var t = incTotals_(rec);
    var sup = rec.supplier || rec.company || 'تأمین‌کننده نامشخص';
    return (
      '<div class="ai-card">' +
        '<div class="ai-card-top">' +
          '<div class="ai-card-title">رسید ' + esc_(rec.no || '—') + ' · ' + esc_(sup) + '</div>' +
          '<span class="ai-badge ai-badge-ok">ورودی</span>' +
        '</div>' +
        '<div class="ai-muted">' + esc_(dateLbl_(rec.date)) + (rec.driverName ? (' · راننده: ' + esc_(rec.driverName)) : '') + '</div>' +
        '<div class="ai-tiny">' + esc_(num_((rec.items || []).length, 0)) + ' ردیف · ' + esc_(ctn_(t.cartons)) + ' کارتن · ' + esc_(num_(t.m2)) + ' متر مربع</div>' +
        '<div class="ai-acts">' +
          '<button type="button" class="ai-btn ai-btn-primary" data-action="inc-view" data-id="' + esc_(rec.id) + '">مشاهده / چاپ</button>' +
          (typeof window.incEdit === 'function' ? '<button type="button" class="ai-btn" data-action="inc-edit" data-id="' + esc_(rec.id) + '">ویرایش</button>' : '') +
        '</div>' +
      '</div>'
    );
  }

  function buildShareCardHtml_(opts) {
    var sid = 'sb_' + (++ctx.seq);
    ctx.shareBoxes[sid] = opts;
    var phoneVal = opts.phone ? opts.phone.display : '';
    var candHtml = '';
    if (opts.candidates && opts.candidates.length > 1) {
      candHtml = '<div class="ai-tiny" style="margin-top:4px">چند مخاطب پیدا شد (انتخاب کنید):</div><div class="ai-acts">' +
        opts.candidates.slice(0, 5).map(function (c) {
          return '<button type="button" class="ai-btn" data-action="share-pick-phone" data-sid="' + esc_(sid) + '" data-phone="' + esc_(c.phone.display) + '">' + esc_(c.name) + ' (' + esc_(c.phone.display) + ')</button>';
        }).join('') +
      '</div>';
    } else if (opts.recipientLabel) {
      candHtml = '<div class="ai-tiny">مخاطب: <b>' + esc_(opts.recipientLabel) + '</b></div>';
    }

    var extraDailyBtns = opts.isDaily
      ? '<button type="button" class="ai-btn ai-btn-primary" data-action="daily-print">چاپ / PDF</button>' +
        '<button type="button" class="ai-btn" data-action="daily-channel" data-sid="' + esc_(sid) + '">ارسال به کانال تلگرام</button>' +
        '<button type="button" class="ai-btn" data-action="daily-open">باز کردن تب گزارش</button>'
      : '';

    var viaHint = '';
    if (opts.via === 'whatsapp') viaHint = ' · پیشنهادی: واتساپ';
    else if (opts.via === 'sms') viaHint = ' · پیشنهادی: پیامک';

    return (
      '<div class="ai-card ai-share-card" data-sid="' + esc_(sid) + '">' +
        '<div class="ai-card-title">' + esc_(opts.title || 'ارسال پیام') + '<span class="ai-tiny">' + esc_(viaHint) + '</span></div>' +
        candHtml +
        '<div class="ai-field-row">' +
          '<label>شماره مشتری:</label>' +
          '<input type="tel" dir="ltr" class="ai-share-phone" value="' + esc_(phoneVal) + '" placeholder="09..." />' +
        '</div>' +
        '<textarea class="ai-share-text" rows="6">' + esc_(opts.text || '') + '</textarea>' +
        '<div class="ai-acts">' +
          '<button type="button" class="ai-btn ai-btn-wa" data-action="share-wa" data-sid="' + esc_(sid) + '">واتساپ</button>' +
          '<button type="button" class="ai-btn" data-action="share-sms" data-sid="' + esc_(sid) + '">پیامک</button>' +
          '<button type="button" class="ai-btn" data-action="share-copy" data-sid="' + esc_(sid) + '">کپی متن</button>' +
          '<button type="button" class="ai-btn" data-action="share-native" data-sid="' + esc_(sid) + '">اشتراک‌گذاری</button>' +
          extraDailyBtns +
        '</div>' +
      '</div>'
    );
  }

  // ---- کار با فرم حواله خروجی ----
  function readWbFormStatus_() {
    var get = function (id) { var el = document.getElementById(id); return el ? String(el.value || '').trim() : ''; };
    var brk = document.getElementById('wbBreak');
    var rows = Array.from(document.querySelectorAll('#wbItems .item-row'));
    var validLines = [];
    var st = getState_();
    rows.forEach(function (r, rowIndex) {
      var lbl = (r.querySelector('.wb-item-select') || {}).value || '';
      var qty = parseFloat(Core.toEnDigits((r.querySelector('.wb-item-cartons') || {}).value || '')) || 0;
      var unit = (r.querySelector('.wb-unit') || {}).value || 'carton';
      if (lbl.trim() && qty > 0) {
        var id = typeof window.itemIdFromLabel === 'function' ? window.itemIdFromLabel(lbl) : '';
        var it = (st.items || []).find(function (i) { return i.id === id; });
        var c = typeof window.lineCartons === 'function' ? window.lineCartons(r) : qty;
        var specs = Core.itemSpecs(it, c);
        var m2 = specs.totalM2;
        var location = Core.parseLocationCells((r.querySelector('.wb-item-location') || {}).value || '')[0] || '';
        var locationStocks = Core.itemLocationStocks(it);
        var stockedLocations = locationStocks.filter(function (s) { return s.inStock; });
        var warnings = [];
        var name = it ? it.name : lbl.trim();
        if (!it) warnings.push('طرح «' + name + '» در موجودی پیدا نشد.');
        else {
          if (specs.missing.length) warnings.push('مشخصات طرح «' + name + '» ناقص است: ' + specs.missing.join('، ') + ' ثبت نشده.');
          if (!locationStocks.length) warnings.push('برای طرح «' + name + '» جایگاه معتبری ثبت نشده است.');
          else if (!stockedLocations.length) warnings.push('طرح «' + name + '» در هیچ جایگاهی موجودی ندارد.');
          else if (stockedLocations.length > 1 && !location) warnings.push('جایگاه خروج «' + name + '» انتخاب نشده؛ در چند جایگاه موجود است: ' + stockedLocations.map(function (s) { return s.code; }).join('، ') + '.');
          if (m2 > (Number(it.stockM2) || 0) + 0.0001) warnings.push('موجودی کل «' + name + '» کافی نیست: نیاز ' + num_(m2) + ' متر، موجود ' + num_(it.stockM2 || 0) + ' متر.');
        }
        validLines.push({
          rowIndex: rowIndex, label: lbl.trim(), qty: qty, unit: unit, cartons: c, m2: m2, item: it,
          specs: specs, location: location, locationStocks: locationStocks,
          stockedLocations: stockedLocations, warnings: warnings
        });
      }
    });
    // موجودی یک جایگاه بین چند ردیف همان طرح جمع می‌شود تا کمبود پنهان نماند
    var byCell = Object.create(null);
    validLines.forEach(function (l) {
      if (!l.item || !l.location) return;
      var key = l.item.id + '|' + l.location;
      byCell[key] = (byCell[key] || 0) + l.m2;
    });
    validLines.forEach(function (l) {
      if (!l.item || !l.location) return;
      var cell = l.locationStocks.find(function (s) { return s.code === l.location; });
      var need = byCell[l.item.id + '|' + l.location] || 0;
      if (!cell) l.warnings.push('جایگاه ' + l.location + ' برای طرح «' + l.item.name + '» معتبر نیست.');
      else if (need > cell.m2 + 0.0001) l.warnings.push('موجودی جایگاه ' + l.location + ' برای «' + l.item.name + '» کافی نیست: نیاز ' + num_(need) + ' متر، موجود در این جایگاه ' + num_(cell.m2) + ' متر.');
    });
    var defs = [
      { key: 'no', label: 'شماره حواله *', req: true, val: get('wbNo') },
      { key: 'customer', label: 'نام مشتری *', req: true, val: get('wbCustomer') },
      { key: 'dateShamsi', label: 'تاریخ شمسی', req: false, val: get('wbDateShamsi') },
      { key: 'phone', label: 'تلفن مشتری', req: false, val: get('wbPhone') },
      { key: 'city', label: 'شهر مقصد', req: false, val: get('wbCity') },
      { key: 'colleague', label: 'همکار', req: false, val: get('wbColleague') },
      { key: 'driverName', label: 'راننده', req: false, val: get('wbDriverName') },
      { key: 'driverPhone', label: 'تلفن راننده', req: false, val: get('wbDriverPhone') },
      { key: 'driverInfo', label: 'ماشین/پلاک', req: false, val: get('wbDriver') }
    ];
    return {
      defs: defs,
      filled: defs.filter(function (d) { return !!d.val; }),
      empty: defs.filter(function (d) { return !d.val; }),
      missingReq: defs.filter(function (d) { return d.req && !d.val; }),
      isBreak: !!(brk && brk.checked),
      reason: get('wbReason'),
      lines: validLines,
      totalCartons: validLines.reduce(function (s, l) { return s + l.cartons; }, 0),
      totalM2: validLines.reduce(function (s, l) { return s + l.m2; }, 0)
    };
  }

  function wbStatusCardHtml_(title, showSubmit, hideSubmit) {
    var st = readWbFormStatus_();
    var filledHtml = st.filled.length
      ? st.filled.map(function (d) { return '<span class="ai-kv"><b>' + esc_(d.label.replace(' *', '')) + ':</b> ' + esc_(d.val) + '</span>'; }).join('')
      : '<span class="ai-muted">هنوز کادری پر نشده است.</span>';
    if (st.isBreak) filledHtml += '<span class="ai-kv"><b>نوع:</b> شکستگی/ضایعات' + (st.reason ? (' (' + esc_(st.reason) + ')') : '') + '</span>';

    var emptyNames = st.empty.map(function (d) { return d.label; });
    var linesHtml = st.lines.length
      ? '<div class="ai-wb-lines">' + st.lines.map(function (l) {
          var specs = l.specs || Core.itemSpecs(l.item, l.cartons);
          var cell = l.location ? l.locationStocks.find(function (s) { return s.code === l.location; }) : null;
          var specText = (specs.size ? ('سایز ' + specs.size) : '⚠ سایز ثبت نشده') +
            (specs.m2PerCarton > 0 ? (' · هر کارتن ' + num_(specs.m2PerCarton) + ' متر') : ' · ⚠ متراژ کارتن ثبت نشده') +
            (specs.cartonsPerPallet > 0
              ? (' · هر پالت ' + num_(specs.cartonsPerPallet, 0) + ' کارتن (' + num_(specs.m2PerPallet) + ' متر) = ' + num_(specs.fullPallets, 0) + ' پالت کامل و ' + ctn_(specs.remainderCartons) + ' کارتن اضافه')
              : ' · ⚠ کارتن در پالت ثبت نشده') +
            (specs.sheetsPerCarton > 0 ? (' · هر کارتن ' + num_(specs.sheetsPerCarton, 0) + ' برگ') : '');
          var locText = l.location
            ? ('جایگاه خروج: <b>' + esc_(l.location) + '</b>' + (cell ? ' (موجودی آنجا ' + esc_(num_(cell.m2)) + ' متر)' : ''))
            : (l.stockedLocations.length > 1
              ? ('⚠ جایگاه خروج انتخاب نشده (' + esc_(l.stockedLocations.map(function (s) { return s.code; }).join('، ')) + ')')
              : '⚠ جایگاه خروج مشخص نیست');
          return '<div>• ' + esc_(l.item ? (l.item.name + (l.item.grade ? ' (درجه ' + gradeLbl_(l.item.grade) + ')' : '')) : l.label) +
            ': <b>' + esc_(num_(l.qty)) + ' ' + esc_(unitFa_(l.unit)) + '</b>' +
            (l.unit !== 'carton' ? (' = <b>' + esc_(ctn_(l.cartons)) + ' کارتن</b>') : '') +
            (l.m2 > 0 ? (' — <b>' + esc_(num_(l.m2)) + ' متر</b>') : '') +
            '<div class="ai-tiny">مشخصات طرح: ' + esc_(specText) + '</div>' +
            '<div class="ai-tiny">' + locText + '</div>' +
            (l.warnings.length ? '<div class="ai-warn">⚠ ' + esc_(l.warnings.join(' ')) + '</div>' : '') +
          '</div>';
        }).join('') +
        '<div class="ai-tiny" style="margin-top:4px">جمع کل: <b>' + esc_(ctn_(st.totalCartons)) + ' کارتن</b> · <b>' + esc_(num_(st.totalM2)) + ' متر مربع</b></div></div>'
      : '<div class="ai-muted" style="margin-top:4px">ردیف کالا: هنوز کالایی اضافه نشده است.</div>';

    var locationBlocked = st.lines.some(function (l) {
      return (l.stockedLocations.length > 1 && !l.location) ||
        l.warnings.some(function (w) { return w.indexOf('موجودی جایگاه') === 0 || w.indexOf('معتبر نیست') !== -1; });
    });
    var canSubmit = st.missingReq.length === 0 && st.lines.length > 0 && !locationBlocked && !ctx.wbLocationAsk;
    var warnHtml = '';
    if (showSubmit && !canSubmit) {
      var miss = st.missingReq.map(function (d) { return d.label.replace(' *', ''); });
      if (!st.lines.length) miss.push('حداقل یک ردیف کالا');
      if (locationBlocked || ctx.wbLocationAsk) miss.push('انتخاب جایگاه خروج ردیف‌های چندجایگاهی');
      warnHtml = '<div class="ai-warn">برای ثبت حواله این موارد لازم است: <b>' + esc_(miss.join('، ')) + '</b></div>';
    }

    return (
      '<div class="ai-card">' +
        '<div class="ai-card-title">' + esc_(title || 'وضعیت فرم حواله خروجی') + '</div>' +
        '<div class="ai-kv-wrap">' + filledHtml + '</div>' +
        linesHtml +
        (emptyNames.length ? '<div class="ai-tiny" style="margin-top:6px">کادرهای خالی: ' + esc_(emptyNames.join('، ')) + '</div>' : '') +
        warnHtml +
        '<div class="ai-acts">' +
          '<button type="button" class="ai-btn" data-action="wb-goto-form">مشاهده فرم</button>' +
          (!hideSubmit && canSubmit ? '<button type="button" class="ai-btn ai-btn-primary" data-action="wb-confirm-save">تأیید و ثبت حواله</button>' : '') +
          (!showSubmit && st.empty.length ? '<button type="button" class="ai-btn ai-btn-gold" data-action="wb-dictate">ادامه با دیکتهٔ ساکت</button>' : '') +
          '<button type="button" class="ai-btn" data-action="wb-clear-form">پاک کردن فرم</button>' +
        '</div>' +
      '</div>'
    );
  }

  function flashEl_(el) {
    if (!el || !el.classList) return;
    try {
      el.classList.add('ai-dict-filled');
      if (ctx.ocrHighlight) el.classList.add('ocr-filled');
      setTimeout(function () { try { el.classList.remove('ai-dict-filled'); } catch (e) {} }, 1400);
      var r = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
      if (r && (r.bottom < 0 || r.top > window.innerHeight) && el.scrollIntoView) {
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    } catch (e) {}
  }
  function setFieldValue_(el, value) {
    if (!el) return false;
    el.value = value;
    try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
    try { el.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
    flashEl_(el);
    return true;
  }

  function applyWbFields_(fields) {
    var map = {
      no: 'wbNo',
      customer: 'wbCustomer',
      phone: 'wbPhone',
      city: 'wbCity',
      colleague: 'wbColleague',
      driverName: 'wbDriverName',
      driverPhone: 'wbDriverPhone',
      driverInfo: 'wbDriver',
      dateShamsi: 'wbDateShamsi',
      time: 'wbTime',
      reason: 'wbReason'
    };
    var changed = [];
    Object.keys(map).forEach(function (k) {
      if (!fields[k]) return;
      var el = document.getElementById(map[k]);
      if (!el) return;
      setFieldValue_(el, fields[k]);
      changed.push(k);
    });
    if (fields.dateShamsi) {
      try { if (typeof window.updateWbDateFromShamsi_ === 'function') window.updateWbDateFromShamsi_(); } catch (e) {}
      try { if (typeof window.updateWbDateLabel === 'function') window.updateWbDateLabel(); } catch (e) {}
    }
    if (fields.isBreak) {
      var brk = document.getElementById('wbBreak');
      if (brk) { brk.checked = true; changed.push('isBreak'); }
    }
    // تکمیل خودکار شماره مشتری از دفترچه تلفن در صورت خالی بودن تلفن
    var autoPhoneMsg = '';
    if (fields.customer && !fields.phone) {
      var phEl = document.getElementById('wbPhone');
      if (phEl && !phEl.value.trim()) {
        var found = Core.findPhoneByName(getState_(), fields.customer);
        if (found.length && found[0].score >= 75) {
          phEl.value = found[0].phone.display;
          autoPhoneMsg = 'شماره تماس مشتری از دفترچه تلفن پر شد: ' + found[0].phone.display;
        }
      }
    }
    return { changed: changed, autoPhoneMsg: autoPhoneMsg };
  }

  function addItemToWbForm_(item, qty, unit) {
    if (!item) return { ok: false, error: 'کالا معتبر نیست' };
    if (item.archived) return { ok: false, error: 'کالای «' + item.name + '» بایگانی شده است' };
    var rate = Number(item.m2PerCarton) || 0;
    if (!(rate > 0)) return { ok: false, error: 'برای «' + item.name + '» متراژ هر کارتن ثبت نشده است' };
    var u = unit || 'carton';
    var cartons = qty;
    if (u === 'm2') cartons = +(qty / rate).toFixed(4);
    else if (u === 'sheet') {
      var sm = typeof window.sheetM2 === 'function' ? window.sheetM2(item.size) : 0;
      if (!(sm > 0)) return { ok: false, error: 'سایز «' + item.name + '» برای تبدیل برگ نامعتبر است' };
      cartons = +((qty * sm) / rate).toFixed(4);
    }
    var reqM2 = cartons * rate;
    var avail = Number(item.stockM2) || 0;

    var wbItems = document.getElementById('wbItems');
    if (!wbItems) return { ok: false, error: 'فرم حواله در دسترس نیست' };
    if (typeof window.refreshItemList === 'function') window.refreshItemList();

    // استفاده مجدد از ردیف خالی موجود (تا سطر خالی اضافه ساخته نشود)
    var rows = Array.from(wbItems.querySelectorAll('.item-row'));
    var targetRow = rows.find(function (r) {
      var s = (r.querySelector('.wb-item-select') || {}).value || '';
      var q = (r.querySelector('.wb-item-cartons') || {}).value || '';
      return !s.trim() && !q.trim();
    });
    if (!targetRow) {
      if (typeof window.addWaybillItemRow === 'function') {
        window.addWaybillItemRow(item.id, String(qty));
        rows = Array.from(wbItems.querySelectorAll('.item-row'));
        targetRow = rows[rows.length - 1];
      }
    } else {
      var lbl = typeof window.itemLabel === 'function' ? window.itemLabel(item) : (item.code || '');
      var selInp = targetRow.querySelector('.wb-item-select');
      var qtyInp = targetRow.querySelector('.wb-item-cartons');
      if (selInp) selInp.value = lbl;
      if (qtyInp) qtyInp.value = String(qty);
    }
    if (targetRow) {
      var unitSel = targetRow.querySelector('.wb-unit');
      if (unitSel) unitSel.value = u;
      targetRow.querySelectorAll('.wb-unit-chip').forEach(function (chip) {
        chip.classList.toggle('active', chip.getAttribute('data-u') === u);
      });
    }
    if (typeof window.updateWbTotals === 'function') window.updateWbTotals();

    return {
      ok: true,
      cartons: cartons,
      reqM2: reqM2,
      availM2: avail,
      overStock: reqM2 > avail + 0.0001
    };
  }

  function clearWbForm_() {
    ['wbNo', 'wbCustomer', 'wbPhone', 'wbCity', 'wbColleague', 'wbDriverName', 'wbDriverPhone', 'wbDriver', 'wbReason', 'wbTime'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.value = '';
    });
    var brk = document.getElementById('wbBreak');
    if (brk) brk.checked = false;
    var wbItems = document.getElementById('wbItems');
    if (wbItems) {
      wbItems.innerHTML = '';
      if (typeof window.addWaybillItemRow === 'function') window.addWaybillItemRow();
    }
    if (typeof window.updateWbTotals === 'function') window.updateWbTotals();
  }

  function processLinesForWb_(lines, opts) {
    var dictation = Boolean(opts && opts.dictation);
    var st = getState_();
    var addedHtml = [];
    var choiceHtml = [];
    var errHtml = [];
    var notes = [];

    lines.forEach(function (ln) {
      var found = Core.findItems(st.items || [], ln.query, { inStockOnly: true });
      if (!found.matches.length) {
        // چک کن آیا بدون موجودی وجود دارد تا پیام دقیق‌تر بدهیم
        var any = Core.findItems(st.items || [], ln.query, { inStockOnly: false });
        if (any.matches.length) {
          var first = any.matches[0].item;
          if (dictation) {
            // سؤال نمی‌پرسیم: بهترین حدس را می‌گذاریم و در خلاصهٔ پایانی می‌گوییم
            var rAny = addItemToWbForm_(first, ln.qty, ln.unit);
            if (rAny.ok) notes.push('کالای «' + ln.query + '» موجودی کافی نداشت؛ بهترین حدس «' + first.name + '» در فرم گذاشته شد، قبل از ثبت چک کن.');
            else notes.push('کالای «' + ln.query + '» اضافه نشد: ' + rAny.error);
          } else {
            errHtml.push('<div class="ai-warn">کالای <b>' + esc_(first.name) + '</b> پیدا شد ولی موجودی فعلی آن <b>' + esc_(num_(first.stockM2 || 0)) + ' متر</b>' + (first.archived ? ' (بایگانی)' : '') + ' است.</div>');
          }
        } else if (dictation) {
          notes.push('کالایی مطابق «' + ln.query + '» پیدا نشد؛ ردیفش خالی ماند.');
        } else {
          errHtml.push('<div class="ai-warn">کالایی مطابق «<b>' + esc_(ln.query) + '</b>» پیدا نشد.</div>');
        }
        return;
      }

      var top = found.matches[0];
      var second = found.matches[1];
      // رفع ابهام اگر دو کالا با امتیاز نزدیک وجود دارد (مثلاً دو درجه متفاوت وقتی کاربر درجه را نگفته)
      var ambiguous = second && (top.score - second.score) < 30;
      if (ambiguous && dictation) {
        notes.push('کالای «' + ln.query + '» مبهم بود؛ بهترین حدس «' + top.item.name + (top.item.grade ? ' درجه ' + gradeLbl_(top.item.grade) : '') + '» گذاشته شد، قبل از ثبت چک کن.');
      } else if (ambiguous) {
        var cid = 'ch_' + (++ctx.seq);
        ctx.pendingChoices[cid] = { qty: ln.qty, unit: ln.unit };
        var opts = found.matches.slice(0, 6).map(function (m) {
          var it = m.item;
          var g = gradeLbl_(it.grade);
          return (
            '<button type="button" class="ai-btn ai-btn-choice" data-action="wb-pick-item" data-cid="' + esc_(cid) + '" data-id="' + esc_(it.id) + '">' +
              '<b>' + esc_(it.name) + '</b>' +
              (g ? ' · درجه ' + esc_(g) : '') +
              (it.size ? ' · ' + esc_(it.size) : '') +
              ' · موجودی: ' + esc_(num_(it.stockM2)) + ' متر' +
            '</button>'
          );
        }).join('');
        choiceHtml.push(
          '<div class="ai-card">' +
            '<div class="ai-card-title">کدام کالا برای ' + esc_(num_(ln.qty)) + ' ' + esc_(unitFa_(ln.unit)) + ' «' + esc_(ln.query) + '» اضافه شود؟</div>' +
            '<div class="ai-choice-list">' + opts + '</div>' +
          '</div>'
        );
        return;
      }

      var r = addItemToWbForm_(top.item, ln.qty, ln.unit);
      if (!r.ok) {
        if (dictation) notes.push('کالای «' + ln.query + '» اضافه نشد: ' + r.error);
        else errHtml.push('<div class="ai-warn">' + esc_(r.error) + '</div>');
      } else {
        if (dictation && r.overStock) notes.push('مقدار «' + top.item.name + '» از موجودی بیشتر است؛ قبل از ثبت چک کن.');
        var g2 = gradeLbl_(top.item.grade);
        addedHtml.push(
          '<div class="ai-ok">✓ <b>' + esc_(num_(ln.qty)) + ' ' + esc_(unitFa_(ln.unit)) + '</b> از «' +
          esc_(top.item.name) + (g2 ? ' — درجه ' + esc_(g2) : '') + '» اضافه شد (' + esc_(num_(r.reqM2)) + ' متر).' +
          (r.overStock ? ' <span class="ai-badge ai-badge-err">بیش از موجودی! موجود: ' + esc_(num_(r.availM2)) + ' متر</span>' : '') +
          '</div>'
        );
      }
    });

    return { addedHtml: addedHtml, choiceHtml: choiceHtml, errHtml: errHtml, notes: notes };
  }

  // ---- کار با فرم حواله ورودی (دیکته) ----
  function readIncFormStatus_() {
    var get = function (id) { var el = document.getElementById(id); return el ? String(el.value || '').trim() : ''; };
    var rows = Array.from(document.querySelectorAll('#inItems .item-row'));
    var lines = [];
    rows.forEach(function (r) {
      var sel = r.querySelector('.in-item-select');
      var code = (r.querySelector('.in-new-code') || {}).value || '';
      var name = (r.querySelector('.in-new-name') || {}).value || '';
      var cartons = parseFloat(Core.toEnDigits((r.querySelector('.in-cartons') || {}).value || '')) || 0;
      var m2c = parseFloat(Core.toEnDigits((r.querySelector('.in-m2c') || {}).value || '')) || 0;
      if ((sel && sel.value) || code.trim() || name.trim()) {
        lines.push({ code: code.trim(), name: name.trim(), cartons: cartons, m2: cartons * m2c, m2PerCarton: m2c });
      }
    });
    var defs = [
      { key: 'no', label: 'شماره رسید', val: get('inNo') },
      { key: 'supplier', label: 'شرکت / تأمین‌کننده', val: get('inSupplier') },
      { key: 'driver', label: 'راننده و ماشین', val: get('inDriver') },
      { key: 'notes', label: 'توضیح', val: get('inNotes') }
    ];
    return {
      defs: defs,
      filled: defs.filter(function (d) { return !!d.val; }),
      empty: defs.filter(function (d) { return !d.val; }),
      lines: lines,
      totalCartons: lines.reduce(function (s, l) { return s + l.cartons; }, 0),
      totalM2: lines.reduce(function (s, l) { return s + l.m2; }, 0)
    };
  }

  function incStatusCardHtml_(title, showSubmit) {
    var st = readIncFormStatus_();
    var filledHtml = st.filled.length
      ? st.filled.map(function (d) { return '<span class="ai-kv"><b>' + esc_(d.label) + ':</b> ' + esc_(d.val) + '</span>'; }).join('')
      : '<span class="ai-muted">هنوز کادری پر نشده است.</span>';
    var linesHtml = st.lines.length
      ? '<div class="ai-wb-lines">' + st.lines.map(function (l) {
          return '<div>• ' + esc_(l.name || l.code || 'کالا') + (l.code && l.name ? ' (' + esc_(l.code) + ')' : '') +
            ': <b>' + esc_(num_(l.cartons)) + ' کارتن</b>' + (l.m2 > 0 ? (' — ' + esc_(num_(l.m2)) + ' متر') : ' — متراژ هر کارتن خالی است') + '</div>';
        }).join('') +
        '<div class="ai-tiny" style="margin-top:4px">جمع کل: <b>' + esc_(ctn_(st.totalCartons)) + ' کارتن</b> · <b>' + esc_(num_(st.totalM2)) + ' متر مربع</b></div></div>'
      : '<div class="ai-muted" style="margin-top:4px">ردیف کالا: هنوز کالایی اضافه نشده است.</div>';
    var canSubmit = st.lines.length > 0 && st.lines.every(function (l) { return l.cartons > 0 && l.m2PerCarton > 0 && (l.code || l.name); });
    return (
      '<div class="ai-card">' +
        '<div class="ai-card-title">' + esc_(title || 'وضعیت فرم حواله ورودی') + '</div>' +
        '<div class="ai-kv-wrap">' + filledHtml + '</div>' +
        linesHtml +
        (st.empty.length ? '<div class="ai-tiny" style="margin-top:6px">کادرهای خالی: ' + esc_(st.empty.map(function (d) { return d.label; }).join('، ')) + '</div>' : '') +
        '<div class="ai-acts">' +
          '<button type="button" class="ai-btn" data-action="inc-goto-form">مشاهده فرم</button>' +
          (showSubmit && canSubmit ? '<button type="button" class="ai-btn ai-btn-primary" data-action="inc-confirm-save">تأیید و ثبت حواله ورودی</button>' : '') +
        '</div>' +
      '</div>'
    );
  }

  function applyIncFields_(fields) {
    var map = { no: 'inNo', supplier: 'inSupplier', driver: 'inDriver', notes: 'inNotes' };
    var changed = [];
    Object.keys(map).forEach(function (k) {
      if (!fields[k]) return;
      var el = document.getElementById(map[k]);
      if (el && setFieldValue_(el, fields[k])) changed.push(k);
    });
    if (fields.dateShamsi && typeof window.jalaliToIso_ === 'function') {
      var iso = window.jalaliToIso_(fields.dateShamsi);
      var dEl = document.getElementById('inDate');
      if (iso && dEl && setFieldValue_(dEl, iso)) {
        changed.push('dateShamsi');
        if (typeof window.updateInDateLabel === 'function') window.updateInDateLabel();
      }
    }
    return { changed: changed };
  }

  function clearIncForm_() {
    ['inNo', 'inSupplier', 'inDriver', 'inNotes'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.value = '';
    });
    var box = document.getElementById('inItems');
    if (box) {
      box.innerHTML = '';
      if (typeof window.addIncomingItemRow === 'function') window.addIncomingItemRow();
    }
  }

  function addItemToIncForm_(item, qty, unit, rawQuery, lineData) {
    var box = document.getElementById('inItems');
    if (!box) return { ok: false, error: 'فرم حواله ورودی در دسترس نیست' };
    var rows = Array.from(box.querySelectorAll('.item-row'));
    var row = rows.find(function (r) {
      var sel = r.querySelector('.in-item-select');
      var code = (r.querySelector('.in-new-code') || {}).value || '';
      var name = (r.querySelector('.in-new-name') || {}).value || '';
      return !(sel && sel.value) && !code.trim() && !name.trim();
    });
    if (!row) {
      if (typeof window.addIncomingItemRow === 'function') window.addIncomingItemRow();
      rows = Array.from(box.querySelectorAll('.item-row'));
      row = rows[rows.length - 1];
    }
    if (!row) return { ok: false, error: 'ردیف کالای ورودی ساخته نشد' };
    var cartons = qty;
    if (item) {
      var rate = Number(item.m2PerCarton) || 0;
      if (unit === 'm2' && rate > 0) cartons = +(qty / rate).toFixed(4);
      else if (unit === 'sheet' && rate > 0 && typeof window.sheetM2 === 'function') {
        var sm = window.sheetM2(item.size);
        if (sm > 0) cartons = +((qty * sm) / rate).toFixed(4);
      }
      var set = function (sel, v) { var el = row.querySelector(sel); if (el && v !== '' && v != null) setFieldValue_(el, String(v)); };
      set('.in-item-select', item.id);
      set('.in-new-code', item.code || '');
      set('.in-new-name', item.name || '');
      set('.in-new-size', item.size || '');
      set('.in-grade', item.grade || '');
      set('.in-m2c', rate > 0 ? rate : '');
      set('.in-cpp', item.cartonsPerPallet || '');
      set('.in-weight', item.weightPerCarton || '');
      set('.in-value', item.valuePerM2 || '');
      set('.in-location', item.location || item.place || '');
      set('.in-description', item.brand || item.description || '');
    } else {
      var q = String(rawQuery || '').trim();
      var codeEl = row.querySelector('.in-new-code');
      var nameEl = row.querySelector('.in-new-name');
      if (lineData && (lineData.code || lineData.name)) {
        if (codeEl && lineData.code) setFieldValue_(codeEl, lineData.code);
        if (nameEl && lineData.name) setFieldValue_(nameEl, lineData.name);
        if (!lineData.name && nameEl && q && q !== lineData.code) setFieldValue_(nameEl, q);
      } else {
        var codeLike = /^[A-Za-z0-9\-_/]+$/.test(Core.toEnDigits(q));
        var target = row.querySelector(codeLike ? '.in-new-code' : '.in-new-name');
        if (target) setFieldValue_(target, q);
      }
    }
    var cEl = row.querySelector('.in-cartons');
    if (cEl) setFieldValue_(cEl, String(cartons));
    flashEl_(row);
    return { ok: true, cartons: cartons };
  }

  function processLinesForInc_(lines) {
    var st = getState_();
    var notes = [];
    (lines || []).forEach(function (ln) {
      var found = Core.findItems(st.items || [], ln.query, { includeArchived: false });
      if (!found.matches.length) {
        var r0 = addItemToIncForm_(null, ln.qty, ln.unit, ln.query, ln);
        notes.push(r0.ok
          ? 'کالای «' + ln.query + '» در موجودی پیدا نشد؛ به‌عنوان کالای تازه در فرم گذاشته شد و متراژ هر کارتنش خالی است.'
          : 'کالای «' + ln.query + '» اضافه نشد: ' + r0.error);
        return;
      }
      var top = found.matches[0];
      var second = found.matches[1];
      if (second && (top.score - second.score) < 30) {
        notes.push('کالای «' + ln.query + '» مبهم بود؛ بهترین حدس «' + top.item.name + (top.item.grade ? ' درجه ' + gradeLbl_(top.item.grade) : '') + '» گذاشته شد، قبل از ثبت چک کن.');
      }
      var r = addItemToIncForm_(top.item, ln.qty, ln.unit, ln.query, ln);
      if (!r.ok) notes.push('کالای «' + ln.query + '» اضافه نشد: ' + r.error);
    });
    return { notes: notes };
  }

  // ---- باز کردن بارگیری با امکان پیش‌پر کردن تعداد ----
  function openLoadingForWb_(wb, prefillLines) {
    if (!wb) return;
    if (typeof window.switchTab === 'function') window.switchTab('loading');
    dock_();
    if (typeof window.openLoadModal === 'function') window.openLoadModal(wb.id);
    else if (typeof window.openTripModal === 'function') window.openTripModal(wb.id);

    if (prefillLines && prefillLines.length) {
      var st = getState_();
      var byId = Object.create(null);
      (st.items || []).forEach(function (i) { if (i && i.id) byId[i.id] = i; });
      var wbItemsList = (wb.items || []).map(function (l, idx) {
        var it = byId[l.itemId] || { id: l.itemId, name: l.name, size: l.size, m2PerCarton: l.m2PerCarton };
        return Object.assign({ _wbIdx: idx, _line: l }, it);
      });
      var filledAny = false;
      prefillLines.forEach(function (pl) {
        var res = Core.findItems(wbItemsList, pl.query, { includeArchived: true });
        if (!res.matches.length) return;
        var matched = res.matches[0].item;
        var idx = matched._wbIdx;
        var rowEl = document.querySelector('.tp-line[data-li="' + idx + '"]');
        if (!rowEl) return;
        var qtyEl = rowEl.querySelector('.tp-qty');
        if (!qtyEl) return;
        var max = parseFloat(qtyEl.getAttribute('max')) || 0;
        var rate = Number(matched._line.m2PerCarton || matched.m2PerCarton) || 0;
        var cVal = pl.qty;
        if (pl.unit === 'm2' && rate > 0) cVal = +(pl.qty / rate).toFixed(4);
        else if (pl.unit === 'sheet' && rate > 0 && typeof window.sheetM2 === 'function') {
          var sm = window.sheetM2(matched.size);
          if (sm > 0) cVal = +((pl.qty * sm) / rate).toFixed(4);
        }
        var clamped = max > 0 ? Math.min(cVal, max) : cVal;
        qtyEl.value = String(clamped);
        filledAny = true;
      });
      if (filledAny) toast_('تعداد در فرم بارگیری پیش‌پر شد؛ تیک تطبیق، راننده و امضا را تأیید کنید');
    }
  }

  // ---- حل مخاطب / شماره برای ارسال ----
  function resolveRecipient_(rcpt, fallbackPhone, fallbackLabel) {
    var st = getState_();
    if (rcpt && rcpt.phone) {
      return { phone: rcpt.phone, candidates: [], label: rcpt.name || rcpt.phone.display };
    }
    if (rcpt && rcpt.name) {
      var hits = Core.findPhoneByName(st, rcpt.name);
      if (hits.length === 1) return { phone: hits[0].phone, candidates: hits, label: hits[0].name + ' (' + hits[0].role + ')' };
      if (hits.length > 1) return { phone: hits[0].phone, candidates: hits, label: hits[0].name };
    }
    if (fallbackPhone) {
      var np = Core.normalizeIranPhone(fallbackPhone);
      if (np) return { phone: np, candidates: [], label: fallbackLabel || np.display };
    }
    if (fallbackLabel) {
      var fbHits = Core.findPhoneByName(st, fallbackLabel);
      if (fbHits.length) return { phone: fbHits[0].phone, candidates: fbHits, label: fbHits[0].name };
    }
    return { phone: null, candidates: [], label: (rcpt && rcpt.name) || fallbackLabel || '' };
  }


  // ---- چیپ‌های هوشمند بر اساس بخش فعلی برنامه ----
  var TAB_CHIPS = {
    inventory: [['کم‌موجودها', 'کم موجودها'], ['خلاصه امروز', 'خلاصه امروز'], ['گزارش روزانه', 'گزارش روزانه'], ['حواله خروجی جدید', 'حواله خروجی جدید بیار']],
    newwaybill: [['حواله خروجی جدید', 'حواله خروجی جدید بیار'], ['کادرهای خالی', 'کادرهای خالی'], ['بررسی و ثبت', 'ثبت کن'], ['راهنما', 'راهنما']],
    loading: [['بارگیری مانده', 'بارگیری مانده'], ['حواله‌های خروجی', 'لیست حواله ها'], ['حواله خروجی جدید', 'حواله خروجی جدید بیار']],
    waybills: [['حواله‌های خروجی', 'لیست حواله ها'], ['حواله‌های ورودی', 'رسیدهای ورودی'], ['بارگیری مانده', 'بارگیری مانده'], ['حواله خروجی جدید', 'حواله خروجی جدید بیار']],
    daily: [['گزارش روزانه', 'گزارش روزانه'], ['خلاصه امروز', 'خلاصه امروز'], ['کم‌موجودها', 'کم موجودها']]
  };
  var SECTION_CHIPS = [
    ['موجودی','برو به موجودی'],['حواله ورودی','برو به حواله ورودی'],['حواله خروجی','برو به فرم حواله خروجی'],
    ['بارگیری','برو به بارگیری'],['فهرست حواله‌ها','برو به فهرست حواله ها'],['کارتکس','برو به کارتکس'],
    ['گزارش روزانه','برو به گزارش روزانه'],['دفتر حساب','برو به دفتر حساب'],['مغایرت','برو به مغایرت'],
    ['صندوق','برو به صندوق'],['ساعت کار','برو به ساعت کار'],['دفترچه تلفن','برو به دفترچه تلفن'],
    ['وارد کردن حواله','برو به وارد کردن حواله'],['طرح‌های انتخابی','برو به طرح های انتخابی'],
    ['مشخصات سایزها','برو به مشخصات سایزها'],['گزارش ماهانه','برو به گزارش ماهانه'],
    ['نقشه و جایگاه','برو به نقشه انبار'],['جایگاه‌های خالی','جایگاه های خالی کدومان'],
    ['برگشتی','برو به برگشتی'],['گزارش شکستگی','برو به گزارش شکستگی'],['تنظیمات','برو به تنظیمات'],
    ['کالای دستی','برو به افزودن کالای دستی'],['فایل Base','برو به ورود فایل Base'],['راهنمای جایگاه','برو به راهنمای جایگاه'],
    ['پشتیبان','برو به پشتیبان'],['سلامت داده','سلامت داده چطوره'],['قفل و امنیت','برو به قفل و امنیت'],
    ['اتصال ابری','برو به اتصال ابری'],['فونت','برو به فونت برنامه'],
    ['اسکنر','اسکنر رو باز کن'],['گردش موجودی','برو به گردش موجودی'],['بیشتر','برو به بیشتر']
  ];
  var DEFAULT_CHIPS = [['خلاصه امروز', 'خلاصه امروز'], ['کم‌موجودها', 'کم موجودها'], ['بارگیری مانده', 'بارگیری مانده'], ['حواله خروجی جدید', 'حواله خروجی جدید بیار'], ['حواله‌های خروجی', 'لیست حواله ها'], ['حواله‌های ورودی', 'رسیدهای ورودی'], ['گزارش روزانه', 'گزارش روزانه'], ['راهنما', 'راهنما']];

  function currentTab_() {
    var el = document.querySelector('.tab-content.active');
    return el && el.id ? el.id.replace(/^tab-/, '') : '';
  }
  function refreshChips_(force) {
    var box = document.getElementById('aiChips');
    if (!box) return;
    var tab = currentTab_();
    if (!force && ctx.chipsTab === tab) return;
    ctx.chipsTab = tab;
    var list = (TAB_CHIPS[tab] || DEFAULT_CHIPS).concat(SECTION_CHIPS);
    box.innerHTML = list.map(function (c) {
      return '<button type="button" class="ai-chip" data-cmd="' + esc_(c[1]) + '">' + esc_(c[0]) + '</button>';
    }).join('');
  }

  // ---- حالت «حواله جدید» یکی‌یکی (ویزارد) ----
  var WIZ_STEPS = [
    { key: 'no', label: 'شماره حواله', id: 'wbNo', req: true, digits: true, ph: 'شماره حواله...' },
    { key: 'customer', label: 'نام مشتری', id: 'wbCustomer', req: true, ph: 'نام مشتری...' },
    { key: 'phone', label: 'تلفن مشتری', id: 'wbPhone', digits: true, ph: 'تلفن مشتری (یا «رد»)...' },
    { key: 'city', label: 'شهر مقصد', id: 'wbCity', ph: 'شهر مقصد...' },
    { key: 'colleague', label: 'همکار', id: 'wbColleague', ph: 'نام همکار...' },
    { key: 'driverName', label: 'نام راننده', id: 'wbDriverName', ph: 'نام راننده...' },
    { key: 'driverPhone', label: 'تلفن راننده', id: 'wbDriverPhone', digits: true, ph: 'تلفن راننده...' },
    { key: 'driverInfo', label: 'ماشین / پلاک', id: 'wbDriver', ph: 'نوع ماشین و پلاک...' },
    { key: 'items', label: 'کالاها', special: true, ph: 'مثلاً: ۲۰ کارتن آبادیس درجه ۱' }
  ];

  function wizIdx_(key) {
    for (var i = 0; i < WIZ_STEPS.length; i++) if (WIZ_STEPS[i].key === key) return i;
    return -1;
  }
  function wizVal_(step) {
    var el = document.getElementById(step.id);
    return el ? String(el.value || '').trim() : '';
  }
  function wizPast_() {
    var list = ((getState_().waybills) || []).map(function (w, i) { return { w: w, i: i }; })
      .filter(function (x) { return x.w && x.w.kind !== 'return'; });
    list.sort(function (a, b) {
      var da = String(a.w.date || ''), db = String(b.w.date || '');
      if (da !== db) return da < db ? 1 : -1;
      var ta = String(a.w.time || ''), tb = String(b.w.time || '');
      if (ta !== tb) return ta < tb ? 1 : -1;
      return b.i - a.i;
    });
    return list.map(function (x) { return x.w; });
  }
  function wizDistinct_(arr, limit) {
    var seen = Object.create(null), out = [];
    arr.forEach(function (v) {
      v = String(v == null ? '' : v).trim();
      if (!v || seen[v]) return;
      seen[v] = 1; out.push(v);
    });
    return out.slice(0, limit || 6);
  }
  function wizSuggest_(step) {
    var past = wizPast_();
    var key = step.key;
    if (key === 'no') {
      var max = 0;
      past.forEach(function (w) {
        var n = String(Core.toEnDigits(String(w.no || '')));
        if (/^\d+$/.test(n)) max = Math.max(max, parseInt(n, 10));
      });
      return max > 0 ? [String(max + 1)] : [];
    }
    if (key === 'customer') return wizDistinct_(past.map(function (w) { return w.customer; }));
    if (key === 'city') {
      var cust = wizVal_(WIZ_STEPS[1]);
      var same = cust ? past.filter(function (w) { return w.customer === cust; }) : [];
      return wizDistinct_(same.map(function (w) { return w.city; }).concat(past.map(function (w) { return w.city; })));
    }
    if (key === 'colleague') {
      var last = '';
      try { last = localStorage.getItem('lastColleague') || ''; } catch (e) {}
      return wizDistinct_([last].concat(past.map(function (w) { return w.colleague; })));
    }
    if (key === 'driverName') {
      var book = (getState_().book && getState_().book.drivers) || {};
      return wizDistinct_(past.map(function (w) { return w.driverName; }).concat(Object.keys(book)));
    }
    if (key === 'driverInfo') {
      var dn = wizVal_(WIZ_STEPS[5]);
      var sameD = dn ? past.filter(function (w) { return w.driverName === dn; }) : [];
      return wizDistinct_(sameD.map(function (w) { return w.driverInfo; }).concat(past.map(function (w) { return w.driverInfo; })));
    }
    return [];
  }

  function wizFocusField_(step) {
    try {
      document.querySelectorAll('.ai-wiz-focus').forEach(function (n) { n.classList.remove('ai-wiz-focus'); });
      if (step.special) return;
      var el = document.getElementById(step.id);
      if (!el) return;
      el.classList.add('ai-wiz-focus');
      if (el.scrollIntoView) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
    } catch (e) {}
  }
  function wizSetPh_(ph) {
    var inp = document.getElementById('aiInput');
    if (!inp) return;
    if (ctx.defaultPh == null) ctx.defaultPh = inp.getAttribute('placeholder') || '';
    inp.setAttribute('placeholder', ph == null ? ctx.defaultPh : ph);
  }
  function wizEnd_() {
    ctx.wiz = null;
    wizSetPh_(null);
    try { document.querySelectorAll('.ai-wiz-focus').forEach(function (n) { n.classList.remove('ai-wiz-focus'); }); } catch (e) {}
  }

  // کارت پرسش یک قدم
  function wizCardHtml_(i, note) {
    var step = WIZ_STEPS[i];
    var total = WIZ_STEPS.length;
    var pct = Math.round(((i + 1) / total) * 100);
    var html = '<div class="ai-wiz">' + (note || '') +
      '<div class="ai-wiz-top"><span class="ai-wiz-step">قدم ' + esc_(num_(i + 1, 0)) + ' از ' + esc_(num_(total, 0)) + '</span>' +
      '<span class="ai-wiz-bar"><i style="width:' + pct + '%"></i></span></div>';
    if (step.special) {
      var stt = readWbFormStatus_();
      html += '<div class="ai-wiz-q">کالاها را بگویید</div>' +
        '<div class="ai-wiz-hint">مثلاً «' + esc_(num_(20, 0)) + ' کارتن آبادیس درجه ' + esc_(num_(1, 0)) + '». هر چند ردیف بخواهید پشت‌سرهم بفرستید.' +
        (stt.lines.length ? ' (تاکنون ' + esc_(num_(stt.lines.length, 0)) + ' ردیف اضافه شده)' : '') + '</div>' +
        '<div class="ai-acts">' +
          '<button type="button" class="ai-btn ai-btn-primary" data-action="wiz-review">✓ بررسی و ثبت</button>' +
          (i > 0 ? '<button type="button" class="ai-btn" data-action="wiz-back">→ قبلی</button>' : '') +
          '<button type="button" class="ai-btn" data-action="wiz-exit">✕ پایان</button>' +
        '</div></div>';
      return html;
    }
    var cur = wizVal_(step);
    html += '<div class="ai-wiz-q">' + esc_(step.label) + (step.req ? ' <em>*</em>' : '') + '</div>';
    if (cur) html += '<div class="ai-wiz-hint">مقدار فعلی: <b>' + esc_(cur) + '</b> — برای تغییر، مقدار جدید را بنویسید.</div>';
    var sug = wizSuggest_(step);
    if (sug.length) {
      html += '<div class="ai-wiz-sug">' + sug.map(function (v) {
        var lbl = step.key === 'no' ? ('شمارهٔ بعدی: ' + v) : v;
        return '<button type="button" class="ai-chip ai-chip-sug" data-action="wiz-pick" data-key="' + esc_(step.key) + '" data-val="' + esc_(v) + '">' + esc_(lbl) + '</button>';
      }).join('') + '</div>';
    }
    html += '<div class="ai-acts">' +
      (cur ? '<button type="button" class="ai-btn ai-btn-primary" data-action="wiz-skip">همین بماند ←</button>' : '') +
      (!step.req && !cur ? '<button type="button" class="ai-btn" data-action="wiz-skip">رد شدن ⏭</button>' : '') +
      (i > 0 ? '<button type="button" class="ai-btn" data-action="wiz-back">→ قبلی</button>' : '') +
      '<button type="button" class="ai-btn" data-action="wiz-exit">✕ پایان</button>' +
    '</div></div>';
    return html;
  }

  // نمایش قدم i؛ اگر skipFilled باشد کادرهای پُر رد می‌شوند
  function wizShow_(i, note, skipFilled) {
    if (i >= WIZ_STEPS.length) i = WIZ_STEPS.length - 1;
    if (skipFilled) {
      while (i < WIZ_STEPS.length - 1 && !WIZ_STEPS[i].special && wizVal_(WIZ_STEPS[i])) i++;
    }
    ctx.wiz = { active: true, idx: i };
    var step = WIZ_STEPS[i];
    wizSetPh_(step.ph);
    wizFocusField_(step);
    appendBot_(wizCardHtml_(i, note));
    var inp = document.getElementById('aiInput');
    if (inp && !isNarrow_()) { try { inp.focus(); } catch (e) {} }
  }

  function wizStart_(fresh) {
    if (typeof window.switchTab === 'function') window.switchTab('newwaybill');
    setMode_('waybill');
    if (fresh) clearWbForm_();
    var stt = readWbFormStatus_();
    var intro = '<div class="ai-lead">باشه، حواله جدید را <b>یکی‌یکی</b> پر می‌کنیم. فقط جواب بدهید یا یکی از پیشنهادها را بزنید.</div>';
    var userFilled = stt.filled.filter(function (d) { return d.key !== 'dateShamsi'; });
    if (userFilled.length || stt.lines.length) {
      intro += '<div class="ai-tiny">فرم از قبل چند کادر پُر دارد و پُرها رد می‌شوند. ' +
        '<button type="button" class="ai-link-btn" data-action="wiz-fresh">پاک کردن فرم و شروع از صفر</button></div>';
    }
    wizShow_(0, intro, true);
  }

  // ثبت مقدار یک قدم در فرم و ساخت پیام تأیید
  function wizApplyValue_(step, raw) {
    var v = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim();
    if (!v) return { ok: false, html: '' };
    if (step.digits) v = Core.toEnDigits(v);
    var f = {};
    f[step.key] = v;
    var applied = applyWbFields_(f);
    var extra = '';
    if (step.key === 'no') {
      var dup = wizPast_().some(function (w) { return String(w.no) === v; });
      if (dup) extra += '<div class="ai-warn">⚠ حواله‌ای با شمارهٔ <b>' + esc_(v) + '</b> قبلاً ثبت شده است.</div>';
    }
    if (step.key === 'customer') {
      var phEl = document.getElementById('wbPhone');
      if (phEl && !phEl.value.trim()) {
        var prev = wizPast_().filter(function (w) { return w.customer === v && w.phone; })[0];
        if (prev) { phEl.value = prev.phone; applied.autoPhoneMsg = 'تلفن مشتری از حواله قبلی پر شد: ' + prev.phone; }
      }
    }
    if (step.key === 'driverName') {
      var phD = document.getElementById('wbDriverPhone');
      var carEl = document.getElementById('wbDriver');
      var book = (getState_().book && getState_().book.drivers) || {};
      var msgs = [];
      if (phD && !phD.value.trim() && book[v] && book[v].phone) { phD.value = book[v].phone; msgs.push('تلفن راننده'); }
      var prevD = wizPast_().filter(function (w) { return w.driverName === v; })[0];
      if (prevD && phD && !phD.value.trim() && prevD.driverPhone) { phD.value = prevD.driverPhone; msgs.push('تلفن راننده'); }
      if (prevD && carEl && !carEl.value.trim() && prevD.driverInfo) { carEl.value = prevD.driverInfo; msgs.push('ماشین/پلاک'); }
      if (msgs.length) applied.autoPhoneMsg = 'از سابقهٔ راننده پر شد: ' + wizDistinct_(msgs).join('، ');
    }
    var html = '<div class="ai-ok">✓ ' + esc_(step.label) + ': <b>' + esc_(v) + '</b></div>' + extra +
      (applied.autoPhoneMsg ? '<div class="ai-tiny">' + esc_(applied.autoPhoneMsg) + '</div>' : '');
    return { ok: true, html: html };
  }

  // ورودی متنی/صوتی در حین ویزارد؛ true یعنی مصرف شد
  function wizHandleText_(clean) {
    if (!ctx.wiz || !ctx.wiz.active) return false;
    var step = WIZ_STEPS[ctx.wiz.idx];
    if (!step || step.special) return false; // قدم کالا: مسیر عادی تحلیل دستور
    var t = String(clean).replace(/\s+/g, ' ').trim();
    if (/^حواله\s+جدید/.test(t)) return false;
    if (/^(?:لغو|خروج|انصراف|پایان|بسه|تمام\s+شد)$/.test(t)) { wizExit_(); return true; }
    if (/^(?:قبلی|برگشت|عقب)$/.test(t)) { wizBack_(); return true; }
    if (/^(?:رد|رد\s+شو|بعدی|ندارم|ندارد|نه|-|—)$/.test(t)) { wizSkip_(); return true; }
    wizSubmit_(ctx.wiz.idx, t);
    return true;
  }
  function wizSubmit_(i, raw) {
    var step = WIZ_STEPS[i];
    var r = wizApplyValue_(step, raw);
    if (!r.ok) { appendBot_('<div class="ai-warn">مقدار خالی است؛ دوباره بنویسید.</div>'); return; }
    wizShow_(i + 1, r.html, true);
  }
  function wizSkip_() {
    if (!ctx.wiz) return;
    var i = ctx.wiz.idx, step = WIZ_STEPS[i];
    if (step.req && !wizVal_(step)) {
      appendBot_('<div class="ai-warn">«' + esc_(step.label) + '» الزامی است؛ لطفاً مقدارش را بنویسید.</div>');
      return;
    }
    wizShow_(i + 1, '', true);
  }
  function wizBack_() {
    if (!ctx.wiz) return;
    wizShow_(Math.max(0, ctx.wiz.idx - 1), '', false);
  }
  function wizExit_() {
    wizEnd_();
    appendBot_('<div class="ai-note">از حالت یکی‌یکی خارج شدید. اطلاعات فرم باقی ماند؛ هر وقت خواستید «حواله جدید» را بزنید.</div>' + wbStatusCardHtml_('وضعیت فرم حواله خروجی', false));
  }
  function wizReview_() {
    wizEnd_();
    appendBot_('<div class="ai-note">همه‌چیز را یک‌بار بررسی کنید؛ ثبت فقط با دکمهٔ تأیید انجام می‌شود:</div>' + wbStatusCardHtml_('بررسی نهایی حواله خروجی', true));
  }
  // بعد از اضافه شدن کالا در قدم «کالاها»
  function wizItemsFollow_() {
    if (!ctx.wiz || !ctx.wiz.active) return;
    var step = WIZ_STEPS[ctx.wiz.idx];
    if (!step || !step.special) return;
    appendBot_(
      '<div class="ai-wiz"><div class="ai-wiz-q">کالای دیگری هم هست؟</div>' +
      '<div class="ai-wiz-hint">بگویید «۱۰ کارتن …» یا اگر تمام شد، بررسی و ثبت را بزنید.</div>' +
      '<div class="ai-acts"><button type="button" class="ai-btn ai-btn-primary" data-action="wiz-review">✓ بررسی و ثبت</button>' +
      '<button type="button" class="ai-btn" data-action="wiz-exit">✕ پایان</button></div></div>'
    );
  }


  // ---- دیکتهٔ ساکت و قدم‌به‌قدم حواله (خروجی/ورودی) ----
  // MOBO وسط دیکته حرف نمی‌زند و سؤال نمی‌پرسد؛ هر گفته همان لحظه در فرم جلوی چشم می‌نشیند،
  // مبهم بود بهترین حدس گذاشته می‌شود و فقط در «تمام شد» خلاصه می‌دهد. ثبت همیشه با پارساست.
  function showDictationForm_(kind) {
    if (kind === 'incoming') {
      if (typeof window.switchTab === 'function') window.switchTab('inventory');
      var inNo = document.getElementById('inNo');
      // فرم ورودی ممکن است داخل بخش تاشو/پنل ورود کالا باشد؛ همهٔ لایه‌ها باز می‌شوند تا کل فرم جلو باشد
      var node = inNo;
      while (node && node !== document.body) {
        if (node.tagName === 'DETAILS') {
          node.open = true;
          // صفحهٔ اصلی بخش تاشو را با display:none!important پنهان می‌کند؛ فرم ورودی باید جلو چشم بیاید
          node.style.setProperty('display', 'block', 'important');
        }
        if (node.hidden) node.hidden = false;
        if (node.id === 'entrySheet') node.style.display = 'block';
        node = node.parentElement;
      }
      document.body.classList.add('inv-open');
      var card = inNo && inNo.closest ? inNo.closest('.card') : null;
      if (card) {
        card.style.setProperty('display', 'block', 'important');
        if (card.scrollIntoView) { try { card.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) {} }
      }
    } else {
      if (typeof window.switchTab === 'function') window.switchTab('newwaybill');
      var tab = document.getElementById('tab-newwaybill');
      if (tab && tab.scrollIntoView) { try { tab.scrollIntoView({ block: 'start' }); } catch (e) {} }
    }
  }

  function startDictation_(kind, fresh) {
    wizEnd_();
    ctx.wbLocationAsk = null;
    if (fresh) {
      if (kind === 'incoming') clearIncForm_(); else clearWbForm_();
    }
    ctx.dictation = { kind: kind, notes: [], pendingQuery: '', pendingQty: null };
    setMode_(kind);
    showDictationForm_(kind);
    dock_(); // پنل کوچک می‌شود تا کل فرم جلوی چشم باشد؛ وضعیت شنیدن در سربرگ دیده می‌شود
    var sheet = document.getElementById('aiSheet');
    if (sheet && sheet.style.display !== 'none') startListening_();
    syncMicUI_();
  }

  function dictationNote_(msg) {
    if (ctx.dictation && msg && ctx.dictation.notes.indexOf(msg) === -1) ctx.dictation.notes.push(msg);
  }

  function applyDictationFieldsLines_(kind, fields, lines) {
    var changed = [];
    if (fields && Object.keys(fields).length) {
      var applied = kind === 'incoming' ? applyIncFields_(fields) : applyWbFields_(fields);
      changed = applied.changed || [];
      if (applied.autoPhoneMsg) dictationNote_(applied.autoPhoneMsg);
    }
    if (lines && lines.length) {
      var lr = kind === 'incoming' ? processLinesForInc_(lines) : processLinesForWb_(lines, { dictation: true });
      (lr.notes || []).forEach(dictationNote_);
      changed.push('lines');
    }
    return changed;
  }

  function strongItemMatch_(text) {
    var found = Core.findItems(getState_().items || [], text, { includeArchived: false });
    if (!found.matches.length) return null;
    var top = found.matches[0];
    return top.score >= 140 ? top : null;
  }

  // گفتهٔ بدون برچسب، به ترتیب قسمت‌های فرم پر می‌شود (شماره، مشتری/شرکت، شهر، همکار، راننده…)
  function applyBareDictationValue_(kind, raw) {
    var d = ctx.dictation;
    var t = Core.wordsToNumbers(Core.fixTypos(Core.normFa(raw)));
    var clean = String(raw || '').replace(/\s+/g, ' ').trim();
    if (!t) return false;

    // «کالا آبادیس درجه ۱» / «کد کالا AM1» / «اسم کالا …»
    var itemLabel = clean.match(/^(?:اسم\s+کالا|نام\s+کالا|کد\s+کالا|کالا|طرح)\s+(.+)$/);
    if (itemLabel) {
      d.pendingQuery = itemLabel[1].trim();
      if (d.pendingQty) {
        applyDictationFieldsLines_(kind, {}, [{ qty: d.pendingQty.qty, unit: d.pendingQty.unit, query: d.pendingQuery }]);
        d.pendingQuery = ''; d.pendingQty = null;
      }
      return true;
    }
    // «تعداد ۲۰ کارتن» یا فقط «۲۰ کارتن» یا فقط عددِ تعداد وقتی اسم کالا گفته شده
    var qtyM = t.match(/^(?:تعداد(?:\s+کارتن)?|مقدار)?\s*(\d+(?:\.\d+)?)\s*(کارتن|مترمربع|متر|برگ|شیت)?$/);
    if (qtyM && (qtyM[2] || d.pendingQuery || /تعداد|مقدار/.test(t))) {
      var unit = qtyM[2] === 'برگ' || qtyM[2] === 'شیت' ? 'sheet' : (qtyM[2] && qtyM[2].indexOf('متر') === 0 ? 'm2' : 'carton');
      var qty = parseFloat(qtyM[1]);
      if (d.pendingQuery) {
        applyDictationFieldsLines_(kind, {}, [{ qty: qty, unit: unit, query: d.pendingQuery }]);
        d.pendingQuery = '';
      } else {
        d.pendingQty = { qty: qty, unit: unit };
      }
      return true;
    }
    // شماره تلفنِ تنها
    var ph = Core.extractPhone(clean);
    if (ph.raw && !ph.rest.replace(/[\s\-]/g, '')) {
      var np = Core.normalizeIranPhone(ph.raw);
      var phoneVal = np ? np.display : ph.raw.replace(/\s+/g, '');
      if (kind === 'waybill') {
        var custPhone = document.getElementById('wbPhone');
        var drvPhone = document.getElementById('wbDriverPhone');
        if (custPhone && !custPhone.value.trim()) { setFieldValue_(custPhone, phoneVal); return true; }
        if (drvPhone && !drvPhone.value.trim()) { setFieldValue_(drvPhone, phoneVal); return true; }
      }
      dictationNote_('شمارهٔ «' + phoneVal + '» جایی برای نشستن نداشت.');
      return true;
    }
    // تاریخ شمسیِ تنها
    if (/^\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2}$/.test(Core.toEnDigits(clean))) {
      applyDictationFieldsLines_(kind, { dateShamsi: Core.toEnDigits(clean).replace(/-/g, '/') }, []);
      return true;
    }

    var getVal = function (id) { var el = document.getElementById(id); return el ? String(el.value || '').trim() : ''; };
    var setVal = function (id, v) { var el = document.getElementById(id); return el ? setFieldValue_(el, v) : false; };

    if (kind === 'incoming') {
      if (!getVal('inNo') && /^[A-Za-z0-9\-_/]+$/.test(Core.toEnDigits(clean))) return setVal('inNo', Core.toEnDigits(clean));
      if (!getVal('inSupplier')) return setVal('inSupplier', clean);
      if (strongItemMatch_(clean)) {
        d.pendingQuery = clean;
        if (d.pendingQty) {
          applyDictationFieldsLines_(kind, {}, [{ qty: d.pendingQty.qty, unit: d.pendingQty.unit, query: clean }]);
          d.pendingQuery = ''; d.pendingQty = null;
        }
        return true;
      }
      if (!getVal('inDriver')) return setVal('inDriver', clean);
      if (!getVal('inNotes')) return setVal('inNotes', clean);
      dictationNote_('گفتهٔ «' + clean + '» جایی در فرم ورودی ننشست.');
      return true;
    }

    // خروجی
    if (!getVal('wbNo') && /^[A-Za-z0-9\-_/]+$/.test(Core.toEnDigits(clean))) return setVal('wbNo', Core.toEnDigits(clean));
    if (!getVal('wbCustomer')) {
      var appliedCust = applyWbFields_({ customer: clean });
      if (appliedCust.autoPhoneMsg) dictationNote_(appliedCust.autoPhoneMsg);
      return true;
    }
    if (strongItemMatch_(clean)) {
      d.pendingQuery = clean;
      if (d.pendingQty) {
        applyDictationFieldsLines_(kind, {}, [{ qty: d.pendingQty.qty, unit: d.pendingQty.unit, query: clean }]);
        d.pendingQuery = ''; d.pendingQty = null;
      }
      return true;
    }
    var order = ['wbCity', 'wbColleague', 'wbDriverName', 'wbDriver'];
    for (var i = 0; i < order.length; i++) {
      if (!getVal(order[i])) return setVal(order[i], clean);
    }
    dictationNote_('گفتهٔ «' + clean + '» جایی در فرم خروجی ننشست.');
    return true;
  }

  function applyDictationUtterance_(raw) {
    if (!ctx.dictation) return false;
    var kind = ctx.dictation.kind;
    var cmd = Core.parseCommand(raw, { mode: kind, dictation: true });
    if (cmd.intent === 'dictation_finish' || cmd.intent === 'wb_submit') { finishDictation_(); return true; }
    if (cmd.intent === 'wb_exit') {
      ctx.dictation = null;
      setMode_('idle');
      appendBot_('<div class="ai-note">دیکته بسته شد؛ اطلاعات فرم باقی ماند و چیزی ثبت نشد.</div>');
      return true;
    }
    if ((cmd.intent === 'wb_fill' && cmd.fresh) || cmd.intent === 'inc_fill') {
      // شروع حوالهٔ تازه وسط دیکته (یا جابه‌جایی خروجی/ورودی)
      var newKind = cmd.intent === 'inc_fill' ? 'incoming' : 'waybill';
      if (cmd.fresh || newKind !== kind) {
        startDictation_(newKind, Boolean(cmd.fresh));
        applyDictationFieldsLines_(newKind, cmd.fields || {}, cmd.lines || []);
        return true;
      }
    }
    if (cmd.intent === 'wb_fill' || cmd.intent === 'wb_add_line') {
      if (kind !== 'waybill') { dictationNote_('گفتهٔ «' + raw + '» مربوط به حواله خروجی بود و در فرم ورودی ننشست.'); return true; }
      var changedW = applyDictationFieldsLines_(kind, cmd.fields || {}, cmd.lines || []);
      if (changedW.length) return true;
    }
    if (cmd.intent === 'inc_fill') {
      var changedI = applyDictationFieldsLines_(kind, cmd.fields || {}, cmd.lines || []);
      if (changedI.length) return true;
    }
    if (cmd.intent === 'wb_clear') {
      if (kind === 'incoming') clearIncForm_(); else clearWbForm_();
      ctx.dictation.notes = [];
      ctx.dictation.pendingQuery = '';
      ctx.dictation.pendingQty = null;
      return true;
    }
    // بقیه: گفتهٔ قسمت‌قسمتِ بدون برچسب است؛ سؤال نمی‌پرسیم و همان‌جا می‌نشانیم
    return applyBareDictationValue_(kind, raw);
  }

  // ---- جایگاه خروج هر ردیف حواله خروجی ----
  // وسط دیکته سؤالی پرسیده نمی‌شود؛ فقط بعد از «تمام شد» (یا درخواست ثبت) این صف اجرا می‌شود.
  function prepareWbLocations_() {
    if (typeof window.updateWbTotals === 'function') window.updateWbTotals(); // تک‌جایگاهی خودش می‌نشیند
    var st = readWbFormStatus_();
    var queue = [];
    var warnings = [];
    st.lines.forEach(function (l) {
      l.warnings.forEach(function (w) {
        if (w.indexOf('جایگاه خروج') === 0 && w.indexOf('انتخاب نشده') !== -1) return;
        if (warnings.indexOf(w) === -1) warnings.push(w);
      });
      if (l.item && l.stockedLocations.length > 1 && !l.location) {
        queue.push({
          rowIndex: l.rowIndex,
          itemId: l.item.id,
          label: l.item.name + (l.item.grade ? ' درجه ' + gradeLbl_(l.item.grade) : ''),
          size: l.specs.size,
          cartons: l.cartons,
          m2: l.m2,
          specs: l.specs,
          options: l.stockedLocations
        });
      }
    });
    return { status: st, queue: queue, warnings: warnings };
  }

  function wbLocationQuestionHtml_(q) {
    var specs = q.specs || {};
    var specText = (q.size ? ('سایز ' + q.size) : '⚠ سایز ثبت نشده') +
      (specs.m2PerCarton > 0 ? (' · هر کارتن ' + num_(specs.m2PerCarton) + ' متر') : ' · ⚠ متراژ کارتن ثبت نشده') +
      (specs.cartonsPerPallet > 0 ? (' · هر پالت ' + num_(specs.cartonsPerPallet, 0) + ' کارتن (' + num_(specs.m2PerPallet) + ' متر)') : ' · ⚠ کارتن در پالت ثبت نشده');
    var opts = q.options.map(function (s) {
      var enough = s.m2 + 0.0001 >= q.m2;
      var cartonsThere = specs.m2PerCarton > 0 ? (' · حدود ' + num_(s.m2 / specs.m2PerCarton) + ' کارتن') : '';
      return '<button type="button" class="ai-btn ai-btn-choice" data-action="wb-pick-location" data-row="' + esc_(q.rowIndex) + '" data-code="' + esc_(s.code) + '">' +
        '<b>جایگاه ' + esc_(s.code) + '</b> — موجودی ' + esc_(num_(s.m2)) + ' متر' + esc_(cartonsThere) +
        (enough ? '' : ' · ⚠ برای این ردیف کافی نیست') +
      '</button>';
    }).join('');
    return '<div class="ai-card">' +
      '<div class="ai-card-title">از کدام جایگاه کم شود عزیزم؟</div>' +
      '<div class="ai-muted">طرح «' + esc_(q.label) + '»' + (q.size ? ' سایز ' + esc_(q.size) : '') +
        '، ' + esc_(ctn_(q.cartons)) + ' کارتن' + (q.m2 > 0 ? ' (' + esc_(num_(q.m2)) + ' متر)' : '') +
        ' در چند جایگاه موجود است. بگو یا بنویس مثلاً «' + esc_(q.options[0].code) + '» یا دکمه‌اش را بزن؛ در فرم و خلاصه ثبتش می‌کنم و ثبت نهایی هنوز با خودته.</div>' +
      '<div class="ai-tiny">مشخصات طرح: ' + esc_(specText) + '</div>' +
      '<div class="ai-choice-list">' + opts + '</div>' +
      '<div class="ai-acts"><button type="button" class="ai-btn" data-action="wb-location-cancel">بعداً در فرم انتخاب می‌کنم</button></div>' +
    '</div>';
  }

  function askNextWbLocation_(prefixHtml) {
    var ask = ctx.wbLocationAsk;
    if (!ask || !ask.queue.length) return false;
    var q = ask.queue[0];
    var speakText = 'عزیزم، طرح ' + q.label + (q.size ? ' سایز ' + q.size : '') +
      ' در جایگاه‌های ' + q.options.map(function (s) { return s.code; }).join(' و ') +
      ' موجود است. از کدام جایگاه کم شود؟';
    var reopen = function () {
      if (ctx.wbLocationAsk !== ask || !ask.queue.length) return;
      var sheet = document.getElementById('aiSheet');
      if (!sheet || sheet.style.display === 'none') return;
      startListening_();
      syncMicUI_('🔴 از کدام جایگاه کم شود؟ بگو، بنویس یا دکمه بزن');
    };
    appendBot_((prefixHtml || '') + wbLocationQuestionHtml_(q), { speakText: speakText, speakDone: reopen });
    // اگر صدا به هر دلیل تمام‌شدنش را خبر نداد، شنیدن جواب نباید برای همیشه عقب بماند
    setTimeout(function () {
      if (ctx.wbLocationAsk === ask && ask.queue.length && !ctx.micWanted) reopen();
    }, 20000);
    return true;
  }

  function beginWbLocationAsk_(prep, prefixHtml, notes) {
    ctx.wbLocationAsk = { queue: prep.queue.slice(), notes: (notes || []).slice() };
    return askNextWbLocation_(prefixHtml);
  }

  function finishWbLocationAsk_(prefixHtml) {
    var ask = ctx.wbLocationAsk;
    var notes = ask ? ask.notes.slice() : [];
    ctx.wbLocationAsk = null;
    stopListening_('finish');
    var prep = prepareWbLocations_();
    prep.warnings.forEach(function (w) { if (notes.indexOf(w) === -1) notes.push(w); });
    var notesHtml = notes.length
      ? '<div class="ai-warn">این‌ها را قبل از ثبت چک کن: ' + notes.map(esc_).join(' ') + '</div>'
      : '';
    appendBot_((prefixHtml || '') + notesHtml + wbStatusCardHtml_('بررسی نهایی حواله خروجی', true));
    syncMicUI_();
  }

  function answerWbLocation_(code) {
    var ask = ctx.wbLocationAsk;
    if (!ask || !ask.queue.length) return false;
    var q = ask.queue[0];
    var chosen = q.options.find(function (s) { return s.code === code; });
    if (!chosen) return false;
    var rows = Array.from(document.querySelectorAll('#wbItems .item-row'));
    var row = rows[q.rowIndex];
    var rowItemId = row && typeof window.itemIdFromLabel === 'function'
      ? window.itemIdFromLabel((row.querySelector('.wb-item-select') || {}).value || '')
      : '';
    if (!row || rowItemId !== q.itemId) {
      row = rows.find(function (r) {
        var id = typeof window.itemIdFromLabel === 'function'
          ? window.itemIdFromLabel((r.querySelector('.wb-item-select') || {}).value || '')
          : '';
        var loc = (r.querySelector('.wb-item-location') || {}).value || '';
        return id === q.itemId && !loc;
      });
    }
    if (!row) {
      ask.queue.shift();
      stopListening_('finish');
      if (ask.queue.length) askNextWbLocation_('<div class="ai-warn">ردیف «' + esc_(q.label) + '» در فرم پیدا نشد؛ جایگاهش را در فرم چک کن.</div>');
      else finishWbLocationAsk_('<div class="ai-warn">ردیف «' + esc_(q.label) + '» در فرم پیدا نشد؛ جایگاهش را در فرم چک کن.</div>');
      return true;
    }
    var sel = row.querySelector('.wb-item-location');
    if (sel) {
      sel.disabled = false;
      sel.value = code;
      try { sel.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
      flashEl_(sel);
    }
    if (typeof window.updateWbTotals === 'function') window.updateWbTotals();
    ask.queue.shift();
    stopListening_('finish'); // اول میکروفن بسته می‌شود تا تأیید/سؤال بعدی شنیده شود
    var okHtml = '<div class="ai-ok">✓ جایگاه خروج «' + esc_(q.label) + '» شد <b>' + esc_(code) + '</b>؛ از همین جایگاه کم می‌شود.</div>';
    if (ask.queue.length) askNextWbLocation_(okHtml);
    else finishWbLocationAsk_(okHtml);
    return true;
  }

  function cancelWbLocationAsk_() {
    if (!ctx.wbLocationAsk) return false;
    ctx.wbLocationAsk = null;
    stopListening_('finish');
    appendBot_(
      '<div class="ai-note">باشه عزیزم، جایگاه را خودت در فرم انتخاب کن؛ تا انتخاب نکنی حواله ثبت نمی‌شود و چیزی خودکار ثبت نشده است.</div>' +
      wbStatusCardHtml_('بررسی نهایی حواله خروجی', true)
    );
    syncMicUI_();
    return true;
  }

  function finishDictation_() {
    var kind = ctx.dictation ? ctx.dictation.kind : (ctx.mode === 'incoming' ? 'incoming' : 'waybill');
    var notes = ctx.dictation ? ctx.dictation.notes.slice() : [];
    if (ctx.dictation && ctx.dictation.pendingQuery) {
      notes.push('کالای «' + ctx.dictation.pendingQuery + '» بدون تعداد گفته شد و ردیفش اضافه نشد.');
    }
    if (ctx.dictation && ctx.dictation.pendingQty) {
      notes.push('تعداد ' + num_(ctx.dictation.pendingQty.qty) + ' ' + unitFa_(ctx.dictation.pendingQty.unit) + ' بدون اسم کالا گفته شد.');
    }
    ctx.dictation = null;
    setMode_('idle');
    stopListening_('finish'); // اول میکروفن بسته می‌شود تا خلاصهٔ پایانی شنیده و خوانده شود
    var panel = panelEl_();
    if (panel) panel.classList.remove('collapsed');
    var sheet = document.getElementById('aiSheet');
    if (sheet) sheet.style.display = 'flex';
    var notesHtml = notes.length
      ? '<div class="ai-warn">این‌ها را قبل از ثبت چک کن: ' + notes.map(esc_).join(' ') + '</div>'
      : '';
    if (kind === 'incoming') {
      var ist = readIncFormStatus_();
      var ilead = 'تمام شد عزیزم؛ حواله ورودی آمادهٔ بررسیه' +
        (ist.defs[0].val ? '، شماره رسید ' + ist.defs[0].val : '') +
        (ist.defs[1].val ? '، شرکت ' + ist.defs[1].val : '') +
        '، ' + num_(ist.lines.length, 0) + ' ردیف و ' + ctn_(ist.totalCartons) + ' کارتن. ثبت با خودته.';
      appendBot_('<div class="ai-lead">' + esc_(ilead) + '</div>' + notesHtml + incStatusCardHtml_('بررسی نهایی حواله ورودی', true));
    } else {
      var prep = prepareWbLocations_();
      var wst = prep.status;
      prep.warnings.forEach(function (w) { if (notes.indexOf(w) === -1) notes.push(w); });
      notesHtml = notes.length
        ? '<div class="ai-warn">این‌ها را قبل از ثبت چک کن: ' + notes.map(esc_).join(' ') + '</div>'
        : '';
      var wlead = 'تمام شد عزیزم؛ حواله خروجی آمادهٔ بررسیه' +
        (wst.defs[0].val ? '، شماره ' + wst.defs[0].val : '') +
        (wst.defs[1].val ? '، مشتری ' + wst.defs[1].val : '') +
        '، ' + num_(wst.lines.length, 0) + ' ردیف و ' + ctn_(wst.totalCartons) + ' کارتن' +
        (prep.queue.length ? '؛ فقط جایگاه خروج ' + num_(prep.queue.length, 0) + ' ردیف مانده است.' : '. ثبت با خودته.');
      if (prep.queue.length) {
        beginWbLocationAsk_(prep, '<div class="ai-lead">' + esc_(wlead) + '</div>' + notesHtml, notes);
        return;
      }
      appendBot_('<div class="ai-lead">' + esc_(wlead) + '</div>' + notesHtml + wbStatusCardHtml_('بررسی نهایی حواله خروجی', true));
    }
    syncMicUI_();
  }

  function placementSuggestHtml_(it) {
    var st = getState_();
    var suggestions = Core.suggestPlacement(st, it, 3);
    return '<div class="ai-card"><div class="ai-card-title">بهترین جایگاه برای ' + esc_(it.name) + ' ' + esc_(it.size || '') + '</div>' +
      '<div class="ai-muted">جایگاه فعلی: ' + esc_(it.location || 'ثبت نشده') + ' · موجودی: ' + esc_(num_(it.stockM2)) + ' متر</div>' +
      suggestions.map(function (sg, idx) {
        return '<div class="ai-kv"><div><span>' + esc_(num_(idx + 1, 0)) + '. جایگاه ' + esc_(sg.code) + (sg.empty ? ' · خالی' : '') + '</span><b>' + esc_(sg.reasons.join('؛ ')) + '</b></div></div>' +
          '<div class="ai-acts"><button type="button" class="ai-btn' + (idx === 0 ? ' ai-btn-primary' : '') + '" data-action="placement-prepare" data-id="' + esc_(it.id) + '" data-code="' + esc_(sg.code) + '">آماده کن در ' + esc_(sg.code) + '</button></div>';
      }).join('') +
      '<div class="ai-tiny">هیچ‌چیز خودکار ثبت نمی‌شود؛ اول آماده می‌کنم و تو تأیید می‌کنی.</div></div>';
  }
  function placementPrepareHtml_(it, code) {
    var current = Core.parseLocationCells(it.location || '');
    var already = current.indexOf(code) !== -1;
    return '<div class="ai-card"><div class="ai-card-title">آمادهٔ چیدن ' + esc_(it.name) + ' در جایگاه ' + esc_(code) + '</div>' +
      '<div class="ai-muted">جایگاه فعلی: ' + esc_(it.location || 'ثبت نشده') + (already ? ' · این کاشی از قبل در همین جایگاه هست.' : ' · با تأیید تو، ' + esc_(code) + ' به جایگاه‌هایش اضافه می‌شود و موجودی کل تغییر نمی‌کند.') + '</div>' +
      (already ? '' : '<div class="ai-acts"><button type="button" class="ai-btn ai-btn-primary" data-action="placement-confirm" data-id="' + esc_(it.id) + '" data-code="' + esc_(code) + '">تأیید و ثبت جایگاه</button>' +
      '<button type="button" class="ai-btn" data-action="placement-cancel">انصراف</button></div>') + '</div>';
  }

  // ---- اجرای دستورات ----
  function handleCommand_(cmd) {
    var st = getState_();

    if (cmd.intent === 'empty') return;

    if (cmd.intent === 'reply') {
      appendBot_('<div class="ai-lead">' + esc_(cmd.message || '') + '</div>');
      return;
    }

    if (cmd.intent === 'help') {
      renderHelp_();
      return;
    }

    if (cmd.intent === 'dictation_finish') {
      finishDictation_();
      return;
    }

    if (cmd.intent === 'wb_exit') {
      wizEnd_();
      ctx.dictation = null;
      setMode_('idle');
      appendBot_('<div class="ai-note">دیکته بسته شد؛ اطلاعات فرم باقی ماند و چیزی ثبت نشد.</div>');
      return;
    }

    if (cmd.intent === 'wb_clear') {
      wizEnd_();
      if (ctx.mode === 'incoming') clearIncForm_(); else clearWbForm_();
      if (ctx.dictation) {
        ctx.dictation.notes = [];
        ctx.dictation.pendingQuery = '';
        ctx.dictation.pendingQty = null;
        return;
      }
      appendBot_('<div class="ai-ok">✓ فرم پاک شد و آمادهٔ حواله جدید است.</div>' +
        (ctx.mode === 'incoming' ? incStatusCardHtml_('فرم حواله ورودی (خالی)', false) : wbStatusCardHtml_('فرم حواله (خالی)', false)));
      return;
    }

    if (cmd.intent === 'wb_status') {
      appendBot_(ctx.mode === 'incoming'
        ? incStatusCardHtml_('وضعیت فعلی فرم حواله ورودی', false)
        : wbStatusCardHtml_('وضعیت فعلی فرم حواله خروجی', false));
      return;
    }

    if (cmd.intent === 'inc_fill') {
      startDictation_('incoming', Boolean(cmd.fresh));
      applyDictationFieldsLines_('incoming', cmd.fields || {}, cmd.lines || []);
      return;
    }

    if (cmd.intent === 'wb_submit') {
      if (ctx.dictation) { finishDictation_(); return; }
      if (ctx.mode !== 'incoming') {
        var prepSubmit = prepareWbLocations_();
        if (prepSubmit.queue.length) {
          stopListening_('finish');
          var submitNotesHtml = prepSubmit.warnings.length
            ? '<div class="ai-warn">این‌ها را قبل از ثبت چک کن: ' + prepSubmit.warnings.map(esc_).join(' ') + '</div>'
            : '';
          beginWbLocationAsk_(prepSubmit, '<div class="ai-note">قبل از ثبت نهایی، جایگاه خروج هر ردیف باید مشخص باشد:</div>' + submitNotesHtml, prepSubmit.warnings);
          return;
        }
      }
      appendBot_(
        '<div class="ai-note">برای جلوگیری از خطا، قبل از ثبت نهایی خلاصهٔ حواله را بررسی و دکمهٔ <b>«تأیید و ثبت حواله»</b> را بزنید:</div>' +
        (ctx.mode === 'incoming' ? incStatusCardHtml_('تأیید ثبت حواله ورودی', true) : wbStatusCardHtml_('تأیید ثبت حواله خروجی', true))
      );
      return;
    }

    if (cmd.intent === 'wb_fill') {
      var fieldsAny = Object.keys(cmd.fields || {}).some(function (k) { return !!cmd.fields[k]; });
      // حوالهٔ تازه = دیکتهٔ ساکت: کل فرم جلو می‌آید، پنل کوچک می‌شود، سؤال و حرفی در کار نیست
      if (cmd.fresh || ctx.dictation || (!fieldsAny && !(cmd.lines && cmd.lines.length) && !cmd.wantSubmit)) {
        startDictation_('waybill', Boolean(cmd.fresh));
        applyDictationFieldsLines_('waybill', cmd.fields || {}, cmd.lines || []);
        if (cmd.wantSubmit) finishDictation_();
        return;
      }
      if (typeof window.switchTab === 'function') window.switchTab('newwaybill');
      setMode_('waybill');
      var parts = [];
      var applied = applyWbFields_(cmd.fields || {});
      if (applied.changed.length) {
        parts.push('<div class="ai-ok">✓ ' + esc_(num_(applied.changed.length, 0)) + ' کادر در فرم حواله خروجی پر شد.</div>');
      } else if (!cmd.lines || !cmd.lines.length) {
        parts.push('<div class="ai-lead">فرم حواله خروجی باز شد. حالا می‌توانید شماره حواله، نام مشتری، شهر، تلفن، راننده و طرح‌ها را تک‌به‌تک یا یک‌جا بگویید (مثلاً: «شماره حواله ' + esc_(num_(8850, 0)) + ' مشتری رضایی شهر یزد»).</div>');
      }
      if (applied.autoPhoneMsg) {
        parts.push('<div class="ai-tiny">' + esc_(applied.autoPhoneMsg) + '</div>');
      }
      if (cmd.lines && cmd.lines.length) {
        var lr = processLinesForWb_(cmd.lines);
        parts = parts.concat(lr.addedHtml, lr.errHtml, lr.choiceHtml);
      }
      parts.push(wbStatusCardHtml_(cmd.wantSubmit ? 'تأیید ثبت حواله خروجی' : 'وضعیت فرم حواله خروجی', !!cmd.wantSubmit));
      appendBot_(parts.join(''));
      wizItemsFollow_();
      return;
    }

    if (cmd.intent === 'wb_add_line') {
      if (ctx.dictation) {
        applyDictationFieldsLines_(ctx.dictation.kind, {}, cmd.lines || []);
        return;
      }
      if (typeof window.switchTab === 'function') window.switchTab('newwaybill');
      setMode_('waybill');
      var resL = processLinesForWb_(cmd.lines || []);
      var out = [].concat(resL.addedHtml, resL.errHtml, resL.choiceHtml);
      out.push(wbStatusCardHtml_('وضعیت فرم حواله خروجی', false));
      appendBot_(out.join(''));
      wizItemsFollow_();
      return;
    }


    if (cmd.intent === 'navigate') {
      appendBot_('<div class="ai-lead">حتماً عزیزم، می‌ریم قسمت <b>' + esc_(cmd.label) + '</b>.</div>' +
        (cmd.section === 'breakage' ? '<div class="ai-acts"><button type="button" class="ai-btn" data-action="breakage-print">چاپ گزارش شکستگی</button></div>' : ''));
      if (cmd.tab && typeof window.switchTab === 'function') window.switchTab(cmd.tab);
      if (cmd.more && typeof window.showMore === 'function') window.showMore(cmd.more);
      if (cmd.action === 'ledger' && typeof window.openLedger === 'function') window.openLedger();
      if (cmd.action === 'scanner' && typeof window.openScanner === 'function') window.openScanner();
      if (cmd.action === 'movements' && typeof window.openStockMovementHistory === 'function') window.openStockMovementHistory();
      if (cmd.section === 'incoming') showDictationForm_('incoming');
      if (cmd.focus) {
        var focusEl = document.getElementById(cmd.focus);
        var node = focusEl;
        while (node && node !== document.body) {
          if (node.tagName === 'DETAILS') {
          node.open = true;
          // صفحهٔ اصلی بخش تاشو را با display:none!important پنهان می‌کند؛ فرم ورودی باید جلو چشم بیاید
          node.style.setProperty('display', 'block', 'important');
        }
          if (node.hidden) node.hidden = false;
          node = node.parentElement;
        }
        if (focusEl && focusEl.scrollIntoView) focusEl.scrollIntoView({ block: 'center' });
      }
      dock_();
      return;
    }

    if (cmd.intent === 'phone_lookup') {
      var phoneHits = Core.findPhoneByName(st, cmd.query || '');
      if (!phoneHits.length) {
        appendBot_('<div class="ai-warn">شماره‌ای برای «<b>' + esc_(cmd.query) + '</b>» در دفترچه یا حواله‌ها پیدا نشد.</div>');
        return;
      }
      var phoneHtml = '<div class="ai-lead">شماره‌ای که خواستی عزیزم:</div>' + phoneHits.slice(0, 5).map(function (h) {
        return '<div class="ai-card"><div class="ai-card-title">' + esc_(h.name) + ' · ' + esc_(h.role) + '</div><div class="ai-muted" dir="ltr">' + esc_(h.phone.display) + '</div></div>';
      }).join('');
      var latestWb = (st.waybills || []).filter(function (w) { return w && w.kind !== 'return' && Core.normFa(w.customer || '').indexOf(Core.normFa(cmd.query || '')) !== -1; })
        .sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); })[0];
      if (latestWb) phoneHtml += '<div class="ai-tiny">آخرین حواله‌اش هم آماده است؛ ارسال فقط با زدن دکمه توسط خودت انجام می‌شود:</div>' + wbCardHtml_(latestWb);
      appendBot_(phoneHtml);
      return;
    }

    if (cmd.intent === 'location_empty') {
      var whEmpty = Core.warehouseCells(st);
      var byRow = {};
      whEmpty.empty.forEach(function (c) { (byRow[c.row] = byRow[c.row] || []).push(c.code); });
      var emptyLines = Object.keys(byRow).map(function (r) {
        return '<div><span>ردیف ' + esc_(r) + '</span><b>' + esc_(byRow[r].join('، ')) + '</b></div>';
      }).join('');
      appendBot_('<div class="ai-card"><div class="ai-card-title">' + esc_(num_(whEmpty.empty.length, 0)) + ' جایگاه کاملاً خالی</div>' +
        (emptyLines ? '<div class="ai-kv">' + emptyLines + '</div>' : '<div class="ai-muted">جایگاه کاملاً خالی نداریم.</div>') +
        '<div class="ai-tiny">' + esc_(num_(whEmpty.unplaced.length, 0)) + ' کالا هنوز جایگاه معتبر روی نقشه ندارد. بگو «فلان کاشی رو کجا بذارم؟» تا بهترین خالی را پیشنهاد بدهم.</div>' +
        '<div class="ai-acts"><button type="button" class="ai-btn" data-action="go-section" data-section="whmap">دیدن نقشه و خالی‌ها</button></div></div>');
      return;
    }

    if (cmd.intent === 'placement_suggest' || cmd.intent === 'placement_prepare') {
      var placeFound = cmd.query ? Core.findItems(st.items || [], cmd.query, { includeArchived: false }) : { matches: [] };
      if (!placeFound.matches.length) {
        var unplacedNames = Core.warehouseCells(st).unplaced.slice(0, 5).map(function (it) { return it.name; }).join('، ');
        appendBot_('<div class="ai-warn">کاشی را دقیق پیدا نکردم عزیزم؛ نام یا کدش را بگو.' + (unplacedNames ? '<div class="ai-tiny">بدون جایگاه‌ها مثل: ' + esc_(unplacedNames) + '</div>' : '') + '</div>');
        return;
      }
      if (placeFound.matches.length > 1 && !(placeFound.matches[0].score >= 170)) {
        appendBot_('<div class="ai-lead">کدام کاشی عزیزم؟</div>' + placeFound.matches.slice(0, 6).map(function (m) {
          return '<div class="ai-acts"><button type="button" class="ai-btn" data-action="' + (cmd.intent === 'placement_prepare' ? 'placement-confirm' : 'placement-suggest-item') + '" data-id="' + esc_(m.item.id) + '" data-code="' + esc_(cmd.code || '') + '">' + esc_(m.item.name) + ' ' + esc_(m.item.size || '') + '</button></div>';
        }).join(''));
        return;
      }
      var placeItem = placeFound.matches[0].item;
      if (cmd.intent === 'placement_prepare') {
        appendBot_(placementPrepareHtml_(placeItem, cmd.code));
        return;
      }
      appendBot_(placementSuggestHtml_(placeItem));
      return;
    }

    if (cmd.intent === 'dataQa') {
      var qaState = st;
      if (cmd.qa === 'pickSummary') qaState = Object.assign({}, st, { pickIds: Array.isArray(window._pickSel) ? window._pickSel.slice() : [] });
      var qaRes = Core.computeDataQa(qaState, cmd, todayIso_());
      if (!qaRes || !qaRes.title) {
        appendBot_('<div class="ai-warn">این پرسش را نشناختم؛ مثلاً بگو «پرفروش‌ترین این ماه؟» یا «فروش امروز چقدر؟»</div>');
        return;
      }
      var h = '<div class="ai-card"><div class="ai-card-title">' + esc_(qaRes.title) + '</div>';
      if (qaRes.lines && qaRes.lines.length) {
        h += '<div class="ai-kv">';
        qaRes.lines.forEach(function (ln) {
          var v;
          if (ln.kind === 'm2') v = num_(ln.value, 2) + ' متر';
          else if (ln.kind === 'money') v = num_(Math.round(ln.value), 0) + ' تومان';
          else if (ln.kind === 'text') v = String(ln.value == null ? '—' : ln.value);
          else v = num_(ln.value, 0);
          h += '<div><span>' + esc_(ln.label) + '</span><b>' + esc_(v) + '</b></div>';
          if (ln.note) h += '<div class="ai-tiny">' + esc_(String(ln.note)) + '</div>';
        });
        h += '</div>';
      }
      if (qaRes.list && qaRes.list.length) {
        h += '<div class="ai-kv">';
        qaRes.list.forEach(function (r, idx) {
          var label = (idx + 1) + '. ' + esc_(r.name) + (r.size ? ' ' + esc_(r.size) : '');
          var val = num_(r.m2, 2) + ' متر · ' + num_(r.cartons, 0) + ' کارتن' + (r.bills ? ' · ' + num_(r.bills, 0) + ' حواله' : '');
          h += '<div><span>' + label + '</span><b>' + esc_(val) + '</b></div>';
        });
        h += '</div>';
      }
      if (qaRes.note) h += '<div class="ai-tiny">' + esc_(qaRes.note) + '</div>';
      h += '<div class="ai-tiny">از داده‌های خود همین دستگاه · بدون اینترنت</div></div>';
      appendBot_(h);
      return;
    }

    if (cmd.intent === 'summary') {
      var today = todayIso_();
      var activeItems = (st.items || []).filter(function (i) { return i && !i.archived && (Number(i.stockM2) || 0) > 0.0001; });
      var totalM2 = activeItems.reduce(function (s, i) { return s + (Number(i.stockM2) || 0); }, 0);
      var todayWbs = (st.waybills || []).filter(function (w) { return w && w.kind !== 'return' && w.date === today; });
      var todayIncs = (st.incomings || []).filter(function (r) { return r && r.date === today; });
      var pendingWbs = (st.waybills || []).filter(function (w) { return w && w.kind !== 'return' && wbTotals_(w).remaining > 0.001; });
      var pendingCartons = pendingWbs.reduce(function (s, w) { return s + wbTotals_(w).remaining; }, 0);
      var lowCount = activeItems.filter(function (i) { var th = minStockThreshold_(i); return th > 0 && (Number(i.stockM2) || 0) <= th; }).length;
      appendBot_(
        '<div class="ai-card">' +
          '<div class="ai-card-title">خلاصه وضعیت انبار · ' + esc_(dateLbl_(today)) + '</div>' +
          '<div class="ai-stats-grid">' +
            '<div class="ai-stat"><b>' + esc_(num_(activeItems.length, 0)) + '</b><span>کالای موجود</span></div>' +
            '<div class="ai-stat"><b>' + esc_(num_(totalM2)) + '</b><span>متر مربع کل</span></div>' +
            '<div class="ai-stat"><b>' + esc_(num_(todayWbs.length, 0)) + '</b><span>حواله امروز</span></div>' +
            '<div class="ai-stat"><b>' + esc_(num_(todayIncs.length, 0)) + '</b><span>ورودی امروز</span></div>' +
            '<div class="ai-stat"><b>' + esc_(num_(pendingWbs.length, 0)) + '</b><span>حواله مانده (' + esc_(ctn_(pendingCartons)) + ' کارتن)</span></div>' +
            '<div class="ai-stat"><b>' + esc_(num_(lowCount, 0)) + '</b><span>کم‌موجود</span></div>' +
          '</div>' +
        '</div>'
      );
      return;
    }

    if (cmd.intent === 'low_stock') {
      var customTh = cmd.threshold;
      var active = (st.items || []).filter(function (i) { return i && !i.archived && (Number(i.stockM2) || 0) > 0.0001; });
      var lows = active.filter(function (i) {
        var m = Number(i.stockM2) || 0;
        if (customTh !== null && customTh !== undefined) return m <= customTh;
        var th = minStockThreshold_(i);
        return th > 0 ? m <= th : m < 50;
      }).sort(function (a, b) { return (Number(a.stockM2) || 0) - (Number(b.stockM2) || 0); });

      var hasCustomMins = active.some(function (i) { return minStockThreshold_(i) > 0; });
      if (!lows.length) {
        appendBot_('<div class="ai-ok">✓ کالای کم‌موجودی پیدا نشد.</div>');
        return;
      }
      var title = (customTh != null)
        ? ('کالاهای زیر ' + num_(customTh, 0) + ' متر (' + num_(lows.length, 0) + ' قلم):')
        : ('کالاهای کم‌موجود' + (hasCustomMins ? '' : ' (کمتر از ' + num_(50, 0) + ' متر)') + ' — ' + num_(lows.length, 0) + ' قلم:');
      appendBot_(
        '<div class="ai-lead">' + esc_(title) + '</div>' +
        lows.slice(0, 10).map(itemCardHtml_).join('') +
        (lows.length > 10 ? '<div class="ai-tiny">و ' + esc_(num_(lows.length - 10, 0)) + ' قلم دیگر...</div>' : '')
      );
      return;
    }

    if (cmd.intent === 'loading') {
      var allPending = (st.waybills || []).filter(function (w) {
        return w && w.kind !== 'return' && wbTotals_(w).remaining > 0.001;
      });
      if (cmd.mode === 'list') {
        if (!allPending.length) {
          appendBot_('<div class="ai-ok">✓ هیچ حواله مانده‌ای برای بارگیری وجود ندارد.</div>');
          return;
        }
        appendBot_(
          '<div class="ai-lead"><b>' + esc_(num_(allPending.length, 0)) + ' حواله</b> در انتظار بارگیری:</div>' +
          allPending.slice(0, 10).map(wbCardHtml_).join('') +
          '<div class="ai-acts"><button type="button" class="ai-btn" data-action="go-tab" data-tab="loading">باز کردن تب بارگیری</button></div>'
        );
        return;
      }
      var hits = Core.searchWaybills(st, cmd.query || '', { ref: cmd.ref });
      var pendingHits = hits.filter(function (w) { return w.kind !== 'return' && wbTotals_(w).remaining > 0.001; });
      if (!hits.length) {
        appendBot_('<div class="ai-warn">حواله‌ای مطابق «<b>' + esc_(cmd.query) + '</b>» پیدا نشد.</div>');
        return;
      }
      if (!pendingHits.length) {
        appendBot_('<div class="ai-ok">حواله <b>' + esc_(hits[0].no) + '</b> (' + esc_(hits[0].customer) + ') قبلاً به‌طور کامل بارگیری شده است.</div>' + wbCardHtml_(hits[0]));
        return;
      }
      if (pendingHits.length === 1 && cmd.lines && cmd.lines.length) {
        var pid = 'ld_' + (++ctx.seq);
        ctx.pendingChoices[pid] = { wbId: pendingHits[0].id, lines: cmd.lines };
        var sumTxt = cmd.lines.map(function (l) { return num_(l.qty) + ' ' + unitFa_(l.unit) + ' ' + l.query; }).join('، ');
        appendBot_(
          '<div class="ai-card">' +
            '<div class="ai-card-title">آمادهٔ باز کردن فرم بارگیری — حواله ' + esc_(pendingHits[0].no) + '</div>' +
            '<div class="ai-muted">مشتری: ' + esc_(pendingHits[0].customer) + ' · مقدار پیش‌پر: <b>' + esc_(sumTxt) + '</b></div>' +
            '<div class="ai-acts"><button type="button" class="ai-btn ai-btn-primary" data-action="wb-load-prefill" data-pid="' + esc_(pid) + '">باز کردن و پر کردن فرم بارگیری</button></div>' +
          '</div>'
        );
        return;
      }
      appendBot_(
        '<div class="ai-lead">حواله‌های آمادهٔ بارگیری (' + esc_(num_(pendingHits.length, 0)) + ' مورد):</div>' +
        pendingHits.slice(0, 6).map(wbCardHtml_).join('')
      );
      return;
    }

    if (cmd.intent === 'search_waybill') {
      var wbs = Core.searchWaybills(st, cmd.query || '', { ref: cmd.ref, timeFilter: cmd.timeFilter, todayIso: todayIso_() });
      if (!wbs.length) {
        appendBot_('<div class="ai-warn">حواله خروجی مطابق «<b>' + esc_(cmd.query || cmd.raw) + '</b>» پیدا نشد.</div>');
        return;
      }
      if (cmd.autoPrint && wbs.length === 1) {
        appendBot_(
          '<div class="ai-lead">حواله آمادهٔ چاپ است:</div>' +
          wbCardHtml_(wbs[0])
        );
        return;
      }
      appendBot_(
        '<div class="ai-lead"><b>' + esc_(num_(wbs.length, 0)) + ' حواله خروجی</b> پیدا شد:</div>' +
        wbs.slice(0, 8).map(wbCardHtml_).join('') +
        (wbs.length > 8 ? '<div class="ai-tiny">و ' + esc_(num_(wbs.length - 8, 0)) + ' حواله دیگر — برای دیدن همه به تب فهرست بروید.</div>' : '')
      );
      return;
    }

    if (cmd.intent === 'search_incoming') {
      var incs = Core.searchIncomings(st, cmd.query || '', { ref: cmd.ref, timeFilter: cmd.timeFilter, todayIso: todayIso_() });
      if (!incs.length) {
        appendBot_('<div class="ai-warn">حواله/رسید ورودی مطابق «<b>' + esc_(cmd.query || cmd.raw) + '</b>» پیدا نشد.</div>');
        return;
      }
      appendBot_(
        '<div class="ai-lead"><b>' + esc_(num_(incs.length, 0)) + ' رسید ورودی</b> پیدا شد:</div>' +
        incs.slice(0, 8).map(incCardHtml_).join('') +
        (incs.length > 8 ? '<div class="ai-tiny">و ' + esc_(num_(incs.length - 8, 0)) + ' رسید دیگر...</div>' : '')
      );
      return;
    }

    if (cmd.intent === 'daily_report') {
      // اعمال فیلترهای قابل تنظیم در تب گزارش روزانه
      var df = document.getElementById('dailyFrom');
      var dt = document.getElementById('dailyTo');
      var db = document.getElementById('dailyBrand');
      if (typeof window.updateBrandFilters === 'function') { try { window.updateBrandFilters(); } catch (e) {} }
      if (df) df.value = (cmd.from !== null && cmd.from !== undefined) ? String(cmd.from) : '';
      if (dt) dt.value = (cmd.to !== null && cmd.to !== undefined) ? String(cmd.to) : '';
      if (db) db.value = cmd.brand || '';
      if (typeof window.renderDaily === 'function') { try { window.renderDaily(); } catch (e) {} }

      var filtered = Core.filterDailyItems(st.items || [], {
        from: cmd.from, to: cmd.to, brand: cmd.brand, size: cmd.size, grade: cmd.grade
      });
      var sumM2 = filtered.reduce(function (s, i) { return s + (Number(i.stockM2) || 0); }, 0);
      var dayNote = (st.dayNotes && st.dayNotes[todayIso_()]) || '';
      var shareTxt = Core.buildDailyShareText(filtered, {
        header: headerName_(),
        dateLabel: dateLbl_(todayIso_()),
        from: cmd.from, to: cmd.to, brand: cmd.brand, size: cmd.size, grade: cmd.grade,
        dayNote: dayNote,
        fmt: num_
      });
      var rc = resolveRecipient_(cmd.recipient, '', '');
      var noteExtra = (cmd.size || cmd.grade)
        ? '<div class="ai-tiny">توجه: فیلتر سایز/درجه در متن گزارش بالا اعمال شده است (جدول چاپی تب گزارش روزانه بر اساس متراژ و شرکت فیلتر می‌شود).</div>'
        : '';
      var leadMsg = 'گزارش موجودی روزانه آماده است: <b>' + esc_(num_(filtered.length, 0)) + ' قلم</b> — <b>' + esc_(num_(sumM2)) + ' متر مربع</b>.';
      if (cmd.action === 'print') leadMsg += ' برای چاپ/PDF دکمهٔ زیر را بزنید.';
      else if (cmd.action === 'channel') leadMsg += ' برای ارسال به کانال تلگرام دکمهٔ زیر را بزنید.';

      appendBot_(
        '<div class="ai-lead">' + leadMsg + '</div>' +
        noteExtra +
        buildShareCardHtml_({
          title: 'گزارش موجودی روزانه',
          text: shareTxt,
          phone: rc.phone,
          candidates: rc.candidates,
          recipientLabel: rc.label,
          via: cmd.recipient && cmd.recipient.via,
          isDaily: true
        })
      );
      return;
    }

    if (cmd.intent === 'send_message') {
      if (cmd.target === 'waybill') {
        var wbHits = Core.searchWaybills(st, cmd.query || '', { ref: cmd.ref });
        if (!wbHits.length) {
          appendBot_('<div class="ai-warn">حواله‌ای مطابق «<b>' + esc_(cmd.query || cmd.raw) + '</b>» برای ارسال پیدا نشد.</div>');
          return;
        }
        var wb = wbHits[0];
        var rcWb = resolveRecipient_(cmd.recipient, wb.phone, wb.customer);
        var txtWb = Core.buildWaybillShareText(wb, st.items || [], {
          header: headerName_(),
          dateLabel: dateLbl_(wb.date),
          fmt: num_
        });
        appendBot_(
          buildShareCardHtml_({
            title: 'ارسال حواله ' + (wb.no || '—') + ' (' + (wb.customer || '—') + ')',
            text: txtWb,
            phone: rcWb.phone,
            candidates: rcWb.candidates,
            recipientLabel: rcWb.label,
            via: cmd.recipient && cmd.recipient.via
          })
        );
        return;
      }
      // ارسال موجودی کالا
      var itFound = Core.findItems(st.items || [], cmd.query || '', { includeArchived: false });
      if (!itFound.matches.length) {
        appendBot_('<div class="ai-warn">کالایی مطابق «<b>' + esc_(cmd.query) + '</b>» برای ارسال پیدا نشد.</div>');
        return;
      }
      var listIt = itFound.matches.slice(0, 12).map(function (m) { return m.item; });
      var rcIt = resolveRecipient_(cmd.recipient, '', '');
      var txtIt = Core.buildItemShareText(listIt, {
        header: headerName_(),
        dateLabel: dateLbl_(todayIso_()),
        fmt: num_
      });
      appendBot_(
        buildShareCardHtml_({
          title: 'ارسال استعلام موجودی (' + num_(listIt.length, 0) + ' قلم)',
          text: txtIt,
          phone: rcIt.phone,
          candidates: rcIt.candidates,
          recipientLabel: rcIt.label,
          via: cmd.recipient && cmd.recipient.via
        })
      );
      return;
    }

    // استعلام پیش‌فرض کالا
    var foundItems = Core.findItems(st.items || [], cmd.query || cmd.raw, { includeArchived: cmd.includeArchived });
    if (!foundItems.matches.length) {
      // اگر کالا نبود ولی یک حواله با آن شماره/مشتری وجود داشت، همان را پیشنهاد بده!
      var fallbackWb = Core.searchWaybills(st, cmd.raw, {});
      var fallbackInc = Core.searchIncomings(st, cmd.raw, {});
      if (fallbackWb.length || fallbackInc.length) {
        var partsFb = ['<div class="ai-lead">کالایی با این نام پیدا نشد، اما این اسناد مشابه بودند:</div>'];
        partsFb = partsFb.concat(fallbackWb.slice(0, 4).map(wbCardHtml_), fallbackInc.slice(0, 3).map(incCardHtml_));
        appendBot_(partsFb.join(''));
        return;
      }
      appendBot_(
        '<div class="ai-warn">چیزی مطابق «<b>' + esc_(cmd.raw) + '</b>» پیدا نشد. نام طرح، کد کالا، سایز یا شماره حواله را بنویسید، یا روی «راهنما» بزنید.</div>'
      );
      return;
    }

    var totalMatchM2 = foundItems.matches.reduce(function (s, m) { return s + (Number(m.item.stockM2) || 0); }, 0);
    var headLine = '<b>' + esc_(num_(foundItems.matches.length, 0)) + ' کالا</b> پیدا شد' +
      (foundItems.usedArchived ? ' (از بایگانی)' : '') +
      (foundItems.matches.length > 1 ? (' · جمع: <b>' + esc_(num_(totalMatchM2)) + ' متر مربع</b>') : '') + ':';
    appendBot_(
      '<div class="ai-lead">' + headLine + '</div>' +
      foundItems.matches.slice(0, 10).map(function (m) { return itemCardHtml_(m.item); }).join('') +
      (foundItems.matches.length > 10 ? '<div class="ai-tiny">و ' + esc_(num_(foundItems.matches.length - 10, 0)) + ' کالای دیگر...</div>' : '')
    );
  }

  // ---- رویدادهای دکمه‌های داخل پیام‌ها (بدون inline onclick) ----
  function onMsgAction_(e) {
    var btn = e.target.closest('button[data-action]');
    if (!btn) return;
    var act = btn.getAttribute('data-action');
    var id = btn.getAttribute('data-id') || '';
    var st = getState_();

    if (act === 'wiz-pick') {
      var wk = wizIdx_(btn.getAttribute('data-key'));
      var wv = btn.getAttribute('data-val') || '';
      if (wk < 0) return;
      if (ctx.wiz && ctx.wiz.active) { wizSubmit_(wk, wv); return; }
      var rWz = wizApplyValue_(WIZ_STEPS[wk], wv);
      if (rWz.ok) appendBot_(rWz.html);
      return;
    }
    if (act === 'wiz-skip') { wizSkip_(); return; }
    if (act === 'wiz-back') { wizBack_(); return; }
    if (act === 'wiz-exit') { wizExit_(); return; }
    if (act === 'wiz-review') { wizReview_(); return; }
    if (act === 'wiz-fresh') { wizStart_(true); return; }
    if (act === 'wb-dictate') { startDictation_('waybill', false); return; }

    if (act === 'go-tab') {
      var tab = btn.getAttribute('data-tab');
      if (tab && typeof window.switchTab === 'function') window.switchTab(tab);
      dock_();
      return;
    }


    if (act === 'go-section') {
      handleCommand_({ intent:'navigate', section:btn.getAttribute('data-section') || 'whmap', label:'نقشه و جایگاه‌های انبار', tab:'more', more:'whmap', action:'', focus:'' });
      return;
    }
    if (act === 'breakage-print') {
      dock_();
      if (typeof window.printBreakage === 'function') window.printBreakage();
      return;
    }
    if (act === 'placement-suggest-item') {
      var sugItem = (st.items || []).find(function (x) { return x.id === id; });
      if (sugItem) appendBot_(placementSuggestHtml_(sugItem));
      return;
    }
    if (act === 'placement-prepare') {
      var prepItem = (st.items || []).find(function (x) { return x.id === id; });
      if (prepItem) appendBot_(placementPrepareHtml_(prepItem, btn.getAttribute('data-code') || ''));
      return;
    }
    if (act === 'placement-cancel') {
      appendBot_('<div class="ai-note">باشه عزیزم، هیچ جایگاهی ثبت نشد.</div>');
      return;
    }
    if (act === 'placement-confirm') {
      var confItem = (st.items || []).find(function (x) { return x.id === id; });
      var confCode = btn.getAttribute('data-code') || '';
      if (!confItem || !/^(BR|BL|CR|CL|A|D)(10|[1-9])$/.test(confCode)) return;
      var curCells = Core.parseLocationCells(confItem.location || '');
      if (curCells.indexOf(confCode) !== -1) {
        appendBot_('<div class="ai-ok">✓ «' + esc_(confItem.name) + '» از قبل در جایگاه ' + esc_(confCode) + ' هست.</div>');
        return;
      }
      confItem.location = curCells.length ? (curCells.join(' + ') + ' + ' + confCode) : confCode;
      confItem.cellStock = confItem.cellStock || {};
      if (!curCells.length) confItem.cellStock[confCode] = Number(confItem.stockM2) || 0;
      else if (!(confCode in confItem.cellStock)) confItem.cellStock[confCode] = 0;
      var savedPlace = true;
      if (typeof window.saveState === 'function') savedPlace = window.saveState() !== false;
      if (typeof window.renderAll === 'function') window.renderAll();
      appendBot_('<div class="ai-ok">✓ با تأیید تو ثبت شد: «' + esc_(confItem.name) + '» در جایگاه <b>' + esc_(confCode) + '</b> قرار گرفت.</div>' +
        '<div class="ai-acts"><button type="button" class="ai-btn" data-action="go-section" data-section="whmap">دیدن روی نقشه</button></div>');
      if (!savedPlace) toast_('جایگاه روی صفحه ثبت شد ولی ذخیره‌سازی ناموفق بود');
      return;
    }

    if (act === 'item-kardex') {
      dock_();
      if (typeof window.itemKardex === 'function') window.itemKardex(id);
      return;
    }

    if (act === 'item-go') {
      var code = btn.getAttribute('data-code') || '';
      dock_();
      if (typeof window.goItem === 'function') window.goItem(code);
      return;
    }

    if (act === 'item-add-wb') {
      var box = btn.closest('.ai-card')?.querySelector('[data-add-box="' + id.replace(/"/g, '') + '"]');
      if (box) {
        var show = box.style.display === 'none';
        box.style.display = show ? 'flex' : 'none';
        if (show) { var qi = box.querySelector('.ai-inline-qty'); if (qi) qi.focus(); }
      }
      return;
    }

    if (act === 'item-add-confirm') {
      var card = btn.closest('.ai-card');
      var qty = parseFloat(Core.toEnDigits(card?.querySelector('.ai-inline-qty')?.value || ''));
      var unit = card?.querySelector('.ai-inline-unit')?.value || 'carton';
      if (!(qty > 0)) { toast_('تعداد معتبر وارد کنید'); return; }
      var it = (st.items || []).find(function (x) { return x.id === id; });
      if (typeof window.switchTab === 'function') window.switchTab('newwaybill');
      setMode_('waybill');
      var r = addItemToWbForm_(it, qty, unit);
      if (!r.ok) appendBot_('<div class="ai-warn">' + esc_(r.error) + '</div>');
      else {
        appendBot_(
          '<div class="ai-ok">✓ <b>' + esc_(num_(qty)) + ' ' + esc_(unitFa_(unit)) + '</b> از «' + esc_(it.name) + '» به حواله اضافه شد (' + esc_(num_(r.reqM2)) + ' متر).' +
          (r.overStock ? ' <span class="ai-badge ai-badge-err">بیش از موجودی!</span>' : '') + '</div>' +
          wbStatusCardHtml_('وضعیت فرم حواله خروجی', false)
        );
      }
      return;
    }

    if (act === 'item-share') {
      var itS = (st.items || []).find(function (x) { return x.id === id; });
      if (!itS) return;
      var txt = Core.buildItemShareText([itS], { header: headerName_(), dateLabel: dateLbl_(todayIso_()), fmt: num_ });
      appendBot_(buildShareCardHtml_({ title: 'ارسال موجودی: ' + (itS.name || itS.code), text: txt }));
      return;
    }

    if (act === 'wb-pick-item') {
      var cid = btn.getAttribute('data-cid');
      var info = ctx.pendingChoices[cid];
      var picked = (st.items || []).find(function (x) { return x.id === id; });
      if (!info || !picked) return;
      if (typeof window.switchTab === 'function') window.switchTab('newwaybill');
      setMode_('waybill');
      var rr = addItemToWbForm_(picked, info.qty, info.unit);
      if (!rr.ok) appendBot_('<div class="ai-warn">' + esc_(rr.error) + '</div>');
      else {
        delete ctx.pendingChoices[cid];
        var g = gradeLbl_(picked.grade);
        appendBot_(
          '<div class="ai-ok">✓ <b>' + esc_(num_(info.qty)) + ' ' + esc_(unitFa_(info.unit)) + '</b> از «' + esc_(picked.name) + (g ? ' — درجه ' + esc_(g) : '') + '» به حواله اضافه شد.</div>' +
          wbStatusCardHtml_('وضعیت فرم حواله خروجی', false)
        );
        wizItemsFollow_();
      }
      return;
    }

    if (act === 'wb-pick-location') {
      answerWbLocation_(btn.getAttribute('data-code') || '');
      return;
    }

    if (act === 'wb-location-cancel') {
      cancelWbLocationAsk_();
      return;
    }

    if (act === 'wb-goto-form') {
      showDictationForm_('waybill');
      dock_();
      return;
    }

    if (act === 'inc-goto-form') {
      showDictationForm_('incoming');
      dock_();
      return;
    }

    if (act === 'inc-confirm-save') {
      var beforeInc = (st.incomings || []).length;
      if (typeof window.saveIncoming === 'function') window.saveIncoming();
      var afterInc = getState_().incomings || [];
      if (afterInc.length > beforeInc) {
        setMode_('idle');
        appendBot_('<div class="ai-ok">✓ حواله ورودی با تأیید تو ثبت شد و موجودی به‌روزرسانی گردید!</div>' + incCardHtml_(afterInc[0]));
      } else {
        appendBot_('<div class="ai-warn">حواله ورودی ثبت نشد؛ پیام بالای صفحه یا کادرهای فرم را بررسی کن (مثلاً متراژ هر کارتن).</div>');
      }
      return;
    }

    if (act === 'wb-clear-form') {
      ctx.wbLocationAsk = null;
      clearWbForm_();
      appendBot_('<div class="ai-ok">✓ فرم حواله پاک شد.</div>');
      return;
    }

    if (act === 'wb-confirm-save') {
      var beforeLen = (st.waybills || []).length;
      var noVal = (document.getElementById('wbNo')?.value || '').trim();
      if (typeof window.saveWaybill === 'function') window.saveWaybill();
      var afterWbs = getState_().waybills || [];
      if (afterWbs.length > beforeLen) {
        var created = afterWbs.find(function (w) { return String(w.no) === noVal; }) || afterWbs[afterWbs.length - 1];
        setMode_('idle');
        appendBot_(
          '<div class="ai-ok">✓ حواله با موفقیت ثبت شد و موجودی به‌روزرسانی گردید!</div>' +
          (created ? wbCardHtml_(created) : '')
        );
      } else {
        appendBot_('<div class="ai-warn">حواله ثبت نشد؛ لطفاً پیام بالای صفحه یا کادرهای فرم را بررسی کنید (مثلاً شماره تکراری یا موجودی ناکافی).</div>');
      }
      return;
    }

    if (act === 'wb-view') {
      dock_();
      if (typeof window.openWaybillView === 'function') window.openWaybillView(id);
      return;
    }

    if (act === 'wb-load') {
      var wbL = (st.waybills || []).find(function (w) { return w.id === id; });
      openLoadingForWb_(wbL, null);
      return;
    }

    if (act === 'wb-load-prefill') {
      var pid = btn.getAttribute('data-pid');
      var ldInfo = ctx.pendingChoices[pid];
      if (!ldInfo) return;
      var wbP = (st.waybills || []).find(function (w) { return w.id === ldInfo.wbId; });
      openLoadingForWb_(wbP, ldInfo.lines);
      return;
    }

    if (act === 'wb-print') {
      dock_();
      if (typeof window.printReceipt === 'function') window.printReceipt(id, false);
      return;
    }

    if (act === 'wb-share') {
      var wbS = (st.waybills || []).find(function (w) { return w.id === id; });
      if (!wbS) return;
      var rc = resolveRecipient_(null, wbS.phone, wbS.customer);
      var wtxt = Core.buildWaybillShareText(wbS, st.items || [], { header: headerName_(), dateLabel: dateLbl_(wbS.date), fmt: num_ });
      appendBot_(buildShareCardHtml_({
        title: 'ارسال حواله ' + (wbS.no || '—') + ' (' + (wbS.customer || '—') + ')',
        text: wtxt,
        phone: rc.phone,
        candidates: rc.candidates,
        recipientLabel: rc.label
      }));
      return;
    }

    if (act === 'inc-view') {
      dock_();
      if (typeof window.incView === 'function') window.incView(id);
      else {
        var rInc = (st.incomings || []).find(function (x) { return x.id === id; });
        if (rInc && typeof window.printIncoming === 'function') window.printIncoming(rInc);
      }
      return;
    }

    if (act === 'inc-edit') {
      dock_();
      if (typeof window.incEdit === 'function') window.incEdit(id);
      return;
    }

    if (act === 'share-pick-phone') {
      var cardP = btn.closest('.ai-share-card');
      var inpP = cardP && cardP.querySelector('.ai-share-phone');
      if (inpP) inpP.value = btn.getAttribute('data-phone') || '';
      toast_('شماره انتخاب شد');
      return;
    }

    if (act === 'share-wa' || act === 'share-sms' || act === 'share-copy' || act === 'share-native' || act === 'daily-channel') {
      var sCard = btn.closest('.ai-share-card');
      var phoneStr = (sCard && sCard.querySelector('.ai-share-phone')?.value) || '';
      var msgText = (sCard && sCard.querySelector('.ai-share-text')?.value) || '';

      if (act === 'share-copy') {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(msgText).then(function () { toast_('متن کپی شد'); }, function () { toast_('کپی پشتیبانی نمی‌شود'); });
        } else {
          toast_('کپی در این مرورگر پشتیبانی نمی‌شود');
        }
        return;
      }
      if (act === 'share-native') {
        if (navigator.share) {
          try { navigator.share({ text: msgText }).catch(function () {}); } catch (err) {}
        } else if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(msgText).then(function () { toast_('متن کپی شد'); });
        } else {
          toast_('اشتراک‌گذاری مستقیم پشتیبانی نمی‌شود');
        }
        return;
      }
      if (act === 'daily-channel') {
        var webhook = String((st.settings && st.settings.webhookUrl) || '').trim();
        if (!webhook) { toast_('ابتدا آدرس کانال (webhook) را در تنظیمات وارد کنید'); return; }
        if (typeof window.sendToChannel === 'function') {
          window.sendToChannel({ type: 'stock', text: msgText });
          toast_('گزارش موجودی به کانال ارسال شد');
        }
        return;
      }
      var np = Core.normalizeIranPhone(phoneStr);
      if (!np) {
        toast_('لطفاً شماره مشتری معتبر وارد کنید (مثلاً 0913...)');
        var pi = sCard && sCard.querySelector('.ai-share-phone');
        if (pi) pi.focus();
        return;
      }
      if (act === 'share-wa') {
        var waUrl = 'https://wa.me/' + encodeURIComponent(np.wa) + '?text=' + encodeURIComponent(msgText);
        window.open(waUrl, '_blank', 'noopener,noreferrer');
      } else {
        window.location.href = 'sms:' + np.sms + '?body=' + encodeURIComponent(msgText);
      }
      return;
    }

    if (act === 'daily-print') {
      if (typeof window.switchTab === 'function') window.switchTab('daily');
      dock_();
      if (typeof window.printDaily === 'function') window.printDaily();
      return;
    }

    if (act === 'daily-open') {
      if (typeof window.switchTab === 'function') window.switchTab('daily');
      dock_();
      return;
    }
  }

  // ---- ورودی صوتی فارسی: شنیدن پیوسته ----
  // باز کردن MOBO میکروفن را خودکار روشن می‌کند و تا «تمام شد»/توقف دستی باز می‌ماند؛
  // مرورگر گوشی گاهی خودش قطع می‌کند، پس در onend/onerror با مکث کوتاه خودکار دوباره باز می‌شود
  // (جز خطای اجازهٔ میکروفن و توقف دستی). MOBO وسط شنیدن ساکت است.
  function syncMicUI_(statusText) {
    var listening = Boolean(ctx.micWanted);
    var micBtn = document.getElementById('aiMicBtn');
    if (micBtn) {
      micBtn.classList.toggle('listening', listening);
      micBtn.setAttribute('aria-pressed', listening ? 'true' : 'false');
      micBtn.setAttribute('title', listening ? 'میکروفن باز است؛ برای بستن بزن' : 'میکروفن پیوسته: روشن/خاموش');
    }
    var stopBtn = document.getElementById('aiMicStopBtn');
    if (stopBtn) stopBtn.style.display = listening ? '' : 'none';
    var fab = document.getElementById('aiFab');
    if (fab) {
      fab.classList.toggle('listening', listening);
      fab.setAttribute('aria-label', listening ? 'MOBO در حال گوش دادن است' : 'باز کردن MOBO');
    }
    var dot = document.getElementById('aiFabListenDot');
    if (dot) dot.style.display = listening ? '' : 'none';
    var sub = document.getElementById('aiSubText');
    if (sub) {
      sub.textContent = statusText || (listening
        ? '🔴 گوش می‌دم و ساکتم؛ تندتند بگو، آخرش «تمام شد»'
        : 'کنارتم عزیزم؛ روی میکروفن بزن تا پیوسته گوش بدم');
    }
  }

  function scheduleMicRestart_() {
    if (!ctx.micWanted || ctx.micRestartTimer) return;
    if (ctx.micErrorCount > 8) {
      ctx.micWanted = false;
      syncMicUI_('میکروفن چند بار قطع شد؛ روی میکروفن بزن تا دوباره باز شود');
      toast_('میکروفن قطع شد؛ دوباره روی میکروفن بزن');
      return;
    }
    var delay = ctx.micErrorCount > 0
      ? Math.min(250 * Math.pow(2, ctx.micErrorCount - 1), 2000)
      : 120;
    syncMicUI_('🔴 گوش می‌دم و ساکتم؛ تندتند بگو، آخرش «تمام شد»');
    ctx.micRestartTimer = setTimeout(function () {
      ctx.micRestartTimer = null;
      launchRecognition_();
    }, delay);
  }

  function launchRecognition_() {
    if (!ctx.micWanted || ctx.micActive) return false;
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      ctx.micWanted = false;
      syncMicUI_('میکروفن در این مرورگر نیست؛ تایپ کن عزیزم');
      return false;
    }
    var rec;
    try { rec = new SR(); } catch (e) {
      ctx.micWanted = false;
      syncMicUI_('میکروفن در این مرورگر باز نشد؛ تایپ کن عزیزم');
      return false;
    }
    rec.lang = 'fa-IR';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    ctx.micRec = rec;
    ctx.micActive = true;
    syncMicUI_();
    rec.onstart = function () {
      if (ctx.micRec === rec) syncMicUI_();
    };
    rec.onresult = function (e) {
      if (ctx.micRec !== rec) return;
      ctx.micErrorCount = 0;
      var interim = '';
      var results = e.results || [];
      for (var i = e.resultIndex || 0; i < results.length; i++) {
        var res = results[i];
        var transcript = (res && res[0] && res[0].transcript || '').trim();
        if (!transcript) continue;
        if (res.isFinal) handleVoiceTranscript_(transcript);
        else interim = transcript;
      }
      if (interim && ctx.micWanted) syncMicUI_('🔴 ' + interim);
      else if (ctx.micWanted) syncMicUI_();
    };
    rec.onerror = function (e) {
      if (ctx.micRec !== rec) return;
      var err = (e && e.error) || '';
      ctx.micActive = false;
      if (err === 'not-allowed' || err === 'service-not-allowed') {
        // خطای اجازه: بازگشایی خودکار بی‌فایده است؛ کاربر باید اجازه بدهد
        ctx.micWanted = false;
        ctx.micRec = null;
        syncMicUI_('اجازهٔ میکروفن داده نشد؛ از تنظیمات مرورگر اجازه بده و دوباره روی میکروفن بزن');
        toast_('اجازهٔ میکروفن داده نشد');
        return;
      }
      if (!ctx.micWanted) return;
      ctx.micErrorCount++;
      scheduleMicRestart_();
    };
    rec.onend = function () {
      if (ctx.micRec !== rec) return;
      ctx.micActive = false;
      ctx.micRec = null;
      if (ctx.micWanted) scheduleMicRestart_();
      else syncMicUI_();
    };
    try {
      rec.start();
    } catch (err) {
      ctx.micActive = false;
      ctx.micRec = null;
      if (ctx.micWanted) { ctx.micErrorCount++; scheduleMicRestart_(); }
      return false;
    }
    return true;
  }

  function startListening_() {
    ensureUI_();
    if (ctx.micWanted && (ctx.micActive || ctx.micRestartTimer)) { syncMicUI_(); return true; }
    ctx.micWanted = true;
    ctx.micErrorCount = 0;
    stopSpeak_(); // MOBO ساکت می‌شود تا صدای خودش را نشنود
    return launchRecognition_();
  }

  function stopListening_(reason) {
    ctx.micWanted = false;
    if (ctx.micRestartTimer) { clearTimeout(ctx.micRestartTimer); ctx.micRestartTimer = null; }
    var rec = ctx.micRec;
    ctx.micRec = null;
    ctx.micActive = false;
    if (rec) {
      try { if (typeof rec.abort === 'function') rec.abort(); else rec.stop(); } catch (e) {}
    }
    syncMicUI_(reason === 'finish' ? 'تمام شد؛ خلاصه را ببین و خودت تأیید بزن' : undefined);
  }

  function toggleMic_() {
    if (ctx.micWanted) {
      stopListening_('manual');
      toast_('میکروفن بسته شد');
    } else {
      if (startListening_()) toast_('گوش می‌دم عزیزم؛ تندتند بگو');
    }
  }

  function handleVoiceTranscript_(transcript) {
    var clean = String(transcript || '').replace(/\s+/g, ' ').trim();
    if (!clean) return;
    var now = Date.now();
    // بعضی گوشی‌ها بعد از بازگشایی خودکار، آخرین جمله را تکرار می‌کنند
    if (clean === ctx.micLastFinal && now - ctx.micLastFinalAt < 900) return;
    ctx.micLastFinal = clean;
    ctx.micLastFinalAt = now;
    ctx.lastVoice = true;
    var norm = Core.normFa(clean);
    if (/^(?:میکروفن\s+(?:رو\s+|را\s+)?(?:ببند|قطع\s+کن|خاموش\s+کن)|قطع\s+کن|ساکت\s+شو)$/.test(norm)) {
      appendUser_(clean);
      stopListening_('manual');
      appendBot_('<div class="ai-note">باشه عزیزم، میکروفن را بستم.</div>');
      return;
    }
    if (!ctx.dictation && !ctx.wbLocationAsk && /^(?:تمام\s+شد|تموم\s+شد)$/.test(norm)) {
      appendUser_(clean);
      stopListening_('finish');
      appendBot_('<div class="ai-note">تمام شد عزیزم؛ میکروفن را بستم.</div>');
      return;
    }
    ask(clean, { voice: true });
  }

  // ---- فشرده‌سازی و خواندن عکس حواله با Gemini ----
  function compressImageFile_(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('خواندن فایل تصویر ناموفق بود')); };
      reader.onload = function () {
        var dataUrl = String(reader.result || '');
        var origMime = (file && file.type && /^image\/(jpeg|png|webp)$/i.test(file.type)) ? file.type.toLowerCase() : 'image/jpeg';
        var b64Raw = dataUrl.replace(/^data:[^;]+;base64,/, '');
        if (typeof Image === 'undefined') {
          resolve({ mimeType: origMime, imageBase64: b64Raw });
          return;
        }
        var img = new Image();
        var settled = false;
        var fallback = function () {
          if (settled) return;
          settled = true;
          resolve({ mimeType: origMime, imageBase64: b64Raw });
        };
        var tmr = setTimeout(fallback, 1500);
        img.onerror = function () { clearTimeout(tmr); fallback(); };
        img.onload = function () {
          clearTimeout(tmr);
          if (settled) return;
          settled = true;
          try {
            var maxW = 1600;
            var w = img.naturalWidth || img.width || 0;
            var h = img.naturalHeight || img.height || 0;
            if (!w || !h) { resolve({ mimeType: origMime, imageBase64: b64Raw }); return; }
            var scale = w > maxW ? (maxW / w) : 1;
            var cw = Math.max(1, Math.round(w * scale));
            var ch = Math.max(1, Math.round(h * scale));
            var canvas = document.createElement('canvas');
            canvas.width = cw;
            canvas.height = ch;
            var c2d = canvas.getContext('2d');
            if (!c2d) { resolve({ mimeType: origMime, imageBase64: b64Raw }); return; }
            c2d.drawImage(img, 0, 0, cw, ch);
            var outUrl = canvas.toDataURL('image/jpeg', 0.82);
            var outB64 = String(outUrl || '').replace(/^data:[^;]+;base64,/, '');
            if (outB64 && outB64.length > 32) resolve({ mimeType: 'image/jpeg', imageBase64: outB64 });
            else resolve({ mimeType: origMime, imageBase64: b64Raw });
          } catch (e) {
            resolve({ mimeType: origMime, imageBase64: b64Raw });
          }
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  function updateOcrCapUI_(cap) {
    if (!cap) return;
    var limit = Number(cap.limit != null ? cap.limit : cap.cloudflareDailyLimit);
    var remaining = Number(cap.remainingToday != null ? cap.remainingToday : cap.cloudflareRemainingToday);
    if (!isFinite(limit) || !isFinite(remaining)) return;
    var text = 'پشتیبان کلادفلر امروز: ' + num_(remaining, 0) + ' از ' + num_(limit, 0) +
      ' مانده (موتور اول Gemini است؛ کلادفلر فقط پشتیبان کم‌سقف است تا سهمیه کاشی‌چین حفظ شود)';
    document.querySelectorAll('.ocr-cap').forEach(function (el) { el.textContent = text; });
    ctx.ocrCap = { limit: limit, remainingToday: remaining };
    var orEnabled = cap.openrouterEnabled != null ? cap.openrouterEnabled : cap.enabled;
    var orRemaining = cap.openrouterRemainingToday != null ? cap.openrouterRemainingToday
      : (cap.openrouter && cap.openrouter.remainingToday);
    if (orEnabled != null) {
      var privacyText = orEnabled
        ? '⚠ پشتیبان رایگان OpenRouter با فعال‌سازی صریح مدیر روشن است؛ اگر Gemini خطا بدهد عکس حواله (با دادهٔ مشتری) ممکن است به OpenRouter برود. ماندهٔ امروز: ' +
            num_(Number(orRemaining) || 0, 0) + ' از ' + num_(50, 0)
        : '⚠ پشتیبان رایگان OpenRouter خاموش است، چون برای دادهٔ محرمانه/شخصی مناسب نیست و حواله نام و تلفن مشتری دارد؛ فقط با فعال‌سازی صریح مدیر در سرور روشن می‌شود.';
      document.querySelectorAll('.ocr-privacy').forEach(function (el) { el.textContent = privacyText; });
    }
  }

  function ocrSummaryEl_(direction) {
    return document.getElementById(direction === 'incoming' ? 'inOcrSummary' : 'wbOcrSummary');
  }

  function setOcrSummary_(direction, html) {
    var el = ocrSummaryEl_(direction);
    if (!el) return;
    el.innerHTML = html;
    el.hidden = !html;
  }

  function ocrFieldRows_(direction, fields) {
    var defs = direction === 'incoming'
      ? [['no', 'شماره رسید'], ['supplier', 'شرکت / تأمین‌کننده'], ['dateShamsi', 'تاریخ'],
         ['driver', 'راننده و ماشین'], ['notes', 'توضیح']]
      : [['no', 'شماره حواله'], ['customer', 'مشتری'], ['city', 'شهر مقصد'],
         ['dateShamsi', 'تاریخ'], ['phone', 'تلفن مشتری'], ['colleague', 'همکار'],
         ['driverName', 'راننده'], ['driverPhone', 'تلفن راننده'], ['driverInfo', 'ماشین / پلاک']];
    return defs.filter(function (d) { return fields && fields[d[0]]; })
      .map(function (d) { return '<li><b>' + esc_(d[1]) + ':</b> ' + esc_(fields[d[0]]) + '</li>'; }).join('');
  }

  function ocrSummaryHtml_(direction, data, extraNotes) {
    var fields = (data && data.fields) || {};
    var lines = (data && Array.isArray(data.lines)) ? data.lines : [];
    var lineRows = lines.map(function (ln) {
      var label = [ln.name, ln.code ? ('کد ' + ln.code) : ''].filter(Boolean).join(' · ') || ln.query || 'کالا';
      return '<li><b>' + esc_(label) + ':</b> ' + esc_(num_(ln.qty)) + ' ' + esc_(unitFa_(ln.unit)) + '</li>';
    }).join('');
    var notes = [];
    if (data && data.notes) notes.push(data.notes);
    (extraNotes || []).forEach(function (n) { if (n) notes.push(n); });
    return '<div class="ocr-summary-title">✓ عکس حواله ' +
      (direction === 'incoming' ? 'ورودی' : 'خروجی') + ' خوانده شد؛ فرم جلوت پر و روشن شده است</div>' +
      (ocrFieldRows_(direction, fields) ? '<ul>' + ocrFieldRows_(direction, fields) + '</ul>' : '<div>فیلد سربرگ خوانایی پیدا نشد.</div>') +
      (lineRows ? '<div><b>ردیف‌های کالا:</b></div><ul>' + lineRows + '</ul>' : '<div>ردیف کالای خوانایی پیدا نشد؛ ردیف‌ها را دستی کامل کن.</div>') +
      (notes.length ? '<div>⚠ ' + notes.map(function (n) { return esc_(n); }).join('<br>⚠ ') + '</div>' : '') +
      (ctx.ocrCap ? '<div>پشتیبان کلادفلر امروز: <b>' + esc_(num_(ctx.ocrCap.remainingToday, 0)) + ' از ' + esc_(num_(ctx.ocrCap.limit, 0)) + ' مانده</b></div>' : '') +
      '<div><b>ثبت خودکار انجام نشده است.</b> همهٔ عددها و نام‌ها را با کاغذ چک و اصلاح کن؛ بعد خودت دکمهٔ ثبت فرم را بزن.</div>';
  }

  function normalizeOcrData_(direction, data) {
    var d = data || {};
    var f = Object.assign({}, d.fields || {});
    if (!f.city && f.destination) f.city = f.destination;
    if (direction === 'incoming') {
      if (!f.supplier && f.customer) f.supplier = f.customer;
      f.driver = [f.driverName, f.driverPhone, f.driverInfo].filter(Boolean).join(' · ');
      f.notes = [f.notes, f.reason, f.city ? ('مقصد: ' + f.city) : ''].filter(Boolean).join(' · ');
    }
    d.fields = f;
    d.lines = Array.isArray(d.lines) ? d.lines : [];
    return d;
  }

  function ensureOcrFormInputs_() {
    if (document.querySelector('.ocr-cap')) refreshServerStatus_();
    document.querySelectorAll('.ocr-waybill-input').forEach(function (input) {
      if (input.dataset.ocrBound) return;
      input.dataset.ocrBound = '1';
      input.addEventListener('change', function (e) {
        var f = e.target && e.target.files && e.target.files[0];
        var host = input.closest ? input.closest('[data-ocr-direction]') : null;
        var direction = host && host.getAttribute('data-ocr-direction') === 'incoming' ? 'incoming' : 'outgoing';
        input.value = '';
        if (f) handleImageFile(f, { direction: direction, source: 'form' });
      });
    });
  }

  async function handleImageFile(file, opts) {
    ensureUI_();
    ensureOcrFormInputs_();
    opts = opts || {};
    var direction = opts.direction === 'incoming' ||
      (!opts.direction && ((ctx.dictation && ctx.dictation.kind === 'incoming') || ctx.mode === 'incoming'))
      ? 'incoming' : 'outgoing';
    var fromForm = opts.source === 'form';
    var sheet = document.getElementById('aiSheet');
    if (!fromForm && sheet && sheet.style.display === 'none') sheet.style.display = 'flex';
    if (!file) return null;

    function fail_(msg) {
      ctx.activeEngineTag = '';
      setOcrSummary_(direction, '<div class="ocr-summary-title">عکس حواله خوانده نشد</div><div>' + esc_(msg) + '</div>');
      appendBot_('<div class="ai-warn">' + esc_(msg) + '</div>',
        { speakText: 'عکس حواله خوانده نشد عزیزم؛ پیام روی فرم را ببین.' });
      return null;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return fail_('اتصال اینترنت برقرار نیست؛ خواندن عکس حواله کاغذی نیاز به اینترنت دارد.');
    }
    var token = await getAuthToken_();
    if (!token) {
      return fail_('برای خواندن عکس حواله، ابتدا با حساب مدیر در اتصال آنلاین وارد شوید.');
    }
    appendUser_('📷 عکس حواله ' + (direction === 'incoming' ? 'ورودی' : 'خروجی') + ': ' + (file.name || 'تصویر'));
    setOcrSummary_(direction, '<div class="ocr-summary-title">در حال خواندن عکس حواله با MOBO…</div><div>فرم هنوز ثبت نشده است.</div>');
    ctx.activeEngineTag = '';
    var pending = appendBot_('<div class="ai-thinking">در حال خواندن تصویر حواله با MOBO...</div>',
      { speakText: 'در حال خواندن عکس حواله‌ام عزیزم.' });
    try {
      var imgData = await compressImageFile_(file);
      var res = await fetchWithTimeout_('/api/assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + token
        },
        body: JSON.stringify({
          kind: 'image',
          direction: direction,
          mimeType: imgData.mimeType,
          imageBase64: imgData.imageBase64,
          catalog: compactCatalog_()
        })
      }, 60000);
      var json = await res.json().catch(function () { return null; });
      if (json && json.ocrCap) {
        var capObj = Object.assign({}, json.ocrCap);
        if (json.ocrLimits && json.ocrLimits.openrouter) {
          capObj.openrouterEnabled = json.ocrLimits.openrouter.enabled;
          capObj.openrouterRemainingToday = json.ocrLimits.openrouter.remainingToday;
        }
        updateOcrCapUI_(capObj);
      }
      if (pending && pending.parentNode) pending.remove();
      if (!res.ok || !json || !json.ok || !json.data) {
        return fail_((json && json.error) || 'خواندن عکس حواله ناموفق بود.');
      }

      var d = normalizeOcrData_(direction, json.data);
      var extraNotes = [];
      ctx.ocrHighlight = true;
      try {
        if (direction === 'incoming') {
          showDictationForm_('incoming');
          setMode_('incoming');
          applyIncFields_(d.fields);
          if (d.lines.length) extraNotes = extraNotes.concat(processLinesForInc_(d.lines).notes || []);
        } else {
          if (typeof window.switchTab === 'function') window.switchTab('newwaybill');
          setMode_('waybill');
          var applied = applyWbFields_(d.fields);
          if (applied.autoPhoneMsg) extraNotes.push(applied.autoPhoneMsg);
          if (d.lines.length) {
            // مثل دیکته: بهترین حدس همان لحظه در فرم می‌نشیند و ابهام در خلاصه گفته می‌شود؛ سؤال وسط کار نیست.
            var lr = processLinesForWb_(d.lines, { dictation: true });
            extraNotes = extraNotes.concat(lr.notes || []);
            lr.errHtml.forEach(function (h) {
              var tmp = document.createElement('div'); tmp.innerHTML = h;
              if (tmp.textContent.trim()) extraNotes.push(tmp.textContent.trim());
            });
          }
        }
      } finally {
        ctx.ocrHighlight = false;
      }

      var summary = ocrSummaryHtml_(direction, d, extraNotes);
      setOcrSummary_(direction, summary);
      var summaryEl = ocrSummaryEl_(direction);
      if (summaryEl && summaryEl.scrollIntoView) {
        try { summaryEl.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) {}
      }
      ctx.activeEngineTag = formatEngineTag_(json.provider, Boolean(json.failover));
      appendBot_(
        '<div class="ai-ok">✓ اطلاعات عکس حواله ' + (direction === 'incoming' ? 'ورودی' : 'خروجی') +
          ' استخراج و در فرم پیش‌پر و روشن شد. ثبت خودکار انجام نشده؛ پیش از ثبت، تمام اعداد را بررسی کن.</div>' +
          (direction === 'incoming'
            ? incStatusCardHtml_('پیش‌نمایش حواله ورودی استخراج‌شده از عکس', false)
            : wbStatusCardHtml_('پیش‌نمایش حواله خروجی استخراج‌شده از عکس', false, true)),
        { speakText: 'عکس حواله خوانده شد عزیزم؛ فرم را ببین، اصلاح کن و خودت ثبت بزن.' }
      );
      ctx.activeEngineTag = '';
      if (fromForm) dock_();
      return d;
    } catch (err) {
      if (pending && pending.parentNode) pending.remove();
      return fail_('خطا در ارسال تصویر به سرور؛ دوباره تلاش کنید.');
    }
  }

  // ---- پنجرهٔ شناور: جابه‌جایی، ذخیرهٔ مکان، جمع‌شدن ----
  var POS_KEY = 'amin_ai_pos_v1';
  var FAB_POS_KEY = 'amin_ai_fabpos_v1';

  function isNarrow_() { return window.innerWidth <= 600; }
  function clamp_(v, min, max) { return Math.min(Math.max(v, min), max); }
  function loadPos_(key) {
    try {
      var p = JSON.parse(localStorage.getItem(key) || 'null');
      if (p && isFinite(p.x) && isFinite(p.y)) return p;
    } catch (e) {}
    return null;
  }
  function savePos_(key, p) {
    try { localStorage.setItem(key, JSON.stringify(p)); } catch (e) {}
  }
  function placeEl_(el, p) {
    var w = el.offsetWidth || 96;
    var h = el.offsetHeight || 44;
    el.style.left = clamp_(p.x, 4, Math.max(4, window.innerWidth - w - 4)) + 'px';
    el.style.top = clamp_(p.y, 4, Math.max(4, window.innerHeight - h - 4)) + 'px';
    el.style.right = 'auto';
    el.style.bottom = 'auto';
  }
  function clearPlace_(el) {
    el.style.left = el.style.top = el.style.right = el.style.bottom = '';
  }
  function makeDraggable_(el, handle, key) {
    var st = null;
    handle.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      if (handle !== el && e.target.closest && e.target.closest('button,input,a')) return;
      if (el !== handle && isNarrow_()) return; // روی موبایل پنل ثابت پایین می‌ماند
      var r = el.getBoundingClientRect();
      st = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: r.left, oy: r.top, moved: false };
      try { handle.setPointerCapture(e.pointerId); } catch (_) {}
    });
    handle.addEventListener('pointermove', function (e) {
      if (!st || e.pointerId !== st.id) return;
      var dx = e.clientX - st.sx, dy = e.clientY - st.sy;
      if (!st.moved && Math.abs(dx) + Math.abs(dy) < 6) return;
      st.moved = true;
      placeEl_(el, { x: st.ox + dx, y: st.oy + dy });
    });
    function end(e) {
      if (!st || e.pointerId !== st.id) return;
      var moved = st.moved;
      st = null;
      if (moved) {
        var r = el.getBoundingClientRect();
        savePos_(key, { x: r.left, y: r.top });
        ctx.dragMoved = true;
        setTimeout(function () { ctx.dragMoved = false; }, 80);
      }
    }
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }
  function panelEl_() {
    var sheet = document.getElementById('aiSheet');
    return sheet ? sheet.querySelector('.ai-sheet') : null;
  }
  function applyPanelPos_() {
    var panel = panelEl_();
    if (!panel) return;
    var p = !isNarrow_() && loadPos_(POS_KEY);
    if (p) placeEl_(panel, p); else clearPlace_(panel);
  }
  // بعد از اقدام‌هایی که صفحهٔ دیگری را باز می‌کنند، پنجره فقط جمع می‌شود (بسته نمی‌شود)
  function dock_() {
    var panel = panelEl_();
    if (panel) panel.classList.add('collapsed');
  }

  // ---- API عمومی ----
  function open() {
    unlockSpeakAudio_();
    ensureUI_();
    syncProviderUI_();
    var msgs = document.getElementById('aiMsgs');
    var firstOpen = msgs && !msgs.children.length;
    if (firstOpen) renderWelcome_();
    var sheet = document.getElementById('aiSheet');
    if (sheet) sheet.style.display = 'flex';
    var panel = panelEl_();
    if (panel) panel.classList.remove('collapsed');
    applyPanelPos_();
    refreshChips_(false);
    refreshServerStatus_();
    // آفلاین: موتور صدای فارسی از همین حالا آماده شود تا اولین پاسخ منتظر بارگذاریش نماند؛
    // اگر صدای قشنگ دانلود شده همان گرم می‌شود، وگرنه eSpeak. هنگام باز شدن اپ هیچ‌چیز نمی‌آید.
    if (ctx.speakOn && typeof navigator !== 'undefined' && navigator.onLine === false) {
      if (tinyDownloaded_()) {
        loadTinyAva_().then(function (tiny) { return tiny.warm(); }).catch(function () {});
      } else {
        try { loadOfflineTts_().catch(function () {}); } catch (e) {}
      }
    }
    // همان ضربهٔ باز کردن MOBO ژست کاربر است: میکروفن خودکار و پیوسته باز می‌شود و MOBO ساکت گوش می‌دهد
    startListening_();
  }

  function close() {
    var sheet = document.getElementById('aiSheet');
    if (sheet) sheet.style.display = 'none';
    stopListening_('close');
    stopSpeak_();
  }

  function toggle() {
    ensureUI_();
    var sheet = document.getElementById('aiSheet');
    var panel = panelEl_();
    if (sheet && sheet.style.display !== 'none') {
      // اگر جمع شده بود، با کلیک روی دکمهٔ شناور باز می‌شود؛ وگرنه بسته می‌شود
      if (panel && panel.classList.contains('collapsed')) {
        panel.classList.remove('collapsed');
        startListening_();
      } else close();
    } else open();
  }

  function reset() {
    ensureUI_();
    ctx.pendingChoices = Object.create(null);
    ctx.shareBoxes = Object.create(null);
    wizEnd_();
    ctx.dictation = null;
    ctx.wbLocationAsk = null;
    setMode_('idle');
    var msgs = document.getElementById('aiMsgs');
    if (msgs) msgs.innerHTML = '';
    renderWelcome_();
  }

  function runOffline_(clean, isFailover, extraNote) {
    ctx.activeEngineTag = formatEngineTag_('offline', Boolean(isFailover));
    var cmd = Core.parseCommand(clean, { mode: ctx.mode, dictation: Boolean(ctx.dictation) });
    handleCommand_(cmd);
    if (extraNote) {
      ctx.activeEngineTag = '';
      appendBot_('<div class="ai-tiny">' + esc_(extraNote) + '</div>');
    }
    ctx.activeEngineTag = '';
    return cmd;
  }

  // ===== کلید شخصی دستیار (اختیاری، کاملاً محلی) =====
  var BYO_KEY = 'amin_ai_byo_v1';
  function loadByo_() {
    try {
      var j = JSON.parse(localStorage.getItem(BYO_KEY) || 'null');
      return (j && j.on && j.key && j.base) ? j : null;
    } catch (e) { return null; }
  }
  function buildAiSnapshot_() {
    var st = getState_();
    var today = todayIso_();
    var activeItems = (st.items || []).filter(function (i) { return i && !i.archived && (Number(i.stockM2) || 0) > 0.0001; });
    var totalM2 = 0, totalVal = 0;
    activeItems.forEach(function (i) { var m = Number(i.stockM2) || 0; totalM2 += m; totalVal += m * (Number(i.valuePerM2) || 0); });
    var low = activeItems.filter(function (i) { var th = minStockThreshold_(i); return th > 0 && (Number(i.stockM2) || 0) <= th; })
      .slice(0, 5).map(function (i) { return { name: String(i.name || ''), size: String(i.size || ''), stockM2: Number(i.stockM2) || 0 }; });
    var monthAgg = Object.create(null);
    (st.waybills || []).forEach(function (w) {
      if (!w || w.kind === 'return' || String(w.date || '').slice(0, 7) !== today.slice(0, 7)) return;
      (w.items || []).forEach(function (l) {
        if (!l) return;
        var name = String(l.name || '');
        if (!name) return;
        if (!monthAgg[name]) monthAgg[name] = { name: name, cartons: 0, m2: 0 };
        monthAgg[name].cartons += Number(l.cartons) || 0;
        monthAgg[name].m2 += (Number(l.m2) || (Number(l.cartons) || 0) * (Number(l.m2PerCarton) || 0));
      });
    });
    var topSell = Object.keys(monthAgg).map(function (k) { return monthAgg[k]; })
      .sort(function (a, b) { return b.m2 - a.m2; }).slice(0, 5);
    var todayWbs = (st.waybills || []).filter(function (w) { return w && w.kind !== 'return' && w.date === today; });
    var pendCartons = 0;
    (st.waybills || []).forEach(function (w) {
      if (!w || w.kind === 'return') return;
      (w.items || []).forEach(function (l) { pendCartons += Math.max(0, (Number(l && l.cartons) || 0) - (Number(l && l.loaded) || 0)); });
    });
    // حریم خصوصی: نام و تلفن مشتریان هرگز در خلاصه نمی‌آید
    return {
      factory: 'انبار کاشی امین میبد',
      date: today,
      itemsInStock: activeItems.length,
      totalStockM2: Math.round(totalM2 * 100) / 100,
      totalStockValueToman: Math.round(totalVal),
      lowStockTop5: low,
      monthTopSelling: topSell,
      todayWaybills: todayWbs.length,
      loadingRemainCartons: Math.round(pendCartons)
    };
  }
  async function askUserLlm_(clean, pendingEl) {
    var cfg = loadByo_();
    if (!cfg) { if (pendingEl && pendingEl.parentNode) pendingEl.remove(); return null; }
    try {
      var base = String(cfg.base).replace(/\/+$/, '');
      var redacted = Core.redactPhones(clean);
      var snap = buildAiSnapshot_();
      var body = {
        model: cfg.model || 'gpt-4o-mini',
        messages: [
          { role: 'system', content: 'تو دستیار فارسی «انبار کاشی امین میبد» هستی. فقط بر اساس خلاصهٔ دادهٔ زیر و پرسش کاربر، کوتاه، دقیق و فارسی جواب بده؛ اگر جواب در داده نیست صادقانه بگو. اعداد را فارسی بنویس.' },
          { role: 'user', content: 'دادهٔ انبار (JSON):\n' + JSON.stringify(snap) + '\n\nپرسش: ' + redacted.text }
        ],
        temperature: 0.2,
        max_tokens: 400
      };
      var res = await fetchWithTimeout_(base + '/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
        body: JSON.stringify(body)
      }, 20000);
      var j = await res.json().catch(function () { return null; });
      if (pendingEl && pendingEl.parentNode) pendingEl.remove();
      var txt = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
      if (!res.ok || !txt) {
        var msg = (j && j.error && (j.error.message || j.error)) || ('خطای سرویس (' + res.status + ')');
        appendBot_('<div class="ai-warn">کلید شخصی: ' + esc_(String(msg).slice(0, 160)) + ' — پاسخ آفلاین داده می‌شود.</div>');
        return null;
      }
      ctx.activeEngineTag = 'کلید شخصی شما · ' + esc_(cfg.model || 'gpt-4o-mini');
      appendBot_('<div class="ai-lead">' + esc_(String(txt)).replace(/\n/g, '<br>') + '</div>');
      ctx.activeEngineTag = '';
      return { intent: 'reply', raw: clean };
    } catch (e) {
      if (pendingEl && pendingEl.parentNode) pendingEl.remove();
      appendBot_('<div class="ai-warn">اتصال به سرویس کلید شخصی برقرار نشد — پاسخ آفلاین داده می‌شود.</div>');
      return null;
    }
  }
  async function userLlmOrOffline_(clean, isFailover, hint) {
    if (loadByo_()) {
      var pend = appendBot_('<div class="ai-thinking">در حال پرسش با کلید شخصی شما…</div>');
      var r = await askUserLlm_(clean, pend);
      if (r) return r;
    }
    return runOffline_(clean, isFailover, hint);
  }

  async function askOnlineAsync_(clean, pendingEl) {
    try {
      var token = await getAuthToken_();
      if (!token) {
        if (pendingEl && pendingEl.parentNode) pendingEl.remove();
        return userLlmOrOffline_(clean, false, '');
      }
      // حفاظت حریم خصوصی: شماره‌های تلفن قبل از خروج از گوشی ماسک می‌شوند
      var redacted = Core.redactPhones(clean);
      var res = await fetchWithTimeout_('/api/assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + token
        },
        body: JSON.stringify({
          kind: 'text',
          provider: ctx.provider,
          mode: ctx.mode,
          text: redacted.text,
          catalog: compactCatalog_()
        })
      }, 20000);
      var json = await res.json().catch(function () { return null; });
      if (pendingEl && pendingEl.parentNode) pendingEl.remove();

      if (res.ok && json && json.ok && json.plan) {
        var aiCmd = Core.normalizeAiPlan(json.plan, clean, redacted.map);
        if (aiCmd) {
          ctx.activeEngineTag = formatEngineTag_(json.provider, Boolean(json.failover));
          handleCommand_(aiCmd);
          ctx.activeEngineTag = '';
          return aiCmd;
        }
      }

      var hint = '';
      if (json && json.notConfigured && !ctx.notConfiguredHintShown) {
        ctx.notConfiguredHintShown = true;
        hint = 'راهنما: موتور هوشمند آنلاین هنوز روی سرور فعال نشده است؛ MOBO فعلاً آفلاین جوابت را می‌دهد.';
      }
      return userLlmOrOffline_(clean, true, hint);
    } catch (err) {
      if (pendingEl && pendingEl.parentNode) pendingEl.remove();
      return userLlmOrOffline_(clean, true, '');
    }
  }

  function canTryOnline_() {
    if (ctx.provider === 'offline') return false;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
    if (typeof fetch !== 'function') return false;
    var cl = getCloudClient_();
    return Boolean(cl && cl.auth && typeof cl.auth.getSession === 'function');
  }

  function ask(text, opts) {
    ensureUI_();
    syncProviderUI_();
    var sheet = document.getElementById('aiSheet');
    if (sheet && sheet.style.display === 'none') sheet.style.display = 'flex';
    var clean = String(text || '').trim();
    if (!clean) return null;
    appendUser_(clean);

    // جواب سؤال جایگاه بعد از «تمام شد»: صوتی یا متنی، قبل از هر فرمان دیگری
    if (ctx.wbLocationAsk && ctx.wbLocationAsk.queue.length && !(opts && opts.command)) {
      var locNorm = Core.normFa(clean);
      if (/^(?:لغو|بیخیال|بی خیال|بعدا|بعداً|خودم انتخاب میکنم|خودم انتخاب می کنم)$/.test(locNorm)) {
        cancelWbLocationAsk_();
        return null;
      }
      var locCode = Core.parseLocationChoice(clean, ctx.wbLocationAsk.queue[0].options);
      if (locCode) {
        answerWbLocation_(locCode);
        return null;
      }
      stopListening_('finish');
      askNextWbLocation_('<div class="ai-warn">این جایگاه را بین گزینه‌ها پیدا نکردم عزیزم؛ کد جایگاه را بگو یا بنویس، یا دکمه‌اش را بزن. برای رد شدن بگو «لغو».</div>');
      return null;
    }

    // وسط دیکته: هر گفته (صوتی یا تایپی) همان لحظه و ساکت در فرم می‌نشیند؛ نه سرور، نه سؤال اضافه
    if (ctx.dictation && !(opts && opts.command)) {
      applyDictationUtterance_(clean);
      return null;
    }

    // حالت یکی‌یکی قدیمی (فقط اگر از قبل فعال مانده باشد)
    if (!(opts && opts.command) && wizHandleText_(clean)) return null;

    // فرمان‌های محلی و شروع دیکته همیشه فوری و بدون سرور اجرا می‌شوند
    try {
      var preCmd = Core.parseCommand(clean, { mode: ctx.mode, dictation: Boolean(ctx.dictation) });
      if (preCmd && (['dataQa','navigate','phone_lookup','location_empty','placement_suggest','placement_prepare','inc_fill','dictation_finish'].indexOf(preCmd.intent) !== -1 ||
          (preCmd.intent === 'wb_fill' && preCmd.fresh))) { handleCommand_(preCmd); return preCmd; }
    } catch (e) {}

    // گفتهٔ صوتی همیشه محلی و فوری است تا تندتند پیش برود و MOBO وسط حرف نپرد
    if (opts && opts.voice) return runOffline_(clean, false, '');

    // مسیر آفلاین فوری و هم‌زمان (وقتی آفلاین انتخاب شده یا نشست ابری فعال نیست)
    if (!canTryOnline_()) {
      if (ctx.provider !== 'offline' && loadByo_()) {
        var pendByo = appendBot_('<div class="ai-thinking">در حال پرسش با کلید شخصی شما…</div>');
        return askUserLlm_(clean, pendByo).then(function (r) { return r || runOffline_(clean, false, ''); });
      }
      return runOffline_(clean, false, '');
    }

    ctx.activeEngineTag = '';
    var pending = appendBot_('<div class="ai-thinking">در حال پردازش...</div>');
    return askOnlineAsync_(clean, pending);
  }

  window.AminAssistant = {
    open: open,
    close: close,
    toggle: toggle,
    reset: reset,
    ask: ask,
    handleImageFile: handleImageFile,
    setProvider: setProvider,
    getProvider: function () { return ctx.provider; },
    getTinyVoiceState: function () {
      return { downloaded: tinyDownloaded_(), downloading: Boolean(ctx.tinyDownloading) };
    },
    refreshStatus: refreshServerStatus_,
    parse: function (t) { return Core.parseCommand(t, { mode: ctx.mode, dictation: Boolean(ctx.dictation) }); },
    getMode: function () { return ctx.mode; },
    startListening: startListening_,
    stopListening: function () { stopListening_('manual'); },
    getMicState: function () {
      return {
        wanted: Boolean(ctx.micWanted),
        active: Boolean(ctx.micActive),
        restartPending: Boolean(ctx.micRestartTimer),
        errorCount: ctx.micErrorCount,
        dictation: ctx.dictation ? ctx.dictation.kind : null,
        locationAsk: ctx.wbLocationAsk ? ctx.wbLocationAsk.queue.length : 0
      };
    }
  };

  // ===== کارت تنظیمات «کلید شخصی دستیار» در تب تنظیمات =====
  function ensureByoCard_() {
    if (document.getElementById('aiByoCard')) return;
    var host = document.getElementById('tab-settings');
    if (!host) return;
    var cfg = {};
    try { cfg = JSON.parse(localStorage.getItem(BYO_KEY) || '{}') || {}; } catch (e) {}
    var card = document.createElement('div');
    card.className = 'card settings-card';
    card.id = 'aiByoCard';
    card.innerHTML =
      '<h3>دستیار هوشمند — کلید شخصی (اختیاری)</h3>' +
      '<p class="settings-group-note">اگر سرور دستیار در دسترس نبود، می‌توانی با کلید API خودت از یک سرویس سازگار با OpenAI بپرسی. بدون این کلید، هیچ چیزی در برنامه تغییر نمی‌کند. کلید فقط در همین مرورگر ذخیره می‌شود و هنگام پرسو جو، فقط «خلاصهٔ آماری انبار + متن سؤال» فرستاده می‌شود؛ نام و تلفن مشتریان هرگز ارسال نمی‌شود.</p>' +
      '<div class="settings-table-wrap"><table class="settings-table"><tbody>' +
      '<tr><td>استفاده از کلید شخصی من</td><td><label class="settings-check"><input type="checkbox" id="aiByoOn"> فعال</label></td></tr>' +
      '<tr><td>آدرس سرویس (سازگار با OpenAI)</td><td><input id="aiByoBase" type="text" dir="ltr" placeholder="https://api.openai.com/v1"></td></tr>' +
      '<tr><td>مدل</td><td><input id="aiByoModel" type="text" dir="ltr" placeholder="gpt-4o-mini"></td></tr>' +
      '<tr><td>کلید API</td><td><input id="aiByoKey" type="password" dir="ltr" autocomplete="off" placeholder="sk-…"></td></tr>' +
      '<tr><td></td><td><div class="settings-inline">' +
      '<button type="button" class="btn btn-primary btn-sm" id="aiByoSave">ذخیره</button>' +
      '<button type="button" class="btn btn-outline btn-sm" id="aiByoTest">آزمایش اتصال</button>' +
      '<button type="button" class="btn btn-outline btn-sm" id="aiByoPreview">نمایش دادهٔ ارسالی</button>' +
      '</div></td></tr>' +
      '<tr><td>وضعیت</td><td><span id="aiByoState">—</span></td></tr>' +
      '</tbody></table></div>' +
      '<pre id="aiByoSnap" dir="ltr" style="display:none;max-height:180px;overflow:auto;font-size:10px;background:var(--ds-surface-2);border:1px solid var(--ds-line);border-radius:8px;padding:8px;margin-top:8px;white-space:pre-wrap"></pre>';
    host.appendChild(card);
    var onEl = document.getElementById('aiByoOn'), baseEl = document.getElementById('aiByoBase'),
        modelEl = document.getElementById('aiByoModel'), keyEl = document.getElementById('aiByoKey'),
        stateEl = document.getElementById('aiByoState');
    onEl.checked = !!cfg.on;
    baseEl.value = cfg.base || 'https://api.openai.com/v1';
    modelEl.value = cfg.model || 'gpt-4o-mini';
    keyEl.value = cfg.key || '';
    function paintState_() {
      var c = loadByo_();
      stateEl.textContent = c ? ('فعال · مدل ' + (c.model || 'gpt-4o-mini') + ' · ' + (c.base || '')) : 'غیرفعال — دستیار مثل قبل کار می‌کند';
    }
    paintState_();
    document.getElementById('aiByoSave').addEventListener('click', function () {
      var c = {
        on: !!onEl.checked,
        base: String(baseEl.value || '').trim() || 'https://api.openai.com/v1',
        model: String(modelEl.value || '').trim() || 'gpt-4o-mini',
        key: String(keyEl.value || '').trim()
      };
      try { localStorage.setItem(BYO_KEY, JSON.stringify(c)); } catch (e) {}
      paintState_();
      if (typeof toast === 'function') toast(c.on && c.key ? 'کلید شخصی دستیار ذخیره شد' : 'تنظیمات دستیار ذخیره شد');
    });
    document.getElementById('aiByoPreview').addEventListener('click', function () {
      var pre = document.getElementById('aiByoSnap');
      try { pre.textContent = JSON.stringify(buildAiSnapshot_(), null, 2); } catch (e) { pre.textContent = '{}'; }
      pre.style.display = (pre.style.display === 'none') ? 'block' : 'none';
    });
    document.getElementById('aiByoTest').addEventListener('click', function () {
      var c = {
        on: true,
        base: String(baseEl.value || '').trim() || 'https://api.openai.com/v1',
        model: String(modelEl.value || '').trim() || 'gpt-4o-mini',
        key: String(keyEl.value || '').trim()
      };
      if (!c.key) { if (typeof toast === 'function') toast('اول کلید API را وارد کنید'); return; }
      stateEl.textContent = 'در حال آزمایش…';
      fetch(c.base.replace(/\/+$/, '') + '/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + c.key },
        body: JSON.stringify({ model: c.model, messages: [{ role: 'user', content: 'فقط بنویس: سالم' }], max_tokens: 5 })
      }).then(function (r) { return r.json().catch(function () { return null; }).then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (res) {
          var txt = res.ok && res.j && res.j.choices && res.j.choices[0] && res.j.choices[0].message && res.j.choices[0].message.content;
          stateEl.textContent = txt ? ('اتصال موفق ✓ پاسخ مدل: ' + String(txt).slice(0, 40)) : ('اتصال ناموفق: ' + String((res.j && res.j.error && res.j.error.message) || 'پاسخ نامعتبر').slice(0, 80));
        })
        .catch(function () { stateEl.textContent = 'اتصال برقرار نشد (اینترنت یا آدرس سرویس را بررسی کنید)'; });
    });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { try { ensureByoCard_(); } catch (e) {} });
  } else {
    try { ensureByoCard_(); } catch (e) {}
  }

  document.addEventListener('input', function (e) {
    if (e.isTrusted && e.target && e.target.classList) e.target.classList.remove('ocr-filled');
  }, true);

  document.addEventListener('click', function (e) {
    if (e.target && e.target.closest && e.target.closest('.nav-btn')) setTimeout(function () { refreshChips_(false); refreshServerStatus_(); }, 0);
  });

  window.addEventListener('resize', function () {
    var fab = document.getElementById('aiFab');
    var fp = loadPos_(FAB_POS_KEY);
    if (fab && fp) placeEl_(fab, fp);
    applyPanelPos_();
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      var s = document.getElementById('aiSheet');
      if (s && s.style.display !== 'none') close();
    } else if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
      if (document.body.classList.contains('manager-authenticated')) {
        e.preventDefault();
        toggle();
      }
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', ensureUI_);
  } else {
    ensureUI_();
  }
})();
