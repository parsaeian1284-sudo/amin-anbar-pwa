/* ============================================================
   تست‌های DOM: پرسش آماری دستیار + کلید شخصی اختیاری (BYO) — انبار امین
   اجرا: node --test e2e/aiqa.dom.test.js
   ============================================================ */
const test = require('node:test');
const assert = require('node:assert/strict');
const { bootPage, seed, stopSoon } = require('./harness');

const wait = (ms) => new Promise(r => setTimeout(r, ms));
const TODAY = new Date().toISOString().slice(0, 10);

function richSeed() {
  return seed({
    waybills: [{
      id: 'w1', no: 'WB-101', customer: 'آقای رضایی', city: 'یزد', date: TODAY, preparer: 'انباردار',
      items: [{ itemId: 'i1', name: 'آبادیس', size: '60×60', cartons: 4, m2PerCarton: 1.44, m2: 5.76, valuePerM2: 250000, loaded: 0, value: 0 }]
    }],
    incomings: [{ id: 'in1', no: 'IN-55', supplier: 'کاشی امین', date: TODAY, preparer: 'انباردار', items: [{ itemId: 'i1', name: 'آبادیس', size: '60×60', cartons: 10, m2PerCarton: 1.44, m2: 14.4 }] }]
  });
}

function botText(doc) {
  const m = doc.getElementById('aiMsgs');
  return m ? m.textContent : '';
}

test('پرسش آماری «پرفروش‌ترین این ماه؟» از دادهٔ خود دستگاه جواب می‌گیرد', async () => {
  const { window, errors } = await bootPage(richSeed());
  const doc = window.document;
  await wait(400);
  doc.body.classList.add('manager-authenticated');
  window.AminAssistant.ask('پرفروش‌ترین این ماه؟');
  await wait(250);
  const txt = botText(doc);
  assert.ok(/پرفروش‌ترین/.test(txt), 'عنوان پاسخ باید بیاید');
  assert.ok(/آبادیس/.test(txt), 'نام کالای پرفروش باید بیاید');
  assert.ok(/بدون اینترنت/.test(txt), 'برچسب پاسخ محلی باید بیاید');
  assert.equal(errors.length, 0, errors.join('; '));
  window.close();
});

test('پرسش «فروش امروز چقدر؟» و «ارزش موجودی چقدره؟» جواب عددی می‌دهند', async () => {
  const { window, errors } = await bootPage(richSeed());
  const doc = window.document;
  await wait(400);
  doc.body.classList.add('manager-authenticated');
  window.AminAssistant.ask('فروش امروز چقدر؟');
  await wait(200);
  let txt = botText(doc);
  assert.ok(/تعداد حوالهٔ خروجی/.test(txt), 'ردیف تعداد حواله باید بیاید');
  assert.ok(/۵٫۷۶|5\.76/.test(txt), 'متراژ امروز باید بیاید');
  window.AminAssistant.ask('ارزش موجودی چقدره؟');
  await wait(200);
  txt = botText(doc);
  assert.ok(/ارزش تقریبی موجودی/.test(txt), 'ارزش موجودی باید بیاید');
  assert.equal(errors.length, 0, errors.join('; '));
  window.close();
});

test('کارت «کلید شخصی» در تنظیمات هست، پیش‌فرض غیرفعال است و ذخیره می‌شود', async () => {
  const { window, errors } = await bootPage(richSeed());
  const doc = window.document;
  await wait(400);
  const card = doc.getElementById('aiByoCard');
  assert.ok(card, 'کارت کلید شخصی باید ساخته شود');
  assert.ok(/غیرفعال/.test(doc.getElementById('aiByoState').textContent), 'پیش‌فرض باید غیرفعال باشد');
  doc.getElementById('aiByoOn').checked = true;
  doc.getElementById('aiByoKey').value = 'sk-test-123';
  doc.getElementById('aiByoModel').value = 'gpt-test';
  doc.getElementById('aiByoSave').click();
  await wait(150);
  const saved = JSON.parse(window.localStorage.getItem('amin_ai_byo_v1'));
  assert.strictEqual(saved.on, true);
  assert.strictEqual(saved.key, 'sk-test-123');
  assert.ok(/فعال/.test(doc.getElementById('aiByoState').textContent), 'وضعیت باید فعال شود');
  assert.equal(errors.length, 0, errors.join('; '));
  window.close();
});

test('با کلید شخصی، پرسش آزاد به سرویس کاربر می‌رود و پاسخش می‌آید؛ دادهٔ ارسالی بدون نام مشتری است', async () => {
  const { window, errors } = await bootPage(richSeed());
  const doc = window.document;
  await wait(400);
  doc.body.classList.add('manager-authenticated');
  let captured = null;
  window.fetch = function (url, opts) {
    captured = { url: String(url), body: opts && opts.body ? String(opts.body) : '' };
    return Promise.resolve({
      ok: true, status: 200,
      json: () => Promise.resolve({ choices: [{ message: { content: 'پاسخ آزمایشی از مدل' } }] })
    });
  };
  doc.getElementById('aiByoOn').checked = true;
  doc.getElementById('aiByoKey').value = 'sk-test-123';
  doc.getElementById('aiByoBase').value = 'https://api.example.com/v1';
  doc.getElementById('aiByoSave').click();
  await wait(100);
  window.AminAssistant.ask('یک سؤال آزاد دربارهٔ انبار');
  await wait(300);
  const txt = botText(doc);
  assert.ok(/پاسخ آزمایشی از مدل/.test(txt), 'پاسخ مدل باید نمایش داده شود؛ متن: ' + txt.slice(-200));
  assert.ok(captured && captured.url === 'https://api.example.com/v1/chat/completions', 'باید به آدرس سرویس کاربر برود');
  assert.ok(!/آقای رضایی/.test(captured.body), 'نام مشتری هرگز نباید در دادهٔ ارسالی باشد');
  assert.ok(/totalStockM2/.test(captured.body), 'خلاصهٔ آماری باید در دادهٔ ارسالی باشد');
  assert.equal(errors.length, 0, errors.join('; '));
  window.close();
});

test('دکمهٔ نمایش دادهٔ ارسالی، خلاصهٔ بدون نام مشتری را نشان می‌دهد', async () => {
  const { window, errors } = await bootPage(richSeed());
  const doc = window.document;
  await wait(400);
  doc.getElementById('aiByoPreview').click();
  await wait(100);
  const pre = doc.getElementById('aiByoSnap');
  assert.strictEqual(pre.style.display, 'block');
  assert.ok(/totalStockM2/.test(pre.textContent), 'خلاصه باید نمایش داده شود');
  assert.ok(!/آقای رضایی/.test(pre.textContent), 'نام مشتری نباید در پیش‌نمایش باشد');
  assert.equal(errors.length, 0, errors.join('; '));
  window.close();
});

stopSoon();
