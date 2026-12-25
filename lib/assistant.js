/* ============================================================
   lib/assistant.js — موتور آفلاین و رایگان دستیار هوشمند انبار امین
   (UMD خالص، بدون وابستگی خارجی و بدون نیاز به DOM یا API پولی)
   ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AminAssistantCore = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function toEnDigits(s) {
    return String(s == null ? '' : s)
      .replace(/[۰-۹]/g, function (c) { return String(c.charCodeAt(0) - 1776); })
      .replace(/[٠-٩]/g, function (c) { return String(c.charCodeAt(0) - 1632); });
  }

  // تصحیح یک‌سری غلط املایی رایج کیبورد موبایل فارسی (فقط روی کل واژه)
  var TYPO_MAP = {
    'بفرس': 'بفرست',
    'بفرستی': 'بفرست',
    'بارکیری': 'بارگیری',
    'بارکیر': 'بارگیر',
    'خرکجی': 'خروجی',
    'حروجی': 'خروجی',
    'وردی': 'ورودی',
    'ورودیا': 'ورودی ها',
    'طرخ': 'طرح',
    'طرخها': 'طرح ها',
    'طرخهای': 'طرح های',
    'چفدر': 'چقدر',
    'چقد': 'چقدر',
    'چقدره': 'چقدر است',
    'چقدرن': 'چقدر است',
    'چنده': 'چند است',
    'سرج': 'سرچ',
    'حوالع': 'حواله',
    'مشتزی': 'مشتری',
    'کزارش': 'گزارش',
    'کارتون': 'کارتن',
    'واتسآپ': 'واتساپ',
    'واتس اپ': 'واتساپ',
    'اس ام اس': 'پیامک',
    'sms': 'پیامک',
    'pdf': 'چاپ',
    'پرینت': 'چاپ',
    'پیرینت': 'چاپ'
  };

  function normFa(s) {
    var t = toEnDigits(String(s == null ? '' : s))
      .replace(/ي/g, 'ی')
      .replace(/ك/g, 'ک')
      .replace(/ة/g, 'ه')
      .replace(/ۀ/g, 'ه')
      .replace(/أ|إ/g, 'ا')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ی')
      .replace(/آ/g, 'ا')
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // حرکات و کشیده
      .replace(/\u200c/g, ' ')                      // نیم‌فاصله -> فاصله
      .replace(/[،؛؟]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
    return t;
  }

  function normFaKeepComma(s) {
    return toEnDigits(String(s == null ? '' : s))
      .replace(/ي/g, 'ی')
      .replace(/ك/g, 'ک')
      .replace(/ة/g, 'ه')
      .replace(/ۀ/g, 'ه')
      .replace(/أ|إ/g, 'ا')
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/\u200c/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function fixTypos(t) {
    return t
      .replace(/واتس\s+اپ/g, 'واتساپ')
      .replace(/اس\s+ام\s+اس/g, 'پیامک')
      .replace(/پی\s+دی\s+اف/g, 'چاپ')
      .replace(/پخش\s+کننده/g, 'پخش‌کننده')
      .split(/\s+/)
      .map(function (w) { return TYPO_MAP[w] || w; })
      .join(' ');
  }

  // تبدیل اعداد گفتاری فارسی (مخصوص ورودی صوتی) به رقم
  var NUM_WORDS = {
    'صفر': 0, 'یک': 1, 'یه': 1, 'دو': 2, 'سه': 3, 'چهار': 4, 'چار': 4,
    'پنج': 5, 'شش': 6, 'شیش': 6, 'هفت': 7, 'هشت': 8, 'نه': 9,
    'ده': 10, 'یازده': 11, 'دوازده': 12, 'سیزده': 13, 'چهارده': 14,
    'پانزده': 15, 'پونزده': 15, 'شانزده': 16, 'شونزده': 16,
    'هفده': 17, 'هیفده': 17, 'هجده': 18, 'هیجده': 18, 'نوزده': 19,
    'بیست': 20, 'سی': 30, 'چهل': 40, 'پنجاه': 50, 'شصت': 60,
    'هفتاد': 70, 'هشتاد': 80, 'نود': 90,
    'صد': 100, 'یکصد': 100, 'دویست': 200, 'سیصد': 300, 'چهارصد': 400,
    'پانصد': 500, 'پونصد': 500, 'ششصد': 600, 'هفتصد': 700, 'هشتصد': 800, 'نهصد': 900,
    'هزار': 1000
  };
  var NUM_CONTEXT_NEXT = /^(کارتن|متر|مترمربع|متراژ|برگ|شیت|پالت|تا|عدد|درجه|گرید|در|و|نیم)$/;
  var NUM_CONTEXT_PREV = /^(درجه|گرید|بالای|زیر|از|تا|شماره|سایز|در|حدود)$/;

  function wordsToNumbers(text) {
    var tokens = String(text || '').split(/\s+/).filter(Boolean);
    var out = [];
    var i = 0;
    while (i < tokens.length) {
      var tok = tokens[i];
      if (Object.prototype.hasOwnProperty.call(NUM_WORDS, tok)) {
        var prev = i > 0 ? tokens[i - 1] : '';
        var j = i;
        var total = 0;
        var current = 0;
        var consumed = 0;
        var sawHalf = false;
        while (j < tokens.length) {
          var w = tokens[j];
          if (w === 'و' && j + 1 < tokens.length && (Object.prototype.hasOwnProperty.call(NUM_WORDS, tokens[j + 1]) || tokens[j + 1] === 'نیم')) {
            j++;
            continue;
          }
          if (w === 'نیم' && consumed > 0) {
            sawHalf = true;
            j++;
            break;
          }
          if (!Object.prototype.hasOwnProperty.call(NUM_WORDS, w)) break;
          var val = NUM_WORDS[w];
          if (val === 1000) {
            current = (current || 1) * 1000;
            total += current;
            current = 0;
          } else {
            current += val;
          }
          consumed++;
          j++;
        }
        var next = j < tokens.length ? tokens[j] : '';
        var isSingleAmbiguous = consumed === 1 && !sawHalf && (tok === 'یه' || tok === 'یک' || tok === 'نه' || tok === 'سی');
        var hasNumContext = NUM_CONTEXT_NEXT.test(next) || NUM_CONTEXT_PREV.test(prev) || consumed > 1 || sawHalf;
        if (!isSingleAmbiguous || hasNumContext) {
          // اگر فقط `نه` تنها بدون زمینه عددی بود تبدیل نشود
          if (tok === 'نه' && consumed === 1 && !NUM_CONTEXT_NEXT.test(next) && !NUM_CONTEXT_PREV.test(prev)) {
            out.push(tok);
            i++;
          } else {
            var num = total + current + (sawHalf ? 0.5 : 0);
            out.push(String(num));
            i = j;
          }
        } else {
          out.push(tok);
          i++;
        }
      } else {
        out.push(tok);
        i++;
      }
    }
    return out.join(' ');
  }

  function normSizeToken(s) {
    var t = toEnDigits(String(s || ''))
      .replace(/[*xX×]/g, '×')
      .replace(/\s+/g, '')
      .trim();
    return t;
  }

  function extractSize(text) {
    var m = text.match(/\b(\d{2,3}(?:\.\d+)?)\s*(?:[*xX×]|در)\s*(\d{2,3}(?:\.\d+)?)\b/);
    if (!m) return { size: '', rest: text };
    var size = m[1] + '×' + m[2];
    var rest = (text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim();
    return { size: size, rest: rest };
  }

  function normGradeValue(g) {
    var t = normFa(g).replace(/^درجه\s*/, '').replace(/^گرید\s*/, '').trim();
    if (t === 'یک') return '1';
    if (t === 'دو') return '2';
    if (t === 'سه') return '3';
    if (t === 'چهار') return '4';
    if (t === 'پنج') return '5';
    return t.toUpperCase();
  }

  function extractGrade(text) {
    var t = String(text || '');
    // درجه 1 / گرید 2 / درجه یک / درجه ممتاز / درجه a / د1 / g2
    var m = t.match(/(?:درجه|گرید|گريد|د\.)\s*([0-9a-z]+|یک|دو|سه|چهار|پنج|ممتاز|سوپر|فله|اقتصادی)/i);
    if (!m) {
      m = t.match(/(?:^|\s)[gG]([1-9])(?:\s|$)/);
      if (m) {
        return {
          grade: m[1],
          rest: (t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim()
        };
      }
      var mSpec = t.match(/(?:^|\s)(ممتاز|سوپر)(?:\s|$)/);
      if (mSpec) {
        return {
          grade: normGradeValue(mSpec[1]),
          rest: (t.slice(0, mSpec.index) + ' ' + t.slice(mSpec.index + mSpec[0].length)).replace(/\s+/g, ' ').trim()
        };
      }
      return { grade: '', rest: t };
    }
    return {
      grade: normGradeValue(m[1]),
      rest: (t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim()
    };
  }

  function extractBrand(text) {
    var m = text.match(/(?:شرکت|برند|کاشی)\s+(امین|حافظ|سایر)(?:\s|$)/);
    if (m) return { brand: m[1], rest: (text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim() };
    return { brand: '', rest: text };
  }

  function extractPhone(text) {
    var t = toEnDigits(String(text || ''));
    var m = t.match(/(?:\+?98|0098|0)?9\d{2}[\s\-]?\d{3}[\s\-]?\d{4}/);
    if (!m) return { raw: '', rest: text };
    return {
      raw: m[0].trim(),
      rest: (t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim()
    };
  }

  function normalizeIranPhone(raw) {
    var d = toEnDigits(String(raw || '')).replace(/\D/g, '');
    if (!d) return null;
    var local = '';
    var intl = '';
    if (/^00989\d{9}$/.test(d)) {
      local = '0' + d.slice(4);
      intl = d.slice(2);
    } else if (/^989\d{9}$/.test(d)) {
      local = '0' + d.slice(2);
      intl = d;
    } else if (/^09\d{9}$/.test(d)) {
      local = d;
      intl = '98' + d.slice(1);
    } else if (/^9\d{9}$/.test(d)) {
      local = '0' + d;
      intl = '98' + d;
    } else if (d.length >= 8 && d.length <= 13) {
      local = d;
      intl = d.indexOf('0') === 0 ? '98' + d.slice(1) : d;
    } else {
      return null;
    }
    return { display: local, sms: local, wa: intl };
  }

  function levenshtein(a, b) {
    if (a === b) return 0;
    var al = a.length, bl = b.length;
    if (!al) return bl;
    if (!bl) return al;
    if (Math.abs(al - bl) > 2) return 3;
    var prev = new Array(bl + 1);
    var cur = new Array(bl + 1);
    for (var j = 0; j <= bl; j++) prev[j] = j;
    for (var i = 1; i <= al; i++) {
      cur[0] = i;
      for (var k = 1; k <= bl; k++) {
        var cost = a[i - 1] === b[k - 1] ? 0 : 1;
        cur[k] = Math.min(prev[k] + 1, cur[k - 1] + 1, prev[k - 1] + cost);
      }
      var tmp = prev; prev = cur; cur = tmp;
    }
    return prev[bl];
  }

  var ITEM_STOPWORDS = {
    'طرح': 1, 'کالا': 1, 'کالای': 1, 'کاشی': 1, 'سرامیک': 1, 'کد': 1, 'سایز': 1,
    'موجودی': 1, 'موجود': 1, 'چقدر': 1, 'چند': 1, 'است': 1, 'هست': 1, 'داریم': 1,
    'داره': 1, 'دارم': 1, 'مانده': 1, 'مونده': 1, 'باقی': 1, 'باقیمانده': 1,
    'بیار': 1, 'بگو': 1, 'نشان': 1, 'نشون': 1, 'بده': 1, 'چک': 1, 'کن': 1,
    'ببین': 1, 'ببینم': 1, 'سریع': 1, 'لطفا': 1, 'رو': 1, 'را': 1, 'از': 1,
    'تو': 1, 'در': 1, 'انبار': 1, 'این': 1, 'ان': 1, 'اون': 1, 'چیا': 1,
    'کدام': 1, 'کدوم': 1, 'لیست': 1, 'همه': 1, 'اضافه': 1, 'بزن': 1, 'بذار': 1,
    'بگذار': 1, 'وارد': 1, 'پر': 1, 'متر': 1, 'مربع': 1, 'کارتن': 1, 'برگ': 1,
    'پالت': 1, 'تا': 1, 'عدد': 1, 'به': 1, 'حواله': 1, 'جایگاه': 1, 'کجاست': 1,
    'کجا': 1, 'قلم': 1, 'با': 1, 'و': 1, 'یا': 1, 'که': 1, 'یک': 1, 'یه': 1,
    'استعلام': 1, 'بگرد': 1, 'پیدا': 1, 'سرچ': 1, 'جستجو': 1, 'جستجوی': 1,
    'بفرست': 1, 'ارسال': 1, 'برای': 1, 'واسه': 1, 'مشتری': 1, 'شماره': 1,
    'بایگانی': 1, 'ارشیو': 1, 'قیمت': 1, 'ارزش': 1, 'وزن': 1
  };

  function cleanItemTokens(text) {
    return normFa(text)
      .split(/[\s\-_/|]+/)
      .filter(function (w) { return w && !ITEM_STOPWORDS[w]; });
  }

  function findItems(items, rawQuery, opts) {
    opts = opts || {};
    var includeArchived = !!opts.includeArchived || /بایگانی|ارشیو/.test(normFa(rawQuery));
    var inStockOnly = !!opts.inStockOnly;
    var qNorm = wordsToNumbers(fixTypos(normFa(rawQuery)));
    var sz = extractSize(qNorm);
    var gr = extractGrade(sz.rest);
    var br = extractBrand(gr.rest);
    var targetSize = opts.size ? normSizeToken(opts.size) : sz.size;
    var targetGrade = opts.grade ? normGradeValue(opts.grade) : gr.grade;
    var targetBrand = opts.brand || br.brand;
    var tokens = cleanItemTokens(br.rest);

    var pool = (items || []).filter(function (it) {
      if (!it || typeof it !== 'object') return false;
      if (!includeArchived && it.archived) return false;
      if (inStockOnly && (Number(it.stockM2) || 0) <= 0.0001) return false;
      return true;
    });

    function scorePool(list) {
      var scored = [];
      for (var i = 0; i < list.length; i++) {
        var it = list[i];
        var iCode = normFa(it.code || '');
        var iName = normFa(it.name || '');
        var iSize = normSizeToken(it.size || '');
        var iGrade = normGradeValue(it.grade || '');
        var iBrand = normFa(it.brand || it.desc || '');
        var iLoc = normFa(it.location || it.place || '');
        var nameWords = iName.split(/[\s\-_/|]+/).filter(Boolean);
        var score = 0;
        var matchedText = false;

        if (tokens.length) {
          var joined = tokens.join(' ');
          var joinedCompact = tokens.join('');
          if (iCode && (iCode === joined || iCode === joinedCompact)) {
            score += 200;
            matchedText = true;
          } else if (iName && iName === joined) {
            score += 170;
            matchedText = true;
          } else {
            var hits = 0;
            var fuzzyHits = 0;
            for (var t = 0; t < tokens.length; t++) {
              var tk = tokens[t];
              if (iCode && iCode === tk) { score += 160; hits++; }
              else if (iCode && tk.length >= 2 && iCode.indexOf(tk) !== -1) { score += 90; hits++; }
              else if (iName && iName.indexOf(tk) !== -1) { score += 75; hits++; }
              else if (iLoc && iLoc === tk) { score += 60; hits++; }
              else if (iBrand && tk.length >= 3 && iBrand.indexOf(tk) !== -1) { score += 45; hits++; }
              else if (tk.length >= 4) {
                var close = false;
                for (var nw = 0; nw < nameWords.length; nw++) {
                  if (nameWords[nw].length >= 4 && levenshtein(tk, nameWords[nw]) <= 1) {
                    close = true;
                    break;
                  }
                }
                if (close) { score += 48; fuzzyHits++; }
              }
            }
            if (hits + fuzzyHits === 0) continue;
            matchedText = true;
            if (hits + fuzzyHits === tokens.length) score += 45;
          }
        }

        if (targetSize) {
          if (iSize === targetSize) {
            score += 65;
          } else if (!matchedText) {
            continue;
          } else {
            score -= 35;
          }
        }

        if (targetBrand) {
          var tb = normFa(targetBrand);
          var key = (iBrand === 'امین' || iBrand === 'حافظ') ? iBrand : 'سایر';
          if (iBrand.indexOf(tb) !== -1 || key === tb) score += 40;
          else if (!matchedText && !targetSize) continue;
          else score -= 25;
        }

        if (targetGrade) {
          if (iGrade === targetGrade) {
            score += 70;
          } else if (!matchedText && !targetSize && !targetBrand) {
            continue;
          } else {
            // اگر کاربر صریحاً درجه خاصی خواسته، درجه اشتباه امتیاز منفی می‌گیرد
            score -= 60;
          }
        }

        if (!tokens.length && !targetSize && !targetGrade && !targetBrand) continue;
        if (score <= 0) continue;
        // اولویت ملایم به کالای دارای موجودی
        if ((Number(it.stockM2) || 0) > 0.0001) score += 8;
        scored.push({ item: it, score: score, gradeMatch: !targetGrade || iGrade === targetGrade, sizeMatch: !targetSize || iSize === targetSize });
      }
      scored.sort(function (a, b) {
        if (b.score !== a.score) return b.score - a.score;
        return (Number(b.item.stockM2) || 0) - (Number(a.item.stockM2) || 0);
      });
      return scored;
    }

    var res = scorePool(pool);
    // اگر هیچ کالای فعالی پیدا نشد، بین بایگانی‌ها هم چک کن (مگر inStockOnly)
    var usedArchived = false;
    if (!res.length && !includeArchived && !inStockOnly) {
      res = scorePool((items || []).filter(function (it) { return it && it.archived; }));
      if (res.length) usedArchived = true;
    }

    // اگر کاربر درجه مشخصی خواست و حداقل یک تطابق دقیقِ درجه داریم، نامتطابق‌ها را کنار بگذار
    if (targetGrade && res.some(function (r) { return r.gradeMatch; })) {
      res = res.filter(function (r) { return r.gradeMatch; });
    }
    if (targetSize && res.some(function (r) { return r.sizeMatch; })) {
      res = res.filter(function (r) { return r.sizeMatch; });
    }

    return {
      matches: res,
      filters: { size: targetSize, grade: targetGrade, brand: targetBrand, tokens: tokens },
      usedArchived: usedArchived
    };
  }

  function unitFromWord(w) {
    var t = normFa(w);
    if (/^(برگ|شیت|sheet|عدد)$/.test(t)) return 'sheet';
    if (/^(متر|مترمربع|متراژ|m2|m²)$/.test(t)) return 'm2';
    return 'carton';
  }

  function stripFaWords(text, words) {
    var set = Object.create(null);
    for (var i = 0; i < words.length; i++) set[words[i]] = true;
    return String(text || '').split(/\s+/).filter(function (w) { return w && !set[w]; }).join(' ');
  }

  // استخراج یک یا چند ردیف کالا (مثل: "20 کارتن آبادیس درجه 1 و 50 متر کویر درجه 2")
  function extractItemLines(text) {
    var t = wordsToNumbers(fixTypos(normFa(text)))
      .replace(/متر\s+مربع/g, 'مترمربع')
      .replace(/(^|\s)(\d+)\s*تا\s*(کارتن|مترمربع|متر|متراژ|برگ|شیت)(?=\s|$)/g, '$1$2 $3');

    var lines = [];
    // الگو ۱: <عدد> <واحد> <شرح کالا>
    var rx = /(\d+(?:\.\d+)?)\s*(کارتن|مترمربع|متر|متراژ|m2|برگ|شیت)\s+([^\n,؛]+?)(?=(?:\s+و\s+\d+(?:\.\d+)?\s*(?:کارتن|مترمربع|متر|متراژ|m2|برگ|شیت)(?=\s|$))|(?:\s+\d+(?:\.\d+)?\s*(?:کارتن|مترمربع|متر|متراژ|m2|برگ|شیت)(?=\s|$))|(?:\s+(?:اضافه|بزن|بذار|بگذار|ثبت|بارگیری|وارد|شماره|مشتری|شهر|تلفن|تماس|موبایل|همکار|راننده|ماشین|پلاک|تاریخ|ساعت)(?=\s|$))|$)/g;
    var m;
    var consumedRanges = [];
    while ((m = rx.exec(t)) !== null) {
      var qty = parseFloat(m[1]);
      var unit = unitFromWord(m[2]);
      var q = m[3]
        .replace(/^(?:از|طرح|کالا|کالای|کاشی|سرامیک)\s+/g, '')
        .replace(/\s+(?:رو|را|بهم|به حواله|در حواله|تو حواله|هم|لطفا|کن|بزن|بذار|اضافه)+$/g, '')
        .trim();
      if (qty > 0 && q && !/^(بالا|پایین|بیشتر|کمتر|به\s+بالا|به\s+پایین|موجود|موجودی)$/.test(q)) {
        lines.push({ qty: qty, unit: unit, query: q });
        consumedRanges.push([m.index, m.index + m[0].length]);
      }
    }
    if (lines.length) {
      var rest = '';
      var cursor = 0;
      for (var i = 0; i < consumedRanges.length; i++) {
        rest += t.slice(cursor, consumedRanges[i][0]) + ' ';
        cursor = consumedRanges[i][1];
      }
      rest += t.slice(cursor);
      return { lines: lines, rest: rest.replace(/\s+/g, ' ').trim() };
    }

    // الگو ۲: <شرح کالا> <عدد> <واحد> (مثلاً: "آبادیس درجه 1 20 کارتن بزن")
    var rx2 = /^(.+?)\s+(\d+(?:\.\d+)?)\s*(کارتن|مترمربع|متر|متراژ|m2|برگ|شیت)(?:\s+(?:اضافه|بزن|بذار|بگذار|کن|وارد|بارگیری|لطفا|به حواله|تو حواله).*)?$/;
    var m2 = t.match(rx2);
    if (m2) {
      var q2 = m2[1]
        .replace(/^(?:اضافه\s+کن|بزن|بذار|وارد\s+کن|حواله\s+کن|بارگیری\s+کن|طرح|کالا|کالای)\s+/g, '')
        .replace(/\s+(?:رو|را|تعداد|مقدار|به تعداد|به مقدار)$/g, '')
        .trim();
      var qty2 = parseFloat(m2[2]);
      if (qty2 > 0 && q2 && !/(?:بالای|زیر|از|تا|بین)$/.test(q2) && !/^(?:گزارش|موجودی|حواله\s+\S+)$/.test(q2)) {
        lines.push({ qty: qty2, unit: unitFromWord(m2[3]), query: q2 });
        return { lines: lines, rest: '' };
      }
    }
    return { lines: [], rest: t };
  }

  // استخراج کادرهای فرم حواله خروجی (یک‌جا یا تک‌به‌تک)
  var WB_FIELD_PATTERNS = [
    { key: 'driverPhone', labels: ['تلفن راننده', 'شماره راننده', 'موبایل راننده', 'تماس راننده'] },
    { key: 'driverName',  labels: ['نام راننده', 'راننده'] },
    { key: 'driverInfo',  labels: ['مشخصات ماشین', 'نوع ماشین', 'توضیح راننده', 'شماره پلاک', 'ماشین', 'خودرو', 'پلاک'] },
    { key: 'phone',       labels: ['تلفن مشتری', 'شماره مشتری', 'تماس مشتری', 'شماره تماس', 'تلفن', 'موبایل', 'تماس'] },
    { key: 'customer',    labels: ['نام مشتری', 'اسم مشتری', 'مشتری', 'خریدار', 'به نام'] },
    { key: 'colleague',   labels: ['پخش‌کننده', 'پخش کننده', 'همکار', 'واسطه', 'معرف'] },
    { key: 'city',        labels: ['شهر مقصد', 'مقصد', 'شهر'] },
    { key: 'dateShamsi',  labels: ['تاریخ حواله', 'تاریخ'] },
    { key: 'time',        labels: ['ساعت حواله', 'ساعت'] },
    { key: 'reason',      labels: ['دلیل شکستگی', 'علت شکستگی', 'دلیل ضایعات', 'دلیل', 'علت'] },
    { key: 'no',          labels: ['شماره حواله جدید', 'شماره حواله', 'حواله جدید شماره', 'حواله جدید', 'ثبت حواله جدید', 'حواله شماره'] }
  ];

  function escapeRegex(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function extractWaybillFields(rawText) {
    // حفظ حروف اصلی برای نام مشتری/شهر/راننده (فقط ارقام انگلیسی و ک/ی استاندارد)
    var clean = normFaKeepComma(rawText)
      .replace(/[،؛:]/g, ' ')
      .replace(/پخش\s+کننده/g, 'پخش‌کننده')
      .replace(/شماره‌ی/g, 'شماره')
      .replace(/حواله‌ی/g, 'حواله')
      .replace(/مشتزی/g, 'مشتری')
      .replace(/حوالع/g, 'حواله')
      .replace(/\s+/g, ' ')
      .trim();

    var allLabels = [];
    WB_FIELD_PATTERNS.forEach(function (fp) {
      fp.labels.forEach(function (lb) {
        allLabels.push({ key: fp.key, label: lb, rx: new RegExp('(?:^|\\s)' + escapeRegex(lb) + '(?=\\s|$)', 'g') });
      });
    });
    // بلندترین برچسب اولویت دارد
    allLabels.sort(function (a, b) { return b.label.length - a.label.length; });

    var hits = [];
    var occupied = [];
    function overlaps(s, e) {
      for (var i = 0; i < occupied.length; i++) {
        if (s < occupied[i][1] && e > occupied[i][0]) return true;
      }
      return false;
    }

    allLabels.forEach(function (item) {
      var m;
      item.rx.lastIndex = 0;
      while ((m = item.rx.exec(clean)) !== null) {
        var start = m.index + (m[0][0] === ' ' ? 1 : 0);
        var end = m.index + m[0].length;
        if (!overlaps(start, end)) {
          occupied.push([start, end]);
          hits.push({ key: item.key, label: item.label, start: start, end: end });
        }
      }
    });

    hits.sort(function (a, b) { return a.start - b.start; });

    var fields = {};
    var fieldCount = 0;
    var itemStopRx = /\s+(?:\d+(?:\.\d+)?\s*(?:کارتن|متر(?:\s*مربع)?|مترمربع|متراژ|برگ|شیت)(?=\s|$)|(?:اضافه\s+کن|ثبت\s+کن|ثبت\s+حواله|بزن|بذار|رو\s+پر\s+کن|پر\s+کن)(?=\s|$))/;

    for (var i = 0; i < hits.length; i++) {
      var h = hits[i];
      var nextStart = (i + 1 < hits.length) ? hits[i + 1].start : clean.length;
      var val = clean.slice(h.end, nextStart);
      var stopM = val.match(itemStopRx);
      if (stopM) val = val.slice(0, stopM.index);
      val = val
        .replace(/^(?:رو|را|بزن|بذار|بگذار|باشه|است|هست|=|:|-|به)\s+/g, '')
        .replace(/\s+(?:رو|را|بزن|بذار|بگذار|باشه|کن|پر|و)$/g, '')
        .trim();
      if (!val) continue;
      if (h.key === 'no') {
        var noM = val.match(/^[A-Za-zآ-ی0-9\-_/]{1,24}/);
        if (noM && !/^(جدید|خالی|خروجی|ورودی|ثبت|پر|بزن|بساز|باز|میخوام|میخواهم)$/.test(noM[0])) {
          fields.no = noM[0];
          fieldCount++;
        }
      } else if (h.key === 'phone' || h.key === 'driverPhone') {
        var p = extractPhone(val);
        if (p.raw) {
          var np = normalizeIranPhone(p.raw);
          fields[h.key] = np ? np.display : p.raw.replace(/\s+/g, '');
          fieldCount++;
        }
      } else if (h.key === 'dateShamsi') {
        var dm = val.match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
        if (dm) {
          fields.dateShamsi = dm[1] + '/' + String(dm[2]).padStart(2, '0') + '/' + String(dm[3]).padStart(2, '0');
          fieldCount++;
        }
      } else if (h.key === 'time') {
        var tm = val.match(/(\d{1,2})[:.](\d{2})/);
        if (tm) {
          fields.time = String(tm[1]).padStart(2, '0') + ':' + tm[2];
          fieldCount++;
        }
      } else {
        fields[h.key] = val;
        fieldCount++;
      }
    }

    if (/(?:^|\s)(?:شکستگی|ضایعات)(?:\s|$)/.test(normFa(clean))) {
      fields.isBreak = true;
      fieldCount++;
    }

    return { fields: fields, count: fieldCount };
  }

  function extractRecipient(rawText) {
    var orig = normFaKeepComma(rawText);
    var ph = extractPhone(orig);
    var phone = ph.raw ? normalizeIranPhone(ph.raw) : null;
    var t = normFa(ph.rest);
    var toCustomer = /(?:برای|واسه|به)\s+(?:مشتری|خود\s+مشتری|خودش|شماره\s+مشتری)(?:\s|$)/.test(t);
    var name = '';
    var m = orig.match(/(?:برای|واسه|به\s+شماره|به\s+نام|به)\s+([^\d,،؛\n]+?)(?=\s+(?:بفرست|بفرس|ارسال|واتساپ|پیامک|اس\s*ام\s*اس|چاپ|لطفا|کن|بفرستش)|$)/);
    if (m) {
      var cand = m[1]
        .replace(/^(?:اقای|آقای|خانم|مشتری|همکار|راننده|شماره|خود|تلفن)\s+/g, '')
        .replace(/\s+(?:بفرست|بفرس|ارسال|واتساپ|پیامک|لطفا|کن|رو|را|تو|در|با)$/g, '')
        .trim();
      var cn = normFa(cand);
      if (cand && !/^(من|برام|خودم|مشتری|خودش|کانال|تلگرام|شماره|موبایل|تلفن|گوشی|واتساپ|پیامک)$/.test(cn)) {
        name = cand;
      }
    }
    var via = '';
    if (/واتساپ/.test(t)) via = 'whatsapp';
    else if (/پیامک/.test(t)) via = 'sms';
    else if (/کانال|تلگرام/.test(t)) via = 'channel';
    return { phone: phone, name: name, toCustomer: toCustomer, via: via, textWithoutPhone: ph.rest };
  }

  function extractRange(text) {
    var t = wordsToNumbers(fixTypos(normFa(text)));
    var from = null, to = null;
    var mBetween = t.match(/(?:از\s+|بین\s+)?(\d+(?:\.\d+)?)\s*(?:متر\s*)?تا\s*(\d+(?:\.\d+)?)/);
    if (mBetween) {
      from = parseFloat(mBetween[1]);
      to = parseFloat(mBetween[2]);
    } else {
      var mAbove = t.match(/(?:بالای|بیشتر\s+از|حداقل|از)\s*(\d+(?:\.\d+)?)\s*(?:متر)?/);
      var mBelow = t.match(/(?:زیر|کمتر\s+از|حداکثر|تا)\s*(\d+(?:\.\d+)?)\s*(?:متر)?/);
      if (mAbove) from = parseFloat(mAbove[1]);
      if (mBelow) to = parseFloat(mBelow[1]);
    }
    return { from: from, to: to };
  }

  function extractWaybillRef(text) {
    var t = toEnDigits(String(text || ''));
    // مثل WB-101 یا 8850 بعد از حواله/شماره/بارگیری/رسید
    var m = t.match(/(?:حواله|رسید|فاکتور|شماره|بارگیری)\s*(?:خروجی|ورودی|شماره|#)?\s*#?([A-Za-z]{0,4}\-?\d{1,12})/);
    if (m) return m[1];
    var m2 = t.match(/\b((?:WB|IN)\-\d+)\b/i);
    if (m2) return m2[1];
    return '';
  }


  // ===== پرسش‌های آماری از داده‌های خود انبار (کاملاً آفلاین) =====
  function parsePeriod_(t, def) {
    if (/دیروز|دیشب/.test(t)) return 'yesterday';
    if (/امروز|امشب/.test(t)) return 'today';
    if (/هفته|۷\s*روز|هفت\s*روز/.test(t)) return 'week';
    if (/ماه\s*(?:قبل|گذشته|پیش)|ماهانه\s*قبل/.test(t)) return 'lastMonth';
    if (/این\s*ماه|ماه\s*جاری|ماه\s*فعلی/.test(t)) return 'month';
    return def;
  }
  function monthPrefix_(iso, back) {
    var y = Number(String(iso || '').slice(0, 4)), m = Number(String(iso || '').slice(5, 7));
    if (!y || !m) return '';
    m -= (back || 0);
    while (m <= 0) { m += 12; y -= 1; }
    return y + '-' + (m < 10 ? '0' + m : String(m));
  }
  function inPeriod_(dateIso, period, todayIso) {
    var d = String(dateIso || '');
    var t = String(todayIso || '');
    if (!d) return false;
    if (period === 'today') return d === t;
    if (period === 'yesterday') {
      var dt = new Date(t + 'T10:00:00'); dt.setDate(dt.getDate() - 1);
      var y = dt.getFullYear(), m = dt.getMonth() + 1, dd = dt.getDate();
      return d === (y + '-' + (m < 10 ? '0' + m : m) + '-' + (dd < 10 ? '0' + dd : dd));
    }
    if (period === 'week') {
      var dt2 = new Date(t + 'T10:00:00'); dt2.setDate(dt2.getDate() - 6);
      var y2 = dt2.getFullYear(), m2 = dt2.getMonth() + 1, d2 = dt2.getDate();
      var from = y2 + '-' + (m2 < 10 ? '0' + m2 : m2) + '-' + (d2 < 10 ? '0' + d2 : d2);
      return d >= from && d <= t;
    }
    if (period === 'lastMonth') return d.slice(0, 7) === monthPrefix_(t, 1);
    return d.slice(0, 7) === t.slice(0, 7); // month
  }
  function periodLabelFa_(period) {
    if (period === 'today') return 'امروز';
    if (period === 'yesterday') return 'دیروز';
    if (period === 'week') return '۷ روز گذشته';
    if (period === 'lastMonth') return 'ماه قبل';
    return 'این ماه';
  }
  function lineM2_(l) {
    var m2 = Number(l && l.m2);
    if (isFinite(m2) && m2 > 0) return m2;
    return (Number(l && l.cartons) || 0) * (Number(l && l.m2PerCarton) || 0);
  }
  function lineValue_(l) {
    var v = Number(l && l.value);
    if (isFinite(v) && v > 0) return v;
    return lineM2_(l) * (Number(l && l.valuePerM2) || 0);
  }
  function periodSales_(state, period, todayIso) {
    var bills = 0, cartons = 0, m2 = 0, value = 0, retCartons = 0, retM2 = 0, retBills = 0;
    (state.waybills || []).forEach(function (w) {
      if (!w || !inPeriod_(w.date, period, todayIso)) return;
      var isRet = w.kind === 'return';
      if (isRet) retBills++; else bills++;
      (w.items || []).forEach(function (l) {
        var c = Number(l && l.cartons) || 0;
        if (isRet) { retCartons += c; retM2 += lineM2_(l); }
        else { cartons += c; m2 += lineM2_(l); value += lineValue_(l); }
      });
    });
    return { bills: bills, cartons: cartons, m2: m2, value: value, retBills: retBills, retCartons: retCartons, retM2: retM2 };
  }
  /** محاسبهٔ پاسخ پرسش آماری — خروجی خام؛ قالب‌بندی با رابط کاربری */
  function computeDataQa(state, cmd, todayIso) {
    state = state || {};
    var qa = cmd && cmd.qa, period = (cmd && cmd.period) || 'month';
    var pl = periodLabelFa_(period);
    var itemsById = Object.create(null);
    (state.items || []).forEach(function (i) { if (i && i.id) itemsById[i.id] = i; });

    if (qa === 'salesTotal') {
      var s = periodSales_(state, period, todayIso);
      var lines = [
        { label: 'تعداد حوالهٔ خروجی', value: s.bills, kind: 'count' },
        { label: 'جمع کارتن', value: s.cartons, kind: 'count' },
        { label: 'جمع متراژ', value: s.m2, kind: 'm2' },
        { label: 'ارزش تقریبی', value: s.value, kind: 'money' }
      ];
      if (s.retBills > 0) lines.push({ label: 'برگشتی (' + periodLabelFa_(period) + ')', value: s.retM2, kind: 'm2', note: s.retBills + ' سند · ' + s.retCartons + ' کارتن' });
      return { title: 'فروش ' + pl, lines: lines, note: 'از حواله‌های ثبت‌شده در همین دستگاه' };
    }
    if (qa === 'incomingTotal') {
      var bills = 0, cartons = 0, m2 = 0;
      (state.incomings || []).forEach(function (r) {
        if (!r || !inPeriod_(r.date, period, todayIso)) return;
        bills++;
        (r.items || []).forEach(function (l) { cartons += Number(l && l.cartons) || 0; m2 += lineM2_(l); });
      });
      return { title: 'ورودی (خرید از شرکت) ' + pl, lines: [
        { label: 'تعداد رسید ورودی', value: bills, kind: 'count' },
        { label: 'جمع کارتن', value: cartons, kind: 'count' },
        { label: 'جمع متراژ', value: m2, kind: 'm2' }
      ], note: '' };
    }
    if (qa === 'waybillCount') {
      var out = 0, inn = 0, ret = 0;
      (state.waybills || []).forEach(function (w) { if (w && inPeriod_(w.date, period, todayIso)) { if (w.kind === 'return') ret++; else out++; } });
      (state.incomings || []).forEach(function (r) { if (r && inPeriod_(r.date, period, todayIso)) inn++; });
      return { title: 'تعداد اسناد ' + pl, lines: [
        { label: 'حواله خروجی', value: out, kind: 'count' },
        { label: 'رسید ورودی', value: inn, kind: 'count' },
        { label: 'برگشتی', value: ret, kind: 'count' }
      ], note: '' };
    }
    if (qa === 'topSelling') {
      var agg = Object.create(null);
      (state.waybills || []).forEach(function (w) {
        if (!w || w.kind === 'return' || !inPeriod_(w.date, period, todayIso)) return;
        (w.items || []).forEach(function (l) {
          if (!l) return;
          var it = itemsById[l.itemId] || {};
          var name = String(l.name || it.name || '—');
          var size = String(l.size || it.size || '');
          var key = name + '|' + size;
          if (!agg[key]) agg[key] = { name: name, size: size, cartons: 0, m2: 0 };
          agg[key].cartons += Number(l.cartons) || 0;
          agg[key].m2 += lineM2_(l);
        });
      });
      var list = Object.keys(agg).map(function (k) { return agg[k]; })
        .sort(function (a, b) { return b.m2 - a.m2; }).slice(0, 5);
      return { title: 'پرفروش‌ترین طرح‌ها — ' + pl, list: list, note: list.length ? '' : 'در این بازه خروجی ثبت نشده است' };
    }
    if (qa === 'topCustomers') {
      var agg2 = Object.create(null);
      (state.waybills || []).forEach(function (w) {
        if (!w || w.kind === 'return' || !inPeriod_(w.date, period, todayIso)) return;
        var name = String(w.customer || '').trim();
        if (!name) return;
        if (!agg2[name]) agg2[name] = { name: name, bills: 0, cartons: 0, m2: 0 };
        agg2[name].bills++;
        (w.items || []).forEach(function (l) { agg2[name].cartons += Number(l && l.cartons) || 0; agg2[name].m2 += lineM2_(l); });
      });
      var list2 = Object.keys(agg2).map(function (k) { return agg2[k]; })
        .sort(function (a, b) { return b.m2 - a.m2; }).slice(0, 5);
      return { title: 'بیشترین خرید مشتریان — ' + pl, list: list2, customers: true, note: list2.length ? '' : 'در این بازه خروجی ثبت نشده است' };
    }
    if (qa === 'stockValue') {
      var active = (state.items || []).filter(function (i) { return i && !i.archived && (Number(i.stockM2) || 0) > 0.0001; });
      var totalM2 = 0, totalVal = 0;
      active.forEach(function (i) {
        var m2 = Number(i.stockM2) || 0;
        totalM2 += m2;
        totalVal += m2 * (Number(i.valuePerM2) || 0);
      });
      return { title: 'ارزش موجودی فعلی انبار', lines: [
        { label: 'تعداد کالای موجود', value: active.length, kind: 'count' },
        { label: 'جمع متراژ موجودی', value: totalM2, kind: 'm2' },
        { label: 'ارزش تقریبی موجودی', value: totalVal, kind: 'money' }
      ], note: 'بر اساس نرخ ثبت‌شدهٔ هر کالا؛ تقریبی است' };
    }
    return { title: '', lines: [], note: 'پرسش شناخته نشد' };
  }

  function parseCommand(rawText, ctx) {
    ctx = ctx || {};
    var orig = String(rawText || '').trim();
    if (!orig) return { intent: 'empty', raw: '' };

    var t = wordsToNumbers(fixTypos(normFa(orig)));
    var inWbMode = ctx.mode === 'waybill';

    // 1) راهنما
    if (/^(?:راهنما|کمک|help|\?|چیکار\s+میکنی|چه\s+کارهایی|دستورها|مثال)/.test(t)) {
      return { intent: 'help', raw: orig };
    }

    // 2) بستن / لغو حالت حواله یا پاک کردن فرم
    if (/(?:پاک\s+کردن\s+فرم|فرم\s+(?:حواله\s+)?(?:رو\s+)?پاک\s+کن|حواله\s+جدید\s+خالی|خالی\s+کردن\s+فرم)/.test(t)) {
      return { intent: 'wb_clear', raw: orig };
    }
    if (inWbMode && /^(?:لغو|خروج|انصراف|پایان|بسه|تمام\s+شد)$/.test(t)) {
      return { intent: 'wb_exit', raw: orig };
    }
    if (/(?:کادرهای?\s+خالی|فیلدهای?\s+خالی|وضعیت\s+فرم(?:\s+حواله)?|چی\s+کم\s+داره|چی\s+پر\s+شده)/.test(t)) {
      return { intent: 'wb_status', raw: orig };
    }

    // 3) ثبت حواله خروجی (همیشه با تأیید یک‌لمسی)
    if (
      /^(?:ثبت|ثبت\s+کن|ثبتش\s+کن|بزن\s+ثبت|ثبت\s+حواله|حواله\s+(?:رو\s+|را\s+)?ثبت\s+کن|ذخیره\s+حواله|تایید\s+و\s+ثبت|تایید\s+حواله|حواله\s+رو\s+بزن)$/.test(t) ||
      (inWbMode && /^(?:ثبت|تایید|ذخیره|ذخیره\s+کن|تمومه\s+ثبت\s+کن|بزن)$/.test(t))
    ) {
      return { intent: 'wb_submit', raw: orig };
    }

    // 4) خلاصه امروز / وضعیت انبار
    if (/^(?:خلاصه|خلاصه\s+امروز|خلاصه\s+انبار|وضعیت\s+(?:امروز|انبار)|کار\s+امروز|امار\s+(?:امروز|انبار)|آمار)/.test(t)) {
      return { intent: 'summary', raw: orig };
    }

    // 5) کم‌موجودها
    if (/(?:کم\s*موجود|کمبود|کالاهای\s+کم|موجودی\s+کم|رو\s+به\s+اتمام|زیر\s+حد\s+مجاز)/.test(t)) {
      var lowRng = extractRange(t);
      return { intent: 'low_stock', threshold: lowRng.to, raw: orig };
    }

// 11.5) پرسش‌های آماری از داده‌های خود انبار (بدون اینترنت و بدون کلید)
    var isHowMuch = /(?:چقدر|چقدره|چنده|چند\s+است|چند\s+شد|چقدر\s+شده|چقدر\s+بوده|چقدره\s+فروش|چند\s+کارتن|چند\s+متر)/.test(t);
    var isSumWord = /(?:جمع|مجموع|کل\s*فروش|کل\s*خروج|کل\s*ورودی|تعداد|امار|آمار)/.test(t);
    if (/(?:پرفروش|پر\s*فروش|بیشترین\s+فروش|فروش\s*ترین|پرفروش‌?ترین)/.test(t) && !/(?:مشتری|خریدار)/.test(t)) {
      return { intent: 'dataQa', qa: 'topSelling', period: parsePeriod_(t, 'month'), raw: orig };
    }
    if (/(?:بیشترین\s+(?:خرید|خریدار|مشتری)|پرخرید\s*ترین|بهترین\s+مشتری|بیش\s*خرید)/.test(t)) {
      return { intent: 'dataQa', qa: 'topCustomers', period: parsePeriod_(t, 'month'), raw: orig };
    }
    if (/(?:فروش|خروجی)/.test(t) && (isHowMuch || isSumWord) && !/(?:بفرست|ارسال|واتساپ|چاپ|پیدا|سرچ|جستجو|شماره\s*حواله|WB)/.test(t)) {
      return { intent: 'dataQa', qa: 'salesTotal', period: parsePeriod_(t, 'today'), raw: orig };
    }
    if (/(?:ورودی|خرید\s+از\s+شرکت)/.test(t) && (isHowMuch || isSumWord) && !/(?:بفرست|ارسال|واتساپ|چاپ|پیدا|سرچ|جستجو)/.test(t)) {
      return { intent: 'dataQa', qa: 'incomingTotal', period: parsePeriod_(t, 'today'), raw: orig };
    }
    if (/(?:تعداد\s+(?:حواله|رسید|سند)|چند\s+(?:حواله|رسید|سند))/.test(t) && !/(?:پیدا|سرچ|جستجو|شماره)/.test(t)) {
      return { intent: 'dataQa', qa: 'waybillCount', period: parsePeriod_(t, 'today'), raw: orig };
    }
    if (/(?:ارزش\s+(?:کل\s+)?موجودی|ارزش\s+انبار|موجودی\s+کل\s+(?:چقدر|چند)|چقدر\s+(?:می‌?ارز[هد]|ارزش\s+دار[هد]))/.test(t)) {
      return { intent: 'dataQa', qa: 'stockValue', period: '', raw: orig };
    }

        // 6) گزارش روزانه (نمایش، فیلتر، چاپ/PDF، ارسال به کانال، ارسال به مشتری)
    var hasSend = /(?:بفرست|ارسال|واتساپ|پیامک|شیر\s+کن|بفرستش)/.test(t);
    var hasPrint = /(?:^|\s)(?:چاپ|چاپش|ذخیره\s+چاپ)(?:\s|$)/.test(t);
    var isDailyMention =
      /گزارش(?:\s+موجودی)?(?:\s+روزانه)?/.test(t) ||
      /(?:موجودی\s+روزانه|موجودی\s+کل|کل\s+موجودی|لیست\s+موجودی)/.test(t) ||
      ((hasSend || hasPrint) && /موجودی\s+(?:بالای|زیر|از|بین|\d+\s*تا)/.test(t));

    if (isDailyMention && !/ماهانه|شکستگی|صندوق/.test(t)) {
      var rng = extractRange(t);
      var dSz = extractSize(t);
      var dGr = extractGrade(dSz.rest);
      var dBr = extractBrand(dGr.rest);
      var rec = extractRecipient(orig);
      var action = 'view';
      if (rec.via === 'channel') action = 'channel';
      else if (hasSend) action = 'send';
      else if (hasPrint) action = 'print';
      return {
        intent: 'daily_report',
        action: action,
        from: rng.from,
        to: rng.to,
        size: dSz.size,
        grade: dGr.grade,
        brand: dBr.brand,
        recipient: rec,
        raw: orig
      };
    }

    // 7) ارسال پیام (حواله یا موجودی یک کالا برای مشتری / شماره تلفن)
    if (hasSend) {
      var rcpt = extractRecipient(orig);
      if (/حواله|فاکتور|رسید/.test(t)) {
        var wbRef = extractWaybillRef(orig);
        var cleanWbQ = stripFaWords(
          normFa(rcpt.textWithoutPhone).replace(/(?:برای|واسه|به)\s+(?:مشتری|خودش|شماره\s+مشتری).*$/, ''),
          ['حواله', 'رسید', 'فاکتور', 'شماره', 'بفرست', 'بفرستش', 'بفرس', 'ارسال', 'کن', 'واتساپ', 'پیامک', 'با', 'در', 'تو', 'رو', 'را', 'لطفا', 'خروجی']
        );
        return {
          intent: 'send_message',
          target: 'waybill',
          ref: wbRef,
          query: wbRef || cleanWbQ || rcpt.name,
          recipient: rcpt,
          raw: orig
        };
      }
      var cleanItemQ = rcpt.textWithoutPhone
        .replace(/(?:برای|واسه|به\s+شماره|به)\s+.*$/, '')
        .replace(/(?:بفرست|بفرس|بفرستش|ارسال|واتساپ|پیامک|لطفا)/g, ' ')
        .trim();
      return {
        intent: 'send_message',
        target: 'item',
        query: cleanItemQ || rcpt.textWithoutPhone,
        recipient: rcpt,
        raw: orig
      };
    }

    // 8) بارگیری (مانده، باز کردن فرم یک حواله، یا پیش‌پر کردن تعداد/کالا)
    if (/بارگیری/.test(t)) {
      var loadRef = extractWaybillRef(orig);
      var loadLines = extractItemLines(orig).lines;
      var loadQuery = stripFaWords(t, [
        'بارگیری', 'مانده', 'مونده', 'لیست', 'بخش', 'قسمت', 'تب', 'برو', 'بیار', 'بیاور',
        'نشان', 'نشون', 'بده', 'ثبت', 'کن', 'حواله', 'حوالهها', 'حوالههای', 'ها', 'های',
        'شماره', 'رو', 'را', 'برای', 'چیا', 'چه', 'ماشین', 'لطفا', 'باز', 'جدید', 'همه'
      ]);
      if (loadLines.length) {
        // حذف بخش تعداد/واحد از جستجوی حواله
        loadQuery = loadRef || '';
      }
      var isListOnly = !loadRef && !loadLines.length && (!loadQuery || /^(?:ها|امروز|همه|باز)$/.test(loadQuery));
      return {
        intent: 'loading',
        mode: isListOnly ? 'list' : 'open',
        ref: loadRef,
        query: loadRef || loadQuery,
        lines: loadLines,
        raw: orig
      };
    }

    // 9) شروع / پر کردن فرم حواله خروجی (یا افزودن ردیف کالا)
    var extractedLines = extractItemLines(orig);
    var extractedFields = extractWaybillFields(orig);
    var explicitlyNewWb = /(?:حواله\s+جدید|پر\s+کردن\s+حواله|شروع\s+حواله|ثبت\s+حواله\s+جدید|میخواهم\s+حواله|میخوام\s+حواله|فرم\s+حواله|حواله\s+خروجی\s+جدید|باز\s+کن\s+حواله)/.test(t);
    var explicitlyAddLine = /(?:اضافه\s+کن|به\s+حواله|تو\s+حواله|در\s+حواله|بزن|بذار|بگذار|وارد\s+کن)/.test(t);
    var isSearchHint = /(?:سرچ|جستجو|پیدا\s+کن|لیست|حواله\s*های|چیا|نشون\s+بده|نشان\s+بده|ببینم|بیار|کدوم|ورودی|رسید)/.test(t);

    if (explicitlyNewWb || (extractedFields.count > 0 && !isSearchHint)) {
      // مراقب باشیم «حواله 101» خالی اشتباهاً به wb_fill نرود (در WB_FIELD_PATTERNS فقط «شماره حواله» و «حواله جدید» داریم)
      return {
        intent: 'wb_fill',
        openForm: true,
        fields: extractedFields.fields,
        lines: extractedLines.lines,
        wantSubmit: /(?:و\s+)?ثبت\s+کن\s*$/.test(t),
        raw: orig
      };
    }

    if (extractedLines.lines.length > 0 && (inWbMode || explicitlyAddLine) && !isSearchHint) {
      return {
        intent: 'wb_add_line',
        lines: extractedLines.lines,
        raw: orig
      };
    }

    // حتی خارج از حالت حواله، اگر صریح گفت "20 کارتن آبادیس درجه 1" بدون کلمه سوالی
    if (extractedLines.lines.length > 0 && !/(?:چقدر|چند|موجودی|داریم|هست|گزارش|بالای|زیر)/.test(t) && !isSearchHint) {
      return {
        intent: 'wb_add_line',
        lines: extractedLines.lines,
        raw: orig
      };
    }

    // 10) جستجوی حواله‌های ورودی / رسید شرکت
    if (/(?:حواله\s*های?\s+ورودی|ورودی\s*ها|ورودی\s+|رسید\s*ها|رسید\s+|خرید\s+از\s+شرکت|تامین\s+کننده)/.test(t) || /^(?:ورودی|رسید)$/.test(t)) {
      var inRef = extractWaybillRef(orig);
      var inTime = /امروز/.test(t) ? 'today' : (/دیروز/.test(t) ? 'yesterday' : (/این\s+ماه/.test(t) ? 'month' : ''));
      var inQ = stripFaWords(t, [
        'حواله', 'حوالهها', 'حوالههای', 'ورودی', 'ورودیها', 'ورودیهای', 'رسید', 'رسیدها', 'رسیدهای',
        'ها', 'های', 'شرکت', 'سرچ', 'جستجو', 'جستجوی', 'پیدا', 'کن', 'بیار', 'نشان', 'نشون',
        'بده', 'لیست', 'همه', 'از', 'تو', 'در', 'شماره', 'امروز', 'دیروز', 'این', 'ماه', 'لطفا'
      ]);
      return {
        intent: 'search_incoming',
        ref: inRef,
        query: inRef || inQ,
        timeFilter: inTime,
        raw: orig
      };
    }

    // 11) چاپ یک حوالهٔ مشخص
    if (hasPrint && /حواله|رسید|فاکتور/.test(t)) {
      var pRef = extractWaybillRef(orig);
      var pQ = stripFaWords(t, ['چاپ', 'چاپش', 'حواله', 'رسید', 'فاکتور', 'شماره', 'کن', 'رو', 'را', 'لطفا', 'خروجی']);
      return { intent: 'search_waybill', ref: pRef, query: pRef || pQ, autoPrint: true, timeFilter: '', raw: orig };
    }

    // 12) جستجوی حواله‌های خروجی
    if (/(?:حواله|خروجی|فاکتور)/.test(t)) {
      var sRef = extractWaybillRef(orig);
      var sTime = /امروز/.test(t) ? 'today' : (/دیروز/.test(t) ? 'yesterday' : (/این\s+ماه/.test(t) ? 'month' : ''));
      var sQ = stripFaWords(t, [
        'حواله', 'حوالهها', 'حوالههای', 'خروجی', 'خروجیها', 'خروجیهای', 'فاکتور', 'فاکتورها', 'فاکتورهای',
        'ها', 'های', 'سرچ', 'جستجو', 'جستجوی', 'پیدا', 'کن', 'بیار', 'نشان', 'نشون', 'بده',
        'لیست', 'همه', 'برای', 'مشتری', 'همکار', 'شهر', 'راننده', 'از', 'تو', 'در', 'شماره',
        'امروز', 'دیروز', 'این', 'ماه', 'لطفا', 'ببینم', 'باز', 'رو', 'را'
      ]);
      return {
        intent: 'search_waybill',
        ref: sRef,
        query: sRef || sQ,
        timeFilter: sTime,
        raw: orig
      };
    }

    // 13) استعلام کالا (پیش‌فرض هوشمند)
    return {
      intent: 'stock_query',
      query: orig,
      includeArchived: /بایگانی|ارشیو/.test(t),
      raw: orig
    };
  }

  function findPhoneByName(state, rawName) {
    var q = normFa(rawName);
    if (!q || !state) return [];
    var out = [];
    var seen = Object.create(null);
    var toksQ = q.split(/\s+/).filter(Boolean);
    function push(name, phone, role) {
      var np = normalizeIranPhone(phone);
      if (!np) return;
      var k = normFa(name) + '|' + np.display;
      if (seen[k]) return;
      seen[k] = true;
      var nn = normFa(name);
      var score = nn === q ? 100 : (q.length >= 2 && nn.indexOf(q) !== -1 ? 75 : (q.indexOf(nn) !== -1 && nn.length >= 3 ? 55 : 0));
      if (!score) {
        var hits = toksQ.filter(function (tk) { return tk.length >= 2 && nn.indexOf(tk) !== -1; }).length;
        if (hits > 0 && (toksQ.length < 2 || hits >= toksQ.length)) score = hits * 35;
      }
      if (score > 0) out.push({ name: name, phone: np, role: role, score: score });
    }
    var book = state.book || {};
    Object.keys(book.customers || {}).forEach(function (n) { push(n, book.customers[n] && book.customers[n].phone, 'مشتری'); });
    Object.keys(book.colleagues || {}).forEach(function (n) { push(n, book.colleagues[n] && book.colleagues[n].phone, 'همکار'); });
    Object.keys(book.drivers || {}).forEach(function (n) { push(n, book.drivers[n] && book.drivers[n].phone, 'راننده'); });
    (state.waybills || []).forEach(function (w) {
      if (w && w.customer && w.phone) push(w.customer, w.phone, 'مشتری');
      if (w && w.driverName && w.driverPhone) push(w.driverName, w.driverPhone, 'راننده');
    });
    (state.drivers || []).forEach(function (d) {
      if (d && d.name && d.phone) push(d.name, d.phone, 'راننده');
    });
    out.sort(function (a, b) { return b.score - a.score; });
    return out;
  }

  function matchTimeFilter(dateIso, tf, todayIso) {
    if (!tf) return true;
    var d = String(dateIso || '');
    if (!todayIso) return true;
    if (tf === 'today') return d === todayIso;
    if (tf === 'yesterday') {
      var p = todayIso.split('-').map(Number);
      var dt = new Date(Date.UTC(p[0], p[1] - 1, p[2] - 1));
      var y = dt.getUTCFullYear() + '-' + String(dt.getUTCMonth() + 1).padStart(2, '0') + '-' + String(dt.getUTCDate()).padStart(2, '0');
      return d === y;
    }
    if (tf === 'month') return d.slice(0, 7) === todayIso.slice(0, 7);
    return true;
  }

  function searchWaybills(state, query, opts) {
    opts = opts || {};
    var q = normFa(query || '');
    var itemsById = Object.create(null);
    (state.items || []).forEach(function (i) { if (i && i.id) itemsById[i.id] = i; });
    var tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    var res = [];
    (state.waybills || []).forEach(function (w) {
      if (!w) return;
      if (!matchTimeFilter(w.date, opts.timeFilter, opts.todayIso)) return;
      if (!tokens.length) { res.push({ wb: w, score: 1 }); return; }
      var no = normFa(w.no || '');
      if (no === q || (opts.ref && no === normFa(opts.ref))) { res.push({ wb: w, score: 200 }); return; }
      if (no.replace(/^wb\-?/, '') === q.replace(/^wb\-?/, '') && q.length >= 1) { res.push({ wb: w, score: 185 }); return; }
      if (tokens.length === 1 && tokens[0].length < 2) return;
      var hay = [
        no, normFa(w.customer), normFa(w.city), normFa(w.colleague),
        normFa(w.driverName), normFa(w.driverInfo), normFa(w.phone), normFa(w.date)
      ];
      (w.items || []).forEach(function (l) {
        var it = itemsById[l.itemId] || {};
        hay.push(normFa(l.name || it.name || ''));
        hay.push(normFa(it.code || ''));
        hay.push(normSizeToken(l.size || it.size || ''));
      });
      var full = hay.join(' ');
      var hits = 0;
      for (var i = 0; i < tokens.length; i++) {
        var tk = /[*xX×]/.test(tokens[i]) ? normSizeToken(tokens[i]) : tokens[i];
        if (tk && full.indexOf(tk) !== -1) hits++;
      }
      if (hits > 0) {
        var score = (hits === tokens.length ? 100 : 40) + hits * 15 + (no.indexOf(q) !== -1 ? 40 : 0);
        res.push({ wb: w, score: score });
      }
    });
    res.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return String(b.wb.date || '').localeCompare(String(a.wb.date || ''));
    });
    return res.map(function (r) { return r.wb; });
  }

  function searchIncomings(state, query, opts) {
    opts = opts || {};
    var q = normFa(query || '');
    var itemsById = Object.create(null);
    (state.items || []).forEach(function (i) { if (i && i.id) itemsById[i.id] = i; });
    var tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    var res = [];
    (state.incomings || []).forEach(function (rec) {
      if (!rec) return;
      if (!matchTimeFilter(rec.date, opts.timeFilter, opts.todayIso)) return;
      if (!tokens.length) { res.push({ rec: rec, score: 1 }); return; }
      var no = normFa(rec.no || '');
      if (no === q || (opts.ref && no === normFa(opts.ref))) { res.push({ rec: rec, score: 200 }); return; }
      if (no.replace(/^in\-?/, '') === q.replace(/^in\-?/, '') && q.length >= 1) { res.push({ rec: rec, score: 185 }); return; }
      var hay = [
        no, normFa(rec.supplier), normFa(rec.company), normFa(rec.driverName),
        normFa(rec.note), normFa(rec.date)
      ];
      (rec.items || []).forEach(function (l) {
        var it = itemsById[l.itemId] || {};
        hay.push(normFa(l.name || it.name || ''));
        hay.push(normFa(l.code || it.code || ''));
        hay.push(normSizeToken(l.size || it.size || ''));
      });
      var full = hay.join(' ');
      var hits = 0;
      for (var i = 0; i < tokens.length; i++) {
        if (full.indexOf(tokens[i]) !== -1) hits++;
      }
      if (hits > 0) {
        var score = (hits === tokens.length ? 100 : 40) + hits * 15 + (no.indexOf(q) !== -1 ? 40 : 0);
        res.push({ rec: rec, score: score });
      }
    });
    res.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return String(b.rec.date || '').localeCompare(String(a.rec.date || ''));
    });
    return res.map(function (r) { return r.rec; });
  }

  function filterDailyItems(items, opts) {
    opts = opts || {};
    var from = (opts.from !== null && opts.from !== undefined && !isNaN(opts.from)) ? Number(opts.from) : null;
    var to = (opts.to !== null && opts.to !== undefined && !isNaN(opts.to)) ? Number(opts.to) : null;
    var brand = opts.brand || '';
    var size = opts.size ? normSizeToken(opts.size) : '';
    var grade = opts.grade ? normGradeValue(opts.grade) : '';
    return (items || []).filter(function (i) {
      if (!i || i.archived) return false;
      var st = Number(i.stockM2) || 0;
      if (st <= 0.0001) return false;
      if (brand) {
        var bk = (i.brand === 'امین' || i.brand === 'حافظ') ? i.brand : 'سایر';
        if (bk !== brand) return false;
      }
      if (size && normSizeToken(i.size || '') !== size) return false;
      if (grade && normGradeValue(i.grade || '') !== grade) return false;
      if (from !== null && st < from) return false;
      if (to !== null && st > to) return false;
      return true;
    });
  }

  function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }

  function buildItemShareText(items, opts) {
    opts = opts || {};
    var header = opts.header || 'انبار کاشی امین میبد';
    var dateLabel = opts.dateLabel || '';
    var fmt = opts.fmt || function (n) { return String(round2(n)); };
    var lines = [header];
    if (dateLabel) lines.push('تاریخ: ' + dateLabel);
    lines.push('استعلام موجودی:');
    lines.push('────────────────');
    (items || []).slice(0, 25).forEach(function (it) {
      var st = Number(it.stockM2) || 0;
      var rate = Number(it.m2PerCarton) || 0;
      var ctn = rate > 0 ? Math.floor((st + 1e-6) / rate) : 0;
      var gradeStr = it.grade ? (' · درجه ' + String(it.grade).replace(/^درجه\s*/, '')) : '';
      var sizeStr = it.size ? (' · ' + it.size) : '';
      lines.push('• ' + (it.name || it.code) + (it.code ? ' (کد ' + it.code + ')' : '') + sizeStr + gradeStr + ': ' + fmt(st) + ' متر' + (ctn > 0 ? (' (' + fmt(ctn, 0) + ' کارتن)') : ''));
    });
    if ((items || []).length > 25) lines.push('... و ' + fmt(items.length - 25, 0) + ' قلم دیگر');
    return lines.join('\n');
  }

  function buildDailyShareText(items, opts) {
    opts = opts || {};
    var header = opts.header || 'انبار کاشی امین میبد';
    var dateLabel = opts.dateLabel || '';
    var fmt = opts.fmt || function (n) { return String(round2(n)); };
    var list = items || [];
    var total = list.reduce(function (s, i) { return s + (Number(i.stockM2) || 0); }, 0);
    var lines = [header, 'گزارش موجودی روزانه' + (dateLabel ? ' — ' + dateLabel : '')];
    var fParts = [];
    if (opts.brand) fParts.push('شرکت: ' + opts.brand);
    if (opts.size) fParts.push('سایز: ' + opts.size);
    if (opts.grade) fParts.push('درجه: ' + opts.grade);
    if (opts.from !== null && opts.from !== undefined) fParts.push('از ' + fmt(opts.from, 0) + ' متر');
    if (opts.to !== null && opts.to !== undefined) fParts.push('تا ' + fmt(opts.to, 0) + ' متر');
    if (fParts.length) lines.push('فیلتر: ' + fParts.join(' | '));
    lines.push('────────────────');
    if (list.length <= 25) {
      list.forEach(function (i) {
        var g = i.grade ? (' · درجه ' + String(i.grade).replace(/^درجه\s*/, '')) : '';
        lines.push('• ' + (i.name || i.code) + ' (' + (i.size || '—') + g + '): ' + fmt(i.stockM2) + ' متر');
      });
    } else {
      var bySize = Object.create(null);
      list.forEach(function (i) {
        var s = i.size || 'نامشخص';
        bySize[s] = bySize[s] || { n: 0, m2: 0 };
        bySize[s].n++;
        bySize[s].m2 += Number(i.stockM2) || 0;
      });
      Object.keys(bySize).sort(function (a, b) {
        var area = function (x) { return normSizeToken(x).split('×').reduce(function (m, v) { return m * (parseFloat(v) || 1); }, 1); };
        return area(a) - area(b);
      }).forEach(function (s) {
        lines.push('• سایز ' + s + ': ' + fmt(bySize[s].n, 0) + ' قلم — ' + fmt(bySize[s].m2) + ' متر');
      });
    }
    lines.push('────────────────');
    lines.push('جمع کل: ' + fmt(list.length, 0) + ' قلم — ' + fmt(total) + ' متر مربع');
    if (opts.dayNote) lines.push('یادداشت: ' + opts.dayNote);
    return lines.join('\n');
  }

  function buildWaybillShareText(wb, items, opts) {
    opts = opts || {};
    var header = opts.header || 'انبار کاشی امین میبد';
    var dateLabel = opts.dateLabel || (wb && wb.date) || '';
    var fmt = opts.fmt || function (n) { return String(round2(n)); };
    var byId = Object.create(null);
    (items || []).forEach(function (i) { if (i && i.id) byId[i.id] = i; });
    var lines = [
      header,
      'حواله شماره ' + (wb.no || '—') + (dateLabel ? ' · ' + dateLabel : ''),
      'مشتری: ' + (wb.customer || '—') + (wb.city ? ' (' + wb.city + ')' : ''),
      '────────────────'
    ];
    var totC = 0, totM2 = 0, totRem = 0;
    (wb.items || []).forEach(function (l) {
      var it = byId[l.itemId] || {};
      var c = Number(l.cartons) || 0;
      var rate = Number(l.m2PerCarton || it.m2PerCarton) || 0;
      var m2 = (Number(l.m2) > 0 && !(Number(l.m2PerCarton) > 0)) ? Number(l.m2) : c * rate;
      var rem = Math.max(0, c - (Number(l.loaded) || 0));
      totC += c; totM2 += m2; totRem += rem;
      var g = it.grade ? (' درجه ' + String(it.grade).replace(/^درجه\s*/, '')) : '';
      lines.push('• ' + (l.name || it.name || it.code || 'کالا') + g + (it.size ? ' (' + it.size + ')' : '') + ': ' + fmt(c) + ' کارتن (' + fmt(m2) + ' متر)' + (rem > 0.001 ? ' — مانده ' + fmt(rem) : ' ✓'));
    });
    lines.push('────────────────');
    lines.push('جمع: ' + fmt(totC) + ' کارتن · ' + fmt(totM2) + ' متر مربع');
    lines.push(totRem > 0.001 ? ('مانده بارگیری: ' + fmt(totRem) + ' کارتن') : 'وضعیت: بارگیری کامل انجام شد');
    if (wb.driverName) lines.push('راننده: ' + wb.driverName + (wb.driverPhone ? ' (' + wb.driverPhone + ')' : ''));
    return lines.join('\n');
  }

  // ---- حفاظت حریم خصوصی قبل از ارسال متن به Gemini/Groq ----
  function redactPhones(rawText) {
    var map = Object.create(null);
    var idx = 0;
    var s = toEnDigits(String(rawText == null ? '' : rawText));
    var rxFull = /(?:\+?98|0098|0)(?:9\d{2}[\s\-]?\d{3}[\s\-]?\d{4}|[1-8]\d{1,2}[\s\-]?\d{3,4}[\s\-]?\d{4})/g;
    var out = s.replace(rxFull, function (match) {
      var token = '__PHONE_' + (++idx) + '__';
      map[token] = match.trim();
      return token;
    });
    // موبایل‌های ۱۰ رقمی بدون صفر ابتدایی (مثل 9131234567 یا 913-123-4567) بدون آسیب به شماره حواله
    var rxBareMobile = /(^|[^\d])((?:حواله|بارنامه|رسید|قبض|فاکتور|کد)\s+)?(9\d{2}[\s\-]?\d{3}[\s\-]?\d{4})(?!\d)/g;
    out = out.replace(rxBareMobile, function (_, prefix, docPrefix, num) {
      if (docPrefix) return prefix + docPrefix + num;
      var token = '__PHONE_' + (++idx) + '__';
      map[token] = num.trim();
      return prefix + token;
    });
    return { text: out, map: map };
  }

  function redactKnownEntities(rawText, state, opts) {
    opts = opts || {};
    var base = redactPhones(rawText);
    var out = base.text;
    var map = Object.assign(Object.create(null), base.map);
    var byoStrict = !!opts.strict;
    if (!state) return { text: out, map: map };

    function collectNonEmpty(arr) {
      var uniq = Object.create(null);
      (arr || []).forEach(function (v) {
        var s = toEnDigits(String(v == null ? '' : v)).trim();
        if (s.length >= 3) uniq[s] = true;
      });
      return Object.keys(uniq).sort(function (a, b) { return b.length - a.length; });
    }
    function escapeRx(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

    var book = state.book || {};
    var customers = collectNonEmpty(
      Object.keys(book.customers || {}).concat((state.waybills || []).map(function (w) { return w && w.customer; }))
    );
    var colleagues = collectNonEmpty(
      Object.keys(book.colleagues || {}).concat((state.waybills || []).map(function (w) { return w && w.colleague; }))
    );
    var drivers = collectNonEmpty(
      Object.keys(book.drivers || {})
        .concat((state.waybills || []).map(function (w) { return w && w.driverName; }))
        .concat((state.drivers || []).map(function (d) { return d && d.name; }))
    );
    var plates = collectNonEmpty(
      (state.drivers || []).map(function (d) { return d && d.plate; })
        .concat((state.waybills || []).map(function (w) { return w && w.driverInfo; }))
    );

    var pIdx = 0, dIdx = 0, plIdx = 0;
    customers.concat(colleagues).forEach(function (name) {
      var rx = new RegExp('(^|[\\s،,؛:])(' + escapeRx(name) + ')(?=$|[\\s،,؛.?!:])', 'g');
      out = out.replace(rx, function (_, pre) {
        var tok = '__PERSON_' + (++pIdx) + '__';
        map[tok] = name;
        return pre + tok;
      });
    });
    drivers.forEach(function (name) {
      var rx = new RegExp('(^|[\\s،,؛:])(' + escapeRx(name) + ')(?=$|[\\s،,؛.?!:])', 'g');
      out = out.replace(rx, function (_, pre) {
        var tok = '__DRIVER_' + (++dIdx) + '__';
        map[tok] = name;
        return pre + tok;
      });
    });
    plates.forEach(function (plate) {
      var rx = new RegExp('(^|[\\s،,؛:])(' + escapeRx(plate) + ')(?=$|[\\s،,؛.?!:])', 'g');
      out = out.replace(rx, function (_, pre) {
        var tok = '__PLATE_' + (++plIdx) + '__';
        map[tok] = plate;
        return pre + tok;
      });
    });
    if (byoStrict) {
      // در کلید شخصی، شماره موبایل/ثبت‌شده مشتریان هرگز بازگردانی نمی‌شود و نام‌ها جایگزین عمومی می‌شوند
      out = out.replace(/__(?:PERSON|DRIVER)_\d+__/g, '[مخفی]');
    }
    return { text: out, map: byoStrict ? Object.create(null) : map };
  }

  function restorePhones(val, map) {
    if (!map || typeof val !== 'string' || val.indexOf('__') === -1) return val;
    return val.replace(/__(?:PHONE|PERSON|DRIVER|PLATE)_\d+__/g, function (tok) {
      return Object.prototype.hasOwnProperty.call(map, tok) ? map[tok] : tok;
    });
  }

  function normalizeAiPlan(plan, rawText, phoneMap) {
    if (!plan || typeof plan !== 'object' || !plan.intent) return null;
    var intent = String(plan.intent);
    var rp = function (s) { return restorePhones(String(s == null ? '' : s).trim(), phoneMap); };
    var out = { intent: intent, raw: String(rawText || '') };

    function normLines(arr) {
      if (!Array.isArray(arr)) return [];
      var list = [];
      for (var i = 0; i < arr.length; i++) {
        var l = arr[i];
        if (!l || typeof l !== 'object') continue;
        var q = Number(l.qty);
        var qTxt = rp(l.query || l.name || l.code || '');
        if (!(q > 0) || !isFinite(q) || !qTxt) continue;
        var u = (l.unit === 'm2' || l.unit === 'sheet') ? l.unit : 'carton';
        list.push({ qty: q, unit: u, query: qTxt });
      }
      return list;
    }

    function normRcpt(r) {
      r = (r && typeof r === 'object') ? r : {};
      var pRaw = rp(r.phoneRaw || r.phone || '');
      var phone = pRaw ? normalizeIranPhone(pRaw) : null;
      if (!phone && phoneMap) {
        // اگر فقط یک شماره در پیام کاربر بوده و مدل آن را در recipient نگذاشته
        var keys = Object.keys(phoneMap);
        if (keys.length === 1) phone = normalizeIranPhone(phoneMap[keys[0]]);
      }
      var via = (r.via === 'whatsapp' || r.via === 'sms' || r.via === 'channel') ? r.via : '';
      return { phone: phone, name: rp(r.name || ''), toCustomer: Boolean(r.toCustomer), via: via };
    }

    if (intent === 'help' || intent === 'summary' || intent === 'wb_status' || intent === 'wb_submit' || intent === 'wb_clear' || intent === 'wb_exit') {
      return out;
    }
    if (intent === 'reply') {
      var msg = rp(plan.message || '');
      return msg ? Object.assign(out, { message: msg }) : null;
    }
    if (intent === 'stock_query') {
      out.query = rp(plan.query || rawText || '');
      out.includeArchived = Boolean(plan.includeArchived);
      return out;
    }
    if (intent === 'low_stock') {
      out.threshold = (plan.threshold != null && isFinite(Number(plan.threshold))) ? Number(plan.threshold) : null;
      return out;
    }
    if (intent === 'wb_fill') {
      var src = (plan.fields && typeof plan.fields === 'object') ? plan.fields : {};
      var f = {};
      ['no', 'customer', 'city', 'colleague', 'driverName', 'driverInfo', 'dateShamsi', 'time', 'reason'].forEach(function (k) {
        var v = rp(src[k] || '');
        if (v) f[k] = v;
      });
      ['phone', 'driverPhone'].forEach(function (k) {
        var v = rp(src[k] || '');
        if (v) {
          var np = normalizeIranPhone(v);
          f[k] = np ? np.display : v;
        }
      });
      if (f.dateShamsi) {
        var dm = toEnDigits(f.dateShamsi).match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
        if (dm) f.dateShamsi = dm[1] + '/' + String(dm[2]).padStart(2, '0') + '/' + String(dm[3]).padStart(2, '0');
      }
      if (src.isBreak === true) f.isBreak = true;
      out.openForm = true;
      out.fields = f;
      out.lines = normLines(plan.lines);
      out.wantSubmit = Boolean(plan.wantSubmit);
      return out;
    }
    if (intent === 'wb_add_line') {
      out.lines = normLines(plan.lines);
      return out.lines.length ? out : null;
    }
    if (intent === 'loading') {
      out.mode = plan.mode === 'open' ? 'open' : 'list';
      out.ref = toEnDigits(rp(plan.ref || ''));
      out.query = rp(plan.query || out.ref || '');
      out.lines = normLines(plan.lines);
      if ((out.ref || out.query || out.lines.length) && out.mode === 'list') out.mode = 'open';
      return out;
    }
    if (intent === 'search_waybill' || intent === 'search_incoming') {
      out.ref = toEnDigits(rp(plan.ref || ''));
      out.query = rp(plan.query || out.ref || '');
      out.timeFilter = (plan.timeFilter === 'today' || plan.timeFilter === 'yesterday' || plan.timeFilter === 'month') ? plan.timeFilter : '';
      if (plan.autoPrint === true) out.autoPrint = true;
      return out;
    }
    if (intent === 'daily_report') {
      out.action = (plan.action === 'print' || plan.action === 'channel' || plan.action === 'send') ? plan.action : 'view';
      out.from = (plan.from != null && isFinite(Number(plan.from))) ? Number(plan.from) : null;
      out.to = (plan.to != null && isFinite(Number(plan.to))) ? Number(plan.to) : null;
      out.size = plan.size ? normSizeToken(plan.size) : '';
      out.grade = plan.grade ? normGradeValue(plan.grade) : '';
      out.brand = (plan.brand === 'امین' || plan.brand === 'حافظ' || plan.brand === 'سایر') ? plan.brand : '';
      out.recipient = normRcpt(plan.recipient);
      return out;
    }
    if (intent === 'send_message') {
      out.target = plan.target === 'waybill' ? 'waybill' : 'item';
      out.ref = toEnDigits(rp(plan.ref || ''));
      out.query = rp(plan.query || out.ref || '');
      out.recipient = normRcpt(plan.recipient);
      return out;
    }
    return null;
  }

  return {
    toEnDigits: toEnDigits,
    normFa: normFa,
    fixTypos: fixTypos,
    wordsToNumbers: wordsToNumbers,
    normSizeToken: normSizeToken,
    normGradeValue: normGradeValue,
    extractSize: extractSize,
    extractGrade: extractGrade,
    extractBrand: extractBrand,
    extractPhone: extractPhone,
    normalizeIranPhone: normalizeIranPhone,
    extractItemLines: extractItemLines,
    extractWaybillFields: extractWaybillFields,
    extractRecipient: extractRecipient,
    extractRange: extractRange,
    findItems: findItems,
    findPhoneByName: findPhoneByName,
    searchWaybills: searchWaybills,
    searchIncomings: searchIncomings,
    filterDailyItems: filterDailyItems,
    buildItemShareText: buildItemShareText,
    buildDailyShareText: buildDailyShareText,
    buildWaybillShareText: buildWaybillShareText,
    redactPhones: redactPhones,
    redactKnownEntities: redactKnownEntities,
    restorePhones: restorePhones,
    normalizeAiPlan: normalizeAiPlan,
    parseCommand: parseCommand,
    computeDataQa: computeDataQa
  };
});
