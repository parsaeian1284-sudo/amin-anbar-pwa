/* ============================================================
   تست بررسی سلامت داده — انبار امین (بدون وابستگی خارجی)
   اجرا: node --test test/health.test.js
   ============================================================ */
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const Health = require(path.join(__dirname, '..', 'lib', 'health.js'));

function item(over) {
  return Object.assign({ id: 'i1', code: 'AM1', name: 'آبادیس', size: '60×60', grade: '1', stockM2: 10, m2PerCarton: 1.44 }, over || {});
}
function base(over) {
  return Object.assign({ items: [item()], waybills: [], incomings: [], returns: [], settings: { minStock: {} } }, over || {});
}
const codes = issues => issues.map(i => i.code);

test('داده‌ی سالم هیچ ایرادی ندارد', () => {
  const issues = Health.checkState(base());
  assert.strictEqual(issues.length, 0, JSON.stringify(issues));
  assert.strictEqual(Health.summarize(issues).ok, true);
});

test('موجودی NaN یا Infinity به‌عنوان خطا گزارش می‌شود', () => {
  [NaN, Infinity, -Infinity, 'abc'].forEach(bad => {
    const issues = Health.checkState(base({ items: [item({ stockM2: bad })] }));
    const found = issues.filter(i => i.code === 'NAN_STOCK');
    assert.strictEqual(found.length, 1, 'مقدار: ' + String(bad));
    assert.strictEqual(found[0].level, 'error');
  });
});

test('کالای قدیمی بدون فیلد موجودی خرابی حساب نمی‌شود', () => {
  [null, undefined, ''].forEach(missing => {
    const issues = Health.checkState(base({ items: [item({ stockM2: missing })] }));
    assert.strictEqual(issues.filter(i => i.code === 'NAN_STOCK').length, 0, 'مقدار: ' + String(missing));
  });
});

test('موجودی منفی خطاست، ولی خطای کوچک ممیز شناور نه', () => {
  assert.strictEqual(codes(Health.checkState(base({ items: [item({ stockM2: -5 })] }))).includes('NEGATIVE_STOCK'), true);
  assert.strictEqual(codes(Health.checkState(base({ items: [item({ stockM2: -0.0005 })] }))).includes('NEGATIVE_STOCK'), false);
});

test('دو دفتر موجودی: اختلاف جایگاه‌ها با کل گزارش می‌شود', () => {
  const ok = Health.checkState(base({ items: [item({ stockM2: 10, cellStock: { A1: 5, A2: 5 } })] }));
  assert.strictEqual(ok.length, 0);

  const bad = Health.checkState(base({ items: [item({ stockM2: 10, cellStock: { A1: 5, A2: 2 } })] }));
  const found = bad.filter(i => i.code === 'CELL_MISMATCH');
  assert.strictEqual(found.length, 1);
  assert.ok(found[0].message.indexOf('10') !== -1 && found[0].message.indexOf('7') !== -1);
});

test('کالای بایگانی‌شده با موجودی گزارش می‌شود', () => {
  const issues = Health.checkState(base({ items: [item({ archived: true, stockM2: 2.88 })] }));
  assert.strictEqual(codes(issues).includes('ARCHIVED_WITH_STOCK'), true);
});

test('کالای بدون نرخ تبدیل ولی با موجودی هشدار می‌گیرد', () => {
  const issues = Health.checkState(base({ items: [item({ m2PerCarton: 0, stockM2: 5 })] }));
  assert.strictEqual(codes(issues).includes('NO_RATE'), true);
});

test('حواله‌ی اشاره‌کننده به کالای حذف‌شده گزارش می‌شود', () => {
  const issues = Health.checkState(base({
    waybills: [{ id: 'w1', no: 'WB-1', date: '2026-11-01', items: [{ itemId: 'gone', cartons: 2, m2PerCarton: 1.44 }] }]
  }));
  assert.strictEqual(codes(issues).includes('MISSING_ITEM'), true);
});

test('شماره حواله‌ی تکراری گزارش می‌شود', () => {
  const issues = Health.checkState(base({
    waybills: [
      { id: 'w1', no: 'WB-1', date: '2026-11-01', items: [{ itemId: 'i1', cartons: 1, m2PerCarton: 1.44 }] },
      { id: 'w2', no: 'WB-1', date: '2026-11-02', items: [{ itemId: 'i1', cartons: 1, m2PerCarton: 1.44 }] }
    ]
  }));
  assert.strictEqual(codes(issues).includes('DUP_WAYBILL_NO'), true);
});

test('بارگیری بیش از تعداد کارتن گزارش می‌شود', () => {
  const issues = Health.checkState(base({
    waybills: [{ id: 'w1', no: 'WB-1', date: '2026-11-01', items: [{ itemId: 'i1', cartons: 2, loaded: 5, m2PerCarton: 1.44 }] }]
  }));
  assert.strictEqual(codes(issues).includes('OVER_LOADED'), true);
});

test('برگشتی بیشتر از فروش گزارش می‌شود', () => {
  const issues = Health.checkState(base({
    waybills: [{ id: 'w1', no: 'WB-1', date: '2026-11-01', items: [{ itemId: 'i1', cartons: 2, m2PerCarton: 1.44 }] }],
    returns: [{ id: 'r1', refNo: 'WB-1', itemId: 'i1', cartons: 10, m2: 14.4 }]
  }));
  assert.strictEqual(codes(issues).includes('OVER_RETURN'), true);
});

test('برگشتی مجاز ایراد نمی‌گیرد', () => {
  const issues = Health.checkState(base({
    waybills: [{ id: 'w1', no: 'WB-1', date: '2026-11-01', items: [{ itemId: 'i1', cartons: 2, m2PerCarton: 1.44 }] }],
    returns: [{ id: 'r1', refNo: 'WB-1', itemId: 'i1', cartons: 1, m2: 1.44 }]
  }));
  assert.strictEqual(codes(issues).includes('OVER_RETURN'), false);
});

test('رسید ورودی که متراژش با کارتن × نرخ نمی‌خواند گزارش می‌شود', () => {
  const issues = Health.checkState(base({
    incomings: [{ id: 'in1', no: 'IN-1', items: [{ itemId: 'i1', cartons: 10, m2: 99 }] }]
  }));
  assert.strictEqual(codes(issues).includes('INCOMING_MISMATCH'), true);
});

test('شناسه‌ی تکراری کالا خطاست', () => {
  const issues = Health.checkState(base({ items: [item(), item({ code: 'ST2' })] }));
  assert.strictEqual(codes(issues).includes('DUP_ITEM_ID'), true);
});

test('ورودی خالی یا خراب برنامه را نمی‌شکند', () => {
  [null, undefined, {}, { items: null, waybills: 'x' }].forEach(bad => {
    const issues = Health.checkState(bad);
    assert.ok(Array.isArray(issues), 'ورودی: ' + JSON.stringify(bad));
  });
});

test('خلاصه‌ی نتیجه درست شمرده می‌شود', () => {
  const issues = [
    { level: 'error', code: 'A' },
    { level: 'warn', code: 'B' },
    { level: 'warn', code: 'C' }
  ];
  const s = Health.summarize(issues);
  assert.deepStrictEqual(s, { errors: 1, warns: 2, total: 3, ok: false });
});

test('رسید ورودی با نرخ تاریخی بعد از تغییر نرخ کالا هشدار کاذب نمی‌گیرد', () => {
  const issues = Health.checkState(base({
    items: [item({ m2PerCarton: 1.6 })],
    incomings: [{ id: 'in1', no: 'IN-1', items: [{ itemId: 'i1', cartons: 10, m2: 14.4, m2PerCarton: 1.44 }] }]
  }));
  assert.strictEqual(codes(issues).includes('INCOMING_MISMATCH'), false);
});

test('حوالهٔ برگشتی (kind=return) بیش از فروش گزارش می‌شود', () => {
  const issues = Health.checkState(base({
    waybills: [
      { id: 'w1', no: 'WB-1', date: '2026-11-01', items: [{ itemId: 'i1', cartons: 2, m2PerCarton: 1.44 }] },
      { id: 'w2', no: 'WB-1-R1', kind: 'return', returnOf: 'w1', date: '2026-11-02', items: [{ itemId: 'i1', cartons: 3, m2PerCarton: 1.44 }] }
    ]
  }));
  assert.strictEqual(codes(issues).includes('OVER_RETURN'), true);
});

test('جایگاه منفی یا NaN، رسید null و کالای بدون id خطا/ایمن مدیریت می‌شوند', () => {
  const issues = Health.checkState(base({
    items: [
      item({ stockM2: 10, cellStock: { A1: 15, A2: -5 } }),
      { code: 'NOID', name: 'بی‌شناسه', stockM2: 2, m2PerCarton: 1.44 }
    ],
    incomings: [null, undefined]
  }));
  assert.strictEqual(codes(issues).includes('BAD_CELL_STOCK'), true);
  assert.strictEqual(codes(issues).includes('MISSING_ITEM_ID'), true);
});

test('داده‌های تودرتوی خراب در بررسی سلامت به‌جای throw خطای ساختار می‌دهند', () => {
  const issues = Health.checkState(base({
    waybills: [{ id: 'w-bad', no: 'BAD', items: { itemId: 'i1' } }],
    incomings: [{ id: 'in-bad', no: 'IN-BAD', items: { itemId: 'i1' } }]
  }));
  assert.ok(codes(issues).includes('BAD_SHAPE_WAYBILL_ITEMS'));
  assert.ok(codes(issues).includes('BAD_SHAPE_INCOMING_ITEMS'));
});
