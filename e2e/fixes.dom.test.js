/* ============================================================
   تست‌های رگرسیون فازهای ۱ تا ۳ — انبار امین (v5.9.11)
   اجرا: node --test e2e/fixes.dom.test.js
   ============================================================ */
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { bootPage, seed, stopSoon, ROOT } = require('./harness');

test.after(stopSoon);

test('escJsAttr و askOpsPin در برابر تزریق رشته و HTML ایمن هستند', async () => {
  const { window } = await bootPage(seed());
  const { document } = window;
  try {
    const evil = "a'b\\c\"d<img src=x onerror=alert(1)>\ne";
    const escaped = window.escJsAttr(evil);
    assert.ok(!escaped.includes('<'), 'نباید < خام در خروجی بماند');
    assert.ok(!escaped.includes('"'), 'نباید " خام در خروجی بماند');
    assert.ok(escaped.includes("\\&#39;"), 'تک‌نقل‌قول باید هم برای JS و هم HTML امن شود');
    assert.ok(escaped.includes('\\\\'), 'بک‌اسلش باید دوبرابر شود');
    assert.ok(escaped.includes('\\n'), 'خط جدید باید امن شود');

    // شبیه‌سازی اجرای صفت onclick درون DOM
    window.__probeVal = null;
    const div = document.createElement('div');
    div.innerHTML = '<button onclick="window.__probeVal=\'' + escaped + '\'">ok</button>';
    div.querySelector('button').click();
    assert.strictEqual(window.__probeVal, evil);

    // askOpsPin عنوان را با textContent می‌نویسد و HTML اجرا نمی‌شود
    window.localStorage.setItem('amin_ops_pin', '1234');
    window.askOpsPin('<img id="xssProbe" src=x>', () => {});
    assert.strictEqual(document.getElementById('xssProbe'), null, 'تگ HTML نباید در عنوان پین ساخته شود');
    const titleEl = document.querySelector('.pin-title');
    assert.ok(titleEl && titleEl.textContent === '<img id="xssProbe" src=x>');
    document.getElementById('opsPinCancel').click();
  } finally {
    window.close();
  }
});

test('opsPin: هش SHA-256 واقعی، ارقام فارسی، مهاجرت رمز قدیمی، تأیید رمز فعلی و بدون پرامپت دوبل', async () => {
  const { window } = await bootPage(seed());
  const { document } = window;
  const st = () => window.eval('state');
  try {
    // بدون رمز: اجرای هم‌زمان و حفظ مقدار بازگشتی
    assert.strictEqual(window.removeWaybillCompletely('w1'), true);
    assert.strictEqual(st().waybills.length, 0);

    // افزودن دوباره یک حواله برای آزمایش قفل
    st().waybills.push({
      id: 'w2', no: 'WB-202', customer: 'مشتری', city: 'یزد', date: '2026-12-01',
      items: [{ itemId: 'i1', cartons: 1, m2PerCarton: 1.44, m2: 1.44, loaded: 0 }]
    });

    // باز کردن تب تنظیمات برای mountPinSettings و ذخیره با ارقام فارسی
    window.switchTab('settings');
    const newInp = document.getElementById('opsPinNew');
    assert.ok(newInp, 'کارت تنظیم رمز باید ساخته شده باشد');
    newInp.value = '۴۳۲۱';
    window.saveOpsPin();

    const stored = window.localStorage.getItem('amin_ops_pin') || '';
    assert.ok(stored.startsWith('sha256$'), 'رمز باید با sha256$ ذخیره شود نه متن ساده: ' + stored);
    assert.ok(!stored.includes('4321'), 'متن رمز نباید در storage دیده شود');
    const [, salt, hex] = stored.split('$');
    const expectedHex = crypto.createHash('sha256').update(salt + ':4321').digest('hex');
    assert.strictEqual(hex, expectedHex, 'خروجی SHA-256 داخلی باید دقیقاً با استاندارد FIPS 180-4 یکسان باشد');

    // تغییر رمز بدون تأیید رمز فعلی انجام نشود
    newInp.value = '9876';
    window.saveOpsPin();
    assert.ok(document.querySelector('.pin-overlay'), 'برای تغییر رمز باید رمز فعلی پرسیده شود');
    document.getElementById('opsPinCancel').click();
    assert.strictEqual(window.localStorage.getItem('amin_ops_pin'), stored, 'پس از انصراف رمز قبلی باید بماند');

    // برچسب فارسی + جلوگیری از پرامپت دوبل در removeWaybillCompletely
    let overlayCount = 0;
    const origAppend = document.body.appendChild.bind(document.body);
    document.body.appendChild = function (node) {
      if (node && node.classList && node.classList.contains('pin-overlay')) overlayCount++;
      return origAppend(node);
    };
    window.removeWaybillCompletely('w2');
    assert.strictEqual(overlayCount, 1, 'باید فقط یک پنجره رمز باز شود');
    const title = document.querySelector('.pin-title').textContent;
    assert.ok(title.includes('حذف کامل حواله'), 'عنوان باید فارسی باشد: ' + title);
    document.getElementById('opsPinInput').value = '۴۳۲۱';
    document.getElementById('opsPinOk').click();
    assert.strictEqual(overlayCount, 1, 'پس از تأیید، deleteWaybill داخلی نباید دوباره رمز بخواهد');
    assert.strictEqual(st().waybills.length, 0, 'حواله باید حذف شده باشد');
    document.body.appendChild = origAppend;

    // محافظت از clearAllData و انصراف امن روی restoreJSON
    window.clearAllData();
    assert.ok(document.querySelector('.pin-overlay'), 'clearAllData باید محافظت شده باشد');
    document.getElementById('opsPinCancel').click();
    assert.strictEqual(st().items.length, 1, 'داده‌ها پس از انصراف دست‌نخورده بمانند');

    const fakeFileInp = { value: 'backup.json', files: [] };
    window.restoreJSON({ target: fakeFileInp });
    assert.ok(document.querySelector('.pin-overlay'), 'restoreJSON باید محافظت شده باشد');
    document.getElementById('opsPinCancel').click();
    assert.strictEqual(fakeFileInp.value, '', 'با انصراف از restoreJSON باید ورودی فایل پاک شود');

    // مهاجرت خودکار رمز متنی قدیمی
    window.localStorage.setItem('amin_ops_pin', '5678');
    let okRan = false;
    window.askOpsPin('آزمون مهاجرت', () => { okRan = true; });
    document.getElementById('opsPinInput').value = '۵۶۷۸';
    document.getElementById('opsPinOk').click();
    assert.strictEqual(okRan, true);
    assert.ok(window.localStorage.getItem('amin_ops_pin').startsWith('sha256$'), 'رمز قدیمی باید به sha256$ مهاجرت کند');

    // خاموش کردن رمز نیاز به تأیید رمز فعلی دارد
    window.clearOpsPin();
    assert.ok(document.querySelector('.pin-overlay'));
    document.getElementById('opsPinInput').value = '5678';
    document.getElementById('opsPinOk').click();
    assert.strictEqual(window.localStorage.getItem('amin_ops_pin'), null);
  } finally {
    window.close();
  }
});

test('تاریخ اسفند (jalaliToIso_)، تقویم میلادی-فارسی (calLocale) و حفظ تنظیم ارقام', async () => {
  const { window } = await bootPage(seed({
    settings: { preparer: 'انباردار', digits: 'fa', calendar: 'miladi', minStock: {} }
  }));
  try {
    assert.strictEqual(window.eval('state.settings.digits'), 'fa', 'تنظیم صریح digits=fa باید حفظ شود');
    assert.strictEqual(window.calLocale(), 'fa-IR-u-ca-gregory');
    assert.strictEqual(window.jalaliToIso_('1403/12/30'), '2025-03-20');
    assert.strictEqual(window.jalaliToIso_('1404/12/29'), '2026-03-20');
  } finally {
    window.close();
  }
});

test('visibilitychange/pagehide وقتی داده dirty نیست ذخیره اضافی انجام نمی‌دهند', async () => {
  const { window } = await bootPage(seed());
  const { document } = window;
  try {
    assert.strictEqual(window.saveState(), true, 'saveState باید true برگرداند');
    let saves = 0;
    const origSave = window.saveState;
    window.saveState = function () { saves++; return origSave.apply(this, arguments); };

    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new window.Event('visibilitychange'));
    window.dispatchEvent(new window.Event('pagehide'));
    assert.strictEqual(saves, 0, 'در حالت تمیز نباید ذخیره اضافی انجام شود');

    window.__stateDirty = true;
    window.dispatchEvent(new window.Event('pagehide'));
    assert.strictEqual(saves, 1, 'در حالت dirty باید ذخیره انجام شود');
    assert.strictEqual(window.__stateDirty, false);
  } finally {
    window.close();
  }
});

test('renderArchive ورودی #recSearch را حین تایپ حفظ می‌کند (بدون از دست رفتن فوکوس)', async () => {
  const s = seed();
  s.waybills[0].archived = true;
  const { window } = await bootPage(s);
  const { document } = window;
  try {
    window.switchTab('waybills');
    const inp1 = document.getElementById('recSearch');
    assert.ok(inp1, '#recSearch باید وجود داشته باشد');
    inp1.value = '101';
    inp1.dispatchEvent(new window.Event('input'));
    const inp2 = document.getElementById('recSearch');
    assert.strictEqual(inp1, inp2, 'نود ورودی جستجو نباید دوباره ساخته شود');
    assert.strictEqual(inp2.value, '101');
  } finally {
    window.close();
  }
});

test('openReturn شماره یکتای -R{seq} تولید می‌کند و sendToChannel فقط https می‌پذیرد', async () => {
  const s = seed();
  s.waybills.push({ id: 'w-r1', no: 'WB-101-R1', kind: 'return', refWaybillId: 'w1', date: '2026-12-02', items: [] });
  const { window } = await bootPage(s);
  const { document } = window;
  try {
    window.openReturn('w1');
    const qtyInp = document.querySelector('input[data-item-id="i1"]');
    assert.ok(qtyInp, 'فیلد تعداد برگشتی باید باز شود');
    qtyInp.value = '1';
    document.getElementById('rtSave').click();
    const nos = window.eval('state.waybills.filter(w => w.kind === "return").map(w => w.no)');
    assert.ok(nos.includes('WB-101-R1') && nos.includes('WB-101-R2'), 'شماره یکتای برگشتی باید ساخته شود: ' + nos);

    let fetched = 0;
    window.fetch = () => { fetched++; return Promise.resolve({ ok: true }); };
    window.eval('state.settings.webhookUrl = "http://insecure.example.com/hook"');
    await window.sendToChannel('test');
    window.eval('state.settings.webhookUrl = "javascript:alert(1)"');
    await window.sendToChannel('test');
    assert.strictEqual(fetched, 0, 'آدرس غیرامن webhook نباید فراخوانی شود');
  } finally {
    window.close();
  }
});

test('manualUnarchived کالای صفر را بلافاصله دوباره بایگانی نمی‌کند', async () => {
  const s = seed();
  s.items.push({
    id: 'i2', code: 'AM2', name: 'بایگانی', size: '60×60', grade: '1',
    stockM2: 0, m2PerCarton: 1.44, archived: true
  });
  const { window } = await bootPage(s);
  try {
    window.restoreArchivedItem_('i2');
    const it = window.eval('state.items.find(x => x.id === "i2")');
    assert.strictEqual(it.archived, false);
    assert.strictEqual(it.manualUnarchived, true);
    window.reconcileZeroStockArchive_();
    assert.strictEqual(it.archived, false, 'پس از بازیابی دستی نباید دوباره خودکار بایگانی شود');
  } finally {
    window.close();
  }
});

test('incEdit پنل ورود موجودی را باز و قابل مشاهده می‌کند و incCancelEdit آن را پاک می‌کند', async () => {
  const { window } = await bootPage(seed());
  const { document } = window;
  try {
    window.switchTab('waybills');
    window.incEdit('in1');
    const invTab = document.getElementById('tab-inventory');
    assert.ok(invTab.classList.contains('active'), 'باید به تب موجودی منتقل شود');
    const panel = document.getElementById('inventoryEntryPanel');
    if (panel) assert.strictEqual(panel.hidden, false, 'پنل ورود موجودی باید باز شود');
    assert.ok(document.getElementById('incEditBanner'), 'بنر حالت ویرایش باید نمایش داده شود');
    window.incCancelEdit();
    assert.strictEqual(document.getElementById('incEditBanner'), null, 'پس از لغو بنر باید حذف شود');
  } finally {
    window.close();
  }
});

test('هم‌ترازی نسخه در تمام فایل‌ها، نبود فایل‌های بلااستفاده، کنتراست سلامت و referrerpolicy', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const viewer = fs.readFileSync(path.join(ROOT, 'viewer.html'), 'utf8');
  const share = fs.readFileSync(path.join(ROOT, 'share.html'), 'utf8');
  const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  const addons = fs.readFileSync(path.join(ROOT, 'addons.js'), 'utf8');
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');

  const v = pkg.version;
  assert.match(v, /^\d+\.\d+\.\d+$/);
  assert.ok(manifest.description.includes(v), 'manifest.json باید با package.json هم‌نسخه باشد');
  assert.ok(html.includes('v' + v), 'index.html باید با package.json هم‌نسخه باشد');
  assert.ok(app.includes("APP_VERSION = '" + v + "'"), 'app.js باید با package.json هم‌نسخه باشد');
  assert.ok(sw.includes('amin-anbar-v' + v), 'sw.js باید با package.json هم‌نسخه باشد');
  assert.ok(!sw.includes('amin-logo.jpg'));
  assert.ok(!sw.includes('self.skipWaiting())'), 'نصب SW نباید بدون تأیید کاربر skipWaiting کند');
  assert.ok(!app.includes('buildReceiptHtmlOld'));
  assert.ok(!addons.includes('건강'));
  assert.ok(addons.includes('hc-sum-err') && addons.includes('hc-sum-warn'));
  assert.ok(css.includes('body.theme-dark .hc-sum-err') && css.includes('body.theme-dark .hc-sum-warn'));
  assert.ok(html.includes('referrerpolicy="no-referrer"') && html.includes("referrerPolicy = 'no-referrer'"));
  assert.ok(viewer.includes('referrerpolicy="no-referrer"'));
  assert.ok(share.includes('referrerpolicy="no-referrer"'));

  for (const dead of ['emblem_b64.txt', 'amin-emblem-512.png', 'amin-emblem-128.png', 'amin-logo.jpg']) {
    assert.strictEqual(fs.existsSync(path.join(ROOT, dead)), false, dead + ' باید حذف شده باشد');
  }
});
