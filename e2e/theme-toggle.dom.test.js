/* ============================================================
   تست دکمهٔ روز/شب، تم خودکار و پابرگ نسخه — انبار امین (v5.18.17)
   اجرا: node --test e2e/theme-toggle.dom.test.js
   ============================================================ */
const test = require('node:test');
const assert = require('node:assert');
const { bootPage, seed, stopSoon } = require('./harness');

test.after(stopSoon);

const wait = (ms) => new Promise(r => setTimeout(r, ms));

test('پابرگ نسخه با APP_VERSION هم‌تراز است و روی عدد ثابت قفل نمی‌شود', async () => {
  const { window } = await bootPage(seed());
  const doc = window.document;
  await wait(200);
  const ver = doc.getElementById('appVersionLabel');
  assert.ok(ver, 'برچسب نسخهٔ پابرگ وجود ندارد');
  assert.ok(window.APP_VERSION, 'APP_VERSION باید در window در دسترس باشد');
  assert.ok(ver.textContent.includes(window.APP_VERSION), 'پابرگ باید نسخهٔ جاری را نشان دهد، دیدیم: ' + ver.textContent);
  assert.ok(!/5\.18\.10/.test(ver.textContent), 'عدد ثابت قدیمی 5.18.10 نباید برگردد');
  const brand = doc.querySelector('#appFooter .fbrand');
  assert.ok(brand && /گروه امپارس/.test(brand.textContent), 'نوار برند فوتر باید بماند');
  // ۱.۵ ثانیه بعد هم دوباره با عدد قدیمی بازنویسی نمی‌شود
  await wait(1600);
  const ver2 = doc.getElementById('appVersionLabel');
  assert.ok(ver2.textContent.includes(window.APP_VERSION), 'بعد از timeout فوتر نباید نسخه را عوض کند: ' + ver2.textContent);
});

test('دکمهٔ روز/شب تم را عوض می‌کند، در localStorage ذخیره می‌شود و aria هم‌گام است', async () => {
  const { window } = await bootPage(seed());
  const doc = window.document;
  await wait(200);
  const btn = doc.getElementById('dnToggle');
  assert.ok(btn, 'دکمهٔ #dnToggle ساخته نشده');
  assert.equal(btn.getAttribute('aria-pressed'), 'true', 'پیش‌فرض باید حالت شب باشد');
  assert.ok(/شب/.test(btn.getAttribute('aria-label')), 'aria-label باید وضعیت فعلی را بگوید');
  assert.ok(btn.classList.contains('is-night'));

  btn.click();
  await wait(30);
  assert.equal(doc.body.classList.contains('theme-dark'), false, 'کلیک باید به حالت روز برود');
  assert.equal(window.localStorage.getItem('themeDark'), '0', 'انتخاب کاربر باید ذخیره شود');
  assert.equal(btn.getAttribute('aria-pressed'), 'false');
  assert.ok(/روز/.test(btn.getAttribute('aria-label')));
  assert.ok(!btn.classList.contains('is-night'));
  assert.equal(doc.querySelector('meta[name="theme-color"]').content, '#F7F3EA', 'theme-color روز باید با تم روز هم‌گام شود');
  assert.ok(/روز/.test((doc.getElementById('toast') || {}).textContent || ''), 'پیام «حالت روز فعال شد» باید نمایش داده شود');

  btn.click();
  await wait(30);
  assert.equal(doc.body.classList.contains('theme-dark'), true);
  assert.equal(window.localStorage.getItem('themeDark'), '1');
  assert.equal(btn.getAttribute('aria-pressed'), 'true');
  assert.equal(doc.querySelector('meta[name="theme-color"]').content, '#0B0A08');
});

test('دکمهٔ روز/شب با «تم خودکار» تعارض ندارد و آن را خاموش می‌کند', async () => {
  const { window } = await bootPage(seed());
  const doc = window.document;
  await wait(200);
  const btn = doc.getElementById('dnToggle');
  window.localStorage.setItem('themeAuto', '1');
  window.__autoThemeApply_(22); // ساعت شب — auto باید تم را شب کند
  for (let i=0;i<40 && !btn.classList.contains('is-night');i++) await wait(50);
  assert.equal(doc.body.classList.contains('theme-dark'), true);
  assert.ok(btn.classList.contains('is-night'), 'دکمه باید تغییر خودکار تم را دنبال کند');

  btn.click(); // کاربر دستی می‌خواهد روز
  await wait(30);
  assert.equal(doc.body.classList.contains('theme-dark'), false, 'انتخاب دستی کاربر باید اعمال شود');
  assert.equal(window.localStorage.getItem('themeAuto'), '0', 'تم خودکار باید خاموش شود تا انتخاب کاربر را خنثی نکند');

  // اجرای دوبارهٔ auto حالا نباید تم را برگرداند
  window.__autoThemeApply_();
  await wait(30);
  assert.equal(doc.body.classList.contains('theme-dark'), false, 'بعد از خاموش‌شدن auto تم نباید برگردد');
});

test('لوزی‌های «حواله ورودی» و «موجودی» به بخش درست می‌روند و فوکوس می‌گیرند', async () => {
  const { window } = await bootPage(seed());
  const doc = window.document;
  await wait(200);
  const items = [...doc.querySelectorAll('.orbit2-item')];
  const lbl = (x) => ((x.querySelector('.orbit2-lbl') || {}).textContent || '').trim();
  const incoming = items.find(x => lbl(x) === 'حواله ورودی');
  const stock = items.find(x => lbl(x) === 'موجودی');
  assert.ok(incoming && stock, 'لوزی‌های مورد انتظار ساخته نشده‌اند');
  incoming.click();
  await wait(1200);
  assert.equal(doc.activeElement && doc.activeElement.id, 'inNo', 'بعد از لوزی حواله ورودی باید فیلد شمارهٔ رسید فوکوس بگیرد');
  stock.click();
  await wait(1200);
  assert.equal(doc.activeElement && doc.activeElement.id, 'invSearch', 'بعد از لوزی موجودی باید جستجوی موجودی فوکوس بگیرد');
});
