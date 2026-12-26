/* دیکتهٔ ساکت و پیوستهٔ MOBO: تشخیص فرمان شروع/پایان و فیلدهای ورودی (v5.18.38) */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const A = require('../lib/assistant.js');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('شروع دیکته: حواله خروجی/ورودی جدید بیار فرم تازه می‌خواهد', () => {
  const out = A.parseCommand('حواله خروجی جدید بیار');
  assert.strictEqual(out.intent, 'wb_fill');
  assert.strictEqual(out.fresh, true);
  assert.deepStrictEqual(out.fields, {});
  assert.deepStrictEqual(out.lines, []);

  const inc = A.parseCommand('حواله ورودی جدید بیار');
  assert.strictEqual(inc.intent, 'inc_fill');
  assert.strictEqual(inc.fresh, true);

  const outFields = A.parseCommand('حواله خروجی جدید بیار شماره حواله 8850 مشتری رضایی شهر یزد');
  assert.strictEqual(outFields.intent, 'wb_fill');
  assert.strictEqual(outFields.fresh, true);
  assert.strictEqual(outFields.fields.no, '8850');
  assert.strictEqual(outFields.fields.customer, 'رضایی');
  assert.strictEqual(outFields.fields.city, 'یزد');

  const incFields = A.parseCommand('حواله ورودی جدید بیار شماره رسید 55 شرکت کاشی امین');
  assert.strictEqual(incFields.intent, 'inc_fill');
  assert.strictEqual(incFields.fields.no, '55');
  assert.strictEqual(incFields.fields.supplier, 'کاشی امین');

  // جستجوی ورودی قدیمی نباید به دیکته تبدیل شود
  assert.strictEqual(A.parseCommand('حواله ورودی کاشی امین').intent, 'search_incoming');
  assert.strictEqual(A.parseCommand('حواله رضایی').intent, 'search_waybill');
});

test('وسط دیکته: فیلدهای برچسب‌دار و ردیف کالا قسمت‌قسمت شناخته می‌شوند', () => {
  const ctxOut = { mode: 'waybill', dictation: true };
  assert.strictEqual(A.parseCommand('شماره حواله ۸۸۵۰', ctxOut).fields.no, '8850');
  assert.strictEqual(A.parseCommand('مشتری آقای رضایی', ctxOut).fields.customer, 'آقای رضایی');
  assert.strictEqual(A.parseCommand('شهر یزد', ctxOut).fields.city, 'یزد');
  assert.strictEqual(A.parseCommand('راننده حسن محمدی', ctxOut).fields.driverName, 'حسن محمدی');
  const line = A.parseCommand('20 کارتن آبادیس درجه 1', ctxOut);
  assert.strictEqual(line.intent, 'wb_add_line');
  assert.deepStrictEqual(line.lines[0], { qty: 20, unit: 'carton', query: 'ابادیس درجه 1' });

  const ctxInc = { mode: 'incoming', dictation: true };
  const incHead = A.parseCommand('شماره رسید 55 شرکت کاشی امین راننده حسن خاور توضیح بار سالم رسید', ctxInc);
  assert.strictEqual(incHead.intent, 'inc_fill');
  assert.strictEqual(incHead.fields.no, '55');
  assert.strictEqual(incHead.fields.supplier, 'کاشی امین');
  assert.strictEqual(incHead.fields.driver, 'حسن خاور');
  assert.strictEqual(incHead.fields.notes, 'بار سالم رسید');
  const incLine = A.parseCommand('10 کارتن کویر طوسی', ctxInc);
  assert.strictEqual(incLine.intent, 'inc_fill');
  assert.strictEqual(incLine.lines[0].qty, 10);
});

test('پایان دیکته: تمام شد و ثبت کن فقط خلاصه می‌دهند، هرگز ثبت خودکار نیست', () => {
  for (const mode of ['waybill', 'incoming']) {
    assert.strictEqual(A.parseCommand('تمام شد', { mode, dictation: true }).intent, 'dictation_finish');
    assert.strictEqual(A.parseCommand('ثبت کن', { mode, dictation: true }).intent, 'dictation_finish');
    assert.strictEqual(A.parseCommand('تمام شد', { mode, dictation: true }).kind, mode);
  }
  const a = read('assistant.js');
  // مسیر دیکته هیچ ثبت خودکاری ندارد؛ ثبت فقط از دکمه‌های تأیید خود کاربر است
  const dictationBlock = a.slice(a.indexOf('function startDictation_'), a.indexOf('function placementSuggestHtml_'));
  assert.doesNotMatch(dictationBlock, /saveWaybill|saveIncoming/);
  assert.match(a, /data-action="wb-confirm-save"/);
  assert.match(a, /data-action="inc-confirm-save"/);
});

test('شنیدن پیوسته: continuous و interim و بازگشایی خودکار جز خطای اجازه و توقف دستی', () => {
  const a = read('assistant.js');
  assert.match(a, /rec\.continuous = true/);
  assert.match(a, /rec\.interimResults = true/);
  assert.match(a, /rec\.onend = function/);
  assert.match(a, /if \(ctx\.micWanted\) scheduleMicRestart_\(\);/);
  assert.match(a, /err === 'not-allowed' \|\| err === 'service-not-allowed'/);
  assert.match(a, /Math\.min\(250 \* Math\.pow\(2, ctx\.micErrorCount - 1\), 2000\)/);
  assert.match(a, /id="aiMicStopBtn"[^>]*>■ توقف</);
  // باز کردن MOBO میکروفن را خودکار روشن می‌کند و سلام صوتی ندارد
  assert.match(a, /function open\(\) \{[\s\S]*?startListening_\(\);\s*\n  \}/);
  assert.doesNotMatch(a, /speak_\('سلام پارسا عزیزم/);
  // وسط شنیدن MOBO ساکت است
  assert.match(a, /if \(ctx\.micWanted\) return;/);
});
