/* ============================================================
   تست‌های واحد سرورلس api/assistant.js و توابع حریم خصوصی lib/assistant.js
   (بدون نیاز به اینترنت یا کلید واقعی API — با mock fetch)
   اجرا: node --test test/assistant-api.test.js
   ============================================================ */
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const api = require(path.join(__dirname, '..', 'api', 'assistant.js'));
const Core = require(path.join(__dirname, '..', 'lib', 'assistant.js'));

function jsonRes(status, data) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() { return data; }
  };
}

function makeRes() {
  const headers = {};
  const chunks = [];
  return {
    statusCode: 200,
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    end(chunk) { if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk))); },
    headers,
    get bodyBuffer() { return Buffer.concat(chunks); },
    get body() { return this.bodyBuffer.toString('utf8'); },
    get json() { const body = this.body; return body ? JSON.parse(body) : null; }
  };
}

function makeSupabaseMock(role = 'manager', userId = 'u-mgr-1') {
  return (url) => {
    if (url.includes('/auth/v1/user')) {
      return userId ? jsonRes(200, { id: userId }) : jsonRes(401, { error: 'invalid' });
    }
    if (url.includes('/rest/v1/warehouse_memberships')) {
      return jsonRes(200, role ? [{ role }] : []);
    }
    return null;
  };
}

test('redactPhones / restorePhones: شماره‌های موبایل و ثابت ماسک و بازگردانی می‌شوند بدون تغییر شماره حواله', () => {
  const r = Core.redactPhones('حواله جدید 8850 مشتری علی تلفن ۰۹۱۳-۱۲۳-۴۵۶۷ راننده حسن +989121112233');
  assert.ok(!r.text.includes('0913'), 'شماره مشتری ماسک نشد: ' + r.text);
  assert.ok(!r.text.includes('9121112233'), 'شماره راننده ماسک نشد: ' + r.text);
  assert.ok(r.text.includes('8850'), 'شماره حواله نباید ماسک شود');
  assert.ok(r.text.includes('__PHONE_1__') && r.text.includes('__PHONE_2__'));

  const plan = Core.normalizeAiPlan({
    intent: 'wb_fill',
    fields: { no: '8850', customer: 'علی', phone: '__PHONE_1__', driverPhone: '__PHONE_2__', dateShamsi: '1405-9-7' },
    lines: [{ qty: 10, unit: 'carton', query: 'آبادیس درجه 1' }]
  }, 'raw', r.map);
  assert.strictEqual(plan.fields.phone, '09131234567');
  assert.strictEqual(plan.fields.driverPhone, '09121112233');
  assert.strictEqual(plan.fields.dateShamsi, '1405/09/07');
  assert.strictEqual(plan.lines.length, 1);
});

test('api/assistant: درخواست بدون توکن 401 و کاربر viewer خطای 403 می‌گیرد (fail-closed)', async () => {
  const hNoAuth = api.createHandler({ env: { GEMINI_API_KEY: 'g-secret' }, fetchImpl: async () => jsonRes(500, {}) });
  const r401 = makeRes();
  await hNoAuth({ method: 'GET', headers: {} }, r401);
  assert.strictEqual(r401.statusCode, 401);

  const sbViewer = makeSupabaseMock('viewer', 'u-v1');
  const hViewer = api.createHandler({ env: { GEMINI_API_KEY: 'g-secret' }, fetchImpl: async (u) => sbViewer(u) });
  const r403 = makeRes();
  await hViewer({ method: 'POST', headers: { authorization: 'Bearer tok' }, body: { text: 'سلام' } }, r403);
  assert.strictEqual(r403.statusCode, 403);
});

test('api/assistant: GET وضعیت کلیدها را بدون افشای خود کلیدها برمی‌گرداند', async () => {
  const sb = makeSupabaseMock('manager');
  const h = api.createHandler({
    env: { GEMINI_API_KEY: 'SUPER_SECRET_G', GROQ_API_KEY: '', AI_PRIMARY: 'gemini' },
    fetchImpl: async (u) => sb(u)
  });
  const res = makeRes();
  await h({ method: 'GET', headers: { authorization: 'Bearer ok-tok' } }, res);
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.json.ok, true);
  assert.deepStrictEqual(res.json.providers, { gemini: true, groq: false, cloudflare: false, openrouter: false });
  assert.strictEqual(res.json.ocr.openrouterEnabled, false);
  assert.strictEqual(res.json.vision, true);
  assert.strictEqual(res.json.tts, true);
  assert.strictEqual(res.json.primary, 'gemini');
  assert.strictEqual(res.json.ocr.primary, 'gemini');
  assert.strictEqual(res.json.ocr.cloudflareDailyLimit, 10);
  assert.strictEqual(res.json.ocr.cloudflareRemainingToday, 10);
  assert.ok(!JSON.stringify(res.json).includes('SUPER_SECRET'));
});

test('api/assistant: در حالت auto اگر Gemini سهمیه‌اش پر شود (429)، خودکار به Groq failover می‌کند', async () => {
  const sb = makeSupabaseMock('manager');
  const calls = [];
  const h = api.createHandler({
    env: { GEMINI_API_KEY: 'g-key', GROQ_API_KEY: 'q-key', GEMINI_MODEL: 'gemini-test' },
    fetchImpl: async (url, init) => {
      const m = sb(url); if (m) return m;
      calls.push({ url, headers: init.headers });
      if (url.includes('generativelanguage.googleapis.com')) {
        // اطمینان از ارسال کلید در هدر نه در URL
        assert.ok(!url.includes('g-key'), 'کلید Gemini نباید در URL قرار گیرد');
        assert.strictEqual(init.headers['x-goog-api-key'], 'g-key');
        return jsonRes(429, { error: 'quota' });
      }
      if (url.includes('api.groq.com')) {
        assert.strictEqual(init.headers.Authorization, 'Bearer q-key');
        return jsonRes(200, {
          choices: [{ message: { content: JSON.stringify({ intent: 'stock_query', query: 'آبادیس درجه 1' }) } }]
        });
      }
      return jsonRes(500, {});
    }
  });
  const res = makeRes();
  await h({
    method: 'POST',
    headers: { authorization: 'Bearer ok-tok' },
    body: { kind: 'text', provider: 'auto', text: 'ابادیس درجه یک چنده' }
  }, res);
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.json.ok, true);
  assert.strictEqual(res.json.provider, 'groq');
  assert.strictEqual(res.json.failover, true);
  assert.strictEqual(res.json.plan.intent, 'stock_query');
  assert.ok(calls.some(c => c.url.includes('generativelanguage.googleapis.com')));
  assert.ok(calls.some(c => c.url.includes('api.groq.com')));
});

test('api/assistant: اگر مدل اول Gemini خطای 404 (بازنشسته) داد، خودکار سراغ مدل بعدی می‌رود', async () => {
  const sb = makeSupabaseMock('manager');
  const tried = [];
  const h = api.createHandler({
    env: { GEMINI_API_KEY: 'g-key', GEMINI_MODEL: 'gemini-old-404,gemini-good' },
    fetchImpl: async (url) => {
      const m = sb(url); if (m) return m;
      tried.push(url);
      if (url.includes('gemini-old-404')) return jsonRes(404, { error: 'retired' });
      return jsonRes(200, {
        candidates: [{ content: { parts: [{ text: '{"intent":"summary"}' }] } }]
      });
    }
  });
  const res = makeRes();
  await h({
    method: 'POST',
    headers: { authorization: 'Bearer ok-tok' },
    body: { kind: 'text', provider: 'gemini', text: 'خلاصه امروز' }
  }, res);
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.json.provider, 'gemini');
  assert.strictEqual(res.json.model, 'gemini-good');
  assert.strictEqual(res.json.failover, false);
  assert.strictEqual(tried.length, 2);
});

test('api/assistant: وقتی هیچ کلیدی تنظیم نشده، 503 با fallbackOffline و notConfigured برمی‌گرداند', async () => {
  const sb = makeSupabaseMock('manager');
  const h = api.createHandler({ env: {}, fetchImpl: async (u) => sb(u) });
  const res = makeRes();
  await h({
    method: 'POST',
    headers: { authorization: 'Bearer ok-tok' },
    body: { kind: 'text', provider: 'auto', text: 'سلام' }
  }, res);
  assert.strictEqual(res.statusCode, 503);
  assert.strictEqual(res.json.fallbackOffline, true);
  assert.strictEqual(res.json.notConfigured, true);
});

test('api/assistant: خواندن عکس حواله با Gemini و رد فرمت نامعتبر', async () => {
  const sb = makeSupabaseMock('manager');
  const h = api.createHandler({
    env: { GEMINI_API_KEY: 'g-key', GEMINI_MODEL: 'gemini-vision-ok' },
    fetchImpl: async (url) => {
      const m = sb(url); if (m) return m;
      return jsonRes(200, {
        candidates: [{
          content: {
            parts: [{
              text: JSON.stringify({
                no: '7740',
                customer: 'آقای کریمی',
                city: 'اصفهان',
                dateShamsi: '1405/09/17',
                lines: [{ qty: 12, unit: 'carton', query: 'آبادیس درجه 1' }],
                notes: 'شماره پلاک کمی تار بود'
              })
            }]
          }
        }]
      });
    }
  });

  // فرمت غیرمجاز
  const bad = makeRes();
  await h({
    method: 'POST',
    headers: { authorization: 'Bearer ok-tok' },
    body: { kind: 'image', mimeType: 'image/svg+xml', imageBase64: 'AAAA' }
  }, bad);
  assert.strictEqual(bad.statusCode, 400);

  // تصویر سالم
  const ok = makeRes();
  await h({
    method: 'POST',
    headers: { authorization: 'Bearer ok-tok' },
    body: { kind: 'image', mimeType: 'image/jpeg', imageBase64: Buffer.from('fakejpg').toString('base64') }
  }, ok);
  assert.strictEqual(ok.statusCode, 200);
  assert.strictEqual(ok.json.provider, 'gemini');
  assert.strictEqual(ok.json.data.fields.no, '7740');
  assert.strictEqual(ok.json.data.fields.customer, 'آقای کریمی');
  assert.strictEqual(ok.json.data.lines.length, 1);
});

test('api/assistant: sanitizeTextPlan intent نامعتبر را رد می‌کند و stripJsonFence کدبلاک markdown را پاک می‌کند', () => {
  const { safeParseJson, sanitizeTextPlan } = api._internals;
  const parsed = safeParseJson('```json\n{"intent":"low_stock","threshold":40}\n```');
  assert.deepStrictEqual(sanitizeTextPlan(parsed), { intent: 'low_stock', threshold: 40 });
  assert.strictEqual(sanitizeTextPlan({ intent: 'delete_everything' }), null);
});

test('api/assistant TTS: بدون احراز هویت 401 و بدون کلید Gemini خطای تمیز 503', async () => {
  const sb = makeSupabaseMock('manager');
  const hNoAuth = api.createHandler({ env: { GEMINI_API_KEY: 'g-secret' }, fetchImpl: async (u) => sb(u) });
  const r401 = makeRes();
  await hNoAuth({ method: 'POST', headers: {}, body: { kind: 'tts', text: 'سلام پارسا عزیزم' } }, r401);
  assert.strictEqual(r401.statusCode, 401);

  const hNoKey = api.createHandler({ env: {}, fetchImpl: async (u) => sb(u) });
  const r503 = makeRes();
  await hNoKey({
    method: 'POST',
    headers: { authorization: 'Bearer ok-tok' },
    body: { kind: 'tts', text: 'سلام پارسا عزیزم' }
  }, r503);
  assert.strictEqual(r503.statusCode, 503);
  assert.strictEqual(r503.json.notConfigured, true);
  assert.match(r503.json.error, /صدای سروری موبو/);
});

test('api/assistant TTS: سقف ۲۴۰ نویسه و متن خالی رد می‌شود', async () => {
  const sb = makeSupabaseMock('manager');
  let geminiCalls = 0;
  const h = api.createHandler({
    env: { GEMINI_API_KEY: 'g-key' },
    fetchImpl: async (u) => {
      const m = sb(u); if (m) return m;
      geminiCalls++;
      return jsonRes(500, {});
    }
  });
  const empty = makeRes();
  await h({ method: 'POST', headers: { authorization: 'Bearer ok-tok' }, body: { kind: 'tts', text: '  ' } }, empty);
  assert.strictEqual(empty.statusCode, 400);

  const long = makeRes();
  await h({
    method: 'POST',
    headers: { authorization: 'Bearer ok-tok' },
    body: { kind: 'tts', text: 'س'.repeat(api._internals.MAX_TTS_CHARS + 1) }
  }, long);
  assert.strictEqual(long.statusCode, 400);
  assert.strictEqual(geminiCalls, 0, 'برای متن نامعتبر نباید مدل صدا صدا زده شود');
});

test('api/assistant TTS: PCM مدل فعلی به WAV قابل پخش تبدیل و fa-IR ارسال می‌شود', async () => {
  const sb = makeSupabaseMock('manager');
  const pcm = Buffer.from([0, 0, 255, 127, 0, 128, 0, 0]);
  let sentBody = null;
  let sentUrl = '';
  const h = api.createHandler({
    env: { GEMINI_API_KEY: 'g-secret' },
    fetchImpl: async (url, init) => {
      const m = sb(url); if (m) return m;
      sentUrl = url;
      sentBody = JSON.parse(init.body);
      assert.ok(!url.includes('g-secret'), 'کلید Gemini نباید در URL قرار گیرد');
      assert.strictEqual(init.headers['x-goog-api-key'], 'g-secret');
      return jsonRes(200, {
        candidates: [{
          content: {
            parts: [{
              inlineData: {
                mimeType: 'audio/L16;codec=pcm;rate=24000',
                data: pcm.toString('base64')
              }
            }]
          }
        }]
      });
    }
  });
  const res = makeRes();
  await h({
    method: 'POST',
    headers: { authorization: 'Bearer ok-tok' },
    body: { kind: 'tts', text: 'سلام پارسا عزیزم، من اینجام.' }
  }, res);
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.headers['content-type'], 'audio/wav');
  assert.ok(sentUrl.includes('gemini-3.8-flash-lite-tts'), 'مدل فعلی TTS استفاده نشد: ' + sentUrl);
  assert.deepStrictEqual(sentBody.generationConfig.responseModalities, ['AUDIO']);
  assert.strictEqual(sentBody.generationConfig.speechConfig.languageCode, 'fa-IR');
  assert.strictEqual(sentBody.contents[0].parts[0].text, 'سلام پارسا عزیزم، من اینجام.');
  const wav = res.bodyBuffer;
  assert.strictEqual(wav.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.strictEqual(wav.subarray(8, 12).toString('ascii'), 'WAVE');
  assert.strictEqual(wav.readUInt32LE(24), 24000);
  assert.deepStrictEqual(wav.subarray(44), pcm);
});

test('api/assistant TTS: WAV آماده مدل بدون تغییر برمی‌گردد و خطای مدل پیام فارسی تمیز می‌دهد', async () => {
  const sb = makeSupabaseMock('manager');
  const wav = api._internals.pcmToWav(Buffer.from([1, 0, 2, 0]), 24000);
  const hOk = api.createHandler({
    env: { GEMINI_API_KEY: 'g-key', GEMINI_TTS_MODEL: 'gemini-tts-test' },
    fetchImpl: async (url) => {
      const m = sb(url); if (m) return m;
      return jsonRes(200, {
        candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/wav', data: wav.toString('base64') } }] } }]
      });
    }
  });
  const ok = makeRes();
  await hOk({ method: 'POST', headers: { authorization: 'Bearer ok-tok' }, body: { kind: 'tts', text: 'سلام' } }, ok);
  assert.strictEqual(ok.statusCode, 200);
  assert.deepStrictEqual(ok.bodyBuffer, wav);

  const hErr = api.createHandler({
    env: { GEMINI_API_KEY: 'g-key', GEMINI_TTS_MODEL: 'gemini-tts-test' },
    fetchImpl: async (url) => {
      const m = sb(url); if (m) return m;
      return jsonRes(400, { error: 'bad request' });
    }
  });
  const err = makeRes();
  await hErr({ method: 'POST', headers: { authorization: 'Bearer ok-tok' }, body: { kind: 'tts', text: 'سلام' } }, err);
  assert.strictEqual(err.statusCode, 503);
  assert.match(err.json.error, /صدای موبو الان ساخته نشد/);
});

test('api/assistant: انتخاب دستی Gemini هم اگر سهمیه تمام شود به Groq failover می‌کند', async () => {
  const sb = makeSupabaseMock('manager');
  const h = api.createHandler({
    env: { GEMINI_API_KEY: 'g-key', GROQ_API_KEY: 'q-key', GEMINI_MODEL: 'gemini-test' },
    fetchImpl: async (url) => {
      const m = sb(url); if (m) return m;
      if (url.includes('generativelanguage.googleapis.com')) return jsonRes(429, { error: 'quota' });
      if (url.includes('api.groq.com')) {
        return jsonRes(200, { choices: [{ message: { content: JSON.stringify({ intent: 'summary' }) } }] });
      }
      return jsonRes(500, {});
    }
  });
  const res = makeRes();
  await h({
    method: 'POST',
    headers: { authorization: 'Bearer <redacted>' },
    body: { kind: 'text', provider: 'gemini', text: 'خلاصه امروز' }
  }, res);
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.json.provider, 'groq');
  assert.strictEqual(res.json.failover, true);
});

test('api/assistant: صدا اگر سهمیه Gemini تمام شود و کلید OpenAI باشد از آن می‌خواند', async () => {
  const sb = makeSupabaseMock('manager');
  const calls = [];
  const h = api.createHandler({
    env: { GEMINI_API_KEY: 'g-key', GEMINI_TTS_MODEL: 'gemini-tts-test', OPENAI_API_KEY: 'o-key' },
    fetchImpl: async (url, init) => {
      const m = sb(url); if (m) return m;
      calls.push(String(url));
      if (url.includes('generativelanguage.googleapis.com')) return jsonRes(429, { error: 'quota' });
      if (url.includes('api.openai.com/v1/audio/speech')) {
        assert.strictEqual(init.headers.Authorization, 'Bearer ' + 'o-key');
        return { ok: true, status: 200, async arrayBuffer() { return new Uint8Array([1, 2, 3]).buffer; } };
      }
      return jsonRes(500, {});
    }
  });
  const res = makeRes();
  await h({
    method: 'POST',
    headers: { authorization: 'Bearer <redacted>' },
    body: { kind: 'tts', text: 'سلام پارسا عزیزم' }
  }, res);
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.headers['content-type'], 'audio/mpeg');
  assert.strictEqual(res.bodyBuffer.length, 3);
  assert.ok(calls.some((u) => u.includes('api.openai.com')));
});

test('api/assistant: صدا اگر سهمیه Gemini تمام شود به ElevenLabs رایگان و بعد Azure می‌رود', async () => {
  const sb = makeSupabaseMock('manager');
  const calls = [];
  const h = api.createHandler({
    env: {
      GEMINI_API_KEY: 'g-key', GEMINI_TTS_MODEL: 'gemini-tts-test',
      ELEVENLABS_API_KEY: 'e-key', AZURE_SPEECH_KEY: 'a-key', AZURE_SPEECH_REGION: 'westeurope',
      OPENAI_API_KEY: 'o-key'
    },
    fetchImpl: async (url, init) => {
      const m = sb(url); if (m) return m;
      calls.push(String(url));
      if (url.includes('generativelanguage.googleapis.com')) return jsonRes(429, { error: 'quota' });
      if (url.includes('api.elevenlabs.io')) {
        assert.strictEqual(init.headers['xi-api-key'], 'e-key');
        const body = JSON.parse(init.body);
        assert.strictEqual(body.model_id, 'eleven_v3');
        assert.strictEqual(body.language_code, 'fa');
        return jsonRes(429, { error: 'quota' });
      }
      if (url.includes('westeurope.tts.speech.microsoft.com')) {
        assert.strictEqual(init.headers['Ocp-Apim-Subscription-Key'], 'a-key');
        assert.match(init.body, /fa-IR-DilaraNeural/);
        assert.match(init.body, /xml:lang='fa-IR'/);
        return { ok: true, status: 200, async arrayBuffer() { return new Uint8Array([4, 5]).buffer; } };
      }
      return jsonRes(500, {});
    }
  });
  const res = makeRes();
  await h({
    method: 'POST',
    headers: { authorization: 'Bearer ' + 'tok' },
    body: { kind: 'tts', text: 'سلام پارسا عزیزم' }
  }, res);
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.headers['content-type'], 'audio/mpeg');
  assert.ok(calls.some((u) => u.includes('api.elevenlabs.io')));
  assert.ok(calls.some((u) => u.includes('tts.speech.microsoft.com')));
  assert.ok(!calls.some((u) => u.includes('api.openai.com')), 'نباید به OpenAI برسد');
});

test('OCR حواله کاغذی: Gemini اول است و در موفقیت کلادفلر اصلاً صدا زده نمی‌شود', async () => {
  const sb = makeSupabaseMock('manager');
  const calls = [];
  const h = api.createHandler({
    env: {
      GEMINI_API_KEY: 'g-key', GEMINI_MODEL: 'gemini-vision-ok',
      CLOUDFLARE_ACCOUNT_ID: 'acct123456', CLOUDFLARE_API_TOKEN: 'cf-token'
    },
    fetchImpl: async (url, init) => {
      const m = sb(url); if (m) return m;
      calls.push(String(url));
      if (url.includes('api.cloudflare.com')) throw new Error('کلادفلر نباید صدا زده شود');
      return jsonRes(200, { candidates: [{ content: { parts: [{ text: JSON.stringify({
        no: '7335', customer: 'همکار', destination: 'یزد', dateShamsi: '1405/10/06',
        lines: [{ name: 'پرادو', code: '201', qty: 5, unit: 'carton', query: '201 پرادو' }]
      }) }] } }] });
    }
  });
  const res = makeRes();
  await h({ method: 'POST', headers: { authorization: 'Bearer ok-tok' },
    body: { kind: 'image', direction: 'outgoing', mimeType: 'image/jpeg', imageBase64: Buffer.from('jpg').toString('base64') } }, res);
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.json.provider, 'gemini');
  assert.strictEqual(res.json.failover, false);
  assert.strictEqual(res.json.data.fields.city, 'یزد');
  assert.strictEqual(res.json.data.lines[0].name, 'پرادو');
  assert.strictEqual(res.json.data.lines[0].code, '201');
  assert.strictEqual(res.json.ocrCap.remainingToday, 10, 'سقف کلادفلر نباید کم شود');
  assert.ok(!calls.some(u => u.includes('api.cloudflare.com')));
});

test('OCR حواله ورودی: خطای Gemini به Moondream می‌رود و سقف روزانه کم می‌شود', async () => {
  const sb = makeSupabaseMock('manager');
  const calls = [];
  const h = api.createHandler({
    env: {
      GEMINI_API_KEY: 'g-key', GEMINI_MODEL: 'gemini-vision-ok',
      CLOUDFLARE_ACCOUNT_ID: 'acct123456', CLOUDFLARE_API_TOKEN: 'cf-secret-token'
    },
    fetchImpl: async (url, init) => {
      const m = sb(url); if (m) return m;
      calls.push({ url: String(url), init });
      if (url.includes('generativelanguage.googleapis.com')) return jsonRes(429, { error: 'quota' });
      if (url.includes('api.cloudflare.com')) {
        assert.ok(url.includes('/ai/run/@cf/moondream/moondream3.1-9B-A2B'), url);
        assert.ok(!url.includes('cf-secret-token'), 'توکن نباید در URL باشد');
        assert.strictEqual(init.headers.Authorization, 'Bearer cf-secret-token');
        const body = JSON.parse(init.body);
        assert.strictEqual(body.task, 'query');
        assert.strictEqual(body.reasoning, false);
        assert.ok(body.image.startsWith('data:image/jpeg;base64,'));
        assert.match(body.question, /ورودی/);
        return jsonRes(200, { success: true, result: { answer: JSON.stringify({
          no: 'IN-9', supplier: 'کاشی امین', dateShamsi: '1405/10/06',
          lines: [{ name: 'آبادیس', code: 'AM1', qty: 12, unit: 'carton' }]
        }) } });
      }
      return jsonRes(500, {});
    }
  });
  const res = makeRes();
  await h({ method: 'POST', headers: { authorization: 'Bearer ok-tok' },
    body: { kind: 'image', direction: 'incoming', mimeType: 'image/jpeg', imageBase64: Buffer.from('jpg').toString('base64') } }, res);
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.json.provider, 'cloudflare');
  assert.strictEqual(res.json.failover, true);
  assert.strictEqual(res.json.data.direction, 'incoming');
  assert.strictEqual(res.json.data.fields.supplier, 'کاشی امین');
  assert.strictEqual(res.json.ocrCap.usedToday, 1);
  assert.strictEqual(res.json.ocrCap.remainingToday, 9);
});

test('OCR کلادفلر: سقف روزانه سخت حداکثر ۱۰ است و بعد از تمام‌شدن صدا زده نمی‌شود', async () => {
  assert.strictEqual(api._internals.cloudflareOcrDailyLimit({}), 10);
  assert.strictEqual(api._internals.cloudflareOcrDailyLimit({ CLOUDFLARE_OCR_DAILY_LIMIT: '3' }), 3);
  assert.strictEqual(api._internals.cloudflareOcrDailyLimit({ CLOUDFLARE_OCR_DAILY_LIMIT: '999' }), 10);
  assert.strictEqual(api._internals.cloudflareOcrDailyLimit({ CLOUDFLARE_OCR_DAILY_LIMIT: '0' }), 0);

  const sb = makeSupabaseMock('manager');
  let cfCalls = 0;
  const h = api.createHandler({
    env: {
      CLOUDFLARE_ACCOUNT_ID: 'acct123456', CLOUDFLARE_API_TOKEN: 'cf-token',
      CLOUDFLARE_OCR_DAILY_LIMIT: '2'
    },
    fetchImpl: async (url) => {
      const m = sb(url); if (m) return m;
      if (url.includes('api.cloudflare.com')) {
        cfCalls++;
        return jsonRes(200, { result: { answer: '{"no":"1","lines":[]}' } });
      }
      return jsonRes(500, {});
    }
  });
  const req = () => ({ method: 'POST', headers: { authorization: 'Bearer ok-tok' },
    body: { kind: 'image', direction: 'outgoing', mimeType: 'image/png', imageBase64: Buffer.from('png').toString('base64') } });
  for (let i = 0; i < 2; i++) {
    const r = makeRes(); await h(req(), r);
    assert.strictEqual(r.statusCode, 200);
    assert.strictEqual(r.json.ocrCap.remainingToday, 1 - i);
  }
  const blocked = makeRes(); await h(req(), blocked);
  assert.strictEqual(blocked.statusCode, 503);
  assert.strictEqual(blocked.json.ocrCap.remainingToday, 0);
  assert.match(blocked.json.error, /کاشی‌چین/);
  assert.strictEqual(cfCalls, 2, 'بعد از سقف نباید تماس تازه‌ای با کلادفلر گرفته شود');
});

test('OCR بدون هیچ کلیدی 503 تمیز و با سقف نمایشی برمی‌گردد', async () => {
  const sb = makeSupabaseMock('manager');
  const h = api.createHandler({ env: {}, fetchImpl: async (u) => sb(u) });
  const res = makeRes();
  await h({ method: 'POST', headers: { authorization: 'Bearer ok-tok' },
    body: { kind: 'image', mimeType: 'image/jpeg', imageBase64: 'AAAA' } }, res);
  assert.strictEqual(res.statusCode, 503);
  assert.strictEqual(res.json.notConfigured, true);
  assert.strictEqual(res.json.ocrCap.limit, 10);
});

test('OCR OpenRouter: با کلید ولی بدون فعال‌سازی صریح خاموش است و صدا زده نمی‌شود', async () => {
  const sb = makeSupabaseMock('manager');
  const calls = [];
  const h = api.createHandler({
    env: {
      GEMINI_API_KEY: 'g-key', GEMINI_MODEL: 'gemini-vision-ok',
      OPENROUTER_API_KEY: 'or-secret',
      CLOUDFLARE_ACCOUNT_ID: 'acct123456', CLOUDFLARE_API_TOKEN: 'cf-token'
    },
    fetchImpl: async (url) => {
      const m = sb(url); if (m) return m;
      calls.push(String(url));
      if (url.includes('openrouter.ai')) throw new Error('OpenRouter خاموش نباید صدا زده شود');
      if (url.includes('generativelanguage.googleapis.com')) return jsonRes(429, { error: 'quota' });
      return jsonRes(200, { result: { answer: '{"no":"55","lines":[]}' } });
    }
  });
  const res = makeRes();
  await h({ method: 'POST', headers: { authorization: 'Bearer ok-tok' },
    body: { kind: 'image', mimeType: 'image/jpeg', imageBase64: Buffer.from('jpg').toString('base64') } }, res);
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.json.provider, 'cloudflare');
  assert.strictEqual(res.json.ocrLimits.openrouter.enabled, false);
  assert.ok(!calls.some(u => u.includes('openrouter.ai')));
});

test('OCR OpenRouter فعال: دوم است، مدل رایگان پیش‌فرض، و کلادفلر مصرف نمی‌شود', async () => {
  const sb = makeSupabaseMock('manager');
  const calls = [];
  const h = api.createHandler({
    env: {
      GEMINI_API_KEY: 'g-key', GEMINI_MODEL: 'gemini-vision-ok',
      OPENROUTER_API_KEY: 'or-secret', OPENROUTER_OCR_ENABLED: '1',
      CLOUDFLARE_ACCOUNT_ID: 'acct123456', CLOUDFLARE_API_TOKEN: 'cf-token'
    },
    fetchImpl: async (url, init) => {
      const m = sb(url); if (m) return m;
      calls.push(String(url));
      if (url.includes('generativelanguage.googleapis.com')) return jsonRes(503, { error: 'down' });
      if (url.includes('api.cloudflare.com')) throw new Error('کلادفلر نباید مصرف شود');
      if (url.includes('openrouter.ai')) {
        assert.strictEqual(url, 'https://openrouter.ai/api/v1/chat/completions');
        assert.strictEqual(init.headers.Authorization, 'Bearer or-secret');
        const body = JSON.parse(init.body);
        assert.strictEqual(body.model, 'nvidia/nemotron-3.5-super-vl:free');
        assert.strictEqual(body.messages[0].content[1].type, 'image_url');
        assert.ok(body.messages[0].content[1].image_url.url.startsWith('data:image/jpeg;base64,'));
        return jsonRes(200, { choices: [{ message: { content: JSON.stringify({
          no: '88', customer: 'رضایی', city: 'یزد',
          lines: [{ name: 'آبادیس', code: 'AM1', qty: 3, unit: 'carton' }]
        }) } }] });
      }
      return jsonRes(500, {});
    }
  });
  const res = makeRes();
  await h({ method: 'POST', headers: { authorization: 'Bearer ok-tok' },
    body: { kind: 'image', direction: 'outgoing', mimeType: 'image/jpeg', imageBase64: Buffer.from('jpg').toString('base64') } }, res);
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.json.provider, 'openrouter');
  assert.strictEqual(res.json.failover, true);
  assert.strictEqual(res.json.ocrCap.remainingToday, 10, 'سقف کلادفلر دست‌نخورده بماند');
  assert.strictEqual(res.json.ocrLimits.openrouter.remainingToday, 49);
  assert.ok(!calls.some(u => u.includes('api.cloudflare.com')));
});

test('OCR OpenRouter: مدل قابل تنظیم و حدود ۲۰/دقیقه و ۵۰/روز ثابت‌اند', async () => {
  assert.strictEqual(api._internals.OPENROUTER_OCR_MINUTE_LIMIT, 20);
  assert.strictEqual(api._internals.OPENROUTER_OCR_DAILY_LIMIT, 50);
  assert.strictEqual(api._internals.OPENROUTER_OCR_MODEL_DEFAULT, 'nvidia/nemotron-3.5-super-vl:free');
  const sb = makeSupabaseMock('manager');
  let seenModel = '';
  const h = api.createHandler({
    env: { OPENROUTER_API_KEY: 'or-key', OPENROUTER_OCR_ENABLED: '1', OPENROUTER_VISION_MODEL: 'custom/vision:free' },
    fetchImpl: async (url, init) => {
      const m = sb(url); if (m) return m;
      seenModel = JSON.parse(init.body).model;
      return jsonRes(200, { choices: [{ message: { content: '{"no":"9","lines":[]}' } }] });
    }
  });
  const res = makeRes();
  await h({ method: 'POST', headers: { authorization: 'Bearer ok-tok' },
    body: { kind: 'image', mimeType: 'image/png', imageBase64: Buffer.from('png').toString('base64') } }, res);
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(seenModel, 'custom/vision:free');
});
