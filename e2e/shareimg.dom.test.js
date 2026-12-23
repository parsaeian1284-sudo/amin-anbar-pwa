/* ============================================================
   تست اشتراک رسید به‌صورت تصویر — shareWaybillImage
   اجرا: node --test e2e/shareimg.dom.test.js
   ============================================================ */
const test = require('node:test');
const assert = require('node:assert/strict');
const { bootPage, seed, stopSoon } = require('./harness');

const wait = (ms) => new Promise(r => setTimeout(r, ms));

test('دکمهٔ «تصویر رسید» در لیست حواله‌ها هست و ساخت تصویر بدون خطا انجام می‌شود', async () => {
  const { window, errors } = await bootPage(seed());
  const doc = window.document;
  await wait(400);
  doc.body.classList.add('manager-authenticated');
  // کلیک دانلود در jsdom ناوبری واقعی نمی‌خواهد
  window.HTMLAnchorElement.prototype.click = function () {};
  window.switchTab('waybills');
  await wait(300);
  const btns = [...doc.querySelectorAll('#tab-waybills button')].filter(b => /تصویر رسید/.test(b.textContent));
  assert.ok(btns.length >= 1, 'دکمهٔ تصویر رسید باید در لیست حواله‌ها باشد');
  btns[0].click();
  await wait(400);
  const t = doc.getElementById('toast');
  assert.ok(t && /تصویر رسید ذخیره شد/.test(t.textContent), 'پیام ذخیرهٔ تصویر باید بیاید؛ بود: ' + (t && t.textContent));
  assert.equal(errors.length, 0, errors.join('; '));
  window.close();
});

test('تابع shareWaybillImage برای حوالهٔ ناموجد پیام مناسب می‌دهد و کرش نمی‌کند', async () => {
  const { window, errors } = await bootPage(seed());
  const doc = window.document;
  await wait(400);
  doc.body.classList.add('manager-authenticated');
  window.shareWaybillImage('no-such-id');
  await wait(150);
  const t = doc.getElementById('toast');
  assert.ok(t && /حواله پیدا نشد/.test(t.textContent), 'پیام پیدا نشدن حواله باید بیاید');
  assert.equal(errors.length, 0, errors.join('; '));
  window.close();
});

test('مودال مشاهدهٔ حواله دکمهٔ تصویر رسید دارد', async () => {
  const { window, errors } = await bootPage(seed());
  const doc = window.document;
  await wait(400);
  doc.body.classList.add('manager-authenticated');
  window.openWaybillView('w1');
  await wait(250);
  const btns = [...doc.querySelectorAll('button')].filter(b => /تصویر رسید/.test(b.textContent));
  assert.ok(btns.length >= 1, 'مودال مشاهده باید دکمهٔ تصویر رسید داشته باشد');
  assert.equal(errors.length, 0, errors.join('; '));
  window.close();
});

stopSoon();
