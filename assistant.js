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
    micActive: false,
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

  async function getAuthToken_() {
    var cl = getCloudClient_();
    if (!cl || !cl.auth || typeof cl.auth.getSession !== 'function') return '';
    try {
      var r = await cl.auth.getSession();
      return (r && r.data && r.data.session && r.data.session.access_token) || '';
    } catch (e) { return ''; }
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
          brand: String(i.brand || '')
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
  function stopSpeak_() {
    ctx.speakSeq = (ctx.speakSeq || 0) + 1;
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
      audio.onended = cleanup;
      audio.onerror = function () { cleanup(); fail(); };
      audio.src = url;
      var playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(function () { cleanup(); fail(); });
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
    u.onerror = function (ev) {
      var err = ev && ev.error;
      if (err === 'interrupted' || err === 'canceled' || err === 'cancelled') return;
      if (seq === ctx.speakSeq && ctx.speakOn && onFail) onFail();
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

  function offlineTtsText_(clean) {
    var text=String(clean||'')
      .replace(/MOBO/gi,'موبو').replace(/https?:\/\/\S+/g,' ')
      .replace(/[\u200c\u200d]/g,' ')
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
    ctx.offlineTtsPromise = Promise.all([import(moduleUrl), fetchB64Bytes_(wasmB64Url)]).then(function (parts) {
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
  // آفلاین: اگر گوشی صدای فارسی آماده دارد همان، وگرنه موتور فارسی داخل خود اپ.
  async function speakOffline_(clean, seq) {
    if (seq !== ctx.speakSeq || !ctx.speakOn) return;
    var wasmFail = function () {
      if (seq !== ctx.speakSeq || !ctx.speakOn) return;
      if (!speakPhoneVoice_(clean, seq, null)) speakError_();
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
      var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var timer = controller ? setTimeout(function () { controller.abort(); }, 12000) : null;
      var res;
      try {
        res = await fetch('/api/assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
          body: JSON.stringify({ kind: 'tts', text: clean.slice(0, 240) }),
          signal: controller ? controller.signal : undefined
        });
      } finally { if (timer) clearTimeout(timer); }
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
  function speak_(text, interrupt) {
    try {
      if (!ctx.speakOn) return;
      var clean = String(text || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 240);
      if (!clean) return;
      // پاسخ تازه همیشه پخش قبلی (سروری، آفلاین یا گوشی) را قطع می‌کند.
      stopSpeak_();
      var seq = ctx.speakSeq;
      // آنلاین: صدای سروری قشنگ مقدم است، حتی اگر گوشی صدای فارسی (رباتیک) داشته باشد.
      // آفلاین یا خطای سرور: صدای فارسی داخل خود اپ.
      if (typeof navigator !== 'undefined' && navigator.onLine === false) speakOffline_(clean, seq);
      else speakServer_(clean, seq);
    } catch (e) {
      speakError_();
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
    if (ctx.initialized && document.getElementById('aiFab') && document.getElementById('aiSheet')) return;
    ctx.initialized = true;

    var fab = document.getElementById('aiFab');
    if (!fab) {
      fab = document.createElement('button');
      fab.id = 'aiFab';
      fab.type = 'button';
      fab.className = 'ai-fab no-print';
      fab.setAttribute('aria-label', 'باز کردن MOBO');
      fab.innerHTML = '<img class="mobo-face" src="./mobo-face.svg" alt="" aria-hidden="true"><span dir="ltr">MOBO</span>';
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
              '<div class="ai-sub" id="aiSubText">کنارتم عزیزم؛ با صدا یا تایپ باهام حرف بزن</div>' +
            '</div>' +
            '<div class="ai-head-acts">' +
              '<button type="button" class="ai-icon-btn ai-speak-btn" id="aiSpeakBtn" title="صدای موبو" aria-label="صدای موبو">🔊 صدا روشن</button>' +
              '<button type="button" class="ai-icon-btn" id="aiClearBtn" title="پاک کردن گفتگو">پاک</button>' +
              '<button type="button" class="ai-icon-btn" id="aiMinBtn" title="کوچک کردن" aria-label="کوچک کردن">–</button>' +
              '<button type="button" class="ai-icon-btn ai-close-btn" id="aiCloseBtn" aria-label="بستن">×</button>' +
            '</div>' +
          '</div>' +
          '<div class="ai-prov-toggle-row"><button type="button" class="ai-prov-toggle" id="aiProvToggle" aria-expanded="false" aria-controls="aiProvBar">⚙️ تنظیمات موتور</button></div>' +
          '<div class="ai-prov-bar" id="aiProvBar" role="group" aria-label="تنظیمات موتور MOBO" style="display:none">' +
            '<span class="ai-prov-lbl">موتور MOBO:</span>' +
            '<button type="button" class="ai-prov-btn" data-prov="auto">خودکار</button>' +
            '<button type="button" class="ai-prov-btn" data-prov="gemini"><span class="ai-dot" data-dot="gemini"></span>Gemini</button>' +
            '<button type="button" class="ai-prov-btn" data-prov="groq"><span class="ai-dot" data-dot="groq"></span>Groq</button>' +
            '<button type="button" class="ai-prov-btn" data-prov="offline">آفلاین</button>' +
          '</div>' +
          '<div class="ai-mode-bar" id="aiModeBar" style="display:none">' +
            '<span id="aiModeText">حالت پر کردن حواله فعال است</span>' +
            '<div class="ai-mode-btns">' +
              '<button type="button" class="ai-mini-btn" id="aiGoWbBtn">مشاهده فرم</button>' +
              '<button type="button" class="ai-mini-btn" id="aiExitModeBtn">پایان</button>' +
            '</div>' +
          '</div>' +
          '<div class="ai-chips" id="aiChips">' +
            '<button type="button" class="ai-chip" data-cmd="خلاصه امروز">خلاصه امروز</button>' +
            '<button type="button" class="ai-chip" data-cmd="کم موجودها">کم‌موجودها</button>' +
            '<button type="button" class="ai-chip" data-cmd="بارگیری مانده">بارگیری مانده</button>' +
            '<button type="button" class="ai-chip" data-cmd="حواله جدید">حواله جدید</button>' +
            '<button type="button" class="ai-chip" data-cmd="لیست حواله ها">حواله‌های خروجی</button>' +
            '<button type="button" class="ai-chip" data-cmd="رسیدهای ورودی">حواله‌های ورودی</button>' +
            '<button type="button" class="ai-chip" data-cmd="گزارش روزانه">گزارش روزانه</button>' +
            '<button type="button" class="ai-chip" data-cmd="راهنما">راهنما</button>' +
          '</div>' +
          '<div class="ai-msgs" id="aiMsgs"></div>' +
          '<form class="ai-bar" id="aiForm">' +
            '<button type="button" class="ai-mic-btn" id="aiMicBtn" title="دستور صوتی فارسی" aria-label="ورود صوتی"><svg class="ds-mic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" width="20" height="20"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21"/></svg></button>' +
            '<button type="button" class="ai-mic-btn" id="aiImgBtn" title="خواندن عکس حواله با MOBO" aria-label="خواندن عکس حواله">📷</button>' +
            '<input type="file" id="aiImgInput" accept="image/jpeg,image/png,image/webp,image/*" style="display:none" />' +
            '<input id="aiInput" type="text" autocomplete="off" placeholder="مثلاً: آبادیس درجه 1 چقدره؟ یا حواله جدید..." />' +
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
        if (typeof window.switchTab === 'function') window.switchTab('newwaybill');
        dock_();
      });
      sheet.querySelector('#aiExitModeBtn').addEventListener('click', function () {
        setMode_('idle');
        appendBot_('<div class="ai-note">از حالت پر کردن حواله خارج شدید. اطلاعات واردشده در فرم باقی ماند.</div>');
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
      });
      sheet.querySelector('#aiProvBar').addEventListener('click', function (e) {
        var b = e.target.closest('.ai-prov-btn');
        if (!b) return;
        setProvider(b.getAttribute('data-prov'));
      });
      sheet.querySelector('#aiMicBtn').addEventListener('click', startMic_);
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

  function setProvider(p) {
    if (!VALID_PROVS[p]) return ctx.provider;
    ctx.provider = p;
    try { localStorage.setItem(PROV_KEY, p); } catch (e) {}
    syncProviderUI_();
    return ctx.provider;
  }

  async function refreshServerStatus_() {
    if (ctx.statusChecked) return ctx.serverStatus;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
    if (typeof fetch !== 'function') return null;
    var token = await getAuthToken_();
    if (!token) return null;
    ctx.statusChecked = true;
    try {
      var r = await fetch('/api/assistant', {
        method: 'GET',
        headers: { 'Authorization': 'Bearer ' + token }
      });
      if (!r.ok) return null;
      var j = await r.json().catch(function () { return null; });
      if (j && j.ok && j.providers) {
        ctx.serverStatus = {
          gemini: Boolean(j.providers.gemini),
          groq: Boolean(j.providers.groq),
          vision: Boolean(j.vision),
          primary: j.primary || 'gemini'
        };
        syncProviderUI_();
        return ctx.serverStatus;
      }
    } catch (e) {}
    return null;
  }

  function setMode_(m) {
    ctx.mode = m;
    var bar = document.getElementById('aiModeBar');
    if (bar) bar.style.display = (m === 'waybill') ? 'flex' : 'none';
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

  function appendBot_(html) {
    var box = document.getElementById('aiMsgs');
    if (!box) return null;
    var div = document.createElement('div');
    div.className = 'ai-msg ai-msg-bot';
    div.innerHTML = engineTagHtml_(ctx.activeEngineTag) + html;
    box.appendChild(div);
    scrollBottom_();
    refreshChips_(false);
    ctx.lastVoice = false;
    if (!ctx.suppressSpeak) speak_(div.textContent, false);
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
      '<div class="ai-lead">سلام پارسا عزیزم، من اینجام. کدوم قسمت بریم و چکار کنیم؟ تایپ کن، روی 🎤 بزن و باهام حرف بزن، یا با 📷 عکس حواله بفرست:</div>' +
      '<ul class="ai-help-list">' +
        '<li><b>استعلام کالا:</b> «آبادیس درجه ' + esc_(exNum) + ' چقدره؟» یا کد/سایز کالا</li>' +
        '<li><b>حواله خروجی:</b> «حواله جدید ' + esc_(exNo) + ' مشتری رضایی شهر یزد» و بعد «' + esc_(exQty) + ' کارتن آبادیس درجه ' + esc_(exNum) + '» و «ثبت کن»</li>' +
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
        '<div class="ai-card-title">پر کردن و ثبت حواله خروجی</div>' +
        '<div class="ai-muted">• حواله جدید ' + esc_(num_(8850, 0)) + ' مشتری علی رضایی شهر یزد همکار کریمی<br>• تک‌به‌تک: «شماره حواله ...»، «مشتری ...»، «تلفن ...»، «شهر ...»، «راننده ...»، «ماشین ...»، «تاریخ ...»<br>• افزودن کالا: «' + esc_(n10) + ' کارتن آبادیس درجه ' + esc_(n1) + '» یا «' + esc_(n50) + ' متر AM1» یا «' + esc_(n2) + ' برگ آبادیس»<br>• «کادرهای خالی چیه؟» · «ثبت کن» (با تأیید نهایی شما)</div>' +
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
        '<div class="ai-muted">• برو به صندوق / دفتر حساب / دفترچه تلفن / نقشه انبار / تنظیمات<br>• صندوق امروز چقدره؟ · شماره مشتری رضایی چیه؟<br>• جایگاه‌های خالی کدومان؟<br>• آبادیس رو کجا بذارم؟ · آبادیس رو بذار جایگاه BR3 (ثبت فقط با تأیید تو)</div>' +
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

    var metaParts = [];
    if (it.code) metaParts.push('کد ' + it.code);
    if (it.size) metaParts.push('سایز ' + it.size);
    if (g) metaParts.push('درجه ' + g);
    if (it.brand) metaParts.push(it.brand);
    if (loc) metaParts.push('جایگاه ' + loc);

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
        (p.rate > 0 ? '<div class="ai-tiny">هر کارتن: ' + esc_(num_(p.rate)) + ' متر' + (it.weightPerCarton > 0 ? (' · وزن: ' + esc_(num_(it.weightPerCarton)) + ' کیلو') : '') + '</div>' : '') +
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

    return (
      '<div class="ai-card">' +
        '<div class="ai-card-top">' +
          '<div class="ai-card-title">حواله ' + esc_(wb.no || '—') + ' · ' + esc_(wb.customer || '—') + '</div>' +
          '<div class="ai-badges">' + badge + '</div>' +
        '</div>' +
        '<div class="ai-muted">' + esc_(meta.join(' · ')) + '</div>' +
        '<div class="ai-tiny">' + esc_(num_((wb.items || []).length, 0)) + ' ردیف · ' + esc_(ctn_(t.cartons)) + ' کارتن · ' + esc_(num_(t.m2)) + ' متر مربع</div>' +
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
    rows.forEach(function (r) {
      var lbl = (r.querySelector('.wb-item-select') || {}).value || '';
      var qty = parseFloat(Core.toEnDigits((r.querySelector('.wb-item-cartons') || {}).value || '')) || 0;
      var unit = (r.querySelector('.wb-unit') || {}).value || 'carton';
      if (lbl.trim() && qty > 0) {
        var id = typeof window.itemIdFromLabel === 'function' ? window.itemIdFromLabel(lbl) : '';
        var it = (st.items || []).find(function (i) { return i.id === id; });
        var c = typeof window.lineCartons === 'function' ? window.lineCartons(r) : qty;
        var m2 = it ? c * (Number(it.m2PerCarton) || 0) : 0;
        validLines.push({ label: lbl.trim(), qty: qty, unit: unit, cartons: c, m2: m2, item: it });
      }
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

  function wbStatusCardHtml_(title, showSubmit) {
    var st = readWbFormStatus_();
    var filledHtml = st.filled.length
      ? st.filled.map(function (d) { return '<span class="ai-kv"><b>' + esc_(d.label.replace(' *', '')) + ':</b> ' + esc_(d.val) + '</span>'; }).join('')
      : '<span class="ai-muted">هنوز کادری پر نشده است.</span>';
    if (st.isBreak) filledHtml += '<span class="ai-kv"><b>نوع:</b> شکستگی/ضایعات' + (st.reason ? (' (' + esc_(st.reason) + ')') : '') + '</span>';

    var emptyNames = st.empty.map(function (d) { return d.label; });
    var linesHtml = st.lines.length
      ? '<div class="ai-wb-lines">' + st.lines.map(function (l) {
          return '<div>• ' + esc_(l.item ? (l.item.name + (l.item.grade ? ' (درجه ' + gradeLbl_(l.item.grade) + ')' : '')) : l.label) +
            ': <b>' + esc_(num_(l.qty)) + ' ' + esc_(unitFa_(l.unit)) + '</b>' +
            (l.m2 > 0 ? (' — ' + esc_(num_(l.m2)) + ' متر') : '') + '</div>';
        }).join('') +
        '<div class="ai-tiny" style="margin-top:4px">جمع کل: <b>' + esc_(ctn_(st.totalCartons)) + ' کارتن</b> · <b>' + esc_(num_(st.totalM2)) + ' متر مربع</b></div></div>'
      : '<div class="ai-muted" style="margin-top:4px">ردیف کالا: هنوز کالایی اضافه نشده است.</div>';

    var canSubmit = st.missingReq.length === 0 && st.lines.length > 0;
    var warnHtml = '';
    if (showSubmit && !canSubmit) {
      var miss = st.missingReq.map(function (d) { return d.label.replace(' *', ''); });
      if (!st.lines.length) miss.push('حداقل یک ردیف کالا');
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
          (canSubmit ? '<button type="button" class="ai-btn ai-btn-primary" data-action="wb-confirm-save">تأیید و ثبت حواله</button>' : '') +
          (!showSubmit && st.empty.length ? '<button type="button" class="ai-btn ai-btn-gold" data-action="wiz-continue">پر کردن یکی‌یکی</button>' : '') +
          '<button type="button" class="ai-btn" data-action="wb-clear-form">پاک کردن فرم</button>' +
        '</div>' +
      '</div>'
    );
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
      el.value = fields[k];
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

  function processLinesForWb_(lines) {
    var st = getState_();
    var addedHtml = [];
    var choiceHtml = [];
    var errHtml = [];

    lines.forEach(function (ln) {
      var found = Core.findItems(st.items || [], ln.query, { inStockOnly: true });
      if (!found.matches.length) {
        // چک کن آیا بدون موجودی وجود دارد تا پیام دقیق‌تر بدهیم
        var any = Core.findItems(st.items || [], ln.query, { inStockOnly: false });
        if (any.matches.length) {
          var first = any.matches[0].item;
          errHtml.push('<div class="ai-warn">کالای <b>' + esc_(first.name) + '</b> پیدا شد ولی موجودی فعلی آن <b>' + esc_(num_(first.stockM2 || 0)) + ' متر</b>' + (first.archived ? ' (بایگانی)' : '') + ' است.</div>');
        } else {
          errHtml.push('<div class="ai-warn">کالایی مطابق «<b>' + esc_(ln.query) + '</b>» پیدا نشد.</div>');
        }
        return;
      }

      var top = found.matches[0];
      var second = found.matches[1];
      // رفع ابهام اگر دو کالا با امتیاز نزدیک وجود دارد (مثلاً دو درجه متفاوت وقتی کاربر درجه را نگفته)
      var ambiguous = second && (top.score - second.score) < 30;
      if (ambiguous) {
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
        errHtml.push('<div class="ai-warn">' + esc_(r.error) + '</div>');
      } else {
        var g2 = gradeLbl_(top.item.grade);
        addedHtml.push(
          '<div class="ai-ok">✓ <b>' + esc_(num_(ln.qty)) + ' ' + esc_(unitFa_(ln.unit)) + '</b> از «' +
          esc_(top.item.name) + (g2 ? ' — درجه ' + esc_(g2) : '') + '» اضافه شد (' + esc_(num_(r.reqM2)) + ' متر).' +
          (r.overStock ? ' <span class="ai-badge ai-badge-err">بیش از موجودی! موجود: ' + esc_(num_(r.availM2)) + ' متر</span>' : '') +
          '</div>'
        );
      }
    });

    return { addedHtml: addedHtml, choiceHtml: choiceHtml, errHtml: errHtml };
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
    inventory: [['کم‌موجودها', 'کم موجودها'], ['خلاصه امروز', 'خلاصه امروز'], ['گزارش روزانه', 'گزارش روزانه'], ['حواله جدید', 'حواله جدید']],
    newwaybill: [['حواله جدید (یکی‌یکی)', 'حواله جدید'], ['کادرهای خالی', 'کادرهای خالی'], ['بررسی و ثبت', 'ثبت کن'], ['راهنما', 'راهنما']],
    loading: [['بارگیری مانده', 'بارگیری مانده'], ['حواله‌های خروجی', 'لیست حواله ها'], ['حواله جدید', 'حواله جدید']],
    waybills: [['حواله‌های خروجی', 'لیست حواله ها'], ['حواله‌های ورودی', 'رسیدهای ورودی'], ['بارگیری مانده', 'بارگیری مانده'], ['حواله جدید', 'حواله جدید']],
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
    ['اسکنر','اسکنر رو باز کن'],['گردش موجودی','برو به گردش موجودی'],['بیشتر','برو به بیشتر']
  ];
  var DEFAULT_CHIPS = [['خلاصه امروز', 'خلاصه امروز'], ['کم‌موجودها', 'کم موجودها'], ['بارگیری مانده', 'بارگیری مانده'], ['حواله جدید', 'حواله جدید'], ['حواله‌های خروجی', 'لیست حواله ها'], ['حواله‌های ورودی', 'رسیدهای ورودی'], ['گزارش روزانه', 'گزارش روزانه'], ['راهنما', 'راهنما']];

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

    if (cmd.intent === 'wb_exit') {
      wizEnd_();
      setMode_('idle');
      appendBot_('<div class="ai-note">از حالت پر کردن حواله خارج شدید. اطلاعات فرم دست‌نخورده ماند.</div>');
      return;
    }

    if (cmd.intent === 'wb_clear') {
      wizEnd_();
      clearWbForm_();
      setMode_('waybill');
      appendBot_('<div class="ai-ok">✓ فرم حواله خروجی پاک شد و آمادهٔ حواله جدید است.</div>' + wbStatusCardHtml_('فرم حواله (خالی)', false));
      return;
    }

    if (cmd.intent === 'wb_status') {
      appendBot_(wbStatusCardHtml_('وضعیت فعلی فرم حواله خروجی', false));
      return;
    }

    if (cmd.intent === 'wb_submit') {
      appendBot_(
        '<div class="ai-note">برای جلوگیری از خطا، قبل از ثبت نهایی خلاصهٔ حواله را بررسی و دکمهٔ <b>«تأیید و ثبت حواله»</b> را بزنید:</div>' +
        wbStatusCardHtml_('تأیید ثبت حواله خروجی', true)
      );
      return;
    }

    if (cmd.intent === 'wb_fill') {
      var fieldsAny = Object.keys(cmd.fields || {}).some(function (k) { return !!cmd.fields[k]; });
      if (!fieldsAny && !(cmd.lines && cmd.lines.length) && !cmd.wantSubmit) {
        wizStart_(false);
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
      if (cmd.focus) {
        var focusEl = document.getElementById(cmd.focus);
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
      var qaRes = Core.computeDataQa(st, cmd, todayIso_());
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
    if (act === 'wiz-continue') { wizShow_(0, '', true); return; }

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

    if (act === 'wb-goto-form') {
      if (typeof window.switchTab === 'function') window.switchTab('newwaybill');
      dock_();
      return;
    }

    if (act === 'wb-clear-form') {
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

  // ---- ورودی صوتی فارسی ----
  function startMic_() {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { toast_('ورود صوتی در این مرورگر پشتیبانی نمی‌شود'); return; }
    var micBtn = document.getElementById('aiMicBtn');
    if (ctx.micActive && ctx.micRec) {
      try { ctx.micRec.stop(); } catch (e) {}
      ctx.micActive = false;
      if (micBtn) micBtn.classList.remove('listening');
      return;
    }
    var rec = new SR();
    rec.lang = 'fa-IR';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    ctx.micRec = rec;
    ctx.micActive = true;
    if (micBtn) micBtn.classList.add('listening');
    toast_('گوش می‌دهم، بگویید...');
    rec.onresult = function (e) {
      ctx.micActive = false;
      if (micBtn) micBtn.classList.remove('listening');
      var transcript = (e.results && e.results[0] && e.results[0][0] && e.results[0][0].transcript || '').trim();
      if (transcript) { ctx.lastVoice = true; ask(transcript); }
    };
    rec.onerror = function () {
      ctx.micActive = false;
      if (micBtn) micBtn.classList.remove('listening');
      toast_('صدا شنیده نشد، دوباره تلاش کنید');
    };
    rec.onend = function () {
      ctx.micActive = false;
      if (micBtn) micBtn.classList.remove('listening');
    };
    try { rec.start(); } catch (err) {
      ctx.micActive = false;
      if (micBtn) micBtn.classList.remove('listening');
    }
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

  async function handleImageFile(file) {
    ensureUI_();
    var sheet = document.getElementById('aiSheet');
    if (sheet && sheet.style.display === 'none') sheet.style.display = 'flex';
    if (!file) return null;
    if (ctx.provider === 'offline') {
      ctx.activeEngineTag = '';
      appendBot_('<div class="ai-warn">برای خواندن عکس حواله، موتور MOBO را از «تنظیمات موتور» روی <b>خودکار</b> بگذارید.</div>');
      return null;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      ctx.activeEngineTag = '';
      appendBot_('<div class="ai-warn">اتصال اینترنت برقرار نیست؛ خواندن عکس حواله نیاز به اینترنت و موتور هوشمند MOBO دارد.</div>');
      return null;
    }
    var token = await getAuthToken_();
    if (!token) {
      ctx.activeEngineTag = '';
      appendBot_('<div class="ai-warn">برای خواندن عکس حواله، ابتدا با حساب <b>مدیر</b> در اتصال آنلاین وارد شوید.</div>');
      return null;
    }
    appendUser_('📷 عکس حواله: ' + (file.name || 'تصویر'));
    ctx.activeEngineTag = '';
    var pending = appendBot_('<div class="ai-thinking">در حال خواندن تصویر حواله با MOBO...</div>');
    try {
      var imgData = await compressImageFile_(file);
      var res = await fetch('/api/assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + token
        },
        body: JSON.stringify({
          kind: 'image',
          mimeType: imgData.mimeType,
          imageBase64: imgData.imageBase64,
          catalog: compactCatalog_()
        })
      });
      var json = await res.json().catch(function () { return null; });
      if (pending && pending.parentNode) pending.remove();
      if (!res.ok || !json || !json.ok || !json.data) {
        ctx.activeEngineTag = '';
        appendBot_('<div class="ai-warn">' + esc_((json && json.error) || 'خواندن عکس حواله ناموفق بود.') + '</div>');
        return null;
      }
      if (typeof window.switchTab === 'function') window.switchTab('newwaybill');
      setMode_('waybill');
      ctx.activeEngineTag = formatEngineTag_('gemini', false);
      var parts = ['<div class="ai-ok">✓ اطلاعات عکس حواله استخراج و در فرم پیش‌پر شد (لطفاً پیش از ثبت، تمام اعداد را بررسی کنید).</div>'];
      var d = json.data;
      if (d.notes) parts.push('<div class="ai-tiny">تذکر مدل: ' + esc_(d.notes) + '</div>');
      var applied = applyWbFields_(d.fields || {});
      if (applied.autoPhoneMsg) parts.push('<div class="ai-tiny">' + esc_(applied.autoPhoneMsg) + '</div>');
      if (Array.isArray(d.lines) && d.lines.length) {
        var lr = processLinesForWb_(d.lines);
        parts = parts.concat(lr.addedHtml, lr.errHtml, lr.choiceHtml);
      }
      parts.push(wbStatusCardHtml_('پیش‌نمایش حواله استخراج‌شده از عکس', false));
      appendBot_(parts.join(''));
      ctx.activeEngineTag = '';
      return d;
    } catch (err) {
      if (pending && pending.parentNode) pending.remove();
      ctx.activeEngineTag = '';
      appendBot_('<div class="ai-warn">خطا در ارسال تصویر به سرور؛ دوباره تلاش کنید.</div>');
      return null;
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
    setTimeout(function () { loadOfflineTts_().catch(function () {}); }, 600);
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
    var inp = document.getElementById('aiInput');
    if (inp && !isNarrow_()) { try { inp.focus(); } catch (e) {} }
    refreshServerStatus_();
    speak_('سلام پارسا عزیزم، من اینجام. کدوم قسمت بریم و چکار کنیم؟', true);
  }

  function close() {
    var sheet = document.getElementById('aiSheet');
    if (sheet) sheet.style.display = 'none';
    if (ctx.micActive && ctx.micRec) {
      try { ctx.micRec.stop(); } catch (e) {}
      ctx.micActive = false;
    }
    stopSpeak_();
  }

  function toggle() {
    ensureUI_();
    var sheet = document.getElementById('aiSheet');
    var panel = panelEl_();
    if (sheet && sheet.style.display !== 'none') {
      // اگر جمع شده بود، با کلیک روی دکمهٔ شناور باز می‌شود؛ وگرنه بسته می‌شود
      if (panel && panel.classList.contains('collapsed')) panel.classList.remove('collapsed');
      else close();
    } else open();
  }

  function reset() {
    ensureUI_();
    ctx.pendingChoices = Object.create(null);
    ctx.shareBoxes = Object.create(null);
    wizEnd_();
    setMode_('idle');
    var msgs = document.getElementById('aiMsgs');
    if (msgs) msgs.innerHTML = '';
    renderWelcome_();
  }

  function runOffline_(clean, isFailover, extraNote) {
    ctx.activeEngineTag = formatEngineTag_('offline', Boolean(isFailover));
    var cmd = Core.parseCommand(clean, { mode: ctx.mode });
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
      var res = await fetch(base + '/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
        body: JSON.stringify(body)
      });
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
      var res = await fetch('/api/assistant', {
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
      });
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

    // حالت یکی‌یکی: ورودی مستقیم در کادر فعلی فرم می‌نشیند (دکمه‌های میانبر مستثنی‌اند)
    if (!(opts && opts.command) && wizHandleText_(clean)) return null;

    // پرسش آماری از داده‌های خود انبار: همیشه محلی و فوری جواب داده می‌شود
    try {
      var preCmd = Core.parseCommand(clean, { mode: ctx.mode });
      if (preCmd && ['dataQa','navigate','phone_lookup','location_empty','placement_suggest','placement_prepare'].indexOf(preCmd.intent) !== -1) { handleCommand_(preCmd); return preCmd; }
    } catch (e) {}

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
    refreshStatus: refreshServerStatus_,
    parse: function (t) { return Core.parseCommand(t, { mode: ctx.mode }); },
    getMode: function () { return ctx.mode; }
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

  document.addEventListener('click', function (e) {
    if (e.target && e.target.closest && e.target.closest('.nav-btn')) setTimeout(function () { refreshChips_(false); }, 0);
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
