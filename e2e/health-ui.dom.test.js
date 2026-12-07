/* ============================================================
   تست «بررسی سلامت داده» در برنامه‌ی واقعی — انبار امین
   قاعده‌ها: ۱) داده‌ی خراب گزارش شود، ۲) داده‌ی سالم «هیچ ایرادی» بدهد،
   ۳) اجرای بررسی هیچ داده‌ای را تغییر ندهد.
   اجرا: node --test e2e/health-ui.dom.test.js
   ============================================================ */
const test = require('node:test');
const assert = require('node:assert');
const { seed, bootPage, stopSoon } = require('./harness');

test.after(stopSoon);

test('داده‌ی سالم: پیام «هیچ ایرادی پیدا نشد»', async () => {
  const { window } = await bootPage(seed());
  window.switchTab('settings');
  window.runHealthCheck_();
  const ov = window.document.getElementById('healthOv');
  assert.ok(ov, 'پنجره‌ی بررسی باز نشد');
  assert.ok(/هیچ ایرادی پیدا نشد/.test(ov.textContent), 'پیام موفقیت نیامد: ' + ov.textContent.slice(0, 120));
});

test('داده‌ی خراب: خطا و هشدار شمرده می‌شود', async () => {
  const s = seed();
  s.items[0].stockM2 = -3;                                  // NEGATIVE_STOCK (خطا)
  s.items.push({ ...s.items[0], id: 'i2', code: 'AM2' });   // آماده‌سازی برای تکراری‌ها
  s.waybills.push({ ...s.waybills[0], id: 'w2' });           // DUP_WAYBILL_NO (هشدار)
  const { window } = await bootPage(s);
  window.runHealthCheck_();
  const ov = window.document.getElementById('healthOv');
  assert.ok(ov, 'پنجره‌ی بررسی باز نشد');
  const txt = ov.textContent;
  assert.ok(!/هیچ ایرادی پیدا نشد/.test(txt), 'داده‌ی خراب ولی گزارش «سالم» داد');
  assert.ok(/منفی است/.test(txt), 'موجودی منفی گزارش نشد');
  assert.ok(/شماره حواله تکراری/.test(txt), 'شماره حواله تکراری گزارش نشد');
});

test('اجرای بررسی هیچ داده‌ای را تغییر نمی‌دهد', async () => {
  const s = seed();
  s.items[0].stockM2 = -3;
  const { window } = await bootPage(s);
  const before = window.localStorage.getItem('amin_v4');
  window.runHealthCheck_();
  const after = window.localStorage.getItem('amin_v4');
  assert.strictEqual(after, before, 'داده‌های ذخیره‌شده بعد از بررسی عوض شدند');
  const count = window.eval('state.items.length');
  assert.strictEqual(count, 1, 'تعداد کالاها عوض شد');
});

test('پنجره‌ی بررسی با دکمه‌ی بستن بسته می‌شود', async () => {
  const { window } = await bootPage(seed());
  window.runHealthCheck_();
  const ov = window.document.getElementById('healthOv');
  assert.ok(ov);
  ov.querySelector('#hcClose').click();
  assert.strictEqual(window.document.getElementById('healthOv'), null, 'پنجره بسته نشد');
});
