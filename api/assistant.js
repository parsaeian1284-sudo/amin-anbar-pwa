/* ============================================================
   api/assistant.js — Vercel Serverless Function
   دستیار آنلاین دو-موتوره (Gemini + Groq) با Failover خودکار
   - کلیدها فقط در Environment Variables ورسل ذخیره می‌شوند:
       GEMINI_API_KEY   (اختیاری — برای متن + موتور اول خواندن عکس حواله کاغذی)
       CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN (اختیاری — فقط پشتیبان OCR با
                         Moondream ‏@cf/moondream/moondream3.1-9B-A2B؛ سهمیه کاشی‌چین مهم‌تر است)
       CLOUDFLARE_OCR_DAILY_LIMIT (اختیاری — سقف روزانه پشتیبان کلادفلر برای این پروژه؛
                         پیش‌فرض و سقف سخت 10، مقدار کمتر/0 مجاز، بیشتر از 10 به 10 بریده می‌شود)
       OPENROUTER_API_KEY + OPENROUTER_OCR_ENABLED=1 (اختیاری — پشتیبان دوم OCR؛
                         پیش‌فرض خاموش، چون endpoint رایگان برای داده محرمانه/شخصی مناسب نیست
                         و حواله نام/تلفن مشتری دارد؛ فقط با فعال‌سازی صریح مدیر روشن می‌شود)
       OPENROUTER_VISION_MODEL (اختیاری — پیش‌فرض nvidia/nemotron-3.5-super-vl:free)
       GROQ_API_KEY     (اختیاری — سریع با سهمیه روزانه بالا)
       GEMINI_MODEL     (اختیاری — پیش‌فرض زنجیره خودکار)
       GEMINI_TTS_MODEL (اختیاری — پیش‌فرض زنجیره صدای فارسی MOBO)
       GEMINI_TTS_VOICE (اختیاری — پیش‌فرض Kore)
       GROQ_MODEL       (اختیاری — پیش‌فرض زنجیره خودکار)
       ELEVENLABS_API_KEY (اختیاری — پشتیبان رایگان صدای فارسی، پلن رایگان بدون کارت؛
                         فارسی در eleven_v3. ELEVENLABS_VOICE_ID / ELEVENLABS_TTS_MODEL اختیاری)
       AZURE_SPEECH_KEY + AZURE_SPEECH_REGION (اختیاری — پشتیبان رایگان صدای فارسی
                         Azure F0 با صدای fa-IR-DilaraNeural؛ AZURE_TTS_VOICE اختیاری)
       OPENAI_API_KEY   (اختیاری — پشتیبان صدای فارسی اگر سهمیه Gemini تمام شد؛
                         Groq صدای فارسی ندارد، پس زنجیره صدا:
                         Gemini ← ElevenLabs ← Azure ← OpenAI ← آفلاین)
       AI_PRIMARY       (اختیاری — 'gemini' یا 'groq'، پیش‌فرض 'gemini')
       SUPABASE_URL     (اختیاری — پیش‌فرض پروژه انبار امین)
       SUPABASE_ANON_KEY (اختیاری — کلید عمومی پروژه)
       CLOUD_WAREHOUSE_ID (اختیاری — پیش‌فرض 'amin')
   - احراز هویت اجباری (fail-closed): فقط مدیر احراز هویت‌شده در Supabase.
   ============================================================ */
'use strict';

const DEFAULT_SUPABASE_URL = 'https://bhyuhfmtiuigbmmzsvqb.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_P4yWo8NxfUh59HN342r0Og_ZU9KjVpG';
const DEFAULT_WAREHOUSE_ID = 'amin';

const DEFAULT_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash'
];
const DEFAULT_GROQ_MODELS = [
  'llama-3.3-70b-versatile',
  'llama-3.1-8b-instant'
];
// مدل‌های پیشین TTS در ۱۸ دسامبر ۲۰۲۶ خاموش شدند؛ زنجیره فعلی برای پاسخ صوتی کوتاه و کم‌تأخیر.
const DEFAULT_GEMINI_TTS_MODELS = [
  'gemini-3.8-flash-lite-tts',
  'gemini-3.8-flash-tts'
];

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BASE64_CHARS = 5_500_000; // ~4 MB باینری
const MAX_TEXT_CHARS = 1200;
const MAX_TTS_CHARS = 240;
const MAX_TTS_AUDIO_BASE64_CHARS = 4_000_000;
const MAX_CATALOG_ITEMS = 160;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 30;
const CLOUDFLARE_OCR_DAILY_LIMIT_DEFAULT = 10;
const CLOUDFLARE_OCR_DAILY_LIMIT_HARD_MAX = 10;
const OPENROUTER_OCR_MODEL_DEFAULT = 'nvidia/nemotron-3.5-super-vl:free';
const OPENROUTER_OCR_MINUTE_LIMIT = 20;
const OPENROUTER_OCR_DAILY_LIMIT = 50;

const ALLOWED_INTENTS = new Set([
  'help', 'summary', 'low_stock', 'stock_query',
  'wb_fill', 'wb_add_line', 'wb_status', 'wb_submit', 'wb_clear', 'wb_exit',
  'loading', 'search_waybill', 'search_incoming',
  'daily_report', 'send_message', 'reply'
]);

const SYSTEM_PROMPT_TEXT = [
  'تو دستیار هوشمند یک انبار کاشی و سرامیک در ایران (انبار امین میبد) هستی.',
  'وظیفه تو فقط تبدیل پیام فارسی/محاوره‌ای/دارای غلط تایپی کاربر به یک آبجکت JSON معتبر است (بدون markdown و بدون توضیح اضافه).',
  'هیچ‌گاه شماره تلفن یا placeholderهایی مثل __PHONE_1__ را تغییر نده و عیناً حفظ کن.',
  'ساختار JSON خروجی باید دقیقاً یکی از intentهای زیر باشد:',
  '1) استعلام کالا: {"intent":"stock_query","query":"نام یا کد یا سایز و درجه کالا","includeArchived":false}',
  '2) کم‌موجودها: {"intent":"low_stock","threshold":null یا عدد متر}',
  '3) خلاصه امروز: {"intent":"summary"}',
  '4) راهنما: {"intent":"help"}',
  '5) پر کردن/شروع فرم حواله خروجی: {"intent":"wb_fill","fields":{"no":"","customer":"","phone":"","city":"","colleague":"","driverName":"","driverPhone":"","driverInfo":"","dateShamsi":"","time":"","reason":"","isBreak":false},"lines":[{"qty":10,"unit":"carton|m2|sheet","query":"نام یا کد و درجه"}],"wantSubmit":false}',
  '6) افزودن ردیف کالا به فرم حواله فعلی: {"intent":"wb_add_line","lines":[{"qty":10,"unit":"carton|m2|sheet","query":"..."}]}',
  '7) وضعیت کادرهای خالی فرم حواله: {"intent":"wb_status"}',
  '8) درخواست ثبت حواله: {"intent":"wb_submit"}',
  '9) پاک کردن فرم حواله: {"intent":"wb_clear"}',
  '10) خروج از حالت حواله: {"intent":"wb_exit"}',
  '11) بارگیری: {"intent":"loading","mode":"list|open","ref":"شماره حواله یا خالی","query":"نام مشتری یا شماره","lines":[{"qty":2,"unit":"carton|m2|sheet","query":"..."}]}',
  '12) جستجوی حواله خروجی: {"intent":"search_waybill","ref":"","query":"","timeFilter":"|today|yesterday|month","autoPrint":false}',
  '13) جستجوی حواله/رسید ورودی: {"intent":"search_incoming","ref":"","query":"","timeFilter":"|today|yesterday|month"}',
  '14) گزارش موجودی روزانه: {"intent":"daily_report","action":"view|print|channel|send","from":null,"to":null,"size":"","grade":"","brand":"|امین|حافظ|سایر","recipient":{"phoneRaw":"","name":"","toCustomer":false,"via":"|whatsapp|sms|channel"}}',
  '15) ارسال حواله یا موجودی یک کالا برای مشتری: {"intent":"send_message","target":"waybill|item","ref":"","query":"","recipient":{"phoneRaw":"","name":"","toCustomer":false,"via":"|whatsapp|sms"}}',
  '16) پاسخ گفتگویی کوتاه (فقط وقتی هیچ‌کدام از موارد بالا نیست): {"intent":"reply","message":"پاسخ کوتاه و مفید فارسی"}',
  'قواعد مهم:',
  '- فقط فیلدهای پرشده را مقدار بده؛ فیلدهای ناموجود را خالی بگذار یا نیاور.',
  '- اگر لیست کاتالوگ کالا داده شده و کاربر نام طرح را با غلط املایی نوشته، در query نام/کد دقیق‌ترین طرح کاتالوگ را بنویس (اما اگر درجه نگفته، درجه اضافه نکن تا برنامه برای رفع ابهام بپرسد).',
  '- اعداد گفتاری فارسی (مثل «درجه یک»، «بیست کارتن»، «صد و پنجاه متر») را به رقم انگلیسی تبدیل کن.',
  '- dateShamsi را اگر گفته شد به شکل YYYY/MM/DD (مثل 1405/09/17) بده.',
  '- واحدها فقط یکی از carton (کارتن)، m2 (متر مربع/متراژ)، sheet (برگ/عدد/شیت) باشد.'
].join('\n');

const CLOUDFLARE_OCR_MODEL = '@cf/moondream/moondream3.1-9B-A2B';

function imagePrompt(direction) {
  const incoming = direction === 'incoming';
  return [
    'این تصویر یک حواله کاغذی ' + (incoming ? 'ورودی (خرید/رسید از شرکت یا تأمین‌کننده)' : 'خروجی (فروش/ارسال برای مشتری)') + ' کاشی و سرامیک است.',
    'اطلاعات خوانا را استخراج کن و فقط یک JSON معتبر (بدون markdown و توضیح اضافه) با این ساختار برگردان:',
    '{"no":"","dateShamsi":"","time":"","customer":"","supplier":"","phone":"","city":"","destination":"","colleague":"","driverName":"","driverPhone":"","driverInfo":"","isBreak":false,"reason":"","notes":"","lines":[{"name":"نام طرح","code":"کد طرح","qty":0,"unit":"carton|m2|sheet","query":"کد یا نام طرح + سایز + درجه"}]}',
    'قواعد:',
    incoming
      ? '- نام شرکت/تأمین‌کننده را در supplier بگذار؛ customer را خالی بگذار مگر نام خریدار جداگانه نوشته شده باشد.'
      : '- نام مشتری را در customer و شهر/مقصد ارسال را در city و destination بگذار.',
    '- هر چیزی که در تصویر نیست یا ناخواناست را خالی بگذار؛ هرگز عدد یا نام حدسی نساز.',
    '- همه ارقام را به انگلیسی تبدیل کن.',
    '- تاریخ شمسی را به فرمت YYYY/MM/DD بنویس (اگر بود).',
    '- برای هر ردیف کالا نام و کد را جدا بنویس و query را از کد + نام + سایز + درجه بساز.',
    '- اگر لیست کاتالوگ داده شده و کد/نام با یکی از اقلام می‌خواند، نام و کد درست کاتالوگ را بگذار.',
    '- در notes فقط اگر بخشی ناخوانا یا مشکوک بود خیلی کوتاه به فارسی تذکر بده.'
  ].join('\n');
}

function uniqueModels(custom, defaults) {
  const out = [];
  const push = (m) => {
    const s = String(m || '').trim();
    if (s && !out.includes(s)) out.push(s);
  };
  if (custom) String(custom).split(',').forEach(push);
  defaults.forEach(push);
  return out;
}

function stripJsonFence(text) {
  const s = String(text || '').trim();
  const m = s.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (m) return m[1].trim();
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start !== -1 && end > start) return s.slice(start, end + 1);
  return s;
}

function safeParseJson(text) {
  try {
    const obj = JSON.parse(stripJsonFence(text));
    return (obj && typeof obj === 'object' && !Array.isArray(obj)) ? obj : null;
  } catch (e) {
    return null;
  }
}

function formatCatalog(catalog) {
  if (!Array.isArray(catalog) || !catalog.length) return '';
  const rows = catalog.slice(0, MAX_CATALOG_ITEMS).map((it) => {
    if (!it || typeof it !== 'object') return '';
    const parts = [];
    if (it.code) parts.push(String(it.code).slice(0, 24));
    if (it.name) parts.push(String(it.name).slice(0, 48));
    if (it.size) parts.push(String(it.size).slice(0, 16));
    if (it.grade) parts.push('د' + String(it.grade).replace(/^درجه\s*/, '').slice(0, 12));
    if (it.brand) parts.push(String(it.brand).slice(0, 16));
    if (Number(it.m2PerCarton) > 0) parts.push('هرکارتن=' + Number(it.m2PerCarton) + 'متر');
    if (Number(it.cartonsPerPallet) > 0) parts.push('هرپالت=' + Number(it.cartonsPerPallet) + 'کارتن');
    if (Number(it.sheetsPerCarton) > 0) parts.push('هرکارتن=' + Number(it.sheetsPerCarton) + 'برگ');
    if (Number.isFinite(Number(it.stockM2))) parts.push('موجودی=' + Number(it.stockM2) + 'متر');
    if (Array.isArray(it.locations) && it.locations.length) {
      parts.push('جایگاه‌ها=' + it.locations.slice(0, 8).map((s) => {
        if (!s || typeof s !== 'object') return '';
        return String(s.code || '').slice(0, 8) + ':' + (Number(s.m2) || 0) + 'متر';
      }).filter(Boolean).join('،'));
    }
    return parts.join('|');
  }).filter(Boolean);
  return rows.length ? ('کاتالوگ کالاها (کد|نام|سایز|درجه|برند|مشخصات طرح و جایگاه‌ها):\n' + rows.join('\n')) : '';
}

function sanitizeLine(l) {
  if (!l || typeof l !== 'object') return null;
  const qty = Number(l.qty);
  const name = String(l.name || '').trim().slice(0, 80);
  const code = String(l.code || '').trim().slice(0, 40);
  const query = String(l.query || [code, name].filter(Boolean).join(' ') || '').trim().slice(0, 120);
  if (!(qty > 0) || !Number.isFinite(qty) || !query) return null;
  const uRaw = String(l.unit || 'carton').toLowerCase().trim();
  const unit = (uRaw === 'm2' || uRaw === 'sheet' || uRaw === 'متر' || uRaw === 'متر مربع') ? (uRaw.startsWith('متر') ? 'm2' : uRaw)
    : ((uRaw === 'برگ' || uRaw === 'عدد' || uRaw === 'شیت') ? 'sheet' : 'carton');
  const out = { qty, unit, query };
  if (name) out.name = name;
  if (code) out.code = code;
  return out;
}

function sanitizeFields(f) {
  const out = {};
  if (!f || typeof f !== 'object') return out;
  const strKeys = ['no', 'customer', 'supplier', 'phone', 'city', 'destination', 'colleague', 'driverName', 'driverPhone', 'driverInfo', 'dateShamsi', 'time', 'reason', 'notes'];
  for (const k of strKeys) {
    const v = String(f[k] == null ? '' : f[k]).trim().slice(0, 120);
    if (v) out[k] = v;
  }
  if (f.isBreak === true) out.isBreak = true;
  return out;
}

function sanitizeTextPlan(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const intent = String(raw.intent || '').trim();
  if (!ALLOWED_INTENTS.has(intent)) return null;
  const plan = { intent };
  if (raw.query != null) plan.query = String(raw.query).trim().slice(0, 200);
  if (raw.ref != null) plan.ref = String(raw.ref).trim().slice(0, 40);
  if (raw.includeArchived === true) plan.includeArchived = true;
  if (raw.threshold !== undefined && raw.threshold !== null && raw.threshold !== '') {
    const th = Number(raw.threshold);
    if (Number.isFinite(th) && th >= 0) plan.threshold = th;
  }
  if (intent === 'wb_fill') {
    plan.fields = sanitizeFields(raw.fields);
    plan.lines = Array.isArray(raw.lines) ? raw.lines.map(sanitizeLine).filter(Boolean).slice(0, 30) : [];
    plan.wantSubmit = raw.wantSubmit === true;
    plan.openForm = true;
  }
  if (intent === 'wb_add_line') {
    plan.lines = Array.isArray(raw.lines) ? raw.lines.map(sanitizeLine).filter(Boolean).slice(0, 30) : [];
    if (!plan.lines.length) return null;
  }
  if (intent === 'loading') {
    plan.mode = raw.mode === 'open' ? 'open' : 'list';
    plan.lines = Array.isArray(raw.lines) ? raw.lines.map(sanitizeLine).filter(Boolean).slice(0, 20) : [];
  }
  if (intent === 'search_waybill' || intent === 'search_incoming') {
    const tf = String(raw.timeFilter || '').trim();
    plan.timeFilter = (tf === 'today' || tf === 'yesterday' || tf === 'month') ? tf : '';
    if (raw.autoPrint === true) plan.autoPrint = true;
  }
  if (intent === 'daily_report') {
    const act = String(raw.action || 'view').trim();
    plan.action = ['view', 'print', 'channel', 'send'].includes(act) ? act : 'view';
    plan.from = (raw.from != null && raw.from !== '' && Number.isFinite(Number(raw.from))) ? Number(raw.from) : null;
    plan.to = (raw.to != null && raw.to !== '' && Number.isFinite(Number(raw.to))) ? Number(raw.to) : null;
    plan.size = String(raw.size || '').trim().slice(0, 24);
    plan.grade = String(raw.grade || '').trim().slice(0, 24);
    const br = String(raw.brand || '').trim();
    plan.brand = (br === 'امین' || br === 'حافظ' || br === 'سایر') ? br : '';
  }
  if (intent === 'send_message') {
    plan.target = raw.target === 'waybill' ? 'waybill' : 'item';
  }
  if ((intent === 'daily_report' || intent === 'send_message') && raw.recipient && typeof raw.recipient === 'object') {
    const via = String(raw.recipient.via || '').trim();
    plan.recipient = {
      phoneRaw: String(raw.recipient.phoneRaw || raw.recipient.phone || '').trim().slice(0, 40),
      name: String(raw.recipient.name || '').trim().slice(0, 80),
      toCustomer: raw.recipient.toCustomer === true,
      via: ['whatsapp', 'sms', 'channel'].includes(via) ? via : ''
    };
  }
  if (intent === 'reply') {
    const msg = String(raw.message || '').trim().slice(0, 600);
    if (!msg) return null;
    plan.message = msg;
  }
  return plan;
}

function sanitizeImageResult(raw, direction) {
  if (!raw || typeof raw !== 'object') return null;
  const src = (raw.fields && typeof raw.fields === 'object') ? Object.assign({}, raw, raw.fields) : raw;
  const fields = sanitizeFields(src);
  if (!fields.city && fields.destination) fields.city = fields.destination;
  if (direction === 'incoming' && !fields.supplier && fields.customer) fields.supplier = fields.customer;
  const notes = String(raw.notes || fields.notes || '').trim().slice(0, 300);
  delete fields.notes;
  return {
    direction: direction === 'incoming' ? 'incoming' : 'outgoing',
    fields,
    lines: Array.isArray(raw.lines) ? raw.lines.map(sanitizeLine).filter(Boolean).slice(0, 40) : [],
    notes
  };
}

function imageResultHasData(result) {
  return Boolean(result && ((result.fields && Object.keys(result.fields).length) ||
    (Array.isArray(result.lines) && result.lines.length)));
}

async function fetchWithTimeout(fetchImpl, url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, Object.assign({}, options, { signal: controller.signal }));
  } finally {
    clearTimeout(timer);
  }
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body); } catch (e) { return null; }
  }
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_IMAGE_BASE64_CHARS + 200_000) return { __tooLarge: true };
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (e) { return null; }
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(data));
}

function pcmToWav(pcm, sampleRate) {
  const rate = Number(sampleRate) > 0 ? Math.round(Number(sampleRate)) : 24000;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16); // PCM fmt chunk
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28); // byte rate: mono * 16-bit
  header.writeUInt16LE(2, 32); // block align
  header.writeUInt16LE(16, 34); // bits per sample
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

function sendAudio(res, buffer, contentType) {
  res.statusCode = 200;
  res.setHeader('Content-Type', contentType || 'audio/wav');
  res.setHeader('Content-Length', String(buffer.length));
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(buffer);
}


function cloudflareOcrDailyLimit(env) {
  const raw = env && env.CLOUDFLARE_OCR_DAILY_LIMIT;
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return CLOUDFLARE_OCR_DAILY_LIMIT_DEFAULT;
  }
  const n = Number(raw);
  if (!Number.isFinite(n)) return CLOUDFLARE_OCR_DAILY_LIMIT_DEFAULT;
  return Math.max(0, Math.min(CLOUDFLARE_OCR_DAILY_LIMIT_HARD_MAX, Math.floor(n)));
}

function tehranDateKey(now) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit'
    }).format(now || new Date());
  } catch (e) {
    return (now || new Date()).toISOString().slice(0, 10);
  }
}

function createHandler(opts) {
  opts = opts || {};
  const getEnv = () => opts.env || process.env;
  const fetchImpl = opts.fetchImpl || globalThis.fetch;
  const rateBuckets = new Map();
  const cloudflareOcrDaily = new Map(); // کلید: پروژه|تاریخ تهران — شمارش تلاش‌های پشتیبان کلادفلر
  const openRouterOcrDaily = new Map();
  const openRouterOcrMinute = new Map();

  function checkRateLimit(userId) {
    const now = Date.now();
    const arr = (rateBuckets.get(userId) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
    if (arr.length >= RATE_LIMIT_MAX) {
      rateBuckets.set(userId, arr);
      return false;
    }
    arr.push(now);
    rateBuckets.set(userId, arr);
    return true;
  }

  function cloudflareOcrCapStatus(env) {
    const limit = cloudflareOcrDailyLimit(env);
    const warehouseId = String(env.CLOUD_WAREHOUSE_ID || DEFAULT_WAREHOUSE_ID);
    const date = tehranDateKey();
    const used = cloudflareOcrDaily.get(warehouseId + '|' + date) || 0;
    return {
      limit,
      usedToday: used,
      remainingToday: Math.max(0, limit - used),
      date,
      scope: 'project'
    };
  }

  function reserveCloudflareOcr(env) {
    // قبل از تماس رزرو می‌شود و تلاش ناموفق هم می‌شمارد تا سهمیه کاشی‌چین حفظ شود.
    const status = cloudflareOcrCapStatus(env);
    if (status.remainingToday <= 0) return { ok: false, status };
    const warehouseId = String(env.CLOUD_WAREHOUSE_ID || DEFAULT_WAREHOUSE_ID);
    cloudflareOcrDaily.set(warehouseId + '|' + status.date, status.usedToday + 1);
    // پاک‌سازی کلیدهای روزهای قبل
    for (const key of Array.from(cloudflareOcrDaily.keys())) {
      if (!key.endsWith('|' + status.date)) cloudflareOcrDaily.delete(key);
    }
    return { ok: true, status: cloudflareOcrCapStatus(env) };
  }

  function openRouterOcrStatus(env) {
    const warehouseId = String(env.CLOUD_WAREHOUSE_ID || DEFAULT_WAREHOUSE_ID);
    const date = tehranDateKey();
    const usedToday = openRouterOcrDaily.get(warehouseId + '|' + date) || 0;
    const minuteKey = warehouseId + '|' + Math.floor(Date.now() / 60000);
    const usedMinute = openRouterOcrMinute.get(minuteKey) || 0;
    return {
      enabled: String(env.OPENROUTER_OCR_ENABLED || '').trim() === '1',
      configured: Boolean(String(env.OPENROUTER_API_KEY || '').trim()),
      minuteLimit: OPENROUTER_OCR_MINUTE_LIMIT,
      usedMinute,
      remainingMinute: Math.max(0, OPENROUTER_OCR_MINUTE_LIMIT - usedMinute),
      dailyLimit: OPENROUTER_OCR_DAILY_LIMIT,
      usedToday,
      remainingToday: Math.max(0, OPENROUTER_OCR_DAILY_LIMIT - usedToday),
      date,
      scope: 'project'
    };
  }

  function reserveOpenRouterOcr(env) {
    // حدود رایگان OpenRouter: ~۲۰ در دقیقه و ۵۰ در روز؛ تلاش ناموفق هم می‌شمارد.
    const status = openRouterOcrStatus(env);
    if (status.remainingMinute <= 0 || status.remainingToday <= 0) {
      return { ok: false, status };
    }
    const warehouseId = String(env.CLOUD_WAREHOUSE_ID || DEFAULT_WAREHOUSE_ID);
    openRouterOcrDaily.set(warehouseId + '|' + status.date, status.usedToday + 1);
    const minuteKey = warehouseId + '|' + Math.floor(Date.now() / 60000);
    openRouterOcrMinute.set(minuteKey, status.usedMinute + 1);
    for (const key of Array.from(openRouterOcrDaily.keys())) {
      if (!key.endsWith('|' + status.date)) openRouterOcrDaily.delete(key);
    }
    for (const key of Array.from(openRouterOcrMinute.keys())) {
      if (key !== minuteKey) openRouterOcrMinute.delete(key);
    }
    return { ok: true, status: openRouterOcrStatus(env) };
  }

  async function verifyManager(token, env) {
    if (!token) return { ok: false, status: 401, error: 'نیاز به ورود مدیر است.' };
    const sbUrl = String(env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, '');
    const sbKey = String(env.SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY);
    const whId = String(env.CLOUD_WAREHOUSE_ID || DEFAULT_WAREHOUSE_ID);

    const headers = {
      'apikey': sbKey,
      'Authorization': 'Bearer ' + token,
      'Accept': 'application/json'
    };

    let userRes;
    try {
      userRes = await fetchWithTimeout(fetchImpl, sbUrl + '/auth/v1/user', { method: 'GET', headers }, 5000);
    } catch (e) {
      return { ok: false, status: 502, error: 'خطا در بررسی نشست با سرور.' };
    }
    if (!userRes.ok) return { ok: false, status: 401, error: 'نشست مدیر معتبر نیست یا منقضی شده است.' };
    const user = await userRes.json().catch(() => null);
    if (!user || !user.id) return { ok: false, status: 401, error: 'شناسه کاربر نامعتبر است.' };

    let memRes;
    const memUrl = sbUrl + '/rest/v1/warehouse_memberships?select=role&warehouse_id=eq.' +
      encodeURIComponent(whId) + '&user_id=eq.' + encodeURIComponent(user.id) + '&limit=1';
    try {
      memRes = await fetchWithTimeout(fetchImpl, memUrl, { method: 'GET', headers }, 5000);
    } catch (e) {
      return { ok: false, status: 502, error: 'خطا در بررسی دسترسی مدیر.' };
    }
    if (!memRes.ok) return { ok: false, status: 403, error: 'بررسی عضویت انبار ناموفق بود.' };
    const rows = await memRes.json().catch(() => []);
    const role = Array.isArray(rows) && rows[0] ? rows[0].role : null;
    if (role !== 'manager') return { ok: false, status: 403, error: 'فقط مدیر انبار مجاز به استفاده از دستیار آنلاین است.' };
    return { ok: true, userId: user.id };
  }

  async function callGemini({ apiKey, models, systemPrompt, userText, image, timeoutMs }) {
    let lastError = 'gemini_unavailable';
    let lastStatus = 502;
    for (const model of models) {
      const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent';
      const parts = [{ text: userText }];
      if (image) {
        parts.push({ inline_data: { mime_type: image.mimeType, data: image.data } });
      }
      const body = {
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          maxOutputTokens: image ? 1200 : 500
        }
      };
      try {
        const r = await fetchWithTimeout(fetchImpl, url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey
          },
          body: JSON.stringify(body)
        }, timeoutMs);

        if (!r.ok) {
          lastStatus = r.status;
          lastError = 'gemini_http_' + r.status;
          // روی 404 (مدل بازنشسته) یا 429 (سهمیه مدل) یا 5xx مدل بعدی را امتحان کن
          if (r.status === 404 || r.status === 429 || r.status >= 500) continue;
          break;
        }
        const data = await r.json().catch(() => null);
        const text = data && data.candidates && data.candidates[0] &&
          data.candidates[0].content && Array.isArray(data.candidates[0].content.parts)
          ? data.candidates[0].content.parts.map((p) => p.text || '').join('')
          : '';
        const parsed = safeParseJson(text);
        if (!parsed) {
          lastError = 'gemini_bad_json';
          continue;
        }
        return { ok: true, provider: 'gemini', model, json: parsed };
      } catch (e) {
        lastError = (e && e.name === 'AbortError') ? 'gemini_timeout' : 'gemini_network';
        if (e && e.name === 'AbortError') break; // تایم‌اوت: مدل بعدی همان کندی را تکرار می‌کند؛ سریع‌تر به پشتیبان برو
        lastStatus = 504;
      }
    }
    return { ok: false, provider: 'gemini', status: lastStatus, error: lastError };
  }

  async function callCloudflareOcr({ accountId, apiToken, systemPrompt, userText, image, timeoutMs }) {
    // Workers AI REST: POST /accounts/{account_id}/ai/run/{model}
    // Moondream task=query با image به‌صورت base64 data URI و question؛ خروجی result.answer.
    const url = 'https://api.cloudflare.com/client/v4/accounts/' +
      encodeURIComponent(accountId) + '/ai/run/' + CLOUDFLARE_OCR_MODEL;
    try {
      const r = await fetchWithTimeout(fetchImpl, url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + apiToken
        },
        body: JSON.stringify({
          task: 'query',
          image: 'data:' + image.mimeType + ';base64,' + image.data,
          question: systemPrompt + '\n\n' + userText,
          reasoning: false,
          temperature: 0,
          max_tokens: 1600,
          stream: false
        })
      }, timeoutMs);
      if (!r.ok) {
        return { ok: false, provider: 'cloudflare', status: r.status, error: 'cloudflare_http_' + r.status };
      }
      const data = await r.json().catch(() => null);
      const result = data && typeof data === 'object'
        ? (data.result && typeof data.result === 'object' ? data.result : data)
        : null;
      const text = result
        ? String(result.answer || result.caption || result.description || result.response || '')
        : '';
      const parsed = safeParseJson(text);
      if (!parsed) {
        return { ok: false, provider: 'cloudflare', status: 502, error: 'cloudflare_bad_json' };
      }
      return { ok: true, provider: 'cloudflare', model: CLOUDFLARE_OCR_MODEL, json: parsed };
    } catch (e) {
      return {
        ok: false, provider: 'cloudflare', status: 504,
        error: (e && e.name === 'AbortError') ? 'cloudflare_timeout' : 'cloudflare_network'
      };
    }
  }

  async function callOpenRouterOcr({ apiKey, model, systemPrompt, userText, image, timeoutMs }) {
    // فقط وقتی OPENROUTER_OCR_ENABLED=1 صریحاً فعال شده صدا زده می‌شود:
    // endpoint رایگان برای داده محرمانه/شخصی مناسب نیست و حواله داده مشتری دارد.
    try {
      const r = await fetchWithTimeout(fetchImpl, 'https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + apiKey,
          'X-Title': 'Amin Warehouse MOBO OCR'
        },
        body: JSON.stringify({
          model,
          temperature: 0,
          max_tokens: 1600,
          messages: [{
            role: 'user',
            content: [
              { type: 'text', text: systemPrompt + '\n\n' + userText },
              { type: 'image_url', image_url: { url: 'data:' + image.mimeType + ';base64,' + image.data } }
            ]
          }]
        })
      }, timeoutMs);
      if (!r.ok) {
        return { ok: false, provider: 'openrouter', status: r.status, error: 'openrouter_http_' + r.status };
      }
      const data = await r.json().catch(() => null);
      const content = data && data.choices && data.choices[0] && data.choices[0].message
        ? data.choices[0].message.content : '';
      const text = Array.isArray(content)
        ? content.map((part) => (part && (part.text || part.content)) || '').join('')
        : String(content || '');
      const parsed = safeParseJson(text);
      if (!parsed) {
        return { ok: false, provider: 'openrouter', status: 502, error: 'openrouter_bad_json' };
      }
      return { ok: true, provider: 'openrouter', model, json: parsed };
    } catch (e) {
      return {
        ok: false, provider: 'openrouter', status: 504,
        error: (e && e.name === 'AbortError') ? 'openrouter_timeout' : 'openrouter_network'
      };
    }
  }

  async function callGeminiTts({ apiKey, models, voice, text, timeoutMs }) {
    let lastError = 'gemini_tts_unavailable';
    let lastStatus = 502;
    for (const model of models) {
      const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent';
      const body = {
        contents: [{ role: 'user', parts: [{ text }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: voice || 'Kore' } },
            languageCode: 'fa-IR'
          }
        }
      };
      try {
        const r = await fetchWithTimeout(fetchImpl, url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey
          },
          body: JSON.stringify(body)
        }, timeoutMs);

        if (!r.ok) {
          lastStatus = r.status;
          lastError = 'gemini_tts_http_' + r.status;
          if (r.status === 404 || r.status === 429 || r.status >= 500) continue;
          break;
        }
        const data = await r.json().catch(() => null);
        const parts = data && data.candidates && data.candidates[0] &&
          data.candidates[0].content && Array.isArray(data.candidates[0].content.parts)
          ? data.candidates[0].content.parts
          : [];
        const audioPart = parts.find((p) => p && (p.inlineData || p.inline_data));
        const inline = audioPart ? (audioPart.inlineData || audioPart.inline_data) : null;
        const b64 = inline ? String(inline.data || '').replace(/\s+/g, '') : '';
        const mimeType = inline ? String(inline.mimeType || inline.mime_type || '').trim() : '';
        if (!b64 || b64.length > MAX_TTS_AUDIO_BASE64_CHARS || !/^[A-Za-z0-9+/=]+$/.test(b64)) {
          lastError = 'gemini_tts_bad_audio';
          continue;
        }
        const raw = Buffer.from(b64, 'base64');
        if (!raw.length) {
          lastError = 'gemini_tts_bad_audio';
          continue;
        }
        const lowerMime = mimeType.toLowerCase();
        if (lowerMime.startsWith('audio/wav') || lowerMime.startsWith('audio/x-wav') ||
            raw.subarray(0, 4).toString('ascii') === 'RIFF') {
          return { ok: true, provider: 'gemini', model, buffer: raw, contentType: 'audio/wav' };
        }
        if (lowerMime.includes('l16') || lowerMime.includes('pcm')) {
          const rateMatch = lowerMime.match(/rate\s*=\s*(\d+)/);
          return {
            ok: true,
            provider: 'gemini',
            model,
            buffer: pcmToWav(raw, rateMatch ? Number(rateMatch[1]) : 24000),
            contentType: 'audio/wav'
          };
        }
        if (lowerMime.startsWith('audio/')) {
          return { ok: true, provider: 'gemini', model, buffer: raw, contentType: mimeType };
        }
        lastError = 'gemini_tts_bad_audio';
      } catch (e) {
        lastError = (e && e.name === 'AbortError') ? 'gemini_tts_timeout' : 'gemini_tts_network';
        if (e && e.name === 'AbortError') break; // تایم‌اوت: مدل بعدی همان کندی را تکرار می‌کند؛ سریع‌تر به پشتیبان برو
        lastStatus = 504;
      }
    }
    return { ok: false, provider: 'gemini', status: lastStatus, error: lastError };
  }

  async function callGroq({ apiKey, models, systemPrompt, userText, timeoutMs }) {
    let lastError = 'groq_unavailable';
    let lastStatus = 502;
    for (const model of models) {
      const body = {
        model,
        temperature: 0.1,
        max_tokens: 500,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userText }
        ]
      };
      try {
        const r = await fetchWithTimeout(fetchImpl, 'https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + apiKey
          },
          body: JSON.stringify(body)
        }, timeoutMs);

        if (!r.ok) {
          lastStatus = r.status;
          lastError = 'groq_http_' + r.status;
          if (r.status === 404 || r.status === 429 || r.status >= 500) continue;
          break;
        }
        const data = await r.json().catch(() => null);
        const text = data && data.choices && data.choices[0] &&
          data.choices[0].message ? data.choices[0].message.content : '';
        const parsed = safeParseJson(text);
        if (!parsed) {
          lastError = 'groq_bad_json';
          continue;
        }
        return { ok: true, provider: 'groq', model, json: parsed };
      } catch (e) {
        lastError = (e && e.name === 'AbortError') ? 'groq_timeout' : 'groq_network';
        if (e && e.name === 'AbortError') break; // تایم‌اوت: مدل بعدی همان کندی را تکرار می‌کند؛ سریع‌تر به پشتیبان برو
        lastStatus = 504;
      }
    }
    return { ok: false, provider: 'groq', status: lastStatus, error: lastError };
  }

  function escapeXml(value) {
    return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }

  async function callElevenLabsTts({ apiKey, voiceId, model, text, timeoutMs }) {
    // پلن رایگان ElevenLabs: API فعال است، فارسی در مدل eleven_v3 پشتیبانی می‌شود.
    try {
      const r = await fetchWithTimeout(fetchImpl,
        'https://api.elevenlabs.io/v1/text-to-speech/' + encodeURIComponent(voiceId) +
          '?output_format=mp3_44100_128', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'xi-api-key': apiKey },
          body: JSON.stringify({ text, model_id: model, language_code: 'fa' })
        }, timeoutMs);
      if (!r.ok) return { ok: false, provider: 'elevenlabs', status: r.status, error: 'elevenlabs_tts_http_' + r.status };
      const audio = Buffer.from(await r.arrayBuffer());
      if (!audio.length) return { ok: false, provider: 'elevenlabs', status: 502, error: 'elevenlabs_tts_bad_audio' };
      return { ok: true, provider: 'elevenlabs', model, buffer: audio, contentType: 'audio/mpeg' };
    } catch (e) {
      return { ok: false, provider: 'elevenlabs', status: 504,
        error: (e && e.name === 'AbortError') ? 'elevenlabs_tts_timeout' : 'elevenlabs_tts_network' };
    }
  }

  async function callAzureTts({ apiKey, region, voice, text, timeoutMs }) {
    // Azure AI Speech رایگان F0: صدای فارسی fa-IR-DilaraNeural / fa-IR-FaridNeural.
    const ssml = "<speak version='1.0' xml:lang='fa-IR'><voice name='" +
      escapeXml(voice) + "'>" + escapeXml(text) + '</voice></speak>';
    try {
      const r = await fetchWithTimeout(fetchImpl,
        'https://' + region + '.tts.speech.microsoft.com/cognitiveservices/v1', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/ssml+xml',
            'Ocp-Apim-Subscription-Key': apiKey,
            'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3'
          },
          body: ssml
        }, timeoutMs);
      if (!r.ok) return { ok: false, provider: 'azure', status: r.status, error: 'azure_tts_http_' + r.status };
      const audio = Buffer.from(await r.arrayBuffer());
      if (!audio.length) return { ok: false, provider: 'azure', status: 502, error: 'azure_tts_bad_audio' };
      return { ok: true, provider: 'azure', model: voice, buffer: audio, contentType: 'audio/mpeg' };
    } catch (e) {
      return { ok: false, provider: 'azure', status: 504,
        error: (e && e.name === 'AbortError') ? 'azure_tts_timeout' : 'azure_tts_network' };
    }
  }

  async function callOpenAiTts({ apiKey, text, timeoutMs }) {
    // پشتیبان صدا وقتی سهمیه Gemini تمام شود؛ فقط اگر کلیدش در Vercel باشد.
    let lastError = 'openai_tts_unavailable';
    let lastStatus = 502;
    for (const attempt of [
      { model: 'gpt-4o-mini-tts', voice: 'coral', instructions: true },
      { model: 'tts-1', voice: 'coral', instructions: false }
    ]) {
      const body = { model: attempt.model, input: text, voice: attempt.voice, response_format: 'mp3' };
      if (attempt.instructions) {
        body.instructions = 'Speak in Persian (Farsi) with a warm, friendly, cheerful tone, clear and natural, at a comfortable pace.';
      }
      try {
        const r = await fetchWithTimeout(fetchImpl, 'https://api.openai.com/v1/audio/speech', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey },
          body: JSON.stringify(body)
        }, timeoutMs);
        if (!r.ok) {
          lastStatus = r.status;
          lastError = 'openai_tts_http_' + r.status;
          if (r.status === 400 || r.status === 403 || r.status === 404 || r.status === 429 || r.status >= 500) continue;
          break;
        }
        const audio = Buffer.from(await r.arrayBuffer());
        if (!audio.length) { lastError = 'openai_tts_bad_audio'; continue; }
        return { ok: true, provider: 'openai', model: attempt.model, buffer: audio, contentType: 'audio/mpeg' };
      } catch (e) {
        lastError = (e && e.name === 'AbortError') ? 'openai_tts_timeout' : 'openai_tts_network';
        if (e && e.name === 'AbortError') break; // تایم‌اوت: مدل بعدی همان کندی را تکرار می‌کند؛ سریع‌تر به پشتیبان برو
        lastStatus = 504;
      }
    }
    return { ok: false, provider: 'openai', status: lastStatus, error: lastError };
  }

  async function handler(req, res) {
    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.setHeader('Allow', 'GET, POST, OPTIONS');
      res.end();
      return;
    }

    const env = getEnv();
    const geminiKey = String(env.GEMINI_API_KEY || '').trim();
    const cloudflareAccountId = String(env.CLOUDFLARE_ACCOUNT_ID || '').trim();
    const cloudflareApiToken = String(env.CLOUDFLARE_API_TOKEN || '').trim();
    const cloudflareOcrReady = Boolean(cloudflareApiToken && /^[A-Za-z0-9_-]{8,64}$/.test(cloudflareAccountId));
    const openRouterApiKey = String(env.OPENROUTER_API_KEY || '').trim();
    const openRouterModelRaw = String(env.OPENROUTER_VISION_MODEL || '').trim();
    const openRouterModel = /^[A-Za-z0-9._:\/-]{3,120}$/.test(openRouterModelRaw)
      ? openRouterModelRaw : OPENROUTER_OCR_MODEL_DEFAULT;
    const openRouterOcrEnabled = String(env.OPENROUTER_OCR_ENABLED || '').trim() === '1';
    const openRouterOcrReady = Boolean(openRouterOcrEnabled && openRouterApiKey);
    const groqKey = String(env.GROQ_API_KEY || '').trim();
    const openAiKey = String(env.OPENAI_API_KEY || env.MOBO_AI_API_KEY || '').trim();
    const elevenLabsKey = String(env.ELEVENLABS_API_KEY || '').trim();
    const azureSpeechKey = String(env.AZURE_SPEECH_KEY || '').trim();
    const azureSpeechRegion = String(env.AZURE_SPEECH_REGION || '').trim().toLowerCase();
    const azureReady = Boolean(azureSpeechKey && /^[a-z0-9-]+$/.test(azureSpeechRegion));
    const primary = String(env.AI_PRIMARY || 'gemini').toLowerCase() === 'groq' ? 'groq' : 'gemini';

    const authHeader = String((req.headers && (req.headers.authorization || req.headers.Authorization)) || '');
    const token = /^Bearer\s+(.+)$/i.test(authHeader) ? authHeader.replace(/^Bearer\s+/i, '').trim() : '';

    const auth = await verifyManager(token, env);
    if (!auth.ok) {
      return sendJson(res, auth.status, { ok: false, error: auth.error });
    }

    if (req.method === 'GET') {
      return sendJson(res, 200, {
        ok: true,
        providers: { gemini: Boolean(geminiKey), groq: Boolean(groqKey), cloudflare: cloudflareOcrReady, openrouter: openRouterOcrReady },
        vision: Boolean(geminiKey || openRouterOcrReady || cloudflareOcrReady),
        ocr: {
          primary: geminiKey ? 'gemini' : (cloudflareOcrReady ? 'cloudflare' : null),
          gemini: Boolean(geminiKey),
          cloudflare: cloudflareOcrReady,
          cloudflareDailyLimit: cloudflareOcrCapStatus(env).limit,
          cloudflareUsedToday: cloudflareOcrCapStatus(env).usedToday,
          cloudflareRemainingToday: cloudflareOcrCapStatus(env).remainingToday,
          cloudflareCapDate: cloudflareOcrCapStatus(env).date,
          openrouter: openRouterOcrReady,
          openrouterEnabled: openRouterOcrEnabled,
          openrouterConfigured: Boolean(openRouterApiKey),
          openrouterDailyLimit: openRouterOcrStatus(env).dailyLimit,
          openrouterUsedToday: openRouterOcrStatus(env).usedToday,
          openrouterRemainingToday: openRouterOcrStatus(env).remainingToday,
          openrouterMinuteLimit: openRouterOcrStatus(env).minuteLimit,
          openrouterRemainingMinute: openRouterOcrStatus(env).remainingMinute
        },
        tts: Boolean(geminiKey || elevenLabsKey || azureReady || openAiKey),
        primary
      });
    }

    if (req.method !== 'POST') {
      return sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    }

    if (!checkRateLimit(auth.userId)) {
      return sendJson(res, 429, {
        ok: false,
        fallbackOffline: true,
        error: 'تعداد درخواست‌ها در این دقیقه زیاد است؛ لطفاً چند لحظه صبر کنید.'
      });
    }

    const body = await readJsonBody(req);
    if (!body) return sendJson(res, 400, { ok: false, error: 'بدنه درخواست JSON معتبر نیست.' });
    if (body.__tooLarge) return sendJson(res, 413, { ok: false, error: 'حجم تصویر بیش از حد مجاز است.' });

    const kind = body.kind === 'image' ? 'image' : (body.kind === 'tts' ? 'tts' : 'text');
    const catalogStr = formatCatalog(body.catalog);
    const geminiModels = uniqueModels(env.GEMINI_MODEL, DEFAULT_GEMINI_MODELS);
    const groqModels = uniqueModels(env.GROQ_MODEL, DEFAULT_GROQ_MODELS);

    // ---- صدای فارسی سروری MOBO (fallback وقتی گوشی صدای فارسی ندارد) ----
    if (kind === 'tts') {
      const ttsText = String(body.text || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
      if (!ttsText) return sendJson(res, 400, { ok: false, error: 'متن صدا خالی است.' });
      if (ttsText.length > MAX_TTS_CHARS) {
        return sendJson(res, 400, { ok: false, error: 'متن صدا بیش از حد طولانی است.' });
      }
      if (!geminiKey && !elevenLabsKey && !azureReady && !openAiKey) {
        return sendJson(res, 503, {
          ok: false,
          notConfigured: true,
          error: 'صدای سروری موبو هنوز فعال نیست؛ پاسخ را متنی می‌بینی.'
        });
      }
      // زنجیره صدا: Gemini ← ElevenLabs رایگان ← Azure رایگان ← OpenAI ← آفلاین.
      // فقط ارائه‌دهنده‌ای که کلیدش در env هست امتحان می‌شود؛ نام موتور جلو نمی‌آید.
      let ttsRes = geminiKey ? await callGeminiTts({
        apiKey: geminiKey,
        models: uniqueModels(env.GEMINI_TTS_MODEL, DEFAULT_GEMINI_TTS_MODELS),
        voice: String(env.GEMINI_TTS_VOICE || 'Kore').trim() || 'Kore',
        text: ttsText,
        timeoutMs: opts.ttsTimeoutMs || 10000
      }) : { ok: false, error: 'gemini_not_configured' };
      if (!ttsRes.ok && elevenLabsKey) {
        ttsRes = await callElevenLabsTts({
          apiKey: elevenLabsKey,
          voiceId: String(env.ELEVENLABS_VOICE_ID || '21m00Tcm4TlvDq8ikWAM').trim(),
          model: String(env.ELEVENLABS_TTS_MODEL || 'eleven_v3').trim(),
          text: ttsText, timeoutMs: opts.ttsTimeoutMs || 10000
        });
      }
      if (!ttsRes.ok && azureReady) {
        ttsRes = await callAzureTts({
          apiKey: azureSpeechKey, region: azureSpeechRegion,
          voice: String(env.AZURE_TTS_VOICE || 'fa-IR-DilaraNeural').trim(),
          text: ttsText, timeoutMs: opts.ttsTimeoutMs || 10000
        });
      }
      if (!ttsRes.ok && openAiKey) {
        ttsRes = await callOpenAiTts({ apiKey: openAiKey, text: ttsText, timeoutMs: opts.ttsTimeoutMs || 10000 });
      }
      if (!ttsRes.ok) {
        return sendJson(res, 503, {
          ok: false,
          reason: ttsRes.error,
          error: 'صدای موبو الان ساخته نشد؛ پاسخ را متنی می‌بینی.'
        });
      }
      return sendAudio(res, ttsRes.buffer, ttsRes.contentType);
    }

    // ---- خواندن عکس حواله کاغذی: Gemini اول؛ OpenRouter دوم (پیش‌فرض خاموش)؛ Cloudflare آخر کم‌سقف ----
    // سهمیه کاشی‌چین مهم‌تر است: کلادفلر فقط وقتی Gemini نیست/خطا می‌دهد و سقف روزانه
    // این پروژه (پیش‌فرض/سقف سخت ۱۰) اجازه بدهد صدا زده می‌شود. ثبت هرگز خودکار نیست.
    if (kind === 'image') {
      const direction = body.direction === 'incoming' ? 'incoming' : 'outgoing';
      const capNow = () => cloudflareOcrCapStatus(env);
      const limitsNow = () => ({ cloudflare: capNow(), openrouter: openRouterOcrStatus(env) });
      if (!geminiKey && !openRouterOcrReady && !cloudflareOcrReady) {
        return sendJson(res, 503, {
          ok: false,
          notConfigured: true,
          ocrCap: capNow(), ocrLimits: limitsNow(),
          error: 'برای خواندن عکس حواله، GEMINI_API_KEY یا پشتیبان‌های فعال‌شده باید در تنظیمات Vercel وارد شود.'
        });
      }
      const mimeType = String(body.mimeType || '').toLowerCase().trim();
      const b64 = String(body.imageBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
      if (!ALLOWED_IMAGE_TYPES.has(mimeType)) {
        return sendJson(res, 400, { ok: false, ocrCap: capNow(), ocrLimits: limitsNow(), error: 'فرمت تصویر باید JPG، PNG یا WebP باشد.' });
      }
      if (!b64 || b64.length > MAX_IMAGE_BASE64_CHARS || !/^[A-Za-z0-9+/=\s]+$/.test(b64)) {
        return sendJson(res, 400, { ok: false, ocrCap: capNow(), ocrLimits: limitsNow(), error: 'تصویر معتبر نیست یا حجم آن بیش از حد مجاز است.' });
      }
      const image = { mimeType, data: b64.replace(/\s+/g, '') };
      const prompt = imagePrompt(direction);
      const userPrompt = (catalogStr ? (catalogStr + '\n\n') : '') + 'اطلاعات این حواله را استخراج کن.';
      const attempts = [];

      // ۱) Gemini موجود پروژه اول است؛ در موفقیت کلادفلر اصلاً صدا زده نمی‌شود.
      if (geminiKey) {
        const gRes = await callGemini({
          apiKey: geminiKey,
          models: geminiModels,
          systemPrompt: prompt,
          userText: userPrompt,
          image,
          timeoutMs: opts.imageTimeoutMs || 25000
        });
        if (gRes.ok) {
          const extracted = sanitizeImageResult(gRes.json, direction);
          if (imageResultHasData(extracted)) {
            return sendJson(res, 200, {
              ok: true, kind: 'image', direction,
              provider: 'gemini', model: gRes.model, failover: false, attempts,
              ocrCap: capNow(), ocrLimits: limitsNow(),
              data: extracted
            });
          }
          attempts.push({ provider: 'gemini', error: 'gemini_empty_result' });
        } else {
          attempts.push({ provider: 'gemini', error: gRes.error });
        }
      }

      // ۲) OpenRouter رایگان فقط با فعال‌سازی صریح مدیر؛ پیش‌فرض خاموش است چون
      // endpoint رایگان برای داده محرمانه/شخصی مناسب نیست و حواله داده مشتری دارد.
      if (openRouterOcrReady) {
        const reservedOr = reserveOpenRouterOcr(env);
        if (!reservedOr.ok) {
          attempts.push({ provider: 'openrouter', error: 'openrouter_rate_cap_reached' });
        } else {
          const oRes = await callOpenRouterOcr({
            apiKey: openRouterApiKey,
            model: openRouterModel,
            systemPrompt: prompt,
            userText: userPrompt,
            image,
            timeoutMs: opts.imageTimeoutMs || 25000
          });
          if (oRes.ok) {
            const extracted = sanitizeImageResult(oRes.json, direction);
            if (imageResultHasData(extracted)) {
              return sendJson(res, 200, {
                ok: true, kind: 'image', direction,
                provider: 'openrouter', model: oRes.model,
                failover: attempts.length > 0, attempts,
                ocrCap: capNow(), ocrLimits: limitsNow(),
                data: extracted
              });
            }
            attempts.push({ provider: 'openrouter', error: 'openrouter_empty_result' });
          } else {
            attempts.push({ provider: 'openrouter', error: oRes.error });
          }
        }
      }

      // ۳) پشتیبان کلادفلر با سقف روزانه سخت و کم برای همین پروژه.
      if (cloudflareOcrReady) {
        const reserved = reserveCloudflareOcr(env);
        if (!reserved.ok) {
          attempts.push({ provider: 'cloudflare', error: 'cloudflare_daily_cap_reached' });
          return sendJson(res, 503, {
            ok: false, attempts, ocrCap: reserved.status, ocrLimits: limitsNow(),
            error: 'سقف امروز پشتیبان کلادفلر برای امین تمام شده تا سهمیه کاشی‌چین حفظ شود؛ عکس را بعداً امتحان کن یا فیلدها را دستی پر کن.'
          });
        }
        const cRes = await callCloudflareOcr({
          accountId: cloudflareAccountId,
          apiToken: cloudflareApiToken,
          systemPrompt: prompt,
          userText: userPrompt,
          image,
          timeoutMs: opts.imageTimeoutMs || 25000
        });
        if (cRes.ok) {
          const extracted = sanitizeImageResult(cRes.json, direction);
          if (imageResultHasData(extracted)) {
            return sendJson(res, 200, {
              ok: true, kind: 'image', direction,
              provider: 'cloudflare', model: cRes.model,
              failover: attempts.length > 0, attempts,
              ocrCap: capNow(), ocrLimits: limitsNow(),
              data: extracted
            });
          }
          attempts.push({ provider: 'cloudflare', error: 'cloudflare_empty_result' });
        } else {
          attempts.push({ provider: 'cloudflare', error: cRes.error });
        }
      }

      return sendJson(res, 503, {
        ok: false, attempts, ocrCap: capNow(), ocrLimits: limitsNow(),
        error: 'خواندن عکس حواله ناموفق بود؛ عکس واضح‌تر و روبه‌رو بگیر یا فیلدها را دستی پر کن.'
      });
    }

    // ---- تحلیل دستور متنی / صوتی (Gemini + Groq + Failover) ----
    const text = String(body.text || '').trim();
    if (!text) return sendJson(res, 400, { ok: false, error: 'متن پیام خالی است.' });
    if (text.length > MAX_TEXT_CHARS) {
      return sendJson(res, 400, { ok: false, error: 'متن پیام بیش از حد طولانی است.' });
    }

    const reqProv = String(body.provider || 'auto').toLowerCase().trim();
    let order = [];
    // انتخاب دستی موتور فقط ترتیب را عوض می‌کند؛ اگر سهمیه‌اش تمام شود
    // خودکار به موتور رایگان دیگر می‌رود تا MOBO بی‌جواب نماند.
    if (reqProv === 'gemini') order = ['gemini', 'groq'];
    else if (reqProv === 'groq') order = ['groq', 'gemini'];
    else order = primary === 'groq' ? ['groq', 'gemini'] : ['gemini', 'groq'];

    const availableOrder = order.filter((p) => (p === 'gemini' ? Boolean(geminiKey) : Boolean(groqKey)));
    if (!availableOrder.length) {
      return sendJson(res, 503, {
        ok: false,
        fallbackOffline: true,
        notConfigured: true,
        error: 'کلید API برای سرویس انتخاب‌شده در Vercel تنظیم نشده است.'
      });
    }

    const mode = body.mode === 'waybill' ? 'waybill' : 'idle';
    const userPrompt = [
      'حالت فعلی کاربر: ' + (mode === 'waybill' ? 'در حال پر کردن فرم حواله خروجی' : 'عادی'),
      catalogStr,
      'پیام کاربر: ' + text
    ].filter(Boolean).join('\n\n');

    const attempts = [];
    for (let i = 0; i < availableOrder.length; i++) {
      const p = availableOrder[i];
      const out = (p === 'gemini')
        ? await callGemini({
            apiKey: geminiKey,
            models: geminiModels,
            systemPrompt: SYSTEM_PROMPT_TEXT,
            userText: userPrompt,
            timeoutMs: opts.textTimeoutMs || 8000
          })
        : await callGroq({
            apiKey: groqKey,
            models: groqModels,
            systemPrompt: SYSTEM_PROMPT_TEXT,
            userText: userPrompt,
            timeoutMs: opts.textTimeoutMs || 8000
          });

      if (out.ok) {
        const plan = sanitizeTextPlan(out.json);
        if (plan) {
          return sendJson(res, 200, {
            ok: true,
            kind: 'text',
            provider: out.provider,
            model: out.model,
            failover: i > 0,
            attempts,
            plan
          });
        }
        attempts.push({ provider: p, error: 'invalid_plan_schema' });
      } else {
        attempts.push({ provider: p, error: out.error });
      }
    }

    return sendJson(res, 503, {
      ok: false,
      fallbackOffline: true,
      attempts,
      error: 'سرویس‌های آنلاین موقتاً در دسترس نیستند؛ از موتور آفلاین استفاده شد.'
    });
  }

  return handler;
}

const defaultHandler = createHandler();
defaultHandler.createHandler = createHandler;
defaultHandler._internals = {
  uniqueModels,
  stripJsonFence,
  safeParseJson,
  sanitizeTextPlan,
  sanitizeImageResult,
  imagePrompt,
  CLOUDFLARE_OCR_MODEL,
  cloudflareOcrDailyLimit,
  tehranDateKey,
  CLOUDFLARE_OCR_DAILY_LIMIT_HARD_MAX,
  OPENROUTER_OCR_MODEL_DEFAULT,
  OPENROUTER_OCR_MINUTE_LIMIT,
  OPENROUTER_OCR_DAILY_LIMIT,
  formatCatalog,
  pcmToWav,
  MAX_TTS_CHARS,
  DEFAULT_GEMINI_MODELS,
  DEFAULT_GEMINI_TTS_MODELS,
  DEFAULT_GROQ_MODELS
};

module.exports = defaultHandler;
