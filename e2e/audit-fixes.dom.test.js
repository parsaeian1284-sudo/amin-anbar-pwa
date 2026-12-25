const test = require('node:test');
const assert = require('node:assert/strict');
const { bootPage, seed, stopSoon } = require('./harness');

const wait = ms => new Promise(r => setTimeout(r, ms));

test('safeImg و safeImgSrc_ آدرس‌های ناامن (javascript:/data:text/html) را رد و PNG/HTTPS را قبول می‌کنند', async () => {
  const { window: w } = await bootPage(seed());
  assert.equal(typeof w.safeImg, 'function');
  assert.equal(typeof w.safeImgSrc_, 'function');
  assert.equal(w.safeImg('javascript:alert(1)'), '');
  assert.equal(w.safeImg('data:text/html,<script>1</script>'), '');
  assert.equal(w.safeImgSrc_('javascript:alert(1)', true), '');
  assert.equal(w.safeImg('data:image/png;base64,iVBORw0KGgo='), 'data:image/png;base64,iVBORw0KGgo=');
  assert.equal(w.safeImg('./amin-emblem.png'), '');
  assert.equal(w.safeImgSrc_('./amin-emblem.png', true), './amin-emblem.png');
  assert.equal(w.safeImg('https://example.com/logo.png'), '', 'آدرس اینترنتی خارجی برای جلوگیری از ردیابی/XSS رد می‌شود');
  assert.equal(w.safeImg('http://example.com/logo.png'), '', 'http ناامن رد می‌شود');
  w.close();
});

test('گزارش ماهانه شکستگی (monthlyOutgoing_) سندهای breakage را جدا می‌شمارد و وارد فروش نمی‌کند', async () => {
  const st = seed();
  st.settings.digits = 'en';
  st.items[0].m2PerCarton = 1.44;
  st.waybills = [
    { id: 's1', no: 'S1', kind: 'sale', customer: 'مشتری الف', date: '2026-12-05', items: [{ itemId: 'i1', cartons: 10, loaded: 0, m2PerCarton: 1.44, value: 1440 }] },
    { id: 'b1', no: 'B1', kind: 'breakage', customer: 'مشتری الف', date: '2026-12-06', items: [{ itemId: 'i1', cartons: 3, loaded: 0, m2PerCarton: 1.44, value: 432 }] }
  ];
  const { window: w } = await bootPage(st);
  const res = w.eval("(()=>{const k = jalaliYM('2026-12-05'); return monthlyOutgoing_(k.y, k.m);})()");
  assert.equal(res.bills, 1, 'فقط حواله فروش در شمارنده bills بیاید');
  assert.equal(res.brk, 3, 'کارتن شکستگی باید شمرده شود');
  assert.ok(Math.abs(res.brkM2 - 4.32) < 1e-6, 'متراژ شکستگی باید محاسبه شود');
  assert.ok(Math.abs(res.m2 - 14.4) < 1e-6, 'متراژ فروش نباید با شکستگی قاطی شود');
  w.close();
});

test('دفتر حساب (ledgerData_) حواله‌های breakage را نادیده می‌گیرد و friendlify_/eventOf_ پیام خطا را حفظ می‌کنند', async () => {
  const st = seed();
  st.items[0].m2PerCarton = 1.5;
  st.items[0].valuePerM2 = 200;
  st.waybills = [
    { id: 's1', no: 'S1', kind: 'sale', customer: 'آقای تست', date: '2026-12-01', items: [{ itemId: 'i1', cartons: 2, loaded: 0, m2PerCarton: 1.5, valuePerM2: 0 }] },
    { id: 'b1', no: 'B1', kind: 'breakage', customer: 'آقای تست', date: '2026-12-02', items: [{ itemId: 'i1', cartons: 5, loaded: 0, m2PerCarton: 1.5, valuePerM2: 200 }] }
  ];
  const { window: w } = await bootPage(st);
  const led = w.eval('ledgerData_()');
  assert.equal(led.length, 1);
  assert.equal(led[0].count, 1, 'سند شکستگی نباید در تعداد اسناد دفتر حساب بیاید');
  assert.equal(led[0].amount, 0, 'valuePerM2 صریح ۰ باید قیمت صفر بدهد نه قیمت جاری کالا');
  const errMsg = w.eval("friendlify_('ذخیره نشد: خطای حافظه')");
  assert.match(errMsg, /ذخیره نشد: خطای حافظه/, 'متن خطای اصلی نباید در لحن دوستانه حذف شود');
  assert.equal(w.eval("eventOf_('ذخیره نشد: خطای حافظه')"), 'err');
  w.close();
});

test('renderBook لینک tel: را پاک‌سازی می‌کند، #more-recon پنهان است و تغییر تم #dnToggle را هم‌گام می‌کند', async () => {
  const st = seed();
  st.book = { customers: { 'مشتری امن': { phone: '0912" onmouseover="alert(1)' } }, drivers: {}, colleagues: {} };
  const { window: w } = await bootPage(st);
  const doc = w.document;
  await wait(150);

  const recon = doc.getElementById('more-recon');
  assert.ok(recon, 'بخش more-recon باید وجود داشته باشد');
  assert.equal(recon.style.display, 'none', 'بخش مغایرت‌گیری باید پیش‌فرض پنهان باشد');

  w.eval('renderBook()');
  const href = doc.querySelector('#bookList a[href^="tel:"]');
  assert.ok(href, 'لینک tel باید ساخته شود');
  assert.equal(href.getAttribute('href'), 'tel:0912', 'کاراکترهای ناامن از href tel حذف شوند');

  const dn = doc.getElementById('dnToggle');
  const beforeDark = doc.body.classList.contains('theme-dark');
  w.toggleTheme();
  const afterDark = !beforeDark;
  assert.equal(doc.body.classList.contains('theme-dark'), afterDark);
  assert.equal(dn.classList.contains('is-night'), afterDark, 'کلیک toggleTheme باید آیکون #dnToggle را هم به‌روز کند');
  assert.equal(dn.getAttribute('aria-pressed'), String(afterDark));
  w.close();
});

test('جستجوی دفترچه رانندگان (#drvQ) هویت و فوکوس ورودی را هنگام تایپ حفظ می‌کند و goBackTab حالت inv-open را می‌بندد', async () => {
  const st = seed();
  st.drivers = [
    { id: 'd1', name: 'علی راننده', phone: '09121112233', city: 'میبد', vt: 'نیسان', plate: '12ب345' },
    { id: 'd2', name: 'حسن راننده', phone: '09123334455', city: 'یزد', vt: 'وانت بار', plate: '34ج567' }
  ];
  const { window: w } = await bootPage(st);
  const doc = w.document;
  await wait(150);

  w.renderDriverRegistry();
  const inp = doc.getElementById('drvQ');
  assert.ok(inp, 'ورودی #drvQ باید ساخته شود');
  inp.focus();
  const typed = 'علی';
  inp.value = typed;
  inp.dispatchEvent(new w.Event('input', { bubbles: true }));
  const inpAfter = doc.getElementById('drvQ');
  assert.strictEqual(inpAfter, inp, 'عنصر #drvQ هنگام فیلتر نباید از DOM حذف و بازسازی شود');
  assert.equal(doc.activeElement, inpAfter, 'فوکوس باید روی #drvQ بماند');

  doc.body.classList.add('inv-open', 'stock-open');
  const nb = doc.getElementById('navBack');
  if (nb) nb.hidden = false;
  w.goBackTab();
  assert.equal(doc.body.classList.contains('inv-open'), false, 'goBackTab باید inv-open را ببندد');
  assert.equal(doc.body.classList.contains('stock-open'), false, 'goBackTab باید stock-open را ببندد');
  w.close();
});

test('دستیار: فرمان‌های محلی در ask() به سرور نمی‌روند و آدرس BYO ناامن رد می‌شود', async () => {
  const st = seed();
  let fetchCalls = 0;
  const { window: w } = await bootPage(st);
  await wait(150);
  w.fetch = async () => { fetchCalls++; throw new Error('network should not be called'); };
  w.localStorage.setItem('amin_ai_provider_v1', 'online');
  w.AminAssistant.ask('راهنما', { command: true });
  w.AminAssistant.ask('فروش امروز چقدر؟');
  await wait(100);
  assert.equal(fetchCalls, 0, 'فرمان راهنما و پرسش آماری محلی نباید به /api/assistant درخواست بفرستند');

  // ذخیرهٔ آدرس BYO ناامن (http://evil.example) باید رد شود
  w.document.getElementById('aiByoOn').checked = true;
  w.document.getElementById('aiByoBase').value = 'http://evil.example/v1';
  w.document.getElementById('aiByoKey').value = 'sk-secret';
  w.document.getElementById('aiByoSave').click();
  assert.equal(w.localStorage.getItem('amin_ai_byo_v1'), null, 'آدرس http غیرابری نباید ذخیره شود');

  // آدرس معتبر https باید پذیرفته شود
  w.document.getElementById('aiByoBase').value = 'https://api.openai.com/v1';
  w.document.getElementById('aiByoSave').click();
  assert.ok(w.localStorage.getItem('amin_ai_byo_v1'), 'آدرس https معتبر باید ذخیره شود');
  w.close();
});
