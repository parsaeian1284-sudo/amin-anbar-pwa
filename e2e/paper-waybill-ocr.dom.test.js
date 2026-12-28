/* عکس حواله کاغذی: پرکردن روشن فرم خروجی/ورودی + خلاصه + سقف کلادفلر، بدون ثبت خودکار */
const test = require('node:test');
const assert = require('node:assert');
const { seed, bootPage, stopSoon } = require('./harness');

test.after(stopSoon);

function mockServer(window, sent) {
  window.cloudClient = {
    auth: { getSession: async () => ({ data: { session: { access_token: 'mgr-jwt' } } }) }
  };
  window.fetch = async (url, init) => {
    if (url === '/api/assistant' && (!init || init.method === 'GET')) {
      return { ok: true, status: 200, async json() {
        return { ok: true, providers: { gemini: true, groq: true, cloudflare: true }, vision: true,
          ocr: { primary: 'gemini', gemini: true, cloudflare: true,
            cloudflareDailyLimit: 10, cloudflareUsedToday: 1, cloudflareRemainingToday: 9,
            openrouter: false, openrouterEnabled: false, openrouterRemainingToday: 50 },
          tts: true, primary: 'gemini' };
      } };
    }
    if (url === '/api/assistant' && init.method === 'POST') {
      const body = JSON.parse(init.body);
      if (body.kind === 'tts') {
        return { ok: true, status: 200,
          async blob() { return new window.Blob(['RIFFfake'], { type: 'audio/wav' }); },
          async json() { return { ok: true }; } };
      }
      sent.push(body);
      const incoming = body.direction === 'incoming';
      return { ok: true, status: 200, async json() {
        return {
          ok: true, kind: 'image', direction: body.direction,
          provider: 'gemini', model: 'gemini-test', failover: false,
          ocrCap: { limit: 10, usedToday: 1, remainingToday: 9 },
          data: incoming
            ? { direction: 'incoming',
                fields: { no: 'IN-900', supplier: 'کاشی امین', dateShamsi: '1405/10/06',
                  driverName: 'آقای محمدی', driverInfo: 'خاور' },
                lines: [{ name: 'آبادیس', code: 'AM1', qty: 12, unit: 'carton', query: 'AM1 آبادیس درجه 1' }],
                notes: '' }
            : { direction: 'outgoing',
                fields: { no: '7335', customer: 'همکار دقیق گردفرامرز', city: 'یزد', dateShamsi: '1405/10/06' },
                lines: [{ name: 'آبادیس', code: 'AM1', qty: 5, unit: 'carton', query: 'AM1 آبادیس درجه 1' }],
                notes: 'عددها را با کاغذ چک کن' }
        };
      } };
    }
    throw new Error('unexpected url: ' + url);
  };
}

test('عکس حواله خروجی: دکمه دوربین/گالری، فیلد روشن، خلاصه و مانده سقف؛ ثبت خودکار نیست', async () => {
  const { window, errors } = await bootPage(seed());
  const doc = window.document;
  const sent = [];
  mockServer(window, sent);
  await window.AminAssistant.refreshStatus(true);

  assert.ok(doc.getElementById('wbOcrCamera'), 'ورودی دوربین خروجی نیست');
  const wbCard = doc.getElementById('wbOcrCamera').closest('.card');
  assert.notStrictEqual(wbCard.style.display, 'none', 'کارت فرم خروجی نباید به‌خاطر متن پشتیبان پنهان شود');
  assert.strictEqual(doc.getElementById('wbOcrCamera').getAttribute('capture'), 'environment');
  assert.ok(doc.getElementById('wbOcrGallery'), 'ورودی گالری خروجی نیست');
  assert.match(doc.querySelector('#tab-newwaybill .ocr-cap').textContent, /۹ از ۱۰|9 از 10/);
  assert.match(doc.querySelector('#tab-newwaybill .ocr-privacy').textContent, /OpenRouter خاموش/);

  const before = window.eval('state.waybills.length');
  const file = new window.File([new Uint8Array([0xff, 0xd8, 0xff])], 'paper.jpg', { type: 'image/jpeg' });
  await window.AminAssistant.handleImageFile(file, { direction: 'outgoing', source: 'form' });

  assert.strictEqual(sent.length, 1);
  assert.strictEqual(sent[0].direction, 'outgoing');
  assert.strictEqual(doc.getElementById('wbNo').value, '7335');
  assert.strictEqual(doc.getElementById('wbCustomer').value, 'همکار دقیق گردفرامرز');
  assert.strictEqual(doc.getElementById('wbCity').value, 'یزد');
  assert.ok(doc.getElementById('wbNo').classList.contains('ocr-filled'), 'فیلد خوانده‌شده روشن نماند');
  const row = Array.from(doc.querySelectorAll('#wbItems .item-row'))
    .find(r => (r.querySelector('.wb-item-cartons') || {}).value === '5');
  assert.ok(row, 'ردیف کالا در فرم خروجی ننشست');
  const summary = doc.getElementById('wbOcrSummary');
  assert.strictEqual(summary.hidden, false);
  assert.match(summary.textContent, /ثبت خودکار انجام نشده/);
  assert.match(summary.textContent, /۹ از ۱۰|9 از 10/);
  assert.strictEqual(window.eval('state.waybills.length'), before, 'نباید خودکار ثبت شود');
  assert.strictEqual(doc.querySelectorAll('#aiMsgs button[data-action="wb-confirm-save"]').length, 0,
    'خلاصه OCR نباید دکمه ثبت داشته باشد');
  assert.strictEqual(errors.length, 0, errors.join('; '));
});

test('عکس حواله ورودی: تأمین‌کننده و ردیف در فرم ورودی می‌نشیند؛ ثبت خودکار نیست', async () => {
  const { window } = await bootPage(seed());
  const doc = window.document;
  const sent = [];
  mockServer(window, sent);

  assert.ok(doc.getElementById('inOcrCamera'));
  assert.ok(doc.getElementById('inOcrGallery'));
  const before = window.eval('state.incomings.length');
  const file = new window.File([new Uint8Array([0xff, 0xd8, 0xff])], 'incoming.jpg', { type: 'image/jpeg' });
  await window.AminAssistant.handleImageFile(file, { direction: 'incoming', source: 'form' });

  assert.strictEqual(sent[0].direction, 'incoming');
  assert.strictEqual(doc.getElementById('inNo').value, 'IN-900');
  assert.strictEqual(doc.getElementById('inSupplier').value, 'کاشی امین');
  assert.match(doc.getElementById('inDriver').value, /محمدی/);
  assert.ok(doc.getElementById('inSupplier').classList.contains('ocr-filled'));
  const row = Array.from(doc.querySelectorAll('#inItems .item-row'))
    .find(r => (r.querySelector('.in-cartons') || {}).value === '12');
  assert.ok(row, 'ردیف کالا در فرم ورودی ننشست');
  assert.match(doc.getElementById('inOcrSummary').textContent, /ثبت خودکار انجام نشده/);
  assert.strictEqual(window.eval('state.incomings.length'), before, 'نباید خودکار ثبت شود');
});
