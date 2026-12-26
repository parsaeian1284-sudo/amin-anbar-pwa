/* جایگاه خروج ردیف حواله + مشخصات طرح + پوشش همه قسمت‌ها (v5.18.39) */
const test = require('node:test');
const assert = require('node:assert');
const { seed, bootPage, stopSoon } = require('./harness');
test.after(stopSoon);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function locationSeed() {
  const s = seed();
  s.waybills = [];
  s.items = [
    {
      id: 'i1', code: 'AM1', name: 'آبادیس', size: '60×120', grade: '1', brand: 'امین',
      stockM2: 43.2, m2PerCarton: 1.44, cartonsPerPallet: 40, sheetsPerCarton: 2,
      valuePerM2: 250000, location: 'A2 + BR3', cellStock: { A2: 14.4, BR3: 28.8 }
    },
    {
      id: 'i2', code: 'AM2', name: 'مهتاب', size: '60×60', grade: '1', brand: 'امین',
      stockM2: 14.4, m2PerCarton: 1.44, cartonsPerPallet: 20, sheetsPerCarton: 4,
      valuePerM2: 200000, location: 'A3', cellStock: { A3: 14.4 }
    },
    {
      id: 'i3', code: 'KV9', name: 'کویر', size: '', grade: '1', brand: 'حافظ',
      stockM2: 14.4, m2PerCarton: 1.44, cartonsPerPallet: 0,
      valuePerM2: 150000, location: ''
    }
  ];
  s.settings = { preparer: 'پارسا', manager: 'پارسا', keeper1: 'انباردار', minStock: {} };
  return s;
}

function installMic(window) {
  window.localStorage.setItem('amin_mobo_speak_v1', '0');
  window.__recs = [];
  window.SpeechRecognition = class {
    constructor() { window.__recs.push(this); }
    start() { this.started = true; if (this.onstart) this.onstart(); }
    stop() { this.stopped = true; }
    abort() { this.aborted = true; }
  };
  window.speechSynthesis = { getVoices: () => [], cancel() {}, resume() {}, addEventListener() {}, speak() {} };
  window.SpeechSynthesisUtterance = function (text) { this.text = text; };
  window.Audio = class {
    addEventListener() {}
    removeAttribute() {}
    pause() {}
    async play() {}
  };
  window.print = () => {};
}

function say(window, text) {
  const rec = window.__recs[window.__recs.length - 1];
  assert.ok(rec && rec.onresult, 'تشخیص گفتار فعال نیست');
  const result = [{ transcript: text }];
  result.isFinal = true;
  rec.onresult({ resultIndex: 0, results: [result] });
}

function filledRow(doc) {
  return Array.from(doc.querySelectorAll('#wbItems .item-row')).find((r) =>
    (r.querySelector('.wb-item-select') || {}).value);
}

test('چندجایگاهی: وسط دیکته سؤال نیست، بعد از تمام شد جواب صوتی در فرم و خلاصه می‌نشیند', async () => {
  const { window, errors } = await bootPage(locationSeed(), { beforeParse: installMic });
  const doc = window.document;
  window.AminAssistant.open();
  say(window, 'حواله خروجی جدید بیار');
  say(window, 'شماره حواله 9901');
  say(window, 'مشتری رضایی');
  say(window, '10 کارتن آبادیس');
  assert.strictEqual(doc.querySelectorAll('#aiMsgs button[data-action="wb-pick-location"]').length, 0,
    'وسط دیکته نباید سؤال جایگاه بپرسد');
  assert.strictEqual(window.AminAssistant.getMicState().locationAsk, 0);
  const row = filledRow(doc);
  assert.ok(row.textContent.includes('60×120'), 'سایز طرح در فرم دیده نشد');
  assert.ok(row.textContent.includes('40'), 'کارتن در پالت در فرم دیده نشد');

  say(window, 'تمام شد');
  assert.strictEqual(window.AminAssistant.getMicState().locationAsk, 1);
  assert.strictEqual(window.eval('state.waybills.length'), 0, 'نباید خودکار ثبت شود');
  const choices = doc.querySelectorAll('#aiMsgs button[data-action="wb-pick-location"]');
  assert.strictEqual(choices.length, 2);
  assert.ok(doc.getElementById('aiMsgs').textContent.includes('از کدام جایگاه کم شود'));
  assert.strictEqual(doc.querySelectorAll('#aiMsgs button[data-action="wb-confirm-save"]').length, 0,
    'قبل از انتخاب جایگاه دکمه ثبت نباید باشد');

  await sleep(30); // صدا خاموش است؛ میکروفن برای جواب دوباره باز می‌شود
  assert.strictEqual(window.AminAssistant.getMicState().wanted, true, 'میکروفن جواب جایگاه باز نشد');
  say(window, 'بی آر سه');
  assert.strictEqual(window.AminAssistant.getMicState().locationAsk, 0);
  assert.strictEqual(filledRow(doc).querySelector('.wb-item-location').value, 'BR3');
  const msgs = doc.getElementById('aiMsgs').textContent;
  assert.ok(msgs.includes('BR3') && msgs.includes('جایگاه خروج'), 'جایگاه در خلاصه دیده نشد');
  assert.ok(msgs.includes('60×120') && msgs.includes('40'), 'مشخصات طرح در خلاصه دیده نشد');
  assert.strictEqual(window.eval('state.waybills.length'), 0, 'انتخاب جایگاه نباید ثبت خودکار کند');

  const saveBtns = doc.querySelectorAll('#aiMsgs button[data-action="wb-confirm-save"]');
  saveBtns[saveBtns.length - 1].click();
  assert.strictEqual(window.eval('state.waybills.length'), 1);
  assert.strictEqual(window.eval('state.waybills[0].items[0].location'), 'BR3');
  assert.ok(Math.abs(window.eval('state.items[0].stockM2') - 28.8) < 0.001);
  assert.ok(Math.abs(window.eval('state.items[0].cellStock.A2') - 14.4) < 0.001, 'از A2 نباید کم شود');
  assert.ok(Math.abs(window.eval('state.items[0].cellStock.BR3') - 14.4) < 0.001, 'فقط از BR3 باید کم شود');
  assert.deepStrictEqual(errors.filter((e) => !/HTMLMediaElement/.test(e)), []);
});

test('تک‌جایگاهی خودکار می‌نشیند و طرح بدون جایگاه/مشخصات ناقص در خلاصه هشدار می‌گیرد', async () => {
  const { window } = await bootPage(locationSeed(), { beforeParse: installMic });
  const doc = window.document;
  window.AminAssistant.open();
  say(window, 'حواله خروجی جدید بیار');
  say(window, 'شماره حواله 9902');
  say(window, 'مشتری رضایی');
  say(window, '5 کارتن مهتاب');
  say(window, '2 کارتن کویر');
  say(window, 'تمام شد');
  assert.strictEqual(window.AminAssistant.getMicState().locationAsk, 0, 'تک‌جایگاهی نباید سؤال بپرسد');
  const rows = Array.from(doc.querySelectorAll('#wbItems .item-row'))
    .filter((r) => (r.querySelector('.wb-item-select') || {}).value);
  assert.strictEqual(rows[0].querySelector('.wb-item-location').value, 'A3');
  const msgs = doc.getElementById('aiMsgs').textContent;
  assert.ok(msgs.includes('A3'), 'جایگاه خودکار در خلاصه نیست');
  assert.ok(msgs.includes('ناقص است') && msgs.includes('کارتن در پالت ثبت نشده'), 'هشدار مشخصات ناقص نیست');
  assert.ok(msgs.includes('جایگاه معتبر'), 'هشدار نبود جایگاه نیست');
  assert.strictEqual(window.eval('state.waybills.length'), 0);
});

test('جواب دکمه‌ای و حذف حواله: موجودی به همان جایگاه برمی‌گردد', async () => {
  const { window } = await bootPage(locationSeed(), { beforeParse: installMic });
  const doc = window.document;
  window.AminAssistant.open();
  say(window, 'حواله خروجی جدید بیار');
  say(window, 'شماره حواله 9903');
  say(window, 'مشتری رضایی');
  say(window, '5 کارتن آبادیس');
  say(window, 'تمام شد');
  const btn = doc.querySelector('#aiMsgs button[data-action="wb-pick-location"][data-code="A2"]');
  assert.ok(btn, 'دکمه جایگاه A2 نیست');
  btn.click();
  assert.strictEqual(filledRow(doc).querySelector('.wb-item-location').value, 'A2');
  const saveBtns = doc.querySelectorAll('#aiMsgs button[data-action="wb-confirm-save"]');
  saveBtns[saveBtns.length - 1].click();
  assert.strictEqual(window.eval('state.waybills[0].items[0].location'), 'A2');
  assert.ok(Math.abs(window.eval('state.items[0].cellStock.A2') - 7.2) < 0.001);
  window.eval('deleteWaybill(state.waybills[0].id)');
  assert.strictEqual(window.eval('state.waybills.length'), 0);
  assert.ok(Math.abs(window.eval('state.items[0].cellStock.A2') - 14.4) < 0.001, 'حذف باید به A2 برگرداند');
  assert.ok(Math.abs(window.eval('state.items[0].cellStock.BR3') - 28.8) < 0.001);
});

test('کمبود موجودی جایگاه انتخاب‌شده هشدار می‌دهد و دکمه ثبت نمی‌آید', async () => {
  const { window } = await bootPage(locationSeed(), { beforeParse: installMic });
  const doc = window.document;
  window.AminAssistant.open();
  say(window, 'حواله خروجی جدید بیار');
  say(window, 'شماره حواله 9904');
  say(window, 'مشتری رضایی');
  say(window, '20 کارتن آبادیس');
  say(window, 'تمام شد');
  window.AminAssistant.ask('A2');
  assert.strictEqual(filledRow(doc).querySelector('.wb-item-location').value, 'A2');
  const msgs = doc.getElementById('aiMsgs').textContent;
  assert.ok(msgs.includes('کافی نیست'), 'هشدار کمبود جایگاه نیست');
  assert.strictEqual(doc.querySelectorAll('#aiMsgs button[data-action="wb-confirm-save"]').length, 0);
  assert.strictEqual(window.eval('state.waybills.length'), 0);
});

test('همه قسمت‌ها: ناوبری فرعی و پاسخ محلی گزارش‌ها', async () => {
  const { window, errors } = await bootPage(locationSeed(), { beforeParse: installMic });
  const doc = window.document;
  window.AminAssistant.open();
  window.AminAssistant.ask('برو به افزودن کالای دستی');
  assert.ok(doc.getElementById('tab-inventory').classList.contains('active'));
  let node = doc.getElementById('mCode');
  while (node && node !== doc.body) {
    if (node.tagName === 'DETAILS') assert.strictEqual(node.open, true, 'بخش تاشوی کالای دستی باز نشد');
    node = node.parentElement;
  }
  window.AminAssistant.ask('برو به پشتیبان');
  assert.ok(doc.getElementById('tab-settings').classList.contains('active'));
  window.AminAssistant.ask('گزارش ماهانه چقدره');
  assert.ok(doc.getElementById('aiMsgs').textContent.includes('گزارش ماهانه'));
  window.AminAssistant.ask('سلامت داده چطوره');
  assert.ok(doc.getElementById('aiMsgs').textContent.includes('مشخصات ناقص'));
  window.AminAssistant.ask('خلاصه تنظیمات چیه');
  assert.ok(doc.getElementById('aiMsgs').textContent.includes('خلاصه تنظیمات انبار'));
  const chips = Array.from(doc.querySelectorAll('#aiChips .ai-chip')).map((x) => x.textContent);
  for (const label of ['کالای دستی', 'فایل Base', 'پشتیبان', 'سلامت داده', 'قفل و امنیت', 'اتصال ابری']) {
    assert.ok(chips.includes(label), label);
  }
  assert.deepStrictEqual(errors.filter((e) => !/HTMLMediaElement/.test(e)), []);
});
