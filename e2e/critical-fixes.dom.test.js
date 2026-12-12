const test = require('node:test');
const assert = require('node:assert/strict');
const { bootPage, seed } = require('./harness');

function failStorageKey(window, key) {
  const proto = Object.getPrototypeOf(window.localStorage);
  const original = proto.setItem;
  proto.setItem = function (k, v) {
    if (k === key) { const e = new window.DOMException('storage full', 'QuotaExceededError'); throw e; }
    return original.call(this, k, v);
  };
}

test('ذخیره ناموفق تغییر موجودی را برمی‌گرداند و فرم حواله را پاک نمی‌کند', async () => {
  const { window: w } = await bootPage(seed());
  try {
    const oldStock = w.eval('state.items[0].stockM2');
    const oldBills = w.eval('state.waybills.length');
    w.document.getElementById('wbNo').value = 'FAIL-1';
    w.document.getElementById('wbCustomer').value = 'آزمایشی';
    w.addWaybillItemRow();
    const row = w.document.querySelector('#wbItems .item-row');
    row.querySelector('.wb-item-select').value = w.itemLabel(w.eval('state.items[0]'));
    row.querySelector('.wb-item-cartons').value = '2';
    failStorageKey(w, 'amin_v4');
    assert.equal(w.saveWaybill(), false);
    assert.equal(w.eval('state.items[0].stockM2'), oldStock);
    assert.equal(w.eval('state.waybills.length'), oldBills);
    assert.equal(w.document.getElementById('wbNo').value, 'FAIL-1');
  } finally { w.close(); }
});

test('جایگزینی همه سلول‌های مکان‌یابی جمع موجودی را با عدد درخواستی برابر نگه می‌دارد', async () => {
  const { window: w } = await bootPage(seed());
  try {
    w.eval("state.items[0].location='A1'; state.items[0].stockM2=10; state.items[0].cellStock={A1:10}; state.items[0]._lastTotal=10");
    assert.equal(w.saveState(), true);
    w.eval("state.items[0].location='A2'; state.items[0].stockM2=12");
    assert.equal(w.saveState(), true);
    assert.equal(w.eval('state.items[0].stockM2'), 12);
    assert.equal(w.eval('Object.values(state.items[0].cellStock).reduce((a,b)=>a+b,0)'), 12);
    assert.equal(w.eval('state.items[0].cellStock.A2'), 12);
  } finally { w.close(); }
});

test('ارسال ابر در تعارض CAS موجودی عمومی را منتشر نمی‌کند', async () => {
  const { window: w } = await bootPage(seed());
  try {
    w.loadHeavyLibs = () => Promise.resolve();
    let published = false, conditional = false;
    const builder = {
      select() { return this; },
      eq(key, value) { if (key === 'updated_at' && value === '2026-12-01T00:00:00Z') conditional = true; return this; },
      is() { return this; },
      maybeSingle() {
        return Promise.resolve(conditional ? { data: null, error: null } : { data: { warehouse_id: 'amin', updated_at: '2026-12-01T00:00:00Z' }, error: null });
      },
      update() { return this; }, insert() { return this; }
    };
    const client = { from() { return builder; }, rpc() { published = true; return Promise.resolve({ error: null }); } };
    w.__mockCloud = client;
    w.eval("cloudRole='manager'; cloudUser={id:'manager'}; cloudClient=window.__mockCloud");
    w.localStorage.setItem('amin_cloud_last_updated_at', '2026-12-01T00:00:00Z');
    await w.eval('cloudPush()');
    assert.equal(conditional, true, 'نوشتن باید به نسخه سروری خوانده‌شده مقید باشد');
    assert.equal(published, false, 'در نبود ردیف CAS نباید موجودی عمومی منتشر شود');
    assert.match(w.document.getElementById('cloudStatus').textContent, /تداخل هم‌زمان/);
  } finally { w.close(); }
});

test('مبلغ فارسی و جداکننده هزارگان درست ذخیره می‌شود و ورودی ناقص رد می‌شود', async () => {
  const { window: w } = await bootPage(seed());
  try {
    w.openLedger();
    w.document.querySelector('.lg-row').click();
    const amount = w.document.getElementById('lpAmount');
    amount.value = '۱٬۲۵۰٬۰۰۰';
    w.addLedgerPayment_();
    assert.equal(w.eval('state.payments[0].amount'), 1250000);
    amount.value = '۱۲۳٫۵';
    w.addLedgerPayment_();
    assert.equal(w.eval('state.payments.length'), 1);
    amount.value = '1,25,000';
    w.addLedgerPayment_();
    assert.equal(w.eval('state.payments.length'), 1);
    w.document.getElementById('cashAmount').value = '۱٬۲۵۰٬۰۰۰';
    w.addCash();
    assert.equal(w.eval('state.cash[0].amount'), 1250000, 'ثبت صندوق هم باید مبلغ فارسی را دقیق بخواند');
    w.document.getElementById('cashType').value = 'in-pallet';
    w.document.getElementById('cashPalletQty').value = '1.5';
    w.document.getElementById('cashPalletPrice').value = '100000';
    w.addCash();
    assert.equal(w.eval('state.cash.length'), 1, 'تعداد پالت اعشاری نباید مبلغ نادرست ثبت کند');
  } finally { w.close(); }
});

test('ویرایش رسید فقط اختلاف را اعمال می‌کند و نرخ تاریخی همان رسید را حفظ می‌کند', async () => {
  const s = seed();
  s.incomings[0].pallets = 3;
  s.incomings[0].weight = 220;
  s.incomings[0].price = 800000;
  s.incomings[0].value = 11520000;
  s.items[0].m2PerCarton = 1.6;
  s.items[0].name = 'نام جدید کاتالوگ';
  s.items[0].size = '90×90';
  const { window: w } = await bootPage(s);
  try {
    assert.equal(w.document.getElementById('inValue').type, 'text', 'مبلغ ارزش کل باید ورود ارقام فارسی را در مرورگر واقعی بپذیرد');
    const before = w.eval('state.items[0].stockM2');
    const recId = w.eval('state.incomings[0].id');
    w.incEdit('in1');
    w.document.getElementById('inNotes').value = 'یادداشت اصلاح‌شده';
    assert.equal(w.saveIncoming(), true);
    assert.equal(w.eval('state.incomings.length'), 1);
    assert.equal(w.eval('state.incomings[0].id'), recId);
    assert.equal(w.eval('state.incomings[0].items[0].m2PerCarton'), 1.44);
    assert.equal(w.eval('state.incomings[0].items[0].name'), 'آبادیس');
    assert.equal(w.eval('state.incomings[0].items[0].size'), '60×60');
    assert.equal(w.eval('state.items[0].stockM2'), before);
    assert.equal(w.eval('state.incomings[0].notes'), 'یادداشت اصلاح‌شده');
    assert.equal(w.eval('state.incomings[0].pallets'), 3, 'ویرایش با فیلدهای اختیاری خالی باید تعداد پالت قبلی را نگه دارد');
    assert.equal(w.eval('state.incomings[0].weight'), 220);
    assert.equal(w.eval('state.incomings[0].price'), 800000);
    assert.equal(w.eval('state.incomings[0].value'), 11520000);
  } finally { w.close(); }
});

test('دفتر حساب هر دو مسیر برگشتی را با قیمت تاریخی فروش از بدهی کم می‌کند', async () => {
  const s = seed();
  s.items[0].valuePerM2 = 500000; // catalog price changed after the original sale
  const today = new Date().toISOString().slice(0, 10);
  s.waybills = [{ id: 'sale-1', no: 'S-1', kind: 'sale', customer: 'مشتری آزمون', date: today, items: [
    { itemId: 'i1', cartons: 4, m2PerCarton: 1.44, valuePerM2: 250000, value: 1440000 }
  ] }, { id: 'ret-doc', no: 'S-1-R1', kind: 'return', returnOf: 'sale-1', customer: 'مشتری آزمون', date: today, items: [
    { itemId: 'i1', cartons: 1, m2PerCarton: 1.44, m2: 1.44, value: 0 }
  ] }];
  s.returns = [{ id: 'legacy-ret', refNo: 'S-1', customer: 'مشتری آزمون', itemId: 'i1', cartons: 1, m2: 1.44, m2PerCarton: 1.44, date: today }];
  const { window: w } = await bootPage(s);
  try {
    w.openLedger();
    const body = w.document.getElementById('ledgerBody').textContent;
    assert.match(body, /۷۲۰٬۰۰۰|720,000/, 'ارزش خالص فروش باید دو برگشتِ یک‌کارتنی را با نرخ تاریخی کم کند');
    assert.doesNotMatch(body, /۱٬۴۴۰٬۰۰۰|1,440,000/);
    w.document.querySelector('.lg-row').click();
    assert.equal((w.document.querySelectorAll('.lg-wb').length), 3, 'جزئیات باید فروش و هر دو نوع برگشتی را نشان دهد');
    w.openGoalModal_();
    assert.match(w.document.getElementById('goalModalBody').textContent, /۷۲۰٬۰۰۰|720,000/, 'هدف ماه نیز برگشتی‌ها را با قیمت تاریخی کسر می‌کند');
  } finally { w.close(); }
});

test('ارسال ابر از یک تصویر ثابت استفاده می‌کند اگر داده محلی حین نوشتن تغییر کند', async () => {
  const { window: w } = await bootPage(seed());
  try {
    w.loadHeavyLibs = () => Promise.resolve();
    let resolveUpdate, writtenPayload, publishedRows;
    const client = {
      from() {
        let updating = false;
        const q = {
          select() { return this; }, eq() { return this; }, is() { return this; },
          update(value) { updating = true; writtenPayload = value; return this; },
          insert(value) { updating = true; writtenPayload = value; return this; },
          maybeSingle() {
            if (!updating) return Promise.resolve({ data: { warehouse_id: 'amin', updated_at: '2026-12-01T00:00:00Z' }, error: null });
            return new Promise(resolve => { resolveUpdate = resolve; });
          }
        };
        return q;
      },
      rpc(_name, args) { publishedRows = args.p_rows; return Promise.resolve({ error: null }); }
    };
    w.__mockCloud = client;
    w.eval("cloudRole='manager'; cloudUser={id:'manager'}; cloudClient=window.__mockCloud");
    w.localStorage.setItem('amin_cloud_last_updated_at', '2026-12-01T00:00:00Z');
    const send = w.eval('cloudPush()');
    for (let i = 0; !resolveUpdate && i < 10; i++) await new Promise(resolve => setImmediate(resolve));
    assert.ok(resolveUpdate, 'درخواست شرطی update باید اجرا شود');
    w.eval('state.items[0].stockM2=99');
    resolveUpdate({ data: { updated_at: '2026-12-12T00:00:00Z' }, error: null });
    await send;
    assert.equal(writtenPayload.state.items[0].stockM2, 21.6);
    assert.equal(publishedRows[0].stock_m2, 21.6, 'نسخه عمومی باید با همان snapshot خصوصی منتشر شود');
  } finally { w.close(); }
});

test('بازیابی JSON بدساخت پیش از جایگزینی state رد می‌شود و رسیدهای جاری می‌مانند', async () => {
  const { window: w } = await bootPage(seed());
  try {
    const before = w.localStorage.getItem('amin_v4');
    w.FileReader = class {
      readAsText() { this.onload({ target: { result: JSON.stringify({ items: [{ id: 'x' }], waybills: [{ id: 'bad', items: { itemId: 'x' } }] }) } }); }
    };
    const input = { files: [{}], value: 'bad.json' };
    w.restoreJSON({ target: input });
    assert.equal(w.eval('state.waybills[0].id'), 'w1');
    assert.equal(w.localStorage.getItem('amin_v4'), before);
    assert.equal(input.value, '');
  } finally { w.close(); }
});

test('CSV حواله گرید یکسان را جدا می‌کند و تعداد کارتن اعشاری را گرد نمی‌کند', async () => {
  const s = seed();
  s.items.push({ ...s.items[0], id: 'i2', grade: '2', stockM2: 21.6 });
  s.items[0].code = 'DUP'; s.items[1].code = 'DUP';
  const { window: w } = await bootPage(s);
  try {
    w.document.getElementById('impText').value = [
      'no\tdate\tcustomer\tcode\tqty\tunit\tgrade',
      'C1\t2026-12-01\tمشتری\tDUP\t1.5\tکارتن\t1',
      'C2\t2026-12-01\tمشتری\tDUP\t2.25\tکارتن\t2'
    ].join('\n');
    w.previewImport();
    assert.equal(w._impPlan.length, 2);
    assert.equal(w._impPlan[0].lines[0].itemId, 'i1');
    assert.equal(w._impPlan[0].lines[0].cartons, 1.5);
    assert.equal(w._impPlan[1].lines[0].itemId, 'i2');
    assert.equal(w._impPlan[1].lines[0].cartons, 2.25);
  } finally { w.close(); }
});

test('واردسازی بدون گرید برای کد تکراری مبهم را رد می‌کند، نه اینکه گرید اشتباه انتخاب کند', async () => {
  const s = seed(); s.items.push({ ...s.items[0], id: 'i2', grade: '2' });
  s.items[0].code = 'DUP'; s.items[1].code = 'DUP';
  const { window: w } = await bootPage(s);
  try {
    w.document.getElementById('impText').value = 'no,date,customer,code,qty,unit\nC1,2026-12-01,مشتری,DUP,1,کارتن';
    w.previewImport();
    assert.equal(w._impPlan.length, 0);
    assert.match(w.document.getElementById('impPreview').textContent, /چند گرید دارد/);
  } finally { w.close(); }
});

test('گزارش مغایرت گریدها را جمع می‌زند و کالاهای فقط حسابداری را لحاظ می‌کند', async () => {
  const s = seed();
  s.items[0].code = 'X'; s.items[0].grade = '1'; s.items[0].stockM2 = 10;
  s.items.push({ ...s.items[0], id: 'i2', grade: '2', stockM2: 15 });
  const { window: w } = await bootPage(s);
  try {
    w.XLSX = { read: () => ({ SheetNames: ['S'], Sheets: { S: {} } }), utils: { sheet_to_json: () => [
      ['کد', 'متراژ'], ['X', '۲۵'], ['Y', '۷']
    ] } };
    w.FileReader = class { readAsArrayBuffer() { this.onload({ target: { result: new ArrayBuffer(0) } }); } };
    w.runRecon({ files: [{ name: 'test.xlsx' }], value: 'test.xlsx' });
    assert.equal(w._reconResult.sysTotal, 25);
    assert.equal(w._reconResult.acctTotal, 32);
    assert.deepEqual(Array.from(w._reconResult.onlyAcct), ['Y']);
    assert.equal(w._reconResult.diffs.find(x => x.code === 'X'), undefined, 'کد X با دو گرید باید جمعاً برابر باشد');
    assert.equal(w._reconResult.diffs.find(x => x.code === 'Y').diff, -7);
  } finally { w.close(); }
});

test('فهرست بارگیری فقط حواله فروش فعال را نشان می‌دهد', async () => {
  const s = seed();
  s.items[0].m2PerCarton = 1.6;
  s.waybills[0].items[0].m2PerCarton = 1.44;
  s.waybills[0].items[0].loaded = 0;
  s.waybills.push({ id: 'return-load', no: 'RET', kind: 'return', returnOf: 'w1', items: [{ itemId: 'i1', cartons: 1 }] });
  s.waybills.push({ id: 'archived-load', no: 'ARCH', archived: true, items: [{ itemId: 'i1', cartons: 1 }] });
  const { window: w } = await bootPage(s);
  try {
    w.renderLoading();
    const html = w.document.getElementById('loadingList').innerHTML;
    assert.match(html, /WB-101/);
    assert.doesNotMatch(html, /RET|ARCH/);
    assert.equal(w.unitToCartons_(w.eval('state.items[0]'), 14.4, 'm2', { m2PerCarton: 1.44, size: '60×60' }), 10,
      'تبدیل بارگیری باید نرخ تاریخی حواله را به‌کار ببرد');
    w.openTripModal('return-load');
    assert.equal(w.document.querySelectorAll('.tp-line').length, 0, 'نباید فرم بارگیری برگشتی باز شود');
  } finally { w.close(); }
});

test('خروجی موجودی اکسل با همان قالب دوباره وارد می‌شود و ردیف ناقص موجودی/نرخ را صفر نمی‌کند', async () => {
  const s = seed(); s.items[0].location = 'سالن A';
  const { window: w } = await bootPage(s);
  try {
    let exported = [];
    w.XLSX = {
      utils: { json_to_sheet(rows) { exported = rows; return {}; }, book_new() { return {}; }, book_append_sheet() {} },
      writeFile() {}, read() { return { SheetNames: ['Base'], Sheets: { Base: {} } }; }
    };
    w.exportInventoryExcel();
    assert.equal(exported[0]['متراژ'], 21.6);
    assert.equal(exported[0]['متراژ هر کارتن'], 1.44);
    w.FileReader = class { readAsArrayBuffer() { this.onload({ target: { result: new ArrayBuffer(0) } }); } };
    w.handleExcelImport({ target: { files: [{}], value: 'inventory.xlsx' } });
    assert.equal(w.eval('state.items[0].stockM2'), 21.6);
    assert.equal(w.eval('state.items[0].m2PerCarton'), 1.44);
    assert.equal(w.eval('state.items[0].location'), 'سالن A');

    const sparse = [{ 'کد': 'AM1', 'نام': 'آبادیس', 'گرید': '1' }];
    w.XLSX.utils.sheet_to_json = () => sparse;
    w.handleExcelImport({ target: { files: [{}], value: 'sparse.xlsx' } });
    assert.equal(w.eval('state.items.find(i=>i.id==="i1").stockM2'), 21.6);
    assert.equal(w.eval('state.items.find(i=>i.id==="i1").m2PerCarton'), 1.44);
    assert.equal(w.eval('state.items.find(i=>i.id==="i1").location'), 'سالن A');

    w.XLSX.utils.sheet_to_json = () => [{ 'کد طرح': 1201, 'نام طرح': 'کد عددی', 'گرید': '1', 'متراژ هر کارتن': 1.44, 'موجودی': 2.88 }];
    w.handleExcelImport({ target: { files: [{}], value: 'numeric-code.xlsx' } });
    assert.ok(w.eval('state.items.some(i=>i.code==="1201")'), 'کد عددی SKU نباید به تاریخ تبدیل شود');
  } finally { w.close(); }
});

test('کنترل‌های viewer داخل بخش موجودی می‌مانند تا خروج برای کاربر قابل‌دسترسی باشد', async () => {
  const { window: w } = await bootPage(seed());
  try {
    w.document.body.classList.add('inventory-viewer-mode');
    await new Promise(resolve => w.setTimeout(resolve, 0));
    const panel = w.document.getElementById('cloudPanel');
    assert.equal(panel.parentElement, w.document.getElementById('inventoryViewer'));
    assert.ok(panel.querySelector('#cloudLogoutBtn'));
  } finally { w.close(); }
});

test('حذف تراکنش صندوق در شکست ذخیره، سابقه را نگه می‌دارد', async () => {
  const { window: w } = await bootPage(seed({ cash: [{ id: 'cash-1', date: '2026-12-01', type: 'in-other', amount: 250000, note: 'آزمایشی' }] }));
  try {
    failStorageKey(w, 'amin_v4');
    w.deleteCash('cash-1');
    assert.equal(w.eval('state.cash.length'), 1);
    assert.equal(w.eval('state.cash[0].id'), 'cash-1');
  } finally { w.close(); }
});

test('ثبت نوبت کاری در شکست ذخیره، ثبت موفق نشان نمی‌دهد و داده را برمی‌گرداند', async () => {
  const { window: w } = await bootPage(seed({ shifts: [] }));
  try {
    w.document.getElementById('shiftKeeper').innerHTML = '<option value="انباردار">انباردار</option>';
    w.document.getElementById('shiftKeeper').value = 'انباردار';
    w.document.getElementById('shiftDate').value = '2026-12-12';
    w.document.getElementById('shiftIn').value = '08:00';
    w.document.getElementById('shiftOut').value = '17:00';
    failStorageKey(w, 'amin_v4');
    assert.equal(w.addShift(), false);
    assert.equal(w.eval('state.shifts.length'), 0);
  } finally { w.close(); }
});

test('فرم راننده پس از شکست ذخیره باز می‌ماند و رکورد آزمایشی ثبت نمی‌شود', async () => {
  const { window: w } = await bootPage(seed({ drivers: [] }));
  try {
    w.drvNew();
    w.document.getElementById('dfName').value = 'راننده آزمایشی';
    failStorageKey(w, 'amin_v4');
    w.document.getElementById('mOk').click();
    assert.equal(w.eval('state.drivers.length'), 0);
    assert.ok(w.document.querySelector('#mOk'), 'فرم باید برای تلاش دوباره باز بماند');
  } finally { w.close(); }
});

test('ثبت کالای جدید در شکست ذخیره فرم را حفظ می‌کند و کالا را اضافه نمی‌کند', async () => {
  const { window: w } = await bootPage(seed());
  try {
    w.document.getElementById('mCode').value = 'AM2';
    w.document.getElementById('mName').value = 'کالای آزمایشی';
    w.document.getElementById('mM2').value = '1.44';
    w.document.getElementById('mStock').value = '12';
    failStorageKey(w, 'amin_v4');
    assert.equal(w.finishAddItem('AM2', 'کالای آزمایشی', null), false);
    assert.equal(w.eval('state.items.length'), 1);
    assert.equal(w.document.getElementById('mCode').value, 'AM2');
  } finally { w.close(); }
});

test('ثبت مشخصات مشتری از پیام، شماره را در دفترچه هم ذخیره می‌کند', async () => {
  const { window: w } = await bootPage(seed());
  try {
    let opened = '';
    w.open = url => { opened = url; };
    w.openCustMsg_('w1');
    w.document.getElementById('cmName').value = 'مشتری دفترچه';
    w.document.getElementById('cmPhone').value = '09123456789';
    w.document.getElementById('cmWa').click();
    assert.equal(w.eval("state.waybills[0].customer"), 'مشتری دفترچه');
    assert.equal(w.eval("state.book.customers['مشتری دفترچه'].phone"), '09123456789');
    assert.match(opened, /wa\.me/);
  } finally { w.close(); }
});

test('بارگیری در شکست ذخیره، مقدار بارگیری‌شده و حواله را به حالت قبل برمی‌گرداند', async () => {
  const { window: w } = await bootPage(seed({ drivers: [{ id: 'd1', name: 'راننده آزمون', phone: '', city: '', vt: 'کامیون', plate: '۱۲۳۴' }] }));
  try {
    w.openTripModal('w1');
    w.document.getElementById('tpPick').value = 'd1';
    w.document.querySelector('.tp-qty').value = '4';
    w.document.querySelector('.tp-check').checked = true;
    failStorageKey(w, 'amin_v4');
    w.document.getElementById('mOk').click();
    const canvas = w.document.getElementById('spCanvas');
    canvas.dispatchEvent(new w.MouseEvent('pointerdown', { bubbles: true, clientX: 1, clientY: 1 }));
    canvas.dispatchEvent(new w.MouseEvent('pointermove', { bubbles: true, clientX: 8, clientY: 8 }));
    w.document.getElementById('spOk').click();
    assert.equal(w.eval('state.waybills[0].items[0].loaded'), 0);
    assert.equal(w.eval('(state.waybills[0].trips || []).length'), 0);
  } finally { w.close(); }
});

test('خطای شبکهٔ ابری به وضعیت قابل‌فهم تبدیل می‌شود و Promise رهاشده نمی‌سازد', async () => {
  const { window: w } = await bootPage(seed());
  try {
    w.loadHeavyLibs = () => Promise.resolve();
    const client = { from() { return { select() { return this; }, eq() { return this; }, order() { return Promise.reject(new Error('offline')); }, maybeSingle() { return Promise.reject(new Error('offline')); } }; } };
    w.__mockCloud = client;
    w.eval("cloudUser={id:'viewer'}; cloudRole='viewer'; cloudClient=window.__mockCloud");
    await assert.doesNotReject(() => w.eval('cloudPullInventory()'));
    assert.match(w.document.getElementById('cloudStatus').textContent, /دریافت موجودی ناموفق/);
    w.__mockCloud = { from() { return { select() { return this; }, eq() { return this; }, order() { return Promise.resolve({ data: [null], error: null }); } }; } };
    await w.eval("cloudClient=window.__mockCloud; cloudPullInventory()");
    assert.match(w.document.getElementById('cloudStatus').textContent, /ساختار پاسخ سرور معتبر نیست/);
    w.__mockCloud = client;
    w.eval("cloudClient=window.__mockCloud; cloudRole='manager'; cloudUser={id:'manager'}");
    await assert.doesNotReject(() => w.eval('cloudPush()'));
    assert.match(w.document.getElementById('cloudStatus').textContent, /بررسی وضعیت سرور ناموفق/);
  } finally { w.close(); }
});

test('نسخه ذخیره‌شدهٔ بدساخت مبنای بازیابی هنگام شکست نوشتن نمی‌شود', async () => {
  const { window: w } = await bootPage(seed());
  try {
    const originalStock = w.eval('state.items[0].stockM2');
    w.localStorage.setItem('amin_v4', JSON.stringify({ items: [], waybills: [{ id: 'bad', items: {} }], incomings: [] }));
    failStorageKey(w, 'amin_v4');
    w.eval('state.items[0].stockM2 = 999');
    assert.equal(w.saveState(), false);
    assert.equal(w.eval('state.items[0].stockM2'), originalStock, 'باید آخرین snapshot معتبر حافظه به state برگردد');
    assert.equal(Array.isArray(w.eval('state.waybills')), true);
  } finally { w.close(); }
});
