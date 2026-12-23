/* ============================================================
   تست‌های واحد پرسش‌های آماری دستیار — انبار امین
   اجرا: node --test test/dataqa.test.js
   ============================================================ */
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const A = require(path.join(__dirname, '..', 'lib', 'assistant.js'));

const TODAY = '2026-12-22';
const STATE = {
  items: [
    { id: 'i1', code: 'AM1', name: 'آبادیس', size: '60×60', stockM2: 21.6, valuePerM2: 250000 },
    { id: 'i2', code: 'KV9', name: 'کویر طوسی', size: '60×120', stockM2: 0, valuePerM2: 300000 }
  ],
  waybills: [
    { id: 'w1', no: 'WB-1', customer: 'آقای رضایی', date: '2026-12-22', items: [{ itemId: 'i1', name: 'آبادیس', size: '60×60', cartons: 4, m2PerCarton: 1.44, valuePerM2: 250000 }] },
    { id: 'w2', no: 'WB-2', customer: 'خانم محمدی', date: '2026-12-10', items: [{ itemId: 'i1', name: 'آبادیس', size: '60×60', cartons: 2, m2PerCarton: 1.44, valuePerM2: 250000 }, { itemId: 'i1', name: 'آبادیس', size: '60×60', cartons: 3, m2PerCarton: 1.44, valuePerM2: 250000 }] },
    { id: 'w3', no: 'WB-3', customer: 'آقای رضایی', date: '2026-11-05', items: [{ itemId: 'i1', name: 'آبادیس', size: '60×60', cartons: 10, m2PerCarton: 1.44, valuePerM2: 250000 }] },
    { id: 'w4', no: 'WB-4', customer: 'آقای رضایی', kind: 'return', date: '2026-12-15', items: [{ itemId: 'i1', name: 'آبادیس', size: '60×60', cartons: 1, m2PerCarton: 1.44 }] }
  ],
  incomings: [{ id: 'n1', date: '2026-12-22', items: [{ cartons: 10, m2PerCarton: 1.44 }] }]
};

test('تشخیص نیت پرسش‌های آماری درست است و رفتارهای موجود نمی‌شکنند', () => {
  const cases = [
    ['پرفروش‌ترین این ماه؟', 'dataQa', 'topSelling', 'month'],
    ['پرفروش‌ترین طرح‌ها', 'dataQa', 'topSelling', 'month'],
    ['فروش امروز چقدره', 'dataQa', 'salesTotal', 'today'],
    ['فروش این ماه چقدر بوده', 'dataQa', 'salesTotal', 'month'],
    ['خروجی دیروز چقدر بود', 'dataQa', 'salesTotal', 'yesterday'],
    ['تعداد حواله‌های امروز', 'dataQa', 'waybillCount', 'today'],
    ['ارزش موجودی چقدره', 'dataQa', 'stockValue', ''],
    ['ارزش کل موجودی', 'dataQa', 'stockValue', ''],
    ['موجودی کل چقدر می‌ارزه', 'dataQa', 'stockValue', ''],
    ['بیشترین مشتری این ماه', 'dataQa', 'topCustomers', 'month'],
    ['ورودی امروز چقدره', 'dataQa', 'incomingTotal', 'today'],
    // رفتارهای موجود — نباید dataQa شوند:
    ['موجودی کل', 'daily_report', '', ''],
    ['حواله‌های امروز', 'search_waybill', '', ''],
    ['حواله WB-101', 'search_waybill', '', ''],
    ['بارگیری مانده', 'loading', '', ''],
    ['کم موجودی داریم', 'low_stock', '', ''],
    ['حواله جدید مشتری علی رضایی', 'wb_fill', '', ''],
    ['طرح آبادیس چقدر هست؟', 'stock_query', '', ''],
    ['راهنما', 'help', '', '']
  ];
  for (const [q, intent, qa, period] of cases) {
    const c = A.parseCommand(q, {});
    assert.strictEqual(c.intent, intent, 'نیت «' + q + '» باید ' + intent + ' باشد، شد ' + c.intent);
    assert.strictEqual(c.qa || '', qa, 'qa «' + q + '»');
    if (period) assert.strictEqual(c.period || '', period, 'دورهٔ «' + q + '»');
  }
});

test('محاسبهٔ پرفروش‌ترین: فقط خروجی‌های غیربرگشتی همان بازه', () => {
  const c = A.parseCommand('پرفروش‌ترین این ماه؟', {});
  const r = A.computeDataQa(STATE, c, TODAY);
  assert.strictEqual(r.list.length, 1);
  assert.strictEqual(r.list[0].name, 'آبادیس');
  // ماه جاری: w1 (4 کارتن 5.76م²) + w2 (5 کارتن 7.2م²) = 9 کارتن 12.96م²؛ برگشتی w4 و ماه قبل w3 نباید بیایند
  assert.strictEqual(r.list[0].cartons, 9);
  assert.ok(Math.abs(r.list[0].m2 - 12.96) < 0.001, 'متراژ ماه باید 12.96 باشد، شد ' + r.list[0].m2);
});

test('محاسبهٔ فروش امروز و این ماه و برگشتی‌ها', () => {
  const today = A.computeDataQa(STATE, A.parseCommand('فروش امروز چقدره', {}), TODAY);
  const byLabel = Object.fromEntries(today.lines.map(l => [l.label, l.value]));
  assert.strictEqual(byLabel['تعداد حوالهٔ خروجی'], 1);
  assert.strictEqual(byLabel['جمع کارتن'], 4);
  assert.ok(Math.abs(byLabel['جمع متراژ'] - 5.76) < 0.001);
  assert.strictEqual(byLabel['ارزش تقریبی'], 1440000); // 5.76 × 250000

  const month = A.computeDataQa(STATE, A.parseCommand('فروش این ماه چقدر بوده', {}), TODAY);
  const bm = Object.fromEntries(month.lines.map(l => [l.label, l.value]));
  assert.strictEqual(bm['تعداد حوالهٔ خروجی'], 2);
  assert.strictEqual(bm['جمع کارتن'], 9);
  assert.ok(Math.abs(bm['جمع متراژ'] - 12.96) < 0.001);
  assert.ok(bm['برگشتی (این ماه)'] !== undefined, 'برگشتی جداگانه گزارش شود');
});

test('محاسبهٔ بیشترین مشتری، ورودی، تعداد اسناد و ارزش موجودی', () => {
  const cust = A.computeDataQa(STATE, A.parseCommand('بیشترین مشتری این ماه', {}), TODAY);
  // در این ماه: محمدی ۷٫۲ متر (w2) > رضایی ۵٫۷۶ متر (w1)؛ w3 ماه قبل و w4 برگشتی است
  assert.strictEqual(cust.list[0].name, 'خانم محمدی');
  assert.ok(Math.abs(cust.list[0].m2 - 7.2) < 0.001);
  assert.strictEqual(cust.list[1].name, 'آقای رضایی');
  assert.ok(Math.abs(cust.list[1].m2 - 5.76) < 0.001);
  const inc = A.computeDataQa(STATE, A.parseCommand('ورودی امروز چقدره', {}), TODAY);
  const bi = Object.fromEntries(inc.lines.map(l => [l.label, l.value]));
  assert.strictEqual(bi['تعداد رسید ورودی'], 1);
  assert.strictEqual(bi['جمع کارتن'], 10);
  const cnt = A.computeDataQa(STATE, A.parseCommand('تعداد حواله‌های امروز', {}), TODAY);
  const bc = Object.fromEntries(cnt.lines.map(l => [l.label, l.value]));
  assert.strictEqual(bc['حواله خروجی'], 1);
  assert.strictEqual(bc['رسید ورودی'], 1);
  const sv = A.computeDataQa(STATE, A.parseCommand('ارزش موجودی چقدره', {}), TODAY);
  const bs = Object.fromEntries(sv.lines.map(l => [l.label, l.value]));
  assert.strictEqual(bs['تعداد کالای موجود'], 1); // کویر طوسی موجودی صفر دارد
  assert.ok(Math.abs(bs['جمع متراژ موجودی'] - 21.6) < 0.001);
  assert.strictEqual(bs['ارزش تقریبی موجودی'], 5400000); // 21.6 × 250000
});

test('بازه‌های خالی مؤدبانه پاسخ می‌گیرند', () => {
  const empty = A.computeDataQa({ items: [], waybills: [], incomings: [] }, A.parseCommand('پرفروش‌ترین این ماه؟', {}), TODAY);
  assert.strictEqual(empty.list.length, 0);
  assert.ok(empty.note.length > 0, 'برای بازهٔ خالی باید توضیح بدهد');
});
