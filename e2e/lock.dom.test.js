/* ============================================================
   تست‌های قفل خودکار و امنیت (lock.js) — انبار امین
   اجرا: node --test e2e/lock.dom.test.js
   ============================================================ */
const test = require('node:test');
const assert = require('node:assert/strict');
const { bootPage, seed, stopSoon } = require('./harness');

const wait = (ms) => new Promise(r => setTimeout(r, ms));

async function boot() {
  const r = await bootPage(seed());
  await wait(350);
  return r;
}

test('کارت «قفل و امنیت» و روکش قفل ساخته می‌شوند و شروع برنامه قفل نیست', async () => {
  const { window, errors } = await boot();
  const doc = window.document;
  assert.ok(doc.getElementById('lockCard'), 'کارت قفل باید در تنظیمات ساخته شود');
  assert.ok(doc.getElementById('lockOverlay'), 'روکش قفل باید ساخته شود');
  assert.ok(window.__lockDebug_, 'اشکال‌زدایی قفل باید در دسترس باشد');
  assert.equal(doc.body.classList.contains('app-locked'), false, 'برنامه نباید در شروع قفل باشد');
  assert.equal(window.__lockDebug_.hasPin(), false, 'در شروع رمز قفل نباید تنظیم شده باشد');
  assert.equal(errors.length, 0, errors.join('; '));
  window.close();
});

test('ثبت رمز قفل: هش‌شده ذخیره می‌شود و قفل خودکار پیش‌فرض ۵ دقیقه می‌شود', async () => {
  const { window, errors } = await boot();
  const doc = window.document;
  doc.getElementById('lockPin1').value = '۱۲۳۴۵';
  doc.getElementById('lockPin2').value = '۱۲۳۴۵';
  doc.getElementById('lockPinSave').click();
  await wait(250);
  const stored = window.localStorage.getItem('amin_lock_pin_v1');
  assert.ok(stored, 'رمز قفل باید ذخیره شود');
  assert.ok(!/۱۲۳۴۵|12345/.test(stored), 'رمز قفل نباید خام ذخیره شود');
  assert.equal(window.__lockDebug_.hasPin(), true, 'باید رمز داشته باشیم');
  assert.equal(window.localStorage.getItem('amin_lock_auto_minutes_v1'), '5', 'پیش‌فرض قفل خودکار باید ۵ دقیقه باشد');
  assert.equal(errors.length, 0, errors.join('; '));
  window.close();
});

test('قفل فوری + رمز غلط باز نمی‌کند + رمز درست باز می‌کند', async () => {
  const { window, errors } = await boot();
  const doc = window.document;
  doc.body.classList.add('manager-authenticated');
  doc.getElementById('lockPin1').value = '4321';
  doc.getElementById('lockPin2').value = '4321';
  doc.getElementById('lockPinSave').click();
  await wait(250);
  doc.getElementById('lockNowBtn').click();
  await wait(120);
  assert.equal(doc.body.classList.contains('app-locked'), true, 'باید قفل شده باشد');
  assert.equal(doc.getElementById('lockOverlay').style.display, 'flex', 'روکش قفل باید نمایان باشد');
  doc.getElementById('lockPinInput').value = '9999';
  doc.getElementById('lockUnlockBtn').click();
  await wait(250);
  assert.equal(doc.body.classList.contains('app-locked'), true, 'رمز غلط نباید قفل را باز کند');
  assert.ok((doc.getElementById('lockErr').textContent || '').length > 0, 'پیام خطا باید نشان داده شود');
  doc.getElementById('lockPinInput').value = '۴۳۲۱';
  doc.getElementById('lockUnlockBtn').click();
  await wait(250);
  assert.equal(doc.body.classList.contains('app-locked'), false, 'رمز درست باید قفل را باز کند');
  assert.equal(errors.length, 0, errors.join('; '));
  window.close();
});

test('قفل خودکار: پس از ۵ دقیقه بی‌کاری قفل می‌شود ولی بدون رمز هرگز فعال نمی‌شود', async () => {
  const { window, errors } = await boot();
  const doc = window.document;
  doc.body.classList.add('manager-authenticated');
  const dbg = window.__lockDebug_;
  // بدون رمز: حتی با بی‌کاری طولانی نباید قفل شود
  dbg.setLastActivity(Date.now() - 60 * 60000);
  dbg.checkIdle();
  assert.equal(doc.body.classList.contains('app-locked'), false, 'بدون رمز قفل نباید فعال شود');
  // با رمز و بی‌کاری ۶ دقیقه: باید قفل شود
  doc.getElementById('lockPin1').value = '2468';
  doc.getElementById('lockPin2').value = '2468';
  doc.getElementById('lockPinSave').click();
  await wait(250);
  dbg.setLastActivity(Date.now() - 6 * 60000);
  dbg.checkIdle();
  assert.equal(doc.body.classList.contains('app-locked'), true, 'پس از بی‌کاری باید قفل شود');
  dbg.unlock();
  assert.equal(doc.body.classList.contains('app-locked'), false);
  // حالت فقط‌خواندنی مهمان هرگز قفل نمی‌شود
  doc.body.classList.add('inventory-viewer-mode');
  dbg.setLastActivity(Date.now() - 60 * 60000);
  dbg.checkIdle();
  assert.equal(doc.body.classList.contains('app-locked'), false, 'حالت مهمان نباید قفل شود');
  assert.equal(errors.length, 0, errors.join('; '));
  window.close();
});

test('فراموشی رمز با تأیید، قفل را بازنشانی می‌کند و کاربر گیر نمی‌افتد', async () => {
  const { window, errors } = await boot();
  const doc = window.document;
  doc.body.classList.add('manager-authenticated');
  doc.getElementById('lockPin1').value = '1357';
  doc.getElementById('lockPin2').value = '1357';
  doc.getElementById('lockPinSave').click();
  await wait(250);
  doc.getElementById('lockNowBtn').click();
  await wait(120);
  assert.equal(doc.body.classList.contains('app-locked'), true);
  doc.getElementById('lockForgot').click(); // confirm در داربست true است
  await wait(150);
  assert.equal(doc.body.classList.contains('app-locked'), false, 'پس از بازنشانی باید باز شود');
  assert.equal(window.__lockDebug_.hasPin(), false, 'رمز باید پاک شده باشد');
  assert.equal(window.localStorage.getItem('amin_lock_auto_minutes_v1'), '0', 'قفل خودکار باید خاموش شده باشد');
  assert.equal(errors.length, 0, errors.join('; '));
  window.close();
});

stopSoon();
