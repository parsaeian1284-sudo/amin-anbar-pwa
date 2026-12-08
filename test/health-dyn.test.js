/* ============================================================
   تست‌های رگرسیون سلامت داده (DYN-1, DYN-4, DYN-5 و کلیدهای prototype)
   اجرا: node --test test/health-dyn.test.js
   ============================================================ */
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const Health = require(path.join(__dirname, '..', 'lib', 'health.js'));

function item(over) {
  return Object.assign({
    id: 'i1', code: 'AM1', name: 'آبادیس', size: '60×60', grade: '1',
    stockM2: 50, m2PerCarton: 1.44
  }, over || {});
}
function base(over) {
  return Object.assign({
    items: [item()], waybills: [], incomings: [], returns: [], settings: {}
  }, over || {});
}

// ---- DYN-1: NO_RATE باید error باشد ----
test('DYN-1: کالای دارای موجودی و سایز ولی بدون m2PerCarton خطای error می‌گیرد (NO_RATE)', () => {
  const st = base({ items: [item({ id: 'a', code: 'A', size: '60x60', stockM2: 50, m2PerCarton: 0 })] });
  const issues = Health.checkState(st);
  const noRate = issues.filter(x => x.code === 'NO_RATE');
  assert.strictEqual(noRate.length, 1);
  assert.strictEqual(noRate[0].level, 'error');
});

test('DYN-1 (کنترل منفی): کالای با m2PerCarton=1.44 یا بدون موجودی NO_RATE نمی‌گیرد', () => {
  const ok1 = Health.checkState(base({ items: [item({ m2PerCarton: 1.44, stockM2: 50 })] }));
  assert.strictEqual(ok1.filter(x => x.code === 'NO_RATE').length, 0);

  const ok2 = Health.checkState(base({ items: [item({ m2PerCarton: 0, stockM2: 0 })] }));
  assert.strictEqual(ok2.filter(x => x.code === 'NO_RATE').length, 0);
});

// ---- DYN-4: BAD_SHAPE_* برای ساختارهای غیرآرایه ----
test('DYN-4: اگر items/waybills/incomings/returns آرایه نباشند، خطای BAD_SHAPE_* گزارش می‌شود', () => {
  const issues = Health.checkState({
    items: 'oops',
    waybills: { broken: true },
    incomings: 123,
    returns: true
  });
  const codes = issues.map(x => x.code).sort();
  assert.deepStrictEqual(codes, [
    'BAD_SHAPE_INCOMINGS',
    'BAD_SHAPE_ITEMS',
    'BAD_SHAPE_RETURNS',
    'BAD_SHAPE_WAYBILLS'
  ]);
  issues.forEach(x => assert.strictEqual(x.level, 'error'));
});

test('DYN-4 (کنترل منفی): null، undefined، {} و فیلدهای null بدون throw و بدون خطا هستند', () => {
  [null, undefined, {}, { items: null, waybills: null, incomings: null, returns: null }].forEach(st => {
    const issues = Health.checkState(st);
    assert.deepStrictEqual(issues, [], 'ورودی: ' + JSON.stringify(st));
  });
});

// ---- DYN-5: کد کالای تکراری (با احترام به گرید متفاوت کاشی) ----
test('DYN-5: دو کالا با کد یکسان (حتی x و X، یا با/بدون «درجه» و رقم فارسی) DUP_ITEM_CODE می‌گیرند', () => {
  const st1 = base({
    items: [
      item({ id: '1', code: 'x', grade: '' }),
      item({ id: '2', code: 'X', grade: '' })
    ]
  });
  const dup1 = Health.checkState(st1).filter(x => x.code === 'DUP_ITEM_CODE');
  assert.strictEqual(dup1.length, 1);
  assert.strictEqual(dup1[0].level, 'warn');

  const st2 = base({
    items: [
      item({ id: '1', code: 'AM-10', grade: '1' }),
      item({ id: '2', code: 'am-۱۰', grade: 'درجه ۱' })
    ]
  });
  const dup2 = Health.checkState(st2).filter(x => x.code === 'DUP_ITEM_CODE');
  assert.strictEqual(dup2.length, 1);
});

test('DYN-5 (کنترل منفی): دو کالا با یک کد ولی گرید متفاوت، یا دو کالای بی‌کد هشدار کاذب نمی‌گیرند', () => {
  const diffGrade = Health.checkState(base({
    items: [
      item({ id: '1', code: 'AM1', grade: '1' }),
      item({ id: '2', code: 'AM1', grade: '2' })
    ]
  }));
  assert.strictEqual(diffGrade.filter(x => x.code === 'DUP_ITEM_CODE').length, 0);

  const noCode = Health.checkState(base({
    items: [
      item({ id: '1', code: '', grade: '1' }),
      item({ id: '2', code: '   ', grade: '1' })
    ]
  }));
  assert.strictEqual(noCode.filter(x => x.code === 'DUP_ITEM_CODE').length, 0);
});

// ---- کلیدهای prototype نباید خطای کاذب بدهند ----
test('شناسه و کد و شماره حواله با نام‌های prototype (constructor/toString/__proto__) خطای کاذب نمی‌دهد', () => {
  const st = base({
    items: [
      item({ id: 'constructor', code: 'toString', grade: '1', stockM2: 10, m2PerCarton: 1.44 }),
      item({ id: 'hasOwnProperty', code: 'valueOf', grade: '1', stockM2: 10, m2PerCarton: 1.44 })
    ],
    waybills: [
      { id: 'toString', no: 'constructor', date: '2026-11-01', items: [{ itemId: 'constructor', cartons: 2, m2PerCarton: 1.44 }] }
    ]
  });
  const issues = Health.checkState(st);
  assert.deepStrictEqual(issues, [], JSON.stringify(issues));
});
