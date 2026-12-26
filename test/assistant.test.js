/* ============================================================
   تست‌های واحد موتور دستیار هوشمند آفلاین — انبار امین
   اجرا: node --test test/assistant.test.js
   ============================================================ */
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const A = require(path.join(__dirname, '..', 'lib', 'assistant.js'));

const ITEMS = [
  { id: '1', code: 'AM1', name: 'آبادیس', size: '60×60', grade: '1', brand: 'امین', stockM2: 144, m2PerCarton: 1.44, location: 'A1' },
  { id: '2', code: 'AM1', name: 'آبادیس', size: '60×60', grade: '2', brand: 'امین', stockM2: 36, m2PerCarton: 1.44, location: 'A2' },
  { id: '3', code: 'KV9', name: 'کویر طوسی', size: '60×120', grade: '1', brand: 'حافظ', stockM2: 288, m2PerCarton: 1.44, location: 'BR3' },
  { id: '4', code: 'PR4', name: 'پرشین طلایی', size: '80×80', grade: 'ممتاز', brand: 'امین', stockM2: 12.8, m2PerCarton: 1.28, archived: true }
];

const STATE = {
  items: ITEMS,
  waybills: [
    {
      id: 'w1', no: 'WB-101', customer: 'آقای رضایی', phone: '09131112233', city: 'یزد',
      colleague: 'کریمی', driverName: 'حسینی', date: '2026-12-08',
      items: [{ itemId: '1', name: 'آبادیس', cartons: 10, loaded: 4, m2PerCarton: 1.44 }]
    },
    {
      id: 'w2', no: '8850', customer: 'شرکت سرامیک سازان', city: 'تهران',
      date: '2026-12-07',
      items: [{ itemId: '3', name: 'کویر طوسی', cartons: 5, loaded: 5, m2PerCarton: 1.44 }]
    }
  ],
  incomings: [
    {
      id: 'in1', no: 'IN-55', supplier: 'کاشی امین میبد', date: '2026-12-08',
      items: [{ itemId: '1', name: 'آبادیس', cartons: 50, m2: 72, m2PerCarton: 1.44 }]
    }
  ],
  book: {
    customers: { 'علی محمدی': { phone: '09123456789' } },
    colleagues: { 'پخش کریمی': { phone: '+98 913 555 6677' } },
    drivers: {}
  }
};

test('wordsToNumbers: اعداد گفتاری فارسی را در بافت عددی تبدیل می‌کند و کلمات معمولی را خراب نمی‌کند', () => {
  assert.strictEqual(A.wordsToNumbers('درجه یک'), 'درجه 1');
  assert.strictEqual(A.wordsToNumbers('بیست و پنج کارتن'), '25 کارتن');
  assert.strictEqual(A.wordsToNumbers('صد و پنجاه متر'), '150 متر');
  assert.strictEqual(A.wordsToNumbers('دو و نیم متر'), '2.5 متر');
  assert.strictEqual(A.wordsToNumbers('شصت در صد و بیست'), '60 در 120');
  assert.strictEqual(A.wordsToNumbers('نه ممنون'), 'نه ممنون');
});

test('findItems: تشخیص دقیق طرح + درجه (گفتاری و عددی) و تحمل غلط تایپی', () => {
  const r1 = A.findItems(ITEMS, 'طرح ابادیس درجه یک چفدر هست');
  assert.strictEqual(r1.matches.length, 1);
  assert.strictEqual(r1.matches[0].item.id, '1');

  const r2 = A.findItems(ITEMS, 'آبادیس گرید ۲');
  assert.strictEqual(r2.matches.length, 1);
  assert.strictEqual(r2.matches[0].item.id, '2');

  // بدون ذکر درجه هر دو برمی‌گردند
  const rBoth = A.findItems(ITEMS, 'موجودی آبادیس');
  assert.strictEqual(rBoth.matches.length, 2);

  // غلط املایی سبک (فاصله ویرایش ۱)
  const rFuzzy = A.findItems(ITEMS, 'کویر توسى');
  assert.strictEqual(rFuzzy.matches[0].item.id, '3');

  // جستجو بر اساس سایز گفتاری
  const rSize = A.findItems(ITEMS, 'سایز 60 در 120 چیا داریم');
  assert.strictEqual(rSize.matches.length, 1);
  assert.strictEqual(rSize.matches[0].item.id, '3');

  // بایگانی فقط وقتی کالای فعال نیست یا کاربر بخواهد برمی‌گردد
  const rArch = A.findItems(ITEMS, 'پرشین طلایی');
  assert.strictEqual(rArch.usedArchived, true);
  assert.strictEqual(rArch.matches[0].item.id, '4');
});

test('parseCommand + extractWaybillFields: پر کردن یک‌جا و چندمرحله‌ای فرم حواله خروجی', () => {
  const full = A.parseCommand('حواله جدید 9910 مشتری علی رضایی شهر یزد تلفن ۰۹۱۳۱۲۳۴۵۶۷ همکار کریمی راننده حسن ماشین خاور ۵۴ع۱۲۳ 20 کارتن آبادیس درجه 1');
  assert.strictEqual(full.intent, 'wb_fill');
  assert.strictEqual(full.fields.no, '9910');
  assert.strictEqual(full.fields.customer, 'علی رضایی');
  assert.strictEqual(full.fields.city, 'یزد');
  assert.strictEqual(full.fields.phone, '09131234567');
  assert.strictEqual(full.fields.colleague, 'کریمی');
  assert.strictEqual(full.fields.driverName, 'حسن');
  assert.ok(full.fields.driverInfo.includes('خاور'));
  assert.strictEqual(full.lines.length, 1);
  assert.deepStrictEqual(full.lines[0], { qty: 20, unit: 'carton', query: 'ابادیس درجه 1' });

  // تک‌به‌تک
  const stepNo = A.parseCommand('شماره حواله ۸۸۵۱', { mode: 'waybill' });
  assert.strictEqual(stepNo.intent, 'wb_fill');
  assert.strictEqual(stepNo.fields.no, '8851');

  const stepLine = A.parseCommand('10 کارتن آبادیس درجه 1 و 50 متر کویر طوسی', { mode: 'waybill' });
  assert.strictEqual(stepLine.intent, 'wb_add_line');
  assert.strictEqual(stepLine.lines.length, 2);
  assert.strictEqual(stepLine.lines[0].unit, 'carton');
  assert.strictEqual(stepLine.lines[1].unit, 'm2');

  // وسط دیکته «ثبت کن» و «تمام شد» فقط خلاصه می‌دهند؛ ثبت نهایی با خود کاربر است
  const stepSubmit = A.parseCommand('ثبت کن', { mode: 'waybill' });
  assert.strictEqual(stepSubmit.intent, 'dictation_finish');
  assert.strictEqual(A.parseCommand('تمام شد', { mode: 'waybill' }).intent, 'dictation_finish');
});

test('parseCommand: بارگیری (لیست، باز کردن و پیش‌پر کردن تعداد با غلط تایپی)', () => {
  const list = A.parseCommand('بارکیری مانده');
  assert.strictEqual(list.intent, 'loading');
  assert.strictEqual(list.mode, 'list');

  const open = A.parseCommand('بارگیری حواله 101 بیار');
  assert.strictEqual(open.intent, 'loading');
  assert.strictEqual(open.mode, 'open');
  assert.strictEqual(open.ref, '101');

  const prefill = A.parseCommand('حواله 101 رو 3 کارتن آبادیس بارگیری کن');
  assert.strictEqual(prefill.intent, 'loading');
  assert.strictEqual(prefill.ref, '101');
  assert.strictEqual(prefill.lines.length, 1);
  assert.strictEqual(prefill.lines[0].qty, 3);
});

test('parseCommand + search: جستجوی حواله‌های خروجی و ورودی (با شماره، نام، کالا و تاریخ)', () => {
  const cmdOut = A.parseCommand('سرج حواله خرکجی رضایی');
  assert.strictEqual(cmdOut.intent, 'search_waybill');
  const outHits = A.searchWaybills(STATE, cmdOut.query);
  assert.strictEqual(outHits.length, 1);
  assert.strictEqual(outHits[0].no, 'WB-101');

  // جستجو بدون پیشوند WB-
  assert.strictEqual(A.searchWaybills(STATE, '101')[0].id, 'w1');
  // جستجو با نام کالای داخل حواله
  assert.strictEqual(A.searchWaybills(STATE, 'کویر')[0].id, 'w2');

  const cmdIn = A.parseCommand('حواله وردی کاشی امین');
  assert.strictEqual(cmdIn.intent, 'search_incoming');
  const inHits = A.searchIncomings(STATE, cmdIn.query);
  assert.strictEqual(inHits.length, 1);
  assert.strictEqual(inHits[0].no, 'IN-55');
  assert.strictEqual(A.searchIncomings(STATE, '55')[0].id, 'in1');

  // فیلتر امروز
  const todayWbs = A.searchWaybills(STATE, '', { timeFilter: 'today', todayIso: '2026-12-08' });
  assert.strictEqual(todayWbs.length, 1);
  assert.strictEqual(todayWbs[0].id, 'w1');
});

test('parseCommand: گزارش روزانه (فیلتر، چاپ، کانال تلگرام و ارسال به شماره مشتری)', () => {
  const p = A.parseCommand('گزارش روزانه بالای 50 شرکت امین چاپ کن');
  assert.strictEqual(p.intent, 'daily_report');
  assert.strictEqual(p.action, 'print');
  assert.strictEqual(p.from, 50);
  assert.strictEqual(p.brand, 'امین');

  const ch = A.parseCommand('گزارش روزانه بفرس کانال تلگرام');
  assert.strictEqual(ch.intent, 'daily_report');
  assert.strictEqual(ch.action, 'channel');

  const send = A.parseCommand('گزارش موجودی 20 تا 200 بفرس به 09139876543 واتساپ');
  assert.strictEqual(send.intent, 'daily_report');
  assert.strictEqual(send.action, 'send');
  assert.strictEqual(send.from, 20);
  assert.strictEqual(send.to, 200);
  assert.strictEqual(send.recipient.phone.wa, '989139876543');
  assert.strictEqual(send.recipient.via, 'whatsapp');

  const filtered = A.filterDailyItems(ITEMS, { from: 50, brand: 'امین' });
  assert.strictEqual(filtered.length, 1);
  assert.strictEqual(filtered[0].id, '1');
});

test('parseCommand: ارسال حواله و استعلام کالا برای مشتری + normalizeIranPhone و findPhoneByName', () => {
  const sWb = A.parseCommand('حواله 101 بفرس برای مشتری');
  assert.strictEqual(sWb.intent, 'send_message');
  assert.strictEqual(sWb.target, 'waybill');
  assert.strictEqual(sWb.ref, '101');
  assert.strictEqual(sWb.recipient.toCustomer, true);

  const sItem = A.parseCommand('موجودی آبادیس درجه 1 بفرست برای علی محمدی');
  assert.strictEqual(sItem.intent, 'send_message');
  assert.strictEqual(sItem.target, 'item');
  assert.strictEqual(sItem.recipient.name, 'علی محمدی');

  assert.deepStrictEqual(A.normalizeIranPhone('۰۹۱۳-۵۵۵-۶۶۷۷'), {
    display: '09135556677', sms: '09135556677', wa: '989135556677'
  });
  assert.deepStrictEqual(A.normalizeIranPhone('+989123456789'), {
    display: '09123456789', sms: '09123456789', wa: '989123456789'
  });
  assert.strictEqual(A.normalizeIranPhone('123'), null);

  const contacts = A.findPhoneByName(STATE, 'محمدی');
  assert.strictEqual(contacts.length, 1);
  assert.strictEqual(contacts[0].phone.display, '09123456789');

  const wbText = A.buildWaybillShareText(STATE.waybills[0], ITEMS);
  assert.ok(wbText.includes('WB-101') && wbText.includes('آقای رضایی') && wbText.includes('آبادیس'));
  const dailyText = A.buildDailyShareText(A.filterDailyItems(ITEMS, {}), {});
  assert.ok(dailyText.includes('گزارش موجودی روزانه') && dailyText.includes('جمع کل'));
});
