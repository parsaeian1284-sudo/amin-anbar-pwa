/* جایگاه خروج هر ردیف حواله، مشخصات طرح و پوشش همه قسمت‌ها (v5.18.39) */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const A = require('../lib/assistant.js');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('موجودی هر جایگاه از cellStock و بدون آن از تقسیم موجودی کل', () => {
  assert.deepStrictEqual(
    A.itemLocationStocks({ stockM2: 30, location: 'A2 + BR3', cellStock: { A2: 10, BR3: 20 } }),
    [{ code: 'A2', m2: 10, inStock: true }, { code: 'BR3', m2: 20, inStock: true }]
  );
  assert.deepStrictEqual(
    A.itemLocationStocks({ stockM2: 10, location: 'A2 + BR3', cellStock: { A2: 10 } }),
    [{ code: 'A2', m2: 10, inStock: true }, { code: 'BR3', m2: 0, inStock: false }]
  );
  assert.deepStrictEqual(
    A.itemLocationStocks({ stockM2: 20, location: 'A2 + BR3' }).map((x) => x.m2),
    [10, 10]
  );
  assert.deepStrictEqual(A.itemLocationStocks({ stockM2: 20, location: 'سالن A' }), []);
});

test('انتخاب جایگاه با کد، فارسی و ترتیب؛ شماره مبهم انتخاب نمی‌شود', () => {
  const options = [{ code: 'A2' }, { code: 'BR3' }, { code: 'BL3' }];
  assert.strictEqual(A.parseLocationChoice('BR3', options), 'BR3');
  assert.strictEqual(A.parseLocationChoice('بی آر سه', options), 'BR3');
  assert.strictEqual(A.parseLocationChoice('از جایگاه ای ۲ کم کن', options), 'A2');
  assert.strictEqual(A.parseLocationChoice('دومی', options), 'BR3');
  assert.strictEqual(A.parseLocationChoice('سه', options), '');
});

test('مشخصات طرح: سایز، متراژ کارتن/پالت، پالت کامل و نقص‌ها', () => {
  const specs = A.itemSpecs({ size: '60×120', m2PerCarton: 1.44, cartonsPerPallet: 40, sheetsPerCarton: 2 }, 85);
  assert.strictEqual(specs.size, '60×120');
  assert.strictEqual(specs.m2PerPallet, 57.6);
  assert.strictEqual(specs.totalM2, 122.4);
  assert.strictEqual(specs.fullPallets, 2);
  assert.strictEqual(specs.remainderCartons, 5);
  assert.deepStrictEqual(specs.missing, []);
  assert.deepStrictEqual(A.itemSpecs({ m2PerCarton: 1.44 }, 2).missing, ['سایز', 'تعداد کارتن در پالت']);
});

test('سؤال جایگاه فقط بعد از تمام شد/ثبت است و ثبت خودکار وجود ندارد', () => {
  const a = read('assistant.js');
  const finish = a.slice(a.indexOf('function finishDictation_'), a.indexOf('function placementSuggestHtml_', a.indexOf('function finishDictation_')));
  assert.match(finish, /beginWbLocationAsk_/);
  assert.doesNotMatch(finish, /saveWaybill\(/);
  assert.match(a, /data-action="wb-pick-location"/);
  assert.match(a, /ctx\.wbLocationAsk/);
  const app = read('app.js');
  assert.match(app, /wb-item-location/);
  assert.match(app, /loaded: 0, location,/);
});

test('ناوبری بخش‌های فرعی و پاسخ محلی گزارش‌ها', () => {
  const nav = {
    'برو به داشبورد': 'inventory',
    'برو به افزودن کالای دستی': 'manualItem',
    'برو به ورود فایل Base': 'baseImport',
    'برو به راهنمای جایگاه': 'locationGuide',
    'برو به پشتیبان': 'backup',
    'برو به سلامت داده': 'health',
    'برو به فونت برنامه': 'font',
    'برو به قفل و امنیت': 'lock',
    'برو به اتصال ابری': 'cloud'
  };
  for (const [q, section] of Object.entries(nav)) {
    const cmd = A.parseCommand(q);
    assert.strictEqual(cmd.intent, 'navigate', q);
    assert.strictEqual(cmd.section, section, q);
  }
  const state = {
    items: [{ id: 'i1', name: 'آبادیس', size: '60×60', stockM2: 14.4, m2PerCarton: 1.44, cartonsPerPallet: 40, location: 'A2', cellStock: { A2: 14.4 } }],
    waybills: [{ no: '1', customer: 'رضایی', colleague: 'محمدی', date: '2026-12-26', items: [{ itemId: 'i1', cartons: 2, m2PerCarton: 1.44, valuePerM2: 1000 }] }],
    incomings: [{ no: '9', date: '2026-12-26', items: [{ cartons: 10, m2PerCarton: 1.44 }] }],
    cash: [{ date: '2026-12-26', type: 'in-other', amount: 100 }],
    payments: [{ customer: 'رضایی', amount: 1000 }],
    stockMovements: [{ name: 'آبادیس', at: '2026-12-26T10:00:00', deltaM2: -2.88, reason: 'حواله' }],
    pickIds: ['i1'],
    settings: { manager: 'پارسا', keeper1: 'الف', minStock: { '60×60': 10 } }
  };
  const qa = (q) => A.computeDataQa(state, A.parseCommand(q), '2026-12-26');
  assert.strictEqual(qa('گزارش ماهانه چقدره').lines[0].value, 1);
  assert.strictEqual(qa('شکستگی این ماه چقدره').lines[0].value, 0);
  assert.ok(qa('آخرین گردش موجودی چیه').lines[0].value.includes('-2.88'));
  assert.strictEqual(qa('سلامت داده چطوره').lines[2].value, 0);
  assert.strictEqual(qa('مشخصات سایزها چقدر موجودی داره').list[0].name, '60×60');
  assert.strictEqual(qa('طرح های انتخابی چقدره').lines[0].value, 1);
  assert.ok(qa('مغایرت چقدره').lines[0].value.includes('فایل'));
  assert.strictEqual(qa('خلاصه تنظیمات چیه').lines[0].value, 'پارسا');
  assert.ok(qa('دفتر حساب رضایی چقدره').title.includes('رضایی'));
  assert.ok(qa('کارتکس محمدی چقدره').title.includes('محمدی'));
});
