/* ============================================================
   تست‌های E2E رگرسیون DYN-1 و DYN-2 — انبار امین
   اجرا: node --test e2e/dyn-fixes.dom.test.js
   ============================================================ */
const test = require('node:test');
const assert = require('node:assert');
const { seed, bootPage, stopSoon } = require('./harness');

test.after(stopSoon);

test('DYN-1 (UI): در فرم ثبت کالا وقتی سایز هست و برگ در کارتن خالی است، راهنما نمایش داده می‌شود', async () => {
  const { window } = await bootPage(seed());
  const doc = window.document;
  doc.getElementById('mSize').value = '60×60';
  doc.getElementById('mSPC').value = '';
  doc.getElementById('mM2').value = '';
  window.syncManualSheets();

  const hint = doc.getElementById('mSPCHint').textContent.trim();
  assert.ok(hint.length > 0, 'راهنما برای سایز بدون تعداد برگ خالی ماند');
  assert.ok(/برگ/.test(hint), 'راهنما باید به تعداد برگ اشاره کند: ' + hint);

  // کنترل منفی: وقتی متراژ کارتن دستی پر شده، راهنما پاک شود
  doc.getElementById('mM2').value = '1.44';
  window.syncManualSheets();
  assert.strictEqual(doc.getElementById('mSPCHint').textContent.trim(), '');

  // کنترل مثبت: وقتی تعداد برگ هم وارد شد، متراژ کارتن خودکار محاسبه شود
  doc.getElementById('mSPC').value = '4';
  window.syncManualSheets();
  assert.strictEqual(Number(doc.getElementById('mM2').value), 1.44);
});

test('DYN-1 (پنل سلامت): کالای دارای موجودی و بی‌نرخ در شمارندهٔ «خطا» شمرده می‌شود', async () => {
  const s = seed();
  s.items[0].m2PerCarton = 0;
  s.items[0].stockM2 = 10;
  const { window } = await bootPage(s);
  window.runHealthCheck_();
  const errBox = window.document.querySelector('#healthOv .hc-sum-err');
  assert.ok(errBox, 'باکس خطا در پنجره سلامت پیدا نشد');
  assert.ok(/[1۱]/.test(errBox.textContent), 'NO_RATE باید به‌عنوان خطا شمرده شود: ' + errBox.textContent);
});

test('DYN-2: کاما در نام مشتری CSV به‌جای جابه‌جایی ستون‌ها خطای روشن می‌دهد', async () => {
  const { window } = await bootPage(seed());
  const doc = window.document;
  doc.getElementById('impText').value = [
    'no,date,customer,code,qty,unit',
    'WB-99,2026-11-21,کاشی سازان, یزد,AM1,2,کارتن'
  ].join('\n');
  window.previewImport();

  const preview = doc.getElementById('impPreview').textContent;
  assert.ok(/تعداد ستون/.test(preview), 'پیام خطای عدم تطابق ستون نیامد: ' + preview);
  assert.strictEqual(window._impPlan.length, 0);
  assert.strictEqual(doc.getElementById('impGo').style.display, 'none');
});

test('DYN-2: CSV بدون ستون date رد می‌شود و بی‌صدا با تاریخ امروز ثبت نمی‌شود', async () => {
  const { window } = await bootPage(seed());
  const doc = window.document;
  doc.getElementById('impText').value = [
    'no,customer,code,qty,unit',
    'WB-100,مشتری تست,AM1,2,کارتن'
  ].join('\n');
  window.previewImport();

  const preview = doc.getElementById('impPreview').textContent;
  assert.ok(/date/.test(preview), 'نبود ستون date گزارش نشد: ' + preview);
  assert.strictEqual(window._impPlan, null);
  assert.strictEqual(doc.getElementById('impGo').style.display, 'none');
});

test('DYN-2: تاریخ خالی یا نامعتبر در CSV رد می‌شود و بی‌صدا تاریخ امروز نمی‌گیرد', async () => {
  const { window } = await bootPage(seed());
  const doc = window.document;
  doc.getElementById('impText').value = [
    'no,date,customer,code,qty,unit',
    'WB-201,2026-02-31,مشتری تست,AM1,2,کارتن',
    'WB-202,,مشتری دوم,AM1,1,کارتن'
  ].join('\n');
  window.previewImport();

  const preview = doc.getElementById('impPreview').textContent;
  assert.ok(/WB-201.*تاریخ/.test(preview), 'تاریخ نامعتبر WB-201 رد نشد: ' + preview);
  assert.ok(/WB-202.*تاریخ/.test(preview), 'تاریخ خالی WB-202 رد نشد: ' + preview);
  assert.strictEqual(window._impPlan.length, 0);
  assert.strictEqual(doc.getElementById('impGo').style.display, 'none');
});

test('DYN-2 (کنترل منفی): ورودی TSV با کاما در نام مشتری و ستون date معتبر بدون خطا قبول می‌شود', async () => {
  const { window } = await bootPage(seed());
  const doc = window.document;
  doc.getElementById('impText').value = [
    'no\tdate\tcustomer\tcode\tqty\tunit\tcity',
    'WB-103\t2026-11-21\tکاشی سازان, یزد\tAM1\t2\tکارتن\t'
  ].join('\n');
  window.previewImport();

  const preview = doc.getElementById('impPreview').textContent;
  assert.strictEqual(window._impPlan.length, 1, 'پیش‌نمایش TSV معتبر شکست خورد: ' + preview);
  assert.strictEqual(window._impPlan[0].date, '2026-11-21');
  assert.strictEqual(window._impPlan[0].customer, 'کاشی سازان, یزد');
  assert.strictEqual(doc.getElementById('impGo').style.display, 'block');

  // کنترل منفی دوم: CSV سالم با UTF-8 BOM و ستون date معتبر
  doc.getElementById('impText').value = [
    '\uFEFFno,date,customer,code,qty,unit',
    'WB-104,2026-11-22,مشتری سالم,AM1,3,کارتن'
  ].join('\n');
  window.previewImport();
  assert.strictEqual(window._impPlan.length, 1);
  assert.strictEqual(window._impPlan[0].no, 'WB-104');
  assert.strictEqual(window._impPlan[0].date, '2026-11-22');
  assert.strictEqual(doc.getElementById('impGo').style.display, 'block');
});
