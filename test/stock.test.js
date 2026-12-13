/* ============================================================
   تست واحد lib/stock.js — تفکیک کارتن، برگ و متراژ باقی‌مانده
   اجرا: node --test test/stock.test.js
   ============================================================ */
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const Stock = require(path.join(__dirname, '..', 'lib', 'stock.js'));

test('m2PerCartonFromSheets: عدد صحیح فارسی و انگلیسی را محاسبه می‌کند', () => {
  assert.strictEqual(Stock.m2PerCartonFromSheets(4, 0.36), 1.44);
  assert.strictEqual(Stock.m2PerCartonFromSheets('۲', 0.72), 1.44);
  assert.strictEqual(Stock.m2PerCartonFromSheets('٣', 0.36), 1.08);
  assert.strictEqual(Stock.m2PerCartonFromSheets(0, 0.36), 0);
  assert.strictEqual(Stock.m2PerCartonFromSheets(-2, 0.36), 0);
  assert.strictEqual(Stock.m2PerCartonFromSheets(2.5, 0.36), 0);
  assert.strictEqual(Stock.m2PerCartonFromSheets(2, 0), 0);
  assert.strictEqual(Stock.m2PerCartonFromSheets('abc', 0.36), 0);
});

test('remainderParts: کارتن دقیق بدون خطای ممیز شناور (21.6 / 1.44 = 15)', () => {
  assert.deepStrictEqual(Stock.remainderParts(21.6, 1.44, 0.36, 4), {
    cartons: 15, sheets: 0, leftM2: 0
  });
});

test('remainderParts: ۷ کارتن و ۱ برگ + ۰٫۲۰ متر (بدون گرد کردن به بالا)', () => {
  assert.deepStrictEqual(Stock.remainderParts(10.64, 1.44, 0.36, 4), {
    cartons: 7, sheets: 1, leftM2: 0.2
  });
});

test('remainderParts: نبودن سایز ولی وجود sheetsPerCarton', () => {
  assert.deepStrictEqual(Stock.remainderParts(10.44, 1.44, 0, 4), {
    cartons: 7, sheets: 1, leftM2: 0
  });
});

test('remainderParts: نبودن نرخ کارتن (rate=0) و مقادیر صفر/منفی/نامعتبر', () => {
  assert.deepStrictEqual(Stock.remainderParts(1, 0, 0.36, 0), {
    cartons: 0, sheets: 2, leftM2: 0.28
  });
  assert.deepStrictEqual(Stock.remainderParts(0, 1.44, 0.36, 4), {
    cartons: 0, sheets: 0, leftM2: 0
  });
  assert.deepStrictEqual(Stock.remainderParts(-5, 1.44, 0.36, 4), {
    cartons: 0, sheets: 0, leftM2: 0
  });
  assert.deepStrictEqual(Stock.remainderParts(NaN, 1.44, 0.36, 4), {
    cartons: 0, sheets: 0, leftM2: 0
  });
});

test('remainderParts: هیچ‌گاه کارتن یا برگ اضافه تولید نمی‌کند', () => {
  const r = Stock.remainderParts(1.43, 1.44, 0.36, 4);
  assert.strictEqual(r.cartons, 0);
  assert.strictEqual(r.sheets, 3);
  assert.strictEqual(r.leftM2, 0.35);
});

test('splitStock: جمع cartonsM2 و sheetsM2 برابر موجودی کل می‌ماند', () => {
  const sp = Stock.splitStock(10.64, 1.44, 0.36);
  assert.strictEqual(sp.cartons, 7);
  assert.strictEqual(sp.sheets, 1);
  assert.strictEqual(sp.cartonsM2, 10.08);
  assert.strictEqual(sp.sheetsM2, 0.56);
  assert.strictEqual(sp.leftM2, 0.2);
  assert.strictEqual(+(sp.cartonsM2 + sp.sheetsM2).toFixed(4), 10.64);
});

test('stockAfterEdit: تغییر فقط کارتن، باقیماندهٔ دقیق قبلی را حفظ می‌کند', () => {
  const sp = Stock.splitStock(10.64, 1.44, 0.36);
  const next = Stock.stockAfterEdit({
    rate: 1.44, area: 0.36,
    cartonsIn: 8, sheetsIn: sp.sheets,
    cartonsChanged: true, sheetsChanged: false,
    keptCartonsM2: sp.cartonsM2, keptSheetsM2: sp.sheetsM2,
    typedStock: 10.64
  });
  assert.strictEqual(next, 12.08);
});

test('stockAfterEdit: تغییر فقط برگ، متراژ کارتن‌های قبلی را حفظ می‌کند', () => {
  const sp = Stock.splitStock(10.44, 1.44, 0.36);
  const next = Stock.stockAfterEdit({
    rate: 1.44, area: 0.36,
    cartonsIn: sp.cartons, sheetsIn: 2,
    cartonsChanged: false, sheetsChanged: true,
    keptCartonsM2: sp.cartonsM2, keptSheetsM2: sp.sheetsM2,
    typedStock: 10.44
  });
  assert.strictEqual(next, 10.8);
});

test('stockAfterEdit: تغییر هم‌زمان کارتن و برگ و حالت بدون تغییر', () => {
  assert.strictEqual(Stock.stockAfterEdit({
    rate: 1.44, area: 0.36,
    cartonsIn: 5, sheetsIn: 3,
    cartonsChanged: true, sheetsChanged: true,
    keptCartonsM2: 0, keptSheetsM2: 0,
    typedStock: 0
  }), 8.28);
  assert.strictEqual(Stock.stockAfterEdit({
    rate: 1.44, area: 0.36,
    cartonsIn: 0, sheetsIn: 0,
    cartonsChanged: false, sheetsChanged: false,
    keptCartonsM2: 0, keptSheetsM2: 0,
    typedStock: 9.5
  }), 9.5);
});
