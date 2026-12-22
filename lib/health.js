/* ============================================================
   lib/health.js — بررسی سلامت داده‌ی انبار امین (بدون هیچ وابستگی)
   state را می‌گیرد و فهرست ایرادها را برمی‌گرداند:
     { level: 'error' | 'warn', code, message, ref }
   «error» یعنی عددی که ذخیره شده معتبر نیست و باید اصلاح شود.
   «warn»  یعنی چیزی مشکوک است ولی برنامه را نمی‌شکند.
   ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Health = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var EPS = 0.001;

  function isMissing(v) { return v === null || v === undefined || v === ''; }
  function num(v) {
    if (isMissing(v)) return null;
    var n = Number(v);
    return isFinite(n) ? n : null;
  }
  function isBad(n) { return n === null || !isFinite(n); }
  function toEnDigits(s) {
    return String(s == null ? '' : s)
      .replace(/[۰-۹]/g, function (c) { return String(c.charCodeAt(0) - 1776); })
      .replace(/[٠-٩]/g, function (c) { return String(c.charCodeAt(0) - 1632); });
  }
  function normCode(c) { return toEnDigits(c).trim().toUpperCase(); }
  function normGrade(g) { return toEnDigits(g).replace(/^درجه\s*/, '').trim().toUpperCase(); }
  function label(it) {
    if (!it) return '';
    return String(it.code || '') + (it.name ? ' — ' + it.name : '');
  }
  function lineM2(line, fallbackRate) {
    var snap = num(line && line.m2PerCarton);
    var cartons = num(line && line.cartons) || 0;
    if (snap !== null && snap > 0) return cartons * snap;
    var savedM2 = num(line && line.m2);
    if (savedM2 !== null && savedM2 > 0) return savedM2;
    var rate = num(fallbackRate) || 0;
    return cartons * rate;
  }

  function checkState(state) {
    var issues = [];
    function add(level, code, message, ref) {
      issues.push({ level: level, code: code, message: message, ref: ref || '' });
    }

    if (state && typeof state === 'object') {
      ['items', 'waybills', 'incomings', 'returns'].forEach(function (k) {
        if (state[k] != null && !Array.isArray(state[k])) {
          add('error', 'BAD_SHAPE_' + k.toUpperCase(),
            'ساختار داده‌ی «' + k + '» خراب است و خوانده نشد؛ از پشتیبان بازیابی کن.');
        }
      });
    } else {
      state = {};
    }

    var items = Array.isArray(state.items) ? state.items : [];
    var waybills = Array.isArray(state.waybills) ? state.waybills : [];
    var incomings = Array.isArray(state.incomings) ? state.incomings : [];
    var byId = {};
    items.forEach(function (it) { if (it && it.id) byId[it.id] = it; });

    // بررسی کالاها
    items.forEach(function (it) {
      if (!it) return;
      var stock = num(it.stockM2);
      if (isBad(stock) || stock < 0) add('error', 'BAD_STOCK', 'موجودی نامعتبر برای ' + label(it), it.id || '');
      var rate = num(it.m2PerCarton);
      if (rate !== null && rate < 0) add('error', 'BAD_RATE', 'نرخ کارتن نامعتبر برای ' + label(it), it.id || '');
    });

    return issues;
  }

  function round4(n) { return Math.round((Number(n) || 0) * 10000) / 10000; }

  function summarize(issues) {
    var errors = 0, warns = 0;
    (issues || []).forEach(function (i) { if (i.level === 'error') errors++; else warns++; });
    return { errors: errors, warns: warns, total: errors + warns, ok: errors + warns === 0 };
  }

  return { checkState: checkState, summarize: summarize, lineM2: lineM2 };
});
