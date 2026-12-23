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

  let locked = false;
  let lastActivity = Date.now();
  let lastMoveStamp = 0;

  function $(id) { return document.getElementById(id); }
  function store(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function load(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function say(msg) { try { if (typeof window.toast === 'function') window.toast(msg); } catch (e) {} }
  function toEnDigits(s) {
    return String(s || '')
      .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
      .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  }
  function pinValid(p) { return /^\d{4,8}$/.test(p); }

  /* ---------- هش رمز (نمک + SHA-256؛ در نبود crypto.subtle، هش سادهٔ محلی) ---------- */
  function randHex(n) {
    try {
      const a = new Uint8Array(n);
      (window.crypto || window.msCrypto).getRandomValues(a);
      return Array.from(a, b => b.toString(16).padStart(2, '0')).join('');
    } catch (e) {
      let s = '';
      for (let i = 0; i < n; i++) s += Math.floor(Math.random() * 256).toString(16).padStart(2, '0');
      return s;
    }
  }
  function hashPin(pin, salt, alg) {
    const msg = salt + ':' + pin;
    if (alg === 'sha256' && window.crypto && window.crypto.subtle && window.TextEncoder) {
      const data = new TextEncoder().encode(msg);
      return window.crypto.subtle.digest('SHA-256', data).then(buf =>
        Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join(''));
    }
    // جایگزین ساده برای محیط‌های بدون crypto.subtle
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
    const alg = (window.crypto && window.crypto.subtle) ? 'sha256' : 'djb2';
    return hashPin(pin, salt, alg).then(hash => {
      store(PIN_KEY, JSON.stringify({ salt, hash, alg }));
      if (load(AUTO_KEY) === null) store(AUTO_KEY, '5'); // پیش‌فرض مصوب: ۵ دقیقه
    });
  }
  function checkPin(pin) {
    const r = getPinRec();
    if (!r) return Promise.resolve(false);
    return hashPin(pin, r.salt, r.alg || 'sha256').then(h => h === r.hash).catch(() => false);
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
    const challenge = new Uint8Array(32);
    (window.crypto || window.msCrypto).getRandomValues(challenge);
    const userId = new Uint8Array(16);
    (window.crypto || window.msCrypto).getRandomValues(userId);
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
      store(BIO_KEY, b64u(cred.rawId));
    });
  }
  function bioVerify() {
    const id = load(BIO_KEY);
    if (!id || !bioSupported()) return Promise.reject(new Error('no-bio'));
    const challenge = new Uint8Array(32);
    (window.crypto || window.msCrypto).getRandomValues(challenge);
    return navigator.credentials.get({
      publicKey: {
        challenge,
        allowCredentials: [{ type: 'public-key', id: unb64u(id), transports: ['internal'] }],
        userVerification: 'required',
        timeout: 60000
      }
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
    document.body.classList.add('app-locked');
    const ov = $('lockOverlay');
    if (ov) {
      ov.style.display = 'flex';
      const inp = $('lockPinInput'); if (inp) { inp.value = ''; setTimeout(() => { try { inp.focus(); } catch (e) {} }, 60); }
      const err = $('lockErr'); if (err) err.textContent = '';
      const bio = $('lockBioUnlock'); if (bio) bio.style.display = bioEnrolled() ? 'block' : 'none';
    }
    return true;
  }
  function unlock_() {
    locked = false;
    lastActivity = Date.now();
    document.body.classList.remove('app-locked');
    const ov = $('lockOverlay'); if (ov) ov.style.display = 'none';
  }
  function tryUnlockPin() {
    const inp = $('lockPinInput'), err = $('lockErr');
    const pin = toEnDigits(inp && inp.value).trim();
    if (!pinValid(pin)) { if (err) err.textContent = 'رمز باید ۴ تا ۸ رقم باشد'; return; }
    checkPin(pin).then(ok => {
      if (ok) { unlock_(); say('قفل باز شد'); }
      else if (err) { err.textContent = 'رمز نادرست است'; if (inp) { inp.value = ''; inp.focus(); } }
    });
  }
  function checkIdle() {
    if (!shouldAutoLock()) return;
    const m = autoMinutes();
    if (Date.now() - lastActivity >= m * 60000) lockNow();
  }

  /* ---------- فراموشی رمز (بازنشانی امن بدون گیرانداختن کاربر) ---------- */
  function forgotPin() {
    if (!window.confirm('رمز قفل فراموش شده است؟\nبرای بازنشانی، رمز قفل فعلی و اثرانگشت ثبت‌شده پاک می‌شود.\n(داده‌های انبار دست نمی‌خورد)')) return;
    if (!window.confirm('مطمئن هستید؟ قفل خودکار هم خاموش می‌شود تا رمز تازه بگذارید.')) return;
    store(PIN_KEY, null); store(AUTO_KEY, '0'); store(BIO_KEY, null);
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
    const now = Date.now();
    if (now - lastMoveStamp < 1000) return; // محدودسازی برای حرکت ماوس
    lastMoveStamp = now;
    lastActivity = now;
  }
  function wireIdle_() {
    ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach(ev => {
      try { document.addEventListener(ev, touch_, { passive: true, capture: true }); } catch (e) {}
    });
    try { document.addEventListener('mousemove', touch_, { passive: true }); } catch (e) {}
    try {
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) { checkIdle(); }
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
    } catch (e) {}
  });

  /* ---------- دسترسی آزمایشی ---------- */
  window.__lockDebug_ = {
    lockNow, unlock: unlock_, checkIdle,
    isLocked: () => locked,
    setLastActivity: t => { lastActivity = t; },
    lastActivity: () => lastActivity,
    hasPin, autoMinutes
  };
})();
