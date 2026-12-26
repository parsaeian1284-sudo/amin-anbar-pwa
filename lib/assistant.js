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
      val = val.trim()
        .replace(/^(?:(?:رو|را|بزن|بذار|بگذار|باشه|است|هست|بکن|کن|=|:|-|به)\s+)+/g, '')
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

  // استخراج کادرهای فرم حواله ورودی (دیکتهٔ قدم‌به‌قدم یا یک‌جا)
  var INC_FIELD_PATTERNS = [
    { key: 'driver',   labels: ['راننده و ماشین', 'نام راننده', 'راننده', 'مشخصات ماشین', 'ماشین', 'پلاک'] },
    { key: 'supplier', labels: ['شرکت تامین کننده', 'تامین کننده', 'شرکت', 'فروشنده', 'از شرکت'] },
    { key: 'notes',    labels: ['توضیحات', 'توضیح', 'یادداشت'] },
    { key: 'date',     labels: ['تاریخ ورود', 'تاریخ رسید', 'تاریخ'] },
    { key: 'no',       labels: ['شماره حواله ورودی', 'شماره رسید ورودی', 'شماره رسید', 'شماره فاکتور', 'حواله ورودی جدید', 'رسید ورودی جدید', 'شماره حواله', 'رسید شماره', 'شماره'] }
  ];

  function extractIncomingFields(rawText) {
    var clean = normFaKeepComma(rawText)
      .replace(/[،؛:]/g, ' ')
      .replace(/تأمین\s*کننده/g, 'تامین کننده')
      .replace(/حواله‌ی/g, 'حواله')
      .replace(/\s+/g, ' ')
      .trim();
    var allLabels = [];
    INC_FIELD_PATTERNS.forEach(function (fp) {
      fp.labels.forEach(function (lb) {
        allLabels.push({ key: fp.key, label: lb, rx: new RegExp('(?:^|\\s)' + escapeRegex(lb) + '(?=\\s|$)', 'g') });
      });
    });
    allLabels.sort(function (a, b) { return b.label.length - a.label.length; });
    var hits = [], occupied = [];
    function overlaps(s, e) {
      for (var i = 0; i < occupied.length; i++) if (s < occupied[i][1] && e > occupied[i][0]) return true;
      return false;
    }
    allLabels.forEach(function (item) {
      var m;
      item.rx.lastIndex = 0;
      while ((m = item.rx.exec(clean)) !== null) {
        var start = m.index + (m[0][0] === ' ' ? 1 : 0);
        var end = m.index + m[0].length;
        if (!overlaps(start, end)) { occupied.push([start, end]); hits.push({ key: item.key, start: start, end: end }); }
      }
    });
    hits.sort(function (a, b) { return a.start - b.start; });
    var fields = {}, fieldCount = 0;
    var itemStopRx = /\s+(?:\d+(?:\.\d+)?\s*(?:کارتن|متر(?:\s*مربع)?|مترمربع|متراژ|برگ|شیت)(?=\s|$)|(?:اضافه\s+کن|ثبت\s+کن|بزن|بذار|پر\s+کن|تمام\s+شد)(?=\s|$))/;
    for (var i = 0; i < hits.length; i++) {
      var h = hits[i];
      var nextStart = (i + 1 < hits.length) ? hits[i + 1].start : clean.length;
      var val = clean.slice(h.end, nextStart);
      var stopM = val.match(itemStopRx);
      if (stopM) val = val.slice(0, stopM.index);
      val = val.trim()
        .replace(/^(?:(?:رو|را|بزن|بذار|بگذار|باشه|است|هست|بکن|کن|=|:|-|به|از)\s+)+/g, '')
        .replace(/\s+(?:رو|را|بزن|بذار|بگذار|باشه|کن|پر|و|بیار|باز)$/g, '')
        .trim();
      if (!val) continue;
      if (h.key === 'no') {
        var noM = val.match(/^[A-Za-zآ-ی0-9\-_/]{1,24}/);
        if (noM && !/^(جدید|خالی|خروجی|ورودی|ثبت|پر|بزن|بساز|باز|بیار|میخوام|میخواهم)$/.test(noM[0])) {
          fields.no = noM[0]; fieldCount++;
        }
      } else if (h.key === 'date') {
        var dm = val.match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
        if (dm) { fields.dateShamsi = dm[1] + '/' + String(dm[2]).padStart(2, '0') + '/' + String(dm[3]).padStart(2, '0'); fieldCount++; }
      } else {
        fields[h.key] = val; fieldCount++;
      }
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

  // ===== بخش‌های اپ، جایگاه‌ها و پرسش‌های محلی همه قسمت‌ها =====
  var SECTIONS = [
    { key:'inventory', label:'موجودی', tab:'inventory', aliases:['موجودی','صفحه اصلی','خانه','انبار','داشبورد','داشبورد انبار'] },
    { key:'incoming', label:'حواله ورودی', tab:'inventory', focus:'inNo', aliases:['حواله ورودی','ورود کالا','خرید از شرکت','ثبت ورودی','رسید ورودی جدید'] },
    { key:'manualItem', label:'افزودن کالای دستی', tab:'inventory', focus:'mCode', aliases:['افزودن کالای دستی','کالای دستی','افزودن کالا','کالای جدید','طرح جدید'] },
    { key:'baseImport', label:'ورود فایل Base', tab:'inventory', focus:'excelFile', aliases:['ورود فایل base','فایل base','ورود بیس','فایل بیس','اکسل موجودی'] },
    { key:'locationGuide', label:'راهنمای جایگاه', tab:'inventory', focus:'locSearch', aliases:['راهنمای جایگاه','جایگاه کالا','پیدا کردن جایگاه'] },
    { key:'newwaybill', label:'حواله خروجی', tab:'newwaybill', aliases:['فرم حواله خروجی','حواله خروجی جدید','ثبت حواله خروجی'] },
    { key:'loading', label:'بارگیری', tab:'loading', aliases:['بارگیری','قسمت بارگیری','بخش بارگیری'] },
    { key:'waybills', label:'فهرست حواله‌ها', tab:'waybills', aliases:['فهرست حواله ها','لیست حواله ها','حواله های ثبت شده','فهرست','حواله ها'] },
    { key:'kardex', label:'کارتکس همکار', tab:'waybills', focus:'kardexColleague', aliases:['کارتکس همکار','کارتکس'] },
    { key:'daily', label:'گزارش روزانه', tab:'daily', aliases:['گزارش روزانه','گزارش موجودی روزانه','موجودی روزانه'] },
    { key:'more', label:'بیشتر', tab:'more', aliases:['بیشتر','ابزارها','ابزارهای بیشتر'] },
    { key:'ledger', label:'دفتر حساب مشتریان', action:'ledger', aliases:['دفتر حساب مشتریان','دفتر حساب','حساب مشتریان','بدهکارها','بدهکاری مشتریان'] },
    { key:'recon', label:'مغایرت با حسابداری', tab:'more', more:'recon', aliases:['مغایرت با حسابداری','مغایرت گیری','مغایرت'] },
    { key:'cash', label:'صندوق انبار', tab:'more', more:'cash', aliases:['صندوق انبار','صندوق'] },
    { key:'shift', label:'ساعت کار انباردارها', tab:'more', more:'shift', aliases:['ساعت کار انباردارها','ساعت کار','شیفت انباردارها','شیفت'] },
    { key:'book', label:'دفترچه تلفن و شماره‌ها', tab:'more', more:'book', aliases:['دفترچه تلفن','دفترچه شماره ها','شماره ها','مشتری ها','مشتریان','راننده ها','همکارها'] },
    { key:'import', label:'وارد کردن حواله از فایل', tab:'more', more:'import', aliases:['وارد کردن حواله از فایل','وارد کردن حواله','ایمپورت حواله','ورود حواله از فایل'] },
    { key:'pick', label:'موجودی طرح‌های انتخابی', tab:'more', more:'pick', aliases:['موجودی طرح های انتخابی','طرح های انتخابی','موجودی انتخابی'] },
    { key:'sizeref', label:'مشخصات سایزها', tab:'more', more:'sizeref', aliases:['مشخصات سایزها','مشخصات سایز','سایزها'] },
    { key:'monthly', label:'گزارش ماهانه', tab:'more', more:'monthly', aliases:['گزارش ماهانه','گزارش ماه'] },
    { key:'whmap', label:'نقشه و جایگاه‌های انبار', tab:'more', more:'whmap', aliases:['نقشه انبار','جایگاه های انبار','جایگاه ها','نقشه جایگاه','جایگاه'] },
    { key:'returns', label:'برگشتی مشتری', tab:'more', more:'returns', aliases:['برگشتی مشتری','برگشتی ها','برگشتی'] },
    { key:'breakage', label:'گزارش شکستگی', tab:'more', aliases:['گزارش شکستگی ماه','گزارش شکستگی','شکستگی ها'] },
    { key:'settings', label:'تنظیمات', tab:'settings', aliases:['تنظیمات','تنظیم'] },
    { key:'backup', label:'پشتیبان و داده', tab:'settings', focus:'backupStatus', aliases:['پشتیبان و داده','پشتیبان','بکاپ','بازیابی داده','بازیابی پشتیبان'] },
    { key:'health', label:'بررسی سلامت داده', tab:'settings', focus:'reviewCard', aliases:['سلامت داده','بررسی سلامت داده','بازبینی اطلاعات','خلاصه اطلاعات'] },
    { key:'font', label:'فونت برنامه و چاپ', tab:'settings', focus:'fontColorCard', aliases:['فونت برنامه','فونت چاپ','تنظیمات فونت','فونت'] },
    { key:'theme', label:'نمایش و تم برنامه', tab:'settings', focus:'themeBtn', aliases:['تم برنامه','حالت شب و روز','نمایش برنامه','ظاهر برنامه'] },
    { key:'lock', label:'قفل و امنیت', tab:'settings', focus:'lockAutoSel', aliases:['قفل و امنیت','قفل برنامه','قفل خودکار','رمز قفل','اثرانگشت'] },
    { key:'cloud', label:'اتصال ابری و همگام‌سازی', focus:'cloudPanel', aliases:['اتصال ابری','همگام سازی','همگام‌سازی','ابر','ورود مدیر','ارسال به ابر','دریافت از ابر'] },
    { key:'scanner', label:'اسکنر بارکد', action:'scanner', aliases:['اسکنر بارکد','اسکنر','بارکدخوان','بارکد خوان'] },
    { key:'movements', label:'گردش موجودی', action:'movements', aliases:['گردش موجودی','سابقه موجودی'] }
  ];
  function findSection_(t) {
    var best=null, bestLen=0;
    SECTIONS.forEach(function(sec){ sec.aliases.forEach(function(a){
      var aa=normFa(a);
      if ((t===aa || t.indexOf(aa)!==-1) && aa.length>bestLen) { best=sec; bestLen=aa.length; }
    });});
    return best;
  }
  function parseNavigation_(t, orig) {
    var sec=findSection_(t); if(!sec) return null;
    var exact=sec.aliases.some(function(a){return t===normFa(a);});
    var explicit=/(?:^|\s)(?:برو|بریم|باز\s+کن|بازش\s+کن|نشون\s+بده|نشان\s+بده|بیار|ببر|قسمت|بخش|صفحه|تب)(?:\s|$)/.test(t);
    if (!exact && !explicit) return null;
    if (sec.key==='loading' && /(?:حواله|مانده|کارتن|متر|برگ)/.test(t) && !/(?:قسمت|بخش)\s+بارگیری/.test(t)) return null;
    if (/چقدر|چند|کدوم|کدام|خالی|بدهکار|شماره\s+\S+\s+(?:چیه|چند|چقدر)/.test(t) && !explicit) return null;
    return { intent:'navigate', section:sec.key, label:sec.label, tab:sec.tab||'', more:sec.more||'', action:sec.action||'', focus:sec.focus||'', raw:orig };
  }

  var WH_ROWS=['A','BR','BL','CR','CL','D'];
  function parseLocationCells(loc) {
    var raw=toEnDigits(String(loc||'')).toUpperCase().split(/[\s+,،\/;|]+/).filter(Boolean), out=[];
    for(var i=0;i<raw.length;i++){
      var tok=raw[i].replace(/[-_]/g,'');
      if(/^(BR|BL|CR|CL|A|D)$/.test(tok)&&i+1<raw.length&&/^(10|[1-9])$/.test(raw[i+1])){out.push(tok+raw[i+1]);i++;}
      else if(/^(BR|BL|CR|CL|A|D)(10|[1-9])$/.test(tok)) out.push(tok);
    }
    return out.filter(function(x,i){return out.indexOf(x)===i;});
  }
  function cellParts_(code){var m=String(code).match(/^(BR|BL|CR|CL|A|D)(10|[1-9])$/);return m?{row:m[1],rowIdx:WH_ROWS.indexOf(m[1]),part:Number(m[2])}:null;}
  // موجودی هر جایگاه یک طرح، از روی location + cellStock (همان منطق syncCells در app.js، بدون تغییر داده)
  function itemLocationStocks(item) {
    if (!item) return [];
    var cells = parseLocationCells(item.location || item.place || '');
    if (!cells.length) return [];
    var total = Math.max(0, Number(item.stockM2) || 0);
    var raw = (item.cellStock && typeof item.cellStock === 'object') ? item.cellStock : {};
    var hasCellStock = cells.some(function (code) { return isFinite(Number(raw[code])); });
    var map = {};
    cells.forEach(function (code) {
      map[code] = hasCellStock ? Math.max(0, Number(raw[code]) || 0) : total / cells.length;
    });
    var sum = cells.reduce(function (s, code) { return s + map[code]; }, 0);
    var delta = total - sum;
    if (Math.abs(delta) > 0.0001) {
      if (delta > 0) map[cells[0]] += delta;
      else {
        var need = -delta;
        cells.slice().sort(function (a, b) { return map[b] - map[a]; }).forEach(function (code) {
          if (need <= 0.0001) return;
          var take = Math.min(need, map[code]);
          map[code] -= take;
          need -= take;
        });
      }
    }
    return cells.map(function (code) {
      var m2 = Math.round(Math.max(0, map[code]) * 10000) / 10000;
      return { code: code, m2: m2, inStock: m2 > 0.0001 };
    });
  }
  // انتخاب جایگاه از گفته/نوشتهٔ پارسا: «BR3»، «بی آر سه»، «از جایگاه ای ۲ کم کن»، «دومی»
  function parseLocationChoice(text, options) {
    var opts = (options || []).map(function (o) { return typeof o === 'string' ? o : o && o.code; }).filter(Boolean);
    if (!opts.length) return '';
    var t = wordsToNumbers(normFa(text || ''));
    var ordinals = ['اول', 'دوم', 'سوم', 'چهارم', 'پنجم', 'ششم', 'هفتم', 'هشتم', 'نهم', 'دهم'];
    for (var oi = 0; oi < ordinals.length && oi < opts.length; oi++) {
      if (new RegExp('(^|\\s)' + ordinals[oi] + '(ی|ین)?(\\s|$)').test(t)) return opts[oi];
    }
    var latin = toEnDigits(String(text || '')).toUpperCase().replace(/[-_]/g, ' ');
    var direct = latin.match(/\b(BR|BL|CR|CL|A|D)\s*(10|[1-9])\b/);
    if (direct && opts.indexOf(direct[1] + direct[2]) !== -1) return direct[1] + direct[2];
    var fa = ' ' + t.replace(/\s+/g, ' ') + ' ';
    var rowWords = [
      ['BR', /(?:بی\s*ار|بیار|بی\s*آر)/], ['BL', /(?:بی\s*ال|بیال)/],
      ['CR', /(?:سی\s*ار|سیار|سی\s*آر)/], ['CL', /(?:سی\s*ال|سیال)/],
      ['A', /(?:^|\s)(?:ای|آ)(?=\s*\d)/], ['D', /(?:^|\s)دی(?=\s*\d)/]
    ];
    for (var ri = 0; ri < rowWords.length; ri++) {
      var m = fa.match(new RegExp(rowWords[ri][1].source + '\\s*(10|[1-9])(?:\\s|$)'));
      if (m && opts.indexOf(rowWords[ri][0] + m[1]) !== -1) return rowWords[ri][0] + m[1];
    }
    // فقط ردیف یا فقط شماره، وقتی بین گزینه‌ها یکتا باشد
    var rowOnly = latin.match(/\b(BR|BL|CR|CL|A|D)\b/);
    if (rowOnly) {
      var byRow = opts.filter(function (c) { return cellParts_(c) && cellParts_(c).row === rowOnly[1]; });
      if (byRow.length === 1) return byRow[0];
    }
    var numOnly = t.match(/(?:^|\s)(10|[1-9])(?:\s|$)/);
    if (numOnly) {
      var byPart = opts.filter(function (c) { return cellParts_(c) && cellParts_(c).part === Number(numOnly[1]); });
      if (byPart.length === 1) return byPart[0];
    }
    return '';
  }
  // مشخصات طرح از دادهٔ موجودی: سایز، متراژ کارتن/پالت و حساب ردیف حواله
  function itemSpecs(item, cartons) {
    var it = item || {};
    var size = String(it.size || '').trim();
    var m2PerCarton = Number(it.m2PerCarton) || 0;
    var cartonsPerPallet = Number(it.cartonsPerPallet) || 0;
    var sheetsPerCarton = Number(it.sheetsPerCarton) || 0;
    var qty = Number(cartons) || 0;
    var missing = [];
    if (!size) missing.push('سایز');
    if (!(m2PerCarton > 0)) missing.push('متراژ هر کارتن');
    if (!(cartonsPerPallet > 0)) missing.push('تعداد کارتن در پالت');
    var fullPallets = cartonsPerPallet > 0 && qty > 0 ? Math.floor(qty / cartonsPerPallet) : 0;
    return {
      size: size,
      m2PerCarton: m2PerCarton,
      cartonsPerPallet: cartonsPerPallet,
      sheetsPerCarton: sheetsPerCarton,
      m2PerPallet: m2PerCarton > 0 && cartonsPerPallet > 0 ? Math.round(m2PerCarton * cartonsPerPallet * 10000) / 10000 : 0,
      cartons: qty,
      totalM2: m2PerCarton > 0 && qty > 0 ? Math.round(qty * m2PerCarton * 10000) / 10000 : 0,
      fullPallets: fullPallets,
      remainderCartons: cartonsPerPallet > 0 && qty > 0 ? Math.round((qty - fullPallets * cartonsPerPallet) * 10000) / 10000 : 0,
      missing: missing
    };
  }
  function brandKey_(it){
    var x=normFa([it&&it.brand,it&&it.description,it&&it.desc].join(' '));
    if(x.indexOf('امین')!==-1)return 'امین'; if(x.indexOf('حافظ')!==-1)return 'حافظ';
    return x.split(/\s+/).filter(Boolean)[0]||'';
  }
  function warehouseCells(state) {
    var map={};
    WH_ROWS.forEach(function(r){for(var k=1;k<=10;k++)map[r+k]={code:r+k,row:r,part:k,items:[],m2:0,empty:true};});
    var unplaced=[];
    ((state&&state.items)||[]).forEach(function(it){
      if(!it||it.archived)return;
      var cells=parseLocationCells(it.location||it.place||'');
      if(!cells.length){unplaced.push(it);return;}
      cells.forEach(function(code){
        var cell=map[code]; if(!cell)return;
        var m2=(it.cellStock&&isFinite(Number(it.cellStock[code])))?Number(it.cellStock[code]):(Number(it.stockM2)||0)/cells.length;
        cell.items.push(it); cell.m2+=Math.max(0,m2); cell.empty=false;
      });
    });
    var cells=Object.keys(map).map(function(k){return map[k];});
    return {cells:cells,empty:cells.filter(function(c){return c.empty;}),occupied:cells.filter(function(c){return !c.empty;}),unplaced:unplaced};
  }
  function suggestPlacement(state, item, limit) {
    var wh=warehouseCells(state), brand=brandKey_(item), size=normSizeToken(item&&item.size||'');
    var related=wh.occupied.filter(function(c){return c.items.some(function(it){return (brand&&brandKey_(it)===brand)||(size&&normSizeToken(it.size||'')===size);});});
    function dist(a,b){var x=cellParts_(a),y=cellParts_(b);return Math.abs(x.rowIdx-y.rowIdx)*2+Math.abs(x.part-y.part);}
    var pool=wh.empty.length?wh.empty:wh.cells.slice().sort(function(a,b){return a.m2-b.m2;}).slice(0,12);
    return pool.map(function(c){
      var score=100-c.part*4, reasons=[];
      if(c.empty)reasons.push('کاملاً خالی است'); else reasons.push('از کم‌بارترین جایگاه‌هاست ('+Math.round(c.m2)+' متر)');
      if(c.part<=3)reasons.push('به ورودی نزدیک است');
      var nearBrand=false,nearSize=false,nearest=99;
      related.forEach(function(r){nearest=Math.min(nearest,dist(c.code,r.code));
        r.items.forEach(function(it){if(dist(c.code,r.code)<=2&&brand&&brandKey_(it)===brand)nearBrand=true;if(dist(c.code,r.code)<=2&&size&&normSizeToken(it.size||'')===size)nearSize=true;});
      });
      if(nearBrand){score+=38;reasons.push('کنار کاشی‌های همان برند است');}
      if(nearSize){score+=28;reasons.push('کنار همان سایز است');}
      if(nearest<99)score+=Math.max(0,24-nearest*3);
      return {code:c.code,row:c.row,part:c.part,empty:c.empty,m2:Math.round(c.m2*100)/100,score:score,reasons:reasons};
    }).sort(function(a,b){return b.score-a.score||a.part-b.part;}).slice(0,limit||3);
  }
  function cleanPlacementQuery_(t) {
    return stripFaWords(t,['کاشی','سرامیک','کالا','رو','را','بذار','بگذار','بزار','جایگاه','تو','در','کجا','بذارم','بگذارم','بهترین','پیشنهاد','بده','برای','این','اون','لطفا','کن','ثبت','اماده','آماده']);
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

    if (qa === 'cashSummary') {
      var cashIn=0,cashOut=0,todayIn=0,todayOut=0,balance=0,lastCash=null;
      (state.cash||[]).forEach(function(c){
        var amt=Number(c&&c.amount)||0, isIn=/^in-/.test(String(c&&c.type||''));
        if(inPeriod_(c&&c.date,period,todayIso)){ if(isIn)cashIn+=amt;else cashOut+=amt; }
        if(c&&c.date===todayIso){ if(isIn)todayIn+=amt;else todayOut+=amt; }
        if(c&&String(c.date||'')<=todayIso)balance+=isIn?amt:-amt;
        if(c&&(!lastCash||String(c.date||'')>String(lastCash.date||'')))lastCash=c;
      });
      return {title:'صندوق انبار — '+pl,lines:[
        {label:'دریافت '+pl,value:cashIn,kind:'money'},{label:'پرداخت '+pl,value:cashOut,kind:'money'},
        {label:'خالص '+pl,value:cashIn-cashOut,kind:'money'},{label:'دریافت امروز',value:todayIn,kind:'money'},
        {label:'پرداخت امروز',value:todayOut,kind:'money'},{label:'موجودی صندوق تا امروز',value:balance,kind:'money'},
        {label:'آخرین تراکنش',value:lastCash?((lastCash.date||'')+' · '+(lastCash.note||lastCash.type||'')):'ثبت نشده',kind:'text'}
      ],note:'از داده‌های خود همین دستگاه'};
    }
    if (qa === 'loadingPending') {
      var pend=[];
      (state.waybills||[]).forEach(function(w){
        if(!w||w.kind==='return'||w.kind==='breakage')return;
        var rem=0,remM2=0;
        (w.items||[]).forEach(function(l){var r=Math.max(0,(Number(l.cartons)||0)-(Number(l.loaded)||0));rem+=r;remM2+=r*(Number(l.m2PerCarton)||0);});
        if(rem>0.001)pend.push({name:'حواله '+(w.no||'—')+' · '+(w.customer||'بی‌نام'),size:w.date||'',cartons:rem,m2:remM2,bills:1});
      });
      pend.sort(function(a,b){return String(a.size).localeCompare(String(b.size));});
      return {title:'بارگیری منتظر',lines:[
        {label:'حواله منتظر',value:pend.length,kind:'count'},
        {label:'کارتن مانده',value:pend.reduce(function(s,x){return s+x.cartons;},0),kind:'count'},
        {label:'متراژ مانده تقریبی',value:pend.reduce(function(s,x){return s+x.m2;},0),kind:'m2'}
      ],list:pend.slice(0,5),note:pend.length?'قدیمی‌ترین‌ها اول آمده‌اند':'همه بارگیری‌ها کامل شده‌اند'};
    }
    if (qa === 'receiptsSummary') {
      var recs=(state.incomings||[]).filter(function(r){return r&&inPeriod_(r.date,period,todayIso);});
      var latest=(state.incomings||[]).slice().sort(function(a,b){return String(b.date||'').localeCompare(String(a.date||''));})[0];
      return {title:'رسیدهای ورودی — '+pl,lines:[
        {label:'تعداد رسید '+pl,value:recs.length,kind:'count'},
        {label:'جمع کارتن '+pl,value:recs.reduce(function(s,r){return s+(r.items||[]).reduce(function(x,l){return x+(Number(l.cartons)||0);},0);},0),kind:'count'},
        {label:'آخرین رسید',value:latest?((latest.no||'بدون شماره')+' · '+(latest.supplier||'—')+' · '+(latest.date||'')):'ثبت نشده',kind:'text'}
      ],note:''};
    }
    if (qa === 'returnsSummary') {
      var rets=(state.returns||[]).filter(function(r){return r&&inPeriod_(r.date,period,todayIso);});
      var retDocs=(state.waybills||[]).filter(function(w){return w&&w.kind==='return'&&inPeriod_(w.date,period,todayIso);});
      return {title:'برگشتی مشتری — '+pl,lines:[
        {label:'ثبت برگشتی',value:rets.length+retDocs.length,kind:'count'},
        {label:'کارتن برگشتی',value:rets.reduce(function(s,r){return s+(Number(r.cartons)||0);},0)+retDocs.reduce(function(s,w){return s+(w.items||[]).reduce(function(x,l){return x+(Number(l.cartons)||0);},0);},0),kind:'count'}
      ],note:''};
    }
    if (qa === 'shiftsToday') {
      var sh=(state.shifts||[]).filter(function(x){return x&&x.date===todayIso;});
      return {title:'ساعت کار امروز',lines:sh.length?sh.map(function(x){return {label:x.keeper||'انباردار',value:(x.tin||'—')+' تا '+(x.tout||'—')+' · بارگیری '+(Number(x.loads)||0),kind:'text'};}):[{label:'امروز',value:'شیفتی ثبت نشده است',kind:'text'}],note:''};
    }
    if (qa === 'ledgerSummary') {
      var sales=0,paid=0,customers={};
      (state.waybills||[]).forEach(function(w){
        if(!w||w.kind==='breakage')return;
        var val=(w.items||[]).reduce(function(s,l){return s+lineValue_(l);},0);
        if(w.kind==='return')sales-=val;else{sales+=val;if(w.customer)customers[normFa(w.customer)]=1;}
      });
      (state.payments||[]).forEach(function(p){paid+=Number(p&&p.amount)||0;});
      return {title:'دفتر حساب مشتریان',lines:[
        {label:'مشتری دارای حواله',value:Object.keys(customers).length,kind:'count'},
        {label:'جمع فروش ثبت‌شده',value:sales,kind:'money'},{label:'جمع دریافتی',value:paid,kind:'money'},
        {label:'مانده تقریبی',value:sales-paid,kind:'money'}
      ],note:'برای بدهی هر مشتری بگو: دفتر حساب رضایی'};
    }
    if (qa === 'bookSummary') {
      var book=state.book||{};
      return {title:'دفترچه تلفن',lines:[
        {label:'مشتری',value:Object.keys(book.customers||{}).length,kind:'count'},
        {label:'راننده',value:Object.keys(book.drivers||{}).length,kind:'count'},
        {label:'همکار',value:Object.keys(book.colleagues||{}).length,kind:'count'}
      ],note:'شماره فقط وقتی نام شخص را بگویی نشان داده می‌شود'};
    }
    if (qa === 'inventoryCount') {
      var act=(state.items||[]).filter(function(i){return i&&!i.archived;});
      var wh=warehouseCells(state);
      return {title:'خلاصه موجودی و جایگاه',lines:[
        {label:'قلم کالا',value:act.length,kind:'count'},
        {label:'کالای دارای موجودی',value:act.filter(function(i){return (Number(i.stockM2)||0)>0.0001;}).length,kind:'count'},
        {label:'جمع متراژ',value:act.reduce(function(s,i){return s+(Number(i.stockM2)||0);},0),kind:'m2'},
        {label:'جایگاه خالی',value:wh.empty.length,kind:'count'},
        {label:'کالای بدون جایگاه معتبر',value:wh.unplaced.length,kind:'count'}
      ],note:''};
    }
    if (qa === 'monthlySummary') {
      var ms = periodSales_(state, 'month', todayIso);
      var inBills = 0, inCartons = 0, inM2 = 0;
      (state.incomings || []).forEach(function (r) {
        if (!r || !inPeriod_(r.date, 'month', todayIso)) return;
        inBills++;
        (r.items || []).forEach(function (l) { inCartons += Number(l && l.cartons) || 0; inM2 += lineM2_(l); });
      });
      var cashNet = 0;
      (state.cash || []).forEach(function (c) {
        if (!c || !inPeriod_(c.date, 'month', todayIso)) return;
        cashNet += (/^in-/.test(String(c.type || '')) ? 1 : -1) * (Number(c.amount) || 0);
      });
      return { title: 'گزارش ماهانه — خلاصه محلی', lines: [
        { label: 'حواله خروجی این ماه', value: ms.bills, kind: 'count' },
        { label: 'خروجی این ماه', value: ms.cartons, kind: 'count', note: ms.m2 + ' متر' },
        { label: 'رسید ورودی این ماه', value: inBills, kind: 'count' },
        { label: 'ورودی این ماه', value: inCartons, kind: 'count', note: inM2 + ' متر' },
        { label: 'برگشتی این ماه', value: ms.retM2, kind: 'm2' },
        { label: 'خالص صندوق این ماه', value: cashNet, kind: 'money' }
      ], note: 'برای گزارش چاپی بگو: برو به گزارش ماهانه' };
    }
    if (qa === 'breakageSummary') {
      var brBills = 0, brCartons = 0, brM2 = 0;
      (state.waybills || []).forEach(function (w) {
        if (!w || w.kind !== 'breakage' || !inPeriod_(w.date, period, todayIso)) return;
        brBills++;
        (w.items || []).forEach(function (l) { brCartons += Number(l && l.cartons) || 0; brM2 += lineM2_(l); });
      });
      return { title: 'گزارش شکستگی — ' + pl, lines: [
        { label: 'سند شکستگی', value: brBills, kind: 'count' },
        { label: 'کارتن شکسته', value: brCartons, kind: 'count' },
        { label: 'متراژ شکسته', value: brM2, kind: 'm2' }
      ], note: 'برای چاپ بگو: برو به گزارش شکستگی' };
    }
    if (qa === 'movementsSummary') {
      var moves = (state.stockMovements || []).slice(0, 5);
      return { title: 'آخرین گردش موجودی', lines: moves.length ? moves.map(function (m) {
        return { label: (m.name || m.code || 'کالا') + ' · ' + String(m.at || '').slice(0, 10), value: (Number(m.deltaM2) > 0 ? '+' : '') + (Number(m.deltaM2) || 0) + ' متر · ' + (m.reason || m.type || ''), kind: 'text' };
      }) : [{ label: 'گردش موجودی', value: 'هنوز حرکتی ثبت نشده است', kind: 'text' }], note: 'برای فهرست کامل بگو: برو به گردش موجودی' };
    }
    if (qa === 'dataHealthSummary') {
      var activeItems = (state.items || []).filter(function (i) { return i && !i.archived; });
      var noLoc = 0, noSpecs = 0, noStock = 0, cellMismatch = 0;
      activeItems.forEach(function (i) {
        var locs = itemLocationStocks(i);
        if (!locs.length) noLoc++;
        if (itemSpecs(i, 0).missing.length) noSpecs++;
        if (!((Number(i.stockM2) || 0) > 0.0001)) noStock++;
        if (locs.length) {
          var sum = locs.reduce(function (s, x) { return s + x.m2; }, 0);
          if (Math.abs(sum - (Number(i.stockM2) || 0)) > 0.01) cellMismatch++;
        }
      });
      var whHealth = warehouseCells(state);
      return { title: 'سلامت داده و مشخصات طرح‌ها', lines: [
        { label: 'قلم فعال', value: activeItems.length, kind: 'count' },
        { label: 'بدون جایگاه معتبر', value: noLoc, kind: 'count' },
        { label: 'مشخصات ناقص (سایز/متراژ کارتن/پالت)', value: noSpecs, kind: 'count' },
        { label: 'بدون موجودی', value: noStock, kind: 'count' },
        { label: 'ناهماهنگی جمع جایگاه‌ها با موجودی کل', value: cellMismatch, kind: 'count' },
        { label: 'جایگاه کاملاً خالی', value: whHealth.empty.length, kind: 'count' }
      ], note: 'بررسی کامل و پشتیبان در تنظیمات است؛ بگو: برو به سلامت داده' };
    }
    if (qa === 'sizeSpecsSummary') {
      var bySize = Object.create(null);
      (state.items || []).forEach(function (i) {
        if (!i || i.archived) return;
        var size = String(i.size || 'بدون سایز').trim() || 'بدون سایز';
        if (!bySize[size]) bySize[size] = { name: size, size: '', cartons: 0, m2: 0, bills: 0 };
        bySize[size].bills++;
        bySize[size].m2 += Number(i.stockM2) || 0;
        if (Number(i.m2PerCarton) > 0) bySize[size].cartons += (Number(i.stockM2) || 0) / Number(i.m2PerCarton);
      });
      var sizeList = Object.keys(bySize).map(function (k) { return bySize[k]; }).sort(function (a, b) { return b.m2 - a.m2; }).slice(0, 8);
      return { title: 'مشخصات و موجودی سایزها', list: sizeList, note: 'برای مشخصات هر طرح نام یا کدش را بگو؛ برای چاپ بگو: برو به مشخصات سایزها' };
    }
    if (qa === 'pickSummary') {
      var pickIds = Array.isArray(state.pickIds) ? state.pickIds : [];
      var picked = (state.items || []).filter(function (i) { return i && pickIds.indexOf(i.id) !== -1; });
      return { title: 'موجودی طرح‌های انتخابی', lines: [
        { label: 'طرح انتخاب‌شده', value: picked.length, kind: 'count' },
        { label: 'جمع متراژ انتخابی', value: picked.reduce(function (s, i) { return s + (Number(i.stockM2) || 0); }, 0), kind: 'm2' }
      ], note: picked.length ? 'برای نمایش و چاپ بگو: برو به طرح‌های انتخابی' : 'هنوز طرحی انتخاب نشده؛ بگو: برو به طرح‌های انتخابی' };
    }
    if (qa === 'reconSummary') {
      return { title: 'مغایرت با حسابداری', lines: [
        { label: 'وضعیت', value: 'برای مغایرت‌گیری باید فایل اکسل یا CSV حسابداری انتخاب شود', kind: 'text' }
      ], note: 'بگو: برو به مغایرت تا فایل را انتخاب کنی؛ MOBO بدون فایل عددی حدس نمی‌زند' };
    }
    if (qa === 'settingsSummary') {
      var settings = state.settings || {};
      return { title: 'خلاصه تنظیمات انبار', lines: [
        { label: 'مسئول انبار', value: settings.manager || settings.preparer || 'ثبت نشده', kind: 'text' },
        { label: 'انباردارها', value: [settings.keeper1, settings.keeper2].filter(Boolean).join('، ') || 'ثبت نشده', kind: 'text' },
        { label: 'حداقل موجودی سایزها', value: Object.keys(settings.minStock || {}).length + ' سایز تنظیم شده', kind: 'text' },
        { label: 'ارسال خودکار به کانال', value: settings.webhookUrl ? 'تنظیم شده' : 'تنظیم نشده', kind: 'text' }
      ], note: 'برای تغییر بگو: برو به تنظیمات' };
    }
    if (qa === 'ledgerCustomer' || qa === 'colleagueSummary') {
      var query = normFa(cmd.query || '');
      var bills2 = 0, cartons2 = 0, m22 = 0, value2 = 0, paid2 = 0, foundName = '';
      (state.waybills || []).forEach(function (w) {
        if (!w || w.kind === 'breakage') return;
        var person = qa === 'ledgerCustomer' ? w.customer : w.colleague;
        if (!person || normFa(person).indexOf(query) === -1) return;
        foundName = person;
        var sign = w.kind === 'return' ? -1 : 1;
        if (sign > 0) bills2++;
        (w.items || []).forEach(function (l) {
          cartons2 += sign * (Number(l && l.cartons) || 0);
          m22 += sign * lineM2_(l);
          value2 += sign * lineValue_(l);
        });
      });
      if (qa === 'ledgerCustomer') {
        (state.payments || []).forEach(function (p) {
          if (p && p.customer && normFa(p.customer).indexOf(query) !== -1) paid2 += Number(p.amount) || 0;
        });
      }
      return { title: (qa === 'ledgerCustomer' ? 'دفتر حساب ' : 'کارتکس همکار ') + (foundName || cmd.query || ''), lines: foundName ? [
        { label: 'حواله خروجی', value: bills2, kind: 'count' },
        { label: 'جمع کارتن', value: cartons2, kind: 'count' },
        { label: 'جمع متراژ', value: m22, kind: 'm2' },
        { label: 'ارزش تقریبی', value: value2, kind: 'money' }
      ].concat(qa === 'ledgerCustomer' ? [
        { label: 'دریافتی ثبت‌شده', value: paid2, kind: 'money' },
        { label: 'مانده تقریبی', value: value2 - paid2, kind: 'money' }
      ] : []) : [{ label: 'نتیجه', value: 'حواله‌ای برای این نام پیدا نشد', kind: 'text' }], note: '' };
    }
    return { title: '', lines: [], note: 'پرسش شناخته نشد' };
  }

  function parseCommand(rawText, ctx) {
    ctx = ctx || {};
    var orig = String(rawText || '').trim();
    if (!orig) return { intent: 'empty', raw: '' };

    var t = wordsToNumbers(fixTypos(normFa(orig)));
    var inWbMode = ctx.mode === 'waybill';
    var inIncMode = ctx.mode === 'incoming';
    var inDictation = Boolean(ctx.dictation) || inWbMode || inIncMode;

    // 1) راهنما
    if (/^(?:راهنما|کمک|help|\?|چیکار\s+میکنی|چه\s+کارهایی|دستورها|مثال)/.test(t)) {
      return { intent: 'help', raw: orig };
    }

    // 2) بستن / لغو حالت حواله یا پاک کردن فرم
    if (/(?:پاک\s+کردن\s+فرم|فرم\s+(?:حواله\s+)?(?:رو\s+)?پاک\s+کن|حواله\s+جدید\s+خالی|خالی\s+کردن\s+فرم)/.test(t)) {
      return { intent: 'wb_clear', raw: orig };
    }
    if (inDictation && /^(?:لغو|خروج|انصراف|پایان|بسه)$/.test(t)) {
      return { intent: 'wb_exit', raw: orig };
    }
    // پایان دیکته: فقط خلاصه/تأیید کوتاه؛ ثبت نهایی همیشه با خود کاربر است
    if (inDictation && /^(?:تمام\s+شد|تموم\s+شد|تمام|تمومه|خلاصه\s+کن|بررسی\s+کن|همین\s+بود|دیگه\s+همین)$/.test(t)) {
      return { intent: 'dictation_finish', kind: inIncMode ? 'incoming' : 'waybill', raw: orig };
    }
    // شروع صریح دیکتهٔ حوالهٔ تازه: کل فرم جلوی چشم می‌آید و قسمت‌قسمت پر می‌شود
    var outStart = /(?:حواله\s+خروجی\s+جدید|حواله\s+جدید\s+خروجی|حواله\s+خروجی\s+(?:رو\s+|را\s+)?(?:بیار|باز\s+کن|پر\s+کن)|فرم\s+حواله\s+خروجی\s+(?:رو\s+)?(?:بیار|باز\s+کن)|حواله\s+جدید\s+(?:رو\s+)?بیار)/.test(t);
    var incStart = /(?:(?:حواله|رسید)\s+ورودی\s+جدید|ورودی\s+جدید|(?:حواله|رسید)\s+ورودی\s+(?:رو\s+|را\s+)?(?:بیار|باز\s+کن|پر\s+کن)|فرم\s+(?:حواله\s+)?ورودی\s+(?:رو\s+)?(?:بیار|باز\s+کن))/.test(t);
    if (incStart && !outStart) {
      return {
        intent: 'inc_fill', openForm: true, fresh: true,
        fields: extractIncomingFields(orig).fields,
        lines: extractItemLines(orig).lines,
        raw: orig
      };
    }
    if (outStart) {
      return {
        intent: 'wb_fill', openForm: true, fresh: true,
        fields: extractWaybillFields(orig).fields,
        lines: extractItemLines(orig).lines,
        wantSubmit: false,
        raw: orig
      };
    }
    if (/(?:کادرهای?\s+خالی|فیلدهای?\s+خالی|وضعیت\s+فرم(?:\s+حواله)?|چی\s+کم\s+داره|چی\s+پر\s+شده)/.test(t)) {
      return { intent: 'wb_status', raw: orig };
    }

    // 3) ثبت حواله خروجی (همیشه با تأیید یک‌لمسی؛ وسط دیکته «ثبت کن» هم فقط خلاصه می‌دهد)
    if (inDictation && /^(?:ثبت|ثبت\s+کن|ثبتش\s+کن|تایید|تایید\s+کن|ذخیره|ذخیره\s+کن)$/.test(t)) {
      return { intent: 'dictation_finish', kind: inIncMode ? 'incoming' : 'waybill', raw: orig };
    }
    if (
      /^(?:ثبت|ثبت\s+کن|ثبتش\s+کن|بزن\s+ثبت|ثبت\s+حواله|حواله\s+(?:رو\s+|را\s+)?ثبت\s+کن|ذخیره\s+حواله|تایید\s+و\s+ثبت|تایید\s+حواله|حواله\s+رو\s+بزن)$/.test(t) ||
      (inWbMode && /^(?:ثبت|تایید|ذخیره|ذخیره\s+کن|تمومه\s+ثبت\s+کن|بزن)$/.test(t))
    ) {
      return { intent: 'wb_submit', raw: orig };
    }

    // 4) خلاصه امروز / وضعیت انبار
    if (/^(?:خلاصه|خلاصه\s+امروز|خلاصه\s+انبار|وضعیت\s+(?:امروز|انبار)|کار\s+امروز|امار\s+(?:امروز|انبار)|آمار)/.test(t) && !/تنظیمات|ماهانه|شکستگی|صندوق|دفتر|سایزها|انتخابی/.test(t)) {
      return { intent: 'summary', raw: orig };
    }

    // 5) کم‌موجودها
    if (/(?:کم\s*موجود|کمبود|کالاهای\s+کم|موجودی\s+کم|رو\s+به\s+اتمام|زیر\s+حد\s+مجاز)/.test(t)) {
      var lowRng = extractRange(t);
      return { intent: 'low_stock', threshold: lowRng.to, raw: orig };
    }


    // جایگاه‌ها: خالی‌ها، پیشنهاد و آماده‌کردن (ثبت فقط با تأیید در رابط)
    if (/(?:جایگاه|قسمت|ردیف).*(?:خالی)|(?:کجاها|کجا).*(?:خالی)|خالی\s*ها\s*(?:کدوم|کدام|چیا)/.test(t)) {
      return { intent:'location_empty', raw:orig };
    }
    var placeCodeMatch=t.toUpperCase().match(/\b(BR|BL|CR|CL|A|D)\s*-?\s*(10|[1-9])\b/);
    if (placeCodeMatch && /(?:بذار|بگذار|بزار|جایگاه|ثبت|کن|اماده|آماده)/.test(t)) {
      var pq=cleanPlacementQuery_(t.replace(placeCodeMatch[0].toLowerCase(),' '));
      return { intent:'placement_prepare', code:placeCodeMatch[1]+placeCodeMatch[2], query:pq, raw:orig };
    }
    if (/(?:کجا\s+(?:بذارم|بگذارم|بزارم)|بهترین\s+جایگاه|جایگاه\s+پیشنهاد|پیشنهاد\s+جایگاه|کدوم\s+جایگاه|کدام\s+جایگاه)/.test(t)) {
      return { intent:'placement_suggest', query:cleanPlacementQuery_(t), raw:orig };
    }
    // شماره شخص فقط با درخواست صریح نام
    var phoneAsk=t.match(/^(?:شماره|تلفن|موبایل|تماس)\s+(?:مشتری\s+|راننده\s+|همکار\s+)?(.+?)(?:\s+(?:چیه|چیست|چند است|چنده|رو بده|را بده|بده|بگو))?$/);
    if (phoneAsk && !inDictation && !/^شماره\s+(?:حواله|رسید|فاکتور)/.test(t) && !/دفترچه|چند\s+شماره/.test(t) && !/(?:حواله|رسید|فاکتور|ها)$/.test(t)) {
      var phoneName=stripFaWords(phoneAsk[1],['چیه','چیست','چند','است','رو','را','بده','بگو','لطفا']);
      if(phoneName) return { intent:'phone_lookup', query:phoneName, raw:orig };
    }
    // پرسش‌های محلی همه بخش‌ها
    if (/صندوق/.test(t)&&/(?:چقدر|چند|موجودی|امروز|دریافت|پرداخت|مانده|خلاصه|وضعیت)/.test(t)) return {intent:'dataQa',qa:'cashSummary',period:parsePeriod_(t,'today'),raw:orig};
    if (/(?:چند|چقدر).*(?:منتظر\s+بارگیری|بارگیری\s+مانده)|بارگیری\s+مانده\s+(?:چقدر|چند)/.test(t)) return {intent:'dataQa',qa:'loadingPending',period:'',raw:orig};
    if (/(?:اخرین\s+رسید|رسید.*(?:امروز|این\s+ماه).*(?:چند|چقدر)|چند\s+رسید)/.test(t)) return {intent:'dataQa',qa:'receiptsSummary',period:parsePeriod_(t,'today'),raw:orig};
    if (/برگشتی/.test(t)&&/(?:چقدر|چند|امروز|این\s+ماه|خلاصه)/.test(t)) return {intent:'dataQa',qa:'returnsSummary',period:parsePeriod_(t,'today'),raw:orig};
    if (/(?:ساعت\s+کار|شیفت).*(?:امروز|چند|چطور|کی|چه\s+کسی)/.test(t)) return {intent:'dataQa',qa:'shiftsToday',period:'today',raw:orig};
    if ((/(?:دفتر\s+حساب\s+(?:مشتریان|کل)|بدهکاری|بدهی\s+مشتریان|مانده\s+حساب\s+(?:مشتریان|کل))/.test(t)||/^دفتر\s+حساب\s+(?:چقدر|چند|خلاصه|وضعیت|مانده)/.test(t))&&/(?:چقدر|چند|خلاصه|وضعیت|جمع|مانده)/.test(t)) return {intent:'dataQa',qa:'ledgerSummary',period:'',raw:orig};
    if (/دفترچه/.test(t)&&/(?:چند|تعداد|خلاصه)/.test(t)) return {intent:'dataQa',qa:'bookSummary',period:'',raw:orig};
    if (/(?:چند\s+قلم|تعداد\s+کالا|چند\s+کالا)/.test(t)) return {intent:'dataQa',qa:'inventoryCount',period:'',raw:orig};
    if (!inDictation && /گزارش\s+ماهانه/.test(t)&&/(?:چقدر|چند|خلاصه|وضعیت|امار|آمار)/.test(t)) return {intent:'dataQa',qa:'monthlySummary',period:'month',raw:orig};
    if (!inDictation && /شکستگی/.test(t)&&/(?:چقدر|چند|خلاصه|وضعیت|این\s+ماه|امروز)/.test(t)) return {intent:'dataQa',qa:'breakageSummary',period:parsePeriod_(t,'month'),raw:orig};
    if (!inDictation && /(?:گردش\s+موجودی|سابقه\s+موجودی)/.test(t)&&/(?:اخرین|آخرین|چند|خلاصه|چی|چه)/.test(t)) return {intent:'dataQa',qa:'movementsSummary',period:'',raw:orig};
    if (!inDictation && !/(?:^|\s)(?:برو|بریم|باز\s+کن|نشون\s+بده|نشان\s+بده|بیار)(?:\s|$)/.test(t) && /(?:سلامت\s+داده|مشخصات\s+ناقص|کالاهای\s+بدون\s+جایگاه|بدون\s+جایگاه\s+چند)/.test(t)) return {intent:'dataQa',qa:'dataHealthSummary',period:'',raw:orig};
    if (!inDictation && /(?:مشخصات\s+سایزها|سایزها)/.test(t)&&/(?:چقدر|چند|خلاصه|موجودی|وضعیت)/.test(t)) return {intent:'dataQa',qa:'sizeSpecsSummary',period:'',raw:orig};
    if (!inDictation && /(?:طرح\s+های\s+انتخابی|موجودی\s+انتخابی)/.test(t)&&/(?:چقدر|چند|خلاصه|جمع)/.test(t)) return {intent:'dataQa',qa:'pickSummary',period:'',raw:orig};
    if (!inDictation && /مغایرت/.test(t)&&/(?:چقدر|چند|خلاصه|وضعیت|نتیجه)/.test(t)) return {intent:'dataQa',qa:'reconSummary',period:'',raw:orig};
    if (!inDictation && /تنظیمات/.test(t)&&/(?:خلاصه|وضعیت|چی|چه|مسئول|انباردار)/.test(t)) return {intent:'dataQa',qa:'settingsSummary',period:'',raw:orig};
    var ledgerPerson=!inDictation&&t.match(/^(?:دفتر\s+حساب|حساب|بدهی|مانده\s+حساب)\s+(.+?)(?:\s+(?:چقدره|چقدر|چنده|چند|خلاصه))?$/);
    if (ledgerPerson && !/مشتریان|کل|جمع/.test(ledgerPerson[1])) return {intent:'dataQa',qa:'ledgerCustomer',query:stripFaWords(ledgerPerson[1],['چقدره','چقدر','چنده','چند','خلاصه','است']),period:'',raw:orig};
    var colleaguePerson=!inDictation&&t.match(/^کارتکس\s+(?:همکار\s+)?(.+?)(?:\s+(?:چقدره|چقدر|چنده|چند|خلاصه))?$/);
    if (colleaguePerson && colleaguePerson[1] && !/^(?:همکار)$/.test(colleaguePerson[1])) return {intent:'dataQa',qa:'colleagueSummary',query:stripFaWords(colleaguePerson[1],['چقدره','چقدر','چنده','چند','خلاصه','است']),period:'',raw:orig};
    var navCmd=parseNavigation_(t,orig);
    if(navCmd) return navCmd;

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

    if (inIncMode) {
      var incFields = extractIncomingFields(orig);
      if (incFields.count > 0 || extractedLines.lines.length > 0) {
        return {
          intent: 'inc_fill', openForm: true, fresh: false,
          fields: incFields.fields, lines: extractedLines.lines, raw: orig
        };
      }
    }

    if (explicitlyNewWb || (extractedFields.count > 0 && !isSearchHint)) {
      // مراقب باشیم «حواله 101» خالی اشتباهاً به wb_fill نرود (در WB_FIELD_PATTERNS فقط «شماره حواله» و «حواله جدید» داریم)
      return {
        intent: 'wb_fill',
        openForm: true,
        fresh: /حواله\s+جدید|حواله\s+خروجی\s+جدید/.test(t),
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
    function push(name, phone, role) {
      var np = normalizeIranPhone(phone);
      if (!np) return;
      var k = normFa(name) + '|' + np.display;
      if (seen[k]) return;
      seen[k] = true;
      var nn = normFa(name);
      var score = nn === q ? 100 : (nn.indexOf(q) !== -1 ? 75 : (q.indexOf(nn) !== -1 && nn.length >= 3 ? 55 : 0));
      if (!score) {
        var toks = q.split(/\s+/).filter(Boolean);
        var hits = toks.filter(function (tk) { return tk.length >= 2 && nn.indexOf(tk) !== -1; }).length;
        if (hits) score = hits * 35;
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
        if (full.indexOf(tokens[i]) !== -1) hits++;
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
    var rx = /(?:\+?98|0098|0)(?:9\d{2}[\s\-]?\d{3}[\s\-]?\d{4}|[1-8]\d{1,2}[\s\-]?\d{3,4}[\s\-]?\d{4})/g;
    var out = s.replace(rx, function (match) {
      var token = '__PHONE_' + (++idx) + '__';
      map[token] = match.trim();
      return token;
    });
    return { text: out, map: map };
  }

  function restorePhones(val, map) {
    if (!map || typeof val !== 'string' || val.indexOf('__PHONE_') === -1) return val;
    return val.replace(/__PHONE_\d+__/g, function (tok) {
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
    extractIncomingFields: extractIncomingFields,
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
    restorePhones: restorePhones,
    normalizeAiPlan: normalizeAiPlan,
    parseCommand: parseCommand,
    computeDataQa: computeDataQa,
    sections: SECTIONS,
    parseLocationCells: parseLocationCells,
    itemLocationStocks: itemLocationStocks,
    parseLocationChoice: parseLocationChoice,
    itemSpecs: itemSpecs,
    warehouseCells: warehouseCells,
    suggestPlacement: suggestPlacement
  };
});
