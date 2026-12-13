/* ============================================================
   تست‌های «داده‌ی حجیم» — انبار امین
   قاعده‌ها: ۱) رندر فقط برای تبِ دیده‌شده انجام شود (کارِ تکراری نکن)،
   ۲) اگر حافظه پر شد، برنامه باید اول پشتیبان قدیمی را پاک کند و دوباره
      تلاش کند، ۳) اگر باز هم نشد، هشدار «ذخیره نشد» نشان دهد و بعد از
      ذخیره‌ی موفق آن هشدار را بردارد.
   اجرا: node --test e2e/scale.dom.test.js
   ============================================================ */
const test = require('node:test');
const assert = require('node:assert');
const { seed, bootPage, stopSoon } = require('./harness');

test.after(stopSoon);

test('renderAll فقط تب فعال را رندر می‌کند', async () => {
  const { window } = await bootPage(seed());
  window.switchTab('waybills');
  // تغییر نام کالا در حالی که تب «حواله» باز است
  window.eval("state.items[0].name = 'نام-آزمایشی-حجیم';");
  window.eval('saveState(); renderAll();');
  const inv = window.document.getElementById('tab-inventory');
  assert.ok(!/نام-آزمایشی-حجیم/.test(inv.textContent), 'تبِ پنهانِ انبار بی‌دلیل رندر شد (کار تکراری)');
  // با باز کردن تب انبار باید تازه شود
  window.switchTab('inventory');
  assert.ok(/نام-آزمایشی-حجیم/.test(window.document.getElementById('tab-inventory').textContent),
    'پس از باز شدن تب انبار، فهرست تازه نشد');
});

test('تب‌های دیگر بعد از تغییر داده، هنگام باز شدن تازه می‌شوند', async () => {
  const { window } = await bootPage(seed());
  window.switchTab('inventory');
  window.eval("state.waybills[0].customer = 'مشتری-تازه-آزمایشی'; saveState(); renderAll();");
  // تب حواله هنوز باز نشده بود؛ با باز شدن باید رکورد به‌روز دیده شود
  window.switchTab('waybills');
  assert.ok(/مشتری-تازه-آزمایشی/.test(window.document.getElementById('tab-waybills').textContent),
    'تب حواله با باز شدن، فهرست تازه را نشان نداد');
  // و تب بارگیری هم
  window.eval("state.waybills[0].customer = 'مشتری-بارگیری'; saveState(); renderAll();");
  window.switchTab('loading');
  assert.ok(/مشتری-بارگیری/.test(window.document.getElementById('tab-loading').textContent),
    'تب بارگیری با باز شدن، فهرست تازه را نشان نداد');
});

test('حافظه پر: پشتیبان قدیمی پاک می‌شود و ذخیره دوباره تلاش می‌شود', async () => {
  const { window } = await bootPage(seed());
  // پشتیبان کهنه‌ی «قبل از دریافت از ابر» با حجم قابل‌توجه
  // دو پشتیبان کهنه؛ جدیدترین پشتیبان باید بماند و کهنه‌ترها پاک شوند
  const oldKey = 'amin_backup_before_pull_2020-01-01T00-00-00-000Z';
  const midKey = 'amin_backup_before_pull_2023-06-01T00-00-00-000Z';
  window.localStorage.setItem(oldKey, 'x'.repeat(200000));
  window.localStorage.setItem(midKey, 'x'.repeat(200000));
  const Storage = window.Storage.prototype;
  const realSet = Storage.setItem;
  let thrown = 0;
  Storage.setItem = function (k, v) {
    if (k === 'amin_v4' && thrown === 0) {
      thrown++;
      const err = new window.Error('quota'); err.name = 'QuotaExceededError'; throw err;
    }
    return realSet.call(this, k, v);
  };
  window.eval("state.settings.preparer = 'انباردار-آزمایشی'; saveState();");
  Storage.setItem = realSet;
  assert.strictEqual(thrown, 1, 'شبیه‌سازی خطای حافظه اجرا نشد');
  assert.strictEqual(window.localStorage.getItem(oldKey), null, 'پشتیبان کهنه پاک نشد');
  assert.ok(window.localStorage.getItem(midKey), 'جدیدترین پشتیبان نباید پاک شود');
  const saved = JSON.parse(window.localStorage.getItem('amin_v4'));
  assert.strictEqual(saved.settings.preparer, 'انباردار-آزمایشی', 'پس از تلاش دوباره ذخیره نشد');
  assert.strictEqual(window.localStorage.getItem('amin_last_save_failed'), null, 'هشدار خطا بی‌دلیل ثبت شد');
});

test('حافظه‌ی کاملاً پر: هشدار «ذخیره نشد» می‌آید و با ذخیره‌ی موفق برداشته می‌شود', async () => {
  const { window } = await bootPage(seed());
  const Storage = window.Storage.prototype;
  const realSet = Storage.setItem;
  Storage.setItem = function (k, v) {
    if (k === 'amin_v4') { const err = new window.Error('quota'); err.name = 'QuotaExceededError'; throw err; }
    return realSet.call(this, k, v);
  };
  window.eval("state.settings.preparer = 'پر'; saveState();");
  const banner = window.document.getElementById('unsavedBanner');
  assert.ok(banner, 'هشدار «ذخیره نشد» نشان داده نشد');
  assert.ok(/ذخیره نشد/.test(banner.textContent), 'متن هشدار درست نیست: ' + banner.textContent);
  assert.ok(window.localStorage.getItem('amin_last_save_failed'), 'ردِ هشدار ذخیره نشد');
  // حالا حافظه آزاد شده است
  Storage.setItem = realSet;
  window.eval("state.settings.preparer = 'آزاد'; saveState();");
  assert.strictEqual(window.document.getElementById('unsavedBanner').style.display, 'none', 'هشدار بعد از ذخیره‌ی موفق برداشته نشد');
  assert.strictEqual(window.localStorage.getItem('amin_last_save_failed'), null, 'ردِ هشدار پاک نشد');
});

test('صفحه‌بندی و جستجوی همه حواله‌های فعال بدون تغییر داده', async () => {
  const data = seed();
  data.waybills = Array.from({length: 123}, (_, i) => ({
    id: 'page' + i, no: 'N' + i, customer: 'مشتری ' + i, city: 'یزد', date: '2026-12-01',
    colleague: i % 2 ? 'الف' : 'ب', items: [{itemId:'i1', cartons:1, loaded:0}]
  }));
  data.waybills.push({ id:'archived-test', no:'ARCH-ONLY', customer:'بایگانی', date:'2026-12-01', archived:true, items:[] });
  const {window: w, errors} = await bootPage(data);
  w.switchTab('waybills');
  const box = w.document.getElementById('waybillsList');
  assert.equal(box.querySelectorAll('.card').length, 50);
  assert.match(box.textContent, /N0/);
  assert.doesNotMatch(box.textContent, /N122/);
  w.changeWaybillPage_(1);
  assert.equal(box.querySelectorAll('.card').length, 50);
  assert.match(box.textContent, /N50/);
  assert.ok(box.querySelector('[data-arch]'), 'عملیات آرشیو در صفحه بعد هم در دسترس است');
  w.changeWaybillPage_(1);
  assert.equal(box.querySelectorAll('.card').length, 23);
  assert.match(box.textContent, /N122/);
  const search = w.document.getElementById('wbSearch');
  search.value = 'N۱۲۲'; search.dispatchEvent(new w.Event('input', {bubbles:true}));
  assert.equal(box.querySelectorAll('.card').length, 1);
  assert.match(box.textContent, /N122/);
  search.value = 'ARCH-ONLY'; search.dispatchEvent(new w.Event('input', {bubbles:true}));
  assert.match(box.textContent, /پیدا نشد/);
  search.value = ''; search.dispatchEvent(new w.Event('input', {bubbles:true}));
  assert.match(box.textContent, /N0/);
  assert.equal(w.eval('state.waybills.length'), 124);
  assert.deepEqual(errors, []);
  w.close();
});
