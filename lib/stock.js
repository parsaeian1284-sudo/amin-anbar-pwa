/* ============================================================
   lib/stock.js — محاسبات تفکیک موجودی کاشی (کارتن، برگ، متر باقی‌مانده)
   بدون هیچ وابستگی خارجی — هیچ عددی به بالا گرد نمی‌شود تا موجودی
   اضافی (کارتن یا برگ خیالی) ساخته نشود.
   ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Stock = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var EPS = 1e-9;
  var FA = '۰۱۲۳۴۵۶۷۸۹';
  var AR = '٠١٢٣٤٥٦٧٨٩';

  function toEn(v) {
    if (typeof v === 'number') return v;
    if (v === null || v === undefined || v === '') return NaN;
    var s = String(v)
      .replace(/[۰-۹]/g, function (d) { return String(FA.indexOf(d)); })
      .replace(/[٠-٩]/g, function (d) { return String(AR.indexOf(d)); })
      .replace(/\u066B/g, '.')
      .replace(/[\u066C,]/g, '')
      .trim();
    return s === '' ? NaN : Number(s);
  }

  function posNum(v) {
    var n = toEn(v);
    return isFinite(n) && n > 0 ? n : 0;
  }

  function round4(n) {
    var v = Math.round((Number(n) || 0) * 10000) / 10000;
    return Math.abs(v) < 1e-9 ? 0 : v;
  }

  function round6(n) {
    var v = Math.round((Number(n) || 0) * 1000000) / 1000000;
    return Math.abs(v) < 1e-9 ? 0 : v;
  }

  // محاسبهٔ متراژ هر کارتن از تعداد برگ صحیح × مساحت یک برگ (متر مربع)
  function m2PerCartonFromSheets(sheets, sheetArea) {
    var s = toEn(sheets);
    var area = posNum(sheetArea);
    if (!isFinite(s) || s <= 0 || Math.floor(s) !== s || area <= 0) return 0;
    return round4(s * area);
  }

  // تفکیک موجودی به کارتن کامل + برگ کامل باقی‌مانده + متراژ باقی‌مانده
  function remainderParts(stockM2, m2PerCarton, sheetArea, sheetsPerCarton) {
    var stock = posNum(stockM2);
    var rate = posNum(m2PerCarton);
    var area = posNum(sheetArea);
    var spc = posNum(sheetsPerCarton);

    if (stock <= 0) return { cartons: 0, sheets: 0, leftM2: 0 };

    var cartons = rate > 0 ? Math.floor(stock / rate + EPS) : 0;
    var rem = rate > 0 ? Math.max(0, round6(stock - cartons * rate)) : stock;
    if (rem < 1e-6) rem = 0;

    var perSheet = 0;
    if (spc > 0 && rate > 0) {
      perSheet = (area > 0 && Math.abs(spc * area - rate) <= 0.01) ? area : (rate / spc);
    } else if (area > 0) {
      perSheet = area;
    }

    var sheets = (perSheet > 0 && rem > 0) ? Math.floor(rem / perSheet + EPS) : 0;
    if (rate > 0 && Math.floor(spc) === spc && spc >= 1 && sheets >= spc) {
      sheets = spc - 1;
    }

    var leftM2 = perSheet > 0 ? Math.max(0, round4(rem - sheets * perSheet)) : round4(rem);
    if (leftM2 < 0.0001) leftM2 = 0;

    return { cartons: cartons, sheets: sheets, leftM2: leftM2 };
  }

  // تفکیک برای فرم ویرایش کالا: متراژ هر بخش دقیقاً حفظ می‌شود تا cartonsM2 + sheetsM2 = stockM2
  function splitStock(stockM2, m2PerCarton, sheetArea) {
    var stock = posNum(stockM2);
    var rate = posNum(m2PerCarton);
    var area = posNum(sheetArea);

    if (stock <= 0) return { cartons: 0, sheets: 0, cartonsM2: 0, sheetsM2: 0, leftM2: 0 };

    var cartons = rate > 0 ? Math.floor(stock / rate + EPS) : 0;
    var cartonsM2 = rate > 0 ? round4(cartons * rate) : 0;
    var sheetsM2 = Math.max(0, round4(stock - cartonsM2));
    var sheets = (area > 0 && sheetsM2 > 0) ? Math.floor(sheetsM2 / area + EPS) : 0;
    var leftM2 = area > 0 ? Math.max(0, round4(sheetsM2 - sheets * area)) : sheetsM2;
    if (leftM2 < 0.0001) leftM2 = 0;

    return {
      cartons: cartons,
      sheets: sheets,
      cartonsM2: cartonsM2,
      sheetsM2: sheetsM2,
      leftM2: leftM2
    };
  }

  // محاسبهٔ موجودی پس از ویرایش کارتن و/یا برگ (بخش دست‌نخورده دقیق می‌ماند)
  function stockAfterEdit(opts) {
    var o = opts || {};
    var cChanged = !!o.cartonsChanged;
    var sChanged = !!o.sheetsChanged;
    if (!cChanged && !sChanged) return round4(posNum(o.typedStock));

    var cPart = cChanged ? posNum(o.cartonsIn) * posNum(o.rate) : posNum(o.keptCartonsM2);
    var sPart = sChanged ? posNum(o.sheetsIn) * posNum(o.area) : posNum(o.keptSheetsM2);
    return round4(Math.max(0, cPart + sPart));
  }

  return {
    m2PerCartonFromSheets: m2PerCartonFromSheets,
    remainderParts: remainderParts,
    splitStock: splitStock,
    stockAfterEdit: stockAfterEdit
  };
});
