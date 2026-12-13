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

  // «نبودن» مقدار با «خراب بودن» آن فرق دارد: کالای قدیمی که فیلد موجودی ندارد
  // در برنامه صفر خوانده می‌شود و خرابی نیست.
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
    var returns = Array.isArray(state.returns) ? state.returns : [];

    var byId = Object.create(null);
    var seenIds = Object.create(null);
    var seenCodes = Object.create(null);

    // ---- کالاها ----
    items.forEach(function (it) {
      if (!it || typeof it !== 'object') return;
      if (!it.id) {
        add('error', 'MISSING_ITEM_ID', 'یک کالا شناسه (id) ندارد: ' + (label(it) || 'بدون نام'), '');
        return;
      }
      if (seenIds[it.id]) {
        add('error', 'DUP_ITEM_ID', 'دو کالا با یک شناسه ذخیره شده‌اند: ' + label(it), it.id);
      }
      seenIds[it.id] = true;
      byId[it.id] = it;

      var code = normCode(it.code);
      if (code) {
        var grade = normGrade(it.grade);
        var codeKey = code + '|' + grade;
        if (seenCodes[codeKey]) {
          add('warn', 'DUP_ITEM_CODE', grade ? ('دو کالا با یک کد و گرید: ' + code + ' (درجه ' + grade + ')') : ('دو کالا با یک کد: ' + code), it.id);
        }
        seenCodes[codeKey] = true;
      }

      var stock = num(it.stockM2);
      var stockMissing = isMissing(it.stockM2);
      if (isBad(stock) && !stockMissing) {
        add('error', 'NAN_STOCK', 'موجودی «' + label(it) + '» عدد معتبری نیست: ' + String(it.stockM2), it.id);
      } else if (stock !== null && stock < -EPS) {
        add('error', 'NEGATIVE_STOCK', 'موجودی «' + label(it) + '» منفی است: ' + stock + ' متر', it.id);
      }

      var rate = num(it.m2PerCarton) || 0;
      if (rate <= 0 && stock > EPS) {
        add('error', 'NO_RATE', 'برای «' + label(it) + '» متراژ هر کارتن ثبت نشده؛ با این کالا نمی‌توان حواله یا برگشتی حساب‌شده ثبت کرد', it.id);
      }

      // دو دفتر موجودی: جمع جایگاه‌ها باید با موجودی کل بخواند و مقدار هر جایگاه معتبر و نامنفی باشد
      if (it.cellStock && typeof it.cellStock === 'object') {
        var keys = Object.keys(it.cellStock);
        if (keys.length) {
          var sum = 0;
          var badCell = false;
          keys.forEach(function (k) {
            var rawVal = it.cellStock[k];
            var cv = num(rawVal);
            if (isBad(cv) && !isMissing(rawVal)) {
              badCell = true;
              add('error', 'BAD_CELL_STOCK', 'موجودی جایگاه «' + k + '» برای «' + label(it) + '» عدد معتبری نیست: ' + String(rawVal), it.id);
            } else if (cv !== null && cv < -EPS) {
              badCell = true;
              add('error', 'BAD_CELL_STOCK', 'موجودی جایگاه «' + k + '» برای «' + label(it) + '» منفی است: ' + cv + ' متر', it.id);
            } else {
              sum += (cv || 0);
            }
          });
          if (!badCell && !isBad(stock) && Math.abs(sum - stock) > 0.01) {
            add('error', 'CELL_MISMATCH', 'جمع موجودی جایگاه‌های «' + label(it) + '» (' + round4(sum) + ') با موجودی کل (' + round4(stock) + ') نمی‌خواند', it.id);
          }
        }
      }

      if (it.archived && !isBad(stock) && stock > EPS) {
        add('warn', 'ARCHIVED_WITH_STOCK', '«' + label(it) + '» بایگانی شده ولی ' + round4(stock) + ' متر موجودی دارد — در فهرست انبار دیده نمی‌شود', it.id);
      }
    });

    // ---- حواله‌ها ----
    var seenNos = Object.create(null);
    var wbById = Object.create(null);
    waybills.forEach(function (wb) {
      if (!wb) return;
      if (wb.id) wbById[wb.id] = wb;
      var no = String(wb.no || '');
      if (no) {
        if (seenNos[no]) add('warn', 'DUP_WAYBILL_NO', 'شماره حواله تکراری: ' + no, no);
        seenNos[no] = true;
      }
      if (!wb.date) add('warn', 'NO_DATE', 'حواله «' + no + '» تاریخ ندارد', no);
      if (wb.items != null && !Array.isArray(wb.items)) {
        add('error', 'BAD_SHAPE_WAYBILL_ITEMS', 'اقلام حواله «' + no + '» آرایه نیست؛ داده دست‌کاری نشد', no);
        return;
      }

      (Array.isArray(wb.items) ? wb.items : []).forEach(function (l) {
        if (!l) return;
        var it = byId[l.itemId];
        if (!it) {
          add('warn', 'MISSING_ITEM', 'حواله «' + no + '» به کالایی اشاره می‌کند که در فهرست نیست', no);
        }
        var cartons = num(l.cartons);
        if (isBad(cartons) || cartons <= 0) {
          add('warn', 'BAD_LINE', 'در حواله «' + no + '» یک ردیف تعداد معتبر ندارد', no);
        }
        var loaded = num(l.loaded) || 0;
        if (!isBad(cartons) && loaded > cartons + EPS) {
          add('warn', 'OVER_LOADED', 'در حواله «' + no + '» بارگیری‌شده (' + loaded + ') از تعداد کارتن (' + cartons + ') بیشتر است', no);
        }
        var m2 = lineM2(l, it && it.m2PerCarton);
        if (!isFinite(m2)) {
          add('error', 'NAN_LINE_M2', 'متراژ یک ردیف حواله «' + no + '» عدد معتبری نیست', no);
        }
      });
    });

    // ---- برگشتی: نباید از فروش همان حواله بیشتر باشد (هم دستی و هم حوالهٔ برگشتی) ----
    var soldByRef = Object.create(null);
    waybills.forEach(function (wb) {
      if (!wb || wb.kind === 'return') return;
      (Array.isArray(wb.items) ? wb.items : []).forEach(function (l) {
        if (!l) return;
        var it = byId[l.itemId];
        var key = String(wb.no || '') + '|' + String(l.itemId);
        soldByRef[key] = (soldByRef[key] || 0) + lineM2(l, it && it.m2PerCarton);
      });
    });
    var returnedByRef = Object.create(null);
    returns.forEach(function (r) {
      if (!r) return;
      var key = String(r.refNo || '') + '|' + String(r.itemId);
      returnedByRef[key] = (returnedByRef[key] || 0) + (num(r.m2) || 0);
    });
    waybills.forEach(function (wb) {
      if (!wb || wb.kind !== 'return') return;
      var parent = wb.returnOf ? wbById[wb.returnOf] : null;
      var refNo = parent ? String(parent.no || '') : String(wb.no || '').replace(/-R\d+$/i, '');
      if (!refNo) return;
      (Array.isArray(wb.items) ? wb.items : []).forEach(function (l) {
        if (!l) return;
        var it = byId[l.itemId];
        var key = refNo + '|' + String(l.itemId);
        returnedByRef[key] = (returnedByRef[key] || 0) + lineM2(l, it && it.m2PerCarton);
      });
    });
    Object.keys(returnedByRef).forEach(function (key) {
      var sold = soldByRef[key];
      if (sold === undefined) return;
      if (returnedByRef[key] > sold + EPS) {
        add('warn', 'OVER_RETURN', 'برگشتی بیشتر از فروش ثبت شده است (فروش ' + round4(sold) + ' متر، برگشتی ' + round4(returnedByRef[key]) + ' متر)', key);
      }
    });

    // ---- ورودی‌ها: متراژ ردیف باید با کارتن × نرخ تاریخی (و در نبود آن نرخ فعلی) بخواند ----
    incomings.forEach(function (rec) {
      if (!rec || typeof rec !== 'object') return;
      if (rec.items != null && !Array.isArray(rec.items)) {
        add('error', 'BAD_SHAPE_INCOMING_ITEMS', 'اقلام رسید ورودی «' + String(rec.no || '') + '» آرایه نیست؛ داده دست‌کاری نشد', String(rec.no || ''));
        return;
      }
      (Array.isArray(rec.items) ? rec.items : []).forEach(function (l) {
        if (!l) return;
        var it = byId[l.itemId];
        var m2 = num(l.m2);
        var histRate = num(l.m2PerCarton);
        var rate = (histRate !== null && histRate > 0) ? histRate : (num(it && it.m2PerCarton) || 0);
        var cartons = num(l.cartons) || 0;
        if (m2 !== null && rate > 0 && cartons > 0) {
          if (Math.abs(m2 - cartons * rate) > 0.01) {
            add('warn', 'INCOMING_MISMATCH', 'در رسید «' + String(rec.no || '') + '» متراژ ردیف (' + round4(m2) + ') با کارتن × نرخ (' + round4(cartons * rate) + ') نمی‌خواند', String(rec.no || ''));
          }
        }
      });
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
