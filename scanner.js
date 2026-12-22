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
  let torchOn_ = false, torchTrack_ = null, nativeMode_ = false;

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
        '<div class="scan-frame" id="scanFrame"></div>' +
      '</div>' +
      '<div class="scan-status" id="scanStatus">دوربین را به کد بگیرید</div>';
    document.body.appendChild(overlay_);
    stage_ = overlay_.querySelector('#scanStage');
    video_ = overlay_.querySelector('#scanVideo');
    statusEl_ = overlay_.querySelector('#scanStatus');
    torchBtn_ = overlay_.querySelector('#scanTorch');
    frame_ = overlay_.querySelector('#scanFrame');
    overlay_.querySelector('#scanClose').onclick = closeScanner;
    torchBtn_.onclick = toggleTorch_;
  }

  function toggleTorch_() {
    if (!torchTrack_) return;
    torchOn_ = !torchOn_;
    try {
      torchTrack_.applyConstraints({ advanced: [{ torch: torchOn_ }] });
      if (torchBtn_) torchBtn_.classList.toggle('on', torchOn_);
    } catch (e) {}
  }

  async function startCamera_() {
    if (running_) return;
    running_ = true; hitDone_ = false;
    overlay_.classList.add('show');
    document.body.style.overflow = 'hidden';
    setStatus_('در حال باز کردن دوربین…');
    try {
      stream_ = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      video_.srcObject = stream_;
      await video_.play();
      const tracks = stream_.getVideoTracks();
      if (tracks[0]) {
        torchTrack_ = tracks[0];
        const caps = tracks[0].getCapabilities && tracks[0].getCapabilities();
        if (caps && caps.torch) torchBtn_.style.display = 'inline-block';
      }
      if ('BarcodeDetector' in window) {
        nativeMode_ = true;
        detector_ = new BarcodeDetector({ formats: ['qr_code', 'ean_13', 'code_128', 'code_39'] });
        setStatus_('اسکنر بومی آماده — کد را در قاب قرار دهید');
        requestAnimationFrame(scanNative_);
      } else {
        setStatus_('در حال بارگذاری پشتیبان…');
        // fallback to html5-qrcode if available
        if (typeof Html5Qrcode !== 'undefined') {
          const libBox = stage_.querySelector('#scanLibBox');
          hxScanner_ = new Html5Qrcode('scanLibBox');
          await hxScanner_.start({ facingMode: 'environment' }, { fps: 10, qrbox: 250 }, onScanSuccess_, onScanError_);
          setStatus_('اسکنر پشتیبان آماده');
        } else {
          setStatus_('اسکنر پشتیبانی نمی‌شود', true);
        }
      }
    } catch (e) {
      setStatus_('خطا در باز کردن دوربین: ' + (e.message || e), true);
      running_ = false;
    }
  }

  function scanNative_() {
    if (!running_ || hitDone_ || !detector_ || !video_) return;
    detector_.detect(video_).then(function (codes) {
      if (codes && codes.length) {
        const raw = codes[0].rawValue;
        if (raw) onScanSuccess_(raw);
      }
      if (running_ && !hitDone_) requestAnimationFrame(scanNative_);
    }).catch(function () {
      if (running_ && !hitDone_) requestAnimationFrame(scanNative_);
    });
  }

  function onScanSuccess_(code) {
    if (hitDone_) return;
    hitDone_ = true;
    code = toEn_(String(code || '').trim());
    if (!code) { hitDone_ = false; return; }
    beep_(); vibrate_();
    overlay_.classList.add('scan-hit');
    setStatus_('کد پیدا شد: ' + code);
    setTimeout(function () {
      closeScanner();
      handleResult_(code);
    }, 600);
  }

  function onScanError_() {}

  function closeScanner() {
    running_ = false; hitDone_ = false;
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
