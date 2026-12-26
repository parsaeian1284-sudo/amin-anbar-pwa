/* دیکتهٔ ساکت و پیوستهٔ MOBO (v5.18.38): میکروفن خودکار، فرم جلوی چشم، تمام شد و تأیید دستی */
const test = require('node:test');
const assert = require('node:assert');
const { seed, bootPage, stopSoon } = require('./harness');

test.after(stopSoon);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function dictSeed() {
  const s = seed();
  s.items.push({
    id: 'i2', code: 'AM1', name: 'آبادیس', size: '60×60', grade: '2', grade2: '2',
    brand: 'امین', stockM2: 7.2, m2PerCarton: 1.44, valuePerM2: 180000, weightPerCarton: 22, location: 'A2'
  });
  return s;
}

function installMic(window) {
  window.__recs = [];
  window.SpeechRecognition = class {
    constructor() { window.__recs.push(this); }
    start() { this.started = true; if (this.onstart) this.onstart(); }
    stop() { this.stopped = true; }
    abort() { this.aborted = true; }
  };
  window.speechSynthesis = {
    getVoices: () => [{ lang: 'fa-IR', name: 'Persian' }],
    cancel() {}, resume() {}, addEventListener() {},
    speak(u) { (window.__spoken = window.__spoken || []).push(u.text); }
  };
  window.SpeechSynthesisUtterance = function (text) { this.text = text; };
  window.Audio = class {
    constructor() { this.paused = false; }
    addEventListener() {}
    removeAttribute() {}
    pause() { this.paused = true; }
    async play() { this.played = true; }
  };
  window.print = () => {};
}

function say(window, text, isFinal = true) {
  const rec = window.__recs[window.__recs.length - 1];
  assert.ok(rec && rec.onresult, 'تشخیص گفتار فعال نیست');
  const result = [{ transcript: text }];
  result.isFinal = isFinal;
  rec.onresult({ resultIndex: 0, results: [result] });
}

test('حواله خروجی: یک ضربه MOBO، میکروفن پیوسته و ساکت، قسمت‌قسمت پر می‌شود، تمام شد خلاصه می‌دهد', async () => {
  const { window, errors } = await bootPage(dictSeed(), { beforeParse: installMic });
  const doc = window.document;
  doc.getElementById('wbNo').value = 'OLD-1';

  // یک ضربه روی MOBO: پنل باز و میکروفن خودکار روشن، بدون سلام صوتی
  doc.getElementById('aiFab').click();
  assert.strictEqual(window.__recs.length, 1, 'میکروفن خودکار باز نشد');
  const rec = window.__recs[0];
  assert.strictEqual(rec.continuous, true);
  assert.strictEqual(rec.interimResults, true);
  assert.strictEqual(rec.lang, 'fa-IR');
  assert.strictEqual(window.AminAssistant.getMicState().wanted, true);
  assert.notStrictEqual(doc.getElementById('aiMicStopBtn').style.display, 'none', 'دکمه توقف دیده نمی‌شود');
  assert.deepStrictEqual(window.__spoken || [], [], 'باز شدن MOBO نباید حرف بزند');

  // متن موقت فقط در وضعیت دیده می‌شود و فرم را پر نمی‌کند
  say(window, 'حواله خروجی', false);
  assert.ok(doc.getElementById('aiSubText').textContent.includes('حواله خروجی'));

  say(window, 'حواله خروجی جدید بیار');
  assert.ok(doc.getElementById('tab-newwaybill').classList.contains('active'), 'کل فرم خروجی جلو نیامد');
  assert.ok(doc.querySelector('.ai-sheet').classList.contains('collapsed'), 'پنل MOBO روی فرم جمع نشد');
  assert.strictEqual(doc.getElementById('wbNo').value, '', 'فرم تازه پاک نشد');
  assert.strictEqual(window.AminAssistant.getMicState().dictation, 'waybill');

  // قسمت‌قسمت، بدون ضربهٔ دوبارهٔ میکروفن و بدون سؤال
  say(window, 'شماره حواله 8850');
  say(window, 'مشتری رضایی');
  say(window, 'یزد');
  say(window, '10 کارتن آبادیس');
  say(window, 'راننده حسن محمدی');
  say(window, 'ماشین خاور');
  assert.strictEqual(doc.getElementById('wbNo').value, '8850');
  assert.strictEqual(doc.getElementById('wbCustomer').value, 'رضایی');
  assert.strictEqual(doc.getElementById('wbCity').value, 'یزد');
  assert.strictEqual(doc.getElementById('wbDriverName').value, 'حسن محمدی');
  assert.strictEqual(doc.getElementById('wbDriver').value, 'خاور');
  const row = Array.from(doc.querySelectorAll('#wbItems .item-row')).find((r) =>
    (r.querySelector('.wb-item-select') || {}).value);
  assert.ok(row, 'ردیف کالا پر نشد');
  assert.strictEqual(row.querySelector('.wb-item-cartons').value, '10');
  assert.strictEqual(doc.querySelectorAll('#aiMsgs button[data-action="wb-pick-item"]').length, 0, 'نباید سؤال انتخاب کالا بپرسد');
  assert.deepStrictEqual(window.__spoken || [], [], 'وسط دیکته نباید حرف بزند');
  assert.strictEqual(window.AminAssistant.getMicState().wanted, true, 'میکروفن باید باز بماند');

  // مرورگر گوشی خودش قطع می‌کند → بازگشایی خودکار با مکث کوتاه
  rec.onend();
  assert.strictEqual(window.AminAssistant.getMicState().restartPending, true);
  await sleep(250);
  assert.strictEqual(window.__recs.length, 2, 'میکروفن خودکار دوباره باز نشد');
  assert.strictEqual(window.__recs[1].started, true);

  // تمام شد: میکروفن بسته، فقط خلاصه، ثبت هنوز با پارساست
  const before = window.eval('state.waybills.length');
  say(window, 'تمام شد');
  assert.strictEqual(window.AminAssistant.getMicState().wanted, false);
  assert.strictEqual(window.AminAssistant.getMicState().dictation, null);
  assert.strictEqual(window.eval('state.waybills.length'), before, 'نباید خودکار ثبت شود');
  const msgs = doc.getElementById('aiMsgs').textContent;
  assert.ok(msgs.includes('ثبت با خودته'), 'خلاصه پایانی دیده نشد');
  assert.ok(msgs.includes('مبهم بود'), 'ابهام کالا باید در خلاصه گفته شود');
  assert.ok(!doc.querySelector('.ai-sheet').classList.contains('collapsed'), 'پنل خلاصه باز نشد');

  const saveBtns = doc.querySelectorAll('#aiMsgs button[data-action="wb-confirm-save"]');
  assert.ok(saveBtns.length > 0, 'دکمه تأیید پارسا دیده نشد');
  saveBtns[saveBtns.length - 1].click();
  assert.strictEqual(window.eval('state.waybills.length'), before + 1, 'با تأیید پارسا ثبت نشد');
  assert.strictEqual(errors.length, 0, errors.join('; '));
});

test('حواله ورودی: فرم جلو می‌آید، بدون برچسب هم قسمت‌قسمت پر می‌شود و ثبت با تأیید دستی است', async () => {
  const { window } = await bootPage(dictSeed(), { beforeParse: installMic });
  const doc = window.document;
  window.AminAssistant.open();
  assert.strictEqual(window.AminAssistant.getMicState().wanted, true);

  say(window, 'حواله ورودی جدید بیار');
  assert.strictEqual(window.AminAssistant.getMicState().dictation, 'incoming');
  assert.ok(doc.getElementById('tab-inventory').classList.contains('active'));
  const inNo = doc.getElementById('inNo');
  let node = inNo;
  while (node && node !== doc.body) {
    assert.notStrictEqual(node.hidden, true, 'لایه‌ای از فرم ورودی پنهان ماند');
    if (node.tagName === 'DETAILS') assert.strictEqual(node.open, true, 'بخش تاشوی فرم ورودی باز نشد');
    node = node.parentElement;
  }
  assert.ok(doc.querySelector('.ai-sheet').classList.contains('collapsed'), 'پنل روی فرم ورودی جمع نشد');

  say(window, '55');
  say(window, 'کاشی امین');
  say(window, 'راننده حسن خاور');
  say(window, 'آبادیس درجه 1');
  say(window, '10 کارتن');
  assert.strictEqual(inNo.value, '55');
  assert.strictEqual(doc.getElementById('inSupplier').value, 'کاشی امین');
  assert.strictEqual(doc.getElementById('inDriver').value, 'حسن خاور');
  const row = Array.from(doc.querySelectorAll('#inItems .item-row')).find((r) =>
    (r.querySelector('.in-item-select') || {}).value);
  assert.ok(row, 'ردیف کالای ورودی پر نشد');
  assert.strictEqual(row.querySelector('.in-item-select').value, 'i1');
  assert.strictEqual(row.querySelector('.in-cartons').value, '10');
  assert.strictEqual(row.querySelector('.in-m2c').value, '1.44');
  assert.deepStrictEqual(window.__spoken || [], [], 'وسط دیکته نباید حرف بزند');

  const before = window.eval('state.incomings.length');
  const stockBefore = window.eval('state.items.find(i => i.id === "i1").stockM2');
  say(window, 'تمام شد');
  assert.strictEqual(window.AminAssistant.getMicState().wanted, false);
  assert.strictEqual(window.eval('state.incomings.length'), before, 'نباید خودکار ثبت شود');
  assert.ok(doc.getElementById('aiMsgs').textContent.includes('ثبت با خودته'));

  const saveBtn = doc.querySelector('#aiMsgs button[data-action="inc-confirm-save"]');
  assert.ok(saveBtn, 'دکمه تأیید ورودی دیده نشد');
  saveBtn.click();
  assert.strictEqual(window.eval('state.incomings.length'), before + 1, 'با تأیید پارسا ثبت نشد');
  const stockAfter = window.eval('state.items.find(i => i.id === "i1").stockM2');
  assert.ok(Math.abs(stockAfter - (stockBefore + 14.4)) < 0.001, 'موجودی ورودی درست اضافه نشد: ' + stockAfter);
});

test('توقف دستی و خطای اجازه: بازگشایی خودکار ندارد', async () => {
  const { window } = await bootPage(dictSeed(), { beforeParse: installMic });
  const doc = window.document;
  window.AminAssistant.open();
  assert.strictEqual(window.__recs.length, 1);

  // توقف دستی با دکمهٔ واضح
  doc.getElementById('aiMicStopBtn').click();
  assert.strictEqual(window.AminAssistant.getMicState().wanted, false);
  await sleep(250);
  assert.strictEqual(window.__recs.length, 1, 'بعد از توقف دستی نباید خودکار باز شود');

  // خطای اجازه: نه بازگشایی، نه حلقه
  doc.getElementById('aiMicBtn').click();
  assert.strictEqual(window.__recs.length, 2);
  window.__recs[1].onerror({ error: 'not-allowed' });
  assert.strictEqual(window.AminAssistant.getMicState().wanted, false);
  assert.ok(doc.getElementById('aiSubText').textContent.includes('اجازهٔ میکروفن'));
  await sleep(250);
  assert.strictEqual(window.__recs.length, 2, 'خطای اجازه نباید بازگشایی خودکار داشته باشد');

  // خطای موقت (سکوت) بازگشایی دارد
  doc.getElementById('aiMicBtn').click();
  assert.strictEqual(window.__recs.length, 3);
  window.__recs[2].onerror({ error: 'no-speech' });
  window.__recs[2].onend();
  await sleep(400);
  assert.strictEqual(window.__recs.length, 4, 'خطای موقت باید با مکث کوتاه دوباره باز شود');
  window.AminAssistant.stopListening();
});
