/* ============================================================
   بستهٔ درایو v5.18.20: ناوبری لوزی‌ها و تیره‌شدن بلوک‌های سفید در تم شب
   اجرا: node --test e2e/dark-flip.dom.test.js
   ============================================================ */
const test = require('node:test');
const assert = require('node:assert');
const { bootPage, seed, stopSoon } = require('./harness');

test.after(stopSoon);

const wait = (ms) => new Promise(r => setTimeout(r, ms));

test('لوزی‌ها تب درست را باز می‌کنند', async () => {
  const { window } = await bootPage(seed());
  const doc = window.document;
  await wait(200);
  const want = { 'حواله خروجی': 'newwaybill', 'بارگیری': 'loading', 'حواله‌های ثبت‌شده': 'waybills', 'گزارش روزانه': 'daily' };
  for (const [label, tab] of Object.entries(want)) {
    const item = [...doc.querySelectorAll('.orbit2-item')].find(x => x.querySelector('.orbit2-lbl').textContent.trim() === label);
    assert.ok(item, 'لوزی پیدا نشد: ' + label);
    item.click();
    await wait(1000);
    assert.equal(doc.querySelector('.tab-content.active').id, 'tab-' + tab, label);
  }
});

test('بلوک سفید فقط یک بار و فقط در تم شب وارون می‌شود', async () => {
  const { window } = await bootPage(seed());
  const doc = window.document;
  await wait(200);
  // jsdom چیدمان ندارد؛ اندازهٔ بزرگ شبیه‌سازی می‌شود
  window.Element.prototype.getBoundingClientRect = () => ({ width: 400, height: 300, top: 0, left: 0, right: 400, bottom: 300 });
  const outer = doc.createElement('div'); outer.style.cssText = 'background-color:rgb(255,255,255) !important';
  const inner = doc.createElement('div'); inner.style.cssText = 'background-color:rgb(255,255,255) !important';
  outer.appendChild(inner);
  doc.querySelector('.tab-content.active').appendChild(outer);
  doc.body.click(); // داربست setInterval را خنثی کرده؛ کلیک هم flip را اجرا می‌کند
  await wait(300);
  assert.ok(outer.closest('.dark-flip'), 'بلوک سفید باید در تم شب وارون شود');
  const depth = [...doc.querySelectorAll('.dark-flip')].filter(x => x.contains(inner)).length;
  assert.equal(depth, 1, 'وارون‌شدن تودرتو بلوک را دوباره سفید می‌کند');
  doc.getElementById('dnToggle').click();
  await wait(300);
  assert.equal(doc.querySelectorAll('.dark-flip').length, 0, 'در تم روز هیچ بلوکی نباید وارون بماند');
});
