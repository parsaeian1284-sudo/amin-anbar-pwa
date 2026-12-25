/* ============================================================
   scanner.js — اسکنر کد کالا با دوربین (QR / بارکد)
   نسخه ۵.۶.۴ ستاره / ۵.۷.۳ امین — فایل یکسان در هر دو برنامه
   هسته: BarcodeDetector بومی (کروم اندروید) + پشتیبان html5-qrcode
   ============================================================ */
(function () {
  'use strict';

  let overlay_ = null, stage_ = null, video_ = null, statusEl_ = null, torchBtn_ = null, frame_ = null;
  let stream_ = null, detector_ = null, hxScanner_ = null;
  let running_ = false, hitDone_ = false, audioCtx_ = null;
  let torchOn_ = false, torchTrack_ = null, nativeMode_ = false, startSeq_ = 0;

  const FA = '۰۱۲۳۴۵۶۷۸۹', AR = '٠١٢٣٤٥٦٧٨٩';
  function toEn_(s) {
    return String(s || '')
      .replace(/[۰-۹]/g, function (d) { return FA.indexOf(d); })
      .replace(/[٠-٩]/g, function (d) { return AR.indexOf(d); });
  }

  function beep_() {
    try {
      audioCtx_ = audioCtx_ || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx_.state === 'suspended') audioCtx_.resume();
      const t = audioCtx_.currentTime;
      const o = audioCtx_.createOscillator(), g = audioCtx_.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(880, t);
      o.frequency.setValueAtTime(1320, t + 0.09);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      o.connect(g); g.connect(audioCtx_.destination);
      o.start(t); o.stop(t + 0.26);
    } catch (e) { /* بی‌صدا */ }
  }
  function vibrate_() { try { if (navigator.vibrate) navigator.vibrate([60, 40, 60]); } catch (e) {} }

  function setStatus_(msg, isErr) {
    if (!statusEl_) return;
    statusEl_.textContent = msg || '';
    statusEl_.style.color = isErr ? '#f8b4b4' : '#d8cba4';
  }

  function buildOverlay_() {
    if (overlay_) return;
    overlay_ = document.createElement('div');
    overlay_.id = 'scanOverlay';
    overlay_.innerHTML =
      '<div class="scan-head">' +
        '<b>اسکن کد کالا</b>' +
        '<div style="display:flex;gap:8px">' +
          '<button type="button" class="scan-torch" id="scanTorch" title="چراغ">⚡</button>' +
          '<button type="button" class="scan-close" id="scanClose" title="بستن">✕</button>' +
        '</div>' +
      '</div>' +
      '<div class="scan-stage" id="scanStage">' +
        '<video id="scanVideo" playsinline muted autoplay></video>' +
        '<div class="scan-libbox" id="scanLibBox"></div>' +
        '<div class="scan-frame" id="scanFrame"><i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="c4"></i><div class="scan-line"></div></div>' +
        '<div class="scan-status" id="scanStatus"></div>' +
      '</div>' +
      '<div class="scan-hint">کد کالا یا QR روی جعبه را داخل کادر طلایی بگیرید</div>';
    document.body.appendChild(overlay_);
    stage_ = overlay_.querySelector('#scanStage');
    video_ = overlay_.querySelector('#scanVideo');
    statusEl_ = overlay_.querySelector('#scanStatus');
    torchBtn_ = overlay_.querySelector('#scanTorch');
    frame_ = overlay_.querySelector('#scanFrame');
    overlay_.querySelector('#scanClose').addEventListener('click', closeScanner);
    torchBtn_.addEventListener('click', toggleTorch_);
    overlay_.addEventListener('click', function (e) { if (e.target === overlay_) closeScanner(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && running_) closeScanner(); });
  }

  function loadScript_(src) {
    return new Promise(function (resolve, reject) {
      const existing = document.querySelector('script[src="' + src.replace(/"/g, '\\"') + '"]');
      if (existing) {
        if (existing.dataset.loaded === '1') return resolve();
        existing.addEventListener('load', function () { resolve(); }, { once: true });
        existing.addEventListener('error', function () { reject(new Error('load-fail')); }, { once: true });
        return;
      }
      const s = document.createElement('script');
      s.src = src; s.async = true; s.referrerPolicy = 'no-referrer';
      s.onload = function () { s.dataset.loaded = '1'; resolve(); };
      s.onerror = function () { try { s.remove(); } catch (e) {} reject(new Error('load-fail')); };
      document.head.appendChild(s);
    });
  }

  async function startCamera_() {
    if (running_) return;
    const mySeq = ++startSeq_;
    running_ = true; hitDone_ = false;
    overlay_.classList.add('show');
    document.body.style.overflow = 'hidden';
    setStatus_('در حال روشن شدن دوربین…', false);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatus_('این مرورگر از دوربین پشتیبانی نمی‌کند.', true); running_ = false; return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
      if (!running_ || mySeq !== startSeq_) {
        try { s.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
        return;
      }
      stream_ = s;
    } catch (err) {
      if (!running_ || mySeq !== startSeq_) return;
      running_ = false;
      if (err && err.name === 'NotAllowedError') setStatus_('اجازه‌ی دوربین داده نشد — از تنظیمات مرورگر، دوربین این سایت را مجاز کنید.', true);
      else if (err && err.name === 'NotFoundError') setStatus_('دوربینی روی این گوشی پیدا نشد.', true);
      else setStatus_('دوربین روشن نشد: ' + ((err && err.name) || 'خطا'), true);
      return;
    }
    video_.srcObject = stream_;
    try { await video_.play(); } catch (e) { /* autoplay guard */ }
    if (!running_ || mySeq !== startSeq_) {
      try { if (stream_) stream_.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
      stream_ = null;
      return;
    }
    video_.style.display = 'block';

    // torch capability (native path only)
    try {
      const tr = stream_.getVideoTracks()[0];
      const cap = tr.getCapabilities ? tr.getCapabilities() : {};
      if (cap.torch) { torchTrack_ = tr; torchBtn_.style.display = 'inline-block'; }
    } catch (e) { /* noop */ }

    // native BarcodeDetector first
    if ('BarcodeDetector' in window) {
      try {
        let formats = ['qr_code', 'code_128', 'code_39', 'ean_13', 'ean_8', 'data_matrix'];
        try {
          const supported = await window.BarcodeDetector.getSupportedFormats();
          if (!running_ || mySeq !== startSeq_) return;
          formats = formats.filter(function (f) { return supported.indexOf(f) >= 0; });
        } catch (e) { /* keep defaults */ }
        if (!running_ || mySeq !== startSeq_) return;
        try { detector_ = formats.length ? new window.BarcodeDetector({ formats: formats }) : new window.BarcodeDetector(); }
        catch (e) { detector_ = new window.BarcodeDetector(); }
        nativeMode_ = true;
        setStatus_('', false);
        nativeLoop_(mySeq);
        return;
      } catch (e) { detector_ = null; }
    }
    if (!running_ || mySeq !== startSeq_) return;
    // fallback: html5-qrcode (bundled, works offline)
    // ابتدا استریم دوربین قبلی بسته می‌شود تا روی iOS/Firefox خطای دوربین اشغال رخ ندهد
    try { if (stream_) stream_.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
    stream_ = null;
    torchTrack_ = null; torchOn_ = false;
    if (torchBtn_) { torchBtn_.style.display = 'none'; torchBtn_.classList.remove('on'); }
    if (video_) { try { video_.pause(); video_.srcObject = null; } catch (e) {} video_.style.display = 'none'; }
    try {
      setStatus_('در حال آماده‌سازی اسکنر…', false);
      if (!window.Html5Qrcode) await loadScript_('./html5-qrcode.min.js');
      if (!running_ || mySeq !== startSeq_) return;
      const box = Math.round(Math.min(stage_.clientWidth || 320, stage_.clientHeight || 480) * 0.72);
      hxScanner_ = new window.Html5Qrcode('scanLibBox');
      await hxScanner_.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: box, height: box } },
        function (text) { if (running_ && mySeq === startSeq_) onDetected_(text); },
        function () { /* frame miss */ }
      );
      if (!running_ || mySeq !== startSeq_) {
        try { if (hxScanner_) { const s = hxScanner_; hxScanner_ = null; await s.stop(); s.clear(); } } catch (e) { hxScanner_ = null; }
        return;
      }
      const lib = stage_.querySelector('#scanLibBox');
      if (lib) { const v = lib.querySelector('video'); if (v) v.muted = true; }
      nativeMode_ = false;
      setStatus_('', false);
    } catch (err) {
      if (!running_ || mySeq !== startSeq_) return;
      running_ = false;
      setStatus_('اسکنر راه نیفتاد — گوشی یا مرورگر قدیمی است.', true);
    }
  }

  async function nativeLoop_(mySeq) {
    if (!running_ || !detector_ || (mySeq != null && mySeq !== startSeq_)) return;
    try {
      const codes = await detector_.detect(video_);
      if (codes && codes.length && codes[0].rawValue) { onDetected_(codes[0].rawValue); return; }
    } catch (e) { /* retry */ }
    if (running_ && (mySeq == null || mySeq === startSeq_)) setTimeout(function () { nativeLoop_(mySeq); }, 180);
  }

  function onDetected_(raw) {
    if (hitDone_ || !running_) return;
    hitDone_ = true;
    beep_(); vibrate_();
    overlay_.classList.add('scan-hit');
    setTimeout(function () {
      const code = toEn_(raw).trim();
      closeScanner();
      handleResult_(code);
    }, 320);
  }

  async function toggleTorch_() {
    if (!torchTrack_) return;
    try {
      torchOn_ = !torchOn_;
      await torchTrack_.applyConstraints({ advanced: [{ torch: torchOn_ }] });
      torchBtn_.classList.toggle('on', torchOn_);
    } catch (e) { torchOn_ = false; }
  }

  function closeScanner() {
    running_ = false; hitDone_ = false; startSeq_++;
    overlay_ && overlay_.classList.remove('show');
    overlay_ && overlay_.classList.remove('scan-hit');
    document.body.style.overflow = '';
    try { if (stream_) stream_.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
    stream_ = null; detector_ = null; nativeMode_ = false;
    torchTrack_ = null; torchOn_ = false;
    if (torchBtn_) { torchBtn_.style.display = 'none'; torchBtn_.classList.remove('on'); }
    if (video_) { try { video_.pause(); video_.srcObject = null; } catch (e) {} }
    if (hxScanner_) {
      try {
        const s = hxScanner_; hxScanner_ = null;
        Promise.resolve(s.stop()).then(function () { return s.clear(); }).catch(function () {});
      } catch (e) { hxScanner_ = null; }
    }
    const libBox = stage_ && stage_.querySelector('#scanLibBox');
    if (libBox) libBox.innerHTML = '';
  }

  function handleResult_(code) {
    if (!code) return;
    const S = window;
    const st = (typeof state !== 'undefined' && state) ? state : null;
    // ۱) کالا: کد دقیق یا شناسه یا نام
    let it = null;
    if (st && Array.isArray(st.items)) {
      it = st.items.find(function (i) { return String(i.code || '').toLowerCase() === code.toLowerCase(); })
        || st.items.find(function (i) { return String(i.id) === code; });
      if (!it && code.length >= 2) it = st.items.find(function (i) { return String(i.name || '').indexOf(code) >= 0; });
    }
    if (it) {
      if (S.toast) S.toast('📦 ' + (it.code || '') + ' · ' + (it.name || '') + ' — موجودی ' + (S.faNum ? S.faNum(it.stockM2 || 0) : it.stockM2) + ' متر');
      if (S.goItem) S.goItem(String(it.code || it.id));
      return;
    }
    // ۲) حواله: شماره حواله (با یکسان‌سازی ارقام فارسی/عربی)
    if (st && Array.isArray(st.waybills)) {
      const wb = st.waybills.find(function (w) { return toEn_(w.no || '').trim().toLowerCase() === code.toLowerCase(); });
      if (wb) {
        if (S.switchTab) S.switchTab('waybills');
        const inp = document.getElementById('uniSearch');
        if (inp && S.runUniSearch) { inp.value = code; S.runUniSearch(); }
        if (S.toast) S.toast('🧾 حواله ' + code + (wb.customer ? ' · ' + wb.customer : ''));
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    }
    if (S.toast) S.toast('چنین کدی پیدا نشد: ' + code);
  }


  window.openScanner = function () { buildOverlay_(); startCamera_(); };
  window.closeScanner = closeScanner;
})();