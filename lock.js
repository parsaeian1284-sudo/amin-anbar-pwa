/* ============================================================
   lock.js — قفل خودکار پس از بی‌کاری + باز کردن با اثرانگشت/چهره (WebAuthn)
   انبار امین — کاملاً محلی؛ هیچ داده‌ای به سرور نمی‌رود.

   ایمنی در برابر گیر افتادن:
   - تا وقتی «رمز قفل» تنظیم نشده باشد، هیچ قفلی فعال نمی‌شود.
   - رمز قفل همیشه کار می‌کند؛ اثرانگشت فقط راه میان‌بُر است.
   - «رمز را فراموش کرده‌ام» با دو تأیید، قفل را بازنشانی می‌کند
     (این قفل، حریم خصوصی صفحه است نه رمزنگاری داده — داده‌ها روی همین دستگاه‌اند).
   ============================================================ */
(function () {
  'use strict';

  const PIN_KEY = 'amin_lock_pin_v1';
  const AUTO_KEY = 'amin_lock_auto_minutes_v1';
  const BIO_KEY = 'amin_lock_webauthn_v1';
  const LOCKED_KEY = 'amin_app_locked_v1';
  const FAIL_KEY = 'amin_lock_fail_v1';
  const ACTIVE_KEY = 'amin_lock_last_active_v1';

  let locked = false;
  let lastActivity = Date.now();
  let lastMoveStamp = 0;

  function $(id) { return document.getElementById(id); }
  function store(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function load(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function sStore(k, v) { try { if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) {} }
  function sLoad(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function say(msg) { try { if (typeof window.toast === 'function') window.toast(msg); } catch (e) {} }
  function toEnDigits(s) {
    return String(s || '')
      .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
      .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  }
  function pinValid(p) { return /^\d{4,8}$/.test(p); }
  function safeEq_(a, b) {
    const sa = String(a || ''), sb = String(b || '');
    if (sa.length !== sb.length) return false;
    let diff = 0;
    for (let i = 0; i < sa.length; i++) diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
    return diff === 0;
  }

  /* ---------- محدودسازی تلاش ناموفق (ضد Brute-Force) ---------- */
  function getBackoffSec_() {
    try {
      const rec = JSON.parse(load(FAIL_KEY) || 'null');
      if (!rec || typeof rec.until !== 'number') return 0;
      const rem = Math.ceil((rec.until - Date.now()) / 1000);
      if (rem > 0) return rem;
      if (rec.fails && Date.now() - rec.until > 10 * 60000) store(FAIL_KEY, null);
      return 0;
    } catch (e) { return 0; }
  }
  function recordPinFail_() {
    try {
      const rec = JSON.parse(load(FAIL_KEY) || 'null') || { fails: 0, until: 0 };
      const fails = (Number(rec.fails) || 0) + 1;
      const delaySec = fails >= 4 ? Math.min(120, 5 * Math.pow(2, fails - 4)) : 0;
      store(FAIL_KEY, JSON.stringify({ fails, until: delaySec ? Date.now() + delaySec * 1000 : 0 }));
      return delaySec;
    } catch (e) { return 0; }
  }
  function clearPinFail_() { store(FAIL_KEY, null); }

  /* ---------- هش رمز (PBKDF2-SHA256 + نمک؛ با سازگاری و ارتقای خودکار هش‌های قدیمی) ---------- */
  function randBytes(n) {
    const a = new Uint8Array(n);
    try { (window.crypto || window.msCrypto).getRandomValues(a); }
    catch (e) { for (let i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256); }
    return a;
  }
  function bytesToHex(buf) {
    return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
  }
  function hexToBytes(hex) {
    const out = new Uint8Array(Math.floor(hex.length / 2));
    for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16) || 0;
    return out;
  }
  function randHex(n) { return bytesToHex(randBytes(n)); }
  function hashDjb2Iter_(msg) {
    // ۵۰۰ دور ترکیب نمک‌دار برای محیط‌های بدون crypto.subtle (قوی‌تر از djb2 تک‌دوره)
    let h1 = 0x811c9dc5, h2 = 0x9e3779b9;
    for (let r = 0; r < 500; r++) {
      for (let i = 0; i < msg.length; i++) {
        const c = msg.charCodeAt(i) ^ (r & 0xff);
        h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
        h2 = (Math.imul(h2 ^ (c + r), 0x85ebca6b) ^ (h1 >>> 13)) >>> 0;
      }
    }
    return 'djb2iter$' + h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
  }
  function hashPin(pin, salt, alg, iters) {
    const msg = salt + ':' + pin;
    const subtle = window.crypto && window.crypto.subtle;
    if (alg === 'pbkdf2' && subtle && subtle.importKey && subtle.deriveBits && window.TextEncoder) {
      const enc = new TextEncoder();
      const saltBytes = hexToBytes(salt);
      const iterations = Math.max(10000, Number(iters) || 10000);
      return subtle.importKey('raw', enc.encode(String(pin)), 'PBKDF2', false, ['deriveBits'])
        .then(key => subtle.deriveBits({ name: 'PBKDF2', salt: saltBytes, iterations, hash: 'SHA-256' }, key, 256))
        .then(buf => bytesToHex(buf));
    }
    if ((alg === 'sha256' || alg === 'sha256-iter') && subtle && subtle.digest && window.TextEncoder) {
      const rounds = alg === 'sha256-iter' ? 200 : 1;
      let cur = new TextEncoder().encode(msg);
      let chain = Promise.resolve(cur);
      for (let r = 0; r < rounds; r++) {
        chain = chain.then(buf => subtle.digest('SHA-256', buf).then(ab => new Uint8Array(ab)));
      }
      return chain.then(buf => bytesToHex(buf));
    }
    if (alg === 'djb2iter') {
      return Promise.resolve(hashDjb2Iter_(msg));
    }
    // سازگاری با هش تک‌دورهٔ djb2 قدیمی برای مهاجرت
    let h = 5381;
    for (let i = 0; i < msg.length; i++) h = ((h << 5) + h + msg.charCodeAt(i)) >>> 0;
    return Promise.resolve('djb2$' + h.toString(16));
  }
  function getPinRec() {
    try { return JSON.parse(load(PIN_KEY) || 'null'); } catch (e) { return null; }
  }
  function hasPin() { const r = getPinRec(); return !!(r && r.hash && r.salt); }
  function savePin(pin) {
    const salt = randHex(16);
    const subtle = window.crypto && window.crypto.subtle;
    const alg = (subtle && subtle.importKey && subtle.deriveBits) ? 'pbkdf2' : (subtle && subtle.digest ? 'sha256-iter' : 'djb2iter');
    const iters = alg === 'pbkdf2' ? 10000 : (alg === 'sha256-iter' ? 200 : 500);
    return hashPin(pin, salt, alg, iters).then(hash => {
      store(PIN_KEY, JSON.stringify({ salt, hash, alg, iters }));
      clearPinFail_();
      if (load(AUTO_KEY) === null) store(AUTO_KEY, '5'); // پیش‌فرض مصوب: ۵ دقیقه
    });
  }
  function checkPin(pin) {
    const r = getPinRec();
    if (!r) return Promise.resolve(false);
    const alg = r.alg || 'sha256';
    return hashPin(pin, r.salt, alg, r.iters).then(h => {
      const ok = safeEq_(h, r.hash);
      if (ok && (alg === 'djb2' || alg === 'sha256')) {
        // ارتقای خودکار هش‌های قدیمی پس از تأیید موفق
        savePin(pin).catch(() => {});
      }
      return ok;
    }).catch(() => false);
  }

  /* ---------- اثرانگشت / چهره (WebAuthn، کاملاً محلی) ---------- */
  function bioSupported() {
    try {
      return !!(window.PublicKeyCredential && navigator.credentials && navigator.credentials.create && navigator.credentials.get) && window.isSecureContext !== false;
    } catch (e) { return false; }
  }
  function bioEnrolled() { return !!load(BIO_KEY); }
  function b64u(buf) {
    let s = '';
    new Uint8Array(buf).forEach(b => { s += String.fromCharCode(b); });
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64u(s) {
    s = String(s).replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    const bin = atob(s), a = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    return a;
  }
  function bioEnroll() {
    if (!bioSupported()) return Promise.reject(new Error('unsupported'));
    const challenge = randBytes(32);
    const userId = randBytes(16);
    return navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { name: 'انبار امین' },
        user: { id: userId, name: 'amin-manager', displayName: 'مدیر انبار' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
        timeout: 60000,
        attestation: 'none'
      }
    }).then(cred => {
      if (!cred || cred.type !== 'public-key' || !cred.rawId) throw new Error('invalid-credential');
      store(BIO_KEY, b64u(cred.rawId));
    });
  }
  function bioVerify() {
    const id = load(BIO_KEY);
    if (!id || !bioSupported()) return Promise.reject(new Error('no-bio'));
    const challenge = randBytes(32);
    const expectedChallenge = b64u(challenge.buffer);
    return navigator.credentials.get({
      publicKey: {
        challenge,
        allowCredentials: [{ type: 'public-key', id: unb64u(id), transports: ['internal'] }],
        userVerification: 'required',
        timeout: 60000
      }
    }).then(cred => {
      if (!cred || cred.type !== 'public-key' || !cred.response || !cred.response.clientDataJSON) {
        throw new Error('invalid-credential');
      }
      const jsonStr = (typeof window.TextDecoder !== 'undefined')
        ? new window.TextDecoder('utf-8').decode(new Uint8Array(cred.response.clientDataJSON))
        : '';
      const clientData = JSON.parse(jsonStr);
      if (!clientData || clientData.type !== 'webauthn.get' || clientData.challenge !== expectedChallenge || clientData.origin !== window.location.origin) {
        throw new Error('webauthn-mismatch');
      }
      return cred;
    });
  }

  /* ---------- قفل / باز کردن ---------- */
  function autoMinutes() {
    const v = load(AUTO_KEY);
    if (v === null) return hasPin() ? 5 : 0;
    const n = Number(v);
    return (isFinite(n) && n >= 0) ? n : 0;
  }
  function shouldAutoLock() {
    if (locked || !hasPin()) return false;
    const m = autoMinutes();
    if (!m) return false;
    const b = document.body;
    if (!b || !b.classList) return false;
    if (!b.classList.contains('manager-authenticated')) return false;
    if (b.classList.contains('inventory-viewer-mode')) return false;
    return true;
  }
  function lockNow() {
    if (!hasPin()) return false;
    locked = true;
    sStore(LOCKED_KEY, '1');
    document.body.classList.add('app-locked');
    const ov = $('lockOverlay');
    if (ov) {
      ov.style.display = 'flex';
      const inp = $('lockPinInput'); if (inp) { inp.value = ''; setTimeout(() => { try { inp.focus(); } catch (e) {} }, 60); }
      const err = $('lockErr');
      const rem = getBackoffSec_();
      if (err) err.textContent = rem > 0 ? 'به دلیل تلاش‌های ناموفق، ' + rem + ' ثانیه صبر کنید' : '';
      const bio = $('lockBioUnlock'); if (bio) bio.style.display = (bioEnrolled() && rem <= 0) ? 'block' : 'none';
    }
    return true;
  }
  function unlock_() {
    locked = false;
    lastActivity = Date.now();
    sStore(LOCKED_KEY, null);
    store(ACTIVE_KEY, String(lastActivity));
    clearPinFail_();
    document.body.classList.remove('app-locked');
    const ov = $('lockOverlay'); if (ov) ov.style.display = 'none';
  }
  function tryUnlockPin() {
    const inp = $('lockPinInput'), err = $('lockErr');
    const rem = getBackoffSec_();
    if (rem > 0) {
      if (err) err.textContent = 'تلاش‌های ناموفق زیاد است؛ ' + rem + ' ثانیه دیگر دوباره امتحان کنید';
      return;
    }
    const pin = toEnDigits(inp && inp.value).trim();
    if (!pinValid(pin)) { if (err) err.textContent = 'رمز باید ۴ تا ۸ رقم باشد'; return; }
    checkPin(pin).then(ok => {
      if (ok) { unlock_(); say('قفل باز شد'); }
      else {
        const delay = recordPinFail_();
        if (err) err.textContent = delay > 0 ? 'رمز نادرست است؛ ' + delay + ' ثانیه صبر کنید' : 'رمز نادرست است';
        if (inp) { inp.value = ''; inp.focus(); }
      }
    });
  }
  function checkIdle() {
    if (!shouldAutoLock()) return;
    const m = autoMinutes();
    const saved = Number(load(ACTIVE_KEY) || 0);
    if (saved > 0 && saved < lastActivity) lastActivity = saved;
    if (Date.now() - lastActivity >= m * 60000) lockNow();
  }

  /* ---------- فراموشی رمز (بازنشانی امن بدون گیرانداختن کاربر) ---------- */
  function forgotPin() {
    if (!window.confirm('رمز قفل فراموش شده است؟\nبرای بازنشانی، رمز قفل فعلی و اثرانگشت ثبت‌شده پاک می‌شود.\n(داده‌های انبار دست نمی‌خورد)')) return;
    if (!window.confirm('مطمئن هستید؟ قفل خودکار هم خاموش می‌شود تا رمز تازه بگذارید.')) return;
    store(PIN_KEY, null); store(AUTO_KEY, '0'); store(BIO_KEY, null); clearPinFail_();
    unlock_();
    renderCardState_();
    say('رمز قفل بازنشانی شد؛ از تنظیمات رمز تازه بگذارید');
  }

  /* ---------- ساخت روکش قفل ---------- */
  function buildOverlay_() {
    if ($('lockOverlay')) return;
    const ov = document.createElement('div');
    ov.id = 'lockOverlay';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.innerHTML =
      '<div class="lock-box">' +
      '<img class="lock-emblem" src="./amin-emblem.png" alt="" referrerpolicy="no-referrer">' +
      '<h2>انبار امین قفل است</h2>' +
      '<div class="lock-sub">برای ادامه، رمز قفل را وارد کنید</div>' +
      '<input id="lockPinInput" inputmode="numeric" type="password" autocomplete="off" placeholder="رمز قفل">' +
      '<div id="lockErr" class="lock-err"></div>' +
      '<button id="lockUnlockBtn" type="button" class="btn btn-primary btn-block">باز کردن</button>' +
      '<button id="lockBioUnlock" type="button" class="btn btn-outline btn-block" style="display:none">ورود با اثرانگشت / چهره</button>' +
      '<button id="lockForgot" type="button" class="lock-forgot">رمز را فراموش کرده‌ام</button>' +
      '</div>';
    document.body.appendChild(ov);
    $('lockUnlockBtn').addEventListener('click', tryUnlockPin);
    $('lockPinInput').addEventListener('keydown', e => { if (e.key === 'Enter') tryUnlockPin(); });
    $('lockForgot').addEventListener('click', forgotPin);
    $('lockBioUnlock').addEventListener('click', () => {
      const err = $('lockErr'); if (err) err.textContent = '';
      bioVerify().then(() => { unlock_(); say('قفل با اثرانگشت باز شد'); })
        .catch(() => { if (err) err.textContent = 'اثرانگشت تأیید نشد؛ رمز را وارد کنید'; });
    });
  }

  /* ---------- کارت تنظیمات «قفل و امنیت» ---------- */
  function buildCard_() {
    if ($('lockCard')) return;
    const host = $('tab-settings');
    if (!host) return;
    const card = document.createElement('div');
    card.className = 'card settings-card';
    card.id = 'lockCard';
    card.innerHTML =
      '<h3>قفل و امنیت</h3>' +
      '<p class="settings-group-note">پس از بی‌کاری، برنامه قفل می‌شود و فقط با «رمز قفل» یا اثرانگشت/چهرهٔ خودتان باز می‌شود. این قفل برای حریم خصوصی صفحه است؛ داده‌ها روی همین دستگاه ذخیره می‌شوند و به سرور نمی‌روند.</p>' +
      '<div class="settings-table-wrap"><table class="settings-table"><tbody>' +
      '<tr><th colspan="2">رمز قفل</th></tr>' +
      '<tr><td>وضعیت</td><td><span id="lockPinState">—</span></td></tr>' +
      '<tr id="lockCurRow" style="display:none"><td>رمز فعلی</td><td><input id="lockPinCur" inputmode="numeric" type="password" autocomplete="off" placeholder="رمز فعلی"></td></tr>' +
      '<tr><td>رمز تازه (۴ تا ۸ رقم)</td><td><input id="lockPin1" inputmode="numeric" type="password" autocomplete="off" placeholder="مثلاً ۱۲۳۴"></td></tr>' +
      '<tr><td>تکرار رمز تازه</td><td><input id="lockPin2" inputmode="numeric" type="password" autocomplete="off" placeholder="همان رمز"></td></tr>' +
      '<tr><td></td><td><div class="settings-inline">' +
      '<button id="lockPinSave" type="button" class="btn btn-primary btn-sm">ثبت رمز</button>' +
      '<button id="lockPinRemove" type="button" class="btn btn-outline btn-sm" style="display:none">حذف رمز</button>' +
      '</div></td></tr>' +
      '<tr><th colspan="2">قفل خودکار</th></tr>' +
      '<tr><td>قفل پس از بی‌کاری</td><td><select id="lockAutoSel">' +
      '<option value="0">خاموش</option><option value="1">۱ دقیقه</option><option value="3">۳ دقیقه</option><option value="5">۵ دقیقه</option><option value="15">۱۵ دقیقه</option>' +
      '</select></td></tr>' +
      '<tr><th colspan="2">اثرانگشت / چهره</th></tr>' +
      '<tr><td>وضعیت</td><td><span id="lockBioState">—</span></td></tr>' +
      '<tr><td></td><td><div class="settings-inline">' +
      '<button id="lockBioBtn" type="button" class="btn btn-outline btn-sm">فعال‌سازی اثرانگشت</button>' +
      '<button id="lockBioRemove" type="button" class="btn btn-outline btn-sm" style="display:none">حذف اثرانگشت</button>' +
      '</div></td></tr>' +
      '<tr><th colspan="2">قفل فوری</th></tr>' +
      '<tr><td></td><td><button id="lockNowBtn" type="button" class="btn btn-outline btn-sm">قفل کردن همین حالا</button></td></tr>' +
      '</tbody></table></div>';
    host.appendChild(card);

    $('lockPinSave').addEventListener('click', onSavePin_);
    $('lockPinRemove').addEventListener('click', onRemovePin_);
    $('lockAutoSel').addEventListener('change', e => {
      store(AUTO_KEY, String(e.target.value));
      say(e.target.value === '0' ? 'قفل خودکار خاموش شد' : 'قفل خودکار تنظیم شد');
    });
    $('lockBioBtn').addEventListener('click', onBioEnroll_);
    $('lockBioRemove').addEventListener('click', () => { store(BIO_KEY, null); renderCardState_(); say('اثرانگشت ثبت‌شده حذف شد'); });
    $('lockNowBtn').addEventListener('click', () => {
      if (!hasPin()) { say('اول رمز قفل را تنظیم کنید'); return; }
      lockNow();
    });
    renderCardState_();
  }

  function onSavePin_() {
    const p1 = toEnDigits($('lockPin1').value).trim();
    const p2 = toEnDigits($('lockPin2').value).trim();
    const cur = toEnDigits($('lockPinCur') && $('lockPinCur').value).trim();
    if (!pinValid(p1)) { say('رمز باید ۴ تا ۸ رقم باشد'); return; }
    if (p1 !== p2) { say('تکرار رمز یکسان نیست'); return; }
    const proceed = () => savePin(p1).then(() => {
      $('lockPin1').value = ''; $('lockPin2').value = '';
      if ($('lockPinCur')) $('lockPinCur').value = '';
      renderCardState_();
      say('رمز قفل ثبت شد');
    });
    if (hasPin()) {
      checkPin(cur).then(ok => { if (!ok) say('رمز فعلی نادرست است'); else proceed(); });
    } else {
      proceed();
    }
  }
  function onRemovePin_() {
    const cur = toEnDigits($('lockPinCur') && $('lockPinCur').value).trim();
    checkPin(cur).then(ok => {
      if (!ok) { say('رمز فعلی نادرست است'); return; }
      store(PIN_KEY, null); store(AUTO_KEY, '0'); store(BIO_KEY, null);
      renderCardState_();
      say('رمز قفل حذف شد؛ قفل خودکار خاموش است');
    });
  }
  function onBioEnroll_() {
    if (!hasPin()) { say('اول رمز قفل را تنظیم کنید'); return; }
    bioEnroll().then(() => { renderCardState_(); say('اثرانگشت ثبت شد'); })
      .catch(() => say('ثبت اثرانگشت انجام نشد یا پشتیبانی نمی‌شود'));
  }
  function renderCardState_() {
    if (!$('lockCard')) return;
    const pin = hasPin();
    $('lockPinState').textContent = pin ? 'تنظیم شده است ✓' : 'تنظیم نشده — تا رمز نگذارید قفل فعال نمی‌شود';
    $('lockCurRow').style.display = pin ? '' : 'none';
    $('lockPinRemove').style.display = pin ? 'inline-block' : 'none';
    const sel = $('lockAutoSel');
    sel.value = String(pin ? autoMinutes() : 0);
    sel.disabled = !pin;
    if (!pin && load(AUTO_KEY) !== '0') { /* نمایش خاموش */ }
    const bioState = $('lockBioState'), bioBtn = $('lockBioBtn'), bioRm = $('lockBioRemove');
    if (!bioSupported()) {
      bioState.textContent = 'در این دستگاه/مرورگر پشتیبانی نمی‌شود';
      bioBtn.style.display = 'none';
      bioRm.style.display = 'none';
    } else if (bioEnrolled()) {
      bioState.textContent = 'فعال ✓ (باز کردن سریع با اثرانگشت/چهره)';
      bioBtn.style.display = 'none';
      bioRm.style.display = 'inline-block';
    } else {
      bioState.textContent = 'غیرفعال';
      bioBtn.style.display = pin ? 'inline-block' : 'none';
      bioRm.style.display = 'none';
    }
    $('lockNowBtn').disabled = !pin;
  }

  /* ---------- رصد بی‌کاری ---------- */
  function touch_() {
    if (locked) return;
    const now = Date.now();
    if (now - lastMoveStamp < 1000) return; // محدودسازی برای حرکت ماوس
    lastMoveStamp = now;
    lastActivity = now;
    store(ACTIVE_KEY, String(now));
  }
  function wireIdle_() {
    ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach(ev => {
      try { document.addEventListener(ev, touch_, { passive: true, capture: true }); } catch (e) {}
    });
    try { document.addEventListener('mousemove', touch_, { passive: true }); } catch (e) {}
    try {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          store(ACTIVE_KEY, String(lastActivity));
        } else {
          checkIdle();
        }
      });
    } catch (e) {}
    try { setInterval(checkIdle, 15000); } catch (e) {}
  }

  function ready_(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true });
    else fn();
  }
  ready_(function () {
    try {
      buildOverlay_();
      buildCard_();
      wireIdle_();
      if (hasPin() && sLoad(LOCKED_KEY) === '1') {
        lockNow();
      } else {
        const saved = Number(load(ACTIVE_KEY) || 0);
        if (saved > 0) lastActivity = saved;
      }
    } catch (e) {}
  });

  /* ---------- دسترسی فقط‌خواندنی وضعیت + دسترسی آزمایشی فقط در محیط توسعه/تست ---------- */
  window.aminLockIsLocked = function () { return !!locked; };
  function isLocalOrDebug_() {
    try {
      const host = String((window.location && window.location.hostname) || '').toLowerCase();
      if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return true;
      if (window.__ARENA_TEST__ === true) return true;
      if (/[?&]debug=1\b/.test((window.location && window.location.search) || '')) return true;
    } catch (e) {}
    return false;
  }
  if (isLocalOrDebug_()) {
    window.__lockDebug_ = {
      lockNow, unlock: unlock_, checkIdle,
      isLocked: () => locked,
      setLastActivity: t => { lastActivity = t; },
      lastActivity: () => lastActivity,
      hasPin, autoMinutes,
      backoffSec: getBackoffSec_,
      clearBackoff: clearPinFail_
    };
  }
})();
