/* ============================================================
   تست‌های E2E دستیار هوشمند آفلاین و رایگان — انبار امین
   اجرا: node --test e2e/assistant.dom.test.js
   ============================================================ */
const test = require('node:test');
const assert = require('node:assert');
const { seed, bootPage, visibleText, stopSoon, FA_DIGIT } = require('./harness');

test.after(stopSoon);

function richSeed() {
  const s = seed();
  s.items.push({
    id: 'i2', code: 'AM1', name: 'آبادیس', size: '60×60', grade: '2', grade2: '2',
    brand: 'امین', stockM2: 7.2, m2PerCarton: 1.44, valuePerM2: 180000, weightPerCarton: 22, location: 'A2'
  });
  s.items.push({
    id: 'i3', code: 'KV9', name: 'کویر طوسی', size: '60×120', grade: '1', grade2: '1',
    brand: 'حافظ', stockM2: 144, m2PerCarton: 1.44, valuePerM2: 320000, weightPerCarton: 28, location: 'B4'
  });
  s.items[0].brand = 'امین';
  s.waybills[0].phone = '09131112233';
  s.book = { customers: { 'آقای حسینی': { phone: '09137778899' } }, colleagues: {}, drivers: {} };
  return s;
}

test('استعلام سریع طرح و درجه دقیقاً موجودی همان درجه را برمی‌گرداند', async () => {
  const { window, errors } = await bootPage(richSeed());
  assert.ok(window.document.getElementById('aiFab'), 'دکمه شناور دستیار ساخته نشد');

  window.AminAssistant.ask('طرح ابادیس درجه ۲ چقدر هست؟');
  const txt = window.document.getElementById('aiMsgs').textContent;
  assert.ok(txt.includes('آبادیس'), 'نام طرح دیده نشد');
  assert.ok(/7\.2|۷[./٫]۲/.test(txt), 'متراژ درجه ۲ (7.2) دیده نشد: ' + txt);
  assert.ok(!/21\.6|۲۱[./٫]۶/.test(txt), 'متراژ درجه ۱ نباید قاطی درجه ۲ شود');
  assert.strictEqual(errors.length, 0, errors.join('; '));
});

test('پر کردن فرم حواله خروجی (دیکتهٔ ساکت + بهترین حدس بدون سؤال + ثبت تنها پس از تأیید دستی)', async () => {
  const { window } = await bootPage(richSeed());
  const doc = window.document;

  // ۱) پر کردن فیلدها با تکمیل خودکار شماره مشتری از دفترچه تلفن
  window.AminAssistant.ask('حواله جدید 8890 مشتری آقای حسینی شهر یزد همکار کریمی');
  assert.strictEqual(doc.getElementById('wbNo').value, '8890');
  assert.strictEqual(doc.getElementById('wbCustomer').value, 'آقای حسینی');
  assert.strictEqual(doc.getElementById('wbCity').value, 'یزد');
  assert.strictEqual(doc.getElementById('wbColleague').value, 'کریمی');
  assert.strictEqual(doc.getElementById('wbPhone').value, '09137778899');
  assert.strictEqual(window.AminAssistant.getMode(), 'waybill');

  // ۲) کالای مبهم (دو درجه دارد) → سؤال نمی‌پرسد؛ بهترین حدس همان لحظه در فرم می‌نشیند
  window.AminAssistant.ask('2 کارتن آبادیس');
  const choices = doc.querySelectorAll('#aiMsgs button[data-action="wb-pick-item"]');
  assert.strictEqual(choices.length, 0, 'وسط دیکته نباید سؤال/دکمهٔ انتخاب بیاید');
  const filledRow = Array.from(doc.querySelectorAll('#wbItems .item-row')).find((r) =>
    (r.querySelector('.wb-item-select') || {}).value && (r.querySelector('.wb-item-cartons') || {}).value === '2');
  assert.ok(filledRow, 'بهترین حدس کالا در فرم ننشست');

  // ۳) گفتن «تمام شد» فقط خلاصه می‌دهد و نباید بی‌تأیید حواله را ثبت کند
  const beforeCount = window.eval('state.waybills.length');
  window.AminAssistant.ask('تمام شد');
  assert.strictEqual(window.eval('state.waybills.length'), beforeCount, 'نباید بدون کلیک تأیید ذخیره شود');
  assert.ok(doc.getElementById('aiMsgs').textContent.includes('ثبت با خودته'), 'خلاصهٔ پایانی دیده نشد');

  // ۴) کلیک روی دکمه تأیید و ثبت حواله
  const saveBtns = doc.querySelectorAll('#aiMsgs button[data-action="wb-confirm-save"]');
  assert.ok(saveBtns.length > 0, 'دکمه تأیید و ثبت حواله نمایش داده نشد');
  saveBtns[saveBtns.length - 1].click();

  assert.strictEqual(window.eval('state.waybills.length'), beforeCount + 1, 'حواله پس از تأیید ثبت نشد');
  const stockAfter = window.eval('state.items.find(i => i.id === "i1").stockM2');
  assert.ok(Math.abs(stockAfter - (21.6 - 2.88)) < 0.001, 'موجودی دقیق کم نشد: ' + stockAfter);
});

test('بارگیری: لیست مانده و پیش‌پر کردن تعداد در فرم openTripModal', async () => {
  const { window } = await bootPage(richSeed());
  const doc = window.document;

  window.AminAssistant.ask('بارکیری مانده');
  assert.ok(doc.getElementById('aiMsgs').textContent.includes('WB-101'));

  window.AminAssistant.ask('حواله 101 رو 2 کارتن آبادیس بارگیری کن');
  const preBtn = doc.querySelector('#aiMsgs button[data-action="wb-load-prefill"]');
  assert.ok(preBtn, 'دکمه پیش‌پر کردن بارگیری نیامد');
  preBtn.click();

  const qtyInp = doc.querySelector('.tp-line[data-li="0"] .tp-qty');
  assert.ok(qtyInp, 'فرم بارگیری مرحله‌ای باز نشد');
  assert.strictEqual(qtyInp.value, '2', 'تعداد بارگیری پیش‌پر نشد');
});

test('جستجوی حواله‌های خروجی و رسیدهای ورودی', async () => {
  const { window } = await bootPage(richSeed());
  const doc = window.document;

  window.AminAssistant.ask('حواله رضایی');
  assert.ok(doc.getElementById('aiMsgs').textContent.includes('WB-101'));

  window.AminAssistant.ask('حواله ورودی کاشی امین');
  assert.ok(doc.getElementById('aiMsgs').textContent.includes('IN-55'));
});

test('گزارش روزانه: اعمال فیلتر، چاپ و ارسال واتساپ به شماره مشتری و جلوگیری از XSS', async () => {
  const s = richSeed();
  s.items[2].name = 'کویر <img src=x onerror=window.__xss=1>';
  const { window } = await bootPage(s);
  const doc = window.document;

  const opened = [];
  window.open = (url, target, feat) => { opened.push({ url, target, feat }); return null; };
  let printed = 0;
  window.printDaily = () => { printed++; };

  window.AminAssistant.ask('گزارش روزانه بالای 50 بفرس به 09139876543');
  assert.strictEqual(window.__xss, undefined, 'XSS در دستیار اجرا شد!');
  assert.strictEqual(doc.getElementById('dailyFrom').value, '50');

  const phoneInp = doc.querySelector('#aiMsgs .ai-share-phone');
  assert.strictEqual(phoneInp.value, '09139876543');
  const shareTxt = doc.querySelector('#aiMsgs .ai-share-text').value;
  assert.ok(shareTxt.includes('کویر') && !shareTxt.includes('آبادیس'), 'فیلتر بالای 50 در متن گزارش رعایت نشد: ' + shareTxt);

  doc.querySelector('#aiMsgs button[data-action="share-wa"]').click();
  assert.strictEqual(opened.length, 1);
  assert.ok(opened[0].url.startsWith('https://wa.me/989139876543?text='), 'لینک واتساپ نامعتبر: ' + opened[0].url);
  assert.ok(String(opened[0].feat || '').includes('noopener'));

  doc.querySelector('#aiMsgs button[data-action="daily-print"]').click();
  assert.strictEqual(printed, 1, 'printDaily صدا زده نشد');
});

test('ارسال حواله برای مشتری شماره را خودکار از حواله می‌گیرد و در حالت اعداد انگلیسی رقم فارسی ندارد', async () => {
  const s = richSeed();
  s.settings.digits = 'en';
  const { window } = await bootPage(s);
  const doc = window.document;

  window.AminAssistant.open();
  window.AminAssistant.ask('راهنما');
  window.AminAssistant.ask('خلاصه امروز');
  window.AminAssistant.ask('حواله 101 بفرست برای مشتری');

  const phoneInp = doc.querySelector('#aiMsgs .ai-share-phone');
  assert.strictEqual(phoneInp.value, '09131112233');

  const aiText = doc.getElementById('aiFab').textContent + ' ' + doc.getElementById('aiSheet').textContent;
  assert.strictEqual(FA_DIGIT.test(aiText), false, 'در حالت اعداد انگلیسی نباید در دستیار رقم فارسی دیده شود: ' + (aiText.match(FA_DIGIT) || [])[0]);
});

test('حالت آنلاین (Gemini + Groq failover): شماره تلفن ماسک می‌شود، نشانگر موتور نمایش داده می‌شود و در خطا به آفلاین برمی‌گردد', async () => {
  const { window } = await bootPage(richSeed());
  const doc = window.document;

  // شبیه‌سازی نشست مدیر Supabase
  window.cloudClient = {
    auth: { getSession: async () => ({ data: { session: { access_token: 'mgr-jwt' } } }) }
  };
  const sentBodies = [];
  let mode = 'groq-failover';
  window.fetch = async (url, init) => {
    if (url === '/api/assistant' && init.method === 'GET') {
      return { ok: true, status: 200, async json() { return { ok: true, providers: { gemini: true, groq: true }, vision: true, primary: 'gemini' }; } };
    }
    if (url === '/api/assistant' && init.method === 'POST') {
      const b = JSON.parse(init.body);
      if (b.kind === 'tts') {
        return {
          ok: true, status: 200,
          async blob() { return new window.Blob(['RIFFfake-wav'], { type: 'audio/wav' }); },
          async json() { return { ok: true }; }
        };
      }
      sentBodies.push(b);
      if (mode === 'groq-failover') {
        return {
          ok: true, status: 200,
          async json() {
            return {
              ok: true, kind: 'text', provider: 'groq', model: 'llama-3.3-70b-versatile', failover: true,
              plan: {
                intent: 'wb_fill',
                fields: { no: '7001', customer: 'مشتری آنلاین', phone: '__PHONE_1__', city: 'شیراز' },
                lines: [{ qty: 1, unit: 'carton', query: 'آبادیس درجه 1' }]
              }
            };
          }
        };
      }
      if (mode === 'image-ok') {
        return {
          ok: true, status: 200,
          async json() {
            return {
              ok: true, kind: 'image', provider: 'gemini', model: 'gemini-3.5-flash-lite',
              data: {
                fields: { no: '7002', customer: 'آقای نادری', city: 'کرمان' },
                lines: [{ qty: 2, unit: 'carton', query: 'کویر طوسی' }],
                notes: 'خوانا بود'
              }
            };
          }
        };
      }
      return { ok: false, status: 503, async json() { return { ok: false, fallbackOffline: true, notConfigured: true }; } };
    }
    throw new Error('unexpected url: ' + url);
  };

  window.AminAssistant.setProvider('auto');
  assert.strictEqual(window.localStorage.getItem('amin_ai_provider_v1'), 'auto');

  // ۱) درخواست متنی با شماره تلفن → شماره باید پیش از ارسال ماسک شود و پس از برگشت در فرم بنشیند
  await window.AminAssistant.ask('حواله 7001 به نام مشتری آنلاین شیراز شماره 09135554433 یک کارتن آبادیس درجه 1');
  assert.strictEqual(sentBodies.length, 1);
  assert.ok(!sentBodies[0].text.includes('09135554433'), 'شماره تلفن نباید به سرور آنلاین ارسال شود!');
  assert.ok(sentBodies[0].text.includes('__PHONE_1__'));
  // کاتالوگ نباید قیمت یا شماره تلفن داشته باشد
  assert.strictEqual(sentBodies[0].catalog[0].valuePerM2, undefined);
  assert.strictEqual(doc.getElementById('wbNo').value, '7001');
  assert.strictEqual(doc.getElementById('wbPhone').value, '09135554433');
  assert.ok(doc.getElementById('aiMsgs').textContent.includes('MOBO · هوشمند (پشتیبان)'));
  assert.ok(!doc.getElementById('aiMsgs').textContent.includes('Groq'), 'نام موتور نباید جلوی کاربر باشد');

  // ۲) اگر سرور 503 داد، خودکار به موتور آفلاین برگردد و پاسخ بدهد
  mode = 'offline-fallback';
  await window.AminAssistant.ask('کویر طوسی چقدر هست؟');
  const txtAfter = doc.getElementById('aiMsgs').textContent;
  assert.ok(txtAfter.includes('MOBO · آفلاین (پشتیبان)'), 'نشانگر آفلاین پشتیبان دیده نشد');
  assert.ok(/144|۱۴۴/.test(txtAfter), 'موجودی کویر طوسی در حالت پشتیبان آفلاین برنگشت');

  // ۳) خواندن عکس حواله با Gemini → فرم پر شود ولی خودکار ثبت نشود
  mode = 'image-ok';
  const beforeWb = window.eval('state.waybills.length');
  const fakeFile = new window.File([new Uint8Array([0xff, 0xd8, 0xff])], 'wb.jpg', { type: 'image/jpeg' });
  await window.AminAssistant.handleImageFile(fakeFile);
  assert.strictEqual(doc.getElementById('wbNo').value, '7002');
  assert.strictEqual(doc.getElementById('wbCustomer').value, 'آقای نادری');
  assert.strictEqual(window.eval('state.waybills.length'), beforeWb, 'عکس حواله نباید بی‌تأیید ثبت شود');

  // ۴) تغییر موتور به offline در UI
  doc.querySelector('#aiProvBar .ai-prov-btn[data-prov="offline"]').click();
  assert.strictEqual(window.AminAssistant.getProvider(), 'offline');
  assert.strictEqual(window.localStorage.getItem('amin_ai_provider_v1'), 'offline');
});

test('صدای سروری MOBO: باز شدن پنل ساکت است و پاسخ را از سرور می‌خواند و دکمه صدا قطعش می‌کند', async () => {
  const { window } = await bootPage(richSeed());
  const doc = window.document;
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  window.cloudClient = {
    auth: { getSession: async () => ({ data: { session: { access_token: 'mgr-jwt' } } }) }
  };
  // گوشی سامسونگ پارسا: فقط صدای غیرفارسی دارد.
  window.speechSynthesis = {
    getVoices: () => [{ lang: 'en-US', name: 'English' }],
    cancel() {},
    resume() {},
    addEventListener() {},
    speak() { throw new Error('نباید با صدای غیرفارسی محلی بخواند'); }
  };
  window.SpeechSynthesisUtterance = function (text) { this.text = text; };

  const audios = [];
  window.Audio = class {
    constructor(url) {
      this.url = url;
      this.paused = false;
      this.played = false;
      this.listeners = {};
      audios.push(this);
    }
    addEventListener(name, fn) { this.listeners[name] = fn; }
    removeAttribute() {}
    pause() { this.paused = true; }
    async play() { this.played = true; }
  };
  let objectUrlSeq = 0;
  window.URL.createObjectURL = () => 'blob:mobo-' + (++objectUrlSeq);
  window.URL.revokeObjectURL = () => {};

  const ttsBodies = [];
  window.fetch = async (url, init) => {
    if (url === '/api/assistant' && init.method === 'GET') {
      return { ok: true, status: 200, async json() { return { ok: true, providers: { gemini: true, groq: true }, vision: true, tts: true, primary: 'gemini' }; } };
    }
    if (url === '/api/assistant' && init.method === 'POST') {
      const body = JSON.parse(init.body);
      assert.strictEqual(body.kind, 'tts');
      assert.strictEqual(init.headers.Authorization, 'Bearer mgr-jwt');
      assert.ok(body.text.length <= 240, 'متن صدا از سقف ۲۴۰ نویسه بیشتر شد');
      ttsBodies.push(body);
      return {
        ok: true,
        status: 200,
        async blob() { return new window.Blob(['RIFFfake-wav'], { type: 'audio/wav' }); },
        async json() { return { ok: true }; }
      };
    }
    throw new Error('unexpected url: ' + url);
  };

  window.AminAssistant.open();
  await sleep(30);
  assert.strictEqual(ttsBodies.length, 0, 'باز شدن MOBO باید ساکت باشد و میکروفن را باز کند، نه سلام صوتی بفرستد');

  window.AminAssistant.setProvider('offline');
  await window.AminAssistant.ask('خلاصه امروز');
  await sleep(30);
  assert.strictEqual(ttsBodies.length, 1, 'پاسخ با صدای سروری درخواست نشد');
  // عنصر صوتی ثابت است تا اجازه پخش گوشی حفظ شود؛ پاسخ روی همان عنصر پخش می‌شود.
  assert.strictEqual(audios.length, 1);
  assert.strictEqual(audios[0].played, true, 'صدای پاسخ پخش نشد');

  doc.getElementById('aiSpeakBtn').click();
  assert.strictEqual(audios[0].paused, true, 'دکمه صدا خاموش پخش سروری را قطع نکرد');
  assert.match(doc.getElementById('aiSpeakBtn').textContent, /صدا خاموش/);
});

test('صدای MOBO آنلاین: حتی با صدای فارسی گوشی، صدای سروری مقدم است', async () => {
  const { window } = await bootPage(richSeed());
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  window.cloudClient = {
    auth: { getSession: async () => ({ data: { session: { access_token: 'mgr-jwt' } } }) }
  };
  let phoneSpoke = 0;
  window.speechSynthesis = {
    getVoices: () => [{ lang: 'fa-IR', name: 'Persian' }],
    cancel() {},
    resume() {},
    addEventListener() {},
    speak() { phoneSpoke++; }
  };
  window.SpeechSynthesisUtterance = function (text) { this.text = text; };
  const audios = [];
  window.Audio = class {
    constructor(url) { this.url = url; this.played = false; audios.push(this); }
    addEventListener() {}
    removeAttribute() {}
    pause() {}
    async play() { this.played = true; }
  };
  window.URL.createObjectURL = () => 'blob:mobo-online';
  window.URL.revokeObjectURL = () => {};
  const ttsBodies = [];
  window.fetch = async (url, init) => {
    if (url === '/api/assistant' && init.method === 'GET') {
      return { ok: true, status: 200, async json() { return { ok: true, providers: { gemini: true, groq: true }, vision: true, tts: true, primary: 'gemini' }; } };
    }
    if (url === '/api/assistant' && init.method === 'POST') {
      ttsBodies.push(JSON.parse(init.body));
      return {
        ok: true, status: 200,
        async blob() { return new window.Blob(['RIFFfake-wav'], { type: 'audio/wav' }); },
        async json() { return { ok: true }; }
      };
    }
    throw new Error('unexpected url: ' + url);
  };
  window.AminAssistant.open();
  await sleep(30);
  assert.strictEqual(ttsBodies.length, 0, 'باز شدن MOBO باید ساکت باشد');
  // روشن کردن صدا با دکمه، جملهٔ تأیید را از سرور می‌خواند
  const doc = window.document;
  doc.getElementById('aiSpeakBtn').click();
  doc.getElementById('aiSpeakBtn').click();
  await sleep(30);
  assert.strictEqual(ttsBodies.length, 1, 'آنلاین صدا باید از سرور بیاید');
  assert.strictEqual(audios[0].played, true);
  assert.strictEqual(phoneSpoke, 0, 'آنلاین نباید صدای گوشی مقدم شود');
});

test('صدای MOBO آفلاین: باز شدن ساکت است، پاسخ بدون درخواست سرور خوانده می‌شود و دکمه صدا قطعش می‌کند', async () => {
  const { window } = await bootPage(richSeed());
  const doc = window.document;
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  Object.defineProperty(window.navigator, 'onLine', { value: false, configurable: true });
  let ttsFetches = 0;
  window.fetch = async (url, init) => {
    if (init && init.method === 'POST') ttsFetches++;
    return { ok: false, status: 503, async json() { return { ok: false }; } };
  };
  const spoken = [];
  let cancels = 0;
  window.speechSynthesis = {
    getVoices: () => [{ lang: 'fa-IR', name: 'Persian' }],
    cancel() { cancels++; },
    resume() {},
    addEventListener() {},
    speak(u) { spoken.push(u.text); }
  };
  window.SpeechSynthesisUtterance = function (text) { this.text = text; };
  window.AminAssistant.open();
  await sleep(150);
  assert.strictEqual(spoken.length, 0, 'باز شدن MOBO باید ساکت باشد');
  window.AminAssistant.setProvider('offline');
  await window.AminAssistant.ask('خلاصه امروز');
  await sleep(150);
  assert.strictEqual(ttsFetches, 0, 'آفلاین نباید صدا از سرور درخواست شود');
  assert.strictEqual(spoken.length, 1, 'پاسخ آفلاین خوانده نشد');
  const cancelsBefore = cancels;
  doc.getElementById('aiSpeakBtn').click();
  assert.ok(cancels > cancelsBefore, 'دکمه صدا خاموش پخش آفلاین را قطع نکرد');
  assert.match(doc.getElementById('aiSpeakBtn').textContent, /صدا خاموش/);
});
