    // ==================== STATE & STORAGE ====================
        async function ensureHeavyLibs() {
      if (typeof loadHeavyLibs === "function") await loadHeavyLibs();
    }
    async function ensureCloudLib_() {
      if (typeof loadCloudLib === "function") await loadCloudLib();
      else if (typeof loadHeavyLibs === "function") await loadHeavyLibs();
    }
    function withXlsx(fn) {
      if (typeof XLSX !== "undefined") return fn();
      return ensureHeavyLibs().then(() => {
        if (typeof XLSX === "undefined") { toast("کتابخانه اکسل آماده نیست؛ چند ثانیه بعد دوباره تلاش کنید"); return; }
        return fn();
      });
    }
    const STORAGE_KEY = 'amin_v4';
    const APP_VERSION = '5.18.43';
    window.APP_VERSION = APP_VERSION;
    // Logo (embedded for offline PDF/print)
    let LOGO_DATA = window.LOGO_DATA || "";
    const LOGO_HAFEZ = window.LOGO_HAFEZ || "";
    let __wbLogoImg = null;
    try { if (LOGO_DATA) { __wbLogoImg = new Image(); __wbLogoImg.src = LOGO_DATA; } } catch (e) {}

    const DEFAULT_SETTINGS = {
      mapLink: '',
      address: 'یزد، انبار نمایندگی استان یزد کاشی امین میبد',
      preparer: 'Parsaeian',
      phone: '',
      auditActor: '',
      receiptFooter: 'بار پس از خروج از انبار به عهده خریدار است.',
      smsTemplate: 'جناب {customer}\nحواله بارتون (شماره {no}) *برای تحویل آماده هست، اقدام نمایید*\n\nآدرس انبار: {address}\nلوکیشن: {map}',
      minStock: {}, // size -> number
      dailyAlpha: true, // گزارش روزانه: ردیف‌ها الفبایی (الف تا ی)
      digits: 'en',
      calendar: 'shamsi',
      digitsPreferenceVersion: 1
    };

    let state = {
      items: [],
      waybills: [],
      incomings: [],
      stockMovements: [],
      settings: { ...DEFAULT_SETTINGS }
    };

    let stockAuditBaseline_ = null;
    let stockAuditContext_ = null;
    let lastGoodStateJson_ = null;
    const ITEM_STOCK_ZERO_EPSILON = 0.0001;
    let inventoryArchiveView_ = false;

    function stockSnapshot_() {
      const snap = new Map();
      (state.items || []).forEach(item => {
        const key = String(item.id || ('code:' + String(item.code || '')));
        snap.set(key, {
          id: key,
          code: String(item.code || ''),
          name: String(item.name || ''),
          size: String(item.size || ''),
          stockM2: Number(item.stockM2) || 0
        });
      });
      return snap;
    }

    function reconcileZeroStockArchive_(initial = false) {
      let changed = false;
      const baseline = stockAuditBaseline_ instanceof Map ? stockAuditBaseline_ : null;
      (state.items || []).forEach(item => {
        const stock = Number(item.stockM2) || 0;
        const key = String(item.id || ('code:' + String(item.code || '')));
        const before = baseline && baseline.get(key);
        const previousStock = before ? Number(before.stockM2) || 0 : 0;
        if (stock <= ITEM_STOCK_ZERO_EPSILON && !item.archived && !item.manualUnarchived && (initial || previousStock > ITEM_STOCK_ZERO_EPSILON)) {
          item.archived = true;
          item.archiveType = 'zero-stock';
          item.archivedAt = item.archivedAt || new Date().toISOString();
          item.archiveReason = 'موجودی کالا به صفر رسید';
          changed = true;
        } else if (stock > ITEM_STOCK_ZERO_EPSILON) {
          if (item.manualUnarchived) { delete item.manualUnarchived; changed = true; }
          if (item.archived && item.archiveType === 'zero-stock') {
            item.archived = false;
            delete item.archiveType;
            delete item.archivedAt;
            delete item.archiveReason;
            changed = true;
          }
        }
      });
      return changed;
    }

    function stockMovementActor_() {
      const configured = String((state.settings && state.settings.auditActor) || '').trim();
      if (configured) return configured;
      const email = typeof cloudUser !== 'undefined' && cloudUser && cloudUser.email;
      return email || 'کاربر این دستگاه';
    }

    function saveStateWithAudit_(context) {
      const previous = stockAuditContext_;
      stockAuditContext_ = context || null;
      try { return saveState(); }
      finally { stockAuditContext_ = previous; }
    }

    let currentSigWaybillId = null;
    let currentLoadWaybillId = null;
    let sigPads = { customer: null, warehouse: null };

    function applyDigitPreferenceMigration_(settings, originalSettings) {
      const target = settings || {};
      const original = originalSettings || {};
      if (original.digits === 'en' || original.digits === 'fa') {
        target.digits = original.digits;
      } else if (original.digitsPreferenceVersion !== 1) {
        target.digits = 'en';
      }
      target.digitsPreferenceVersion = 1;
      if (target.digits !== 'en' && target.digits !== 'fa') target.digits = 'en';
      return target;
    }

    function loadState() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          const shape = validateStateSnapshot_(parsed);
          if (!shape.ok) throw new Error(shape.reason);
          if (parsed && Array.isArray(parsed.items) && Array.isArray(parsed.waybills)) {
            const originalSettings = parsed.settings;
            state = parsed;
            state.settings = Object.assign({}, DEFAULT_SETTINGS, originalSettings || {});
            applyDigitPreferenceMigration_(state.settings, originalSettings);
    if (!state.settings.minStock) state.settings.minStock = {};
    if (['#373737', '#646464', '#1E1E1E', '#313131'].includes(state.settings.letterBg)) state.settings.letterBg = '#000000';
    if (['#E7E5E2', '#EEEDEB'].includes(state.settings.sizeRowBg)) state.settings.sizeRowBg = '#F6F7F5';
    if (['#212121', '#282828', '#1E1E1E'].includes(state.settings.sizeRowTx)) state.settings.sizeRowTx = '#0C0C0C';
            if (!Array.isArray(state.incomings)) state.incomings = [];
            if (!Array.isArray(state.stockMovements)) state.stockMovements = [];
            reconcileZeroStockArchive_(true);
            stockAuditBaseline_ = stockSnapshot_();
            lastGoodStateJson_ = JSON.stringify(state);
            return true;
          }
        }
      } catch (e) {
        console.error('load error', e);
        toast('خطا در خواندن داده ذخیره‌شده');
      }
      if (!Array.isArray(state.stockMovements)) state.stockMovements = [];
      stockAuditBaseline_ = stockSnapshot_();
      lastGoodStateJson_ = JSON.stringify(state);
      return false;
    }

    function storageInfo() {
      const kb = Math.round((JSON.stringify(state).length * 2) / 1024);
      let totalChars = 0;
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k) totalChars += k.length + String(localStorage.getItem(k) || '').length;
        }
      } catch (e) {}
      const totalKb = Math.max(kb, Math.round((totalChars * 2) / 1024));
      const el = document.getElementById('storageInfo');
      const txt = 'حافظه مصرفی داده: ' + faNum(kb, 0) + ' کیلوبایت (کل مرورگر با پشتیبان‌ها: ' + faNum(totalKb, 0) + ' از حدود ' + faNum(5000, 0) + ' کیلوبایت)';
      if (el) el.textContent = txt;
      return kb;
    }
    function isQuotaError_(err) {
      return !!err && (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED' || err.code === 22 || err.code === 1014);
    }
    // نشانه‌گذاری «ذخیره نشد»: اول بنر DOM نمایش داده می‌شود تا حتی در حافظهٔ کاملاً پر دیده شود
    function markUnsaved_(on, err) {
      try {
        const banner = document.getElementById('unsavedBanner');
        if (on) {
          if (banner) { banner.style.display = 'block'; }
          else if (document.body) {
            const b = document.createElement('div');
            b.id = 'unsavedBanner';
            b.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:100050;background:var(--ds-danger);color:#fff;padding:10px;text-align:center;font-size:14px;line-height:1.6';
            b.textContent = 'تغییرات ذخیره نشد (حافظه پر است). همین حالا از «پشتیبان» خروجی بگیرید.';
            document.body.appendChild(b);
          }
          try { localStorage.setItem('amin_last_save_failed', new Date().toISOString()); } catch (e2) {}
        } else {
          if (banner) banner.style.display = 'none';
          try { localStorage.removeItem('amin_last_save_failed'); } catch (e2) {}
        }
      } catch (e) {}
    }
    // حذف پشتیبان‌های قدیمیِ پیش از دریافت از ابر؛ حجم آزادشده (کیلوبایت) برمی‌گردد
    function pruneOldBackups_() {
      try {
        const keys = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.indexOf('amin_backup_before_pull_') === 0) keys.push(k);
        }
        if (keys.length <= 1) return '0';
        keys.sort();                                     // نام‌ها تاریخ ISO دارند
        const remove = keys.slice(0, keys.length - 1);    // جدیدترین پشتیبان می‌ماند
        let freed = 0;
        remove.forEach(k => { freed += String(localStorage.getItem(k) || '').length; localStorage.removeItem(k); });
        return String(Math.max(1, Math.round(freed / 1024)));
      } catch (e) { return '0'; }
    }

    function saveState() {
      let lastSaved = lastGoodStateJson_;
      try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          const shape = validateStateSnapshot_(parsed);
          if (shape.ok) lastSaved = stored;
        }
      } catch (e) {}
      const previousBaseline = stockAuditBaseline_ instanceof Map ? new Map(stockAuditBaseline_) : null;
      try {
        if (!Array.isArray(state.stockMovements)) state.stockMovements = [];
        if (typeof syncCells === 'function') syncCells();
        reconcileZeroStockArchive_();
        if (stockAuditBaseline_ instanceof Map) {
          const next = stockSnapshot_();
          const keys = new Set([...stockAuditBaseline_.keys(), ...next.keys()]);
          const ctx = stockAuditContext_ || {};
          keys.forEach(key => {
            const before = stockAuditBaseline_.get(key);
            const after = next.get(key);
            const beforeM2 = before ? Number(before.stockM2) || 0 : 0;
            const afterM2 = after ? Number(after.stockM2) || 0 : 0;
            const delta = afterM2 - beforeM2;
            if (Math.abs(delta) < 0.0001) return;
            const item = after || before || {};
            state.stockMovements.unshift({
              id: uid(), itemId: key, code: item.code || '', name: item.name || '', size: item.size || '',
              at: new Date().toISOString(), type: ctx.type || (before ? 'adjustment' : 'opening'),
              deltaM2: Math.round(delta * 10000) / 10000, beforeM2, afterM2,
              reason: String(ctx.reason || (after ? (before ? 'اصلاح موجودی' : 'ثبت موجودی اولیه') : 'حذف کالا')),
              reference: String(ctx.reference || ''), actor: stockMovementActor_()
            });
          });
          if (state.stockMovements.length > 5000) state.stockMovements.length = 5000;
        }
        const serialized = JSON.stringify(state);
        localStorage.setItem(STORAGE_KEY, serialized);
        lastGoodStateJson_ = serialized;
        stockAuditBaseline_ = stockSnapshot_();
        try { if (localStorage.getItem('amin_last_save_failed') || document.getElementById('unsavedBanner')?.style.display === 'block') markUnsaved_(false); } catch (e) { markUnsaved_(false); }
        return true;
      } catch (e) {
        if (isQuotaError_(e)) {
          // ۱) پشتیبان‌های قدیمیِ قبل از دریافت از ابر پاک می‌شوند ۲) با حفظ stockMovements دوباره تلاش می‌کنیم
          const freed = pruneOldBackups_();
          let retried = false;
          if (freed !== '0') {
            try { const serialized = JSON.stringify(state); localStorage.setItem(STORAGE_KEY, serialized); lastGoodStateJson_ = serialized; retried = true; } catch (e2) {}
          }
          if (retried) {
            stockAuditBaseline_ = stockSnapshot_();
            markUnsaved_(false);
            toast('حافظه پر شده بود؛ پشتیبان قدیمی پاک شد (' + freed + ' کیلوبایت) و اطلاعات ذخیره شد.');
            return true;
          } else {
            if (lastSaved) { try { state = JSON.parse(lastSaved); } catch (restoreError) {} }
            if (previousBaseline) stockAuditBaseline_ = previousBaseline;
            markUnsaved_(true, e);
            toast('اخطار: حافظه پر است و تغییرات ذخیره نشد. پیش از بستن برنامه خروجی پشتیبان بگیرید.');
            return false;
          }
        } else {
          if (lastSaved) { try { state = JSON.parse(lastSaved); } catch (restoreError) {} }
          if (previousBaseline) stockAuditBaseline_ = previousBaseline;
          markUnsaved_(true, e);
          toast('خطا در ذخیره: ' + e.message);
          return false;
        }
      }
    }

    function stockMovementTypeLabel_(type) {
      const labels = {
        opening: 'موجودی اولیه', incoming: 'ورود کالا', 'incoming-reversal': 'برگشت رسید ورودی',
        outbound: 'خروج حواله', breakage: 'خروج شکستگی/ضایعات', 'waybill-cancel': 'ابطال حواله',
        return: 'برگشتی از مشتری', 'return-reversal': 'برگشت از برگشتی',
        adjustment: 'اصلاح موجودی', import: 'ورود از فایل',
        'waybill-edit': 'اصلاح حواله', 'cell-adjustment': 'اصلاح جایگاه', 'cloud-sync': 'دریافت از ابر',
        'item-delete': 'حذف کالا'
      };
      return labels[type] || 'تغییر موجودی';
    }

    function openStockMovementHistory() {
      const all = (state.stockMovements || []).slice().sort((a, b) => String(b.at || '').localeCompare(String(a.at || ''))).slice(0, 500);
      const overlay = document.createElement('div');
      overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.48);z-index:100020;display:flex;align-items:flex-end;justify-content:center';
      overlay.innerHTML = '<div style="background:var(--ds-surface);border-radius:18px 18px 0 0;padding:14px;width:100%;max-width:980px;max-height:92vh;overflow:auto;direction:rtl">' +
        '<div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><strong style="color:var(--text);font-size:16px">گردش موجودی کالا</strong><button id="smClose" class="btn btn-outline btn-sm">بستن</button></div>' +
        '<div style="font-size:12px;color:var(--muted);margin:6px 0">آخرین ' + faNum(500, 0) + ' تغییر؛ گردش خودکار از نصب این نسخه به بعد ثبت می‌شود. برای حواله‌های قدیمی، کارتکس هر کالا را ببینید.</div>' +
        '<input id="smSearch" placeholder="جستجوی کد، نام کالا، دلیل، شماره حواله یا ثبت‌کننده" style="width:100%;margin:6px 0 10px">' +
        '<div id="smRows" style="overflow:auto"></div></div>';
      document.body.appendChild(overlay);
      const close = () => overlay.remove();
      overlay.querySelector('#smClose').onclick = close;
      overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
      const render = () => {
        const q = (overlay.querySelector('#smSearch').value || '').trim().toLowerCase();
        const rows = all.filter(m => [m.code, m.name, m.reason, m.reference, m.actor].some(v => String(v || '').toLowerCase().includes(q)));
        const body = rows.map(m => {
          const delta = Number(m.deltaM2) || 0;
          const deltaText = (delta > 0 ? '+' : '') + faNum(delta);
          let when = '—'; try { when = new Date(m.at).toLocaleString(calLocale()); } catch (_) {}
          return '<tr><td>' + esc(when) + '</td><td>' + esc(m.code || '') + '<br>' + esc(m.name || '') + '</td>' +
            '<td>' + esc(stockMovementTypeLabel_(m.type)) + '</td><td style="font-weight:700;color:' + (delta >= 0 ? 'var(--ds-ok)' : 'var(--ds-danger)') + '">' + deltaText + '</td>' +
            '<td>' + faNum(m.beforeM2 || 0) + ' ← ' + faNum(m.afterM2 || 0) + '</td><td>' + esc(m.reason || '') + '</td>' +
            '<td>' + esc(m.reference || '') + '</td><td>' + esc(m.actor || '') + '</td></tr>';
        }).join('');
        overlay.querySelector('#smRows').innerHTML = rows.length ? '<table style="width:100%;border-collapse:collapse;font-size:12px;min-width:850px"><thead><tr style="background:var(--ds-th-bg);color:var(--ds-th-tx)"><th>زمان</th><th>کالا</th><th>نوع</th><th>تغییر (مترمربع)</th><th>قبل ← بعد</th><th>دلیل</th><th>مرجع</th><th>ثبت‌کننده</th></tr></thead><tbody>' + body + '</tbody></table>' : '<div class="empty">گردشی برای این جستجو پیدا نشد.</div>';
      };
      overlay.querySelector('#smSearch').addEventListener('input', render);
      render();
    }

    // ==================== UTILS ====================
    function esc(s) {
      if (s == null) return '';
      return String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function escJsAttr(s) {
      if (s == null) return '';
      return esc(String(s)
        .replace(/\\/g, '\\\\')
        .replace(/'/g, "\\'")
        .replace(/\r/g, '\\r')
        .replace(/\n/g, '\\n')
        .replace(/\u2028/g, '\\u2028')
        .replace(/\u2029/g, '\\u2029'));
    }
    window.escJsAttr = escJsAttr;

    function calLocale() {
      const en = state.settings && state.settings.digits === 'en';
      const miladi = state.settings && state.settings.calendar === 'miladi';
      if (miladi) return en ? 'en-US' : 'fa-IR-u-ca-gregory';
      return en ? 'fa-IR-u-ca-persian-nu-latn' : 'fa-IR-u-ca-persian';
    }
    function faNum(n, digits = 2) {
      const en = state.settings && state.settings.digits === 'en';
      if (n == null || isNaN(n)) return en ? '0' : '۰';
      return Number(n).toLocaleString(en ? 'en-US' : 'fa-IR', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
    }

    const FA_DIGIT_CHARS = '۰۱۲۳۴۵۶۷۸۹';
    const AR_DIGIT_CHARS = '٠١٢٣٤٥٦٧٨٩';

    // هر رقم فارسی/عربی را به لاتین برمی‌گرداند (برای حالت «اعداد انگلیسی»)
    function toLatinDigits_(str) {
      return String(str == null ? '' : str)
        .replace(/[۰-۹٠-٩]/g, ch => {
          const fa = FA_DIGIT_CHARS.indexOf(ch);
          if (fa >= 0) return String(fa);
          const ar = AR_DIGIT_CHARS.indexOf(ch);
          return ar >= 0 ? String(ar) : ch;
        })
        .replace(/\u066B/g, '.')
        .replace(/\u066C/g, ',');
    }
    function toFaDigits_(str) {
      return String(str == null ? '' : str).replace(/[0-9]/g, d => FA_DIGIT_CHARS[+d]);
    }
    function digitsAreLatin_() {
      return !!(state.settings && state.settings.digits === 'en');
    }
    // عدد/رشته را با ارقام همان حالتِ انتخابی برمی‌گرداند
    function digitText_(str) {
      return digitsAreLatin_() ? toLatinDigits_(str) : toFaDigits_(str);
    }
    window.toLatinDigits_ = toLatinDigits_;
    window.toFaDigits_ = toFaDigits_;
    window.digitText_ = digitText_;

    // در حالت «اعداد انگلیسی» هر رقم فارسیِ جامانده در متن‌ها و مقدار فیلدها لاتین می‌شود
    function digitsLatin_(root) {
      if (!digitsAreLatin_()) return 0;
      const rootEl = root || (document.body || document.documentElement);
      if (!rootEl || !rootEl.querySelectorAll) return 0;
      let changed = 0;
      try {
        rootEl.querySelectorAll('input[type="number"],input[type="date"],input[type="time"],input[type="month"]').forEach(el => { el.lang = 'en-US'; });
      } catch (e) {}
      try {
        const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, {
          acceptNode(node) {
            const p = node.parentElement;
            if (!p) return NodeFilter.FILTER_REJECT;
            if (/^(SCRIPT|STYLE|NOSCRIPT)$/.test(p.tagName)) return NodeFilter.FILTER_REJECT;
            return /[۰-۹٠-٩]/.test(node.nodeValue || '') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
          }
        });
        const nodes = [];
        while (walker.nextNode()) nodes.push(walker.currentNode);
        nodes.forEach(node => {
          const next = toLatinDigits_(node.nodeValue);
          if (next !== node.nodeValue) { node.nodeValue = next; changed++; }
        });
      } catch (e) {}
      try {
        rootEl.querySelectorAll('input, textarea').forEach(el => {
          if (el === document.activeElement) return;
          const type = (el.getAttribute('type') || '').toLowerCase();
          if (type === 'date' || type === 'password' || type === 'file') return;
          const val = el.value == null ? '' : el.value;
          if (/[۰-۹٠-٩]/.test(val)) { el.value = toLatinDigits_(val); changed++; }
        });
      } catch (e) {}
      return changed;
    }
    window.digitsLatin_ = digitsLatin_;

    // متن‌های ثابتی که داخلشان عدد دارند (چیپ‌های گزارش روز، نسخه‌ی پابرگ)
    function applyNumLabels_() {
      // برچسب نسخه اول از همه، تا حتی اگر بخش‌های بعدی خطا بدهند، نسخه‌ی درست نشان داده شود
      const verEl = document.getElementById('appVersionLabel');
      if (verEl) verEl.textContent = 'مدیریت انبار کاشی — نسخه ' + digitText_(APP_VERSION);
      try {
        document.querySelectorAll('[data-chip-vals]').forEach(el => {
          const tpl = el.getAttribute('data-chip-tpl') || '';
          const vals = String(el.getAttribute('data-chip-vals') || '').split(',').filter(Boolean).map(v => digitText_(v));
          let i = 0;
          el.textContent = tpl.replace(/\{([a-z])\}/g, () => (vals[i++] || ''));
        });
        const v = document.getElementById('appVersionLabel');
        if (v) v.textContent = 'مدیریت انبار کاشی — نسخه ' + digitText_(APP_VERSION);
      } catch (e) {}
    }
    window.applyNumLabels_ = applyNumLabels_;

    function faDate(d, withTime = false) {
      try {
        const dt = d ? new Date(d) : new Date();
        if (withTime) {
          return dt.toLocaleString(calLocale(), { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        }
        return dt.toLocaleDateString(calLocale(), { year: 'numeric', month: 'long', day: 'numeric' });
      } catch {
        return d || '';
      }
    }

    function jalaliDateParts_(iso) {
      const dt = new Date(String(iso || '') + 'T00:00:00Z');
      if (!Number.isFinite(dt.getTime())) return null;
      const parts = new Intl.DateTimeFormat('fa-IR-u-ca-persian-nu-latn', {
        timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit'
      }).formatToParts(dt);
      const result = {};
      parts.forEach(part => { if (part.type === 'year' || part.type === 'month' || part.type === 'day') result[part.type] = part.value; });
      return result.year && result.month && result.day ? result : null;
    }

    function isoToJalaliInput_(iso) {
      const parts = jalaliDateParts_(iso);
      return parts ? parts.year + '/' + parts.month + '/' + parts.day : '';
    }

    function jalaliToIso_(value) {
      let normalized = toLatinDigits_(value).trim().replace(/[.\-]/g, '/');
      if (/^\d{8}$/.test(normalized)) normalized = normalized.slice(0, 4) + '/' + normalized.slice(4, 6) + '/' + normalized.slice(6, 8);
      const match = normalized.match(/^(\d{3,4})\/(\d{1,2})\/(\d{1,2})$/);
      if (!match) return '';
      const jy = Number(match[1]), jm = Number(match[2]), jd = Number(match[3]);
      if (jy < 1200 || jy > 1600 || jm < 1 || jm > 12 || jd < 1 || jd > 31) return '';
      const formatter = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', {
        timeZone: 'UTC', year: 'numeric', month: 'numeric', day: 'numeric'
      });
      const start = Date.UTC(jy + 621, 2, 1);
      const end = Date.UTC(jy + 622, 3, 1);
      for (let time = start; time < end; time += 86400000) {
        const parts = {};
        formatter.formatToParts(new Date(time)).forEach(part => {
          if (part.type === 'year' || part.type === 'month' || part.type === 'day') parts[part.type] = Number(part.value);
        });
        if (parts.year === jy && parts.month === jm && parts.day === jd) {
          const date = new Date(time);
          return date.getUTCFullYear() + '-' + String(date.getUTCMonth() + 1).padStart(2, '0') + '-' + String(date.getUTCDate()).padStart(2, '0');
        }
      }
      return '';
    }

    function updateWbDateLabel(keepInput = false) {
      const el = document.getElementById('wbDate');
      const input = document.getElementById('wbDateShamsi');
      const label = document.getElementById('wbDateLabel');
      if (!el || !label) return;
      if (el.value) {
        if (input && !keepInput) input.value = isoToJalaliInput_(el.value);
        label.textContent = 'تاریخ شمسی: ' + jalaliDate_(el.value);
      } else {
        label.textContent = '';
      }
    }

    function updateWbDateFromShamsi_() {
      const input = document.getElementById('wbDateShamsi');
      const date = document.getElementById('wbDate');
      const label = document.getElementById('wbDateLabel');
      if (!input || !date || !label) return false;
      const cleaned = toLatinDigits_(input.value).trim().replace(/[.\-]/g, '/');
      if (cleaned !== input.value) input.value = cleaned;
      const iso = jalaliToIso_(cleaned);
      if (!iso) {
        date.value = '';
        label.textContent = cleaned ? 'تاریخ شمسی معتبر نیست؛ نمونه: 1405/09/15' : 'تاریخ شمسی را وارد کنید';
        return false;
      }
      date.value = iso;
      updateWbDateLabel(true);
      return true;
    }

    function jalaliDate_(d, withTime = false) {
      try {
        const value = String(d || '');
        const dt = !d ? new Date() : /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value + 'T00:00:00Z') : new Date(d);
        const locale = digitsAreLatin_() ? 'fa-IR-u-ca-persian-nu-latn' : 'fa-IR-u-ca-persian';
        return withTime
          ? dt.toLocaleString(locale, { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })
          : dt.toLocaleDateString(locale, { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' });
      } catch { return d || ''; }
    }

    function todayISO() {
      const d = new Date();
      return d.toISOString().slice(0, 10);
    }

    function toast(msg, ms = 2800) {
      const el = document.getElementById('toast');
      el.textContent = msg;
      el.classList.add('show');
      setTimeout(() => el.classList.remove('show'), ms);
    }

    function uid() {
      return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    }

    function sheetM2(size) {
      const nums = toLatinDigits_(String(size || '').replace(/[*xX]/g, '×')).split('×').map(s => parseFloat(s));
      return nums.length === 2 && nums[0] > 0 && nums[1] > 0 ? +(nums[0] * nums[1] / 10000).toFixed(4) : 0;
    }
    function historicalM2Missing_(line) {
      return !(Number(line && line.m2PerCarton) > 0) && !(Number(line && line.m2) > 0);
    }
    function historicalM2Notice_(lines) {
      return (lines || []).some(historicalM2Missing_) ? '<div style="color:var(--ds-warn);background:var(--ds-warn-soft);padding:7px;margin:6px 0">هشدار: نرخ تاریخی برخی ردیف‌ها موجود نیست؛ متراژ آنها با نرخ فعلی محاسبه شده و باید با سند اصلی تطبیق داده شود.</div>' : '';
    }
    function fmtC(n) {
      const x = Number(n) || 0;
      return Number.isInteger(x) ? faNum(x, 0) : faNum(+x.toFixed(2), 2);
    }
    function calcCartons(m2, m2PerCarton) {
      const area = Number(m2), rate = Number(m2PerCarton);
      if (!Number.isFinite(area) || area <= 0 || !Number.isFinite(rate) || rate <= 0) return 0;
      // Show complete cartons only; rounding here can invent a full carton/pallet.
      return Math.floor(Math.max(0, area) / rate + 1e-9);
    }

    // کارتن کامل + برگ کامل باقیمانده + متراژ باقیمانده (هیچ‌کدام به بالا گرد نمی‌شوند)
    function cartonRemainder_(i) {
      return Stock.remainderParts(i.stockM2, i.m2PerCarton, sheetM2(i.size), i.sheetsPerCarton);
    }
    // متن نمایش کارتن: «۷ کارتن و ۱ برگ + ۰٫۲۰ متر»؛ اگر باقیمانده نباشد فقط تعداد کارتن
    function cartonsText_(i) {
      const r = cartonRemainder_(i);
      let t = faNum(r.cartons, 0) + ' کارتن';
      if (r.sheets > 0) t += ' و ' + faNum(r.sheets, 0) + ' برگ';
      if (r.leftM2 > 0.005) t += ' + ' + faNum(+r.leftM2.toFixed(2), 2) + ' متر';
      return t;
    }
    function calcPallets(cartons, cpp) {
      const wholeCartons = Math.max(0, Math.floor(Number(cartons) || 0));
      const perPallet = Math.floor(Number(cpp) || 0);
      if (perPallet <= 0) return { pallets: 0, remain: wholeCartons };
      return { pallets: Math.floor(wholeCartons / perPallet), remain: wholeCartons % perPallet };
    }

    function getBrand(desc) {
      const d = String(desc ?? '').trim();
      if (!d) return 'سایر';
      if (d.includes('امین')) return 'امین';
      if (d.includes('حافظ')) return 'حافظ';
      return 'سایر';
    }

    // ==================== INVENTORY ====================
    function calcManualFromPallets() {
      const pallets = parseFloat(toEnNum(document.getElementById('mPallets').value));
      const cpp = Math.floor(parseFloat(toEnNum(document.getElementById('mCpp').value)) || 0);
      const m2c = parseFloat(toEnNum(document.getElementById('mM2').value)) || 0;
      if (!isNaN(pallets) && pallets > 0 && cpp > 0 && m2c > 0) {
        document.getElementById('mStock').value = (pallets * cpp * m2c).toFixed(2);
      }
    }

    // فرم ثبت کالا: برگ در هر کارتن + سایز → متراژ کارتن خودکار
    function syncManualSheets() {
      const sheets = document.getElementById('mSPC').value;
      const size = document.getElementById('mSize').value.trim();
      const hint = document.getElementById('mSPCHint');
      const sm = sheetM2(size);
      if (!String(sheets).trim()) {
        const hasM2 = parseFloat(toEnNum(document.getElementById('mM2')?.value)) > 0;
        hint.textContent = (sm > 0 && !hasM2)
          ? ('هر برگ = ' + faNum(sm, 4) + ' متر مربع؛ تعداد برگ در کارتن را وارد کنید یا متراژ کارتن را دستی بنویسید')
          : '';
        return;
      }
      const m = Stock.m2PerCartonFromSheets(sheets, sm);
      if (m > 0) {
        document.getElementById('mM2').value = m;
        calcManualFromPallets();
        hint.textContent = '= ' + faNum(m, 4) + ' متر مربع در هر کارتن (از سایز ' + size.replace(/\*/g, '×') + ')';
      } else {
        hint.textContent = 'برای محاسبه‌ی متراژ کارتن، سایز را مثل 60×60 وارد کنید';
      }
    }
    // کاربر متراژ کارتن را دستی زد: برگ در هر کارتن دیگر معتبر نیست
    function manualM2Typed() {
      const sp = document.getElementById('mSPC'); if (sp) sp.value = '';
      const h = document.getElementById('mSPCHint'); if (h) h.textContent = '';
      calcManualFromPallets();
    }
    function addManualItem() {
      const code = document.getElementById('mCode').value.trim();
      const name = document.getElementById('mName').value.trim();
      if (!code || !name) { toast('کد و نام الزامی است'); return; }
      finishAddItem(code, name, null);
    }

    function finishAddItem(code, name, photo) {
      const m2PerCarton = parseFloat(toEnNum(document.getElementById('mM2').value)) || 0;
      if (!(m2PerCarton > 0) || !Number.isFinite(m2PerCarton)) {
        toast('متراژ هر کارتن باید عددی بیشتر از صفر باشد'); return false;
      }
      const stockM2 = parseFloat(toEnNum(document.getElementById('mStock').value)) || 0;
      if (!Number.isFinite(stockM2) || stockM2 < 0) { toast('موجودی مترمربع معتبر نیست'); return false; }
      const item = {
        id: uid(),
        code,
        name,
        size: document.getElementById('mSize').value.trim().replace(/\*/g, '×'),
        grade: document.getElementById('mGrade').value.trim(),
        stockM2,
        m2PerCarton,
        sheetsPerCarton: Math.max(0, parseFloat(toEnNum(document.getElementById('mSPC')?.value)) || 0),
        cartonsPerPallet: Math.floor(parseFloat(toEnNum(document.getElementById('mCpp').value)) || 0),
        weightPerCarton: parseFloat(toEnNum(document.getElementById('mWgt').value)) || 0,
        valuePerM2: parseFloat(toEnNum(document.getElementById('mVal')?.value)) || 0,
        location: document.getElementById('mLoc').value.trim(),
        description: document.getElementById('mDesc').value.trim(),
        brand: getBrand(document.getElementById('mDesc').value),
        photo: photo
      };
      state.items.push(item);
      if (!saveStateWithAudit_({ type: 'opening', reason: 'ثبت کالای جدید', reference: item.code })) return false;
      if (document.getElementById('mPhoto')) document.getElementById('mPhoto').value = '';
      ['mCode','mName','mSize','mGrade','mStock','mM2','mSPC','mCpp','mPallets','mWgt','mLoc','mDesc'].forEach(id => {
        const el = document.getElementById(id); if (el) el.value = '';
      });
      const hintEl = document.getElementById('mSPCHint'); if (hintEl) hintEl.textContent = '';
      renderInventory();
      toast('کالا افزوده شد');
      return true;
    }

    function itemKardex(id) {
      const it = state.items.find(i => i.id === id);
      if (!it) return;
      const rows = [];
      let tc = 0, tm = 0, tk = 0;
      state.waybills.forEach(w => (w.items || []).forEach(l => {
        if (l.itemId !== id) return;
        const m2 = recordedWaybillM2_(l, it), kg = l.cartons * (it.weightPerCarton || 0);
        tc += l.cartons; tm += m2; tk += kg;
        rows.push({ date: w.date, no: w.no, customer: w.customer, colleague: w.colleague, cartons: l.cartons, m2, kg });
      }));
      rows.sort((a, b) => String(a.date).localeCompare(String(b.date)));
      const td = 'border-bottom:1px solid var(--ds-line);padding:6px;text-align:center';
      const audit = (state.stockMovements || []).filter(m => String(m.itemId) === String(id) || (!m.itemId && m.code && String(m.code) === String(it.code))).sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
      const auditBody = audit.map(m => {
        let when = '—'; try { when = new Date(m.at).toLocaleString(calLocale()); } catch (_) {}
        const delta = Number(m.deltaM2) || 0;
        return '<tr><td style="' + td + '">' + esc(when) + '</td><td style="' + td + '">' + esc(stockMovementTypeLabel_(m.type)) + '</td><td style="' + td + '">' + (delta > 0 ? '+' : '') + faNum(delta) + '</td><td style="' + td + '">' + esc(m.reason || '') + '</td><td style="' + td + '">' + esc(m.reference || '') + '</td><td style="' + td + '">' + esc(m.actor || '') + '</td></tr>';
      }).join('');
      const auditTable = '<table style="width:100%;border-collapse:collapse;font-size:11px;text-align:center"><thead><tr style="background:var(--ds-th-bg);color:var(--ds-th-tx)"><th>زمان</th><th>نوع</th><th>تغییر م²</th><th>دلیل</th><th>مرجع</th><th>ثبت‌کننده</th></tr></thead><tbody>' + (auditBody || '<tr><td colspan="6" style="padding:8px">از زمان نصب این نسخه، تغییری برای این کالا ثبت نشده است.</td></tr>') + '</tbody></table>';
      const body = rows.map(r => '<tr><td style="' + td + '">' + dateTextOf(r.date) + '</td><td style="' + td + '"><b>' + esc(r.no) + '</b></td><td style="' + td + ';text-align:right">' + esc(r.customer) + '</td><td style="' + td + '">' + esc(r.colleague || '-') + '</td><td style="' + td + '">' + fmtC(r.cartons) + '</td><td style="' + td + '">' + faNum(r.m2) + '</td><td style="' + td + '">' + faNum(r.kg) + '</td></tr>').join('');
      const ov = document.createElement('div');
      ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:100003;display:flex;align-items:flex-end;justify-content:center';
      ov.innerHTML = '<div style="background:var(--ds-surface);border-radius:18px 18px 0 0;padding:16px;width:100%;max-width:600px;max-height:90vh;overflow:auto;direction:rtl">' +
        '<div style="font-weight:700;color:var(--text);font-size:16px">کارتکس کالا: ' + esc(it.name) + '</div>' +
        '<div style="font-size:12px;color:var(--muted);margin-bottom:8px">' + esc(it.code) + ' · ' + esc(it.size) + ' · ' + esc(gradeShow(it.grade)) + '</div>' +
        '<div style="font-weight:700;margin:8px 0 4px">گردش ثبت‌شده از نسخهٔ جدید</div>' + auditTable +
        '<div style="font-weight:700;margin:10px 0 4px">حواله‌های موجود (سابقهٔ پیشین)</div>' +
        '<table style="width:100%;border-collapse:collapse;font-size:12px;text-align:center"><thead><tr style="background:var(--ds-th-bg);color:var(--ds-th-tx)"><th style="padding:6px">تاریخ</th><th>حواله</th><th>مشتری</th><th>همکار</th><th>کارتن</th><th>متراژ</th><th>وزن</th></tr></thead>' +
        '<tbody>' + (body || '<tr><td colspan="7" style="padding:10px">این کالا در هیچ حواله‌ای نیست</td></tr>') + '</tbody>' +
        '<tfoot><tr style="font-weight:700"><td colspan="4" style="padding:6px">جمع</td><td>' + fmtC(tc) + '</td><td>' + faNum(tm) + '</td><td>' + faNum(tk) + '</td></tr></tfoot></table>' +
        '<div style="display:flex;gap:8px;margin-top:12px"><button id="ikPrint" class="btn btn-primary" style="flex:1">چاپ / PDF</button><button id="ikClose" class="btn btn-outline" style="flex:1">بستن</button></div></div>';
      document.body.appendChild(ov);
      ov.addEventListener('click', e => { if (e.target === ov) ov.remove(); });
      ov.querySelector('#ikClose').onclick = () => ov.remove();
      ov.querySelector('#ikPrint').onclick = () => {
        ov.remove();
        const thStyle = 'background:#000000;color:#fff;padding:6px;border:1px solid #000000';
        const printHtml = '<div style="font-family:Vazirmatn,Tahoma,sans-serif;direction:rtl;padding:10px;background:#fff;color:#000000">' +
          receiptHeaderHtml('کارتکس کالا', todayISO(), 'تاریخ', '', true) +
          '<div style="font-weight:700;font-size:15px;margin:10px 0 4px">' + esc(it.name) + '</div>' +
          '<div style="font-size:12px;color:var(--muted);margin-bottom:10px">کد: ' + esc(it.code) + ' · سایز: ' + esc(it.size || '—') + ' · گرید: ' + esc(gradeShow(it.grade)) + ' · موجودی فعلی: ' + faNum(it.stockM2 || 0) + ' متر</div>' +
          '<div style="font-weight:700;font-size:13px;margin:8px 0 4px">حواله‌های مرتبط</div>' +
          '<table style="width:100%;border-collapse:collapse;font-size:12px;text-align:center"><thead><tr>' +
            '<th style="' + thStyle + '">تاریخ</th><th style="' + thStyle + '">حواله</th><th style="' + thStyle + '">مشتری</th>' +
            '<th style="' + thStyle + '">همکار</th><th style="' + thStyle + '">کارتن</th><th style="' + thStyle + '">متراژ</th><th style="' + thStyle + '">وزن</th>' +
          '</tr></thead><tbody>' + (body || '<tr><td colspan="7" style="padding:10px">این کالا در هیچ حواله‌ای نیست</td></tr>') + '</tbody>' +
          '<tfoot><tr style="font-weight:700;background:#ffffff;color:#000000"><td colspan="4" style="padding:6px">جمع</td><td>' + fmtC(tc) + '</td><td>' + faNum(tm) + '</td><td>' + faNum(tk) + '</td></tr></tfoot></table>' +
          '<div style="font-weight:700;font-size:13px;margin:14px 0 4px">گردش ثبت‌شدهٔ موجودی</div>' + auditTable +
          '</div>';
        printHtmlNow(printHtml);
      };
    }

    function editItem(id) {
      const it = state.items.find(i => i.id === id);
      if (!it) return;
      const f = (label, key, type, step) => '<div><label>' + label + '</label><input data-k="' + key + '" data-orig="' + esc(it[key] == null ? '' : it[key]) + '" type="' + (type || 'text') + '"' +
        (step ? ' step="' + step + '"' : '') + ' value="' + esc(it[key] == null ? '' : it[key]) + '" /></div>';
      const sp0 = Stock.splitStock(Number(it.stockM2) || 0, Number(it.m2PerCarton) || 0, sheetM2(it.size));
      const ov = document.createElement('div');
      ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:100002;display:flex;align-items:flex-end;justify-content:center';
      ov.innerHTML = '<div style="background:var(--ds-surface);border-radius:18px 18px 0 0;padding:16px;width:100%;max-width:560px;max-height:90vh;overflow:auto;direction:rtl">' +
        '<div style="font-weight:700;color:var(--text);font-size:16px;margin-bottom:10px">ویرایش کالا</div>' +
        '<div class="row">' + f('کد طرح', 'code') + f('نام طرح', 'name') + '</div>' +
        '<div class="row">' + f('سایز', 'size') + f('گرید / درجه', 'grade') + '</div>' +
        '<div class="row">' + f('برگ در هر کارتن (اختیاری)', 'sheetsPerCarton', 'number', '1') + '</div>' +
        '<div data-k="sheetsHint" style="font-size:11px;color:var(--muted);margin:-4px 0 6px"></div>' +
        '<div class="row">' + f('متراژ موجود', 'stockM2', 'number', '0.01') + f('متراژ هر کارتن', 'm2PerCarton', 'number', '0.01') + '</div>' +
        '<div class="row"><div><label>کارتن موجود</label><input data-k="cartonsVirt" type="number" min="0" step="1" value="' + sp0.cartons + '" /></div>' +
        '<div><label>برگ اضافه (تک‌تایل)</label><input data-k="sheetsVirt" type="number" min="0" step="1" value="' + sp0.sheets + '" /></div></div>' +
        '<div style="font-size:11px;color:var(--muted);margin:-4px 0 6px">با تغییر تعداد کارتن یا برگ، متراژ همین‌جا و هنگام ذخیره بازحساب می‌شود. اگر فقط متراژ را تغییر دهید، همان متراژ ثبت می‌شود. اگر نرخ کارتن یا سایز را عوض کنید، متراژ کل ثابت می‌ماند و کارتن و برگ دوباره حساب می‌شوند.</div>' +
        '<div class="row">' + f('کارتن در پالت', 'cartonsPerPallet', 'number') + f('وزن هر کارتن (کیلو)', 'weightPerCarton', 'number', '0.01') + '</div>' +
        '<div class="row">' + f('ارزش هر متر مربع', 'valuePerM2', 'number', '1') + '</div>' +
        '<div class="row">' + f('جایگاه', 'location') + f('توضیحات / برند', 'description') + '</div>' +
        '<label>دلیل تغییر موجودی (هنگام تغییر مقدار الزامی است)</label><input data-k="auditReason" placeholder="مثلاً شمارش مجدد / شکستگی" />' +
        '<div style="display:flex;gap:8px;margin-top:12px"><button id="eiSave" class="btn btn-primary" style="flex:1">ذخیره</button><button id="eiCancel" class="btn btn-outline" style="flex:1">انصراف</button></div></div>';
      document.body.appendChild(ov);
      if (typeof digitsLatin_ === 'function') digitsLatin_(ov);
      const fld = k => ov.querySelector('[data-k="' + k + '"]');
      // مبنای محاسبه: تعداد کارتن/برگ نمایش‌داده‌شده و متراژ دقیق هر بخش
      const keep = { c0: sp0.cartons, s0: sp0.sheets, kc: sp0.cartonsM2, ks: sp0.sheetsM2 };
      let stockEditedByUser = false;

      // کارتن یا برگ تایپ شد → موجودی همان‌جا بازحساب می‌شود (بخش دست‌نخورده دقیق می‌ماند)
      const recalcStock = () => {
        const rate = Math.max(0, parseFloat(toEnNum(fld('m2PerCarton').value)) || 0);
        const area = sheetM2(fld('size').value);
        const c = parseFloat(toEnNum(fld('cartonsVirt').value.trim()));
        const s = parseFloat(toEnNum(fld('sheetsVirt').value.trim()));
        if (!Number.isInteger(c) || !Number.isInteger(s) || c < 0 || s < 0 || !(rate > 0) || (s > 0 && !(area > 0))) return;
        const cChanged = c !== keep.c0, sChanged = s !== keep.s0;
        if (!cChanged && !sChanged) return;
        fld('stockM2').value = String(Stock.stockAfterEdit({
          rate: rate, area: area, cartonsIn: c, sheetsIn: s,
          cartonsChanged: cChanged, sheetsChanged: sChanged,
          keptCartonsM2: keep.kc, keptSheetsM2: keep.ks, typedStock: 0
        }));
      };

      // نرخ/سایز/برگ در هر کارتن عوض شد → کارتن و برگ نمایشی از موجودی دوباره حساب می‌شود
      const refreshSplit = () => {
        const size = fld('size').value.trim();
        const hint = fld('sheetsHint');
        const spRaw = fld('sheetsPerCarton').value.trim();
        if (spRaw !== '') {
          const m = Stock.m2PerCartonFromSheets(spRaw, sheetM2(size));
          if (m > 0) {
            fld('m2PerCarton').value = m;
            hint.textContent = '= ' + faNum(m, 4) + ' متر مربع در هر کارتن (از سایز ' + size.replace(/\*/g, '×') + ')';
          } else {
            hint.textContent = 'برای محاسبه‌ی متراژ کارتن، سایز را مثل 60×60 وارد کنید';
          }
        } else {
          hint.textContent = '';
        }
        const rate = Math.max(0, parseFloat(toEnNum(fld('m2PerCarton').value)) || 0);
        const base = Math.max(0, parseFloat(toEnNum(fld('stockM2').value)) || 0);
        const sp = Stock.splitStock(base, rate, sheetM2(size));
        fld('cartonsVirt').value = String(sp.cartons);
        fld('sheetsVirt').value = String(sp.sheets);
        keep.c0 = sp.cartons; keep.s0 = sp.sheets; keep.kc = sp.cartonsM2; keep.ks = sp.sheetsM2;
      };

      fld('cartonsVirt').addEventListener('input', recalcStock);
      fld('sheetsVirt').addEventListener('input', recalcStock);
      fld('stockM2').addEventListener('input', () => { stockEditedByUser = true; refreshSplit(); });
      fld('sheetsPerCarton').addEventListener('input', refreshSplit);
      fld('size').addEventListener('input', refreshSplit);
      fld('m2PerCarton').addEventListener('input', () => {
        // متراژ کارتن را دستی عوض کردند: برگ در هر کارتن دیگر معتبر نیست
        const had = fld('sheetsPerCarton').value.trim() !== '';
        fld('sheetsPerCarton').value = '';
        refreshSplit();
        if (had) fld('sheetsHint').textContent = 'برگ در هر کارتن پاک شد چون متراژ کارتن را دستی وارد کردید';
      });
      ov.querySelector('#eiCancel').onclick = () => ov.remove();
      ov.addEventListener('click', e => { if (e.target === ov) ov.remove(); });

      ov.querySelector('#eiSave').onclick = () => {
        const get = k => fld(k).value.trim();
        const code = get('code'), name = get('name');
        if (!code || !name) { toast('کد و نام الزامی است'); return; }
        const newSize = get('size');
        const newM2PerCarton = Math.max(0, parseFloat(toEnNum(get('m2PerCarton'))) || 0);
        const area = sheetM2(newSize);
        const stockTyped = Math.max(0, parseFloat(toEnNum(get('stockM2'))) || 0);
        const cRaw = toEnNum(get('cartonsVirt')), sRaw = toEnNum(get('sheetsVirt'));
        const c = parseFloat(cRaw), s = parseFloat(sRaw);
        const cChanged = cRaw !== '' && c !== keep.c0;
        const sChanged = sRaw !== '' && s !== keep.s0;
        let newStock;
        if (cChanged || sChanged) {
          if (!Number.isInteger(c) || !Number.isInteger(s) || c < 0 || s < 0) { toast('تعداد کارتن و برگ باید عدد صحیح باشد'); return; }
          if (cChanged && !(newM2PerCarton > 0)) { toast('متراژ هر کارتن باید عددی بیشتر از صفر باشد'); return; }
          if (sChanged && !(area > 0)) { toast('برای تغییر تعداد برگ، سایز معتبر مانند ۶۰×۶۰ وارد کنید'); return; }
          newStock = Stock.stockAfterEdit({
            rate: newM2PerCarton, area: area, cartonsIn: c, sheetsIn: s,
            cartonsChanged: cChanged, sheetsChanged: sChanged,
            keptCartonsM2: keep.kc, keptSheetsM2: keep.ks, typedStock: stockTyped
          });
        } else if (stockEditedByUser) {
          newStock = stockTyped;
        } else {
          newStock = Math.max(0, Number(it.stockM2) || 0);
        }
        const auditReason = get('auditReason');
        if (Math.abs(newStock - (Number(it.stockM2) || 0)) >= 0.0001 && !auditReason) { toast('برای تغییر موجودی، دلیل را وارد کنید'); return; }
        it.code = code; it.name = name; it.size = newSize; it.grade = get('grade');
        it.sheetsPerCarton = Math.max(0, parseFloat(toEnNum(get('sheetsPerCarton'))) || 0);
        it.m2PerCarton = newM2PerCarton; it.stockM2 = newStock;
        it.cartonsPerPallet = Math.max(0, Math.floor(parseFloat(toEnNum(get('cartonsPerPallet'))) || 0));
        it.weightPerCarton = Math.max(0, parseFloat(toEnNum(get('weightPerCarton'))) || 0);
        it.valuePerM2 = Math.max(0, parseFloat(toEnNum(get('valuePerM2'))) || 0);
        it.location = get('location'); it.description = get('description'); it.brand = getBrand(it.description);
        if (!saveStateWithAudit_({ type: 'adjustment', reason: auditReason || 'ویرایش مشخصات کالا', reference: it.code })) { renderInventory(); return; }
        ov.remove(); renderInventory(); toast('کالا ویرایش شد');
      };
    }
    function deleteItem(id) {
      const it = state.items.find(i => String(i.id) === String(id));
      if (!it) return;
      const stock = Number(it.stockM2) || 0;
      const hasStock = stock > ITEM_STOCK_ZERO_EPSILON;
      const warning = hasStock
        ? 'این کالا ' + faNum(stock) + ' متر مربع موجودی دارد. برای بایگانی، موجودی آن صفر و در گردش موجودی ثبت می‌شود. سوابق حواله و کارتکس حفظ می‌شود. ادامه می‌دهید؟'
        : 'این کالا به بایگانی منتقل می‌شود؛ سوابق حواله و کارتکس حفظ می‌شود و حذف دائمی نیست. ادامه می‌دهید؟';
      if (!confirm(warning)) return;
      if (hasStock) it.stockM2 = 0;
      it.archived = true;
      it.archiveType = 'manual';
      it.archivedAt = new Date().toISOString();
      it.archiveReason = 'بایگانی دستی توسط کاربر';
      if (!saveStateWithAudit_({ type: 'item-delete', reason: hasStock ? 'بایگانی دستی کالا و اصلاح موجودی' : 'بایگانی دستی کالا', reference: it.code || '' })) { renderInventory(); return false; }
      renderInventory();
      toast('کالا با حفظ سوابق به بایگانی منتقل شد');
    }

    function restoreArchivedItem_(id) {
      const it = state.items.find(i => String(i.id) === String(id));
      if (!it || !it.archived) return;
      if (!confirm('این کالا از بایگانی خارج و در فهرست فعال نمایش داده شود؟')) return;
      it.archived = false;
      if ((Number(it.stockM2) || 0) <= ITEM_STOCK_ZERO_EPSILON) it.manualUnarchived = true;
      delete it.archiveType;
      delete it.archivedAt;
      delete it.archiveReason;
      if (!saveState()) { renderInventory(); return false; }
      renderInventory();
      toast('کالا از بایگانی خارج شد');
    }

    function renderInventory() {
      const q = (document.getElementById('invSearch')?.value || '').trim().toLowerCase();
      const brandFilters = document.getElementById('brandFilters');
      const viewItems = state.items.filter(i => !!i.archived === inventoryArchiveView_);
      const brands = [...new Set(viewItems.map(i => i.brand || 'سایر'))].sort();
      // brand chips
      if (brandFilters) {
        const activeBrand = brandFilters.dataset.active || '';
        brandFilters.innerHTML = '<button class="chip ' + (!activeBrand ? 'active' : '') + '" onclick="setBrandFilter(\'\',this)">همه</button>' +
          brands.map(b => '<button class="chip ' + (activeBrand === b ? 'active' : '') + '" onclick="setBrandFilter(\'' + escJsAttr(b) + '\',this)">' + esc(b) + '</button>').join('');
      }
      const activeBrand = brandFilters?.dataset.active || '';
      const archiveFilters = document.getElementById('invArchiveFilters');
      if (archiveFilters) {
        const archivedCount = state.items.filter(i => i.archived).length;
        archiveFilters.innerHTML = '<button class="chip ' + (!inventoryArchiveView_ ? 'active' : '') + '" onclick="setInventoryArchiveView_(false)">فعال</button>' +
          '<button class="chip ' + (inventoryArchiveView_ ? 'active' : '') + '" onclick="setInventoryArchiveView_(true)">بایگانی (' + faNum(archivedCount, 0) + ')</button>';
      }
      let list = viewItems.filter(i => {
        if (activeBrand && (i.brand || 'سایر') !== activeBrand) return false;
        if (!q) return true;
        const s = (i.code + ' ' + i.name + ' ' + i.size + ' ' + i.location + ' ' + (i.description || '')).toLowerCase();
        return s.includes(q);
      });
      const totalM2 = list.reduce((s, i) => s + (i.stockM2 || 0), 0);
      document.getElementById('invStats').innerHTML =
        '<div class="stat"><div class="val">' + faNum(list.length, 0) + '</div><div class="lbl">کالا</div></div>' +
        '<div class="stat"><div class="val">' + faNum(totalM2) + '</div><div class="lbl">متر مربع</div></div>';

      const tbody = document.getElementById('invBody');
      if (!list.length) {
        tbody.innerHTML = '<tr><td colspan="8" class="empty">کالایی یافت نشد</td></tr>';
        return;
      }
      tbody.innerHTML = list.map(i => {
        const cartons = calcCartons(i.stockM2, i.m2PerCarton);
        const { pallets, remain } = calcPallets(cartons, i.cartonsPerPallet);
        const palletStr = pallets ? (faNum(pallets, 0) + (remain ? ' + ' + faNum(remain, 0) + ' ک' : '')) : faNum(cartons, 0) + ' ک';
        return '<tr data-item-id="' + esc(i.id) + '" data-archived="' + (i.archived ? 'true' : 'false') + '">' +
          '<td>' + esc(i.code) + '</td>' +
          '<td class="inventory-item-name" title="برای کارتکس لمس کنید؛ برای عملیات بیشتر روی نام بکشید">' + esc(i.name) + '</td>' +
          '<td>' + esc(i.size) + '</td>' +
          '<td>' + esc(i.grade) + '</td>' +
          '<td>' + faNum(i.stockM2) + '</td>' +
          '<td>' + cartonsText_(i) + '</td>' +
          '<td>' + palletStr + '</td>' +
          '<td>' + esc(i.location) + '</td>' +
          '</tr>';
      }).join('');
    }

    function setInventoryArchiveView_(showArchived) {
      inventoryArchiveView_ = !!showArchived;
      const filters = document.getElementById('brandFilters');
      if (filters) filters.dataset.active = '';
      renderInventory();
    }

    function setBrandFilter(b, el) {
      document.getElementById('brandFilters').dataset.active = b;
      document.querySelectorAll('#brandFilters .chip').forEach(c => c.classList.remove('active'));
      el.classList.add('active');
      renderInventory();
    }

    function pickCol(row, names) {
      const norm = s => String(s || '').replace(/[\s\u200c\u200d\u200e\u200f\/\\_\-]/g, '').toLowerCase();
      const want = names.map(norm);
      const keys = Object.keys(row);
      for (const w of want) {
        const k = keys.find(x => norm(x) === w);
        if (k !== undefined && row[k] !== undefined && row[k] !== null && String(row[k]).trim() !== '') return row[k];
      }
      return '';
    }
    function numFa(v) {
      return String(v ?? 0).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g, '.').replace(/[,،٬]/g, '');
    }
    function handleExcelImport(e) {
      const file = e.target.files[0];
      if (!file) return;
      if (!confirm('موجودی با فایل جدید به‌روز می‌شود؛ کالاهای جدید اضافه و حواله‌ها حفظ می‌شوند. ادامه می‌دهید؟')) {
        e.target.value = '';
        return;
      }
      return withXlsx(() => {
        const reader = new FileReader();
        reader.onload = function (ev) {
          try {
            const data = new Uint8Array(ev.target.result);
            const wb = XLSX.read(data, { type: 'array', cellDates: true });
            let sheetName = wb.SheetNames.find(n => n.trim() === 'Base') || wb.SheetNames[0];
            const sheet = wb.Sheets[sheetName];
            const rows = XLSX.utils.sheet_to_json(sheet, { defval: '', raw: false });
            if (!rows.length) {
              toast('شیت خالی است');
              return;
            }
            const curYear = new Date().getFullYear();
            const items = [];
            let skippedNegative = 0;
            rows.forEach((row) => {
              let code = row['کد طرح'] ?? row['کد'] ?? row['code'] ?? '';
              let name = row['نام طرح'] ?? row['نام'] ?? row['name'] ?? '';
              // handle Excel date-converted codes
              if (code instanceof Date || (typeof code === 'object' && code && code.getFullYear)) {
                const y = code.getFullYear();
                const m = code.getMonth() + 1;
                const d = code.getDate();
                if (y === curYear) code = m + '-' + d;
                else code = y + '-' + m;
              } else if (typeof code === 'number') {
                try {
                  const dt = XLSX.SSF.parse_date_code(code);
                  if (dt) {
                    if (dt.y === curYear) code = dt.m + '-' + dt.d;
                    else code = dt.y + '-' + dt.m;
                  }
                } catch (_) {}
              }
              code = String(code).trim();
              name = String(name).trim();
              if (!code || !name) return; // skip summary rows

              let size = String(row['سایز'] ?? row['size'] ?? '').replace(/\*/g, '×').trim();
              let gradeRaw = pickCol(row, ['گرید / درجه', 'گرید', 'درجه', 'grade']);
              let grade = numFa(gradeRaw).trim();
              if (/^\d+(\.0+)?$/.test(grade)) grade = String(parseInt(grade, 10));

              const cppRaw = pickCol(row, ['کارتن در هر پالت', 'کارتن در پالت', 'کارتن در پالت']);
              const cpp = Math.max(0, Math.floor(parseFloat(numFa(cppRaw || 0)) || 0));
              const m2cRaw = pickCol(row, ['متراژ هر کارتن', 'متراژ کارتن', 'm2percarton']);
              const m2c = Math.max(0, parseFloat(numFa(m2cRaw || 0)) || 0);
              const wgtRaw = pickCol(row, ['وزن هر کارتن', 'وزن کارتن']);
              const wgt = Math.max(0, parseFloat(numFa(wgtRaw || 0)) || 0);
              const valRaw = pickCol(row, ['ارزش هر متر', 'ارزش', 'valueperm2']);
              const valM2 = Math.max(0, parseFloat(numFa(valRaw || 0)) || 0);
              const stockRaw = pickCol(row, ['موجودی نهایی (متراژ)', 'موجودی نهایی', 'موجودی', 'متراژ کل', 'متراژ']);
              const cartonsRaw = pickCol(row, ['کل کارتن', 'کارتن']);
              const stockProvided = stockRaw !== '' || cartonsRaw !== '';
              const parsedStock = stockRaw !== '' ? parseFloat(numFa(stockRaw)) : (cartonsRaw !== '' ? (parseFloat(numFa(cartonsRaw)) || 0) * m2c : null);
              if (stockProvided && (!Number.isFinite(parsedStock) || parsedStock < 0)) { skippedNegative++; return; }
              const stock = parsedStock == null ? 0 : parsedStock;
              let loc = String(pickCol(row, ['جایگاه نهایی', 'جایگاه', 'location']) || '').trim();
              let desc = String(pickCol(row, ['توضیحات', 'description']) || '').trim();

              items.push({
                id: uid(),
                code, name, size, grade,
                cartonsPerPallet: cpp,
                m2PerCarton: m2c,
                weightPerCarton: wgt,
                valuePerM2: valM2,
                stockM2: +stock.toFixed(4),
                location: loc,
                description: desc,
                brand: desc ? getBrand(desc) : '',
                __provided: { stock: stockProvided, size: pickCol(row, ['سایز', 'size']) !== '', cpp: cppRaw !== '', m2c: m2cRaw !== '', weight: wgtRaw !== '', value: valRaw !== '', location: pickCol(row, ['جایگاه نهایی', 'جایگاه', 'location']) !== '', description: pickCol(row, ['توضیحات', 'description']) !== '' }
              });
            });

            // تطبیق یکتا بر اساس (کد، گرید) تا دو گرید از یک کد هرگز id تکراری نگیرند
            const oldItems = state.items || [];
            const usedOldIds = new Set();
            const keyOf = (x) => String(x.code || '').trim() + '\u0000' + String(gradeShow(x.grade) || '').trim();
            const importedKeys = new Set();
            for (const row of items) {
              const key = keyOf(row);
              if (importedKeys.has(key)) { toast('واردسازی لغو شد؛ فایل برای کد و گرید تکراری ردیف دارد: ' + key.split('\u0000').join(' / ')); return; }
              importedKeys.add(key);
            }
            items.forEach((ni, itemIndex) => {
              const nk = keyOf(ni);
              const exact = oldItems.find(x => !usedOldIds.has(x.id) && keyOf(x) === nk);
              if (exact) {
                const provided = ni.__provided || {};
                const merged = Object.assign({}, exact, ni, { id: exact.id });
                if (!provided.stock) merged.stockM2 = exact.stockM2;
                if (!provided.size) merged.size = exact.size;
                if (!provided.cpp) merged.cartonsPerPallet = exact.cartonsPerPallet;
                if (!provided.m2c) merged.m2PerCarton = exact.m2PerCarton;
                if (!provided.weight) merged.weightPerCarton = exact.weightPerCarton;
                if (!provided.value) merged.valuePerM2 = exact.valuePerM2;
                if (!provided.location) merged.location = exact.location;
                if (!provided.description) { merged.description = exact.description; merged.brand = exact.brand; }
                ni = merged;
                items[itemIndex] = ni;
                usedOldIds.add(exact.id);
              } else if (!ni.__provided.stock) {
                ni.stockM2 = 0;
              }
              delete ni.__provided;
            });
            const keptOld = oldItems.filter(o => !usedOldIds.has(o.id));
            const previousItems = state.items;
            state.items = items.concat(keptOld);
            if (!saveStateWithAudit_({ type: 'import', reason: 'ورود/به‌روزرسانی موجودی از فایل اکسل' })) { state.items = previousItems; toast('واردسازی ذخیره نشد؛ موجودی قبلی حفظ شد.'); return; }
            renderAll();
            if (typeof refreshItemList === 'function') refreshItemList();
            toast(faNum(items.length, 0) + ' کالا وارد شد' + (skippedNegative ? ' (' + faNum(skippedNegative, 0) + ' ردیف نامعتبر/منفی رد شد)' : ''));
          } catch (err) {
            console.error(err);
            toast('خطا در خواندن فایل: ' + err.message);
          } finally {
            e.target.value = '';
          }
        };
        reader.readAsArrayBuffer(file);
      });
    }

    function exportInventoryExcel() {
      return withXlsx(() => {
        const data = state.items.map(i => {
          const cartons = calcCartons(i.stockM2, i.m2PerCarton);
          const { pallets } = calcPallets(cartons, i.cartonsPerPallet);
          const rem = cartonRemainder_(i);
          return {
            'کد': i.code,
            'نام': i.name,
            'سایز': i.size,
            'گرید': i.grade,
            'جایگاه': i.location,
            'متراژ': i.stockM2,
            'کارتن': cartons,
            'متراژ هر کارتن': i.m2PerCarton,
            'کارتن در هر پالت': i.cartonsPerPallet,
            'وزن هر کارتن': i.weightPerCarton,
            'ارزش هر متر': i.valuePerM2,
            'برگ': rem.sheets,
            'باقیمانده متراژ': rem.leftM2,
            'پالت': pallets,
            'توضیحات': i.description
          };
        });
        const ws = XLSX.utils.json_to_sheet(data);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'موجودی');
        XLSX.writeFile(wb, 'mojoodi-amin.xlsx');
      });
    }

    
    // ==================== INCOMING (حواله ورودی) ====================
    function addIncomingItemRow() {
      const div = document.getElementById('inItems');
      if (!div) return;
      const row = document.createElement('div');
      row.className = 'item-row incoming-item-row';
      const opts = state.items.map(i =>
        '<option value="' + i.id + '">' + esc(i.code) + ' | ' + esc(i.name) + ' | ' + esc(i.size) + '</option>'
      ).join('');
      row.innerHTML =
        '<div class="in-existing-field"><label>کالای موجود (اختیاری)</label><select class="in-item-select"><option value="">کالای جدید را وارد می‌کنم</option>' + opts + '</select><small>اگر کالا قبلاً ثبت نشده، همین گزینه را خالی بگذارید.</small></div>' +
        '<div><label>کد کالا *</label><input class="in-new-code" placeholder="مثلاً 1201" /></div>' +
        '<div><label>نام طرح *</label><input class="in-new-name" placeholder="نام کامل کالا" /></div>' +
        '<div><label>سایز</label><input class="in-new-size" placeholder="مثلاً 60×60" /></div>' +
        '<div><label>درجه / گرید</label><input class="in-grade" placeholder="مثلاً 1 یا A" /></div>' +
        '<div><label>تعداد کارتن *</label><input type="number" class="in-cartons" min="1" value="1" /></div>' +
        '<div><label>متراژ هر کارتن *</label><input type="number" step="0.01" class="in-m2c" placeholder="مثلاً 1.44" /></div>' +
        '<div><label>کارتن در پالت</label><input type="number" class="in-cpp" min="0" step="1" placeholder="اختیاری" /></div>' +
        '<div><label>تعداد پالت (اطلاعاتی)</label><input type="number" step="0.01" class="in-pallets" min="0" placeholder="اختیاری" /><small>موجودی از تعداد کارتن محاسبه می‌شود؛ تعداد پالت فقط اطلاعاتی است.</small></div>' +
        '<div><label>وزن هر کارتن</label><input type="number" step="0.01" class="in-weight" min="0" placeholder="کیلو" /></div>' +
        '<div><label>ارزش هر متر</label><input type="number" step="1" class="in-value" min="0" placeholder="اختیاری" /></div>' +
        '<div><label>جایگاه</label><input class="in-location" placeholder="مثلاً A-12" /></div>' +
        '<div><label>توضیحات / برند</label><input class="in-description" placeholder="اختیاری" /></div>' +
        '<button class="btn btn-danger btn-sm in-remove" title="حذف ردیف" onclick="this.parentElement.remove()">×</button>';
      div.appendChild(row);
    }

    function updateInDateLabel() {
      const el = document.getElementById('inDate');
      const label = document.getElementById('inDateLabel');
      if (el && label) label.textContent = el.value ? faDate(el.value) : '';
    }

    function saveIncoming() {
      const no = (document.getElementById('inNo')?.value || '').trim();
      const date = document.getElementById('inDate')?.value || todayISO();
      const supplier = (document.getElementById('inSupplier')?.value || '').trim();
      const notes = (document.getElementById('inNotes')?.value || '').trim();
      const driverIn = (document.getElementById('inDriver')?.value || '').trim();
      const editingId = window.__editingIncomingId || null;
      const priorReceipt = editingId && (state.incomings || []).find(r => r.id === editingId);
      const lines = [], stagedItems = [], stockDeltas = new Map(), stagedByGrade = new Map();
      let hasError = false;
      const stagedKey = (code, grade) => String(code) + '\u0000' + String(grade || '');

      document.querySelectorAll('#inItems .item-row').forEach(row => {
        if (hasError) return;
        const existingId = row.querySelector('.in-item-select')?.value;
        const rawCartons = String(row.querySelector('.in-cartons')?.value || '').trim();
        if (!rawCartons) return;
        const cartons = parseFloat(toEnNum(rawCartons));
        if (!Number.isFinite(cartons) || cartons < 0) {
          toast('تعداد کارتن باید عدد معتبر و نامنفی باشد'); hasError = true; return;
        }
        if (cartons === 0) return;

        if (existingId) {
          let item = state.items.find(i => i.id === existingId);
          if (!item) { toast('کالای انتخاب‌شده دیگر در موجودی وجود ندارد'); hasError = true; return; }
          const wantGrade = (row.querySelector('.in-grade')?.value || '').trim();
          if (wantGrade && wantGrade !== String(item.grade || '')) {
            const key = stagedKey(item.code, wantGrade);
            const gItem = state.items.find(i => i.code === item.code && String(i.grade || '') === wantGrade) || stagedByGrade.get(key);
            if (gItem) { item = gItem; }
            else {
              const created = Object.assign({}, item, { id: uid(), grade: wantGrade, stockM2: 0 });
              created.cellStock = {};
              delete created._lastTotal;
              stagedItems.push(created); stagedByGrade.set(key, created); item = created;
            }
          }
          const enteredRate = parseFloat(toEnNum(row.querySelector('.in-m2c')?.value || ''));
          const rate = Number.isFinite(enteredRate) && enteredRate > 0 ? enteredRate : Number(item.m2PerCarton);
          if (!Number.isFinite(rate) || rate <= 0) { toast('متراژ هر کارتن برای «' + item.name + '» باید بیشتر از صفر باشد'); hasError = true; return; }
          const m2 = +(cartons * rate).toFixed(4);
          stockDeltas.set(item.id, (stockDeltas.get(item.id) || 0) + m2);
          let originalLine = null;
          if (priorReceipt && row.dataset.originalLine) {
            try { originalLine = JSON.parse(row.dataset.originalLine); } catch (e) {}
            if (!originalLine || originalLine.itemId !== item.id) originalLine = null;
          }
          lines.push(Object.assign({}, originalLine || {}, {
            itemId: item.id, code: (originalLine && originalLine.code) || item.code,
            name: (originalLine && originalLine.name) || item.name,
            size: (originalLine && originalLine.size) || item.size,
            grade: originalLine && originalLine.grade != null ? originalLine.grade : (item.grade || ''),
            cartons, m2, m2PerCarton: rate
          }));
        } else {
          const code = (row.querySelector('.in-new-code')?.value || '').trim();
          const name = (row.querySelector('.in-new-name')?.value || '').trim();
          const size = (row.querySelector('.in-new-size')?.value || '').trim().replace(/\*/g, '×');
          const m2c = parseFloat(toEnNum(row.querySelector('.in-m2c')?.value)) || 0;
          const grade = (row.querySelector('.in-grade')?.value || '').trim();
          const cpp = parseFloat(toEnNum(row.querySelector('.in-cpp')?.value)) || 0;
          const pallets = parseFloat(toEnNum(row.querySelector('.in-pallets')?.value)) || 0;
          const weight = parseFloat(toEnNum(row.querySelector('.in-weight')?.value)) || 0;
          const valuePerM2 = parseFloat(toEnNum(row.querySelector('.in-value')?.value)) || 0;
          const location = (row.querySelector('.in-location')?.value || '').trim();
          const description = (row.querySelector('.in-description')?.value || '').trim();
          if (!code || !name) {
            toast('برای کالای جدید کد و نام الزامی است');
            hasError = true;
            return;
          }
          if (m2c <= 0) {
            toast('متراژ هر کارتن برای کالای جدید الزامی است');
            hasError = true;
            return;
          }
          const key = stagedKey(code, grade);
          const duplicate = state.items.find(i => i.code === code && String(i.grade || '') === grade);
          if (duplicate) { toast('این کد و گرید از قبل در موجودی است؛ کالا را از فهرست انتخاب کنید'); hasError = true; return; }
          let newItem = stagedByGrade.get(key);
          if (newItem && (Number(newItem.m2PerCarton) !== m2c || String(newItem.name) !== name || String(newItem.size || '') !== size)) {
            toast('اطلاعات تکراری کالای جدید یکسان نیست'); hasError = true; return;
          }
          if (!newItem) {
            newItem = {
              id: uid(), code, name, size, grade,
              stockM2: 0, m2PerCarton: m2c, cartonsPerPallet: cpp,
              pallets, weightPerCarton: weight, valuePerM2,
              location, description: description || supplier || notes,
              brand: getBrand(description || supplier || notes)
            };
            newItem.cartonsPerPallet = Math.floor(Number(newItem.cartonsPerPallet) || 0);
            stagedItems.push(newItem); stagedByGrade.set(key, newItem);
          }
          const m2 = +(cartons * m2c).toFixed(4);
          stockDeltas.set(newItem.id, (stockDeltas.get(newItem.id) || 0) + m2);
          lines.push({ itemId: newItem.id, code, name, size, grade: newItem.grade || '', cartons, m2, m2PerCarton: m2c });
        }
      });

      if (hasError) return;
      if (!lines.length) { toast('حداقل یک ردیف کالا وارد کنید'); return; }

      // Apply a single net stock delta. On edits the old receipt's historical area is reversed,
      // then the replacement is applied atomically; no intermediate duplicate receipt is saved.
      const oldDeltas = new Map();
      (priorReceipt && priorReceipt.items || []).forEach(line => {
        const item = (state.items || []).find(i => i.id === line.itemId);
        if (!item) { toast('ویرایش رد شد؛ کالای رسید قبلی پیدا نشد'); hasError = true; return; }
        const amount = Number(line.m2) > 0 ? Number(line.m2) : (Number(line.cartons) || 0) * (Number(line.m2PerCarton) || Number(item.m2PerCarton) || 0);
        oldDeltas.set(item.id, (oldDeltas.get(item.id) || 0) + amount);
      });
      if (hasError) return false;
      for (const [itemId, oldM2] of oldDeltas) {
        const item = state.items.find(i => i.id === itemId);
        if ((Number(item.stockM2) || 0) + 0.0001 < oldM2) { toast('ویرایش رد شد؛ موجودی فعلی کمتر از رسید قبلی است'); return false; }
      }
      state.items.push(...stagedItems);
      const netDeltas = new Map(stockDeltas);
      oldDeltas.forEach((amount, id) => netDeltas.set(id, (netDeltas.get(id) || 0) - amount));
      for (const [itemId, delta] of netDeltas) {
        const item = state.items.find(i => i.id === itemId);
        if (!item || (Number(item.stockM2) || 0) + delta < -0.0001) { toast('ویرایش رد شد؛ موجودی کالا کافی نیست'); return false; }
      }
      netDeltas.forEach((delta, itemId) => {
        const item = state.items.find(i => i.id === itemId);
        if (item) item.stockM2 = +Math.max(0, (Number(item.stockM2) || 0) + delta).toFixed(4);
      });

      const extra = window.__incomingExtra || {};
      const rec = Object.assign({}, priorReceipt || {}, {
        id: priorReceipt ? priorReceipt.id : uid(),
        no: no || (priorReceipt && priorReceipt.no) || ('IN-' + Date.now().toString(36).toUpperCase()),
        date, supplier, notes, driver: driverIn, items: lines,
        createdAt: priorReceipt ? priorReceipt.createdAt : new Date().toISOString()
      }, extra);
      if (!extra.value && Number(extra.price) > 0) {
        const totalM2 = lines.reduce((sum, line) => sum + (Number(line.m2) || 0), 0);
        if (totalM2 > 0) rec.value = Math.round(totalM2 * Number(extra.price));
      }
      if (!state.incomings) state.incomings = [];
      if (priorReceipt) state.incomings[state.incomings.findIndex(r => r.id === editingId)] = rec;
      else state.incomings.unshift(rec);
      if (rec.driver) { state.book = state.book || { drivers: {}, colleagues: {}, customers: {} }; state.book.drivers[String(rec.driver).trim()] = state.book.drivers[String(rec.driver).trim()] || { phone: '' }; }
      if (!saveStateWithAudit_({ type: priorReceipt ? 'incoming-edit' : 'incoming', reason: (priorReceipt ? 'ویرایش رسید ورودی' : 'ثبت حواله ورودی') + (supplier ? ' از ' + supplier : ''), reference: rec.no })) return false;
      setTimeout(() => printIncoming(rec), 300);

      document.getElementById('inNo').value = '';
      document.getElementById('inSupplier').value = '';
      const inDrvEl = document.getElementById('inDriver'); if (inDrvEl) inDrvEl.value = '';
      document.getElementById('inNotes').value = '';
      document.getElementById('inItems').innerHTML = '';
      addIncomingItemRow();
      renderIncomings();
      renderInventory();
      toast('حواله ورودی ثبت شد — موجودی افزایش یافت');
      return true;
    }

    function renderIncomings() {
      const box = document.getElementById('incomingsList');
      if (!box) return;
      const list = (state.incomings || []).filter(r => !r.archived);
      if (!list.length) {
        box.innerHTML = '<div class="empty" style="padding:12px">هنوز حواله ورودی فعالی نیست</div>';
        return;
      }
      box.innerHTML = '<h4 style="margin:0 0 8px;font-size:13px;color:var(--navy)">آخرین ورودی‌ها</h4>' +
        list.slice(0, 20).map(r => {
          const totalM = (r.items || []).reduce((s, i) => s + (i.m2 || 0), 0);
          const totalC = (r.items || []).reduce((s, i) => s + (i.cartons || 0), 0);
          return '<div style="padding:10px;background:var(--ds-ok-soft);border-radius:8px;margin-bottom:8px;border:1px solid var(--ds-ok);font-size:12px">' +
            '<strong>#' + esc(r.no) + '</strong> — ' + faDate(r.date) +
            (r.supplier ? ' | ' + esc(r.supplier) : '') +
            '<br>کارتن: ' + faNum(totalC, 0) + ' | متراژ: ' + faNum(totalM) +
            (r.notes ? '<br><span style="color:var(--muted)">' + esc(r.notes) + '</span>' : '') +
            '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">' +
            '<button class="btn btn-outline btn-sm" onclick="incView && incView(\'' + escJsAttr(r.id) + '\')">مشاهده</button>' +
            '<button class="btn btn-outline btn-sm" onclick="incEdit && incEdit(\'' + escJsAttr(r.id) + '\')">ویرایش</button>' +
            '<button class="btn btn-outline btn-sm" onclick="archiveIncoming(\'' + escJsAttr(r.id) + '\')">📁 به آرشیو</button>' +
            '<button class="btn btn-danger btn-sm" onclick="deleteIncoming(\'' + escJsAttr(r.id) + '\')">حذف</button>' +
            '</div></div>';
        }).join('');
    }

    function incomingLineM2_(line, item) {
      const saved = Number(line && line.m2);
      if (Number.isFinite(saved) && saved > 0) return +saved.toFixed(4);
      const cartons = Number(line && line.cartons) || 0;
      if (cartons <= 0) return 0;
      const lineRate = Number(line && line.m2PerCarton);
      const rate = Number.isFinite(lineRate) && lineRate > 0 ? lineRate : Number(item && item.m2PerCarton);
      if (!Number.isFinite(rate) || rate <= 0) return null;
      return +(cartons * rate).toFixed(4);
    }

    function incomingItemForLine_(line) {
      if (line && line.itemId) return state.items.find(i => i.id === line.itemId) || null;
      if (!line || !(line.code || line.name)) return null;
      const matches = (state.items || []).filter(item =>
        (!line.code || String(item.code || '') === String(line.code)) &&
        (!line.name || String(item.name || '') === String(line.name)) &&
        (!line.size || String(item.size || '') === String(line.size)) &&
        (!line.grade || String(item.grade || '') === String(line.grade))
      );
      return matches.length === 1 ? matches[0] : null;
    }

    // اگر برگرداندن یک رسید موجودی را منفی می‌کند یا نرخ آن نامعلوم است، حذف باید رد شود.
    function incomingReversalBlockers_(lines, extraLines) {
      const needs = new Map();
      const unresolved = [];
      [...(lines || []), ...(extraLines || [])].forEach(l => {
        if (!l) return;
        const item = incomingItemForLine_(l);
        if (!item) {
          if ((Number(l.m2) || 0) > 0 || (Number(l.cartons) || 0) > 0) unresolved.push({ item: { name: l.name || l.code || l.itemId || 'نامشخص' }, unresolved: true });
          return;
        }
        const amount = incomingLineM2_(l, item);
        if (amount === null) { unresolved.push({ item, unresolved: true }); return; }
        needs.set(item.id, (needs.get(item.id) || 0) + amount);
      });
      const bad = [];
      needs.forEach((amount, itemId) => {
        const item = state.items.find(i => i.id === itemId);
        if (!item) return;
        const after = +((Number(item.stockM2) || 0) - amount).toFixed(4);
        if (after < -ITEM_STOCK_ZERO_EPSILON) bad.push({ item, after, amount });
      });
      return { bad, unresolved };
    }

    function incomingBlockMessage_(blockers) {
      if (blockers.unresolved && blockers.unresolved.length) {
        const firstUnknown = blockers.unresolved[0];
        return 'حذف رسید ممکن نیست؛ نرخ تاریخی یا کالای مرتبط برای «' + (firstUnknown.item.name || firstUnknown.item.code || '') + '» مشخص نیست. اطلاعات رسید را اصلاح کنید.';
      }
      const bad = blockers.bad || [];
      const first = bad[0];
      const more = bad.length > 1 ? ' (و ' + faNum(bad.length - 1, 0) + ' کالای دیگر)' : '';
      return 'حذف حواله ممکن نیست؛ موجودی «' + (first.item.name || first.item.code) + '» ' + faNum(first.item.stockM2) +
        ' متر است ولی این رسید ' + faNum(first.amount) + ' متر دارد' + more +
        '. اول حواله‌های مرتبط را بررسی یا موجودی را اصلاح کنید.';
    }

    function deleteIncoming(id) {
      if (!confirm('حذف حواله ورودی و کم کردن از موجودی؟')) return;
      const rec = (state.incomings || []).find(r => r.id === id);
      if (!rec) return false;
      const blockers = incomingReversalBlockers_(rec.items, []);
      if (blockers.bad.length || blockers.unresolved.length) { toast(incomingBlockMessage_(blockers)); return false; }
      const deltas = new Map();
      (rec.items || []).forEach(l => {
        const item = incomingItemForLine_(l);
        if (!item) return;
        deltas.set(item.id, (deltas.get(item.id) || 0) + incomingLineM2_(l, item));
      });
      deltas.forEach((amount, itemId) => {
        const item = state.items.find(i => i.id === itemId);
        if (!item) return;
        const next = +((Number(item.stockM2) || 0) - amount).toFixed(4);
        item.stockM2 = Math.abs(next) <= ITEM_STOCK_ZERO_EPSILON ? 0 : next;
      });
      state.incomings = state.incomings.filter(r => r.id !== id);
      if (!saveStateWithAudit_({ type: 'incoming-reversal', reason: 'حذف حواله ورودی و کسر از موجودی', reference: rec.no })) return false;
      renderIncomings();
      renderInventory();
      toast('حذف شد');
    }

// ==================== WAYBILL ====================
    // جایگاه خروج هر ردیف: موجودی هر جایگاه از location + cellStock خوانده می‌شود
    // (همان منطق syncCells، بدون تغییر داده) تا معلوم باشد از کدام جایگاه کم می‌شود.
    function wbLocationCells_(loc) {
      const raw = String(loc || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).toUpperCase().split(/[\s+,،\/;|]+/).filter(Boolean);
      const out = [];
      for (let i = 0; i < raw.length; i++) {
        const tok = raw[i].replace(/[-_]/g, '');
        if (/^(BR|BL|CR|CL|A|D)$/.test(tok) && i + 1 < raw.length && /^(10|[1-9])$/.test(raw[i + 1])) { out.push(tok + raw[i + 1]); i++; }
        else if (/^(BR|BL|CR|CL|A|D)(10|[1-9])$/.test(tok)) out.push(tok);
      }
      return Array.from(new Set(out));
    }
    function wbNormalizeLocation_(v) { return wbLocationCells_(v)[0] || ''; }
    function wbLocationStocks_(item) {
      if (!item) return [];
      const cells = wbLocationCells_(item.location || item.place || '');
      if (!cells.length) return [];
      const total = Math.max(0, Number(item.stockM2) || 0);
      const raw = (item.cellStock && typeof item.cellStock === 'object') ? item.cellStock : {};
      const hasCellStock = cells.some(code => Number.isFinite(Number(raw[code])));
      const map = {};
      cells.forEach(code => { map[code] = hasCellStock ? Math.max(0, Number(raw[code]) || 0) : total / cells.length; });
      const delta = total - cells.reduce((s, code) => s + map[code], 0);
      if (Math.abs(delta) > 0.0001) {
        if (delta > 0) map[cells[0]] += delta;
        else {
          let need = -delta;
          cells.slice().sort((a, b) => map[b] - map[a]).forEach(code => {
            if (need <= 0.0001) return;
            const take = Math.min(need, map[code]);
            map[code] -= take; need -= take;
          });
        }
      }
      return cells.map(code => {
        const m2 = Math.round(Math.max(0, map[code]) * 10000) / 10000;
        return { code, m2, inStock: m2 > ITEM_STOCK_ZERO_EPSILON };
      });
    }
    // تغییر موجودی کل + جایگاه(ها) با هم، تا syncCells هنگام ذخیره از جایگاه دیگری کم نکند.
    function applyItemStockDelta_(item, totalDelta, locationDeltas) {
      if (!item) return;
      const deltas = locationDeltas || {};
      const codes = Object.keys(deltas).filter(code => Math.abs(Number(deltas[code]) || 0) > 0.000001);
      if (codes.length) {
        const stocks = wbLocationStocks_(item);
        item.cellStock = {};
        stocks.forEach(s => { item.cellStock[s.code] = s.m2; });
        codes.forEach(code => {
          if (!(code in item.cellStock)) {
            item.cellStock[code] = 0;
            const cells = wbLocationCells_(item.location || item.place || '');
            if (!cells.includes(code)) item.location = cells.length ? cells.join(' + ') + ' + ' + code : code;
          }
          const next = (Number(item.cellStock[code]) || 0) + (Number(deltas[code]) || 0);
          item.cellStock[code] = Math.abs(next) <= ITEM_STOCK_ZERO_EPSILON ? 0 : +next.toFixed(4);
        });
      }
      const nextTotal = (Number(item.stockM2) || 0) + (Number(totalDelta) || 0);
      item.stockM2 = Math.abs(nextTotal) <= ITEM_STOCK_ZERO_EPSILON ? 0 : +nextTotal.toFixed(4);
      item._lastTotal = item.stockM2;
    }
    function syncWbRowLocation_(row, item) {
      const sel = row.querySelector('.wb-item-location');
      if (!sel) return '';
      const hint = row.querySelector('.wb-location-hint');
      const stocks = wbLocationStocks_(item);
      const stocked = stocks.filter(s => s.inStock);
      let current = wbNormalizeLocation_(sel.value);
      if (row.dataset.wbLocation && row.dataset.wbLocationItem === String(item && item.id || '')) {
        current = wbNormalizeLocation_(row.dataset.wbLocation);
        delete row.dataset.wbLocation; delete row.dataset.wbLocationItem;
      }
      if (!stocks.some(s => s.code === current)) current = '';
      if (stocked.length === 1) current = stocked[0].code; // فقط یک جایگاه موجود است؛ خودش همان را می‌گذارد
      const sig = String(item && item.id || '') + '|' + stocks.map(s => s.code + ':' + s.m2).join(',');
      if (sel.dataset.sig !== sig) {
        sel.dataset.sig = sig;
        if (!item) sel.innerHTML = '<option value="">اول کالا را انتخاب کنید</option>';
        else if (!stocks.length) sel.innerHTML = '<option value="">⚠ جایگاه ثبت نشده</option>';
        else {
          sel.innerHTML = (stocked.length > 1 ? '<option value="">انتخاب جایگاه خروج…</option>' : '') +
            stocks.map(s => '<option value="' + esc(s.code) + '"' + (s.inStock ? '' : ' disabled') + '>' +
              esc(s.code) + ' — موجودی ' + esc(faNum(s.m2)) + ' متر' + (s.inStock ? '' : ' (خالی)') + '</option>').join('');
        }
      }
      sel.value = current;
      sel.disabled = !item || !stocks.length || stocked.length <= 1;
      if (hint) {
        if (!item) hint.textContent = '';
        else if (!stocks.length) hint.textContent = '⚠ برای این طرح جایگاه معتبری ثبت نشده است.';
        else if (!stocked.length) hint.textContent = '⚠ این طرح در هیچ جایگاهی موجودی ندارد.';
        else if (stocked.length > 1 && !current) hint.textContent = 'این طرح در چند جایگاه موجود است؛ جایگاه خروج را انتخاب کنید.';
        else {
          const chosen = stocks.find(s => s.code === current);
          hint.textContent = chosen ? ('از جایگاه ' + chosen.code + ' کم می‌شود (موجودی آنجا ' + faNum(chosen.m2) + ' متر).') : '';
        }
      }
      return current;
    }
    function addWaybillItemRow(itemId = '', cartons = '', location = '') {
      const div = document.getElementById('wbItems');
      const row = document.createElement('div');
      row.className = 'item-row';
      refreshItemList();
      const cur = itemId ? state.items.find(i => i.id === itemId) : null;
      row.innerHTML =
        '<div style="flex:1 1 100%;display:flex;gap:6px;align-items:center">' +
          '<div style="flex:1;min-width:0"><label>کالا (با نام، کد یا سایز جستجو کنید)</label><input class="wb-item-select" list="wbItemsList" value="' + (cur ? esc(itemLabel(cur)) : '') + '" placeholder="مثلاً آبادیس یا 960905" oninput="updateWbTotals()" /></div>' +
          '<button type="button" class="btn btn-danger btn-sm" onclick="this.closest(\'.item-row\').remove();updateWbTotals()" style="margin-top:16px;flex:0 0 auto">×</button>' +
        '</div>' +
        '<div style="flex:1 1 100%;display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap">' +
          '<div><label style="margin-bottom:2px">تعداد</label><div style="display:flex;gap:4px;align-items:center">' +
            '<button type="button" class="wb-step" data-d="-1" aria-label="کم">−</button>' +
            '<input type="number" class="wb-item-cartons" min="0" step="0.01" value="' + esc(cartons) + '" oninput="updateWbTotals()" style="width:96px;text-align:center;font-size:17px;font-weight:700" />' +
            '<button type="button" class="wb-step" data-d="1" aria-label="زیاد">+</button>' +
          '</div></div>' +
          '<div class="wb-units">' +
            '<button type="button" class="wb-unit-chip active" data-u="carton">کارتن</button>' +
            '<button type="button" class="wb-unit-chip" data-u="m2">متر مربع</button>' +
            '<button type="button" class="wb-unit-chip" data-u="sheet">برگ</button>' +
          '</div>' +
          '<select class="wb-unit" onchange="updateWbTotals()" style="position:absolute;width:1px;height:1px;opacity:0;pointer-events:none" tabindex="-1" aria-hidden="true"><option value="carton">کارتن</option><option value="m2">متراژ</option><option value="sheet">برگ</option></select>' +
          '<div style="flex:1;min-width:170px"><label style="margin-bottom:2px">جایگاه خروج</label>' +
            '<select class="wb-item-location" onchange="updateWbTotals()" aria-label="جایگاه خروج این ردیف"><option value="">اول کالا را انتخاب کنید</option></select></div>' +
        '</div>';
      const lineSum = document.createElement('div'); lineSum.className = 'wb-line-sum'; row.appendChild(lineSum);
      const palHint = document.createElement('div'); palHint.className = 'wb-pal-hint'; palHint.style.cssText = 'font-size:11px;color:var(--muted);margin:2px 0 6px;flex:1 1 100%;'; row.appendChild(palHint);
      const locHint = document.createElement('div'); locHint.className = 'wb-location-hint'; locHint.style.cssText = 'font-size:11px;color:var(--muted);margin:2px 0 6px;flex:1 1 100%;'; row.appendChild(locHint);
      if (location) { row.dataset.wbLocation = wbNormalizeLocation_(location); row.dataset.wbLocationItem = String(itemId || ''); }
      div.appendChild(row);
      updateWbTotals();
    }

    function lineCartons(row) {
      const id = itemIdFromLabel(row.querySelector('.wb-item-select').value);
      const it = state.items.find(i => i.id === id);
      const v = parseFloat(toEnNum(row.querySelector('.wb-item-cartons').value)) || 0;
      const unit = row.querySelector('.wb-unit')?.value || 'carton';
      if (!it || v <= 0) return 0;
      const m = Number(it.m2PerCarton) || 0;
      if (unit === 'm2') return m > 0 ? +(v / m).toFixed(4) : 0;
      if (unit === 'sheet') {
        const sheet = sheetM2(it.size);
        return (m > 0 && sheet > 0) ? +((v * sheet) / m).toFixed(4) : 0;
      }
      return +v.toFixed(4);
    }
    function itemLabel(i) { return i.code + ' | ' + i.name + ' | ' + i.size + (i.grade ? ' | ' + gradeShow(i.grade) : ''); }
    function itemIdFromLabel(v) {
      const t = String(v || '').trim();
      const it = state.items.find(i => itemLabel(i) === t) || state.items.find(i => i.code === t);
      return it ? it.id : '';
    }
    function refreshItemList() {
      let dl = document.getElementById('wbItemsList');
      if (!dl) { dl = document.createElement('datalist'); dl.id = 'wbItemsList'; document.body.appendChild(dl); }
      dl.innerHTML = state.items.filter(i => !i.archived && i.stockM2 > ITEM_STOCK_ZERO_EPSILON)
        .map(i => '<option value="' + esc(itemLabel(i)) + '">موجودی: ' + faNum(i.stockM2) + '</option>').join('');
    }

    function updateWbTotals() {
      let totalCartons = 0, totalM2 = 0, totalWgt = 0, totalVal = 0;
      document.querySelectorAll('#wbItems .item-row').forEach(row => {
        const id = itemIdFromLabel(row.querySelector('.wb-item-select').value);
        const c = lineCartons(row);
        const item = state.items.find(i => i.id === id);
        syncWbRowLocation_(row, item || null);
        const hint = row.querySelector('.wb-pal-hint');
        const lineSum = row.querySelector('.wb-line-sum');
        if (lineSum) {
          const m2pc = item ? (Number(item.m2PerCarton) || 0) : 0;
          const cpp = item ? (Number(item.cartonsPerPallet) || 0) : 0;
          if (item) {
            const specs = [];
            specs.push(item.size ? ('سایز ' + esc(item.size)) : '⚠ سایز ثبت نشده');
            specs.push(m2pc > 0 ? ('هر کارتن ' + faNum(m2pc) + ' متر') : '⚠ متراژ کارتن ثبت نشده');
            specs.push(cpp > 0 ? ('هر پالت ' + faNum(cpp, 0) + ' کارتن' + (m2pc > 0 ? ' (' + faNum(cpp * m2pc) + ' متر)' : '')) : '⚠ کارتن در پالت ثبت نشده');
            if (Number(item.sheetsPerCarton) > 0) specs.push('هر کارتن ' + faNum(item.sheetsPerCarton, 0) + ' برگ');
            lineSum.innerHTML = '<span class="k">مشخصات طرح</span> ' + specs.join(' · ') +
              (c > 0 ? ('<br><span class="k">جمع این ردیف</span> <b>' + fmtC(c) + '</b> کارتن' +
                (m2pc > 0 ? ' × ' + faNum(m2pc) + ' = <b>' + faNum(c * m2pc) + '</b> متر مربع' : '')) : '');
          } else { lineSum.textContent = ''; }
        }
        if (hint) { const cpp = item ? Number(item.cartonsPerPallet || 0) : 0; const fullPallets = cpp > 0 ? Math.floor(c / cpp) : 0; hint.textContent = (item && c > 0 && cpp > 0) ? ('= ' + faNum(fullPallets, 0) + ' پالت کامل و ' + fmtC(c - fullPallets * cpp) + ' کارتن اضافه (هر پالت ' + faNum(cpp, 0) + ' کارتن)') : ''; }
        if (item && c > 0) {
          totalCartons += c;
          totalM2 += c * (item.m2PerCarton || 0);
          totalWgt += c * (item.weightPerCarton || 0);
          totalVal += c * (item.m2PerCarton || 0) * (item.valuePerM2 || 0);
        }
      });
      document.getElementById('wbTotals').innerHTML =
        '<div class="stat"><div class="val">' + fmtC(totalCartons) + '</div><div class="lbl">کارتن</div></div>' +
        '<div class="stat"><div class="val">' + faNum(totalM2) + '</div><div class="lbl">متر مربع</div></div>' +
        '<div class="stat"><div class="val">' + faNum(totalWgt) + '</div><div class="lbl">کیلوگرم</div></div>' +
        '<div class="stat"><div class="val">' + faNum(totalVal) + '</div><div class="lbl">ارزش (جمع)</div></div>';
    }

    function waybillReturnTotals_(sale) {
      const totals = new Map();
      const seen = new Set();
      const add = (id, cartons) => {
        if (!id) return;
        totals.set(id, (totals.get(id) || 0) + (Number(cartons) || 0));
      };
      (state.waybills || []).filter(r => r.kind === 'return' && r.returnOf === sale.id).forEach(ret => {
        if (ret.id && seen.has(ret.id)) return;
        if (ret.id) seen.add(ret.id);
        (ret.items || []).forEach(line => add(line.itemId, line.cartons));
      });
      const soldIds = new Set((sale.items || []).map(line => line.itemId));
      (state.returns || []).filter(r => String(r.refNo) === String(sale.no)).forEach(ret => {
        if (ret.id && seen.has(ret.id)) return;
        if (ret.id) seen.add(ret.id);
        let itemId = ret.itemId;
        if (!soldIds.has(itemId)) {
          const candidates = (sale.items || []).map(line => state.items.find(item => item.id === line.itemId)).filter(item => item &&
            String(item.code) === String(ret.code) && (!ret.size || String(item.size || '') === String(ret.size)) && (!ret.name || String(item.name || '') === String(ret.name)));
          const unique = [...new Set(candidates.map(item => item.id))];
          itemId = unique.length === 1 ? unique[0] : null;
        }
        add(itemId, ret.cartons);
      });
      return totals;
    }

    function waybillHasReturns_(sale) {
      return (state.waybills || []).some(r => r.kind === 'return' && r.returnOf === sale.id) ||
        (state.returns || []).some(r => String(r.refNo) === String(sale.no));
    }

    function saveWaybill() {
      const no = document.getElementById('wbNo').value.trim();
      const customer = document.getElementById('wbCustomer').value.trim();
      if (!no) { toast('شماره حواله الزامی است'); return; }
      if (!customer) { toast('نام مشتری الزامی است'); return; }
      const wbDate = document.getElementById('wbDate').value;
      const wbDateShamsi = document.getElementById('wbDateShamsi')?.value || '';
      if (!wbDate || (wbDateShamsi && jalaliToIso_(wbDateShamsi) !== wbDate)) { toast('تاریخ حواله را با تاریخ شمسی معتبر وارد کنید'); return; }
      if (state.waybills.some(w => w.no === no)) { toast('شماره حواله تکراری است'); return; }

      const lines = [];
      const requiredM2ByItem = new Map();
      const requiredM2ByItemCell = new Map();
      const itemById = new Map((state.items || []).map(item => [item.id, item]));
      let hasError = false;
      document.querySelectorAll('#wbItems .item-row').forEach(row => {
        const rawText = String(row.querySelector('.wb-item-cartons')?.value || '').trim();
        if (!rawText) return;
        const rawQuantity = parseFloat(toEnNum(rawText));
        if (!Number.isFinite(rawQuantity) || rawQuantity < 0) {
          toast('تعداد کالا معتبر نیست'); hasError = true; return;
        }
        if (rawQuantity === 0) return;
        const id = itemIdFromLabel(row.querySelector('.wb-item-select')?.value || '');
        const item = itemById.get(id);
        if (!id || !item) { toast('برای هر تعداد واردشده، یک کالای معتبر انتخاب کنید'); hasError = true; return; }
        if (!(Number(item.m2PerCarton) > 0)) { toast('متراژ هر کارتن برای «' + item.name + '» معتبر نیست'); hasError = true; return; }
        const cartons = lineCartons(row);
        if (!(cartons > 0)) { toast('واحد یا تعداد واردشده برای «' + item.name + '» معتبر نیست'); hasError = true; return; }
        const neededM2 = cartons * Number(item.m2PerCarton);
        const location = syncWbRowLocation_(row, item);
        const stocks = wbLocationStocks_(item);
        const stocked = stocks.filter(s => s.inStock);
        if (stocked.length > 1 && !location) {
          toast('«' + item.name + '» در چند جایگاه موجود است؛ جایگاه خروج این ردیف را انتخاب کنید'); hasError = true; return;
        }
        if (location && !stocks.some(s => s.code === location)) {
          toast('جایگاه انتخاب‌شده برای «' + item.name + '» معتبر نیست'); hasError = true; return;
        }
        requiredM2ByItem.set(id, (requiredM2ByItem.get(id) || 0) + neededM2);
        if (location) {
          const key = id + '|' + location;
          requiredM2ByItemCell.set(key, (requiredM2ByItemCell.get(key) || 0) + neededM2);
        }
        lines.push({ itemId: id, cartons, loaded: 0, location, size: String(item.size || ''), m2PerCarton: Number(item.m2PerCarton), cartonsPerPallet: Number(item.cartonsPerPallet) || 0, valuePerM2: Number(item.valuePerM2) || 0, value: cartons * Number(item.m2PerCarton) * (Number(item.valuePerM2) || 0) });
      });
      if (hasError) return;
      if (!lines.length) { toast('حداقل یک کالا اضافه کنید'); return; }

      for (const [id, neededM2] of requiredM2ByItem) {
        const item = itemById.get(id);
        const availableM2 = Number(item.stockM2) || 0;
        if (item.archived || neededM2 > availableM2 + ITEM_STOCK_ZERO_EPSILON) {
          toast((item.archived ? 'کالای بایگانی‌شده قابل خروج نیست: ' : 'موجودی کافی نیست برای: ') + item.name + ' (نیاز: ' + faNum(neededM2) + '، موجود: ' + faNum(availableM2) + ')');
          return;
        }
      }

      for (const [key, neededM2] of requiredM2ByItemCell) {
        const sep = key.lastIndexOf('|');
        const item = itemById.get(key.slice(0, sep));
        const code = key.slice(sep + 1);
        const cell = wbLocationStocks_(item).find(s => s.code === code);
        if (!cell || neededM2 > cell.m2 + ITEM_STOCK_ZERO_EPSILON) {
          toast('موجودی جایگاه ' + code + ' برای «' + item.name + '» کافی نیست (نیاز: ' + faNum(neededM2) + ' متر، موجود در این جایگاه: ' + faNum(cell ? cell.m2 : 0) + ' متر)');
          return;
        }
      }

      // Apply the validated, aggregated deduction only after every line passes.
      for (const [id, neededM2] of requiredM2ByItem) {
        const item = itemById.get(id);
        const locationDeltas = {};
        requiredM2ByItemCell.forEach((cellM2, key) => {
          const sep = key.lastIndexOf('|');
          if (key.slice(0, sep) === id) locationDeltas[key.slice(sep + 1)] = -cellM2;
        });
        applyItemStockDelta_(item, -neededM2, locationDeltas);
      }

      const wb = {
        id: uid(),
        no,
        date: wbDate,
        time: document.getElementById('wbTime')?.value || '',
        customer,
        phone: document.getElementById('wbPhone').value.trim(),
        city: document.getElementById('wbCity').value.trim(),
        colleague: document.getElementById('wbColleague').value.trim(),
        driverInfo: document.getElementById('wbDriver').value.trim(),
        driverName: (document.getElementById('wbDriverName')?.value || '').trim(),
        kind: document.getElementById('wbBreak')?.checked ? 'breakage' : 'sale',
        reason: (document.getElementById('wbReason')?.value || '').trim(),
        driverPhone: (document.getElementById('wbDriverPhone')?.value || '').trim(),
        items: lines,
        signatures: { customer: null, warehouse: null },
        photo: null,
        createdAt: new Date().toISOString()
      };
      try {
        state.book = state.book || { drivers: {}, colleagues: {} };
        state.book.customers = state.book.customers || {};
        state.book.drivers = state.book.drivers || {};
        if (customer && wb.phone) state.book.customers[customer] = { phone: wb.phone, at: Date.now() };
        if (wb.driverName && wb.driverPhone) state.book.drivers[wb.driverName] = { phone: wb.driverPhone, at: Date.now() };
      } catch (e) {}
      state.waybills.unshift(wb);
      if (wb.colleague) { try { localStorage.setItem('lastColleague', wb.colleague); } catch (e) {} }
      if (!saveStateWithAudit_({ type: wb.kind === 'breakage' ? 'breakage' : 'outbound', reason: wb.kind === 'breakage' ? (wb.reason || 'ثبت حواله شکستگی/ضایعات') : 'ثبت حواله خروجی', reference: wb.no + (wb.customer ? ' · ' + wb.customer : '') })) return false;
      let kg = 0, cartons = 0;
      wb.items.forEach(l => { const it = itemById.get(l.itemId); if (it) { kg += l.cartons * (it.weightPerCarton || 0); cartons += l.cartons; } });
      sendToChannel({ type: 'waybill', no: wb.no, date: wb.date, customer: wb.customer, city: wb.city, colleague: wb.colleague, cartons: cartons, weightKg: kg, vehicle: vehicleFor(kg), driver: wb.driverInfo });
      ['wbNo','wbCustomer','wbPhone','wbCity','wbColleague','wbDriver','wbDriverName','wbDriverPhone','wbReason','wbTime'].forEach(fid => {
        const el = document.getElementById(fid); if (el) el.value = '';
      });
      const wbBreakEl = document.getElementById('wbBreak'); if (wbBreakEl) wbBreakEl.checked = false;
      document.getElementById('wbItems').innerHTML = '';
      addWaybillItemRow();
      updateWbTotals();
      renderAll();
      toast('حواله ثبت شد' + (kg > 0 ? ' · وزن: ' + faNum(kg) + ' کیلو (' + vehicleFor(kg) + ')' : '') + ' — امضا را در مرحله بارگیری بگیرید', 4000);
    }

    function recordedWaybillM2_(line, item) {
      const cartons = Number(line && line.cartons) || 0;
      const rate = Number(line && line.m2PerCarton);
      if (Number.isFinite(rate) && rate > 0) return +(cartons * rate).toFixed(4);
      const savedM2 = Number(line && line.m2);
      if (Number.isFinite(savedM2) && savedM2 > 0) return savedM2;
      return +(cartons * (Number(item && item.m2PerCarton) || 0)).toFixed(4);
    }
    function waybillHistoricalRate_(waybill, itemId, item) {
      let cartons = 0, area = 0;
      (waybill && waybill.items || []).filter(line => line.itemId === itemId).forEach(line => {
        const c = Number(line.cartons) || 0;
        if (c <= 0) return;
        cartons += c;
        area += recordedWaybillM2_(line, item);
      });
      return cartons > 0 && area > 0 ? +(area / cartons).toFixed(6) : (Number(item && item.m2PerCarton) || 0);
    }
    function waybillHistoricalSize_(waybill, itemId, item) {
      const line = (waybill && waybill.items || []).find(row => row.itemId === itemId && String(row.size || '').trim());
      return line ? String(line.size) : String(item && item.size || '');
    }
    function missingWaybillRate_(line) {
      return !(Number(line.m2PerCarton) > 0) && !(Number(line.m2) > 0);
    }
    function getWaybillTotals(wb) {
      let totalCartons = 0, totalLoaded = 0, totalM2 = 0, totalWgt = 0;
      wb.items.forEach(l => {
        const item = state.items.find(i => i.id === l.itemId) || {};
        totalCartons += l.cartons;
        totalLoaded += (l.loaded || 0);
        totalM2 += recordedWaybillM2_(l, item);
        totalWgt += l.cartons * (item.weightPerCarton || 0);
      });
      return { totalCartons, totalLoaded, remain: totalCartons - totalLoaded, totalM2, totalWgt };
    }

    function deleteWaybill(id) {
      const wb = (state.waybills || []).find(w => w.id === id);
      if (!wb) return false;
      const isReturn = wb.kind === 'return';
      if (!isReturn && waybillHasReturns_(wb)) {
        toast('این حواله برگشتی وابسته دارد؛ ابتدا برگشتی‌های مرتبط را حذف یا تعیین‌تکلیف کنید');
        return false;
      }
      if (!isReturn && ((wb.trips || []).length || (wb.items || []).some(line => (Number(line.loaded) || 0) > ITEM_STOCK_ZERO_EPSILON))) {
        toast('این حواله بارگیری یا سابقهٔ بارگیری دارد؛ برای جلوگیری از مغایرت، ابتدا بارگیری‌های وابسته را تعیین‌تکلیف کنید');
        return false;
      }
      const itemById = new Map((state.items || []).map(item => [item.id, item]));
      const quantitiesM2 = new Map();
      const quantitiesByCell = new Map();
      for (const line of (wb.items || [])) {
        const item = itemById.get(line.itemId);
        if (!item || (!(Number(line.m2PerCarton) > 0) && !(Number(line.m2) > 0) && !(Number(item.m2PerCarton) > 0)) || !(Number(line.cartons) >= 0)) {
          toast('حذف رد شد؛ یکی از کالاها یا مقادیر سند معتبر نیست');
          return false;
        }
        const amount = recordedWaybillM2_(line, item);
        if (!Number.isFinite(amount)) { toast('حذف رد شد؛ متراژ سند معتبر نیست'); return false; }
        quantitiesM2.set(line.itemId, (quantitiesM2.get(line.itemId) || 0) + amount);
        const code = wbNormalizeLocation_(line.location);
        if (code) {
          const key = line.itemId + '|' + code;
          quantitiesByCell.set(key, (quantitiesByCell.get(key) || 0) + amount);
        }
      }
      if (isReturn) {
        for (const [itemId, amount] of quantitiesM2) {
          const item = itemById.get(itemId);
          const current = Number(item.stockM2) || 0;
          if (current + ITEM_STOCK_ZERO_EPSILON < amount) {
            toast('حذف برگشتی ممکن نیست؛ موجودی فعلی «' + item.name + '» برای معکوس‌کردن آن کافی نیست. ابتدا خروج‌های بعدی را تعیین‌تکلیف کنید');
            return false;
          }
        }
        for (const [key, amount] of quantitiesByCell) {
          const sep = key.lastIndexOf('|');
          const item = itemById.get(key.slice(0, sep));
          const code = key.slice(sep + 1);
          const cell = wbLocationStocks_(item).find(s => s.code === code);
          if (!cell || cell.m2 + ITEM_STOCK_ZERO_EPSILON < amount) {
            toast('حذف برگشتی ممکن نیست؛ موجودی جایگاه ' + code + ' برای «' + item.name + '» کافی نیست');
            return false;
          }
        }
      }
      if ((wb.items || []).some(missingWaybillRate_) && !confirm('هشدار: نرخ تاریخی بعضی ردیف‌ها ثبت نشده است. برگشت موجودی با نرخ فعلی کالا محاسبه می‌شود و ممکن است نادرست باشد. فقط پس از بررسی سند کاغذی ادامه دهید.')) return false;
      if (!confirm(isReturn ? 'حذف رکورد برگشتی و کسر مقدار برگشتی از موجودی؟' : 'حذف حواله؟ متراژ به موجودی برمی‌گردد.')) return false;
      quantitiesM2.forEach((amount, itemId) => {
        const item = itemById.get(itemId);
        const locationDeltas = {};
        quantitiesByCell.forEach((cellM2, key) => {
          const sep = key.lastIndexOf('|');
          if (key.slice(0, sep) === itemId) locationDeltas[key.slice(sep + 1)] = isReturn ? -cellM2 : cellM2;
        });
        applyItemStockDelta_(item, isReturn ? -amount : amount, locationDeltas);
      });
      state.waybills = state.waybills.filter(w => w.id !== id);
      if (!saveStateWithAudit_({ type: isReturn ? 'return-reversal' : 'waybill-cancel', reason: isReturn ? 'حذف برگشتی و معکوس‌کردن اثر آن' : 'حذف حواله و بازگشت موجودی', reference: wb.no })) return false;
      renderAll();
      toast(isReturn ? 'برگشتی حذف و اثر آن از موجودی کسر شد' : 'حواله حذف شد و موجودی برگشت');
      return true;
    }

    function editWaybillLines(id) {
      const wb = state.waybills.find(w => w.id === id);
      if (!wb || wb.kind === 'return') return;
      if (waybillHasReturns_(wb)) { toast('ویرایش رد شد؛ حواله برگشتی وابسته دارد. ابتدا برگشتی‌های مرتبط را حذف یا تعیین‌تکلیف کنید'); return; }
      if ((wb.trips || []).length || (wb.items || []).some(line => (Number(line.loaded) || 0) > ITEM_STOCK_ZERO_EPSILON)) {
        toast('ویرایش اقلام رد شد؛ برای جلوگیری از مغایرت، حواله دارای بارگیری قابل ویرایش نیست'); return;
      }
      const ov = document.createElement('div');
      ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:100005;display:flex;align-items:flex-end;justify-content:center';
      const wlLocationOptions = (item, selected) => {
        const stocks = wbLocationStocks_(item);
        const codes = stocks.map(s => s.code);
        if (selected && !codes.includes(selected)) codes.push(selected);
        if (!codes.length) return '<option value="">⚠ جایگاه ثبت نشده</option>';
        const stocked = stocks.filter(s => s.inStock);
        return ((stocked.length > 1 && !selected) ? '<option value="">انتخاب جایگاه…</option>' : '') +
          codes.map(code => {
            const s = stocks.find(x => x.code === code);
            return '<option value="' + esc(code) + '"' + (code === selected ? ' selected' : '') + '>' + esc(code) +
              (s ? ' — موجودی فعلی ' + esc(faNum(s.m2)) + ' متر' : ' — جایگاه قبلی حواله') + '</option>';
          }).join('');
      };
      const rowsHtml = (wb.items || []).map((l, idx) => {
        const it = state.items.find(i => i.id === l.itemId) || {};
        const loc = wbNormalizeLocation_(l.location);
        return '<div class="wl" data-idx="' + idx + '" style="display:flex;gap:6px;align-items:center;margin-bottom:6px;flex-wrap:wrap"><input class="wl-item" list="wlItems" value="' + esc(it.code ? itemLabel(it) : '') + '" style="flex:2;min-width:180px" /><input class="wl-c" type="number" min="0" step="0.01" value="' + l.cartons + '" style="width:90px" /><select class="wl-location" aria-label="جایگاه خروج" style="flex:1;min-width:150px">' + wlLocationOptions(it, loc) + '</select></div>';
      }).join('');
      const opts = state.items.filter(i => !i.archived).map(i => '<option value="' + esc(itemLabel(i)) + '"></option>').join('');
      ov.innerHTML = '<div style="background:var(--ds-surface);border-radius:18px 18px 0 0;padding:16px;width:100%;max-width:560px;max-height:90vh;overflow:auto;direction:rtl"><div style="font-weight:700;color:var(--text);font-size:16px">ویرایش کالاهای حواله ' + esc(wb.no) + '</div><div style="font-size:12px;color:#373737;margin:4px 0 8px">کالا یا تعداد را تغییر دهید. موجودی فقط پس از اعتبارسنجی کامل اصلاح می‌شود.</div>' + rowsHtml + '<button id="wlAdd" class="btn btn-outline" style="width:100%;margin-bottom:8px">+ افزودن ردیف کالا</button><datalist id="wlItems">' + opts + '</datalist><div style="display:flex;gap:8px;margin-top:10px"><button id="wlSave" class="btn btn-primary" style="flex:1">ذخیره</button><button id="wlCancel" class="btn btn-outline" style="flex:1">انصراف</button></div></div>';
      document.body.appendChild(ov);
      ov.querySelector('#wlCancel').onclick = () => ov.remove();
      ov.addEventListener('input', e => {
        if (!e.target.classList || !e.target.classList.contains('wl-item')) return;
        const row = e.target.closest('.wl');
        const item = state.items.find(i => i.id === itemIdFromLabel(e.target.value));
        const sel = row && row.querySelector('.wl-location');
        if (!sel) return;
        const current = wbNormalizeLocation_(sel.value);
        const stocks = wbLocationStocks_(item);
        const stocked = stocks.filter(s => s.inStock);
        const selected = stocks.some(s => s.code === current) ? current : (stocked.length === 1 ? stocked[0].code : '');
        sel.innerHTML = wlLocationOptions(item, selected);
        sel.value = selected;
      });
      ov.querySelector('#wlAdd').onclick = () => {
        const row = document.createElement('div'); row.className = 'wl'; row.style.cssText = 'display:flex;gap:6px;align-items:center;margin-bottom:6px;flex-wrap:wrap';
        row.innerHTML = '<input class="wl-item" list="wlItems" placeholder="کد یا نام کالا" style="flex:2;min-width:180px" /><input class="wl-c" type="number" min="0" step="0.01" value="" placeholder="کارتن" style="width:90px" /><select class="wl-location" aria-label="جایگاه خروج" style="flex:1;min-width:150px"><option value="">اول کالا را انتخاب کنید</option></select>';
        ov.querySelector('#wlAdd').parentElement.insertBefore(row, ov.querySelector('#wlAdd')); row.querySelector('.wl-item').focus();
      };
      ov.querySelector('#wlSave').onclick = () => {
        if (waybillHasReturns_(wb) || (wb.trips || []).length || (wb.items || []).some(line => (Number(line.loaded) || 0) > ITEM_STOCK_ZERO_EPSILON)) {
          toast('ویرایش رد شد؛ حواله از زمان بازشدن پنجره به سند وابسته یا بارگیری‌شده تبدیل شده است'); return;
        }
        const newLines = [], itemById = new Map((state.items || []).map(item => [item.id, item])), newCartons = new Map(), requiredM2 = new Map(), requiredByCell = new Map();
        const stockAfterRestore = new Map(), cellAfterRestore = new Map();
        for (const line of (wb.items || [])) {
          const item = itemById.get(line.itemId);
          const hasRate = (Number(line.m2PerCarton) > 0) || (Number(line.m2) > 0) || (item && Number(item.m2PerCarton) > 0);
          if (!item || !hasRate || !(Number(line.cartons) >= 0)) { toast('ویرایش رد شد؛ کالای قبلی یا مقدار آن نامعتبر است'); return; }
          const amount = recordedWaybillM2_(line, item);
          stockAfterRestore.set(line.itemId, (stockAfterRestore.get(line.itemId) || (Number(item.stockM2) || 0)) + amount);
          const code = wbNormalizeLocation_(line.location);
          if (code) {
            const key = line.itemId + '|' + code;
            if (!cellAfterRestore.has(key)) {
              const cell = wbLocationStocks_(item).find(s => s.code === code);
              cellAfterRestore.set(key, cell ? cell.m2 : 0);
            }
            cellAfterRestore.set(key, cellAfterRestore.get(key) + amount);
          }
        }
        let invalid = false;
        ov.querySelectorAll('.wl').forEach(row => {
          const raw = String(row.querySelector('.wl-c')?.value || '').trim();
          if (!raw) return;
          const qty = parseFloat(toEnNum(raw));
          if (!Number.isFinite(qty) || qty < 0) { toast('تعداد کالا معتبر نیست'); invalid = true; return; }
          if (qty === 0) return;
          const itemId = itemIdFromLabel(row.querySelector('.wl-item')?.value || ''), item = itemById.get(itemId);
          if (!item || !(Number(item.m2PerCarton) > 0)) { toast('برای هر تعداد واردشده، یک کالای معتبر با متراژ کارتن وارد کنید'); invalid = true; return; }
          const cartons = +qty.toFixed(4);
          const neededM2 = cartons * Number(item.m2PerCarton);
          let location = wbNormalizeLocation_(row.querySelector('.wl-location')?.value || '');
          const stocks = wbLocationStocks_(item);
          const availableCells = stocks.map(s => {
            const key = itemId + '|' + s.code;
            return { code: s.code, m2: cellAfterRestore.has(key) ? cellAfterRestore.get(key) : s.m2 };
          });
          cellAfterRestore.forEach((m2, key) => {
            const sep = key.lastIndexOf('|');
            if (key.slice(0, sep) === itemId && !availableCells.some(s => s.code === key.slice(sep + 1))) {
              availableCells.push({ code: key.slice(sep + 1), m2 });
            }
          });
          const stockedCells = availableCells.filter(s => s.m2 > ITEM_STOCK_ZERO_EPSILON);
          if (!location && stockedCells.length === 1) location = stockedCells[0].code;
          if (stockedCells.length > 1 && !location) { toast('«' + item.name + '» در چند جایگاه موجود است؛ جایگاه خروج را انتخاب کنید'); invalid = true; return; }
          if (location && !availableCells.some(s => s.code === location)) { toast('جایگاه انتخاب‌شده برای «' + item.name + '» معتبر نیست'); invalid = true; return; }
          newCartons.set(itemId, (newCartons.get(itemId) || 0) + cartons);
          requiredM2.set(itemId, (requiredM2.get(itemId) || 0) + neededM2);
          if (location) {
            const key = itemId + '|' + location;
            requiredByCell.set(key, (requiredByCell.get(key) || 0) + neededM2);
          }
          if (item.archived && !(wb.items || []).some(l => l.itemId === itemId)) { toast('کالای بایگانی‌شده قابل افزودن نیست: ' + item.name); invalid = true; return; }
          newLines.push({ itemId, cartons, loaded: 0, location, size: String(item.size || ''), m2PerCarton: Number(item.m2PerCarton), cartonsPerPallet: Number(item.cartonsPerPallet) || 0, valuePerM2: Number(item.valuePerM2) || 0, value: cartons * Number(item.m2PerCarton) * (Number(item.valuePerM2) || 0) });
        });
        if (invalid) return;
        if (!newLines.length) { toast('حداقل یک کالا با تعداد لازم است'); return; }
        if ((wb.items || []).some(missingWaybillRate_) && !confirm('هشدار: نرخ تاریخی بعضی ردیف‌ها ثبت نشده است. بازگردانی با نرخ فعلی محاسبه می‌شود و ممکن است نادرست باشد. فقط پس از بررسی سند ادامه دهید.')) return;
        for (const [itemId, amount] of requiredM2) {
          const item = itemById.get(itemId), available = stockAfterRestore.has(itemId) ? stockAfterRestore.get(itemId) : (Number(item.stockM2) || 0);
          if (amount > available + ITEM_STOCK_ZERO_EPSILON) { toast('ویرایش رد شد؛ موجودی کافی برای «' + item.name + '» نیست (نیاز: ' + faNum(amount) + '، پس از بازگردانی حواله: ' + faNum(available) + ')'); return; }
        }
        for (const [key, amount] of requiredByCell) {
          const sep = key.lastIndexOf('|');
          const item = itemById.get(key.slice(0, sep));
          const code = key.slice(sep + 1);
          let available;
          if (cellAfterRestore.has(key)) available = cellAfterRestore.get(key);
          else {
            const cell = wbLocationStocks_(item).find(s => s.code === code);
            available = cell ? cell.m2 : 0;
          }
          if (amount > available + ITEM_STOCK_ZERO_EPSILON) {
            toast('ویرایش رد شد؛ موجودی جایگاه ' + code + ' برای «' + item.name + '» کافی نیست (نیاز: ' + faNum(amount) + ' متر، موجود پس از بازگردانی: ' + faNum(available) + ' متر)');
            return;
          }
        }
        const touched = new Set([...stockAfterRestore.keys(), ...requiredM2.keys()]);
        touched.forEach(itemId => {
          const item = itemById.get(itemId); if (!item) return;
          const restored = stockAfterRestore.has(itemId) ? stockAfterRestore.get(itemId) : (Number(item.stockM2) || 0);
          const totalDelta = (restored - (Number(item.stockM2) || 0)) - (requiredM2.get(itemId) || 0);
          const locationDeltas = {};
          (wb.items || []).filter(line => line.itemId === itemId).forEach(line => {
            const code = wbNormalizeLocation_(line.location);
            if (code) locationDeltas[code] = (locationDeltas[code] || 0) + recordedWaybillM2_(line, item);
          });
          requiredByCell.forEach((amount, key) => {
            const sep = key.lastIndexOf('|');
            if (key.slice(0, sep) === itemId) {
              const code = key.slice(sep + 1);
              locationDeltas[code] = (locationDeltas[code] || 0) - amount;
            }
          });
          applyItemStockDelta_(item, totalDelta, locationDeltas);
        });
        wb.items = newLines;
        if (!saveStateWithAudit_({ type: 'waybill-edit', reason: 'ویرایش اقلام حواله', reference: wb.no })) return false;
        ov.remove(); renderAll(); toast('کالاهای حواله به‌روز شد');
      };
    }

    function openWaybillView(id) {
      const wb = state.waybills.find(w => w.id === id);
      if (!wb) return;
      const ov = document.createElement('div');
      ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:100003;display:flex;align-items:flex-end;justify-content:center';
      const lines = (wb.items || []).map(l => { const it = state.items.find(i => i.id === l.itemId) || {}; const loc = wbNormalizeLocation_(l.location); const m2pc = Number(l.m2PerCarton || it.m2PerCarton) || 0; const cpp = Number(l.cartonsPerPallet || it.cartonsPerPallet) || 0; return '<div style="padding:6px 0;border-bottom:1px solid #EEF1EE">' + esc(it.code || '') + ' · ' + esc(it.name || '') + ' · ' + esc(l.size || it.size || '') + ' — ' + fmtC(l.cartons) + ' کارتن' + (m2pc > 0 ? ' (' + faNum(l.cartons * m2pc) + ' متر؛ هر کارتن ' + faNum(m2pc) + ' متر' + (cpp > 0 ? '؛ هر پالت ' + faNum(cpp, 0) + ' کارتن' : '') + ')' : '') + (loc ? ' · جایگاه خروج: <b>' + esc(loc) + '</b>' : ' · جایگاه خروج ثبت نشده') + '</div>'; }).join('');
      ov.innerHTML = '<div style="background:var(--ds-surface);border-radius:18px 18px 0 0;padding:16px;width:100%;max-width:560px;max-height:90vh;overflow:auto;direction:rtl">' +
        '<div style="font-weight:700;color:var(--text);font-size:16px;margin-bottom:8px">حواله ' + esc(wb.no) + '</div>' +
        '<div style="font-size:13px;line-height:1.9">تاریخ: ' + dateTextOf(wb.date) + (wb.time ? ' · ساعت ' + esc(wb.time) : '') + '<br>مشتری: <b>' + esc(wb.customer || '') + '</b> · ' + esc(wb.phone || '') + '<br>شهر: ' + esc(wb.city || '-') + ' · همکار: ' + esc(wb.colleague || '-') + '<br>راننده: ' + esc(wb.driverInfo || '-') + '</div>' +
        '<div style="margin-top:10px">' + lines + '</div>' +
        '<div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap"><button id="wvEdit" class="btn btn-outline" style="flex:1">ویرایش</button><button id="wvPrint" class="btn btn-primary" style="flex:1">چاپ / PDF</button><button id="wvClose" class="btn btn-outline" style="flex:1">بستن</button></div></div>';
      document.body.appendChild(ov);
      ov.addEventListener('click', e => { if (e.target === ov) ov.remove(); });
      ov.querySelector('#wvClose').onclick = () => ov.remove();
      ov.querySelector('#wvPrint').onclick = () => { ov.remove(); printReceipt(id); };
      ov.querySelector('#wvEdit').onclick = () => { ov.remove(); editWaybillInfo(id); };
      const dupBtn = document.createElement('button'); dupBtn.className = 'btn btn-outline'; dupBtn.style.flex = '1'; dupBtn.textContent = 'حواله تکراری'; dupBtn.onclick = () => { ov.remove(); duplicateWaybill(id); }; ov.querySelector('#wvClose').parentElement.insertBefore(dupBtn, ov.querySelector('#wvClose'));
      const wl = document.createElement('button'); wl.className = 'btn btn-outline'; wl.style.flex = '1'; wl.textContent = 'ویرایش کالاها'; wl.onclick = () => { ov.remove(); editWaybillLines(id); }; ov.querySelector('#wvClose').parentElement.insertBefore(wl, ov.querySelector('#wvClose'));
      const wimg = document.createElement('button'); wimg.className = 'btn btn-outline'; wimg.style.flex = '1'; wimg.textContent = '🖼 تصویر رسید'; wimg.onclick = () => { shareWaybillImage(id); }; ov.querySelector('#wvClose').parentElement.insertBefore(wimg, ov.querySelector('#wvClose'));
    }

    function openReturn(id) {
      const wb = state.waybills.find(w => w.id === id);
      if (!wb || (wb.kind || 'sale') !== 'sale') { toast('برگشتی فقط برای حوالهٔ فروش قابل ثبت است'); return; }
      const soldByItem = new Map();
      (wb.items || []).forEach(line => soldByItem.set(line.itemId, (soldByItem.get(line.itemId) || 0) + (Number(line.cartons) || 0)));
      const returnedByItem = waybillReturnTotals_(wb);
      const returnRows = Array.from(soldByItem.entries()).map(([itemId, soldCartons]) => {
        const item = state.items.find(i => i.id === itemId) || {};
        return { itemId, soldCartons, available: Math.max(0, soldCartons - (returnedByItem.get(itemId) || 0)), item, rate: waybillHistoricalRate_(wb, itemId, item) };
      });
      const lines = returnRows.map(row => '<div style="display:flex;gap:6px;align-items:center;padding:6px 0;border-bottom:1px solid var(--ds-line)"><div style="flex:1">' + esc(row.item.code || '') + ' · ' + esc(row.item.name || '') + ' · ' + esc(row.item.size || '') + ' (فروش: ' + faNum(row.soldCartons, 2) + '، ماندهٔ قابل برگشت: ' + faNum(row.available, 2) + ' کارتن)</div><input type="number" min="0" max="' + row.available + '" step="0.01" data-item-id="' + esc(row.itemId) + '" value="0" style="width:90px" /></div>').join('');
      const ov = document.createElement('div'); ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:100004;display:flex;align-items:flex-end;justify-content:center';
      ov.innerHTML = '<div style="background:var(--ds-surface);border-radius:18px 18px 0 0;padding:16px;width:100%;max-width:560px;max-height:90vh;overflow:auto;direction:rtl"><div style="font-weight:700;color:var(--text);font-size:16px">برگشتی از حواله ' + esc(wb.no) + '</div><div style="font-size:12px;color:#373737;margin:4px 0 8px">مجموع برگشتی قبلی در هر دو مسیر ثبت، از سقف مقدار فروخته‌شده کسر می‌شود.</div>' + lines + '<label style="margin-top:8px">دلیل برگشت</label><input id="rtReason" placeholder="مثلاً ترک، رنگ متفاوت" /><div style="display:flex;gap:8px;margin-top:12px"><button id="rtSave" class="btn btn-primary" style="flex:1">ثبت برگشتی</button><button id="rtCancel" class="btn btn-outline" style="flex:1">انصراف</button></div></div>';
      document.body.appendChild(ov); ov.querySelector('#rtCancel').onclick = () => ov.remove();
      ov.querySelector('#rtSave').onclick = () => {
        const reason = (ov.querySelector('#rtReason').value || '').trim(), requested = new Map(); let invalid = false;
        ov.querySelectorAll('input[data-item-id]').forEach(input => {
          const raw = String(input.value || '').trim(); if (!raw) return;
          const qty = parseFloat(toEnNum(raw));
          if (!Number.isFinite(qty) || qty < 0) { toast('تعداد برگشتی معتبر نیست'); invalid = true; return; }
          if (qty > 0) requested.set(input.dataset.itemId, (requested.get(input.dataset.itemId) || 0) + qty);
        });
        if (invalid) return;
        if (!requested.size) { toast('تعداد برگشتی را وارد کنید'); return; }
        const freshTotals = waybillReturnTotals_(wb), sold = new Map();
        (wb.items || []).forEach(line => sold.set(line.itemId, (sold.get(line.itemId) || 0) + (Number(line.cartons) || 0)));
        const itemById = new Map((state.items || []).map(item => [item.id, item])), items = [], stockDelta = new Map();
        for (const [itemId, cartons] of requested) {
          const item = itemById.get(itemId), remaining = (sold.get(itemId) || 0) - (freshTotals.get(itemId) || 0);
          const rate = waybillHistoricalRate_(wb, itemId, item);
          if (!item || !(rate > 0)) { toast('کالای برگشتی معتبر نیست یا نرخ تاریخی متراژ آن پیدا نشد'); return; }
          if (cartons > remaining + ITEM_STOCK_ZERO_EPSILON) { toast('برگشتی از مقدار فروش باقی‌مانده بیشتر است: ' + item.name + ' (قابل برگشت: ' + faNum(Math.max(0, remaining), 2) + ')'); return; }
          const m2 = +(cartons * rate).toFixed(4);
          if (!Number.isFinite(m2) || m2 < 0) { toast('متراژ برگشتی معتبر نیست'); return; }
          const soldLocations = Array.from(new Set((wb.items || []).filter(line => line.itemId === itemId).map(line => wbNormalizeLocation_(line.location)).filter(Boolean)));
          const location = soldLocations.length === 1 ? soldLocations[0] : '';
          stockDelta.set(itemId, (stockDelta.get(itemId) || 0) + m2);
          items.push({ itemId, cartons: +cartons.toFixed(4), loaded: 0, location, size: waybillHistoricalSize_(wb, itemId, item), m2PerCarton: rate, cartonsPerPallet: Number(item.cartonsPerPallet) || 0, m2, value: 0 });
        }
        const existingNos = new Set((state.waybills || []).map(w => String(w && w.no || '')));
        let maxSeq = 0;
        const prefix = String(wb.no) + '-R';
        existingNos.forEach(n => {
          if (n.startsWith(prefix)) {
            const num = parseInt(n.slice(prefix.length), 10);
            if (Number.isFinite(num) && num > maxSeq) maxSeq = num;
          }
        });
        let seq = Math.max(maxSeq + 1, (state.returns || []).filter(r => String(r.refNo) === String(wb.no)).length + 1);
        while (existingNos.has(prefix + seq)) seq++;
        const ret = { id: uid(), no: prefix + seq, date: todayISO(), time: nowTime(), customer: wb.customer, phone: wb.phone, city: wb.city, colleague: wb.colleague, driverName: '', driverPhone: '', driverInfo: '', kind: 'return', returnOf: wb.id, reason, items, pickups: [], signCustomer: '', signatures: {} };
        stockDelta.forEach((m2, itemId) => {
          const item = itemById.get(itemId);
          const locationDeltas = {};
          items.filter(line => line.itemId === itemId && line.location).forEach(line => {
            locationDeltas[line.location] = (locationDeltas[line.location] || 0) + line.m2;
          });
          applyItemStockDelta_(item, m2, locationDeltas);
        });
        state.waybills.unshift(ret);
        if (!saveStateWithAudit_({ type: 'return', reason: reason || 'ثبت برگشتی از مشتری', reference: ret.no })) { ov.remove(); renderAll(); return; }
        ov.remove(); renderAll(); toast('برگشتی ثبت شد و به موجودی برگشت');
      };
    }

    function duplicateWaybill(id) {
      const wb = state.waybills.find(w => w.id === id);
      if (!wb) return;
      switchTab('newwaybill');
      document.getElementById('wbCustomer').value = wb.customer || '';
      document.getElementById('wbPhone').value = wb.phone || '';
      document.getElementById('wbCity').value = wb.city || '';
      document.getElementById('wbColleague').value = wb.colleague || '';
      document.getElementById('wbDriverName').value = wb.driverName || '';
      document.getElementById('wbDriverPhone').value = wb.driverPhone || '';
      document.getElementById('wbDriver').value = wb.driverInfo || '';
      document.getElementById('wbItems').innerHTML = '';
      (wb.items || []).forEach(l => addWaybillItemRow(l.itemId, l.cartons, l.location || ''));
      if (!(wb.items || []).length) addWaybillItemRow();
      updateWbTotals();
      toast('حواله تکراری آماده شد؛ شماره و تعداد را تنظیم و ثبت کنید');
    }

    // صفحه‌بندی فقط برای نمایش است؛ داده‌ها، چاپ و خروجی‌ها کامل باقی می‌مانند.
    let waybillPage_ = 0, waybillFilterKey_ = '';
    const waybillPageSize_ = 50;
    function waybillSearchText_(value) {
      return String(value || '').toLowerCase().replace(/[۰-۹٠-٩]/g, c =>
        String('۰۱۲۳۴۵۶۷۸۹'.includes(c) ? '۰۱۲۳۴۵۶۷۸۹'.indexOf(c) : '٠١٢٣٤٥٦٧٨٩'.indexOf(c)))
        .replace(/ي/g, 'ی').replace(/ك/g, 'ک').trim();
    }
    function changeWaybillPage_(delta) {
      waybillPage_ += delta;
      window.renderWaybills();
    }
    function renderWaybills() {
      const filter = document.getElementById('wbFilterColleague')?.value || '';
      const query = waybillSearchText_(document.getElementById('wbSearch')?.value);
      const key = JSON.stringify([filter, query]);
      if (key !== waybillFilterKey_) { waybillPage_ = 0; waybillFilterKey_ = key; }
      const list = state.waybills.filter(w => (!filter || w.colleague === filter) &&
        (!query || [w.no, w.customer, w.city, w.colleague, w.date].some(v => waybillSearchText_(v).includes(query))));
      const pages = Math.max(1, Math.ceil(list.length / waybillPageSize_));
      waybillPage_ = Math.max(0, Math.min(waybillPage_, pages - 1));
      const container = document.getElementById('waybillsList');
      if (!list.length) {
        container.innerHTML = '<div class="empty">' + (query || filter ? 'حواله‌ای مطابق جستجو پیدا نشد' : 'حواله‌ای ثبت نشده') + '</div>';
        return;
      }
      container.innerHTML = list.slice(waybillPage_ * waybillPageSize_, (waybillPage_ + 1) * waybillPageSize_).map(wb => {
        const t = getWaybillTotals(wb);
        const status = t.remain <= 0 ? '<span class="badge badge-done">تکمیل</span>' :
          t.totalLoaded > 0 ? '<span class="badge badge-pending">ناقص</span>' :
          '<span class="badge badge-ok">ثبت‌شده</span>';
        const typeBadge = wb.kind === 'return' ? '<span class="badge" style="background:var(--ds-warn);color:#fff">برگشتی</span>' : wb.kind === 'breakage' ? '<span class="badge" style="background:var(--ds-danger);color:#fff">شکستگی</span>' : '<span class="badge" style="background:var(--ds-ok);color:#fff">خروجی</span>';
        const signed = (wb.signatures?.customer || wb.signatures?.warehouse) ?
          '<span class="badge badge-done">امضا دارد</span>' : '<span class="badge badge-pending">بدون امضا</span>';
        const wbIdAttr = escJsAttr(wb.id);
        return '<div class="card" style="padding:12px;margin-bottom:10px">' +
          '<div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:6px">' +
          '<div><strong style="cursor:pointer;text-decoration:underline" onclick="openWaybillView(\'' + wbIdAttr + '\')">#' + esc(wb.no) + '</strong> — ' + esc(wb.customer) +
          '<br><span style="font-size:12px;color:var(--muted)">' + faDate(wb.date) + ' | ' + esc(wb.city) +
          (wb.colleague ? ' | ' + esc(wb.colleague) : '') + '</span></div>' +
          '<div>' + typeBadge + ' ' + status + ' ' + signed + '</div></div>' +
          '<div style="font-size:12px;margin:8px 0">کارتن: ' + fmtC(t.totalCartons) +
          ' | بارگیری‌شده: ' + fmtC(t.totalLoaded) +
          ' | مانده: ' + fmtC(t.remain) +
          ' | وزن: ' + faNum(t.totalWgt) + ' کیلو</div>' +
          (wb.photo ? '<img class="photo-thumb" src="' + esc(wb.photo) + '" onclick="window.open(this.src)" />' : '') +
          '<div class="row" style="margin-top:8px;gap:4px;align-items:center">' +
          '<button class="btn btn-outline btn-sm" onclick="printReceipt(\'' + wbIdAttr + '\')">چاپ رسید</button>' +
          '<button class="btn btn-outline btn-sm" onclick="shareWaybillImage(\'' + wbIdAttr + '\')">🖼 تصویر رسید</button>' +
          '<button class="btn btn-outline btn-sm" onclick="editWaybillInfo(\'' + wbIdAttr + '\')">ویرایش</button>' +
          '<button class="btn btn-outline btn-sm" onclick="openSigModal(\'' + wbIdAttr + '\')">امضا</button>' +
          '<button class="btn btn-outline btn-sm cm-btn" onclick="if(window.openCustMsg_)window.openCustMsg_(\'' + wbIdAttr + '\')">💬 پیام مشتری</button>' +
          '<details class="wb-more"><summary>سایر گزینه‌ها ▾</summary><div class="wb-more-body">' +
          (wb.kind !== 'return' ? '<button class="btn btn-outline btn-sm" onclick="openReturn(\'' + wbIdAttr + '\')">برگشتی</button>' : '') +
          '<button class="btn btn-outline btn-sm" onclick="shareWaybillPDF(\'' + wbIdAttr + '\')">PDF</button>' +
          '<button class="btn btn-outline btn-sm" onclick="exportWaybillExcel(\'' + wbIdAttr + '\')">اکسل</button>' +
          '<label class="btn btn-outline btn-sm" style="cursor:pointer">عکس<input type="file" accept="image/*" capture="environment" style="display:none" onchange="attachPhoto(event,\'' + wbIdAttr + '\')" /></label>' +
          '<button class="btn btn-danger btn-sm" onclick="deleteWaybill(\'' + wbIdAttr + '\')">حذف</button>' +
          '</div></details>' +
          '</div></div>';
      }).join('') + (pages > 1 ? '<div class="row" style="justify-content:center;align-items:center;gap:8px;margin:12px 0" aria-label="صفحه‌های حواله">' +
        '<button class="btn btn-outline btn-sm" onclick="changeWaybillPage_(-1)"' + (waybillPage_ === 0 ? ' disabled' : '') + '>صفحه قبل</button>' +
        '<span aria-live="polite">صفحه ' + faNum(waybillPage_ + 1, 0) + ' از ' + faNum(pages, 0) + ' · ' + faNum(list.length, 0) + ' حواله</span>' +
        '<button class="btn btn-outline btn-sm" onclick="changeWaybillPage_(1)"' + (waybillPage_ === pages - 1 ? ' disabled' : '') + '>صفحه بعد</button></div>' : '');
    }


    // ===== v5.8.0 — رنگ و فونت بخش‌ها (سربرگ‌ها، کارت‌ها، منو، بارگیری، فوتر) =====
    const TP_DEFS_LIGHT = { secHeadBg:'#F1EBDF', secHeadTx:'#8A651D', cardBg:'#FFFDF8', cardTx:'#24211B', navBg:'#FFFDF8', navTx:'#6E675A', navOn:'#24418F', barBg:'#FFFDF8', barTx:'#24211B', barOn:'#24418F', loadBg:'#24418F', loadTx:'#FFFFFF', footTx:'#6E675A', footBg:'#EFE9DE', footSz:'12' };
    const TP_DEFS_DARK = { secHeadBg:'#1A1712', secHeadTx:'#E8D5A3', cardBg:'#14120E', cardTx:'#F4EFE6', navBg:'#0A0907', navTx:'#B8AE9C', navOn:'#E8D5A3', barBg:'#14120E', barTx:'#F4EFE6', barOn:'#E8D5A3', loadBg:'#C9A961', loadTx:'#171310', footTx:'#A89F8F', footBg:'#0B0A08', footSz:'12' };
    // رنگ بخش‌ها برای روز و شب جدا ذخیره می‌شود تا رنگ یک تم در تم دیگر نشت نکند.
    function tpMode_() { return document.body.classList.contains('theme-dark') ? 'dark' : 'light'; }
    function tpStore_() {
      if (state.settings.themeParts) delete state.settings.themeParts; // قالب قدیمی تک‌تم؛ رنگ‌هایش از پالت قدیمی بود
      return (state.settings.themePartsV7 = state.settings.themePartsV7 || { light: {}, dark: {} });
    }
    function syncThemeChrome_() {
      const dark = document.body.classList.contains('theme-dark');
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', dark ? '#0B0A08' : '#F7F3EA');
      const dn = document.getElementById('dnToggle');
      if (dn) {
        dn.classList.toggle('is-night', dark);
        dn.setAttribute('aria-pressed', dark ? 'true' : 'false');
        dn.setAttribute('aria-label', dark ? 'حالت شب فعال است — برای رفتن به روز بزنید' : 'حالت روز فعال است — برای رفتن به شب بزنید');
      }
      const b = document.getElementById('themeBtn');
      if (b) b.textContent = dark ? 'حالت روز' : 'حالت شب';
      if (typeof applyThemeParts === 'function') applyThemeParts();
      if (typeof loadThemePartsToForm === 'function') loadThemePartsToForm();
    }
    function applyThemeParts() {
      const tp = tpStore_()[tpMode_()] || {};
      let st = document.getElementById('themePartsStyle');
      if (!st) { st = document.createElement('style'); st.id = 'themePartsStyle'; document.head.appendChild(st); }
      const set = (k, v) => v ? (k + ':' + v + ' !important') : '';
      st.textContent = [':root{', set('--sec-head-bg', tp.secHeadBg), ';', set('--sec-head-tx', tp.secHeadTx), ';',
        set('--card-bg', tp.cardBg), ';', set('--card-tx', tp.cardTx), ';',
        set('--nav-bg', tp.navBg), ';', set('--nav-tx', tp.navTx), ';', set('--nav-on', tp.navOn), ';',
        set('--bar-bg', tp.barBg), ';', set('--bar-tx', tp.barTx), ';', set('--bar-on', tp.barOn), ';',
        set('--load-bg', tp.loadBg), ';', set('--load-tx', tp.loadTx), ';',
        set('--footer-tx', tp.footTx), ';', set('--footer-bg', tp.footBg), ';', set('--footer-size', tp.footSz ? tp.footSz + 'px' : ''), ';}'].join('');
    }
    function saveThemeParts() {
      const g = (id) => (document.getElementById(id)?.value || '').trim();
      tpStore_()[tpMode_()] = {
        secHeadBg: g('secHeadBg'), secHeadTx: g('secHeadTx'),
        cardBg: g('cardBg'), cardTx: g('cardTx'),
        navBg: g('navBg'), navTx: g('navTx'), navOn: g('navOn'),
        barBg: g('barBg'), barTx: g('barTx'), barOn: g('barOn'),
        loadBg: g('loadBg'), loadTx: g('loadTx'),
        footTx: g('footTx'), footBg: g('footBg'), footSz: g('footSz')
      };
      if (!saveState()) { loadThemePartsToForm(); applyThemeParts(); return false; }
      applyThemeParts(); toast('رنگ و فونت بخش‌ها اعمال شد');
    }
    function resetThemeParts() {
      tpStore_()[tpMode_()] = {};
      if (!saveState()) { loadThemePartsToForm(); applyThemeParts(); return false; }
      applyThemeParts(); loadThemePartsToForm();
      toast('رنگ‌ها به حالت پیش‌فرض برگشت');
    }
    function loadThemePartsToForm() {
      const tp = tpStore_()[tpMode_()] || {};
      const defs = document.body.classList.contains('theme-dark') ? TP_DEFS_DARK : TP_DEFS_LIGHT;
      Object.keys(defs).forEach(k => { const el = document.getElementById(k); if (el) el.value = tp[k] || defs[k]; });
    }
    function attachPhoto(e, id) {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function (ev) {
        const img = new Image();
        img.onload = function () {
          const max = 900;
          let w = img.width, h = img.height;
          if (w > max || h > max) {
            if (w > h) { h = Math.round(h * max / w); w = max; }
            else { w = Math.round(w * max / h); h = max; }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.6);
          const wb = state.waybills.find(w => w.id === id);
          if (wb) {
            wb.photo = dataUrl;
            if (!saveState()) { renderWaybills(); return; }
            renderWaybills();
            toast('عکس ذخیره شد');
          }
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
      e.target.value = '';
    }

    // ==================== LOADING ====================
    function renderLoading() {
      const list = (state.waybills || []).filter(w => !w.archived && (w.kind || 'sale') === 'sale' && getWaybillTotals(w).remain > 0);
      const container = document.getElementById('loadingList');
      if (!list.length) {
        container.innerHTML = '<div class="empty">حواله مانده‌داری وجود ندارد</div>';
        return;
      }
      container.innerHTML = list.map(wb => {
        const t = getWaybillTotals(wb);
        return '<div class="card" style="padding:12px;margin-bottom:8px">' +
          '<strong>#' + esc(wb.no) + '</strong> — ' + esc(wb.customer) +
          '<br><span style="font-size:12px">مانده: ' + fmtC(t.remain) + ' کارتن از ' + fmtC(t.totalCartons) + '</span>' +
          '<br><button class="btn btn-primary btn-sm" style="margin-top:8px" onclick="openLoadModal(\'' + escJsAttr(wb.id) + '\')">ثبت بارگیری</button>' +
          '</div>';
      }).join('');
    }

    function openLoadModal(id) {
      if (typeof window.openTripModal === 'function') { window.openTripModal(id); return; }
      toast('فرم بارگیری مرحله‌ای آماده نیست؛ صفحه را دوباره بارگذاری کنید');
      return;
      currentLoadWaybillId = id;
      const wb = state.waybills.find(w => w.id === id);
      if (!wb) return;
      let html = '<p style="font-size:13px">حواله #' + esc(wb.no) + ' — ' + esc(wb.customer) + '</p>';
      wb.items.forEach((l, idx) => {
        const item = state.items.find(i => i.id === l.itemId) || {};
        const remain = l.cartons - (l.loaded || 0);
        if (remain <= 0) return;
        html += '<div style="margin-bottom:10px;padding:8px;background:var(--ds-surface-2);border-radius:8px">' +
          '<div style="font-size:13px">' + esc(item.code) + ' | ' + esc(item.name) + ' | ' + esc(item.size) + '</div>' +
          '<div style="font-size:12px;color:var(--muted)">مانده: ' + fmtC(remain) + ' کارتن</div>' +
          '<label>بارگیری امروز</label>' +
          '<input type="number" class="load-input" data-idx="' + idx + '" min="0" max="' + remain + '" value="0" />' +
          '</div>';
      });
      document.getElementById('loadModalBody').innerHTML = html;
      document.getElementById('loadModal').classList.add('show');
    }

    function closeLoadModal() {
      document.getElementById('loadModal').classList.remove('show');
      currentLoadWaybillId = null;
    }

    function confirmLoading() {
      const wb = state.waybills.find(w => w.id === currentLoadWaybillId);
      if (!wb) return;
      document.querySelectorAll('.load-input').forEach(inp => {
        const idx = parseInt(inp.dataset.idx);
        const val = parseInt(inp.value) || 0;
        if (val > 0 && wb.items[idx]) {
          const remain = wb.items[idx].cartons - (wb.items[idx].loaded || 0);
          wb.items[idx].loaded = (wb.items[idx].loaded || 0) + Math.min(val, remain);
        }
      });
      if (!saveState()) { closeLoadModal(); renderAll(); return false; }
      closeLoadModal();
      renderAll();
      toast('بارگیری ثبت شد');
      // offer receipt
      if (confirm('رسید بارگیری چاپ شود؟')) {
        printReceipt(wb.id, true);
      }
    }

    // ==================== KARDEX ====================
    function newWaybillFor(col) {
      switchTab('newwaybill');
      document.getElementById('wbColleague').value = col;
      localStorage.setItem('lastColleague', col);
    }


    function toEnNum(s) {
      return String(s ?? '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g, '.').replace(/[,،٬]/g, '').trim();
    }
    function loadImportFile(input) {
      const f = input.files && input.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => { document.getElementById('impText').value = String(r.result || ''); previewImport(); };
      r.readAsText(f, 'UTF-8');
    }
    function previewImport() {
      const text = document.getElementById('impText').value || '';
      const out = document.getElementById('impPreview');
      document.getElementById('impGo').style.display = 'none';
      window._impPlan = null;
      const lines = text.replace(/^\uFEFF/, '').replace(/\r/g, '').split('\n').map(l => l.trim()).filter(Boolean);
      if (lines.length < 2) { out.innerHTML = '<div class="muted">متن کافی نیست. سطر اول باید عنوان ستون‌ها باشد.</div>'; return; }
      const delim = lines[0].includes('\t') ? '\t' : ',';
      const head = lines[0].split(delim).map(s => s.trim().toLowerCase());
      const need = ['no', 'date', 'customer', 'code', 'qty', 'unit'];
      const miss = need.filter(k => !head.includes(k));
      if (miss.length) { out.innerHTML = '<div style="color:var(--ds-danger)">ستون‌های لازم نیست: ' + miss.join('، ') + '</div>'; return; }
      const errors = [];
      const groups = new Map();
      lines.slice(1).forEach((l, idx) => {
        const lineNo = idx + 2;
        const cells = l.split(delim);
        if (delim === ',' && cells.length !== head.length) {
          errors.push('سطر ' + lineNo + ': تعداد ستون‌ها نمی‌خواند (' + cells.length + ' به جای ' + head.length + ' — کاما در متن؟ از تب استفاده کن یا با Excel ذخیره کن)');
          return;
        }
        if (delim === '\t' && cells.length > head.length) {
          errors.push('سطر ' + lineNo + ': تعداد ستون‌ها بیشتر از سرستون است (' + cells.length + ' به جای ' + head.length + ')');
          return;
        }
        const o = { line: lineNo };
        head.forEach((k, i) => o[k] = (cells[i] || '').trim());
        const key = toEnNum(o.no);
        if (!key) { errors.push('سطر ' + o.line + ': شماره حواله خالی است'); return; }
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(o);
      });
      const plan = [];
      const need2 = {};
      groups.forEach((rows, no) => {
        const first = rows[0];
        if (state.waybills.some(w => String(w.no) === no)) { errors.push('حواله ' + no + ' قبلاً ثبت شده'); return; }
        if (!first.customer) { errors.push('حواله ' + no + ': نام مشتری خالی است'); return; }
        const rawDate = toEnNum(first.date || '').trim();
        const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(rawDate);
        let validDate = false;
        if (dm) {
          const yy = Number(dm[1]), mm = Number(dm[2]), dd = Number(dm[3]);
          const dt = new Date(Date.UTC(yy, mm - 1, dd));
          validDate = dt.getUTCFullYear() === yy && (dt.getUTCMonth() + 1) === mm && dt.getUTCDate() === dd;
        }
        if (!validDate) { errors.push('حواله ' + no + ': تاریخ معتبر نیست (فرمت لازم: YYYY-MM-DD، مثلاً 2026-11-21)'); return; }
        const lines2 = [];
        let ok = true;
        rows.forEach(r => {
          const code = toEnNum(r.code).trim();
          const candidates = state.items.filter(i => String(toEnNum(i.code)).trim() === code);
          const gradeRaw = r.grade == null ? '' : String(r.grade).trim();
          const normGradeImport = g => toEnNum(String(g || '').replace(/^درجه\s*/i, '')).trim().toLowerCase();
          const gradeCandidates = gradeRaw ? candidates.filter(i => normGradeImport(i.grade) === normGradeImport(gradeRaw)) : candidates;
          if (!gradeCandidates.length) { errors.push('حواله ' + no + ' سطر ' + r.line + ': کد/گرید ' + code + (gradeRaw ? ' / ' + gradeRaw : '') + ' در موجودی نیست'); ok = false; return; }
          if (gradeCandidates.length > 1) { errors.push('حواله ' + no + ' سطر ' + r.line + ': کد ' + code + ' چند گرید دارد؛ ستون grade را اضافه کنید'); ok = false; return; }
          const it = gradeCandidates[0];
          const qty = parseFloat(toEnNum(r.qty));
          if (!(qty > 0) || !Number.isFinite(qty)) { errors.push('حواله ' + no + ' سطر ' + r.line + ': تعداد نامعتبر'); ok = false; return; }
          const unit = String(r.unit || '').trim();
          const isSheet = /برگ|sheet/i.test(unit);
          const isM2 = !isSheet && /متر|m2|m²|متراژ/i.test(unit);
          const isCarton = /کارتن|carton/i.test(unit);
          if (!isSheet && !isM2 && !isCarton) { errors.push('حواله ' + no + ' سطر ' + r.line + ': واحد باید کارتن، متراژ یا برگ باشد'); ok = false; return; }
          const m2in = isSheet ? qty * sheetM2(it.size) : (isM2 ? qty : 0);
          const rate = Number(it.m2PerCarton) || 0;
          const cartons = (isSheet || isM2) ? (rate > 0 ? +(m2in / rate).toFixed(4) : 0) : +qty.toFixed(4);
          if (cartons <= 0 || !Number.isFinite(cartons) || !(rate > 0)) { errors.push('حواله ' + no + ' سطر ' + r.line + ': تعداد کارتن یا نرخ تبدیل معتبر نیست'); ok = false; return; }
          const m2 = +(cartons * rate).toFixed(4);
          need2[it.id] = (need2[it.id] || 0) + m2;
          lines2.push({ itemId: it.id, cartons, loaded: 0, m2PerCarton: rate, m2, valuePerM2: Number(it.valuePerM2) || 0, value: m2 * (Number(it.valuePerM2) || 0) });
        });
        if (ok && lines2.length) {
          plan.push({ no, date: rawDate, time: toEnNum(first.time) || '', customer: first.customer, phone: toEnNum(first.phone) || first.phone || '', city: first.city || '', colleague: first.colleague || '', driverName: first.driver || '', driverPhone: toEnNum(first.driver_phone) || '', driverInfo: first.vehicle || '', lines: lines2 });
        }
      });
      Object.keys(need2).forEach(id => {
        const it = state.items.find(i => i.id === id);
        if (it && need2[id] > it.stockM2 + 1e-9) errors.push('موجودی ' + it.name + ' کافی نیست (لازم ' + need2[id].toFixed(2) + ' متر، موجود ' + it.stockM2 + ' متر)');
      });
      if (errors.length) { plan.length = 0; }
      window._impPlan = plan;
      let html = '';
      if (errors.length) html += '<div style="color:var(--ds-danger);font-size:12px;margin-bottom:6px">' + errors.map(esc).join('<br>') + '</div>';
      plan.forEach(p => {
        const tot = p.lines.reduce((s, l) => s + l.cartons, 0);
        html += '<div style="border:1px solid var(--ds-line);border-radius:8px;padding:8px;margin-bottom:6px"><b>حواله ' + esc(p.no) + '</b> · ' + esc(p.customer) + ' · ' + esc(p.city) + '<br>' + p.lines.length + ' ردیف · ' + faNum(tot, 0) + ' کارتن · ' + dateTextOf(p.date) + '</div>';
      });
      out.innerHTML = html || '<div class="muted">حواله‌ای برای ثبت پیدا نشد.</div>';
      document.getElementById('impGo').style.display = (!errors.length && plan.length) ? 'block' : 'none';
    }
    function commitImport() {
      const plan = window._impPlan || [];
      if (!Array.isArray(plan) || !plan.length) return false;
      if (!confirm(plan.length + ' حواله ثبت شود؟ موجودی کم می‌شود.')) return false;
      const itemById = new Map((state.items || []).map(item => [item.id, item])), requiredM2 = new Map(), numbers = new Set();
      for (const p of plan) {
        const no = String(p && p.no || '').trim();
        if (!no || numbers.has(no) || (state.waybills || []).some(w => String(w.no) === no)) { toast('ثبت واردسازی رد شد؛ شماره حواله خالی یا تکراری است: ' + no); return false; }
        numbers.add(no);
        if (!Array.isArray(p.lines) || !p.lines.length) { toast('ثبت واردسازی رد شد؛ حواله بدون ردیف است'); return false; }
        for (const line of p.lines) {
          const item = itemById.get(line.itemId), cartons = Number(line.cartons);
          if (!item || !(Number(item.m2PerCarton) > 0) || !Number.isFinite(cartons) || cartons <= 0 || item.archived) { toast('ثبت واردسازی رد شد؛ یکی از کالاها یا مقادیر نامعتبر است'); return false; }
          const rate = Number(line.m2PerCarton) || Number(item.m2PerCarton);
          const m2 = Number(line.m2) > 0 ? Number(line.m2) : cartons * rate;
          if (!(rate > 0) || !Number.isFinite(m2) || m2 <= 0) { toast('ثبت واردسازی رد شد؛ متراژ یکی از ردیف‌ها نامعتبر است'); return false; }
          requiredM2.set(item.id, (requiredM2.get(item.id) || 0) + m2);
        }
      }
      for (const [itemId, amount] of requiredM2) {
        const item = itemById.get(itemId), available = Number(item.stockM2) || 0;
        if (amount > available + ITEM_STOCK_ZERO_EPSILON) { toast('ثبت واردسازی رد شد؛ موجودی «' + item.name + '» پس از پیش‌نمایش تغییر کرده یا کافی نیست (نیاز: ' + faNum(amount) + '، موجود: ' + faNum(available) + ')'); return false; }
      }
      const created = plan.map(p => ({ id: uid(), no: String(p.no).trim(), date: p.date, time: p.time, customer: p.customer, phone: p.phone, city: p.city, colleague: p.colleague, driverName: p.driverName, driverPhone: p.driverPhone, driverInfo: p.driverInfo, kind: 'sale', reason: '', items: p.lines.map(line => ({ ...line, m2PerCarton: Number(line.m2PerCarton) || Number(itemById.get(line.itemId).m2PerCarton) })), pickups: [], signCustomer: '', signatures: { customer: null } }));
      requiredM2.forEach((amount, itemId) => { const item = itemById.get(itemId); const next = (Number(item.stockM2) || 0) - amount; item.stockM2 = next <= ITEM_STOCK_ZERO_EPSILON ? 0 : +next.toFixed(4); });
      created.forEach(wb => state.waybills.unshift(wb));
      if (!saveStateWithAudit_({ type: 'outbound', reason: 'ثبت حواله‌های خروجی از فایل', reference: created.map(p => p.no).join('، ') })) return false;
      renderAll();
      window._impPlan = null; document.getElementById('impGo').style.display = 'none';
      document.getElementById('impPreview').innerHTML = '<div style="color:var(--ds-ok)">' + created.length + ' حواله ثبت شد.</div>';
      toast('حواله‌ها ثبت شدند'); return true;
    }

    function renderPick() {
      const q = (document.getElementById('pickSearch')?.value || '').trim().toLowerCase();
      const prev = new Set(window._pickSel || []);
      const rows = state.items.filter(i => !q || (String(i.code) + ' ' + i.name + ' ' + i.size).toLowerCase().includes(q)).map(i =>
        '<label style="display:flex;gap:6px;align-items:center;padding:6px 0;border-bottom:1px solid var(--ds-line)"><input type="checkbox" class="pk" value="' + esc(i.id) + '" ' + (prev.has(i.id) ? 'checked' : '') + ' onchange="pickSync()" /> ' + esc(String(i.code)) + ' · ' + esc(i.name) + ' · ' + esc(i.size) + '</label>').join('');
      document.getElementById('pickList').innerHTML = rows || '<div class="muted">کالایی نیست</div>';
      pickSync();
    }
    function pickSync() { window._pickSel = [...document.querySelectorAll('.pk:checked')].map(x => x.value); }
    function pickAll(v) { document.querySelectorAll('.pk').forEach(x => x.checked = v); pickSync(); }
    function pickPrint() {
      pickSync();
      const ids = window._pickSel || [];
      if (!ids.length) { toast('حداقل یک کالا را علامت بزنید'); return; }
      const items = state.items.filter(i => ids.includes(i.id));
      const td = 'border:1px solid #E1E5E1;padding:6px;text-align:center';
      let tm = 0, tc = 0;
      const rows = items.map(i => { tm += i.stockM2 || 0; const c = i.m2PerCarton > 0 ? (i.stockM2 || 0) / i.m2PerCarton : 0; tc += c;
        return '<tr><td style="' + td + '">' + esc(String(i.code)) + '</td><td style="' + td + ';text-align:right">' + esc(i.name) + '</td><td style="' + td + '">' + esc(i.size) + '</td><td style="' + td + '">' + esc(gradeShow(i.grade)) + '</td>' +
          '<td style="' + td + ';font-weight:700">' + faNum(i.stockM2 || 0) + '</td><td style="' + td + '">' + fmtC(c) + '</td></tr>'; }).join('');
      const th = 'border:1px solid #000000;padding:6px;background:#151515;color:#fff';
      const html = '<div style="font-family:Vazirmatn,Tahoma,sans-serif;direction:rtl;background:#fff;color:#000000;padding:10px">' +
        receiptHeaderHtml('موجودی طرح‌های انتخابی', todayISO(), 'تاریخ', null, true) +
        '<table style="width:100%;border-collapse:collapse;font-size:12px;margin-top:10px"><thead><tr><th style="' + th + '">کد</th><th style="' + th + '">نام طرح</th><th style="' + th + '">سایز</th><th style="' + th + '">گرید</th><th style="' + th + '">موجودی (متر)</th><th style="' + th + '">کارتن (تقریبی)</th></tr></thead>' +
        '<tbody>' + rows + '</tbody><tfoot><tr style="font-weight:700"><td colspan="4" style="' + td + '">جمع</td><td style="' + td + '">' + faNum(tm) + '</td><td style="' + td + '">' + fmtC(tc) + '</td></tr></tfoot></table>' + footLogoHtml() + '</div>';
      printHtmlNow(html);
    }
    function footLogoHtml() {
      if (!state.settings.footLogo) return '';
      const op = Math.max(0.05, Math.min(0.6, (Number(state.settings.footOpacity) || 15) / 100));
      return '<div style="text-align:center;margin-top:26px"><img src="' + state.settings.footLogo + '" style="width:' + (Number(state.settings.footSize) || 55) + '%;opacity:' + op + '" /></div>';
    }
    function saveFootLogo(input) {
      const f = input.files && input.files[0];
      if (!f) return;
      const url = URL.createObjectURL(f);
      const img = new Image();
      img.onload = () => {
        const sc = Math.min(1, 420 / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * sc)); c.height = Math.max(1, Math.round(img.height * sc));
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const data = ctx.getImageData(0, 0, c.width, c.height);
        const px = data.data;
        for (let k = 0; k < px.length; k += 4) {
          const mn = Math.min(px[k], px[k + 1], px[k + 2]);
          px[k + 3] = Math.max(0, Math.min(255, (248 - mn) * 3.2));
        }
        ctx.putImageData(data, 0, 0);
        state.settings.footLogo = c.toDataURL('image/png');
        URL.revokeObjectURL(url);
        if (!saveState()) return;
        input.value = ''; toast('لوگوی پایین صفحه ذخیره شد (پس‌زمینه سفید حذف شد)'); storageInfo();
      };
      img.onerror = () => { URL.revokeObjectURL(url); toast('فایل خوانده نشد'); };
      img.src = url;
    }


    function clearImg(key) {
      if (!confirm('امضا/تصویر حذف شود؟')) return;
      delete state.settings[key];
      if (!saveState()) return false;
      toast('حذف شد');
    }
    function tblCss() {
      const t = state.settings.tbl || {};
      const fam = t.family || 'Vazirmatn, Tahoma, sans-serif';
      const size = t.size || 11.5;
      const w = t.weight || '400';
      const col = t.color || '#000000';
      const hw = t.headWeight || '700';
      const hc = t.headColor || '#ffffff';
      const hb = t.headBg || '#151515';
      return '#receipt table td, #dailyTableWrap table td, #receipt table th, #dailyTableWrap table th { font-family: ' + fam + ' !important; font-size: ' + size + 'px !important; font-weight: ' + w + ' !important; color: ' + col + ' !important; }' +
        '#receipt table th, #dailyTableWrap table th, #receipt thead th, #dailyTableWrap thead th { font-weight: ' + hw + ' !important; color: ' + hc + ' !important; background-color: ' + hb + ' !important; }';
    }
    function applyFont() {
      const f = state.settings.font || {};
      let st = document.getElementById('userFontStyle');
      if (!st) { st = document.createElement('style'); st.id = 'userFontStyle'; document.head.appendChild(st); }
      const fam = f.family || 'Vazirmatn, Tahoma, sans-serif';
      const size = f.size || 14;
      const col = f.color || ''; // فقط وقتی کاربر رنگ را ذخیره کرده اعمال شود؛ وگرنه تم شب/روز رنگ متن را دارد
      st.textContent = 'body, input, select, textarea, button, label, td, th, div, span { font-family: ' + fam + ' !important;' + (col ? ' color: ' + col + ';' : '') + ' } body { font-size: ' + size + 'px; }';
      st.textContent += tblCss();
      st.textContent += '.lh, .lh * { color: ' + (state.settings.letterColor || '#989898') + ' !important; }';
      st.textContent += '.dband span, .dband div { color: inherit !important; }';
      st.textContent += '#sigModal { position: fixed !important; inset: 0 !important; width: 100% !important; height: 100% !important; max-width: none !important; max-height: none !important; border-radius: 0 !important; overflow: auto !important; background: var(--ds-surface) !important; padding: 12px !important; z-index: 100000 !important; } #sigModal .sig-box { height: 48vh !important; }';
      st.textContent += '.header-title, .header-title * { color: ' + (state.settings.appHeaderColor || '#ffffff') + ' !important; }';
      st.textContent += '.dband, .dband * { color: ' + ((state.settings.dStyle||{}).bandText || '#ffffff') + ' !important; } .dsize, .dsize td { background-color: ' + ((state.settings.dStyle||{}).sizeBg || '#F6F7F5') + ' !important; color: ' + ((state.settings.dStyle||{}).sizeText || '#0C0C0C') + ' !important; } .dhead th, .dhead td { color: ' + ((state.settings.dStyle||{}).headText || '#ffffff') + ' !important; }';
    }
    function saveFontSettings() {
      state.settings.font = {
        family: document.getElementById('setFontFamily')?.value || 'Vazirmatn, Tahoma, sans-serif',
        size: Number(document.getElementById('setFontSize')?.value) || 14,
        color: document.getElementById('setFontColorAuto')?.checked ? '' : (document.getElementById('setFontColor')?.value || '')
      };
      state.settings.tbl = { family: document.getElementById('setTblFam')?.value || 'Vazirmatn, Tahoma, sans-serif', size: Number(document.getElementById('setTblSize')?.value) || 11.5, weight: document.getElementById('setTblWeight')?.value || '400', color: document.getElementById('setTblColor')?.value || '#000000', headWeight: document.getElementById('setTblHeadWeight')?.value || '700', headColor: document.getElementById('setTblHeadColor')?.value || '#ffffff', headBg: document.getElementById('setTblHeadBg')?.value || '#151515' };
      state.settings.appHeaderColor = document.getElementById('setAppHeaderColor')?.value || '#ffffff';
      state.settings.dStyle = { bandText: document.getElementById('setDBandText')?.value || '#ffffff', sizeBg: document.getElementById('setDSizeBg')?.value || '#F6F7F5', sizeText: document.getElementById('setDSizeText')?.value || '#0C0C0C', headText: document.getElementById('setDHeadText')?.value || '#ffffff' };
      state.settings.letterColor = document.getElementById('setLetterColor')?.value || '#989898';
      state.settings.sizeRowBg = document.getElementById('setSizeRowBg')?.value || ''; state.settings.sizeRowTx = document.getElementById('setSizeRowTx')?.value || ''; state.settings.letterBg = document.getElementById('setLetterBg')?.value || '';
      if (!saveState()) return false;
      applyFont(); applyThemeParts(); toast('تنظیمات فونت ذخیره شد');
    }
    function addReturn() {
      const ref = (document.getElementById('retRef')?.value || '').trim();
      const code = (document.getElementById('retCode')?.value || '').trim();
      const qty = parseFloat(toEnNum(document.getElementById('retQty')?.value || '0'));
      const unit = document.getElementById('retUnit')?.value || 'carton';
      if (!ref) { toast('شماره حواله خروجی را بنویسید'); return false; }
      const matches = (state.waybills || []).filter(w => String(w.no) === ref && (w.kind || 'sale') === 'sale');
      if (matches.length !== 1) { toast(matches.length ? 'شماره حواله تکراری است؛ برگشتی را از فهرست همان حواله ثبت کنید' : 'حواله خروجی با این شماره پیدا نشد'); return false; }
      const out = matches[0];
      if (!(qty > 0) || !Number.isFinite(qty)) { toast('تعداد را وارد کنید'); return false; }
      const candidates = [...new Set((out.items || []).map(line => state.items.find(item => item.id === line.itemId)).filter(item => item && String(item.code) === code).map(item => item.id))];
      if (candidates.length !== 1) { toast(candidates.length ? 'کد کالا در این حواله بین چند گرید مشترک است؛ از فرم برگشتی همان حواله استفاده کنید' : 'این کد کالا در حوالهٔ انتخاب‌شده نیست'); return false; }
      const item = state.items.find(i => i.id === candidates[0]);
      const rate = waybillHistoricalRate_(out, item.id, item);
      const historicalSize = waybillHistoricalSize_(out, item.id, item);
      const areaPerSheet = sheetM2(historicalSize);
      if (!(rate > 0)) { toast('نرخ تاریخی متراژ کارتن برای این حواله پیدا نشد'); return false; }
      if (unit === 'sheet' && !(areaPerSheet > 0)) { toast('سایز ثبت‌شده برای محاسبهٔ برگ معتبر نیست'); return false; }
      const cartons = unit === 'm2' ? qty / rate : unit === 'sheet' ? (qty * areaPerSheet) / rate : unit === 'carton' ? qty : NaN;
      const normalizedCartons = +Number(cartons).toFixed(4);
      const m2 = +(unit === 'm2' ? qty : unit === 'sheet' ? qty * areaPerSheet : normalizedCartons * rate).toFixed(4);
      if (!Number.isFinite(normalizedCartons) || normalizedCartons <= 0 || !Number.isFinite(m2)) { toast('واحد یا تعداد برگشتی معتبر نیست'); return false; }
      const sold = (out.items || []).filter(line => line.itemId === item.id).reduce((sum, line) => sum + (Number(line.cartons) || 0), 0);
      const prior = waybillReturnTotals_(out).get(item.id) || 0;
      if (normalizedCartons + prior > sold + ITEM_STOCK_ZERO_EPSILON) { toast('مقدار برگشتی از ماندهٔ قابل‌برگشت بیشتر است (قابل برگشت: ' + faNum(Math.max(0, sold - prior), 2) + ' کارتن)'); return false; }
      const ret = { id: uid(), date: todayISO(), refNo: ref, customer: out.customer || '', itemId: item.id, code: item.code, name: item.name, size: historicalSize, cartons: normalizedCartons, m2, m2PerCarton: rate, reason: (document.getElementById('retReason')?.value || '').trim() };
      item.stockM2 = +((Number(item.stockM2) || 0) + m2).toFixed(4);
      state.returns = state.returns || []; state.returns.unshift(ret);
      if (!saveStateWithAudit_({ type: 'return', reason: ret.reason || 'ثبت برگشتی از مشتری', reference: ref })) return false; renderReturns(); renderAll(); toast('برگشتی ثبت شد و به موجودی برگشت'); return true;
    }
    function deleteReturn(id) {
      const idx = (state.returns || []).findIndex(x => x.id === id);
      if (idx < 0) return false;
      const r = state.returns[idx], item = state.items.find(i => i.id === r.itemId);
      if (!item) { toast('حذف برگشتی رد شد؛ کالای مرتبط در موجودی پیدا نشد'); return false; }
      const m2 = Number(r.m2) || ((Number(r.cartons) || 0) * (Number(item.m2PerCarton) || 0));
      if (!Number.isFinite(m2) || m2 < 0) { toast('حذف برگشتی رد شد؛ مقدار ثبت‌شده معتبر نیست'); return false; }
      const current = Number(item.stockM2) || 0;
      if (current + ITEM_STOCK_ZERO_EPSILON < m2) { toast('حذف برگشتی رد شد؛ موجودی فعلی برای معکوس‌کردن برگشتی کافی نیست'); return false; }
      if (!confirm('این برگشتی حذف شود؟ موجودی دوباره کم می‌شود.')) return false;
      const next = current - m2; item.stockM2 = Math.abs(next) <= ITEM_STOCK_ZERO_EPSILON ? 0 : +next.toFixed(4);
      state.returns = (state.returns || []).filter(x => x.id !== id);
      if (!saveStateWithAudit_({ type: 'return-reversal', reason: 'حذف برگشتی legacy و معکوس‌کردن اثر آن', reference: r.refNo || r.id })) return false; renderReturns(); renderAll(); return true;
    }

    function renderReturns() {
      const box = document.getElementById('retList'); if (!box) return;
      const list = state.returns || [];
      box.innerHTML = list.length ? list.map(r => '<div style="border-bottom:1px solid var(--ds-line);padding:6px 0;font-size:12px">' +
        '<b>برگشتی از حواله ' + esc(r.refNo) + '</b> · ' + esc(r.customer) + ' · ' + esc(r.code) + ' ' + esc(r.name) + ' · ' + fmtC(r.cartons) + ' کارتن (' + faNum(r.m2) + ' متر)' + (r.reason ? ' · ' + esc(r.reason) : '') +
        ' <button class="btn btn-outline btn-sm" onclick="deleteReturn(\'' + escJsAttr(r.id) + '\')">حذف</button></div>').join('') : '<div class="muted">برگشتی ثبت نشده</div>';
    }

    function printBreakage() {
      const month = (prompt('ماه گزارش شکستگی (مثلاً 2026-11)', new Date().toISOString().slice(0, 7)) || '').trim();
      if (!month) return;
      const rowsData = [];
      state.waybills.forEach(w => {
        if (w.kind !== 'breakage' || !(w.date || '').startsWith(month)) return;
        (w.items || []).forEach(l => {
          const it = state.items.find(i => i.id === l.itemId) || {};
          rowsData.push({ date: w.date, no: w.no, code: it.code || '', name: it.name || '', size: it.size || '', cartons: l.cartons, m2: recordedWaybillM2_(l, it), value: (Number(l.value) > 0 ? Number(l.value) : recordedWaybillM2_(l, it) * (it.valuePerM2 || 0)), reason: w.reason || '' });
        });
      });
      rowsData.sort((a, b) => String(a.date).localeCompare(String(b.date)));
      const td = 'border:1px solid #E1E5E1;padding:5px;text-align:center';
      let tc = 0, tm = 0, tv = 0;
      const rows = rowsData.map(r => { tc += r.cartons; tm += r.m2; tv += r.value;
        return '<tr><td style="' + td + '">' + dateTextOf(r.date) + '</td><td style="' + td + '">' + esc(r.no) + '</td><td style="' + td + '">' + esc(r.code) + '</td><td style="' + td + ';text-align:right">' + esc(r.name) + '</td><td style="' + td + '">' + esc(r.size) + '</td>' +
          '<td style="' + td + '">' + fmtC(r.cartons) + '</td><td style="' + td + '">' + faNum(r.m2) + '</td><td style="' + td + '">' + faNum(r.value) + '</td><td style="' + td + ';text-align:right">' + esc(r.reason) + '</td></tr>'; }).join('');
      const th = 'border:1px solid #000000;padding:6px;background:#151515;color:#fff';
      const html = '<div style="font-family:Vazirmatn,Tahoma,sans-serif;direction:rtl;background:#fff;color:#000000;padding:10px">' +
        receiptHeaderHtml('گزارش شکستگی ماه', null, 'ماه', '', false) +
        '<div style="margin:10px 2px;font-size:13px">ماه: <b>' + esc(month) + '</b></div>' +
        '<table style="width:100%;border-collapse:collapse;font-size:11px"><thead><tr><th style="' + th + '">تاریخ</th><th style="' + th + '">حواله</th><th style="' + th + '">کد</th><th style="' + th + '">نام طرح</th><th style="' + th + '">سایز</th><th style="' + th + '">کارتن</th><th style="' + th + '">متراژ</th><th style="' + th + '">ارزش</th><th style="' + th + '">دلیل</th></tr></thead>' +
        '<tbody>' + (rows || '<tr><td colspan="9" style="' + td + '">شکستگی ثبت نشده</td></tr>') + '</tbody>' +
        '<tfoot><tr style="font-weight:700"><td colspan="5" style="' + td + '">جمع</td><td style="' + td + '">' + fmtC(tc) + '</td><td style="' + td + '">' + faNum(tm) + '</td><td style="' + td + '">' + faNum(tv) + '</td><td style="' + td + '"></td></tr></tfoot></table></div>';
      printHtmlNow(historicalM2Notice_((state.waybills || []).filter(w => w.kind === 'breakage' && (w.date || '').startsWith(month)).flatMap(w => w.items || [])) + html);
    }

    function printKardex() {
      const col = document.getElementById('kardexColleague')?.value;
      if (!col) { toast('اول همکار را انتخاب کنید'); return; }
      const month = document.getElementById('kardexMonth')?.value || '';
      const rowsData = [];
      state.waybills.forEach(w => {
        if ((w.colleague || '') !== col) return;
        if (month && !(w.date || '').startsWith(month)) return;
        (w.items || []).forEach(l => {
          const it = state.items.find(i => i.id === l.itemId) || {};
          rowsData.push({ date: w.date, no: w.no, customer: w.customer, code: it.code || '', name: it.name || '', size: it.size || '', grade: it.grade || '', cartons: l.cartons, m2: recordedWaybillM2_(l, it), kg: l.cartons * (it.weightPerCarton || 0) });
        });
      });
      rowsData.sort((a, b) => String(a.date).localeCompare(String(b.date)));
      const td = 'border:1px solid #E1E5E1;padding:5px;text-align:center';
      let tc = 0, tm = 0, tk = 0;
      const rows = rowsData.map(r => { tc += r.cartons; tm += r.m2; tk += r.kg;
        return '<tr><td style="' + td + '">' + dateTextOf(r.date) + '</td><td style="' + td + '">' + esc(r.no) + '</td><td style="' + td + ';text-align:right">' + esc(r.customer) + '</td>' +
          '<td style="' + td + '">' + esc(r.code) + '</td><td style="' + td + ';text-align:right">' + esc(r.name) + '</td><td style="' + td + '">' + esc(r.size) + '</td><td style="' + td + '">' + esc(r.grade) + '</td>' +
          '<td style="' + td + '">' + fmtC(r.cartons) + '</td><td style="' + td + '">' + faNum(r.m2) + '</td><td style="' + td + '">' + faNum(r.kg) + '</td></tr>'; }).join('');
      const th = 'border:1px solid #000000;padding:6px;background:#151515;color:#fff';
      const html = '<div style="font-family:Vazirmatn,Tahoma,sans-serif;direction:rtl;background:#fff;color:#000000;padding:10px">' +
        receiptHeaderHtml('کارتکس همکار: ' + esc(col), month ? month + '-01' : null, month ? 'ماه گزارش' : 'بازه', '') +
        '<div style="margin:10px 2px;font-size:13px">همکار: <b>' + esc(col) + '</b> · ' + (month ? 'ماه: <b>' + esc(month) + '</b>' : 'همه تاریخ‌ها') + '</div>' +
        '<table style="width:100%;border-collapse:collapse;font-size:11px"><thead><tr><th style="' + th + '">تاریخ</th><th style="' + th + '">حواله</th><th style="' + th + '">مشتری</th><th style="' + th + '">کد</th><th style="' + th + '">نام طرح</th><th style="' + th + '">سایز</th><th style="' + th + '">گرید</th><th style="' + th + '">کارتن</th><th style="' + th + '">متراژ</th><th style="' + th + '">وزن (کیلو)</th></tr></thead>' +
        '<tbody>' + (rows || '<tr><td colspan="10" style="' + td + '">حواله‌ای نیست</td></tr>') + '</tbody>' +
        '<tfoot><tr style="font-weight:700"><td colspan="7" style="' + td + '">جمع</td><td style="' + td + '">' + fmtC(tc) + '</td><td style="' + td + '">' + faNum(tm) + '</td><td style="' + td + '">' + faNum(tk) + '</td></tr></tfoot></table></div>';
      printHtmlNow(historicalM2Notice_((state.waybills || []).filter(w => (w.colleague || '') === col && (!month || (w.date || '').startsWith(month))).flatMap(w => w.items || [])) + html);
    }

    function renderKardex() {
      const col = document.getElementById('kardexColleague')?.value;
      const container = document.getElementById('kardexTable');
      if (!col) { container.innerHTML = ''; return; }
      const newBtn = '<button class="btn btn-primary btn-sm" style="margin-bottom:8px" onclick="newWaybillFor(\'' + escJsAttr(col) + '\')">+ حواله جدید برای ' + esc(col) + '</button>';
      const map = {};
      const itemsById = new Map(state.items.map(item => [item.id, item]));
      state.waybills.filter(w => w.colleague === col).forEach(wb => {
        wb.items.forEach(l => {
          const item = itemsById.get(l.itemId);
          if (!item) return;
          if (!map[l.itemId]) {
            map[l.itemId] = { item, total: 0, loaded: 0, m2: 0 };
          }
          map[l.itemId].total += l.cartons;
          map[l.itemId].m2 += recordedWaybillM2_(l, item);
          map[l.itemId].loaded += (l.loaded || 0);
        });
      });
      const rows = Object.values(map);
      if (!rows.length) {
        container.innerHTML = '<div class="empty">داده‌ای نیست</div>';
        return;
      }
      let totalC = 0, totalL = 0, totalM = 0, totalW = 0;
      let html = '<div class="table-wrap"><table><thead><tr><th>کد</th><th>نام</th><th>سایز</th><th>کل کارتن</th><th>بارگیری‌شده</th><th>متراژ</th><th>وزن</th></tr></thead><tbody>';
      rows.forEach(r => {
        const m2 = r.m2;
        const wgt = r.total * (r.item.weightPerCarton || 0);
        totalC += r.total; totalL += r.loaded; totalM += m2; totalW += wgt;
        html += '<tr><td>' + esc(r.item.code) + '</td><td>' + esc(r.item.name) + '</td><td>' + esc(r.item.size) +
          '</td><td>' + faNum(r.total, 0) + '</td><td>' + faNum(r.loaded, 0) + '</td><td>' + faNum(m2) +
          '</td><td>' + faNum(wgt) + '</td></tr>';
      });
      html += '<tr style="font-weight:700;background:var(--ds-surface-2)"><td colspan="3">جمع</td><td>' + faNum(totalC, 0) +
        '</td><td>' + faNum(totalL, 0) + '</td><td>' + faNum(totalM) + '</td><td>' + faNum(totalW) + '</td></tr>';
      html += '</tbody></table></div>';
      container.innerHTML = newBtn + historicalM2Notice_((state.waybills || []).filter(w => w.colleague === col).flatMap(w => w.items || [])) + html;
    }

    function exportKardexExcel() {
      const col = document.getElementById('kardexColleague')?.value;
      if (!col) { toast('همکار را انتخاب کنید'); return; }
      if (((state.waybills || []).filter(w => w.colleague === col).flatMap(w => w.items || [])).some(historicalM2Missing_) && !confirm('هشدار: نرخ تاریخی برخی ردیف‌ها ثبت نشده است؛ متراژ این ردیف‌ها با نرخ فعلی کالا محاسبه می‌شود. ادامه می‌دهید؟')) return;
      const map = {};
      state.waybills.filter(w => w.colleague === col).forEach(wb => {
        wb.items.forEach(l => {
          const item = state.items.find(i => i.id === l.itemId);
          if (!item) return;
          if (!map[l.itemId]) map[l.itemId] = { item, total: 0, loaded: 0, m2: 0 };
          map[l.itemId].total += l.cartons;
          map[l.itemId].m2 += recordedWaybillM2_(l, item);
          map[l.itemId].loaded += (l.loaded || 0);
        });
      });
      const data = Object.values(map).map(r => ({
        'اسم طرح': r.item.name,
        'کد': r.item.code,
        'سایز': r.item.size,
        'کل کارتن': r.total,
        'بارگیری‌شده': r.loaded,
        'متراژ': +r.m2.toFixed(4),
        'وزن': r.total * (r.item.weightPerCarton || 0)
      }));
      const ws_ = () => {
        const ws = XLSX.utils.json_to_sheet(data);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'کارتکس');
        XLSX.writeFile(wb, 'kardex-' + col + '.xlsx');
      };
      return withXlsx(ws_);
    }

    function exportWaybillExcel(id) {
      const wb = state.waybills.find(w => w.id === id);
      if (!wb) return;
      if ((wb.items || []).some(historicalM2Missing_) && !confirm('هشدار: نرخ تاریخی برخی ردیف‌ها ثبت نشده است؛ متراژ این ردیف‌ها با نرخ فعلی کالا محاسبه می‌شود. ادامه می‌دهید؟')) return;
      const data = [];
      let sumC = 0, sumM = 0, sumW = 0;
      wb.items.forEach(l => {
        const item = state.items.find(i => i.id === l.itemId) || {};
        const m2 = recordedWaybillM2_(l, item);
        const wgt = l.cartons * (item.weightPerCarton || 0);
        sumC += l.cartons; sumM += m2; sumW += wgt;
        data.push({
          'اسم طرح': item.name,
          'کد طرح': item.code,
          'سایز': item.size,
          'درجه': item.grade,
          'تعداد کارتن': l.cartons,
          'متراژ': m2
        });
      });
      data.push({ 'اسم طرح': 'جمع', 'کد طرح': '', 'سایز': '', 'درجه': '', 'تعداد کارتن': sumC, 'متراژ': sumM });
      data.push({ 'اسم طرح': 'جمع وزن (کیلو)', 'کد طرح': '', 'سایز': '', 'درجه': '', 'تعداد کارتن': '', 'متراژ': sumW });
      return withXlsx(() => {
        const ws = XLSX.utils.json_to_sheet(data);
        const book = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(book, ws, 'حواله');
        XLSX.writeFile(book, 'havaleh-' + wb.no + '.xlsx');
      });
    }

    // ==================== DAILY REPORT ====================
    function setDailyRange(from, to, el) {
      document.getElementById('dailyFrom').value = from != null ? from : '';
      document.getElementById('dailyTo').value = to != null ? to : '';
      document.querySelectorAll('#tab-daily .chip').forEach(c => c.classList.remove('active'));
      if (el) el.classList.add('active');
      renderDaily();
    }

    function savePrepSig(input) {
      const f = input.files && input.files[0];
      if (!f) return;
      input.__done = true; setTimeout(() => { input.value = ''; }, 0);
      const url = URL.createObjectURL(f);
      const img = new Image();
      img.onload = () => {
        const sc = Math.min(1, 240 / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        state.settings.prepSig = c.toDataURL('image/png');
        URL.revokeObjectURL(url);
        if (!saveState()) return;
        input.value = ''; toast('امضای تنظیم‌کننده ذخیره شد'); storageInfo();
        const st = document.getElementById('prepSigState'); if (st) st.textContent = 'فایل ذخیره شد';
      };
      img.onerror = () => { URL.revokeObjectURL(url); toast('فایل خوانده نشد'); };
      img.src = url;
    }

    function normSize(s) { return String(s || '').replace(/[*xX]/g, '×').replace(/\s+/g, '').trim(); }

    function gradeShow(g) { return String(g ?? '').replace(/^درجه\s*/, ''); }
    function showOpt(key) { return !(state.settings.show && state.settings.show[key] === false); }

    function sortSizes(list) {
      const order = (state.settings.sizeOrder || []).map(normSize);
      return [...list].sort((a, b) => {
        const ia = order.indexOf(normSize(a)), ib = order.indexOf(normSize(b));
        if (ia !== -1 || ib !== -1) return (ia === -1 ? 1e9 : ia) - (ib === -1 ? 1e9 : ib);
        return String(a).localeCompare(String(b));
      });
    }
    function renameSizes() {
      const from = normSize(document.getElementById('setSizeFrom')?.value);
      const to = normSize(document.getElementById('setSizeTo')?.value);
      if (!from || !to) { toast('هر دو سایز را وارد کنید'); return; }
      let n = 0;
      state.items.forEach(i => { if (normSize(i.size) === from) { i.size = to; n++; } });
      if (!saveState()) { renderAll(); return false; }
      renderAll();
      toast(n ? faNum(n, 0) + ' کالا به سایز ' + to + ' تغییر کرد' : 'کالایی با این سایز پیدا نشد');
    }


    const DCOLS = [
      { k: 'code', t: 'کد طرح', d: true, cell: i => esc(i.code) },
      { k: 'name', t: 'نام طرح', d: true, always: true, right: true, cell: i => esc(i.name) + ' <span style="font-size:9px;color:var(--muted)">' + esc(i.brand === 'سایر' ? (i.description || '') : i.brand) + '</span>' },
      { k: 'size', t: 'سایز', d: true, cell: i => esc(i.size) },
      { k: 'grade', t: 'گرید', d: true, cell: i => esc(gradeShow(i.grade)) },
      { k: 'loc', t: 'جایگاه', d: false, cell: i => esc(i.location || '') },
      { k: 'm2c', t: 'متراژ هر کارتن', d: true, cell: i => faNum(i.m2PerCarton) },
      { k: 'cpp', t: 'کارتن در پالت', d: false, cell: i => faNum(i.cartonsPerPallet || 0, 0) },
      { k: 'wt', t: 'وزن هر کارتن', d: false, cell: i => faNum(i.weightPerCarton || 0) },
      { k: 'pack', t: 'کارتن/پالت', d: true, cell: (i, c) => c.pack },
      { k: 'val', t: 'ارزش هر متر', d: false, cell: i => faNum(i.valuePerM2 || 0) },
      { k: 'stock', t: 'متراژ', d: true, always: true, bold: true, cell: i => faNum(i.stockM2) },
    ];
    const RCOLS = [
      { k: 'code', t: 'کد', d: true, cell: it => esc(it.code || '') },
      { k: 'name', t: 'نام طرح', d: true, always: true, right: true, cell: it => esc(it.name || '') },
      { k: 'size', t: 'سایز', d: true, cell: it => esc(it.size || '') },
      { k: 'grade', t: 'گرید', d: true, cell: it => esc(gradeShow(it.grade)) },
      { k: 'loc', t: 'جایگاه', d: false, cell: it => esc(it.location || '') },
      { k: 'cartons', t: 'کارتن', d: true, always: true, cell: (it, c) => fmtC(c.cartons) },
      { k: 'm2', t: 'متراژ', d: true, always: true, cell: (it, c) => faNum(c.m2) },
      { k: 'wt', t: 'وزن (کیلو)', d: true, cell: (it, c) => faNum(c.w) },
      { k: 'val', t: 'ارزش', d: true, cell: (it, c) => faNum(c.lv) },
      { k: 'cpp', t: 'کارتن در پالت', d: false, cell: it => faNum(it.cartonsPerPallet || 0, 0) },
      { k: 'm2c', t: 'متراژ هر کارتن', d: false, cell: it => faNum(it.m2PerCarton || 0) },
    ];
    function isOn(set, col) {
      if (col.always) return true;
      const s = state.settings[set];
      return s && typeof s[col.k] === 'boolean' ? s[col.k] : col.d;
    }
    function renderColsBoxes() {
      const box = document.getElementById('colsBoxes');
      if (!box) return;
      const one = (set, cols, title) => '<div style="font-weight:700;margin-top:8px">' + title + '</div>' + cols.filter(c => !c.always).map(c =>
        '<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="cb-' + set + '-' + c.k + '" style="width:auto" ' + (isOn(set === 'd' ? 'dCols' : 'rCols', c) ? 'checked' : '') + ' /> ' + c.t + '</label>').join('');
      box.innerHTML = one('d', DCOLS, 'گزارش موجودی روزانه') + one('r', RCOLS, 'حواله و رسید');
    }
    function readColsBox(p, cols) {
      const o = {};
      cols.filter(c => !c.always).forEach(c => { const el = document.getElementById('cb-' + p + '-' + c.k); o[c.k] = el ? !!el.checked : c.d; });
      return o;
    }
    function sizeRefHtml() {
      const sel = document.getElementById('sizeRefSel')?.value || '';
      const sizes = sortSizes([...new Set(state.items.map(i => i.size || 'نامشخص'))]).filter(s => !sel || s === sel);
      const td = 'border-bottom:1px solid var(--ds-line);padding:5px;text-align:center';
      let html = '';
      sizes.forEach(s => {
        const items = state.items.filter(i => (i.size || 'نامشخص') === s);
        html += '<div style="background:var(--ds-surface-2);color:var(--text);font-weight:700;padding:6px 10px;margin-top:10px;border-radius:6px">سایز ' + esc(s) + ' — ' + faNum(items.length, 0) + ' طرح</div>' +
          '<table style="width:100%;border-collapse:collapse;font-size:11.5px"><thead><tr style="background:var(--ds-th-bg);color:var(--ds-th-tx)"><th style="padding:5px">کد</th><th>نام طرح</th><th>گرید</th><th>کارتن در پالت</th><th>متراژ هر کارتن</th><th>وزن هر کارتن</th></tr></thead><tbody>' +
          items.map(i => '<tr><td style="' + td + '">' + esc(i.code) + '</td><td style="' + td + ';text-align:right">' + esc(i.name) + '</td><td style="' + td + '">' + esc(gradeShow(i.grade)) + '</td><td style="' + td + '">' + faNum(i.cartonsPerPallet || 0, 0) + '</td><td style="' + td + '">' + faNum(i.m2PerCarton || 0) + '</td><td style="' + td + '">' + faNum(i.weightPerCarton || 0) + '</td></tr>').join('') +
          '</tbody></table>';
      });
      return html || '<div class="muted">کالایی نیست</div>';
    }
    function sizeRefRender() {
      const sel = document.getElementById('sizeRefSel');
      if (sel && sel.options.length <= 1) {
        const sizes = sortSizes([...new Set(state.items.map(i => i.size || 'نامشخص'))]);
        sel.innerHTML = '<option value="">همه سایزها</option>' + sizes.map(s => '<option value="' + esc(s) + '">' + esc(s) + '</option>').join('');
      }
      document.getElementById('sizeRefOut').innerHTML = sizeRefHtml();
    }
    function sizeRefPrint() {
      printHtmlNow('<div style="font-family:Vazirmatn,Tahoma,sans-serif;direction:rtl;background:#fff;color:#000000;padding:10px">' + receiptHeaderHtml('مشخصات سایزها', null, '', null, false) + sizeRefHtml() + footLogoHtml() + '</div>');
    }

    function saveDayNote() {
      state.dayNotes = state.dayNotes || {};
      state.dayNotes[todayISO()] = (document.getElementById('dayNote')?.value || '');
      if (!saveState()) { renderDaily(); return false; }
    }
    function dayNoteHtml() {
      const t = (state.dayNotes || {})[todayISO()] || '';
      return t ? '<div style="margin-top:12px;padding:8px 10px;border:1px solid var(--ds-line);border-radius:8px;font-size:12px;white-space:pre-line"><b>توضیحات این روز:</b><br>' + esc(t) + '</div>' : '';
    }
    // FA-SORT-BEGIN
    const FA_COLLATOR_ = (() => { try { return new Intl.Collator('fa', { numeric: true, sensitivity: 'base' }); } catch (e) { return null; } })();
    function faSortKey_(s) {
      return String(s == null ? '' : s)
        .replace(/[\u200c\u200d\u200e\u200f]/g, '')
        .replace(/\u064A/g, '\u06CC').replace(/\u0643/g, '\u06A9')
        .replace(/[\u06F0-\u06F9]/g, d => String(d.charCodeAt(0) - 0x06F0))
        .replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x0660))
        .replace(/\s+/g, ' ').trim();
    }
    function compareFa_(a, b) {
      const x = faSortKey_(a), y = faSortKey_(b);
      if (FA_COLLATOR_) return FA_COLLATOR_.compare(x, y);
      return x < y ? -1 : (x > y ? 1 : 0);
    }
    function sortItemsAlpha_(items) {
      return items.slice().sort((p, q) => compareFa_(p.name, q.name) || compareFa_(p.code, q.code) || compareFa_(p.grade, q.grade));
    }
    // FA-SORT-END
    function setDailyAlpha(on) {
      state.settings.dailyAlpha = !!on;
      saveState();
      renderDaily();
    }
    function renderDaily() {
      { const dn = document.getElementById('dayNote'); if (dn) dn.value = (state.dayNotes || {})[todayISO()] || ''; }
      const from = parseFloat(document.getElementById('dailyFrom').value);
      const to = parseFloat(document.getElementById('dailyTo').value);
      const brand = document.getElementById('dailyBrand')?.value || '';
      const pageBreak = document.getElementById('dailyPageBreak')?.checked;
      const alpha = (state.settings || {}).dailyAlpha !== false;
      { const cbA = document.getElementById('dailyAlpha'); if (cbA) cbA.checked = alpha; }
      const BC = {
        'امین': { bg: '#000000', fg: '#ffffff', head: '#151515', z: '#F6F7F5', tx: '#0C0C0C', title: 'کاشی امین' },
        'حافظ':  { bg: '#A49E93', fg: '#111111', head: '#658374', z: '#E4E3E0', tx: '#111111', title: 'کاشی حافظ' },
        'سایر':  { bg: '#A8A297', fg: '#0D0D0D', head: '#656565', z: '#DFDDD8', tx: '#0D0D0D', title: 'سایر شرکت‌ها' }
      };
      const keyOf = i => (i.brand === 'امین' || i.brand === 'حافظ') ? i.brand : 'سایر';
      const list = state.items.filter(i => {
        if (i.archived || (Number(i.stockM2) || 0) <= ITEM_STOCK_ZERO_EPSILON) return false;
        if (brand && keyOf(i) !== brand) return false;
        if (!isNaN(from) && i.stockM2 < from) return false;
        if (!isNaN(to) && i.stockM2 > to) return false;
        return true;
      });
      const totalM2 = list.reduce((s, i) => s + i.stockM2, 0);
      document.getElementById('dailyStats').innerHTML =
        '<div class="stat"><div class="val">' + faNum(list.length, 0) + '</div><div class="lbl">ردیف</div></div>' +
        '<div class="stat"><div class="val">' + faNum(totalM2) + '</div><div class="lbl">متر مربع</div></div>';

      const logos = '<div style="width:64px;flex-shrink:0;text-align:center"><img src="' + LOGO_DATA + '" style="width:64px;height:auto;display:block" alt="امین" /></div>';
      const logos2 = '';
      const reportHeader =
        '<div style="background:#000000;color:#fff;padding:12px 14px;border-radius:10px;margin-bottom:12px;border-bottom:3px solid #7E7E7E;display:flex;align-items:center;justify-content:space-between;gap:8px">' +
          logos +
          '<div style="text-align:center;flex:1">' +
            '<div style="font-size:12px;color:#C5C1BA">انبار کاشی امین میبد</div>' +
            '<div style="font-size:18px;font-weight:700;margin-top:2px">موجودی انبار یزد</div>' +
            '<div style="font-size:11px;margin-top:4px;opacity:0.9">تاریخ تنظیم: ' + faDate(new Date(), true) + '</div>' +
          '</div>' +
          logos2 +
        '</div>';

      let html = '<div style="position:relative">' + watermarkHtml() + '<div style="position:relative;z-index:1">' + reportHeaderHtml() + '<div style="text-align:center;color:#000000;font-weight:700;font-size:18px;margin:10px 0 6px">موجودی انبار یزد</div>';
      const order = ['امین', 'حافظ', 'سایر'].filter(b => list.some(i => keyOf(i) === b));
      order.forEach((b, bi) => {
        const blist = list.filter(i => keyOf(i) === b);
        const bySize = {};
        blist.forEach(i => { const s = i.size || 'نامشخص'; (bySize[s] = bySize[s] || []).push(i); });
        const sizes = sortSizes(Object.keys(bySize));
        const bTotal = blist.reduce((s, i) => s + i.stockM2, 0);
        const brk = pageBreak && bi > 0 ? 'page-break-before:always;' : '';
        const PC = '-webkit-print-color-adjust:exact;print-color-adjust:exact;';
        const cols = DCOLS.filter(c => isOn('dCols', c));
        html += '<div style="' + brk + '">' +
          '<div class="dband" style="background:' + BC[b].bg + ';color:' + BC[b].fg + ';border-radius:8px 8px 0 0;padding:8px 12px;margin-top:10px;display:flex;justify-content:space-between;font-weight:700;' + PC + '"><span>' + BC[b].title + '</span><span>' + faNum(blist.length, 0) + ' قلم · ' + faNum(bTotal) + ' متر</span></div>' +
          '<table style="width:100%;border-collapse:collapse;font-size:11.5px;text-align:center"><thead><tr class="dhead" style="background:' + BC[b].head + ';color:#fff;' + PC + '">' +
          '<th style="padding:6px">ردیف</th>' + cols.map(c => '<th>' + c.t + '</th>').join('') + '</tr></thead><tbody>';
        let n = 0;
        sizes.forEach((size) => {
          const items = alpha ? sortItemsAlpha_(bySize[size]) : bySize[size];
          const sizeSum = items.reduce((s, i) => s + i.stockM2, 0);
          html += '<tr class="dsize" style="background:' + BC[b].z + ';color:' + BC[b].tx + ';font-weight:700;' + PC + '"><td colspan="' + (cols.length + 1) + '" style="text-align:right;padding:6px 8px">سایز ' + esc(size) + ' — جمع: ' + faNum(sizeSum) + ' متر</td></tr>';
          items.forEach(i => {
            n++;
            const cartons = calcCartons(i.stockM2, i.m2PerCarton);
            const min = (state.settings.minStock || {})[i.size] || 0;
            const isLow = min > 0 && i.stockM2 <= min;
            const { pallets, remain } = calcPallets(cartons, i.cartonsPerPallet);
            let packStr = cartonsText_(i);
            if (i.cartonsPerPallet > 0 && pallets > 0) packStr = faNum(pallets, 0) + 'P' + (remain ? ' ' + faNum(remain, 0) + 'K' : '');
            const bd = 'border-bottom:1px solid #E1E5E1;padding:5px;';
            html += '<tr style="' + (isLow ? 'background:#fde2e2;color:#991b1b;font-weight:700;' : '') + PC + '">' +
              '<td style="' + bd + '">' + n + '</td>' +
              cols.map(c => '<td style="' + bd + (c.right ? 'text-align:right;' : '') + (c.bold ? 'font-weight:700' : '') + '">' + c.cell(i, { pack: packStr }) + '</td>').join('') + '</tr>';
          });
        });
        html += '</tbody></table></div></div>';
      });
      if (!list.length) html += '<p style="text-align:center">کالایی پیدا نشد</p>';
      html += '</div></div>';
      const prepWho = state.settings.prepSig ? '<img src="' + state.settings.prepSig + '" style="height:46px;width:auto;vertical-align:middle" />' : '<b>' + esc(state.settings.preparer || '-') + '</b>';
      const prepLine = '<div style="font-size:12px;margin:6px 2px;display:flex;justify-content:space-between;align-items:center"><span>تنظیم‌کننده: ' + prepWho + '</span><span>ساعت: ' + nowTime() + '</span></div>';
      html = (state.settings.prepPos === 'bottom') ? html + prepLine : prepLine + html;
      html += dayNoteHtml();
      html += footLogoHtml();
      document.getElementById('dailyTableWrap').innerHTML = html;
    }

    // ==================== SIGNATURE ====================
    function initSigPad(canvasId) {
      const canvas = document.getElementById(canvasId);
      const ctx = canvas.getContext('2d');
      let drawing = false;
      function resize() {
        const rect = canvas.parentElement.getBoundingClientRect();
        canvas.width = rect.width * 2;
        canvas.height = rect.height * 2;
        ctx.scale(2, 2);
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
      }
      resize();
      function pos(e) {
        const rect = canvas.getBoundingClientRect();
        const t = e.touches ? e.touches[0] : e;
        return { x: t.clientX - rect.left, y: t.clientY - rect.top };
      }
      function start(e) { e.preventDefault(); drawing = true; const p = pos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); }
      function move(e) { if (!drawing) return; e.preventDefault(); const p = pos(e); ctx.lineTo(p.x, p.y); ctx.stroke(); }
      function end() { drawing = false; }
      canvas.addEventListener('pointerdown', start);
      canvas.addEventListener('pointermove', move);
      canvas.addEventListener('pointerup', end);
      canvas.addEventListener('pointerleave', end);
      canvas.addEventListener('touchstart', start, { passive: false });
      canvas.addEventListener('touchmove', move, { passive: false });
      canvas.addEventListener('touchend', end);
      return { canvas, ctx, clear: () => { ctx.clearRect(0, 0, canvas.width, canvas.height); } };
    }

    function openSigModal(id) {
      currentSigWaybillId = id;
      const wb = state.waybills.find(w => w.id === id);
      document.getElementById('sigInfo').textContent = 'حواله #' + (wb?.no || '') + ' — ' + (wb?.customer || '');
      document.getElementById('sigModal').classList.add('show');
      setTimeout(() => {
        if (!sigPads.customer) sigPads.customer = initSigPad('sigCustomer');
        else sigPads.customer.clear();
        if (!sigPads.warehouse) sigPads.warehouse = initSigPad('sigWarehouse');
        else sigPads.warehouse.clear();
        // restore existing
        if (wb?.signatures?.customer) {
          const img = new Image();
          img.onload = () => sigPads.customer.ctx.drawImage(img, 0, 0, sigPads.customer.canvas.width / 2, sigPads.customer.canvas.height / 2);
          img.src = wb.signatures.customer;
        }
        if (wb?.signatures?.warehouse) {
          const img = new Image();
          img.onload = () => sigPads.warehouse.ctx.drawImage(img, 0, 0, sigPads.warehouse.canvas.width / 2, sigPads.warehouse.canvas.height / 2);
          img.src = wb.signatures.warehouse;
        }
      }, 100);
    }

    function closeSigModal() {
      document.getElementById('sigModal').classList.remove('show');
      currentSigWaybillId = null;
    }

    function clearSig(which) {
      if (sigPads[which]) sigPads[which].clear();
    }

    function editWaybillInfo(id) {
      const wb = state.waybills.find(w => w.id === id);
      if (!wb) return;
      const noIn = prompt('شماره حواله:', wb.no || '');
      if (noIn === null) return;
      const newNo = noIn.trim();
      if (!newNo) { toast('شماره حواله نمی‌تواند خالی باشد'); return; }
      const oldNo = String(wb.no || '');
      const renamed = newNo !== oldNo;
      const same = s => String(toEnNum(String(s == null ? '' : s))).trim();
      const renames = [];   // برگشتی‌های وابسته که شمارهٔ آن‌ها از شمارهٔ این حواله ساخته شده (مثلاً 123-R1)
      if (renamed) {
        if (state.waybills.some(w => w !== wb && same(w.no) === same(newNo))) { toast('شماره حواله تکراری است'); return; }
        const oldPrefix = oldNo + '-R', newPrefix = newNo + '-R';
        (state.waybills || []).forEach(r => {
          if (r !== wb && r.kind === 'return' && (r.returnOf === wb.id || r.refWaybillId === wb.id) && String(r.no || '').startsWith(oldPrefix)) {
            renames.push([r, newPrefix + String(r.no).slice(oldPrefix.length)]);
          }
        });
        const moving = new Set(renames.map(x => x[0]));
        if (renames.some(([r, n]) => state.waybills.some(w => w !== wb && !moving.has(w) && same(w.no) === same(n)))) {
          toast('شماره برگشتی‌های این حواله با حوالهٔ دیگری تکراری می‌شود؛ شماره را عوض کنید'); return;
        }
      }
      const customer = prompt('نام مشتری:', wb.customer || '');
      if (customer === null) return;
      const phone = prompt('شماره تماس مشتری:', wb.phone || '');
      if (phone === null) return;
      const city = prompt('شهر مقصد:', wb.city || '');
      if (city === null) return;
      const colleague = prompt('همکار / پخش‌کننده:', wb.colleague || '');
      if (colleague === null) return;
      const driver = prompt('مشخصات راننده و ماشین:', wb.driverInfo || '');
      if (driver === null) return;
      const backup = { no: wb.no, customer: wb.customer, phone: wb.phone, city: wb.city, colleague: wb.colleague, driverInfo: wb.driverInfo };
      const undo = [];
      if (renamed) {
        renames.forEach(([r, n]) => { undo.push(() => { r.no = r.__oldNo; delete r.__oldNo; }); r.__oldNo = r.no; r.no = n; });
        (state.returns || []).forEach(r => { if (String(r.refNo) === oldNo) { undo.push(() => { r.refNo = oldNo; }); r.refNo = newNo; } });
        (state.waybills || []).forEach(r => { if (r !== wb && r.kind === 'return' && String(r.refNo || '') === oldNo) { undo.push(() => { r.refNo = oldNo; }); r.refNo = newNo; } });
        wb.no = newNo;
      }
      wb.customer = customer.trim(); wb.phone = phone.trim(); wb.city = city.trim();
      wb.colleague = colleague.trim(); wb.driverInfo = driver.trim();
      if (!saveState()) {
        undo.forEach(fn => { try { fn(); } catch (e) {} });
        Object.assign(wb, backup);
        renderWaybills(); return false;
      }
      renames.forEach(([r]) => { delete r.__oldNo; });
      renderWaybills(); toast(renamed ? ('شمارهٔ حواله از ' + oldNo + ' به ' + newNo + ' اصلاح شد') : 'مشخصات حواله به‌روز شد');
    }

    function openFullSig(which) {
      const src = document.getElementById(which === 'customer' ? 'sigCustomer' : 'sigWarehouse');
      const ov = document.createElement('div');
      ov.style.cssText = 'position:fixed;inset:0;background:#fff;z-index:100000;display:flex;flex-direction:column;padding:12px;direction:rtl';
      ov.innerHTML = '<div style="font-weight:700;color:#000000;margin-bottom:8px">' + (which === 'customer' ? 'امضای تحویل‌گیرنده (مشتری)' : 'امضای مسئول انبار') + '</div>' +
        '<canvas id="sfCanvas" style="flex:1;width:100%;border:1px dashed #DCD3C2;border-radius:10px;touch-action:none"></canvas>' +
        '<div style="display:flex;gap:8px;margin-top:10px"><button id="sfClear" class="btn btn-outline" style="flex:1">پاک کردن</button><button id="sfOk" class="btn btn-primary" style="flex:1">تأیید امضا</button></div>';
      document.body.appendChild(ov);
      const c = document.getElementById('sfCanvas');
      const r = c.getBoundingClientRect();
      const dpr = 2;
      c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
      const ctx = c.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.strokeStyle = '#000000';
      if (src && src.width > 1) {
        const img = new Image();
        img.onload = () => ctx.drawImage(img, 0, 0, r.width, r.height);
        img.src = src.toDataURL('image/png');
      }
      let drawing = false;
      const pos = e => { const b = c.getBoundingClientRect(); const p = e.touches ? e.touches[0] : e; return [p.clientX - b.left, p.clientY - b.top]; };
      c.addEventListener('pointerdown', e => { drawing = true; const [x, y] = pos(e); ctx.beginPath(); ctx.moveTo(x, y); e.preventDefault(); });
      c.addEventListener('pointermove', e => { if (!drawing) return; const [x, y] = pos(e); ctx.lineTo(x, y); ctx.stroke(); e.preventDefault(); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => c.addEventListener(t, () => drawing = false));
      document.getElementById('sfClear').onclick = () => ctx.clearRect(0, 0, r.width, r.height);
      document.getElementById('sfOk').onclick = () => {
        if (src) {
          const sctx = src.getContext('2d');
          const img = new Image();
          img.onload = () => { sctx.setTransform(1, 0, 0, 1, 0, 0); sctx.clearRect(0, 0, src.width, src.height); sctx.drawImage(img, 0, 0, src.width, src.height); };
          img.src = c.toDataURL('image/png');
        }
        ov.remove();
      };
    }

    function hideWarehouseSig() {
      const b = document.getElementById('sigWhBox');
      if (b) { b.style.display = 'none'; if (b.previousElementSibling) b.previousElementSibling.style.display = 'none'; }
    }
    function saveSignatures() {
      const wb = state.waybills.find(w => w.id === currentSigWaybillId);
      if (!wb) return;
      wb.signatures = wb.signatures || {};
      try {
        wb.signatures.customer = document.getElementById('sigCustomer').toDataURL('image/png');
        wb.signatures.warehouse = document.getElementById('sigWarehouse').toDataURL('image/png');
      } catch (e) { toast('خطا در ذخیره امضا'); return; }
      if (!saveState()) { renderWaybills(); return false; }
      renderWaybills();
      toast('امضاها ذخیره شد');
    }

    function printReceiptFromSig() {
      if (currentSigWaybillId) printReceipt(currentSigWaybillId);
    }

    function sharePDFFromSig() {
      if (currentSigWaybillId) shareWaybillPDF(currentSigWaybillId);
    }

    // ==================== RECEIPT / PDF ====================
    function pad2(n) { return String(n).padStart(2, '0'); }
    function nowTime() {
      const d = new Date();
      const t = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
      return digitsAreLatin_() ? t : toFaDigits_(t);
    }
    function dateTextOf(iso) {
      const d = iso ? new Date(iso + 'T12:00:00') : new Date();
      return d.toLocaleDateString(calLocale(), { year: 'numeric', month: 'long', day: 'numeric' });
    }
    function watermarkHtml() { return '<img class="wm" src="./amin-emblem.png" alt="" aria-hidden="true" style="position:absolute;top:46%;left:50%;width:60%;transform:translate(-50%,-50%);opacity:.05;pointer-events:none;z-index:0" />'; }
    function reportHeaderHtml() {
      return '<div class="lh" style="background:' + '#000000' + ';color:#fff;border-radius:10px;padding:12px 14px;border-bottom:3px solid #7E7E7E;display:flex;align-items:center;justify-content:space-between;gap:8px;-webkit-print-color-adjust:exact;print-color-adjust:exact">' +
        '<div style="width:24%;text-align:center"><img src="' + LOGO_DATA + '" style="height:60px;width:60px;object-fit:contain;display:block;margin:0 auto;background:transparent" /></div>' +
        '<div style="flex:1;text-align:center"><div style="font-size:17px;font-weight:700;color:#989898">' + esc((state.settings.headerMain || 'انبار کاشی امین میبد')) + '</div>' +
          '<div style="font-size:11px;color:#989898;margin-top:4px">' + esc((state.settings.headerSub || 'استان یزد (خالقیه)')) + '</div></div>' +
        '<div style="width:24%;text-align:center;font-size:11px;line-height:1.8;color:' + (state.settings.dailyColor || '#989898') + '"><div>تاریخ: ' + esc(state.settings.dailyDate || dateTextOf(null)) + '</div><div>ساعت: ' + esc(state.settings.dailyTime || nowTime()) + '</div></div>' +
      '</div>';
    }
    function receiptHeaderHtml(title, dateIso, dateLabel, timeStr, showDT, paperWhite) {
      const t = timeStr || nowTime();
      // v5.18.43: رسید حواله خروجی همیشه کاغذ سفید با متن مشکی است، در هر دو تم؛
      // سربرگ تیره فقط برای گزارش‌های دیگر (موجودی/روزانه) می‌ماند.
      const ink = paperWhite ? '#000000' : '#989898';
      const right = showDT === false ? '<div style="width:26%"></div>' :
        '<div style="width:26%;text-align:center;font-size:11px;line-height:1.8;color:' + ink + '"><div>' + dateLabel + ': ' + dateTextOf(dateIso) + '</div><div>ساعت: ' + t + '</div></div>';
      return '<div class="lh" style="background:' + (paperWhite ? '#ffffff' : '#000000') + ';color:' + ink + ';border-radius:10px;padding:12px 14px;border:1px solid #000000;border-bottom:3px solid #000000;display:flex;align-items:center;justify-content:space-between;gap:8px;-webkit-print-color-adjust:exact;print-color-adjust:exact">' +
        '<div style="width:26%;text-align:center"><img src="' + LOGO_DATA + '" style="height:58px;width:58px;object-fit:contain;display:block;margin:0 auto;background:transparent" /></div>' +
        '<div style="flex:1;text-align:center"><div style="font-size:19px;font-weight:700;color:' + ink + '">' + title + '</div>' +
          '<div style="font-size:11px;color:' + ink + ';letter-spacing:1px;margin-top:3px">' + esc(state.settings.letterSub || 'Yazd Warehouse') + '</div></div>' +
        right +
      '</div>';
    }
    function sigBlock(label, src, name) {
      return '<div style="flex:1;text-align:center;color:#000000"><div style="font-weight:700;font-size:12px;color:#000000">' + label + '</div>' +
        (name ? '<div style="font-size:11px;color:#000000;margin-top:2px">' + esc(name) + '</div>' : '') +
        '<div style="height:60px;display:flex;align-items:center;justify-content:center;background:#ffffff">' + (src ? '<img src="' + src + '" style="max-height:60px;max-width:100%;background:#ffffff;filter:none' + (window.sigJitterStyle_ ? window.sigJitterStyle_() : '') + '" />' : '') + '</div>' +
        '<div style="border-top:1px solid #000000;margin-top:4px;padding-top:3px;font-size:10px;color:#000000">امضا و تاریخ</div></div>';
    }
    // ===== v2.6: بارگیری‌ها (هر ماشین با راننده، پلاک، اقلام و امضای خودش) در برگه‌ی چاپی و PDF =====
    function tripsPrintHtml_(wb) {
      const trips = wb.trips || [];
      if (!trips.length) return '';
      const td = 'border:1px solid #E1E5E1;padding:4px;text-align:center;font-size:11px';
      const rows = trips.map((t, i) => {
        const items = (t.lines || []).map(l => {
          const it = (state.items || []).find(x => x.id === l.itemId) || {};
          return esc(it.name || '') + ' (' + esc(it.size || '') + ') × ' + fmtC(l.cartons) + ' کارتن';
        }).join('<br>');
        const total = (t.lines || []).reduce((s, l) => s + (Number(l.cartons) || 0), 0);
        return '<tr><td style="' + td + '">' + faNum(i + 1, 0) + '</td>' +
          '<td style="' + td + '">' + esc(t.date || '') + ' ' + esc(t.time || '') + '</td>' +
          '<td style="' + td + '">' + esc(t.driver || '—') + '<br><span style="font-size:10px">' + esc(t.phone || '') + '</span></td>' +
          '<td style="' + td + '">' + esc(t.vehicle || '—') + '</td>' +
          '<td style="' + td + ';text-align:right">' + items + '</td>' +
          '<td style="' + td + '">' + faNum(total, 0) + '</td>' +
          '<td style="' + td + ';background:#ffffff">' + (t.sig ? '<img src="' + t.sig + '" style="height:44px;max-width:120px;background:#ffffff;filter:none">' + (t.driver ? '<div style="font-size:9px;color:#000000;margin-top:1px">' + esc(t.driver) + '</div>' : '') : '—') + '</td></tr>';
      }).join('');
      const totalCartons = (wb.items || []).reduce((s, l) => s + (Number(l.cartons) || 0), 0);
      const loaded = (wb.items || []).reduce((s, l) => s + (Number(l.loaded) || 0), 0);
      const th = 'border:1px solid #000000;padding:5px;background:#ffffff;color:#000000;font-size:11px';
        return '<div style="margin-top:12px"><div style="font-weight:700;font-size:12px;margin-bottom:4px">بارگیری‌ها: ' + faNum(trips.length, 0) + ' ماشین · بارگیری‌شده ' + fmtC(loaded) + ' از ' + fmtC(totalCartons) + ' کارتن</div>' +
        '<table style="width:100%;border-collapse:collapse"><thead><tr><th style="' + th + '">ردیف</th><th style="' + th + '">تاریخ و ساعت</th><th style="' + th + '">راننده</th><th style="' + th + '">ماشین / پلاک</th><th style="' + th + '">اقلام بارگیری‌شده</th><th style="' + th + '">کارتن</th><th style="' + th + '">امضا</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
    }

    function buildReceiptHtml(wb, isLoading = false) {
      let c = 0, m = 0, kg = 0, vsum = 0;
      const cols = RCOLS.filter(col => isOn('rCols', col));
      const td = 'border:1px solid #E1E5E1;padding:5px;text-align:center';
      const rows = (wb.items || []).map((l, ri) => {
        const it = state.items.find(i => i.id === l.itemId) || {};
        const m2 = recordedWaybillM2_(l, it);
        const w = l.cartons * (it.weightPerCarton || 0);
        const lv = (Number(l.value) > 0) ? Number(l.value) : m2 * (it.valuePerM2 || 0);
        const remain = l.cartons - (l.loaded || 0);
        c += l.cartons; m += m2; kg += w; vsum += lv;
        const ctx = { cartons: l.cartons, m2, w, lv };
        return '<tr' + (ri % 2 ? ' style="background:#FAFBF9"' : '') + '>' + cols.map(col => '<td style="' + td + (col.right ? ';text-align:right' : '') + '">' + col.cell(it, ctx) + '</td>').join('') +
          (isLoading ? '<td style="' + td + '">' + fmtC(remain) + '</td><td style="' + td + '">' + fmtC(l.loaded || 0) + '</td>' : '') + '</tr>';
      }).join('');
      const th = 'border:1px solid #000000;padding:6px;background:#ffffff;color:#000000';
      const foot = cols.map(col => {
        if (col.k === 'cartons') return fmtC(c);
        if (col.k === 'm2') return faNum(m);
        if (col.k === 'wt') return faNum(kg);
        if (col.k === 'val') return faNum(vsum);
        return '';
      });
      const title = isLoading ? 'رسید بارگیری مانده' : 'حواله خروجی';
      const firstCol = cols.findIndex(col => ['cartons','m2','wt','val'].includes(col.k));
      const labelSpan = Math.max(1, firstCol === -1 ? cols.length : firstCol);
      const signedTrip = (wb.trips || []).filter(t => t && t.sig).slice(-1)[0] || null;
      const driverSig = (wb.signatures && wb.signatures.driver) || (signedTrip && signedTrip.sig) || '';
      const driverSigName = (signedTrip && signedTrip.driver) || wb.driverName || '';
      return '<div class="wb-paper wb-paper-out" style="font-family:Vazirmatn,Tahoma,sans-serif;direction:rtl;background:#ffffff;color:#000000;padding:10px;position:relative">' +
        watermarkHtml() +
        '<div style="position:relative;z-index:1">' +
        receiptHeaderHtml(title, wb.date, 'تاریخ حواله', wb.time, false, true) +
        historicalM2Notice_(wb.items) +
        '<div style="display:flex;justify-content:space-between;margin:10px 2px;font-size:13px"><span>شماره حواله: <b>' + esc(wb.no) + '</b></span><span>تاریخ حواله: <b>' + dateTextOf(wb.date) + '</b>' + (wb.time ? ' · ساعت: <b>' + esc(wb.time) + '</b>' : '') + '</span></div>' +
        '<div style="display:flex;justify-content:space-between;gap:8px;font-size:12px;margin:0 2px 8px;border:1px solid #000000;border-radius:8px;padding:7px 9px;background:#ffffff;color:#000000"><span>مشتری: <b>' + esc(wb.customer || '') + '</b> · تماس: ' + esc(wb.phone || wb.customerTel || '-') + ' · شهر مقصد: ' + esc(wb.city || '-') + (wb.colleague ? ' · همکار: ' + esc(wb.colleague) : '') + '</span><span>تاریخ ثبت: <b>' + dateTextOf(todayISO()) + '</b> · ساعت: <b>' + nowTime() + '</b></span></div>' +
        '<table style="width:100%;border-collapse:collapse;font-size:11.5px"><thead><tr>' +
          cols.map(col => '<th style="' + th + '">' + col.t + '</th>').join('') +
          (isLoading ? '<th style="' + th + '">مانده</th><th style="' + th + '">بارگیری</th>' : '') +
          '</tr></thead><tbody>' + rows + '</tbody>' +
          '<tfoot><tr style="font-weight:700;background:#EEF1EE"><td colspan="' + labelSpan + '" style="border:1px solid #E1E5E1;padding:5px;text-align:center">جمع</td>' +
          cols.slice(labelSpan).map((col, idx) => '<td style="border:1px solid #E1E5E1;padding:5px;text-align:center">' + foot[labelSpan + idx] + '</td>').join('') +
          (isLoading ? '<td colspan="2"></td>' : '') + '</tr></tfoot></table>' +
        '<div style="margin-top:10px;font-size:12px">راننده: <b>' + esc(wb.driverName || '-') + '</b> · تلفن: ' + esc(wb.driverPhone || '-') + ' · ماشین: ' + esc(wb.driverInfo || '-').replace(/\n/g, ' · ') + '</div>' +
        tripsPrintHtml_(wb) +
        '<div style="display:flex;gap:14px;margin-top:22px">' +
          sigBlock('مسئول انبار', (wb.signatures && wb.signatures.warehouse) || state.settings.stockSig || '', state.settings.manager || '') +
          sigBlock('امضای راننده / تحویل‌گیرنده', driverSig, driverSigName) +
          sigBlock('تحویل‌گیرنده (مشتری)', (wb.signatures && wb.signatures.customer) || wb.signCustomer || state.settings.custSig || '') +
        '</div>' +
        (state.settings.receiptFooter ? '<div style="margin-top:10px;padding:8px 10px;border:1px solid #000000;border-radius:8px;background:#ffffff;color:#000000;font-size:12px;white-space:pre-line">' + esc(state.settings.receiptFooter) + '</div>' : '') +
        '<div style="margin-top:14px;font-size:12px;color:#222;text-align:center;font-weight:600">آدرس انبار: ' + esc(state.settings.address || '-') + (state.settings.phone ? ' · تلفن مسئول انبار: ' + esc(state.settings.phone) : '') + '</div>' +
        footLogoHtml() + '</div></div>';
    }
    function buildIncomingHtml(rec) {
      let c = 0, m = 0;
      const gradeVisible = showOpt('rGrade');
      const labelSpan = gradeVisible ? 4 : 3;
      const rows = (rec.items || []).map(l => {
        const it = state.items.find(i => i.id === l.itemId) || {};
        const m2 = l.m2 || (l.cartons * (it.m2PerCarton || 0));
        c += l.cartons; m += m2;
        const td = 'border:1px solid #E1E5E1;padding:5px;text-align:center';
        return '<tr><td style="' + td + '">' + esc(l.code || it.code || '') + '</td><td style="' + td + ';text-align:right">' + esc(l.name || it.name || '') + '</td>' +
          '<td style="' + td + '">' + esc(l.size || it.size || '') + '</td>' + (gradeVisible ? '<td style="' + td + '">' + esc(gradeShow(it.grade)) + '</td>' : '') + '' +
          '<td style="' + td + '">' + fmtC(l.cartons) + '</td><td style="' + td + '">' + faNum(m2) + '</td></tr>';
      }).join('');
      const th = 'border:1px solid #000000;padding:6px;background:#151515;color:#fff';
      return '<div class="wb-paper" style="font-family:Vazirmatn,Tahoma,sans-serif;direction:rtl;background:#fff;color:#000000;padding:10px;position:relative">' +
        watermarkHtml() +
        '<div style="position:relative;z-index:1">' +
        receiptHeaderHtml('حواله ورودی', rec.date, 'تاریخ حواله', rec.time, false) +
        '<div style="display:flex;justify-content:space-between;margin:10px 2px;font-size:13px"><span>شماره حواله: <b>' + esc(rec.no || '-') + '</b></span><span>تاریخ حواله: <b>' + dateTextOf(rec.date) + '</b></span></div>' +
        '<div style="font-size:12px;margin:0 2px 8px">شرکت / تأمین‌کننده: <b>' + esc(rec.supplier || '-') + '</b></div>' +
        '<table style="width:100%;border-collapse:collapse;font-size:11.5px"><thead><tr>' +
          '<th style="' + th + '">کد</th><th style="' + th + '">نام طرح</th><th style="' + th + '">سایز</th>' + (showOpt('rGrade') ? '<th style="' + th + '">گرید</th>' : '') + '<th style="' + th + '">کارتن</th><th style="' + th + '">متراژ</th>' +
          '</tr></thead><tbody>' + rows + '</tbody>' +
          '<tfoot><tr style="font-weight:700"><td colspan="' + labelSpan + '" style="border:1px solid #E1E5E1;padding:5px;text-align:center">جمع</td><td style="border:1px solid #E1E5E1;padding:5px;text-align:center">' + fmtC(c) + '</td><td style="border:1px solid #E1E5E1;padding:5px;text-align:center">' + faNum(m) + '</td></tr></tfoot></table>' +
        '<div style="margin-top:10px;font-size:12px">راننده و ماشین: ' + esc(rec.driver || '-') + '</div>' +
        (rec.notes ? '<div style="margin-top:4px;font-size:12px">توضیح: ' + esc(rec.notes) + '</div>' : '') +
        '<div style="display:flex;gap:20px;margin-top:22px">' +
          sigBlock('مسئول انبار', state.settings.stockSig || '', state.settings.manager || '') +
          sigBlock('تحویل‌دهنده (شرکت)', '') +
        '</div>' +
        '</div></div>';
    }


    // ===== اشتراک رسید به‌صورت تصویر (canvas → PNG → Web Share / دانلود) =====
    function wbImgCellText_(k, it, c) {
      switch (k) {
        case 'code': return String(it.code || '');
        case 'name': return String(it.name || '');
        case 'size': return String(it.size || '');
        case 'grade': return String(gradeShow(it.grade) || '');
        case 'loc': return String(it.location || '');
        case 'cartons': return fmtC(c.cartons);
        case 'm2': return faNum(c.m2);
        case 'wt': return faNum(c.w);
        case 'val': return faNum(c.lv);
        case 'cpp': return faNum(it.cartonsPerPallet || 0, 0);
        case 'm2c': return faNum(it.m2PerCarton || 0);
        default: return '';
      }
    }
    function shareWaybillImage(id) {
      const wb = state.waybills.find(w => w.id === id);
      if (!wb) { toast('حواله پیدا نشد'); return; }
      try {
        const W = 820, PAD = 40;
        const cols = RCOLS.filter(col => isOn('rCols', col));
        const rows = (wb.items || []).map(l => {
          const it = state.items.find(i => i.id === l.itemId) || {};
          const m2 = recordedWaybillM2_(l, it);
          const w = (Number(l.cartons) || 0) * (it.weightPerCarton || 0);
          const lv = (Number(l.value) > 0) ? Number(l.value) : m2 * (it.valuePerM2 || 0);
          return { it, c: { cartons: Number(l.cartons) || 0, m2, w, lv } };
        });
        const cv = document.createElement('canvas');
        cv.width = W; cv.height = 700 + rows.length * 40 + 320;
        const g = cv.getContext('2d');
        if (!g) { toast('ساخت تصویر در این مرورگر ممکن نیست'); return; }
        g.direction = 'rtl';
        g.textBaseline = 'middle';
        const setFont = (sz, bold) => { g.font = (bold ? '700 ' : '400 ') + sz + 'px Vazirmatn, Tahoma, sans-serif'; };
        const ellip = (txt, maxW) => {
          txt = String(txt == null ? '' : txt);
          if (g.measureText(txt).width <= maxW) return txt;
          while (txt.length > 1 && g.measureText(txt + '…').width > maxW) txt = txt.slice(0, -1);
          return txt + '…';
        };
        const line = (x1, y1, x2, y2) => { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
        // کاغذ سفید
        g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, W, cv.height);
        // سربرگ سفید با متن مشکی، مثل رسید چاپی در هر دو تم
        let y = PAD;
        g.fillStyle = '#FFFFFF'; g.fillRect(PAD, y, W - PAD * 2, 100);
        g.strokeStyle = '#000000'; g.lineWidth = 2; g.strokeRect(PAD, y, W - PAD * 2, 100);
        try {
          if (__wbLogoImg && __wbLogoImg.complete && __wbLogoImg.naturalWidth > 0) {
            g.drawImage(__wbLogoImg, W - PAD - 74, y + 21, 58, 58);
          }
        } catch (e) {}
        g.fillStyle = '#000000'; setFont(24, true); g.textAlign = 'center';
        g.fillText('انبار کاشی امین میبد', (W - 80) / 2, y + 40);
        g.fillStyle = '#000000'; setFont(12, false);
        g.fillText(ellip(state.settings.letterSub || 'Yazd Warehouse', W - PAD * 2 - 160), (W - 80) / 2, y + 72);
        y += 100 + 22;
        // عنوان سند
        g.fillStyle = '#111111'; setFont(19, true); g.textAlign = 'center';
        g.fillText(wb.kind === 'return' ? 'رسید حواله برگشتی' : 'رسید حواله خروجی', W / 2, y + 12);
        y += 44;
        // مشخصات حواله
        setFont(14, false); g.fillStyle = '#111111';
        g.textAlign = 'right';
        g.fillText('شماره حواله: ' + String(wb.no || ''), W - PAD, y);
        g.textAlign = 'left';
        g.fillText('تاریخ: ' + dateTextOf(wb.date) + (wb.time ? ' · ساعت ' + String(wb.time) : ''), PAD, y);
        y += 32;
        g.textAlign = 'right';
        g.fillText('مشتری: ' + ellip(wb.customer || '-', 300) + (wb.city ? ' · ' + String(wb.city) : ''), W - PAD, y);
        g.textAlign = 'left';
        g.fillText('تنظیم: ' + ellip(wb.preparer || state.settings.preparer || '-', 220), PAD, y);
        y += 38;
        // جدول اقلام — ستون‌ها از راست به چپ
        const units = cols.map(col => col.k === 'name' ? 2.2 : 1);
        const uSum = units.reduce((a, b) => a + b, 0) || 1;
        const innerW = W - PAD * 2;
        const colW = units.map(u => innerW * u / uSum);
        const colX = [];
        { let xr = W - PAD; for (let i = 0; i < cols.length; i++) { colX.push(xr - colW[i] / 2); xr -= colW[i]; } }
        g.fillStyle = '#FFFFFF'; g.fillRect(PAD, y, innerW, 40);
        g.strokeStyle = '#000000'; g.lineWidth = 1.5; g.strokeRect(PAD, y, innerW, 40);
        g.fillStyle = '#000000'; setFont(13.5, true); g.textAlign = 'center';
        cols.forEach((col, i) => g.fillText(ellip(col.t, colW[i] - 8), colX[i], y + 21));
        y += 40;
        let cSum = 0, mSum = 0, wSum = 0, vSum = 0;
        rows.forEach((r, ri) => {
          cSum += r.c.cartons; mSum += r.c.m2; wSum += r.c.w; vSum += r.c.lv;
          if (ri % 2) { g.fillStyle = '#FFFFFF'; g.fillRect(PAD, y, innerW, 37); }
          g.fillStyle = '#111111'; setFont(13.5, false); g.textAlign = 'center';
          cols.forEach((col, i) => g.fillText(ellip(wbImgCellText_(col.k, r.it, r.c), colW[i] - 8), colX[i], y + 19));
          g.strokeStyle = '#E1E5E1'; g.lineWidth = 1;
          line(PAD, y + 37, W - PAD, y + 37);
          y += 37;
        });
        // ردیف جمع
        g.fillStyle = '#FFFFFF'; g.fillRect(PAD, y, innerW, 40); g.strokeStyle = '#000000'; g.strokeRect(PAD, y, innerW, 40);
        g.fillStyle = '#111111'; setFont(14, true); g.textAlign = 'center';
        const footTxt = { cartons: fmtC(cSum), m2: faNum(mSum), wt: faNum(wSum), val: faNum(vSum) };
        let labelDrawn = false;
        cols.forEach((col, i) => {
          if (footTxt[col.k] !== undefined) { g.fillText(footTxt[col.k], colX[i], y + 21); }
          else if (!labelDrawn && col.k !== 'name') { g.fillText('جمع', colX[i], y + 21); labelDrawn = true; }
        });
        if (!labelDrawn) { g.textAlign = 'right'; g.fillText('جمع', W - PAD - 8, y + 21); }
        y += 40 + 18;
        // راننده و توضیحات
        setFont(13, false); g.fillStyle = '#111111';
        if (wb.driverName || wb.driver || wb.driverPhone || wb.phone) {
          g.textAlign = 'right';
          g.fillText('راننده: ' + ellip(wb.driverName || wb.driver || '-', 200) + ((wb.driverPhone || wb.phone) ? ' · تلفن: ' + String(wb.driverPhone || wb.phone) : ''), W - PAD, y);
          g.textAlign = 'left';
          g.fillText('ماشین: ' + ellip(wb.driverMachine || wb.machine || '-', 170), PAD, y);
          y += 30;
        }
        if (wb.notes) { g.textAlign = 'right'; g.fillStyle = '#444444'; g.fillText('توضیح: ' + ellip(wb.notes, innerW), W - PAD, y); y += 28; }
        // بلوک امضا: مسئول انبار، راننده و مشتری — با خود تصویر امضاها روی کاغذ سفید
        y += 24;
        const signedTripImg = (wb.trips || []).filter(t => t && t.sig).slice(-1)[0] || null;
        const sigCols = [
          { label: 'مسئول انبار', name: state.settings.manager || '', src: (wb.signatures && wb.signatures.warehouse) || state.settings.stockSig || '', x: W * 0.80 },
          { label: 'امضای راننده / تحویل‌گیرنده', name: (signedTripImg && signedTripImg.driver) || wb.driverName || '', src: (wb.signatures && wb.signatures.driver) || (signedTripImg && signedTripImg.sig) || '', x: W * 0.50 },
          { label: 'تحویل‌گیرنده (مشتری)', name: wb.customer || '', src: (wb.signatures && wb.signatures.customer) || wb.signCustomer || state.settings.custSig || '', x: W * 0.20 }
        ];
        g.fillStyle = '#000000'; setFont(12.5, true); g.textAlign = 'center';
        sigCols.forEach(c => g.fillText(ellip(c.label, 210), c.x, y));
        setFont(11, false); g.fillStyle = '#000000';
        sigCols.forEach(c => { if (c.name) g.fillText(ellip(c.name, 200), c.x, y + 22); });
        const sigImgY = y + 34;
        y += 34 + 66;
        g.strokeStyle = '#000000'; g.lineWidth = 1;
        sigCols.forEach(c => line(c.x - 95, y, c.x + 95, y));
        setFont(10, false); g.fillStyle = '#000000';
        sigCols.forEach(c => g.fillText('امضا و تاریخ', c.x, y + 16));
        y += 44;
        const drawSigImages = () => Promise.all(sigCols.map(c => new Promise(resolve => {
          if (!c.src) { resolve(); return; }
          const im = new Image();
          const done = () => resolve();
          im.onload = () => {
            try {
              const maxW = 190, maxH = 62;
              const k = Math.min(maxW / (im.naturalWidth || maxW), maxH / (im.naturalHeight || maxH), 1);
              const w2 = (im.naturalWidth || maxW) * k, h2 = (im.naturalHeight || maxH) * k;
              g.fillStyle = '#FFFFFF'; g.fillRect(c.x - maxW / 2, sigImgY, maxW, maxH);
              g.drawImage(im, c.x - w2 / 2, sigImgY + (maxH - h2) / 2, w2, h2);
            } catch (e) {}
            done();
          };
          im.onerror = done;
          setTimeout(done, 1200);
          im.src = c.src;
        })));
        // پاورقی
        g.fillStyle = '#000000'; setFont(10.5, false); g.textAlign = 'center';
        g.fillText('ساخته‌شده در انبار امین · ' + dateTextOf(todayISO()) + ' · نسخه ' + APP_VERSION, W / 2, y);
        y += PAD;
        // برش به اندازهٔ نهایی
        const out = document.createElement('canvas');
        out.width = W; out.height = Math.max(400, Math.ceil(y));
        const og = out.getContext('2d');
        og.fillStyle = '#FFFFFF'; og.fillRect(0, 0, out.width, out.height);
        og.drawImage(cv, 0, 0);
        const fname = 'reside-' + String(wb.no || 'amin').replace(/[^\w\d-]+/g, '_') + '.png';
        const fallbackSave = (href, isUrl) => {
          try {
            const a = document.createElement('a');
            a.href = isUrl ? href : URL.createObjectURL(href);
            a.download = fname;
            document.body.appendChild(a); a.click(); a.remove();
            if (!isUrl) setTimeout(() => { try { URL.revokeObjectURL(a.href); } catch (e) {} }, 4000);
            toast('تصویر رسید ذخیره شد');
          } catch (e) { toast('ذخیرهٔ تصویر ممکن نشد'); }
        };
        const deliver = (blob, isUrl) => {
          let file = null;
          try { if (!isUrl && window.File) file = new File([blob], fname, { type: 'image/png' }); } catch (e) {}
          try {
            if (file && navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
              navigator.share({ files: [file], title: 'رسید حواله ' + String(wb.no || '') }).then(() => {}, (e) => { if (!e || e.name !== 'AbortError') fallbackSave(blob, isUrl); });
              return;
            }
          } catch (e) {}
          fallbackSave(blob, isUrl);
        };
        const finishExport = () => {
          // امضاها روی بوم اصلی کشیده شده‌اند؛ برش نهایی دوباره ساخته می‌شود
          og.fillStyle = '#FFFFFF'; og.fillRect(0, 0, out.width, out.height);
          og.drawImage(cv, 0, 0);
          try {
            if (out.toBlob) out.toBlob(b => { if (b) deliver(b, false); else deliver(out.toDataURL('image/png'), true); }, 'image/png');
            else deliver(out.toDataURL('image/png'), true);
          } catch (e) {
            try { deliver(out.toDataURL('image/png'), true); } catch (e2) { toast('ساخت تصویر ممکن نشد'); }
          }
        };
        drawSigImages().then(finishExport, finishExport);
      } catch (e) { toast('ساخت تصویر رسید ممکن نشد'); }
    }
    window.shareWaybillImage = shareWaybillImage;

    // ==================== گزارش ماهانه (شمسی) ====================
    const PERSIAN_MONTHS = ['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
    function jalaliYM(iso) {
      const raw = String(iso || '').trim();
      const d = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(raw + 'T12:00:00Z') : new Date(raw);
      if (!Number.isFinite(d.getTime())) return { y: 0, m: 0 };
      const p = new Intl.DateTimeFormat('en-u-ca-persian', { year: 'numeric', month: 'numeric', timeZone: 'UTC' }).formatToParts(d);
      return { y: Number(p.find(x => x.type === 'year').value), m: Number(p.find(x => x.type === 'month').value) };
    }
    function monthlyMonths_() {
      const set = {};
      const add = iso => { if (!iso) return; const k = jalaliYM(iso); if (k.y > 0 && k.m >= 1 && k.m <= 12) set[k.y + '-' + k.m] = k; };
      (state.waybills || []).forEach(w => add(w && w.date));
      (state.incomings || []).forEach(x => add(x && x.date));
      (state.returns || []).forEach(r => add(r && r.date));
      const now = jalaliYM(todayISO());
      if (now.y > 0) set[now.y + '-' + now.m] = now;
      return Object.values(set).sort((a, b) => (b.y - a.y) || (b.m - a.m));
    }
    function monthlySelectHtml_() {
      return '<select id="mrMonth" class="full" style="width:100%">' + monthlyMonths_().map(k =>
        '<option value="' + k.y + '-' + k.m + '">' + PERSIAN_MONTHS[k.m - 1] + ' ' + faNum(k.y, 0) + '</option>').join('') + '</select>';
    }
    function monthlyPick_() {
      const v = (document.getElementById('mrMonth') || {}).value || '';
      const [y, m] = v.split('-').map(Number);
      return { y: y, m: m };
    }
    function itemOf_(id) { return (state.items || []).find(i => i.id === id) || null; }
    function monthlyOutgoing_(y, m) {
      let missingHistorical = false;
      const rows = {}; let cartons = 0, m2 = 0, value = 0, bills = 0, ret = 0, retM2 = 0, brk = 0, brkM2 = 0;
      const custs = {};
      (state.waybills || []).forEach(w => {
        const k = jalaliYM(w.date); if (k.y !== y || k.m !== m) return;
        if ((w.items || []).some(historicalM2Missing_)) missingHistorical = true;
        if (w.kind === 'return') { (w.items || []).forEach(l => { const it = itemOf_(l.itemId) || {}; ret += Number(l.cartons) || 0; retM2 += recordedWaybillM2_(l, it); }); return; }
        const isBrk = w.kind === 'breakage';
        bills++;
        (w.items || []).forEach(l => {
          const it = itemOf_(l.itemId) || {};
          const c = Number(l.cartons) || 0, mm = recordedWaybillM2_(l, it), v = (Number(l.value) > 0 ? Number(l.value) : mm * (Number(it.valuePerM2) || 0));
          if (isBrk) { brk += c; brkM2 += mm; return; }
          const key = (it.name || l.name || '—') + '|' + (it.size || l.size || '') + '|' + (it.grade || '');
          rows[key] = rows[key] || { name: it.name || l.name || '—', size: it.size || l.size || '', grade: it.grade || '', c: 0, m2: 0 };
          rows[key].c += c; rows[key].m2 += mm;
          cartons += c; m2 += mm; value += v;
        });
        if (!isBrk) { const cn = w.customer || '—'; custs[cn] = (custs[cn] || 0) + (w.items || []).reduce((s, l) => { const it = itemOf_(l.itemId) || {}; return s + recordedWaybillM2_(l, it); }, 0); }
      });
      const billReturnIds = new Set((state.waybills || []).filter(w => w.kind === 'return').map(w => w.id));
      (state.returns || []).forEach(r => {
        if (!r.date || billReturnIds.has(r.id)) return;
        const k = jalaliYM(r.date); if (k.y !== y || k.m !== m) return;
        const it = itemOf_(r.itemId) || {};
        if (!(Number(r.m2) > 0)) missingHistorical = true;
        ret += Number(r.cartons) || 0;
        retM2 += Number(r.m2) > 0 ? Number(r.m2) : (Number(r.cartons) || 0) * (Number(it.m2PerCarton) || 0);
      });
      const list = Object.values(rows).sort((a, b) => b.m2 - a.m2);
      const topCust = Object.keys(custs).sort((a, b) => custs[b] - custs[a]).slice(0, 3);
      return { missingHistorical, list, cartons, m2, value, bills, ret, retM2, brk, brkM2, topCust, customers: Object.keys(custs).length };
    }
    function monthlyIncoming_(y, m) {
      const rows = {}; let cartons = 0, m2 = 0, count = 0; const sup = {};
      (state.incomings || []).forEach(x => {
        const k = jalaliYM(x.date); if (k.y !== y || k.m !== m) return;
        count++;
        if (x.supplier) sup[x.supplier] = (sup[x.supplier] || 0) + 1;
        (x.items || []).forEach(l => {
          const c = Number(l.cartons) || 0, mm = Number(l.m2) || 0;
          const key = (l.name || '—') + '|' + (l.size || '') + '|' + (l.grade || '');
          rows[key] = rows[key] || { name: l.name || '—', size: l.size || '', grade: l.grade || '', c: 0, m2: 0 };
          rows[key].c += c; rows[key].m2 += mm; cartons += c; m2 += mm;
        });
      });
      return { list: Object.values(rows).sort((a, b) => b.m2 - a.m2), cartons, m2, count, suppliers: Object.keys(sup) };
    }
    function monthlyHtml_(kind) {
      const p = monthlyPick_(); if (!p.y || !p.m) return '<div class="muted">ماه را انتخاب کنید</div>';
      const title = (kind === 'out' ? 'گزارش خروجی (فروش)' : 'گزارش ورودی (خرید از شرکت)') + ' — ' + PERSIAN_MONTHS[p.m - 1] + ' ' + faNum(p.y, 0);
      const th = 'border:1px solid #000000;padding:6px;background:#151515;color:#fff';
      const td = 'border:1px solid #E1E5E1;padding:5px;text-align:center';
      let body, summary, extra = '';
      if (kind === 'out') {
        const o = monthlyOutgoing_(p.y, p.m);
        if (o.missingHistorical) extra += '<div style="color:var(--ds-warn);background:var(--ds-warn-soft);padding:7px">هشدار: متراژ برخی اسناد قدیمی با نرخ فعلی محاسبه شده؛ با سند اصلی تطبیق دهید.</div>';
        body = o.list.map(r => '<tr><td style="' + td + ';text-align:right">' + esc(r.name) + ' <span style="color:#888;font-size:10px">' + esc(r.size) + (r.grade ? ' · ' + esc(gradeShow(r.grade)) : '') + '</span></td><td style="' + td + '">' + fmtC(Math.round(r.c)) + '</td><td style="' + td + '">' + faNum(r.m2, 2) + '</td></tr>').join('');
        summary = 'حواله‌ها: ' + faNum(o.bills, 0) + ' · جمع کارتن: ' + fmtC(o.cartons) + ' · جمع متراژ: ' + faNum(o.m2, 2) + ' · ارزش: ' + faNum(Math.round(o.value)) + ' · مشتری: ' + faNum(o.customers, 0);
        if (o.list.length) extra += '<div style="margin-top:8px"><b>پرفروش‌ترین طرح‌ها:</b> ' + o.list.slice(0, 3).map(r => esc(r.name) + ' (' + faNum(r.m2, 2) + ' متر)').join('، ') + '</div>';
        if (o.topCust.length) extra += '<div><b>بیشترین خرید از مشتریان:</b> ' + o.topCust.map(c => esc(c)).join('، ') + '</div>';
        if (o.ret || o.brk) extra += '<div><b>برگشتی:</b> ' + fmtC(o.ret) + ' کارتن (' + faNum(o.retM2, 2) + ' متر) · <b>شکستگی:</b> ' + fmtC(o.brk) + ' کارتن (' + faNum(o.brkM2, 2) + ' متر)</div>';
        if (!o.list.length) body = '<tr><td colspan="3" style="' + td + '">در این ماه خروجی ثبت نشده است</td></tr>';
        const net = o.m2 - o.retM2;
        extra += '<div style="margin-top:6px"><b>خالص خروج (بعد از برگشتی):</b> ' + faNum(net, 2) + ' متر</div>';
        return '<div style="font-weight:700;margin:6px 0">' + title + '</div><div style="font-size:12px;margin-bottom:6px">' + summary + '</div>' +
          '<table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr><th style="' + th + '">اسم طرح</th><th style="' + th + '">کارتن</th><th style="' + th + '">متراژ خروج</th></tr></thead><tbody>' + body + '</tbody></table>' + extra;
      }
      const inc = monthlyIncoming_(p.y, p.m);
      body = inc.list.map(r => '<tr><td style="' + td + ';text-align:right">' + esc(r.name) + ' <span style="color:#888;font-size:10px">' + esc(r.size) + (r.grade ? ' · ' + esc(gradeShow(r.grade)) : '') + '</span></td><td style="' + td + '">' + fmtC(Math.round(r.c)) + '</td><td style="' + td + '">' + faNum(r.m2, 2) + '</td></tr>').join('');
      if (!inc.list.length) body = '<tr><td colspan="3" style="' + td + '">در این ماه ورودی ثبت نشده است</td></tr>';
      summary = 'رسیدهای ورودی: ' + faNum(inc.count, 0) + ' · جمع کارتن: ' + fmtC(inc.cartons) + ' · جمع متراژ: ' + faNum(inc.m2, 2);
      if (inc.suppliers.length) extra = '<div><b>شرکت‌ها:</b> ' + inc.suppliers.map(s => esc(s)).join('، ') + '</div>';
      return '<div style="font-weight:700;margin:6px 0">' + title + '</div><div style="font-size:12px;margin-bottom:6px">' + summary + '</div>' +
        '<table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr><th style="' + th + '">اسم طرح</th><th style="' + th + '">کارتن</th><th style="' + th + '">متراژ ورود</th></tr></thead><tbody>' + body + '</tbody></table>' + extra;
    }
    function showMonthly(kind) { document.getElementById('monthlyOut').innerHTML = monthlyHtml_(kind); }
    function shareMonthlyPdf(kind) {
      const p = monthlyPick_(); if (!p.y || !p.m) { toast('ماه را انتخاب کنید'); return; }
      const html = '<div style="font-family:Vazirmatn,Tahoma,sans-serif;direction:rtl;background:#fff;color:#000000;padding:10px">' + reportHeaderHtml() + monthlyHtml_(kind) + '</div>';
      sharePdfFromHtml_(html, (kind === 'out' ? 'گزارش-خروجی-' : 'گزارش-ورودی-') + p.y + '-' + p.m + '.pdf', 'گزارش ماهانه');
    }
    function renderMonthly() {
      const sel = document.getElementById('mrMonthWrap'); if (sel) sel.innerHTML = monthlySelectHtml_();
      document.getElementById('monthlyOut').innerHTML = '';
    }

    function toggleTheme() {
      const on = !document.body.classList.contains('theme-dark');
      document.body.classList.toggle('theme-dark', on);
      localStorage.setItem('themeDark', on ? '1' : '0');
      syncThemeChrome_();
    }
    function applyStoredTheme() { document.body.classList.toggle('theme-dark', localStorage.getItem('themeDark') !== '0'); document.body.classList.add('emerald'); try { if (state && state.settings) syncThemeChrome_(); } catch (e) {} }
    function locationMapHtml() {
      const groups = {};
      (state.items || []).forEach(i => {
        const parts = String(i.location || '').split(/[+,،\/]/).map(s => s.trim()).filter(Boolean);
        (parts.length ? parts : ['بدون جایگاه']).forEach(p => { groups[p] = groups[p] || { n: 0, m2: 0 }; groups[p].n++; groups[p].m2 += (Number(i.stockM2) || 0) / parts.length; });
      });
      const keys = Object.keys(groups).sort((a, b) => a.localeCompare(b, 'fa'));
      if (!keys.length) return '<div class="empty">جایگاهی ثبت نشده است</div>';
      return '<div style="display:flex;flex-wrap:wrap;gap:8px">' + keys.map(k => {
        const g = groups[k]; const hot = g.m2 > 200;
        return '<div style="min-width:92px;padding:10px;border-radius:12px;text-align:center;background:' + (hot ? 'var(--ds-acc)' : 'var(--ds-surface-2)') + ';color:' + (hot ? 'var(--ds-on-acc)' : 'var(--ds-text)') + ';box-shadow:0 2px 6px rgba(0,0,0,.08)"><div style="font-weight:700;font-size:15px">' + esc(k) + '</div><div style="font-size:11px;margin-top:4px">' + faNum(g.n, 0) + ' طرح</div><div style="font-size:11px">' + faNum(Math.round(g.m2)) + ' متر</div></div>';
      }).join('') + '</div>';
    }

    // ===== بخش A: پیام فصلی، صدای انبار، وضعیت پشتیبان، شماره حواله هوشمند =====
    function persianParts_() {
      const d = new Date();
      const p = new Intl.DateTimeFormat('en-u-ca-persian', { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'Asia/Tehran' }).formatToParts(d);
      return { y: Number(p.find(x => x.type === 'year').value), m: Number(p.find(x => x.type === 'month').value), d: Number(p.find(x => x.type === 'day').value) };
    }
    function setSeasonBanner() {
      const el = document.getElementById('seasonBanner'); if (!el) return;
      const p = persianParts_();
      let text = '', bg = 'var(--ds-acc)';
      if (p.m === 9 && p.d === 30) { text = 'شب یلدا مبارک! امشب، انار و حافظ را فراموش نکنید.'; bg = 'var(--ds-danger)'; }
      else if (p.m === 12 && p.d >= 20) { text = 'نوروز نزدیک است؛ انبار را تمیز و مرتب کنیم تا سال نو با نظم شروع شود.'; bg = 'var(--ds-ok)'; }
      else if (p.m >= 1 && p.m <= 3) { text = 'بهار است؛ زمان نوسازی و خانه‌تکانی، فروش را پرانرژی کنیم.'; bg = 'var(--ds-ok)'; }
      else if (p.m >= 4 && p.m <= 6) { text = 'تابستان است؛ کاشی‌های خنک و روشن پیشنهاد می‌شوند.'; bg = 'var(--ds-teal)'; }
      else if (p.m >= 7 && p.m <= 9) { text = 'پاییز است؛ روزهای خوبی برای فروش و بارگیری.'; bg = 'var(--ds-gold)'; }
      else { text = 'زمستان است؛ گرمای خانه با کاشی‌های گرم‌رنگ.'; bg = 'var(--ds-acc)'; }
      const ink = bg === 'var(--ds-gold)' ? 'var(--ds-on-gold)' : 'var(--ds-on-acc)';
      el.style.cssText = 'margin:6px 0 10px;padding:10px 12px;border-radius:12px;color:' + ink + ';font-size:13px;background:' + bg + ';box-shadow:0 4px 12px rgba(0,0,0,.12)';
      el.textContent = text;
    }
    function playSfx(kind) {
      try {
        const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
        const ctx = window.__actx || (window.__actx = new C());
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.connect(g); g.connect(ctx.destination);
        o.type = 'sine'; o.frequency.value = kind === 'ok' ? 880 : 520;
        g.gain.setValueAtTime(0.0001, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + (kind === 'ok' ? 0.22 : 0.1));
        o.start(); o.stop(ctx.currentTime + 0.25);
      } catch (e) {}
    }
    function renderBackupStatus() {
      const el = document.getElementById('backupStatus'); if (!el) return;
      const lb = Number(localStorage.getItem('lastBackupAt') || 0), ls = Number(localStorage.getItem('lastServerSendAt') || 0);
      const day = 86400000, now = Date.now();
      const tone = t => t === 0 ? 'var(--ds-danger)' : (now - t < 2 * day ? 'var(--ds-ok)' : 'var(--ds-warn)');
      const fmt = t => t ? new Date(t).toLocaleString(calLocale()) : 'هنوز نه';
      el.innerHTML = '<div style="font-weight:700;margin-bottom:6px">وضعیت پشتیبان</div>' +
        '<div style="font-size:13px;color:' + tone(lb) + '">● پشتیبان روی گوشی: ' + fmt(lb) + '</div>' +
        '<div style="font-size:13px;color:' + tone(ls) + ';margin-top:4px">● ارسال به سرور: ' + fmt(ls) + '</div>' +
        '<div style="font-size:11px;color:var(--muted);margin-top:4px">سبز یعنی در دو روز اخیر، نارنجی یعنی قدیمی است.</div>';
    }
    function nextWaybillNo() {
      const nums = (state.waybills || []).map(w => parseInt(String(w.no).replace(/[^0-9]/g, ''), 10)).filter(n => !isNaN(n));
      return String((nums.length ? Math.max.apply(null, nums) : 0) + 1);
    }
    function refreshWaybillHints() {
      const inp = document.getElementById('wbNo');
      if (inp && !inp.value) inp.placeholder = 'پیشنهاد: ' + nextWaybillNo();
    }
    // اتصال به رویدادهای موجود
    const __toastOrig = toast;
    toast = function (m) { __toastOrig(m); if (/ثبت شد|ذخیره شد|منتشر شد|تأیید شد|فرستاده شد/.test(String(m))) playSfx('ok'); };
    const __renderAllOrig = renderAll;
    renderAll = function () { __renderAllOrig(); setSeasonBanner(); renderBackupStatus(); refreshWaybillHints(); const vb = document.getElementById('voiceCfgBox'); if (vb && !vb.dataset.ready) { renderVoiceCfg(); vb.dataset.ready = '1'; } };


    // ===== راهنمای جایگاه + لحن دوستانه =====
    function locationMapHl_(hl) {
      const groups = {};
      (state.items || []).forEach(i => {
        const parts = String(i.location || '').split(/[+,،\/]/).map(s => s.trim()).filter(Boolean);
        (parts.length ? parts : ['بدون جایگاه']).forEach(p => { groups[p] = groups[p] || { n: 0, m2: 0 }; groups[p].n++; groups[p].m2 += (Number(i.stockM2) || 0) / parts.length; });
      });
      const keys = Object.keys(groups).sort((a, b) => a.localeCompare(b, 'fa'));
      if (!keys.length) return '<div class="empty">جایگاهی ثبت نشده است</div>';
      return '<div style="display:flex;flex-wrap:wrap;gap:8px">' + keys.map(k => {
        const g = groups[k]; const on = hl.has(k); const hot = g.m2 > 200;
        const bg = on ? 'var(--ds-gold)' : (hot ? 'var(--ds-acc)' : 'var(--ds-surface-2)');
        const fg = on ? 'var(--ds-on-gold)' : (hot ? 'var(--ds-on-acc)' : 'var(--ds-text)');
        const ring = on ? 'box-shadow:0 0 0 3px var(--ds-gold),0 6px 16px rgba(0,0,0,.25);transform:scale(1.06);' : 'box-shadow:0 2px 6px rgba(0,0,0,.08);';
        return '<div style="min-width:92px;padding:10px;border-radius:12px;text-align:center;background:' + bg + ';color:' + fg + ';transition:all .25s ease;' + ring + '"><div style="font-weight:700;font-size:15px">' + (on ? '📍 ' : '') + esc(k) + '</div><div style="font-size:11px;margin-top:4px">' + faNum(g.n, 0) + ' طرح</div><div style="font-size:11px">' + faNum(Math.round(g.m2)) + ' متر</div></div>';
      }).join('') + '</div>';
    }
    function showLocationGuide() {
      const q = (document.getElementById('locSearch').value || '').trim();
      const out = document.getElementById('locGuideOut');
      if (!q) { out.innerHTML = '<div class="empty">اسم یا کد کالا را بنویسید</div>'; return; }
      const found = (state.items || []).filter(i => String(i.name).includes(q) || String(i.code).includes(q));
      if (!found.length) { out.innerHTML = '<div class="empty">چیزی پیدا نشد؛ شاید اسمش را کمی فرق نوشته‌ایم</div>'; return; }
      const hl = new Set();
      const lines = found.map(i => {
        const parts = String(i.location || '').split(/[+,،\/]/).map(s => s.trim()).filter(Boolean);
        parts.forEach(p => hl.add(p));
        return '<div style="padding:8px 10px;border-radius:10px;background:var(--ds-gold-soft);margin-bottom:6px;font-size:13px">🔎 <b>' + esc(i.name) + '</b> (' + esc(i.size) + ') ➜ ' + (parts.length ? '<b style="color:#b45309">' + esc(parts.join(' و ')) + '</b>' : 'جایگاه ثبت نشده') + '</div>';
      }).join('');
      window.__guideIds = found.map(i => i.id);
      out.innerHTML = lines + '<div style="margin-top:8px">' + locationMapHl_(hl) + '</div><button class="btn btn-outline btn-block" style="margin-top:8px" onclick="whShowFromGuide()">📍 نمایش روی نقشه انبار</button>';
    }
    function toneFriendly_() { return localStorage.getItem('toneFriendly') !== '0'; }
    function toggleTone() {
      localStorage.setItem('toneFriendly', toneFriendly_() ? '0' : '1');
      toast(toneFriendly_() ? 'لحن دوستانه روشن شد 😊' : 'لحن رسمی فعال شد');
    }
    function friendlify_(m) {
      const s = String(m);
      if (/ثبت نشد/.test(s)) return 'حواله ثبت نشد. دل خودت رو خنک نکن، یه بار دیگه امتحان کن 🙏';
      if (/حواله.*ثبت شد/.test(s)) return 'آفرین! حواله ثبت شد، خوشه خو 🎉';
      if (/برگشتی.*ثبت شد/.test(s)) return 'برگشتی ثبت شد، موجودی هم برگشت 🔄 خوشه خو';
      if (/امضا/.test(s) && /(گرفته|ذخیره|ثبت)/.test(s)) return 'امضا گرفته شد، حالا ثبتش کن ✍️';
      if (/ذخیره شد/.test(s)) return 'ذخیره شد، دستت درد نکنه 🙌';
      if (/منتشر شد/.test(s)) return 'موجودی برای دوستان فرستاده شد 📢 خوشه خو';
      if (/کپی شد/.test(s)) return 'کپی شد، بفرما 👍';
      if (/حواله تکراری آماده شد/.test(s)) return 'حواله‌ی تکراری آماده‌ست؛ فقط شماره‌اش رو بزن 😉';
      if (/(ناموفق|خطا)/.test(s)) return 'یه مشکلی خورد... دل خودت رو نگیر، ببینیم چی شده: ' + s;
      return s;
    }
    const __toastTone = toast;
    toast = function (m) { __toastTone(toneFriendly_() ? friendlify_(m) : m); };


    // ===== پیام‌ها و صداهای دلخواه کاربر =====
    const VOICE_EVENTS = [
      { k: 'sig', t: 'وقتی امضا گرفته می‌شود' },
      { k: 'ok', t: 'وقتی حواله ثبت می‌شود' },
      { k: 'ret', t: 'وقتی برگشتی ثبت می‌شود' },
      { k: 'saved', t: 'وقتی چیزی ذخیره می‌شود' },
      { k: 'err', t: 'وقتی خطا یا ثبت‌نشدن پیش می‌آید' }
    ];
    function voiceCfg_() { try { return JSON.parse(localStorage.getItem('voiceMsgs') || '{}'); } catch (e) { return {}; } }
    function saveVoiceCfg_(c) { localStorage.setItem('voiceMsgs', JSON.stringify(c)); }
    function eventOf_(m) {
      const s = String(m);
      if (/امضا/.test(s) && /(گرفته|ذخیره|ثبت)/.test(s)) return 'sig';
      if (/حواله.*ثبت شد/.test(s)) return 'ok';
      if (/برگشتی.*ثبت شد/.test(s)) return 'ret';
      if (/ذخیره شد/.test(s)) return 'saved';
      if (/(ناموفق|خطا|ثبت نشد)/.test(s)) return 'err';
      return null;
    }
    function speakFa_(text) {
      try { if (!('speechSynthesis' in window)) return; const u = new SpeechSynthesisUtterance(text); u.lang = 'fa-IR'; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {}
    }
    function playVoiceEvent_(ev) {
      const c = voiceCfg_()[ev]; if (!c) return;
      if (c.audio) { try { new Audio(c.audio).play(); } catch (e) {} }
      else if (c.speak && c.text) speakFa_(c.text);
    }
    function renderVoiceCfg() {
      const box = document.getElementById('voiceCfgBox'); if (!box) return;
      const cfg = voiceCfg_();
      box.innerHTML = VOICE_EVENTS.map(ev => {
        const c = cfg[ev.k] || {};
        return '<div style="border-bottom:1px solid var(--ds-line);padding:8px 0">' +
          '<div style="font-weight:700;font-size:13px">' + ev.t + '</div>' +
          '<input id="vt-' + ev.k + '" value="' + esc(c.text || '') + '" placeholder="مثلاً: امضا گرفته شد، خوشه خو!" style="margin-top:4px">' +
          '<div style="display:flex;gap:8px;align-items:center;font-size:12px;margin-top:4px"><label style="display:flex;gap:4px;align-items:center"><input type="checkbox" id="vs-' + ev.k + '" style="width:auto" ' + (c.speak ? 'checked' : '') + '> بخوان</label>' +
          '<input type="file" id="va-' + ev.k + '" accept="audio/*" style="font-size:11px"></div>' +
          '<div style="display:flex;gap:6px;margin-top:6px"><button class="btn btn-outline" style="flex:1" onclick="previewVoice(\'' + escJsAttr(ev.k) + '\')">🔊 پیش‌نمایش</button><button class="btn btn-primary" style="flex:1" onclick="saveVoice(\'' + escJsAttr(ev.k) + '\')">ذخیره</button><button class="btn btn-outline" style="flex:1" onclick="clearVoice(\'' + escJsAttr(ev.k) + '\')">پاک</button></div>' +
          (c.audio ? '<div style="font-size:11px;color:var(--ds-ok);margin-top:4px">● صدای فایل دارد</div>' : '') +
          '</div>';
      }).join('');
    }
    function saveVoice(ev) {
      const cfg = voiceCfg_();
      const cur = cfg[ev] || {};
      const text = (document.getElementById('vt-' + ev).value || '').trim();
      const speak = !!document.getElementById('vs-' + ev).checked;
      const f = document.getElementById('va-' + ev).files[0];
      const finish = audio => { cfg[ev] = { text: text, speak: speak, audio: audio !== undefined ? audio : cur.audio || '' }; saveVoiceCfg_(cfg); renderVoiceCfg(); toast('ذخیره شد، دستت درد نکنه ✨'); };
      if (f) {
        if (f.size > 150 * 1024) { toast('فایل صدا خیلی بزرگ است؛ کمتر از ۱۵۰ کیلوبایت بگذارید'); return; }
        const r = new FileReader(); r.onload = () => finish(String(r.result)); r.readAsDataURL(f);
      } else finish();
    }
    function clearVoice(ev) { const cfg = voiceCfg_(); delete cfg[ev]; saveVoiceCfg_(cfg); renderVoiceCfg(); toast('پاک شد'); }
    function previewVoice(ev) {
      const c = voiceCfg_()[ev] || {};
      const text = (document.getElementById('vt-' + ev).value || '').trim() || (VOICE_EVENTS.find(x => x.k === ev) || {}).t;
      toast(text);
      if (c.audio) { try { new Audio(c.audio).play(); } catch (e) {} }
      else if (document.getElementById('vs-' + ev).checked) speakFa_(text);
    }
    const __toastVoice = toast;
    toast = function (m) {
      const ev = eventOf_(m);
      const c = ev ? (voiceCfg_()[ev] || {}) : {};
      if (ev && c.text) { __toastOrig(c.text); }
      else { __toastVoice(m); }
      if (ev && (c.audio || c.speak)) playVoiceEvent_(ev);
    };


    // ===== PDF داخل برنامه (بدون کتابخانه‌ی خارجی) =====
    async function renderHtmlToJpeg_(html, opts) {
      // v5.18.43: رسید حواله خروجی (opts.paper) همیشه کاغذ سفید/متن مشکی است؛
      // گزارش‌های موجودی و روزانه همان ظاهر تیرهٔ قبلی را نگه می‌دارند.
      const paper = !!(opts && opts.paper);
      const bg = paper ? '#ffffff' : '#000000';
      const fg = paper ? '#000000' : '#EEF1EE';
      const W = 794;
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;left:-10000px;top:0;width:' + W + 'px;background:' + bg + ';color:' + fg + ';direction:rtl;';
      host.innerHTML = html; document.body.appendChild(host);
      await new Promise(r => setTimeout(r, 120));
      const H = Math.max(200, Math.ceil(host.scrollHeight)); document.body.removeChild(host);
      const parsed = new DOMParser().parseFromString('<div>' + html + '</div>', 'text/html').body.firstElementChild;
      parsed.classList.add(paper ? 'pdf-paper-root' : 'pdf-dark-root');
      const darkStyle = document.createElement('style');
      darkStyle.textContent = paper
        ? '.pdf-paper-root,.pdf-paper-root *{background-color:#ffffff!important;color:#000000!important;border-color:#000000!important;filter:none!important}.pdf-paper-root img{background:#ffffff!important}.pdf-paper-root img.wm{opacity:.05!important;background:transparent!important}'
        : '.pdf-dark-root,.pdf-dark-root *{background-color:#000000!important;color:#EEF1EE!important;border-color:#121212!important}.pdf-dark-root th{background:#191919!important;color:#B8B4AB!important}.pdf-dark-root .lh,.pdf-dark-root .lh *{background-color:#000000!important;color:#989898!important}.pdf-dark-root .lh{border-radius:0!important;border-bottom:2px solid #7E7E7E!important}.pdf-dark-root img{background:transparent!important}';
      parsed.insertBefore(darkStyle, parsed.firstChild);
      const inner = new XMLSerializer().serializeToString(parsed);
      const xhtml = '<div xmlns="http://www.w3.org/1999/xhtml" style="width:' + W + 'px;height:' + H + 'px;background:' + bg + ';direction:rtl;font-family:Vazirmatn,Tahoma,Arial,sans-serif;color:' + fg + ';">' + inner + '</div>';
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '"><foreignObject x="0" y="0" width="' + W + '" height="' + H + '">' + xhtml + '</foreignObject></svg>';
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('رندر گزارش ناموفق بود')); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
      const S = 2, cv = document.createElement('canvas'); cv.width = W * S; cv.height = H * S;
      const ctx = cv.getContext('2d'); ctx.fillStyle = bg; ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.scale(S, S); ctx.drawImage(img, 0, 0, W, H);
      const jpeg = await new Promise((res, rej) => cv.toBlob(b => b ? res(b) : rej(new Error('تبدیل تصویر ناموفق بود')), 'image/jpeg', 0.92));
      return { bytes: new Uint8Array(await jpeg.arrayBuffer()), pw: cv.width, ph: cv.height, W: W, H: H };
    }
    function buildPdfFromJpeg_(im) {
      const enc = new TextEncoder(), parts = [], offs = [];
      let len = 0;
      const push = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
      const wpt = (im.W * 0.75).toFixed(2), hpt = (im.H * 0.75).toFixed(2);
      const content = enc.encode('q ' + wpt + ' 0 0 ' + hpt + ' 0 0 cm /Im0 Do Q');
      push('%PDF-1.4\n');
      const objs = {
        1: '<< /Type /Catalog /Pages 2 0 R >>',
        2: '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        3: '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + wpt + ' ' + hpt + '] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>'
      };
      for (let n = 1; n <= 5; n++) {
        offs[n] = len;
        if (n === 4) { push('4 0 obj\n<< /Length ' + content.length + ' >>\nstream\n'); push(content); push('\nendstream\nendobj\n'); }
        else if (n === 5) { push('5 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + im.pw + ' /Height ' + im.ph + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + im.bytes.length + ' >>\nstream\n'); push(im.bytes); push('\nendstream\nendobj\n'); }
        else push(n + ' 0 obj\n' + objs[n] + '\nendobj\n');
      }
      const xref = len;
      let x = 'xref\n0 6\n0000000000 65535 f \n';
      for (let n = 1; n <= 5; n++) x += String(offs[n]).padStart(10, '0') + ' 00000 n \n';
      push(x);
      push('trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF');
      const out = new Uint8Array(len); let p = 0;
      parts.forEach(b => { out.set(b, p); p += b.length; });
      return new Blob([out], { type: 'application/pdf' });
    }
    async function makePdfFromHtml_(html, opts) { return buildPdfFromJpeg_(await renderHtmlToJpeg_(html, opts)); }
    async function sharePdfFromHtml_(html, name, title, onShared, opts) {
      toast('در حال ساخت PDF...');
      try {
        const blob = await makePdfFromHtml_(html, opts);
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
        showSendBar(blob, name, title, onShared);
      } catch (e) { toast('ساخت PDF ناموفق: ' + (e.message || e)); }
    }


    // ===== نقشه انبار: ۷۰ متر طول × ۳۰ متر عرض، شش ردیف موازی، هر ردیف ۱۰ قسمت ۷ متری =====
    // عرض (۳۰ متر) = A(3) + راهرو(4) + BR(3) + BL(3) + راهرو(4) + CR(3) + CL(3) + راهرو(4) + D(3)
    const WH_ROWS = [
      { k: 'A', v0: 0, v1: 3 }, { k: 'BR', v0: 7, v1: 10 }, { k: 'BL', v0: 10, v1: 13 },
      { k: 'CR', v0: 17, v1: 20 }, { k: 'CL', v0: 20, v1: 23 }, { k: 'D', v0: 27, v1: 30 }
    ];
    const WH_AISLES = [[3, 7], [13, 17], [23, 27]];
    const WH_LEN = 70, WH_WID = 30, WH_U = 10, WH_PARTS = 10;
    const WH_CODE = /^(BR|BL|CR|CL|A|D)(10|[1-9])$/;
    let whSel = null, whQuery = '', whHlIds = new Set();
    function whPref() { try { return Object.assign({ orient: 'v', mirror: false }, JSON.parse(localStorage.getItem('whMapPref') || '{}')); } catch (e) { return { orient: 'v', mirror: false }; } }
    function whSetPref(p) { localStorage.setItem('whMapPref', JSON.stringify(Object.assign(whPref(), p))); }
    function whPt(u, v) {
      const p = whPref();
      if (p.orient === 'v') return [(p.mirror ? v : (WH_WID - v)) * WH_U, (WH_LEN - u) * WH_U];
      return [(WH_LEN - u) * WH_U, (p.mirror ? (WH_WID - v) : v) * WH_U];
    }
    function whRect(u0, u1, v0, v1) {
      const a = whPt(u0, v0), b = whPt(u1, v1);
      return { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(b[0] - a[0]), h: Math.abs(b[1] - a[1]) };
    }
    function whTokens_(loc) {
      const raw = String(loc || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).toUpperCase().split(/[\s+,،\/;|]+/).filter(Boolean);
      const out = [];
      for (let i = 0; i < raw.length; i++) {
        const t = raw[i].replace(/[-_]/g, '');
        if (/^(BR|BL|CR|CL|A|D)$/.test(t) && i + 1 < raw.length && /^(10|[1-9])$/.test(raw[i + 1])) { out.push(t + raw[i + 1]); i++; }
        else out.push(t);
      }
      return out;
    }
    function whCellsOf_(it) { return Array.from(new Set(whTokens_(it.location).filter(t => WH_CODE.test(t)))); }
    function whIndex_() {
      const map = {}, unplaced = [];
      (state.items || []).forEach(it => {
        const cells = whCellsOf_(it);
        if (!cells.length) unplaced.push(it);
        cells.forEach(c => { (map[c] = map[c] || []).push({ it: it, n: cells.length }); });
      });
      return { map: map, unplaced: unplaced };
    }
    function whMatch_(q, it) {
      if (window.smartScore) return window.smartScore(q, it) > 0;
      const n = s => String(s || '').replace(/\s+/g, '').toLowerCase();
      return n([it.name, it.code, it.size].join(' ')).includes(n(q));
    }
    function whHlCodes_() {
      const set = new Set(); let matched = 0, noCell = 0;
      (state.items || []).forEach(it => {
        if (whHlIds.has(it.id) || (whQuery && whMatch_(whQuery, it))) {
          matched++; const c = whCellsOf_(it); if (!c.length) noCell++; c.forEach(x => set.add(x));
        }
      });
      return { set: set, matched: matched, noCell: noCell };
    }
    function whFill_(m2, n) { if (!n) return ['var(--ds-surface-2)', 'var(--ds-muted)']; if (m2 > 600) return ['var(--ds-danger)', '#ffffff']; if (m2 > 300) return ['var(--ds-acc)', 'var(--ds-on-acc)']; if (m2 > 100) return ['var(--ds-gold)', 'var(--ds-on-gold)']; return ['var(--ds-gold-soft)', 'var(--ds-gold-ink)']; }
    function whArrow_(E, e) {
      const B = [E[0] - e[0] * 12, E[1] - e[1] * 12], pr = [-e[1], e[0]];
      return '<polygon points="' + E[0] + ',' + E[1] + ' ' + (B[0] + pr[0] * 6) + ',' + (B[1] + pr[1] * 6) + ' ' + (B[0] - pr[0] * 6) + ',' + (B[1] - pr[1] * 6) + '" fill="#7E7E7E"/>';
    }
    function whSvg_(idx, hl) {
      const p = whPref(), vert = p.orient === 'v';
      const W = vert ? WH_WID * WH_U : WH_LEN * WH_U, H = vert ? WH_LEN * WH_U : WH_WID * WH_U;
      const PX = vert ? 14 : 46, PY = vert ? 46 : 46;
      let s = '<svg viewBox="' + (-PX) + ' ' + (-PY) + ' ' + (W + 2 * PX) + ' ' + (H + 2 * PY) + '" style="' + (vert ? 'width:100%' : 'width:980px') + ';height:auto;direction:ltr;background:#fff;border-radius:12px;display:block" font-family="inherit">';
      s += '<rect x="0" y="0" width="' + W + '" height="' + H + '" style="fill:var(--ds-surface-2);stroke:var(--ds-line-2)" stroke-width="2"/>';
      WH_AISLES.forEach(a => {
        const r = whRect(0, WH_LEN, a[0], a[1]); const vm = (a[0] + a[1]) / 2;
        s += '<rect x="' + r.x + '" y="' + r.y + '" width="' + r.w + '" height="' + r.h + '" style="fill:var(--ds-line)"/>';
        const P0 = whPt(1.5, vm), P1 = whPt(WH_LEN - 1.5, vm), L = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]), d = [(P1[0] - P0[0]) / L, (P1[1] - P0[1]) / L];
        s += '<line x1="' + P0[0] + '" y1="' + P0[1] + '" x2="' + P1[0] + '" y2="' + P1[1] + '" style="stroke:var(--ds-muted)" stroke-width="2" stroke-dasharray="8 6"/>';
        s += whArrow_(P0, [-d[0], -d[1]]) + whArrow_(P1, d);
        const C = whPt(WH_LEN / 2, vm);
        s += '<text x="' + C[0] + '" y="' + C[1] + '" font-size="9" style="fill:var(--ds-text)" text-anchor="middle" dy=".35em"' + (vert ? ' transform="rotate(-90 ' + C[0] + ' ' + C[1] + ')"' : '') + '>راهرو ماشین · ' + faNum(a[1] - a[0], 0) + ' متر</text>';
      });
      WH_ROWS.forEach(row => {
        const mid = (row.v0 + row.v1) / 2, lp = whPt(WH_LEN + 3, mid);
        s += '<text x="' + lp[0] + '" y="' + lp[1] + '" font-size="14" font-weight="700" fill="#000000" text-anchor="middle" dy=".35em">' + row.k + '</text>';
        for (let k = 1; k <= WH_PARTS; k++) {
          const code = row.k + k, r = whRect((k - 1) * (WH_LEN / WH_PARTS), k * (WH_LEN / WH_PARTS), row.v0, row.v1);
          const arr = idx.map[code] || [], m2 = arr.reduce((t, x) => t + (Number(x.it.stockM2) || 0) / x.n, 0);
          const col = whFill_(m2, arr.length), isHl = hl.set.has(code), isSel = whSel === code;
          const stroke = isSel ? 'var(--ds-text)' : (isHl ? 'var(--ds-danger)' : (arr.length ? 'var(--ds-line-2)' : 'var(--ds-teal)')), sw = isSel ? 3 : (isHl ? 3 : (arr.length ? 1 : 2));
          const fill = isHl ? 'var(--ds-teal)' : (arr.length ? col[0] : 'var(--ds-bg)');
          const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
          s +=  '<g data-cell="' + esc(code) + '" data-n="' + arr.length + '" data-empty="' + (arr.length ? 0 : 1) + '" data-hl="' + (isHl ? 1 : 0) + '" onclick="whSelect(\'' + escJsAttr(code) + '\')" style="cursor:pointer">' +
            '<rect x="' + r.x + '" y="' + r.y + '" width="' + r.w + '" height="' + r.h + '" style="fill:' + fill + ';stroke:' + stroke + ';stroke-width:' + sw + '"' + (arr.length ? '' : ' stroke-dasharray="5 3"') + ' rx="2"/>' +
            '<text x="' + cx + '" y="' + (arr.length ? cy - 4 : cy) + '" font-size="10" font-weight="700" style="fill:' + (isHl ? 'var(--ds-bg)' : col[1]) + '" text-anchor="middle" dy=".35em">' + code + '</text>' +
             '<text x="' + cx + '" y="' + (cy + 8) + '" font-size="7.5" font-weight="700" style="fill:' + (isHl ? 'var(--ds-bg)' : (arr.length ? col[1] : 'var(--ds-teal)')) + '" text-anchor="middle" dy=".35em">' + (arr.length ? faNum(arr.length, 0) + ' کالا' : 'خالی') + '</text>' + '</g>';
        }
      });
      const ep = whPt(-2, WH_WID / 2);
      s += '<text x="' + ep[0] + '" y="' + ep[1] + '" font-size="9" style="fill:var(--ds-text)" text-anchor="middle" dy=".35em"' + (vert ? '' : ' transform="rotate(-90 ' + ep[0] + ' ' + ep[1] + ')"') + '>ورود و خروج ماشین (ابتدای راهروها)</text>';
      s += '<text x="' + (W / 2) + '" y="' + (H + (vert ? 40 : 38)) + '" font-size="9" style="fill:var(--ds-text)" text-anchor="middle">ابعاد زمین: ' + faNum(WH_LEN, 0) + ' × ' + faNum(WH_WID, 0) + ' متر · هر قسمت ' + faNum(WH_LEN / WH_PARTS, 0) + ' × ۳ متر</text>';
      return s + '</svg>';
    }
    function renderWhMap() {
      const box = document.getElementById('whMapBox'); if (!box) return;
      const idx = whIndex_(), hl = whHlCodes_();
      const full = Object.keys(idx.map).length;
      const msg = (whQuery || whHlIds.size) ? ('<div style="font-size:12px;margin:6px 0;color:var(--ds-warn)">' + faNum(hl.matched, 0) + ' کالا پیدا شد، در ' + faNum(hl.set.size, 0) + ' جایگاه' + (hl.noCell ? ' (' + faNum(hl.noCell, 0) + ' کالا هنوز جایگاه معتبر ندارد)' : '') + '</div>') : '';
      box.innerHTML = msg + '<div style="overflow-x:auto">' + whSvg_(idx, hl) + '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px;font-size:11px;margin-top:8px;align-items:center">' +
        [['var(--ds-bg)', 'خالی (خط‌چین)'], ['var(--ds-gold-soft)', 'تا ۱۰۰ متر'], ['var(--ds-gold)', '۱۰۰ تا ۳۰۰'], ['var(--ds-acc)', '۳۰۰ تا ۶۰۰'], ['var(--ds-danger)', 'بیش از ۶۰۰'], ['var(--ds-teal)', 'نتیجه جستجو']].map(x => '<span style="display:inline-flex;align-items:center;gap:4px"><i style="width:14px;height:14px;border-radius:3px;background:' + x[0] + ';border:1px solid var(--ds-line-2);display:inline-block"></i>' + x[1] + '</span>').join('') + '</div>' +
         '<div style="font-size:12px;margin-top:6px;color:var(--muted)">جایگاه‌های خالی با برچسب «خالی» و حاشیه خط‌چین مشخص‌اند · جایگاه‌های پر: ' + faNum(full, 0) + ' از ' + faNum(WH_ROWS.length * WH_PARTS, 0) + ' · کالای بدون جایگاه معتبر: ' + faNum(idx.unplaced.length, 0) + '</div>';
      renderWhPanel(idx); renderWhUnplaced(idx);
    }
    function renderWhPanel(idx) {
      const el = document.getElementById('whPanel'); if (!el) return;
      if (!whSel) { el.innerHTML = '<div style="font-size:12px;color:var(--muted);padding:8px;background:var(--ds-surface-2);border-radius:10px">یک قسمت از نقشه را لمس کنید تا کالاهای آن را ببینید و کالا اضافه کنید.</div>'; return; }
      const key = whSel.replace(/\d+$/, ''), num = Number(whSel.match(/\d+$/)[0]);
      const items = idx.map[whSel] || [], seg = WH_LEN / WH_PARTS;
      const dl = (state.items || []).map(i => '<option value="' + esc(itemLabel(i)) + '"></option>').join('');
      el.innerHTML = '<div style="border:2px solid var(--ds-line-2);border-radius:12px;padding:10px;background:var(--ds-surface-2)">' +
        '<div style="display:flex;justify-content:space-between;align-items:center"><div style="font-weight:700;font-size:16px;color:var(--ds-text)">جایگاه ' + whSel + '</div><button class="btn btn-outline btn-sm" onclick="whSelect(null)">بستن ✕</button></div>' +
        '<div style="font-size:12px;color:var(--ds-muted);margin:2px 0 8px">ردیف ' + key + ' · قسمت ' + faNum(num, 0) + ' · ' + faNum(seg, 0) + ' متر × ۳ متر · از متر ' + faNum((num - 1) * seg, 0) + ' تا ' + faNum(num * seg, 0) + ' از ورودی</div>' +
        (items.length ? items.map(x => '<div style="display:flex;gap:6px;align-items:center;padding:6px 0;border-bottom:1px solid var(--ds-line)"><div style="flex:1;font-size:13px"><b>' + esc(x.it.name) + '</b> <span style="color:#000000">' + esc(x.it.size || '') + '</span> · گرید ' + esc(gradeShow(x.it.grade)) + '<div style="font-size:11px;color:var(--muted)">کد ' + esc(x.it.code || '') + ' · موجودی کل ' + faNum(Math.round((x.it.stockM2 || 0) * 100) / 100, 2) + ' متر' + (x.n > 1 ? ' · در ' + faNum(x.n, 0) + ' جایگاه' : '') + '</div></div><button class="btn btn-outline btn-sm" onclick="whRemove(\'' + escJsAttr(whSel) + '\',\'' + escJsAttr(x.it.id) + '\')">حذف</button></div>').join('') :  '<div style="font-size:13px;font-weight:700;color:var(--ds-teal);margin-bottom:6px">○ این جایگاه کاملاً خالی است.</div>') +
        '<div style="display:flex;gap:6px;margin-top:8px"><input id="whAddIn" list="whItems" placeholder="نام یا کد کالا" style="flex:1"><button class="btn btn-primary" onclick="whAddItem()">افزودن</button></div><datalist id="whItems">' + dl + '</datalist></div>';
    }
    function renderWhUnplaced(idx) {
      const el = document.getElementById('whUnplaced'); if (!el) return;
      if (!idx.unplaced.length) { el.innerHTML = '<div style="font-size:12px;color:#15803d">✔ همه کالاها جایگاه معتبر دارند.</div>'; return; }
      const list = idx.unplaced.slice(0, 80);
      el.innerHTML = '<details style="background:var(--ds-surface-2);border-radius:10px;padding:8px"><summary style="cursor:pointer;font-weight:700;font-size:13px">کالاهای بدون جایگاه روی نقشه (' + faNum(idx.unplaced.length, 0) + ')</summary>' +
        '<div style="font-size:11px;color:var(--muted);margin:6px 0">جایگاه را با قالب A1 تا A10، BR، BL، CR، CL و D بنویسید؛ مثلاً «BR3 + BR4».</div>' +
        list.map(it => '<div style="display:flex;gap:6px;align-items:center;padding:5px 0;border-bottom:1px solid var(--ds-line)"><div style="flex:1;font-size:12px"><b>' + esc(it.name) + '</b> ' + esc(it.size || '') + ' · گرید ' + esc(gradeShow(it.grade)) + '<div style="font-size:11px;color:var(--muted)">جایگاه فعلی: ' + (String(it.location || '').trim() ? esc(it.location) : '—') + '</div></div><button class="btn btn-outline btn-sm" onclick="whFixItem(\'' + escJsAttr(it.id) + '\')">تعیین جایگاه</button></div>').join('') +
        (idx.unplaced.length > list.length ? '<div style="font-size:11px;color:var(--muted);margin-top:6px">و ' + faNum(idx.unplaced.length - list.length, 0) + ' کالای دیگر؛ برای پیدا کردنشان از جستجوی بالا استفاده کنید.</div>' : '') + '</details>';
    }
    function whSelect(code) {
      whSel = code; renderWhMap();
      if (code) { const p = document.getElementById('whPanel'); if (p && p.scrollIntoView) p.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
    }
    function whAfterChange_() {
      const saved = saveState();
      renderAll(); renderWhMap();
      return saved;
    }
    function whAddItem() {
      if (!whSel) return;
      const v = (document.getElementById('whAddIn').value || '').trim(); if (!v) { toast('نام یا کد کالا را بنویسید'); return; }
      let it = (state.items || []).find(i => i.id === itemIdFromLabel(v));
      if (!it) {
        let best = null, bs = 0;
        (state.items || []).forEach(i => { const sc = window.smartScore ? window.smartScore(v, i) : (whMatch_(v, i) ? 1 : 0); if (sc > bs) { bs = sc; best = i; } });
        it = best;
      }
      if (!it) { toast('کالایی با این نام پیدا نشد'); return; }
      if (whCellsOf_(it).indexOf(whSel) >= 0) { toast('این کالا از قبل در جایگاه ' + whSel + ' است'); return; }
      const cur = String(it.location || '').trim();
      it.location = cur ? cur + ' + ' + whSel : whSel;
      if (whAfterChange_()) toast(it.name + ' به جایگاه ' + whSel + ' اضافه شد');
    }
    function whRemove(code, id) {
      const it = (state.items || []).find(i => i.id === id); if (!it) return;
      it.location = whTokens_(it.location).filter(t => t !== code).join(' + ');
      if (whAfterChange_()) toast('از جایگاه ' + code + ' حذف شد');
    }
    function whFixItem(id) {
      const it = (state.items || []).find(i => i.id === id); if (!it) return;
      const ans = prompt('جایگاه «' + it.name + '» را بنویسید (مثلاً A3 + A4):', String(it.location || ''));
      if (ans === null) return;
      const toks = whTokens_(ans), ok = Array.from(new Set(toks.filter(t => WH_CODE.test(t)))), bad = toks.filter(t => !WH_CODE.test(t));
      if (!ok.length && toks.length) { toast('جایگاه معتبر نوشته نشد؛ قالب درست مثل A3 یا BR10 است'); return; }
      it.location = ok.join(' + ');
      if (whAfterChange_()) toast(bad.length ? 'ذخیره شد؛ این موارد معتبر نبودند: ' + bad.join(' ، ') : 'جایگاه ذخیره شد');
    }
    function whOnSearch() { whQuery = (document.getElementById('whSearch').value || '').trim(); renderWhMap(); }
    function whClearHl() { whQuery = ''; whHlIds = new Set(); const i = document.getElementById('whSearch'); if (i) i.value = ''; renderWhMap(); }
    function whToggleOrient() { whSetPref({ orient: whPref().orient === 'v' ? 'h' : 'v' }); renderWhMap(); }
    function whToggleMirror() { whSetPref({ mirror: !whPref().mirror }); renderWhMap(); }
    function whShowFromGuide() {
      whQuery = ''; whHlIds = new Set(window.__guideIds || []); whSel = null;
      switchTab('more'); showMore('whmap');
    }


    // ===== v2.5: موجودی هر جایگاه، و بارگیری چندمرحله‌ای با امضا =====
    const WH_EPS = 0.0001;
    function cellsSum_(it) { return Object.values(it.cellStock || {}).reduce((s, v) => s + (Number(v) || 0), 0); }
    function syncCells() {
      (state.items || []).forEach(it => {
        const cells = whCellsOf_(it);
        if (!it.cellStock || typeof it.cellStock !== 'object') it.cellStock = {};
        let orphan = 0;
        Object.keys(it.cellStock).forEach(c => {
          if (cells.indexOf(c) < 0) { orphan += Number(it.cellStock[c]) || 0; delete it.cellStock[c]; }
        });
        if (!cells.length) {
          it.cellStock = {};
          it.stockM2 = +((Number(it.stockM2) || 0)).toFixed(4);
          it._lastTotal = it.stockM2;
          return;
        }
        if (!Object.keys(it.cellStock).length) {
          const each = ((Number(it.stockM2) || 0)) / cells.length;
          cells.forEach(c => { it.cellStock[c] = each; });
        } else {
          if (orphan > WH_EPS) it.cellStock[cells[0]] = (Number(it.cellStock[cells[0]]) || 0) + orphan;
          cells.forEach(c => { if (!(c in it.cellStock)) it.cellStock[c] = 0; });
        }
        const total = Number(it.stockM2) || 0;
        const delta = total - cellsSum_(it);
        if (Math.abs(delta) > WH_EPS) {
          if (delta < 0) {
            let need = -delta;
            Object.keys(it.cellStock).sort((a, b) => (Number(it.cellStock[b]) || 0) - (Number(it.cellStock[a]) || 0)).forEach(c => {
              if (need <= WH_EPS) return;
              const take = Math.min(need, Math.max(0, Number(it.cellStock[c]) || 0));
              it.cellStock[c] = (Number(it.cellStock[c]) || 0) - take;
              need -= take;
            });
          } else { it.cellStock[cells[0]] = (Number(it.cellStock[cells[0]]) || 0) + delta; }
        }
        it.stockM2 = +cellsSum_(it).toFixed(4);
        it._lastTotal = it.stockM2;
      });
    }
    function setCellM2(id, code, val, reason) {
      const it = (state.items || []).find(i => i.id === id); if (!it) return;
      syncCells();
      it.cellStock = it.cellStock || {};
      const before = Number(it.cellStock[code]) || 0;
      const next = Math.max(0, parseFloat(toEnNum(val)) || 0);
      const reasonText = String(reason || '').trim();
      if (Math.abs(next - before) >= 0.0001 && !reasonText) { toast('برای تغییر موجودی جایگاه، دلیل را وارد کنید'); return; }
      it.cellStock[code] = next;
      it.stockM2 = +cellsSum_(it).toFixed(4); it._lastTotal = it.stockM2;
      if (!saveStateWithAudit_({ type: 'cell-adjustment', reason: reasonText || 'بدون تغییر مقدار موجودی', reference: code })) return false;
      renderAll(); renderWhMap(); toast('مقدار جایگاه ' + code + ' ذخیره شد');
    }
    function whMoveCellOut_(it, code) {
      const m2 = (it.cellStock && it.cellStock[code]) || 0;
      const rest = whTokens_(it.location).filter(t => t !== code && WH_CODE.test(t));
      if (rest.length && m2 > 0) { it.cellStock = it.cellStock || {}; it.cellStock[rest[0]] = (it.cellStock[rest[0]] || 0) + m2; }
      if (it.cellStock) delete it.cellStock[code];
    }
    // بخش نقشه: مقدار هر جایگاه را جداگانه نشان بده و قابل ویرایش کن
    const __renderWhPanelOrig = renderWhPanel;
    renderWhPanel = function (idx) {
      __renderWhPanelOrig(idx);
      const el = document.getElementById('whPanel'); if (!el || !whSel) return;
      const items = idx.map[whSel] || [];
      if (!items.length) return;
      const rows = items.map(x => '<div style="display:flex;gap:6px;align-items:center;margin:4px 0"><div style="flex:1;font-size:12px">' + esc(x.it.name) + ' (' + esc(x.it.size || '') + ')</div><input type="number" min="0" step="0.01" value="' + ((x.it.cellStock && x.it.cellStock[whSel]) || 0) + '" data-cell-in="' + esc(x.it.id) + '" style="width:110px"><span style="font-size:11px">متر</span><input type="text" data-cell-reason="' + esc(x.it.id) + '" placeholder="دلیل اصلاح" style="width:120px;font-size:11px"><button class="btn btn-primary btn-sm" onclick="setCellM2(\'' + escJsAttr(x.it.id) + '\',\'' + escJsAttr(whSel) + '\',this.parentElement.querySelector(\'input[type=number]\').value,this.parentElement.querySelector(\'[data-cell-reason]\').value)">ذخیره</button></div>').join('');
      el.insertAdjacentHTML('beforeend', '<div style="margin-top:8px;border-top:1px dashed #E1E5E1;padding-top:8px"><div style="font-size:12px;font-weight:700;color:#000000">مقدار هر کالا در این جایگاه (متر مربع)</div>' + rows + '</div>');
    };
    // حذف جایگاه: متراژش به جایگاه بعدی منتقل شود (موجودی کل تغییر نکند)
    whRemove = function (code, id) {
      const it = (state.items || []).find(i => i.id === id); if (!it) return;
      syncCells();
      const kept = Number(it.stockM2) || 0;
      whMoveCellOut_(it, code);
      it.location = whTokens_(it.location).filter(t => t !== code).join(' + ');
      if (!whCellsOf_(it).length) {
        it.cellStock = {};
        it.stockM2 = +kept.toFixed(4);
      } else {
        it.stockM2 = +cellsSum_(it).toFixed(4);
      }
      it._lastTotal = it.stockM2;
      if (whAfterChange_()) toast('از جایگاه ' + code + ' حذف شد');
    };

    // ---------- بارگیری (چند ماشین، هر کدام با امضای خودش) ----------
    function tripRemaining_(wb, lineIdx) { const l = wb.items[lineIdx]; return Math.max(0, (Number(l.cartons) || 0) - (Number(l.loaded) || 0)); }
    function openSigPad_(onOk) {
      const ov = document.createElement('div');
      ov.style.cssText = 'position:fixed;inset:0;background:#fff;z-index:100010;display:flex;flex-direction:column;padding:12px;direction:rtl';
      ov.innerHTML = '<div style="font-weight:700;color:#000000;margin-bottom:8px">امضای راننده / تحویل‌گیرنده این بارگیری</div><canvas id="spCanvas" style="flex:1;width:100%;border:1px dashed #989898;border-radius:10px;touch-action:none"></canvas><div style="display:flex;gap:8px;margin-top:10px"><button id="spClr" class="btn btn-outline" style="flex:1">پاک کردن</button><button id="spOk" class="btn btn-primary" style="flex:1">تأیید امضا</button><button id="spNo" class="btn btn-outline" style="flex:1">انصراف</button></div>';
      document.body.appendChild(ov);
      const c = ov.querySelector('#spCanvas'); const r = c.getBoundingClientRect();
      c.width = Math.max(300, Math.round(r.width * 2)); c.height = Math.max(200, Math.round(r.height * 2));
      const g = c.getContext('2d'); g.lineWidth = 4; g.lineCap = 'round'; g.strokeStyle = '#000000'; let drawing = false, drew = false;
      const pos = e => { const b = c.getBoundingClientRect(); const p = e.touches ? e.touches[0] : e; return [(p.clientX - b.left) * c.width / b.width, (p.clientY - b.top) * c.height / b.height]; };
      c.addEventListener('pointerdown', e => { drawing = true; const [x, y] = pos(e); g.beginPath(); g.moveTo(x, y); e.preventDefault(); });
      c.addEventListener('pointermove', e => { if (!drawing) return; const [x, y] = pos(e); g.lineTo(x, y); g.stroke(); drew = true; e.preventDefault(); });
      ['pointerup', 'pointerleave'].forEach(ev => c.addEventListener(ev, () => { drawing = false; }));
      ov.querySelector('#spClr').onclick = () => { g.clearRect(0, 0, c.width, c.height); drew = false; };
      ov.querySelector('#spNo').onclick = () => ov.remove();
      ov.querySelector('#spOk').onclick = () => { if (!drew) { toast('اول امضا بکشید'); return; } const data = c.toDataURL('image/png'); ov.remove(); onOk(data); };
    }
    function openTripModal(wbId) {
      const wb = state.waybills.find(w => w.id === wbId); if (!wb) return;
      if (wb.archived || (wb.kind || 'sale') !== 'sale') { toast('بارگیری فقط برای حوالهٔ فروش فعال مجاز است'); return; }
      const lines = (wb.items || []).map((l, idx) => ({ l, idx, rem: tripRemaining_(wb, idx) })).filter(x => x.rem > 0);
      if (!lines.length) { toast('همه کالاهای این حواله بارگیری شده‌اند'); return; }
      const viewOv = (function () { const kids = document.body.children; for (let i = kids.length - 1; i >= 0; i--) { const el = kids[i]; if (el.tagName === 'DIV' && el.style && el.style.position === 'fixed' && el.style.zIndex === '100003') return el; } return null; })();
      const ov = document.createElement('div');
      ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:100005;display:flex;align-items:flex-end;justify-content:center';
      ov.innerHTML = '<div style="background:#fff;border-radius:18px 18px 0 0;padding:16px;width:100%;max-width:560px;max-height:92vh;overflow:auto;direction:rtl"><div style="font-weight:700;color:#000000;font-size:16px">بارگیری ماشین برای حواله ' + esc(wb.no) + '</div>' +
        '<div style="font-size:12px;color:#373737;margin:4px 0 8px">فقط تعداد همین ماشین را بنویسید؛ باقی‌مانده برای ماشین بعدی می‌ماند.</div>' +
        '<div class="row"><input id="tpDriver" placeholder="نام راننده" value="' + esc(wb.driverName || '') + '"><input id="tpPhone" placeholder="تلفن راننده" value="' + esc(wb.driverPhone || '') + '"></div>' +
        '<input id="tpVehicle" placeholder="ماشین / پلاک" value="' + esc(wb.driverInfo || '') + '" style="margin-top:6px">' +
        lines.map(x => '<div style="display:flex;gap:6px;align-items:center;padding:6px 0;border-bottom:1px solid var(--ds-line)"><div style="flex:1;font-size:13px">' + esc(((state.items || []).find(i => i.id === x.l.itemId) || {}).name || x.l.name || '') + '<div class="muted">باقی‌مانده: ' + faNum(x.rem, 0) + ' کارتن</div></div><input type="number" min="0" max="' + x.rem + '" step="1" data-li="' + x.idx + '" value="0" style="width:90px"></div>').join('') +
        '<div style="display:flex;gap:8px;margin-top:12px"><button id="tpSave" class="btn btn-primary" style="flex:1">امضا و ثبت بارگیری</button><button id="tpCancel" class="btn btn-outline" style="flex:1">انصراف</button></div></div>';
      document.body.appendChild(ov);
      ov.querySelector('#tpCancel').onclick = () => ov.remove();
      ov.querySelector('#tpSave').onclick = () => {
        const picks = []; let bad = false;
        ov.querySelectorAll('input[data-li]').forEach(inp => {
          const idx = Number(inp.dataset.li), n = Math.floor(Number(inp.value) || 0);
          if (n > 0) { if (n > tripRemaining_(wb, idx)) bad = true; picks.push({ idx: idx, n: n }); }
        });
        if (bad) { toast('تعداد بیشتر از باقی‌مانده است'); return; }
        if (!picks.length) { toast('تعداد بارگیری این ماشین را وارد کنید'); return; }
        const driver = ov.querySelector('#tpDriver').value.trim(), phone = ov.querySelector('#tpPhone').value.trim(), vehicle = ov.querySelector('#tpVehicle').value.trim();
        ov.remove();
        openSigPad_(sig => {
          wb.trips = wb.trips || [];
          const trip = { id: uid(), at: new Date().toISOString(), date: todayISO(), time: nowTime(), driver: driver, phone: phone, vehicle: vehicle, lines: picks.map(p => ({ idx: p.idx, cartons: p.n, itemId: wb.items[p.idx].itemId })), sig: sig };
          picks.forEach(p => { wb.items[p.idx].loaded = (Number(wb.items[p.idx].loaded) || 0) + p.n; });
          wb.trips.push(trip);
          if (!saveState()) { renderAll(); return; }
          renderAll(); toast('بارگیری ثبت شد؛ خوشه خو 🚚');
          if (viewOv && viewOv.parentNode) viewOv.remove();
          openWaybillView(wb.id);
        });
      };
    }
    function deleteTrip_(wbId, tripId) {
      const wb = state.waybills.find(w => w.id === wbId); if (!wb) return;
      const t = (wb.trips || []).find(x => x.id === tripId); if (!t) return;
      if (!confirm('این بارگیری حذف شود؟ (تعداد به باقی‌مانده برمی‌گردد)')) return;
      t.lines.forEach(l => { const line = wb.items[l.idx]; if (line) line.loaded = Math.max(0, (Number(line.loaded) || 0) - l.cartons); });
      wb.trips = wb.trips.filter(x => x.id !== tripId); if (!saveState()) { renderAll(); return false; } renderAll();
      // بستن پنجرهٔ قبلی پیش از باز کردن مجدد تا مودال‌ها روی هم انباشته نشوند
      const kids = Array.from(document.body.children);
      for (let i = kids.length - 1; i >= 0; i--) {
        const el = kids[i];
        if (el.tagName === 'DIV' && el.style && el.style.position === 'fixed' && el.querySelector && el.querySelector('#wvClose')) {
          el.remove();
          break;
        }
      }
      openWaybillView(wb.id);
    }
    function tripBlockHtml_(wb) {
      const trips = wb.trips || [];
      const rem = (wb.items || []).reduce((s, l) => s + Math.max(0, (Number(l.cartons) || 0) - (Number(l.loaded) || 0)), 0);
      return '<div style="border:1px solid var(--ds-gold);background:var(--ds-gold-soft);border-radius:12px;padding:10px;margin-bottom:10px">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px"><b style="color:var(--ds-gold-ink)">بارگیری‌ها (' + faNum(trips.length, 0) + ' ماشین)</b><button class="btn btn-primary btn-sm" onclick="openTripModal(\'' + escJsAttr(wb.id) + '\')">+ ثبت بارگیری ماشین</button></div>' +
        '<div style="font-size:12px;margin-top:4px">باقی‌مانده برای بارگیری: <b>' + faNum(rem, 0) + '</b> کارتن</div>' +
        (trips.length ? trips.map((t, i) => '<div style="margin-top:8px;padding:8px;background:var(--ds-surface);border-radius:10px;border:1px solid var(--ds-gold)"><div style="display:flex;justify-content:space-between;font-size:12px"><b>ماشین ' + faNum(i + 1, 0) + '</b><span>' + esc(t.date || '') + ' ' + esc(t.time || '') + '</span></div><div style="font-size:12px;color:#373737">راننده: ' + esc(t.driver || '—') + ' · ' + esc(t.phone || '') + ' · ' + esc(t.vehicle || '') + '</div><div style="font-size:12px;margin-top:3px">' + t.lines.map(l => esc(((state.items || []).find(i => i.id === l.itemId) || {}).name || '') + ' × ' + fmtC(l.cartons)).join('، ') + '</div>' + (t.sig ? '<div style="margin-top:4px"><img src="' + esc(t.sig) + '" style="height:50px;background:#fff;border:1px solid #EEF1EE;border-radius:6px">' + (t.driver ? '<div style="font-size:11px;color:#373737;margin-top:2px">امضای راننده: ' + esc(t.driver) + '</div>' : '') + '</div>' : '') + '<div style="text-align:left"><button class="btn btn-outline btn-sm" onclick="deleteTrip_(\'' + escJsAttr(wb.id) + '\',\'' + escJsAttr(t.id) + '\')">حذف</button></div></div>').join('') : '<div style="font-size:12px;color:var(--muted);margin-top:6px">هنوز بارگیری ثبت نشده است.</div>') +
        '</div>';
    }
    (function () {
      const orig = openWaybillView;
      openWaybillView = function (id) {
        orig(id);
        const ov = document.body.lastElementChild; const wb = state.waybills.find(w => w.id === id); if (!ov || !wb) return;
        const box = ov.firstElementChild; if (!box) return;
        box.insertAdjacentHTML('afterbegin', tripBlockHtml_(wb));
      };
    })();

    function showMore(which) {
      ['recon','cash','shift','book','import','pick','sizeref','returns','monthly','whmap'].forEach(k => { const el = document.getElementById('more-' + k); if (el) el.style.display = k === which ? 'block' : 'none'; });
      if (which === 'cash') renderCash();
      if (which === 'shift') renderShifts();
      if (which === 'pick') renderPick();
      if (which === 'sizeref') sizeRefRender();
      if (which === 'returns') renderReturns();
      if (which === 'monthly') renderMonthly();
      if (which === 'whmap') renderWhMap();
    }
    function saveBookEntry() {
      const type = document.getElementById('bookType').value;
      const name = document.getElementById('bookName').value.trim();
      const phone = document.getElementById('bookPhone').value.trim();
      if (!name) { toast('نام را وارد کنید'); return; }
      state.book = state.book || { drivers: {}, colleagues: {}, customers: {} };
      const key = type === 'customer' ? 'customers' : (type === 'driver' ? 'drivers' : 'colleagues');
      state.book[key] = state.book[key] || {}; state.book[key][name] = { phone };
      if (!saveState()) { renderBook(); return false; }
      renderBook();
      document.getElementById('bookName').value = ''; document.getElementById('bookPhone').value = '';
      toast('شماره ذخیره شد');
    }
    function renderBook() {
      const q = (document.getElementById('bookSearch')?.value || '').trim().toLowerCase();
      const book = state.book || { drivers: {}, colleagues: {} };
      const drivers = {}, cols = {};
      state.waybills.forEach(w => {
        if (w.driverName) {
          drivers[w.driverName] = drivers[w.driverName] || { cities: new Set(), phone: '' };
          if (w.city) drivers[w.driverName].cities.add(w.city);
          if (w.driverPhone) drivers[w.driverName].phone = w.driverPhone;
        }
        if (w.colleague) cols[w.colleague] = cols[w.colleague] || { phone: '' };
      });
      Object.keys(book.drivers || {}).forEach(n => { drivers[n] = drivers[n] || { cities: new Set(), phone: '' }; if (book.drivers[n].phone) drivers[n].phone = book.drivers[n].phone; });
      Object.keys(book.colleagues || {}).forEach(n => { cols[n] = cols[n] || { phone: '' }; if (book.colleagues[n].phone) cols[n].phone = book.colleagues[n].phone; });
      const custs = {};
      state.waybills.forEach(w => { if (w.customer) { custs[w.customer] = custs[w.customer] || { phone: '' }; if (w.phone) custs[w.customer].phone = w.phone; } });
      Object.keys(book.customers || {}).forEach(n => { custs[n] = custs[n] || { phone: '' }; if ((book.customers[n] || {}).phone) custs[n].phone = book.customers[n].phone; });
      const hit = (n, extra) => !q || String(n).toLowerCase().includes(q) || String(extra || '').toLowerCase().includes(q);
      const rowHtml = (name, phone, extra) => '<div style="display:flex;justify-content:space-between;gap:8px;padding:8px 0;border-bottom:1px solid #E1E5E1"><div><b>' + esc(name) + '</b>' + (extra ? '<div style="font-size:12px;color:#373737">' + esc(extra) + '</div>' : '') + '</div>' +
        '<div style="text-align:left;white-space:nowrap">' + (phone ? '<a href="tel:' + esc(phone) + '" style="text-decoration:none;font-weight:700">📱 ' + esc(phone) + '</a>' : '<span style="color:#666666">بدون شماره</span>') + footLogoHtml() + '</div></div>';
      let html = '<h4 style="margin:6px 0;color:#000000">مشتریان</h4>';
      Object.keys(custs).sort().forEach(n => { if (hit(n, custs[n].phone)) html += rowHtml(n, custs[n].phone, ''); });
      html += '<h4 style="margin:12px 0 6px;color:#000000">رانندگان</h4>';
      Object.keys(drivers).sort().forEach(n => {
        const cities = [...drivers[n].cities].join('، ');
        if (hit(n, cities + ' ' + drivers[n].phone)) html += rowHtml(n, drivers[n].phone, cities ? 'شهرهای رفته‌شده: ' + cities : '');
      });
      html += '<h4 style="margin:12px 0 6px;color:#000000">همکاران</h4>';
      Object.keys(cols).sort().forEach(n => { if (hit(n, cols[n].phone)) html += rowHtml(n, cols[n].phone, ''); });
      document.getElementById('bookList').innerHTML = html || '<div class="empty">چیزی پیدا نشد</div>';
    }

    function fillKeepers() {
      const sel = document.getElementById('shiftKeeper'); if (!sel) return;
      const names = [state.settings.keeper1, state.settings.keeper2, state.settings.manager].filter(Boolean);
      sel.innerHTML = names.length ? names.map(n => '<option value="' + esc(n) + '">' + esc(n) + '</option>').join('') : '<option value="">نام انباردارها را در تنظیمات بنویسید</option>';
    }

    /* ---------- مغایرت (فقط متراژ) ---------- */
    function runRecon(input) {
      const f = input.files && input.files[0]; if (!f) return;
      if (typeof XLSX === 'undefined') return withXlsx(() => runRecon(input));
      const reader = new FileReader();
      reader.onload = e => {
        try {
          const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
          const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
          const normK = s => toEnNum(String(s ?? '')).replace(/[\s\u200c\u200f]/g, '').trim().toUpperCase().replace(/[يى]/g, 'ی').replace(/ك/g, 'ک');
          const hr = rows.findIndex(r => r.some(c => /کد|نام/.test(String(c))) && r.some(c => /متر|موجودی/.test(String(c))));
          if (hr < 0) { toast('سرستون کد/نام و متراژ در فایل پیدا نشد'); return; }
          const head = rows[hr].map(c => String(c));
          const cCode = head.findIndex(c => /کد/.test(c));
          const cName = head.findIndex(c => /نام/.test(c));
          const cGrade = head.findIndex(c => /گرید|درجه/.test(c));
          const cM = head.findIndex(c => /متر|موجودی/.test(c));
          if (cM < 0 || (!document.getElementById('reconByName')?.checked && cCode < 0) || (document.getElementById('reconByName')?.checked && cName < 0)) {
            toast('ستون شناسه و متراژ فایل کامل نیست'); return;
          }
          const byName = !!document.getElementById('reconByName')?.checked;
          const keyFor = (code, name, grade) => byName
            ? normK(name) + (cGrade >= 0 ? '|' + normK(grade) : '')
            : normK(code) + (cGrade >= 0 ? '|' + normK(grade) : '');
          const sys = new Map();
          (state.items || []).forEach(item => {
            const key = keyFor(item.code, item.name, item.grade);
            if (!key.replace('|', '')) return;
            if (!sys.has(key)) sys.set(key, { code: byName ? key : item.code, name: item.name || '', size: item.size || '', grade: gradeShow(item.grade), stockM2: 0 });
            sys.get(key).stockM2 += Number(item.stockM2) || 0;
          });
          const acct = new Map();
          rows.slice(hr + 1).forEach(row => {
            const code = cCode >= 0 ? row[cCode] : '';
            const name = cName >= 0 ? row[cName] : '';
            const grade = cGrade >= 0 ? row[cGrade] : '';
            const key = keyFor(code, name, grade);
            const raw = numFa(row[cM] ?? '');
            if (!key.replace('|', '') || !String(raw).trim()) return;
            const value = Number(raw);
            if (!Number.isFinite(value)) return;
            acct.set(key, (acct.get(key) || 0) + value);
          });
          let sysTotal = 0, acctTotal = 0;
          sys.forEach(row => { sysTotal += row.stockM2; });
          acct.forEach(value => { acctTotal += value; });
          const keys = new Set([...sys.keys(), ...acct.keys()]);
          const diffs = [];
          keys.forEach(key => {
            const item = sys.get(key), systemStock = item ? item.stockM2 : 0, accountStock = acct.get(key) || 0;
            const diff = +(systemStock - accountStock).toFixed(2);
            if (Math.abs(diff) > 0.009 || !item) diffs.push({ code: item ? item.code : (byName ? '' : key.split('|')[0]), name: item ? item.name : '', size: item ? item.size : '', sys: systemStock, acct: accountStock, diff, key, missingSystem: !item });
          });
          const onlyAcct = [...acct.keys()].filter(key => !sys.has(key));
          const onlySystem = [...sys.keys()].filter(key => !acct.has(key));
          window._reconResult = { diffs, onlyAcct, onlySystem, sysTotal, acctTotal, file: f.name };
          const sign = v => (v > 0 ? '+' : '') + faNum(v);
          const rowsHtml = diffs.map(d => '<tr><td>' + esc(d.code) + '</td><td style="text-align:right">' + esc(d.name || (d.missingSystem ? 'در سیستم نیست' : '')) + '</td><td>' + faNum(d.sys) + '</td><td>' + faNum(d.acct) + '</td><td style="font-weight:700;color:' + (d.diff < 0 ? '#b42318' : '#15803d') + '">' + sign(d.diff) + '</td></tr>').join('');
          document.getElementById('reconOut').innerHTML =
            '<div style="font-size:13px">ستون شناسه: <b>' + esc(head[byName ? cName : cCode]) + '</b> · ستون متراژ: <b>' + esc(head[cM]) + '</b></div>' +
            '<div style="margin:8px 0">اختلاف‌ها: <b>' + faNum(diffs.length, 0) + '</b> ردیف · جمع سیستم: <b>' + faNum(sysTotal) + '</b> · جمع حسابداری: <b>' + faNum(acctTotal) + '</b></div>' +
            (diffs.length ? '<div style="overflow-x:auto"><table style="width:100%;font-size:12px;text-align:center"><thead><tr><th>کد</th><th>نام</th><th>سیستم</th><th>حسابداری</th><th>اختلاف</th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div>' : '<div>مغایرتی نیست.</div>') +
            (onlyAcct.length ? '<div style="margin-top:8px;color:var(--ds-danger)">فقط در حسابداری: ' + esc(onlyAcct.map(k => k.replace('|', ' / ')).join('، ')) + '</div>' : '') +
            (onlySystem.length ? '<div style="margin-top:8px;color:var(--ds-warn)">فقط در سیستم: ' + esc(onlySystem.map(k => k.replace('|', ' / ')).join('، ')) + '</div>' : '') +
            '<button class="btn btn-primary btn-block" style="margin-top:10px" onclick="printRecon()">چاپ / PDF گزارش مغایرت</button>';
        } catch (err) { console.error(err); toast('خواندن فایل مغایرت ناموفق بود: ' + (err.message || '')); }
        finally { input.value = ''; }
      };
      reader.readAsArrayBuffer(f);
    }
    function printRecon() {
      const r = window._reconResult; if (!r) return;
      const td = 'border:1px solid #E1E5E1;padding:5px;text-align:center';
      const rows = r.diffs.map(d => '<tr><td style="' + td + '">' + esc(d.code) + '</td><td style="' + td + ';text-align:right">' + esc(d.name) + '</td><td style="' + td + '">' + esc(d.size) + '</td><td style="' + td + '">' + faNum(d.sys) + '</td><td style="' + td + '">' + faNum(d.acct) + '</td><td style="' + td + ';font-weight:700">' + (d.diff > 0 ? '+' : '') + faNum(d.diff) + '</td></tr>').join('');
      const th = 'border:1px solid #000000;padding:6px;background:#151515;color:#fff';
      printHtmlNow('<div style="font-family:Vazirmatn,Tahoma,sans-serif;direction:rtl;padding:10px">' + receiptHeaderHtml('مغایرت متراژ با حسابداری', null, 'تاریخ', '') +
        '<div style="margin:10px 2px;font-size:12px">فایل: ' + esc(r.file) + ' · اختلاف = سیستم − حسابداری</div>' +
        (r.onlyAcct && r.onlyAcct.length ? '<div>فقط در حسابداری: ' + esc(r.onlyAcct.join('، ')) + '</div>' : '') + (r.onlySystem && r.onlySystem.length ? '<div>فقط در سیستم: ' + esc(r.onlySystem.join('، ')) + '</div>' : '') +
        '<table style="width:100%;border-collapse:collapse;font-size:11px"><thead><tr><th style="' + th + '">کد</th><th style="' + th + '">نام</th><th style="' + th + '">سایز</th><th style="' + th + '">سیستم</th><th style="' + th + '">حسابداری</th><th style="' + th + '">اختلاف</th></tr></thead><tbody>' + (rows || '<tr><td colspan="6" style="' + td + '">مغایرتی نیست</td></tr>') + '</tbody></table></div>');
    }

    /* ---------- صندوق (تومان) ---------- */
    const CASH_LABEL = { 'in-barbari': 'دریافت از باربری', 'in-pallet': 'فروش پالت خالی', 'in-other': 'سایر دریافت', 'out-forklift': 'پرداخت لیفتراک / چرثقیل', 'out-breakfast': 'صبحانه / هزینه انبار', 'out-other': 'سایر پرداخت' };
    function cashIsIn(t) { return t.startsWith('in-'); }
    function cashTypeChanged() {
      const t = document.getElementById('cashType').value;
      document.getElementById('cashPalletBox').style.display = t === 'in-pallet' ? 'flex' : 'none';
    }
    function addCash() {
      const t = document.getElementById('cashType').value;
      const amountInput = document.getElementById('cashAmount').value;
      const parsedAmount = parseTomanAmount_(amountInput);
      let amount = parsedAmount || 0;
      let note = document.getElementById('cashNote').value.trim();
      if (String(amountInput || '').trim() && parsedAmount === null) { toast('مبلغ را با ارقام و جداکننده هزارگان معتبر وارد کنید'); return; }
      if (t === 'in-pallet') {
        const q = parseFloat(toEnNum(document.getElementById('cashPalletQty').value)) || 0;
        const priceInput = document.getElementById('cashPalletPrice').value;
        const pr = parseTomanAmount_(priceInput);
        if (String(priceInput || '').trim() && pr === null) { toast('قیمت پالت را با ارقام معتبر وارد کنید'); return; }
        if (q > 0 && pr > 0) { amount = q * pr; note = (note ? note + ' — ' : '') + faNum(q, 0) + ' پالت × ' + faNum(pr, 0); }
      }
      if (amount <= 0) { toast('مبلغ را وارد کنید'); return; }
      const date = document.getElementById('cashDate').value || todayISO();
      state.cash = state.cash || [];
      const palQ = t === 'in-pallet' ? (parseFloat(toEnNum(document.getElementById('cashPalletQty').value)) || 0) : 0;
      const palP = t === 'in-pallet' ? (parseTomanAmount_(document.getElementById('cashPalletPrice').value) || 0) : 0;
      state.cash.push({ id: uid(), date, type: t, amount, note, qty: palQ, price: palP });
      if (!saveState()) return false;
      renderCash();
      document.getElementById('cashAmount').value = ''; document.getElementById('cashNote').value = '';
      document.getElementById('cashPalletQty').value = ''; document.getElementById('cashPalletPrice').value = '';
      toast('ثبت شد');
    }
    function cashBalanceUntil(month) {
      return (state.cash || []).filter(c => !month || c.date <= month + '-31').reduce((s, c) => s + (cashIsIn(c.type) ? c.amount : -c.amount), 0);
    }
    function renderCash() {
      const month = document.getElementById('cashMonth').value || todayISO().slice(0, 7);
      if (!document.getElementById('cashMonth').value) document.getElementById('cashMonth').value = month;
      if (!document.getElementById('cashDate').value) document.getElementById('cashDate').value = todayISO();
      const inMonth = (state.cash || []).filter(c => c.date.startsWith(month));
      const sumT = t => inMonth.filter(c => c.type === t).reduce((s, c) => s + c.amount, 0);
      const pal = inMonth.filter(c => c.type === 'in-pallet');
      const palQty = pal.reduce((s, c) => { return s + (Number(c.qty) || 0); }, 0);
      const totalIn = inMonth.filter(c => cashIsIn(c.type)).reduce((s, c) => s + c.amount, 0);
      const totalOut = inMonth.filter(c => !cashIsIn(c.type)).reduce((s, c) => s + c.amount, 0);
      document.getElementById('cashSummary').innerHTML =
        '<div style="font-size:13px;line-height:2">دریافت از باربری: <b>' + faNum(sumT('in-barbari')) + '</b><br>' +
        'فروش پالت خالی: <b>' + faNum(sumT('in-pallet')) + '</b> (' + faNum(palQty, 0) + ' پالت)<br>' +
        'پرداخت لیفتراک / چرثقیل: <b>' + faNum(sumT('out-forklift')) + '</b><br>' +
        'صبحانه / هزینه انبار: <b>' + faNum(sumT('out-breakfast')) + '</b><br>' +
        '<span style="color:#15803d">جمع دریافتی ماه: <b>' + faNum(totalIn) + '</b></span> · <span style="color:#b42318">جمع پرداختی ماه: <b>' + faNum(totalOut) + '</b></span><br>' +
        '<b>موجودی صندوق تا پایان ماه: ' + faNum(cashBalanceUntil(month)) + ' تومان</b></div>';
      const list = (state.cash || []).slice().sort((a, b) => b.date.localeCompare(a.date));
      document.getElementById('cashList').innerHTML = list.length ? list.map(c => '<div style="display:flex;justify-content:space-between;align-items:center;padding:7px 0;border-bottom:1px solid #EEF1EE;font-size:13px"><div>' + dateTextOf(c.date) + ' · ' + esc(CASH_LABEL[c.type] || c.type) + (c.note ? '<div class="muted" style="font-size:11px">' + esc(c.note) + '</div>' : '') + '</div><div style="white-space:nowrap;font-weight:700;color:' + (cashIsIn(c.type) ? '#15803d' : '#b42318') + '">' + (cashIsIn(c.type) ? '+' : '−') + faNum(c.amount) + ' <button class="del" onclick="deleteCash(\'' + escJsAttr(c.id) + '\')">✕</button></div></div>').join('') : '<div class="muted">هنوز تراکنشی ثبت نشده</div>';
    }
    function deleteCash(id) {
      if (!confirm('این تراکنش حذف شود؟')) return;
      state.cash = (state.cash || []).filter(c => c.id !== id);
      if (!saveState()) { renderCash(); return false; }
      renderCash();
    }
    function printCashMonth() {
      const month = document.getElementById('cashMonth').value || todayISO().slice(0, 7);
      const inMonth = (state.cash || []).filter(c => c.date.startsWith(month)).sort((a, b) => a.date.localeCompare(b.date));
      const td = 'border:1px solid #E1E5E1;padding:5px;text-align:center';
      const rows = inMonth.map(c => '<tr><td style="' + td + '">' + dateTextOf(c.date) + '</td><td style="' + td + '">' + esc(CASH_LABEL[c.type] || c.type) + '</td><td style="' + td + ';text-align:right">' + esc(c.note || '') + '</td><td style="' + td + ';color:' + (cashIsIn(c.type) ? '#15803d' : '#b42318') + '">' + (cashIsIn(c.type) ? '+' : '−') + faNum(c.amount) + '</td></tr>').join('');
      const sumT = t => inMonth.filter(c => c.type === t).reduce((s, c) => s + c.amount, 0);
      const totalIn = inMonth.filter(c => cashIsIn(c.type)).reduce((s, c) => s + c.amount, 0);
      const totalOut = inMonth.filter(c => !cashIsIn(c.type)).reduce((s, c) => s + c.amount, 0);
      const th = 'border:1px solid #000000;padding:6px;background:#151515;color:#fff';
      printHtmlNow('<div style="font-family:Vazirmatn,Tahoma,sans-serif;direction:rtl;padding:10px">' + receiptHeaderHtml('گزارش ماهانه صندوق', month + '-01', 'ماه', '') +
        '<table style="width:100%;border-collapse:collapse;font-size:11px;margin-top:10px"><thead><tr><th style="' + th + '">تاریخ</th><th style="' + th + '">نوع</th><th style="' + th + '">توضیح</th><th style="' + th + '">مبلغ (تومان)</th></tr></thead><tbody>' + (rows || '<tr><td colspan="4" style="' + td + '">تراکنشی نیست</td></tr>') + '</tbody></table>' +
        '<div style="margin-top:12px;font-size:13px;line-height:2">دریافت از باربری: <b>' + faNum(sumT('in-barbari')) + '</b> · فروش پالت خالی: <b>' + faNum(sumT('in-pallet')) + '</b><br>پرداخت لیفتراک / چرثقیل: <b>' + faNum(sumT('out-forklift')) + '</b> · صبحانه / هزینه انبار: <b>' + faNum(sumT('out-breakfast')) + '</b><br>جمع دریافتی: <b>' + faNum(totalIn) + '</b> · جمع پرداختی: <b>' + faNum(totalOut) + '</b><br><b>موجودی صندوق پایان ماه: ' + faNum(cashBalanceUntil(month)) + ' تومان</b></div></div>');
    }

    /* ---------- ساعت کار انباردارها ---------- */
    function addShift() {
      const keeper = document.getElementById('shiftKeeper').value;
      if (!keeper) { toast('اول نام انباردارها را در تنظیمات بنویسید'); return; }
      const date = document.getElementById('shiftDate').value || todayISO();
      const tin = document.getElementById('shiftIn').value, tout = document.getElementById('shiftOut').value;
      if (!tin || !tout) { toast('ساعت ورود و خروج را وارد کنید'); return; }
      state.shifts = state.shifts || [];
      state.shifts.push({ id: uid(), date, keeper, tin, tout, loads: Number(document.getElementById('shiftLoads').value) || 0 });
      if (!saveState()) { renderShifts(); return false; }
      renderShifts(); toast('ثبت شد');
    }
    function hoursBetween(a, b) { const [h1, m1] = a.split(':').map(Number), [h2, m2] = b.split(':').map(Number); let m = (h2 * 60 + m2) - (h1 * 60 + m1); if (m < 0) m += 1440; return m; }
    function renderShifts() {
      loadShiftNote();
      fillKeepers();
      if (!document.getElementById('shiftDate').value) document.getElementById('shiftDate').value = todayISO();
      if (!document.getElementById('shiftReportDate').value) document.getElementById('shiftReportDate').value = todayISO();
      const d = document.getElementById('shiftReportDate').value;
      const list = (state.shifts || []).filter(s => s.date === d);
      document.getElementById('shiftList').innerHTML = list.length ? list.map(s => '<div style="padding:6px 0;border-bottom:1px solid #EEF1EE;font-size:13px"><b>' + esc(s.keeper) + '</b> · ورود ' + esc(s.tin) + ' · خروج ' + esc(s.tout) + ' · ' + faNum(hoursBetween(s.tin, s.tout) / 60) + ' ساعت · بارگیری: ' + faNum(s.loads, 0) + ' <button class="del" onclick="deleteShift(\'' + escJsAttr(s.id) + '\')">✕</button></div>').join('') : '<div class="muted">برای این روز ثبتی نیست</div>';
    }
    function deleteShift(id) {
      state.shifts = (state.shifts || []).filter(s => s.id !== id);
      if (!saveState()) { renderShifts(); return false; }
      renderShifts();
    }
    function saveShiftNote() {
      state.shiftNotes = state.shiftNotes || {};
      state.shiftNotes[document.getElementById('shiftReportDate').value || todayISO()] = document.getElementById('shiftNote').value || '';
      if (!saveState()) { loadShiftNote(); return false; }
    }
    function loadShiftNote() {
      const el = document.getElementById('shiftNote'); if (!el) return;
      el.value = (state.shiftNotes || {})[document.getElementById('shiftReportDate').value || todayISO()] || '';
    }
    function printShiftDay() {
      const d = document.getElementById('shiftReportDate').value || todayISO();
      const people = [
        { name: state.settings.keeper1 || 'انباردار ۱', role: 'انباردار' },
        { name: state.settings.keeper2 || 'انباردار ۲', role: 'انباردار' },
        { name: state.settings.manager || 'مسئول انبار', role: 'مسئول انبار' },
      ];
      const td = 'border:1px solid #E1E5E1;padding:7px;text-align:center';
      const rows = people.map((p, idx) => {
        const sh = (state.shifts || []).filter(s => s.date === d && s.keeper === p.name)[0];
        const hrs = sh ? faNum(+(hoursBetween(sh.tin, sh.tout) / 60).toFixed(2)) : '—';
        return '<tr><td style="' + td + '">' + (idx + 1) + '</td><td style="' + td + ';text-align:right">' + esc(p.name) + '</td><td style="' + td + '">' + esc(p.role) + '</td>' +
          '<td style="' + td + '">' + (sh ? esc(sh.tin) : '—') + '</td><td style="' + td + '">' + (sh ? esc(sh.tout) : '—') + '</td>' +
          '<td style="' + td + '">' + hrs + '</td><td style="' + td + '">' + (sh ? faNum(sh.loads || 0, 0) : '—') + '</td></tr>';
      }).join('');
      const th = 'border:1px solid #000000;padding:7px;background:#151515;color:#fff';
      const note = (state.shiftNotes || {})[d] || '';
      const blank = Array.from({ length: 15 }, (_, k) => '<tr><td style="border:1px solid #E1E5E1;height:26px;width:34px;text-align:center;color:#666666">' + faNum(k + 1, 0) + '</td><td style="border:1px solid #E1E5E1"></td></tr>').join('');
      const html = '<div style="font-family:Vazirmatn,Tahoma,sans-serif;direction:rtl;background:#fff;color:#000000;padding:10px">' +
        receiptHeaderHtml('گزارش کار انبار', d, 'تاریخ', '', false) +
        '<table style="width:100%;border-collapse:collapse;font-size:12px;margin-top:12px"><thead><tr><th style="' + th + '">ردیف</th><th style="' + th + '">نام</th><th style="' + th + '">نقش</th><th style="' + th + '">ساعت ورود</th><th style="' + th + '">ساعت خروج</th><th style="' + th + '">ساعت کار</th><th style="' + th + '">تعداد بارگیری</th></tr></thead><tbody>' + rows + '</tbody></table>' +
        (note ? '<div style="margin-top:12px;padding:8px 10px;border:1px solid #E1E5E1;border-radius:8px;white-space:pre-line;font-size:12px"><b>یادداشت:</b><br>' + esc(note) + '</div>' : '') +
        '<div style="margin-top:14px;font-weight:700;font-size:13px">عملکرد روز (دستی)</div>' +
        '<table style="width:100%;border-collapse:collapse;margin-top:6px">' + blank + '</table>' +
        footLogoHtml() + '</div>';
      printHtmlNow(html);
    }

    function printDigits_(html) {
      return digitsAreLatin_() ? toLatinDigits_(html) : String(html == null ? '' : html);
    }
    window.printDigits_ = printDigits_;

    function printHtmlNow(html) {
      html = printDigits_(html);
      let st = document.getElementById('printCss');
      if (!st) { st = document.createElement('style'); st.id = 'printCss'; document.head.appendChild(st); }
      st.textContent = '@media print { html, body, body.theme-dark, #receipt { color:#000000 !important; font-family:' + ((state.settings.font && state.settings.font.family) || 'Vazirmatn, Tahoma, sans-serif') + ' !important; font-size:' + ((state.settings.font && state.settings.font.size) || 14) + 'px !important; background:#fff !important; }' +
        ' body, body.theme-dark { background:#fff !important; } body > *:not(#receipt) { display:none !important; }' +
        ' #receipt { display:block !important; position:static !important; width:100% !important; min-height:0 !important; background:#fff !important; color:#000000 !important; padding:0 !important; }' +
        ' #receipt .bw, #receipt .bw > div { background:#fff !important; color:#000000 !important; }' +
        ' #receipt .lh { background:#000000 !important; color:#EEF1EE !important; border-radius:0 !important; border-bottom:2px solid #7E7E7E !important; }' +
        ' #receipt table { width:100% !important; max-width:100% !important; table-layout:auto !important; border-collapse:collapse !important; background:#fff !important; color:#000000 !important; }' +
        ' #receipt tbody td, #receipt tfoot td { background:#fff !important; color:#000000 !important; border-color:#E1E5E1 !important; overflow-wrap:anywhere; }' +
        ' #receipt thead th { background:#151515 !important; color:#B8B4AB !important; border-color:#121212 !important; }' +
        ' #receipt img { background:transparent !important; }' +
        ' #receipt img.wm { opacity: 0.13 !important; filter:none !important; -webkit-filter:none !important; mix-blend-mode:normal !important; }' +
        ' @page { size:A4; margin:10mm; background:#fff; } * { -webkit-print-color-adjust:exact !important; print-color-adjust:exact !important; } tr { page-break-inside:avoid; } }';
      st.textContent += tblCss();
      st.textContent += '.lh, .lh * { color: ' + (state.settings.letterColor || '#989898') + ' !important; }';
      st.textContent += '.dband span, .dband div { color: inherit !important; }';
      st.textContent += '.header-title, .header-title * { color: ' + (state.settings.appHeaderColor || '#ffffff') + ' !important; }';
      st.textContent += '.dband, .dband * { color: ' + ((state.settings.dStyle||{}).bandText || '#ffffff') + ' !important; } #receipt .dsize, #receipt .dsize td { background-color: ' + ((state.settings.dStyle||{}).sizeBg || '#F6F7F5') + ' !important; color: ' + ((state.settings.dStyle||{}).sizeText || '#0C0C0C') + ' !important; } #receipt .dhead th, #receipt .dhead td { color: ' + ((state.settings.dStyle||{}).headText || '#ffffff') + ' !important; }';
      // رسید حواله خروجی در چاپ همیشه سفید/مشکی است، حتی در تم شب و با تنظیمات رنگ سربرگ
      st.textContent += '@media print { #receipt .wb-paper-out, #receipt .wb-paper-out *, #receipt .wb-paper-out .lh, #receipt .wb-paper-out .lh * { background:#ffffff !important; color:#000000 !important; border-color:#000000 !important; filter:none !important; } #receipt .wb-paper-out img { background:#ffffff !important; } #receipt .wb-paper-out img.wm { opacity:.05 !important; background:transparent !important; } }';
      const el = document.getElementById('receipt');
      el.innerHTML = '<div class="bw">' + html + '</div>';
      el.style.display = 'block';
      setTimeout(() => {
        window.print();
        setTimeout(() => { el.style.display = 'none'; el.innerHTML = ''; }, 800);
      }, 250);
    }
    function printIncoming(rec) { printHtmlNow(buildIncomingHtml(rec)); }
    function saveCustSig(input) {
      const f = input.files && input.files[0];
      if (!f) return;
      input.__done = true; setTimeout(() => { input.value = ''; }, 0);
      compressImage(f, 260, 0.8).then(url => { state.settings.custSig = url; if (!saveState()) return; input.value = ''; toast('امضای دیجیتال ذخیره شد'); storageInfo(); }).catch(() => toast('امضا ذخیره نشد'));
    }
    function saveStockSig(input) {
      const f = input.files && input.files[0];
      if (!f) return;
      input.__done = true; setTimeout(() => { input.value = ''; }, 0);
      compressImage(f, 260, 0.8).then(url => {
        state.settings.stockSig = url; if (!saveState()) return; input.value = ''; toast('امضای مسئول انبار ذخیره شد'); storageInfo();
      }).catch(() => toast('امضا ذخیره نشد'));
    }

    function reviewSummaryText() {
      const items = state.items || [];
      const sale = (state.waybills || []).filter(w => w.kind !== 'return' && w.kind !== 'breakage');
      const brk = (state.waybills || []).filter(w => w.kind === 'breakage');
      const ret = (state.waybills || []).filter(w => w.kind === 'return');
      const totalM2 = items.reduce((s, i) => s + (Number(i.stockM2) || 0), 0);
      const lastW = (state.waybills || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
      const lastBk = Number(localStorage.getItem('lastBackupAt') || 0);
      const lines = [
        'خلاصه اطلاعات انبار — ' + new Date().toLocaleString(calLocale()),
        '────────────────',
        'تعداد کالاها: ' + items.length,
        'جمع متراژ موجودی: ' + totalM2.toFixed(2) + ' متر مربع',
        'حواله‌های خروجی: ' + sale.length,
        'حواله‌های شکستگی: ' + brk.length,
        'برگشتی‌ها: ' + ret.length,
        'حواله‌های ورودی از شرکت: ' + (state.incomings || []).length,
        'ردیف‌های صندوق: ' + (state.cash || []).length,
        'ثبت شیفت انباردارها: ' + (state.shifts || []).length,
        'آخرین حواله: ' + (lastW ? ('#' + lastW.no + ' — ' + lastW.date) : '—'),
        'آخرین پشتیبان: ' + (lastBk ? new Date(lastBk).toLocaleString(calLocale()) : 'هنوز پشتیبان گرفته نشده'),
        '────────────────',
        'بعد از بازیابی، همین خلاصه را دوباره بگیرید و مقایسه کنید.'
      ];
      return lines.join('\n');
    }
    function showReviewSummary() {
      document.getElementById('reviewSummary').textContent = reviewSummaryText();
    }
    function copyReviewSummary() {
      const t = reviewSummaryText();
      showReviewSummary();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(t).then(() => toast('خلاصه کپی شد'), () => toast('کپی انجام نشد؛ متن را از کادر بالا انتخاب کنید'));
      } else { toast('متن خلاصه را از کادر بالا انتخاب و کپی کنید'); }
    }

    function markBackup() { localStorage.setItem('lastBackupAt', String(Date.now())); hideBackupBanner(); }
    function backupChoice() {
      const data = JSON.stringify(state, null, 2);
      const name = 'backup-amin-v4-' + todayISO() + '.json';
      const blob = new Blob([data], { type: 'application/json' });
      const ov = document.createElement('div');
      ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:100001;display:flex;align-items:center;justify-content:center;padding:16px';
      ov.innerHTML = '<div style="background:#fff;border-radius:14px;padding:16px;width:100%;max-width:340px;direction:rtl">' +
        '<div style="font-weight:700;color:#000000;margin-bottom:10px">پشتیبان کامل</div>' +
        '<button id="bkSave" class="btn btn-primary btn-block">ذخیره روی گوشی</button>' +
        '<button id="bkShare" class="btn btn-outline btn-block" style="margin-top:8px">ارسال به ایمیل / Google Drive / تلگرام</button>' +
        '<button id="bkCancel" class="btn btn-outline btn-block" style="margin-top:8px">انصراف</button></div>';
      document.body.appendChild(ov);
      document.getElementById('bkSave').onclick = () => { downloadBlob(blob, name); markBackup(); ov.remove(); toast('پشتیبان روی گوشی ذخیره شد'); };
      document.getElementById('bkCancel').onclick = () => ov.remove();
      document.getElementById('bkShare').onclick = async () => {
        const file = new File([blob], name, { type: 'application/json' });
        if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
          try { await navigator.share({ files: [file], title: 'پشتیبان انبار امین' }); markBackup(); ov.remove(); return; }
          catch (e) { if (e && e.name === 'AbortError') return; }
        }
        downloadBlob(blob, name); markBackup(); ov.remove();
        toast('فایل در Downloads ذخیره شد. از آنجا به ایمیل یا Drive بفرستید');
      };
    }

    function printReceipt(id, isLoading = false) {
      const wb = state.waybills.find(w => w.id === id);
      if (!wb) return;
      printHtmlNow(buildReceiptHtml(wb, isLoading));
    }

    async function generatePDF(htmlContent, filename) {
      if (typeof loadHeavyLibs === "function") await loadHeavyLibs();
      if (typeof html2pdf === "undefined") { toast("کتابخانه PDF هنوز آماده نیست"); return; }
      const temp = document.getElementById('pdf-temp');
      if (!temp) { toast('خطای داخلی PDF'); return null; }

      // Visible-but-offscreen container (z-index:-1 often causes blank canvas)
      temp.innerHTML = htmlContent;
      temp.setAttribute('dir', 'rtl');
      Object.assign(temp.style, {
        position: 'fixed',
        left: '0',
        top: '0',
        width: '794px',
        minHeight: '100px',
        background: '#ffffff',
        color: '#0C0C0C',
        zIndex: '2147483000',
        opacity: '1',
        pointerEvents: 'none',
        overflow: 'visible',
        padding: '0',
        margin: '0'
      });

      temp.style.inset = '0'; temp.style.width = '100%'; temp.style.height = 'auto';
      // Wait for images (logo) to load
      const imgs = Array.from(temp.querySelectorAll('img'));
      await Promise.all(imgs.map(img => {
        if (img.complete && img.naturalWidth > 0) return Promise.resolve();
        return new Promise(resolve => {
          img.onload = resolve;
          img.onerror = resolve;
          setTimeout(resolve, 1500);
        });
      }));
      // Give layout/fonts a moment
      await new Promise(r => setTimeout(r, 200));

      const opt = {
        margin: [10, 10, 10, 10],
        filename: filename || 'report.pdf',
        image: { type: 'jpeg', quality: 0.95 },
        html2canvas: {
          scale: 2,
          useCORS: true,
          allowTaint: true,
          backgroundColor: '#ffffff',
          windowWidth: 794,
          scrollX: 0,
          scrollY: 0,
          logging: false,
          onclone: function(doc) {
            const el = doc.getElementById('pdf-temp');
            if (el) {
              el.style.opacity = '1';
              el.style.position = 'static';
              el.style.background = '#ffffff';
              el.style.color = '#0C0C0C';
            }
            // Force solid colors (no gradient issues)
            doc.querySelectorAll('*').forEach(node => {
              if (node.style) {
                const bg = node.style.background || '';
                if (bg.includes('gradient')) node.style.background = '#000000';
              }
            });
          }
        },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: { mode: ['avoid-all', 'css', 'legacy'] }
      };

      try {
        if (typeof html2pdf === 'undefined') {
          toast('کتابخانه PDF لود نشده — اینترنت را چک کنید');
          temp.innerHTML = '';
          temp.style.opacity = '0';
          return null;
        }
        const blob = await html2pdf().set(opt).from(temp).outputPdf('blob');
        temp.innerHTML = '';
        temp.style.opacity = '0';
        temp.style.zIndex = '-1';
        temp.style.inset = '';
        if (!blob || blob.size < 500) {
          toast('PDF خالی ساخته شد — دوباره تلاش کنید');
          return null;
        }
        return blob;
      } catch (e) {
        console.error('PDF error', e);
        temp.innerHTML = '';
        temp.style.opacity = '0';
        temp.style.zIndex = '-1';
        toast('خطا در ساخت PDF: ' + (e.message || ''));
        return null;
      }
    }

        function shareWaybillPDF(id) {
      const wb = state.waybills.find(w => w.id === id);
      if (!wb) { toast('حواله پیدا نشد'); return; }
      sharePdfFromHtml_(buildReceiptHtml(wb, false), 'حواله-' + wb.no + '.pdf', 'حواله ' + wb.no, () => setTimeout(() => { try { if (window.openCustMsg_) window.openCustMsg_(id); } catch (e) {} }, 400), { paper: true });
    }

    function showSendBar(blob, name, title, onShared) {
      const old = document.getElementById('sendBar'); if (old) old.remove();
      const bar = document.createElement('div');
      bar.id = 'sendBar';
      bar.style.cssText = 'position:fixed;left:12px;right:12px;bottom:86px;z-index:9999;background:#000000;color:#fff;border-radius:12px;padding:12px;box-shadow:0 4px 16px rgba(0,0,0,.3);display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap';
      const txt = document.createElement('span'); txt.textContent = 'PDF ذخیره شد';
      const btn = document.createElement('button'); btn.textContent = 'ارسال فایل';
      btn.style.cssText = 'background:#C5C1BA;color:#0D0D0D;border:0;border-radius:8px;padding:10px 14px;font-weight:700';
      const close = document.createElement('button'); close.textContent = '✕';
      close.style.cssText = 'background:none;border:0;color:#fff;font-size:18px';
      close.onclick = () => bar.remove();
      btn.onclick = async () => {
        const file = new File([blob], name, { type: 'application/pdf' });
        if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
          try { await navigator.share({ files: [file], title: title }); bar.remove(); if (typeof onShared === 'function') { try { onShared(); } catch (e) {} } }
          catch (e) { if (!e || e.name !== 'AbortError') toast('ارسال انجام نشد. فایل در Downloads است'); }
        } else {
          toast('این مرورگر ارسال مستقیم ندارد. فایل را از Downloads بفرستید');
        }
      };
      let msgBtn = null;
      if (typeof onShared === 'function') {
        msgBtn = document.createElement('button'); msgBtn.textContent = '💬 پیام مشتری';
        msgBtn.style.cssText = 'background:#fff;color:#373737;border:0;border-radius:8px;padding:10px 12px;font-weight:700';
        msgBtn.onclick = () => { bar.remove(); try { onShared(); } catch (e) {} };
      }
      bar.append(txt, btn); if (msgBtn) bar.append(msgBtn); bar.append(close);
      document.body.appendChild(bar);
    }

    function downloadBlob(blob, name) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
      URL.revokeObjectURL(a.href);
    }

        function shareDailyPDF() {
      const wrap = document.getElementById('dailyTableWrap');
      if (!wrap || !wrap.innerHTML.trim()) { toast('ابتدا موجودی روزانه را نمایش دهید'); return; }
      const html = '<div style="font-family:Vazirmatn,Tahoma,sans-serif;direction:rtl;background:#fff;color:#000000;padding:8px">' + wrap.innerHTML + '</div>';
      sharePdfFromHtml_(html, 'موجودی-روزانه-' + todayISO() + '.pdf', 'موجودی روزانه');
    }

        function printDaily() {
      const wrap = document.getElementById('dailyTableWrap').innerHTML;
      printHtmlNow('<div style="font-family:Vazirmatn,Tahoma,sans-serif;direction:rtl;background:#fff;color:#000000;padding:8px">' + wrap + '</div>');
    }

    // ==================== SMS / SHARE ====================
    function sendSMS(id) {
      const wb = state.waybills.find(w => w.id === id);
      if (!wb || !wb.phone) { toast('شماره تماس ثبت نشده'); return; }
      let text = state.settings.smsTemplate || DEFAULT_SETTINGS.smsTemplate;
      text = text
        .replace(/\{customer\}/g, wb.customer || '')
        .replace(/\{no\}/g, wb.no || '')
        .replace(/\{address\}/g, state.settings.address || '')
        .replace(/\{map\}/g, state.settings.mapLink || '');
      const url = 'sms:' + wb.phone + '?body=' + encodeURIComponent(text);
      window.location.href = url;
    }

    async function shareText(id) {
      const wb = state.waybills.find(w => w.id === id);
      if (!wb) return;
      let text = state.settings.smsTemplate || DEFAULT_SETTINGS.smsTemplate;
      text = text
        .replace(/\{customer\}/g, wb.customer || '')
        .replace(/\{no\}/g, wb.no || '')
        .replace(/\{address\}/g, state.settings.address || '')
        .replace(/\{map\}/g, state.settings.mapLink || '');
      if (navigator.share) {
        try { await navigator.share({ text }); } catch (e) { /* abort */ }
      } else {
        try {
          await navigator.clipboard.writeText(text);
          toast('متن کپی شد');
        } catch {
          toast('کپی پشتیبانی نمی‌شود');
        }
      }
    }

    // ==================== SETTINGS ====================
    function saveSettings() {
      state.settings.digits = document.getElementById('setDigits')?.value || 'en';
      state.settings.digitsPreferenceVersion = 1;
      try { applyNumLabels_(); } catch (e) {}
      try { digitsLatin_(); } catch (e) {}
      state.settings.calendar = document.getElementById('setCalendar')?.value || 'shamsi';
      state.settings.headerMain = (document.getElementById('setHeaderMain')?.value || '').trim();
      state.settings.headerSub = (document.getElementById('setHeaderSub')?.value || '').trim();
      state.settings.manager = (document.getElementById('setManager')?.value || '').trim();
      state.settings.auditActor = (document.getElementById('setAuditActor')?.value || '').trim();
      state.settings.keeper1 = (document.getElementById('setKeeper1')?.value || '').trim();
      state.settings.keeper2 = (document.getElementById('setKeeper2')?.value || '').trim();
      state.settings.mapLink = document.getElementById('setMap').value.trim();
      state.settings.address = document.getElementById('setAddress').value.trim();
      state.settings.preparer = document.getElementById('setPreparer').value.trim() || 'Parsaeian';
      state.settings.phone = document.getElementById('setPhone')?.value.trim() || '';
      state.settings.receiptFooter = document.getElementById('setFooter')?.value.trim() || '';
      state.settings.noteColor = document.getElementById('setNoteColor')?.value || '#000000';
      state.settings.noteBg = document.getElementById('setNoteBg')?.value || '#ffffff';
      state.settings.letterLatin = document.getElementById('setLetterLatin')?.value.trim() || '';
      state.settings.letterSub = document.getElementById('setLetterSub')?.value.trim() || '';
      state.settings.dailyDate = document.getElementById('setDailyDate')?.value.trim() || '';
      state.settings.dailyTime = document.getElementById('setDailyTime')?.value.trim() || '';
      state.settings.dailyColor = document.getElementById('setDailyColor')?.value || '#989898';
      state.settings.prepPos = document.getElementById('setPrepPos')?.value || 'top';
      state.settings.footOpacity = Number(document.getElementById('setFootOpacity')?.value) || 15;
      state.settings.footSize = Number(document.getElementById('setFootSize')?.value) || 55;

      applyFont(); applyThemeParts();
      state.settings.sizeOrder = (document.getElementById('setSizeOrder')?.value || '').split('\n').map(normSize).filter(Boolean);
      state.settings.dCols = readColsBox('d', DCOLS); state.settings.rCols = readColsBox('r', RCOLS);
      state.settings.smsTemplate = document.getElementById('setSms').value;
      state.settings.webhookUrl = document.getElementById('setWebhook')?.value.trim() || '';
      // min stock
      const min = {};
      document.querySelectorAll('.min-stock-row').forEach(row => {
        const size = row.querySelector('.min-size').value.trim();
        const val = parseFloat(row.querySelector('.min-val').value);
        if (size && !isNaN(val)) min[size] = val;
      });
      state.settings.minStock = min;
      if (!saveState()) { loadSettingsToForm(); applyFont(); applyThemeParts(); renderAll(); return false; }
      toast('تنظیمات ذخیره شد');
      renderDaily();
    }

    function loadSettingsToForm() {
      { const sd = document.getElementById('setDigits'); if (sd) sd.value = (state.settings && state.settings.digits) || 'en'; }
      { const sc = document.getElementById('setCalendar'); if (sc) sc.value = (state.settings && state.settings.calendar) || 'shamsi'; }
      { const sm = document.getElementById('setManager'); if (sm) sm.value = state.settings.manager || ''; const sa = document.getElementById('setAuditActor'); if (sa) sa.value = state.settings.auditActor || ''; const k1 = document.getElementById('setKeeper1'); if (k1) k1.value = state.settings.keeper1 || ''; const k2 = document.getElementById('setKeeper2'); if (k2) k2.value = state.settings.keeper2 || ''; }
      { const hm = document.getElementById('setHeaderMain'); if (hm) hm.value = state.settings.headerMain || ''; const hs = document.getElementById('setHeaderSub'); if (hs) hs.value = state.settings.headerSub || ''; }
      document.getElementById('setMap').value = state.settings.mapLink || '';
      { const sw = document.getElementById('setWebhook'); if (sw) sw.value = state.settings.webhookUrl || ''; }
      document.getElementById('setAddress').value = state.settings.address || '';
      document.getElementById('setPreparer').value = state.settings.preparer || 'Parsaeian';
      const sp = document.getElementById('setPhone'); if (sp) sp.value = state.settings.phone || '';
      const sf = document.getElementById('setFooter'); if (sf) sf.value = state.settings.receiptFooter || DEFAULT_SETTINGS.receiptFooter || '';
      { const nc = document.getElementById('setNoteColor'); if (nc) nc.value = state.settings.noteColor || '#000000'; const nb = document.getElementById('setNoteBg'); if (nb) nb.value = state.settings.noteBg || '#ffffff'; const ll = document.getElementById('setLetterLatin'); if (ll) ll.value = state.settings.letterLatin || 'AMIN TILE'; const ls = document.getElementById('setLetterSub'); if (ls) ls.value = state.settings.letterSub || ''; const dd = document.getElementById('setDailyDate'); if (dd) dd.value = state.settings.dailyDate || ''; const dt = document.getElementById('setDailyTime'); if (dt) dt.value = state.settings.dailyTime || ''; const dc = document.getElementById('setDailyColor'); if (dc) dc.value = state.settings.dailyColor || '#989898'; const lcol = document.getElementById('setLetterColor'); if (lcol) lcol.value = state.settings.letterColor || '#989898'; const srb = document.getElementById('setSizeRowBg'); if (srb) srb.value = state.settings.sizeRowBg || '#F6F7F5'; const srt = document.getElementById('setSizeRowTx'); if (srt) srt.value = state.settings.sizeRowTx || '#0C0C0C'; const lbg = document.getElementById('setLetterBg'); if (lbg) lbg.value = state.settings.letterBg || '#000000'; const ahc = document.getElementById('setAppHeaderColor'); if (ahc) ahc.value = state.settings.appHeaderColor || '#ffffff'; const ds = state.settings.dStyle || {}; const db = document.getElementById('setDBandText'); if (db) db.value = ds.bandText || '#ffffff'; const dsb = document.getElementById('setDSizeBg'); if (dsb) dsb.value = ds.sizeBg || '#F6F7F5'; const dst = document.getElementById('setDSizeText'); if (dst) dst.value = ds.sizeText || '#0C0C0C'; const dh = document.getElementById('setDHeadText'); if (dh) dh.value = ds.headText || '#ffffff'; const pp = document.getElementById('setPrepPos'); if (pp) pp.value = state.settings.prepPos || 'top'; const fo = document.getElementById('setFootOpacity'); if (fo) fo.value = state.settings.footOpacity || 15; const fsz = document.getElementById('setFootSize'); if (fsz) fsz.value = state.settings.footSize || 55; storageInfo(); const so = document.getElementById('setSizeOrder'); if (so) so.value = (state.settings.sizeOrder || []).join('\n'); loadThemePartsToForm(); renderColsBoxes(); { const f = state.settings.font || {}; const ff = document.getElementById('setFontFamily'); if (ff) ff.value = f.family || 'Vazirmatn, Tahoma, sans-serif'; const fs = document.getElementById('setFontSize'); if (fs) fs.value = f.size || 14; const fc = document.getElementById('setFontColor'); if (fc) fc.value = f.color || '#000000'; const fca = document.getElementById('setFontColorAuto'); if (fca) fca.checked = !f.color; } }
      document.getElementById('setSms').value = state.settings.smsTemplate || DEFAULT_SETTINGS.smsTemplate;
      renderMinStock();
    }

    function renderMinStock() {
      const container = document.getElementById('minStockList');
      const entries = Object.entries(state.settings.minStock || {});
      if (!entries.length) {
        container.innerHTML = '<p style="font-size:12px;color:var(--muted)">هنوز حداقل تعریف نشده</p>';
        return;
      }
      container.innerHTML = entries.map(([size, val]) =>
        '<div class="min-stock-row row" style="margin-bottom:6px">' +
        '<div><input class="min-size" value="' + esc(size) + '" placeholder="سایز" /></div>' +
        '<div><input class="min-val" type="number" value="' + val + '" placeholder="حداقل متر" /></div>' +
        '<button class="btn btn-danger btn-sm" onclick="this.parentElement.remove()">×</button></div>'
      ).join('');
    }

    function addMinStockRow() {
      const container = document.getElementById('minStockList');
      if (container.querySelector('p')) container.innerHTML = '';
      const div = document.createElement('div');
      div.className = 'min-stock-row row';
      div.style.marginBottom = '6px';
      div.innerHTML = '<div><input class="min-size" placeholder="سایز مثلاً 60×60" /></div>' +
        '<div><input class="min-val" type="number" placeholder="حداقل متر" /></div>' +
        '<button class="btn btn-danger btn-sm" onclick="this.parentElement.remove()">×</button>';
      container.appendChild(div);
    }

    // Structural guard shared by backup restore and cloud pull. Reject malformed nested
    // collections before replacing the active state; never coerce an object into a list.
    function validateStateSnapshot_(candidate) {
      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return { ok: false, reason: 'ساختار ریشهٔ نسخه معتبر نیست' };
      for (const key of ['items', 'waybills']) if (!Array.isArray(candidate[key])) return { ok: false, reason: 'فهرست «' + key + '» آرایه نیست' };
      const arrayKeys = ['incomings', 'returns', 'stockMovements', 'drivers', 'payments', 'cash', 'shifts', 'trips'];
      for (const key of arrayKeys) if (candidate[key] != null && !Array.isArray(candidate[key])) return { ok: false, reason: 'فهرست «' + key + '» آرایه نیست' };
      if (candidate.settings != null && (typeof candidate.settings !== 'object' || Array.isArray(candidate.settings))) return { ok: false, reason: 'تنظیمات نسخه معتبر نیست' };
      const objectRows = (rows, label) => {
        for (let i = 0; i < rows.length; i++) if (!rows[i] || typeof rows[i] !== 'object' || Array.isArray(rows[i])) return label + '، ردیف ' + (i + 1) + ' معتبر نیست';
        return '';
      };
      for (const key of ['items', 'waybills', ...(Array.isArray(candidate.incomings) ? ['incomings'] : []), ...(Array.isArray(candidate.returns) ? ['returns'] : [])]) {
        const err = objectRows(candidate[key], key); if (err) return { ok: false, reason: err };
      }
      const checkLines = (rows, label) => {
        for (let i = 0; i < rows.length; i++) {
          const doc = rows[i];
          if (doc.items != null && !Array.isArray(doc.items)) return label + ' «' + String(doc.no || doc.id || i + 1) + '»: فهرست اقلام آرایه نیست';
          if (Array.isArray(doc.items)) { const err = objectRows(doc.items, label + ' اقلام'); if (err) return err; }
        }
        return '';
      };
      let err = checkLines(candidate.waybills, 'حواله'); if (err) return { ok: false, reason: err };
      err = checkLines(candidate.incomings || [], 'رسید ورودی'); if (err) return { ok: false, reason: err };
      for (const wb of candidate.waybills) {
        if (wb.trips != null && !Array.isArray(wb.trips)) return { ok: false, reason: 'بارگیری‌های حواله «' + String(wb.no || wb.id || '') + '» آرایه نیست' };
        for (const trip of wb.trips || []) {
          if (!trip || typeof trip !== 'object' || Array.isArray(trip) || (trip.lines != null && !Array.isArray(trip.lines))) return { ok: false, reason: 'ساختار یکی از بارگیری‌ها معتبر نیست' };
          if (Array.isArray(trip.lines)) { err = objectRows(trip.lines, 'بارگیری اقلام'); if (err) return { ok: false, reason: err }; }
        }
      }
      return { ok: true, reason: '' };
    }

    // ==================== BACKUP ====================

    function compressImage(file, maxSide, quality) {
      return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
          const sc = Math.min(1, maxSide / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          URL.revokeObjectURL(url);
          resolve(c.toDataURL('image/jpeg', quality));
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('img')); };
        img.src = url;
      });
    }

    function voiceInput(targetId, after) {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) { toast('ورود صوتی در این مرورگر پشتیبانی نمی‌شود'); return; }
      const rec = new SR();
      rec.lang = 'fa-IR'; rec.interimResults = false; rec.maxAlternatives = 1;
      rec.onresult = (e) => {
        const t = e.results[0][0].transcript.trim();
        const el = document.getElementById(targetId);
        if (el) el.value = t;
        if (after) after();
        if (typeof renderInventory === 'function' && targetId === 'invSearch') renderInventory();
      };
      rec.onerror = () => toast('صدا شنیده نشد، دوباره تلاش کنید');
      toast('بگویید...');
      rec.start();
    }

    function runUniSearch() {
      const q = (document.getElementById('uniSearch')?.value || '').trim().toLowerCase();
      const box = document.getElementById('uniResults');
      if (!box) return;
      if (!q) { box.innerHTML = ''; return; }
      const hit = s => String(s || '').toLowerCase().includes(q);
      const items = state.items.filter(i => hit(i.code) || hit(i.name) || hit(i.size) || hit(i.location)).slice(0, 8);
      const wbs = state.waybills.filter(w => hit(w.no) || hit(w.customer) || hit(w.colleague) || hit(w.city)).slice(0, 8);
      const cols = [...new Set(state.waybills.map(w => w.colleague).filter(Boolean))].filter(c => hit(c)).slice(0, 5);
      let html = '';
      items.forEach(i => { html += '<div class="wb-item" style="padding:6px;border-bottom:1px solid #EEF1EE;cursor:pointer" onclick="goItem(\'' + escJsAttr(i.code) + '\')">کالا: ' + esc(i.code) + ' · ' + esc(i.name) + ' · ' + esc(i.size) + ' · ' + faNum(i.stockM2) + ' متر</div>'; });
      wbs.forEach(w => { html += '<div style="padding:6px;border-bottom:1px solid #EEF1EE;cursor:pointer" onclick="switchTab(\'waybills\')">حواله ' + esc(w.no) + ' · ' + esc(w.customer) + '</div>'; });
      cols.forEach(c => { html += '<div style="padding:6px;border-bottom:1px solid #EEF1EE;cursor:pointer" onclick="goColleague(\'' + escJsAttr(c) + '\')">همکار: ' + esc(c) + '</div>'; });
      box.innerHTML = html || '<div class="muted">چیزی پیدا نشد</div>';
    }
    function goItem(code) {
      switchTab('inventory');
      const s = document.getElementById('invSearch'); if (s) { s.value = code; renderInventory(); }
    }
    function goColleague(c) {
      switchTab('waybills');
      const sel = document.getElementById('kardexColleague');
      if (sel) { sel.value = c; renderKardex(); }
    }

    function hideBackupBanner() { const b = document.getElementById('backupBanner'); if (b) b.style.display = 'none'; }
    function checkBackupReminder() {
      const last = parseInt(localStorage.getItem('lastBackupAt') || '0', 10);
      if (!last || Date.now() - last > 7 * 24 * 3600 * 1000) {
        const b = document.getElementById('backupBanner'); if (b) b.style.display = 'block';
      }
    }

    function vehicleFor(kg) {
      if (kg <= 1000) return 'وانت (تا ۱۰۰۰ کیلو)';
      if (kg <= 3000) return 'کامیونت / کامیون کوچک (تا ۳۰۰۰ کیلو)';
      if (kg <= 8000) return 'کامیون متوسط (تا ۸۰۰۰ کیلو)';
      return 'کامیون بزرگ یا بیش از یک ماشین';
    }


    function buildStockText(minM2) {
      const min = Number(minM2) || 0;
      const items = (state.items || []).filter(i => (Number(i.stockM2) || 0) >= min);
      const now = new Date().toLocaleString(calLocale());
      const brandName = (state.settings && (state.settings.headerMain || '')) || 'موجودی انبار';
      const bySize = {};
      items.forEach(i => { const s = i.size || 'نامشخص'; (bySize[s] = bySize[s] || { n: 0, m2: 0 }); bySize[s].n++; bySize[s].m2 += Number(i.stockM2) || 0; });
      const total = items.reduce((s, i) => s + (Number(i.stockM2) || 0), 0);
      const lines = [brandName, 'موجودی به تاریخ ' + now, '────────────────'];
      Object.keys(bySize).sort((a, b) => { const p = x => x.split('×').reduce((m, v) => m * (parseFloat(v) || 1), 1); return p(a) - p(b); })
        .forEach(s => lines.push('سایز ' + s + ': ' + bySize[s].n + ' قلم — ' + bySize[s].m2.toFixed(2) + ' متر'));
      lines.push('────────────────');
      lines.push('جمع کل: ' + items.length + ' قلم — ' + total.toFixed(2) + ' متر مربع');
      if (min > 0) lines.push('(فقط کالاهای با متراژ ' + min + ' متر به بالا)');
      return lines.join('\n');
    }
    function sendStockReport() {
      const url = state.settings && state.settings.webhookUrl;
      if (!url) { toast('ابتدا آدرس کانال (webhook) را در تنظیمات بگذارید'); return; }
      const ans = prompt('حداقل متراژ هر کالا برای ارسال (خالی = همه کالاها):', '');
      if (ans === null) return;
      const minM2 = parseFloat(String(ans).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))) || 0;
      sendToChannel({ type: 'stock', text: buildStockText(minM2) });
      toast('گزارش موجودی به کانال فرستاده شد');
    }

    function sendToChannel(payload) {
      const url = String((state.settings && state.settings.webhookUrl) || '').trim();
      if (!url) return;
      try {
        const parsed = new URL(url);
        if (parsed.protocol !== 'https:') return;
      } catch (e) { return; }
      fetch(url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(payload) }).catch(() => {});
    }

        function backupJSON() { backupChoice(); }

    function restoreJSON(e) {
      const file = e.target.files[0];
      if (!file) return;
      if (!confirm('بازیابی، تمام داده‌های فعلی را جایگزین می‌کند. ادامه؟')) {
        e.target.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = function (ev) {
        const previousState = state;
        try {
          const parsed = JSON.parse(ev.target.result);
          const shape = validateStateSnapshot_(parsed);
          if (!shape.ok) { toast('بازیابی رد شد: ' + shape.reason + '؛ داده‌های فعلی تغییری نکردند.'); return; }
          const originalSettings = parsed.settings;
          state = parsed;
          if (!Array.isArray(state.incomings)) state.incomings = [];
          if (!Array.isArray(state.stockMovements)) state.stockMovements = [];
          if (!Array.isArray(state.returns)) state.returns = [];
          if (!Array.isArray(state.drivers)) state.drivers = [];
          if (!Array.isArray(state.payments)) state.payments = [];
          state.settings = Object.assign({}, DEFAULT_SETTINGS, originalSettings || {});
          applyDigitPreferenceMigration_(state.settings, originalSettings);
          if (!state.settings.minStock) state.settings.minStock = {};
          if (['#373737', '#646464', '#1E1E1E', '#313131'].includes(state.settings.letterBg)) state.settings.letterBg = '#000000';
          if (['#E7E5E2', '#EEEDEB'].includes(state.settings.sizeRowBg)) state.settings.sizeRowBg = '#F6F7F5';
          if (['#212121', '#282828', '#1E1E1E'].includes(state.settings.sizeRowTx)) state.settings.sizeRowTx = '#0C0C0C';
          const saved = saveStateWithAudit_({ type: 'import', reason: 'بازیابی نسخه پشتیبان JSON' });
          if (!saved) { state = previousState; toast('بازیابی ذخیره نشد؛ داده‌های قبلی حفظ شدند. فضای ذخیره‌سازی یا پشتیبان را بررسی کنید.'); return; }
          renderAll();
          if (typeof refreshItemList === 'function') refreshItemList();
          loadSettingsToForm();
          toast('بازیابی موفق');
        } catch (err) {
          state = previousState;
          toast('خطا در خواندن فایل');
        } finally {
          e.target.value = '';
        }
      };
      reader.readAsText(file);
    }

    function clearAllData() {
      if (!confirm('همه داده‌ها پاک شود؟ این عمل غیرقابل بازگشت است.')) return;
      if (!confirm('مطمئن هستید؟')) return;
      const previousState = state;
      state = { items: [], waybills: [], incomings: [], stockMovements: [], settings: { ...DEFAULT_SETTINGS } };
      if (!saveState()) { state = previousState; renderAll(); return false; }
      renderAll();
      loadSettingsToForm();
      toast('همه داده‌ها پاک شد');
    }

    // ==================== NAV & RENDER ====================
    function switchTab(tab) {
      document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
      document.querySelectorAll('.nav-btn').forEach(el => el.classList.remove('active'));
      document.getElementById('tab-' + tab).classList.add('active');
      document.querySelector('.nav-btn[data-tab="' + tab + '"]').classList.add('active');
      if (tab === 'more') { fillKeepers(); }
  if (tab === 'inventory') {
      renderInventory();
      renderIncomings();
      const inDate = document.getElementById('inDate');
      if (inDate && !inDate.value) { inDate.value = todayISO(); updateInDateLabel(); }
      if (document.getElementById('inItems') && !document.querySelector('#inItems .item-row')) addIncomingItemRow();
    }
      if (tab === 'newwaybill') { if (!document.querySelector('#wbItems .item-row')) addWaybillItemRow(); }
      if (tab === 'loading') renderLoading();
      if (tab === 'waybills') { updateColleagueFilters(); renderWaybills(); renderKardex(); }
      if (tab === 'daily') { updateBrandFilters(); renderDaily(); }
      if (tab === 'settings') loadSettingsToForm();
      try { applyNumLabels_(); } catch (e) {}
      try { digitsLatin_(); } catch (e) {}
    }

    function updateColleagueFilters() {
      const colleagues = [...new Set(state.waybills.map(w => w.colleague).filter(Boolean))].sort();
      const sel1 = document.getElementById('wbFilterColleague');
      const sel2 = document.getElementById('kardexColleague');
      const dl = document.getElementById('colleagueList');
      const cur1 = sel1.value, cur2 = sel2.value;
      sel1.innerHTML = '<option value="">همه</option>' + colleagues.map(c => '<option value="' + esc(c) + '">' + esc(c) + '</option>').join('');
      sel2.innerHTML = '<option value="">انتخاب همکار...</option>' + colleagues.map(c => '<option value="' + esc(c) + '">' + esc(c) + '</option>').join('');
      dl.innerHTML = colleagues.map(c => '<option value="' + esc(c) + '">').join('');
      if (cur1) sel1.value = cur1;
      if (cur2) sel2.value = cur2;
    }

    function updateBrandFilters() {
      const brands = [...new Set(state.items.map(i => i.brand || 'سایر'))].sort();
      const sel = document.getElementById('dailyBrand');
      const cur = sel.value;
      sel.innerHTML = '<option value="">همه</option>' + brands.map(b => '<option value="' + esc(b) + '">' + esc(b) + '</option>').join('');
      if (cur) sel.value = cur;
    }

    // تب فعال است؟ رندر فهرست‌های سنگین فقط وقتی معنا دارد که دیده شوند.
    function tabIsActive_(name) {
      const el = document.getElementById('tab-' + name);
      return !el || el.classList.contains('active');
    }

    function renderAll() {
      // هر تب هنگام باز شدن در switchTab هم رندر می‌شود؛ رندرِ تب‌های پنهان کارِ
      // تکراری و گران است (با ۲۰۰۰ حواله ~۱.۵ ثانیه). پس فقط تب فعال رندر می‌شود.
      if (tabIsActive_('inventory')) { renderInventory(); renderIncomings(); }
      updateColleagueFilters();
      if (tabIsActive_('waybills')) renderWaybills();
      updateBrandFilters();
      if (tabIsActive_('daily')) renderDaily();
      if (tabIsActive_('loading')) renderLoading();
      if (window.renderGoalTools_) { try { window.renderGoalTools_(); } catch (e) {} }
      try { applyNumLabels_(); } catch (e) {}
      try { digitsLatin_(); } catch (e) {}
    }


    // ==================== SUPABASE CLOUD BRIDGE (MANAGER TEST) ====================
    const CLOUD_WAREHOUSE_ID = "amin";
    const CLOUD_ROLE_CACHE_KEY = "amin_cached_cloud_role_v1";
    const CLOUD_UPDATED_KEY = "amin_cloud_last_updated_at";
    let cloudClient = null;
    let cloudUser = null;
    let cloudCounts_ = null; // شمارش نسخه سرور؛ null = هنوز خوانده نشده
    function syncCountsOf_(st){ return (window.AminBackup ? AminBackup.counts(st) : {items:(st&&st.items||[]).length,waybills:(st&&st.waybills||[]).length,incomings:(st&&st.incomings||[]).length,total:((st&&st.items||[]).length+(st&&st.waybills||[]).length+(st&&st.incomings||[]).length)}); }
    function renderSyncCounts_(){
      const box=document.getElementById('cloudCounts'); if(!box) return;
      const l=syncCountsOf_(state), c=cloudCounts_;
      const fmt=x=>x?('کالا '+x.items+' · حواله '+x.waybills+' · ورودی '+x.incomings):'هنوز خوانده نشده';
      box.innerHTML='<div class="sync-count">این دستگاه<br>'+fmt(l)+'</div><div class="sync-count">نسخه سرور<br>'+fmt(c)+'</div>';
      const push=document.getElementById('cloudPushBtn');
      if(push && cloudRole==='manager'){
        const g=window.AminBackup?AminBackup.pushGuard(l,c):{blocked:l.total===0};
        push.disabled=!!g.blocked;
        push.textContent=g.blocked?'⛔ ارسال بسته است (دستگاه خالی/کم‌داده)':'ارسال نسخه فعلی به سرور';
      }
    }
    async function refreshCloudCounts_(){
      if(!cloudClient||cloudRole!=='manager'){renderSyncCounts_();return;}
      try{
        const {data,error}=await cloudClient.from('warehouse_private_state').select('state,updated_at').eq('warehouse_id',CLOUD_WAREHOUSE_ID).maybeSingle();
        if(!error&&data&&data.state) cloudCounts_=syncCountsOf_(data.state);
        else if(!error&&!data) cloudCounts_={items:0,waybills:0,incomings:0,total:0};
      }catch(e){}
      renderSyncCounts_();
    }
    function cloudStatus(msg, bad=false){
      const el=document.getElementById('cloudStatus');
      if(el){el.textContent=msg;el.dataset.state=bad?'bad':(/در حال|بررسی|آماده/.test(String(msg))?'pending':'ok');el.style.color='';}
    }
    function cloudGetCachedRole_(){
      try{ return localStorage.getItem(CLOUD_ROLE_CACHE_KEY)||''; }catch(e){ return ''; }
    }
    function cloudSetCachedRole_(role){
      try{ if(role) localStorage.setItem(CLOUD_ROLE_CACHE_KEY,role); else localStorage.removeItem(CLOUD_ROLE_CACHE_KEY); }catch(e){}
    }
    function cloudTryOfflineAccess_(reasonMsg){
      const cached=cloudGetCachedRole_();
      if(cached==='manager'){
        cloudRole='manager';
        document.body.classList.remove('inventory-viewer-mode');
        document.body.classList.add('manager-authenticated');
        const iv=document.getElementById('inventoryViewer'); if(iv) iv.style.display='none';
        cloudStatus(reasonMsg||'حالت آفلاین مدیر فعال است؛ تغییرات روی گوشی ذخیره می‌شوند و پس از اتصال به اینترنت با «ارسال» همگام کنید.');
        return true;
      }
      if(cached==='viewer'){
        try{
          const raw=localStorage.getItem('amin_public_inventory_v1');
          if(raw){
            const parsed=JSON.parse(raw);
            if(parsed&&Array.isArray(parsed.rows)){
              cloudInventoryRows=parsed.rows;
              renderCloudInventory();
              const vu=document.getElementById('viewerUpdated');
              if(vu) vu.textContent='آخرین دریافت (آفلاین): '+(parsed.updatedAt||'—')+' — تعداد ردیف کالا: '+cloudInventoryRows.length;
              showInventoryOnly();
              cloudStatus('حالت آفلاین فقط‌خواندنی: آخرین موجودی دریافت‌شده نمایش داده می‌شود.');
              return true;
            }
          }
        }catch(e){}
      }
      return false;
    }
    function cloudInit(){
      const cfg=window.WAREHOUSE_CLOUD_CONFIG||{};
      if(!cfg.url || !cfg.anonKey || /PASTE_/.test(cfg.anonKey)){
        document.body.classList.add('manager-authenticated');
        cloudStatus('اتصال ابری تنظیم نشده است؛ برنامه به‌صورت محلی کار می‌کند.',true);
        return false;
      }
      if(typeof navigator!=='undefined' && navigator.onLine===false){
        if(cloudTryOfflineAccess_()) return false;
      }
      if(!window.supabase){
        if(!cloudTryOfflineAccess_('در حال آماده‌سازی اتصال ابری… (دسترسی آفلاین مدیر فعال است)')){
          document.body.classList.remove('manager-authenticated');
          cloudStatus('در حال آماده‌سازی اتصال ابری…');
        }
        return false;
      }
      if(!cloudClient){
        cloudClient=(typeof supabase!=="undefined"?supabase:window.supabase).createClient(cfg.url,cfg.anonKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
      }
      cloudClient.auth.getSession().then(({data,error})=>{
        if(error){
          if(!cloudTryOfflineAccess_('خطای موقت نشست (حالت آفلاین مدیر فعال است): '+error.message)){
            document.body.classList.remove('manager-authenticated');
            cloudStatus('خطای بررسی نشست: '+error.message,true);
          }
          return;
        }
        if(data && data.session) cloudVerifyMembership();
        else {
          cloudSetCachedRole_('');
          document.body.classList.remove('manager-authenticated','inventory-viewer-mode');
          cloudStatus('اتصال ابری آماده است. برای همگام‌سازی، ایمیل و رمز مدیر را وارد کن.');
        }
      }).catch((e)=>{
        if(!cloudTryOfflineAccess_('اتصال اینترنت برقرار نشد؛ حالت آفلاین مدیر فعال است.')){
          document.body.classList.remove('manager-authenticated');
          cloudStatus('اتصال ابری برقرار نشد: '+(e&&e.message?e.message:e), true);
        }
      });
      return true;
    }
    function bootCloud(){
      try { cloudInit(); } catch (e) {}
      const kick = () => {
        const p = ensureCloudLib_();
        Promise.resolve(p).then(() => {
          try {
            if (cloudClient) { /* مشتری ابر از قبل آماده است؛ وضعیت فعلی را بازنویسی نکن */ }
            else if (window.supabase) cloudInit();
            else if (!cloudTryOfflineAccess_('کتابخانه ابر بارگذاری نشد (آفلاین)؛ حالت آفلاین مدیر فعال است.')) {
              cloudStatus('اتصال به سرور برقرار نشد. پس از اتصال به اینترنت صفحه را تازه کنید.', true);
            }
          } catch (e) {}
        });
      };
      if (document.readyState === 'complete') kick();
      else window.addEventListener('load', kick);
      window.addEventListener('online', () => { try { kick(); } catch (e) {} });
    }
    async function cloudLogin(){
      await ensureCloudLib_();
      if (typeof supabase === "undefined" && typeof window.supabase === "undefined") { toast("کتابخانه ابر آماده نیست"); return; }
      if(!cloudClient && !cloudInit()) return;
      const email=document.getElementById('cloudEmail').value.trim();
      const passEl=document.getElementById('cloudPassword');
      const password=passEl.value;
      if(!email||!password){cloudStatus('ایمیل و رمز عبور را وارد کن.',true);return;}
      cloudStatus('در حال ورود...');
      const {data,error}=await cloudClient.auth.signInWithPassword({email,password});
      if(error){cloudStatus('ورود ناموفق: '+error.message,true);return;}
      passEl.value='';
      await cloudVerifyMembership();
    }
    let cloudRole = null;
    let cloudInventoryRows = [];
    function renderCloudInventory(){
      const body=document.getElementById('viewerInventoryRows');
      if(!body)return;
      const q=(document.getElementById('viewerSearch')?.value||'').trim().toLowerCase();
      const rows=cloudInventoryRows.filter(x=>[x.code,x.name,x.size,x.grade,x.brand].some(v=>String(v||'').toLowerCase().includes(q)));
      if(!rows.length){
        body.innerHTML='<tr><td colspan="6" style="padding:18px;text-align:center">موردی پیدا نشد.</td></tr>';
        return;
      }
      body.innerHTML=rows.map(x=>'<tr style="border-top:1px solid #EEF1EE;text-align:center">'+
        '<td style="padding:9px">'+esc(x.code||'')+'</td><td style="padding:9px;text-align:right">'+esc(x.name||'')+'</td>'+
        '<td style="padding:9px">'+esc(x.size||'')+'</td><td style="padding:9px">'+esc(x.grade||'')+'</td>'+
        '<td style="padding:9px">'+esc(x.brand||'')+'</td><td style="padding:9px;font-weight:700">'+
        esc(Number(x.stock_m2||0).toLocaleString(calLocale()))+'</td></tr>').join('');
    }
    function showInventoryOnly(){
      document.body.classList.add('inventory-viewer-mode');
      document.getElementById('inventoryViewer').style.display='block';
      document.getElementById('cloudPullBtn').style.display='inline-block';
      document.getElementById('cloudPushBtn').style.display='none';
      document.getElementById('cloudStatus').textContent='دسترسی فقط‌خواندنی فعال است؛ فقط موجودی کالاها نمایش داده می‌شود.';
    }
    async function cloudPullInventory(){
      if(!cloudClient||!cloudUser){cloudStatus('ابتدا وارد حساب خودت شو.',true);return;}
      cloudStatus('در حال دریافت فهرست موجودی...');
      let data, error;
      try {
        ({data,error}=await cloudClient.from('warehouse_inventory')
          .select('code,name,size,grade,brand,stock_m2').eq('warehouse_id',CLOUD_WAREHOUSE_ID)
          .order('name',{ascending:true}));
      } catch(e) { cloudStatus('دریافت موجودی ناموفق: '+(e && e.message || 'خطای اتصال'),true); return false; }
      if(error){cloudStatus('دریافت موجودی ناموفق: '+error.message,true);return false;}
      if(!Array.isArray(data) || data.some(row => !row || typeof row !== 'object' || Array.isArray(row))){cloudStatus('دریافت موجودی ناموفق: ساختار پاسخ سرور معتبر نیست.',true);return false;}
      cloudInventoryRows=data;
      renderCloudInventory();
      const stamp=new Date().toLocaleString(calLocale());
      document.getElementById('viewerUpdated').textContent='آخرین دریافت: '+stamp+' — تعداد ردیف کالا: '+cloudInventoryRows.length;
      try{localStorage.setItem('amin_public_inventory_v1',JSON.stringify({rows:cloudInventoryRows,updatedAt:stamp}));}catch(e){}
      cloudStatus('موجودی با موفقیت دریافت شد. فقط اطلاعات موجودی در دسترس این حساب است.');
    }
    async function cloudVerifyMembership(){
      if(!cloudClient)return;
      cloudStatus('در حال بررسی دسترسی این حساب...');
      let user=null, authError=null;
      try{
        const res=await cloudClient.auth.getUser();
        user=res.data&&res.data.user; authError=res.error;
      }catch(e){
        if(cloudTryOfflineAccess_('اتصال اینترنت برقرار نشد؛ حالت آفلاین فعال است.')) return;
        authError=e;
      }
      if(authError||!user){
        const isNetErr=authError&&/fetch|network|offline|timeout/i.test(String(authError.message||authError));
        if(isNetErr && cloudTryOfflineAccess_('خطای شبکه در بررسی نشست؛ حالت آفلاین فعال است.')) return;
        cloudSetCachedRole_('');
        document.body.classList.remove('manager-authenticated','inventory-viewer-mode');
        document.getElementById('cloudLoginFields').style.display='flex';
        document.getElementById('cloudActions').style.display='none';
        cloudStatus('حساب واردشده معتبر نیست؛ دوباره وارد شو.',true);return;
      }
      let membership, membershipError;
      try {
        ({data:membership,error:membershipError}=await cloudClient.from('warehouse_memberships')
          .select('role').eq('warehouse_id',CLOUD_WAREHOUSE_ID).eq('user_id',user.id).maybeSingle());
      } catch(e) {
        if(cloudTryOfflineAccess_('خطای شبکه در بررسی عضویت؛ حالت آفلاین فعال است.')) return;
        document.body.classList.remove('manager-authenticated','inventory-viewer-mode');
        cloudStatus('خطا در بررسی عضویت: '+(e && e.message || 'خطای اتصال'),true); return;
      }
      const error = membershipError;
      if(error){
        const isNetErr=/fetch|network|offline|timeout/i.test(String(error.message||''));
        if(isNetErr && cloudTryOfflineAccess_('خطای شبکه در بررسی عضویت؛ حالت آفلاین فعال است.')) return;
        document.body.classList.remove('manager-authenticated','inventory-viewer-mode');
        cloudStatus('خطا در بررسی عضویت: '+error.message,true);return;
      }
      if(!membership){
        cloudSetCachedRole_('');
        document.body.classList.remove('manager-authenticated','inventory-viewer-mode');
        document.getElementById('cloudLoginFields').style.display='flex';
        document.getElementById('cloudActions').style.display='none';
        cloudStatus('برای این انبار عضویت فعالی پیدا نشد.',true);return;
      }
      cloudRole=membership.role;
      cloudUser=user;
      document.getElementById('cloudLoginFields').style.display='none';
      document.getElementById('cloudActions').style.display='flex';
      if(cloudRole==='manager'){
        cloudSetCachedRole_('manager');
        document.body.classList.remove('inventory-viewer-mode');
        document.body.classList.add('manager-authenticated');
        document.getElementById('inventoryViewer').style.display='none';
        document.getElementById('cloudPushBtn').style.display='inline-block';
        document.getElementById('cloudPullBtn').textContent='⬇ دریافت نسخه کامل روی گوشی مدیر';
        cloudStatus('ورود مدیر تأیید شد. ارسال موجودی برای دوستان فقط با دکمه ارسال انجام می‌شود.');
        renderSyncCounts_(); refreshCloudCounts_();
      }else{
        cloudSetCachedRole_('viewer');
        document.body.classList.remove('manager-authenticated');
        showInventoryOnly();
        document.getElementById('cloudPullBtn').textContent='دریافت موجودی کالاها';
        await cloudPullInventory();
      }
    }
    // نسخه‌های اضطراری محلی (قبل از دریافت از ابر) هر کدام یک کپی کامل‌اند؛
    // فقط تازه‌ترین‌ها در هر دسته نگه داشته می‌شوند تا حافظه‌ی localStorage پر نشود.
    function pruneSafetyBackups_(keepPerGroup) {
      try {
        const groups = {};
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k || k.indexOf('amin_backup_before_') !== 0) continue;
          const g = k.replace(/_\d{4}-.*$/, '');
          (groups[g] = groups[g] || []).push(k);
        }
        Object.keys(groups).forEach(function (g) {
          const keys = groups[g].sort();
          keys.slice(0, Math.max(0, keys.length - keepPerGroup)).forEach(function (k) { localStorage.removeItem(k); });
        });
      } catch (e) {}
    }
    async function cloudPull(){
      await ensureCloudLib_();
      if(cloudRole!=='manager'){await cloudPullInventory();return;}
      if(!cloudClient||!cloudUser){cloudStatus('ابتدا وارد حساب مدیر شو.',true);return;}
      if(!confirm('اطلاعات فعلی این گوشی با نسخه سرور جایگزین می‌شود. قبل از ادامه از اطلاعات فعلی پشتیبان بگیر. ادامه می‌دهی؟'))return;
      cloudStatus('در حال دریافت اطلاعات از سرور...');
      let data, error;
      try { ({data,error}=await cloudClient.from('warehouse_private_state').select('state,updated_at').eq('warehouse_id',CLOUD_WAREHOUSE_ID).maybeSingle()); }
      catch(e) { cloudStatus('دریافت ناموفق: '+(e && e.message || 'خطای اتصال'),true); return false; }
      if(error){cloudStatus('دریافت ناموفق: '+error.message,true);return false;}
      if(!data){cloudStatus('هنوز اطلاعاتی برای این انبار روی سرور ثبت نشده است. برای انتقال اطلاعات این گوشی از «ارسال نسخه فعلی» استفاده کن.',true);return;}
      const remote=data.state;
      const remoteShape=validateStateSnapshot_(remote);
      if(!remoteShape.ok){
        cloudStatus('ساختار اطلاعات سرور با برنامه سازگار نیست ('+remoteShape.reason+')؛ هیچ داده‌ای تغییر نکرد.',true);return;
      }
      const backupKey='amin_backup_before_pull_'+new Date().toISOString().replace(/[:.]/g,'-');
      const stateJson=JSON.stringify(state);
      try{
        pruneSafetyBackups_(1);
        localStorage.setItem(backupKey,stateJson);
      }catch(e){
        try{
          pruneSafetyBackups_(0);
          localStorage.setItem(backupKey,stateJson);
        }catch(e2){
          cloudStatus('پشتیبان محلی ساخته نشد (حافظه مرورگر پر است)؛ ابتدا خروجی JSON بگیرید. دریافت لغو شد: '+e2.message,true);
          return;
        }
      }
      const fixedRemote=Object.assign({items:[],waybills:[],incomings:[],returns:[],drivers:[],stockMovements:[],payments:[],cash:[],shifts:[],dayNotes:{},shiftNotes:{}},remote);
      fixedRemote.settings=Object.assign({},DEFAULT_SETTINGS,remote.settings||{});
      applyDigitPreferenceMigration_(fixedRemote.settings, remote.settings);
      fixedRemote.settings.minStock=Object.assign({},(DEFAULT_SETTINGS&&DEFAULT_SETTINGS.minStock)||{},fixedRemote.settings.minStock||{});
      state=fixedRemote;
      if(!saveStateWithAudit_({ type: 'cloud-sync', reason: 'دریافت نسخه کامل از سرور' })) { cloudStatus('ذخیره نسخه دریافتی در این دستگاه ناموفق بود؛ داده قبلی حفظ شد.',true); return; }
      try{ if(data.updated_at) localStorage.setItem(CLOUD_UPDATED_KEY, String(data.updated_at)); }catch(e){}
      renderAll();
      if(typeof refreshItemList==='function')refreshItemList();
      if(typeof loadSettingsToForm==='function')loadSettingsToForm();
      cloudCounts_=syncCountsOf_(state); renderSyncCounts_();
      cloudStatus('دریافت موفق بود. آخرین به‌روزرسانی سرور: '+new Date(data.updated_at).toLocaleString(calLocale()));
    }
    async function cloudPush(){
      await ensureCloudLib_();
      if(cloudRole!=='manager'){cloudStatus('فقط حساب مدیر مجاز به ارسال نسخه به سرور است.',true);return;}
      if(!cloudClient||!cloudUser){cloudStatus('ابتدا وارد حساب مدیر شو.',true);return;}
      const payload=JSON.parse(JSON.stringify(state));
      const payloadFingerprint=JSON.stringify(payload);
      cloudStatus('در حال بررسی وضعیت سرور...');
      let existing, readError;
      try {
        ({data:existing,error:readError}=await cloudClient.from('warehouse_private_state')
          .select('warehouse_id,updated_at,state').eq('warehouse_id',CLOUD_WAREHOUSE_ID).maybeSingle());
      } catch(e) { cloudStatus('بررسی وضعیت سرور ناموفق: '+(e && e.message || 'خطای اتصال'),true); return false; }
      if(readError){cloudStatus('بررسی وضعیت سرور ناموفق: '+readError.message,true);return false;}
      // نگهبان ایمنی: دستگاه خالی/کم‌داده هرگز نسخه کامل سرور را پاک نمی‌کند
      const serverCounts_=existing&&existing.state?syncCountsOf_(existing.state):(existing?cloudCounts_:{items:0,waybills:0,incomings:0,total:0});
      if(serverCounts_) cloudCounts_=serverCounts_;
      const guard_=window.AminBackup?AminBackup.pushGuard(syncCountsOf_(payload),serverCounts_):{blocked:syncCountsOf_(payload).total===0};
      renderSyncCounts_();
      if(guard_.blocked){
        cloudStatus('⛔ ارسال بسته است: این دستگاه '+(guard_.reason==='empty'?'خالی است':'از نصف نسخه سرور کم‌داده‌تر است')+' و ارسال، نسخه کامل سرور را پاک می‌کند. اول «⬇ دریافت نسخه کامل روی گوشی مدیر» را بزن.',true);
        return false;
      }
      const lc_=syncCountsOf_(payload), sc_=serverCounts_;
      if(!confirm('نسخه فعلی این گوشی (کالا '+lc_.items+'، حواله '+lc_.waybills+') در سرور ذخیره می‌شود و نسخه سرور'+(sc_?' (کالا '+sc_.items+'، حواله '+sc_.waybills+')':'')+' را جایگزین می‌کند. فقط اگر از صحت اطلاعات مطمئنی ادامه بده.'))return;
      const lastKnown=localStorage.getItem(CLOUD_UPDATED_KEY)||'';
      if(existing && existing.updated_at && lastKnown && String(existing.updated_at) > lastKnown){
        const when=new Date(existing.updated_at).toLocaleString(calLocale());
        if(!confirm('هشدار تداخل: روی سرور نسخهٔ جدیدتری ثبت شده است ('+when+'). ممکن است دستگاه دیگری داده فرستاده باشد. آیا مطمئنید می‌خواهید روی آن بازنویسی کنید؟')){
          cloudStatus('ارسال لغو شد؛ ابتدا «دریافت از سرور» را بررسی کن.');
          return;
        }
      }
      cloudStatus('در حال ارسال اطلاعات به سرور...');
      if(JSON.stringify(state)!==payloadFingerprint){cloudStatus('داده‌های این دستگاه هنگام بررسی تغییر کرد؛ ارسال لغو شد. دوباره بررسی و ارسال کنید.',true);return;}
      const nowIso=new Date().toISOString();
      let result;
      try {
        if(existing){
          let updateQuery=cloudClient.from('warehouse_private_state').update({state:payload,updated_at:nowIso}).eq('warehouse_id',CLOUD_WAREHOUSE_ID);
          updateQuery=existing.updated_at ? updateQuery.eq('updated_at',existing.updated_at) : updateQuery.is('updated_at',null);
          result=await updateQuery.select('updated_at').maybeSingle();
        }else{
          result=await cloudClient.from('warehouse_private_state').insert({warehouse_id:CLOUD_WAREHOUSE_ID,state:payload,updated_at:nowIso}).select('updated_at').maybeSingle();
        }
      } catch(e) { cloudStatus('ارسال ناموفق: '+(e && e.message || 'خطای اتصال'),true); return false; }
      if(result.error){cloudStatus('ارسال ناموفق: '+result.error.message,true);return false;}
      if(!result.data){cloudStatus('تداخل هم‌زمان: نسخه سرور تغییر کرده است؛ هیچ داده‌ای منتشر نشد. ابتدا از سرور دریافت کنید.',true);return;}
      const inventoryRows=(payload.items||[]).filter(item=>!item.archived).map(item=>({
        warehouse_id:CLOUD_WAREHOUSE_ID,
        item_id:String(item.id||item.code||''),
        code:String(item.code||''),
        name:String(item.name||''),
        size:String(item.size||''),
        grade:String(item.grade||''),
        stock_m2:Number(item.stockM2||0),
        brand:String(item.brand||''),
        m2_per_carton:Number(item.m2PerCarton||0),
        cartons_per_pallet:Number(item.cartonsPerPallet||0),
        weight_per_carton:Number(item.weightPerCarton||0),
        location:String(item.location||''),
        description:String(item.description||''),
        updated_at:nowIso
      }));
      let publishError;
      try { ({error:publishError}=await cloudClient.rpc('publish_inventory',{p_warehouse_id:CLOUD_WAREHOUSE_ID,p_rows:inventoryRows})); }
      catch(e) { cloudStatus('نسخه کامل مدیر ذخیره شد، اما ارسال موجودی برای دوستان ناموفق بود (دوباره «ارسال» بزن): '+(e && e.message || 'خطای اتصال'),true); return false; }
      if(publishError){cloudStatus('نسخه کامل مدیر ذخیره شد، اما ارسال موجودی برای دوستان ناموفق بود (دوباره «ارسال» بزن): '+publishError.message,true);return false;}
      try{
        localStorage.setItem('lastServerSendAt', String(Date.now()));
        localStorage.setItem(CLOUD_UPDATED_KEY, nowIso);
      }catch(e){}
      cloudCounts_=syncCountsOf_(payload); renderSyncCounts_();
      cloudStatus('موجودی کالاها برای دوستان منتشر شد؛ نسخه کامل و خصوصی مدیر نیز ذخیره شد. دوستان فقط موجودی را می‌بینند.');
    }
    async function cloudLogout(){
      let signOutError = null;
      try { if(cloudClient) { const result = await cloudClient.auth.signOut({ scope: 'local' }); signOutError = result && result.error; } }
      catch (e) { signOutError = e; }
      cloudUser=null; cloudRole=null; cloudSetCachedRole_('');
      document.body.classList.remove('inventory-viewer-mode','manager-authenticated');
      document.getElementById('inventoryViewer').style.display='none';
      document.getElementById('cloudLoginFields').style.display='flex';
      document.getElementById('cloudActions').style.display='none';
      cloudStatus(signOutError ? 'خروج از نمایش این دستگاه انجام شد؛ قطع نشست روی سرور ناموفق بود. اتصال اینترنت را بررسی کنید.' : 'از حساب آنلاین خارج شدی. اطلاعات محلی گوشی تغییر نکرد.', !!signOutError);
    }
    bootCloud();

    // ==================== INIT ====================
    document.getElementById('wbDate').value = todayISO();
    (function(){
      const cfg = window.WAREHOUSE_CLOUD_CONFIG || {};
      const hasKey = typeof cfg.anonKey === 'string' && cfg.anonKey.trim() !== '' && !/PASTE_/.test(cfg.anonKey);
      if (!hasKey) {
        document.body.classList.add('manager-authenticated');
        const p = document.getElementById('cloudPanel'); if (p) p.style.display = 'none';
      }
    })();
    loadState();
    // هر تغییری در صفحه (مودال، لیست تازه، رندر مجدد) ارقام را با تنظیم هماهنگ می‌کند
    // v5.18.43: فقط گره‌های تغییرکرده پردازش می‌شوند؛ قبلاً هر پیام/متن موقت MOBO
    // کل بدنهٔ صفحه (جدول موجودی و همهٔ فیلدها) را دوباره اسکن می‌کرد.
    if (typeof MutationObserver === 'function' && document.body) {
      let queued_ = false;
      const pendingRoots_ = new Set();
      const obs_ = new MutationObserver((muts) => {
        if (!digitsAreLatin_()) return;
        muts.forEach(m => {
          if (m.type === 'characterData') {
            if (/[۰-۹٠-٩]/.test(m.target.nodeValue || '') && m.target.parentElement) pendingRoots_.add(m.target.parentElement);
          } else {
            m.addedNodes.forEach(n => { if (n.nodeType === 1) pendingRoots_.add(n); });
          }
        });
        if (!pendingRoots_.size || queued_) return;
        queued_ = true;
        setTimeout(() => {
          queued_ = false;
          const roots = [...pendingRoots_]; pendingRoots_.clear();
          roots.forEach(r => { try { if (r.isConnected) digitsLatin_(r); } catch (e) {} });
        }, 30);
      });
      try { obs_.observe(document.body, { childList: true, subtree: true, characterData: true }); } catch (e) {}
    }
    updateWbDateLabel();
    if (document.getElementById('inDate') && document.getElementById('inDate').value) updateInDateLabel();
    renderAll();
    applyStoredTheme();
    applyFont();
    applyThemeParts();
    loadThemePartsToForm();
    hideWarehouseSig();
    checkBackupReminder();
    { const lc = localStorage.getItem('lastColleague'); const wc = document.getElementById('wbColleague'); if (wc && lc && !wc.value) wc.value = lc; }
    refreshItemList();
    loadSettingsToForm();

    // میان‌بُرهای نصب (shortcuts مانیفست): باز شدن مستقیم روی تب خواسته‌شده با ?go=
    (function(){
      try {
        const m = /[?&]go=([a-z]+)/.exec(String(location.search || ''));
        const allowed = ['newwaybill', 'inventory', 'loading', 'daily', 'waybills', 'settings', 'more'];
        if (m && allowed.indexOf(m[1]) >= 0) {
          const t = m[1];
          setTimeout(function(){ try { window.switchTab(t); } catch(e){} }, 0);
        }
      } catch(e){}
    })();

    // Service Worker (basic offline)
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js')
          .then((reg) => {
            console.log('SW registered', reg.scope);
            // فایل‌های اختیاری (صدای آفلاین MOBO و…) فقط وقتی صفحه بیکار شد
            // یکی‌یکی پیش‌کش می‌شوند تا با باز شدن برنامه و MOBO رقابت نکنند.
            const askPrecache = () => {
              try {
                const worker = navigator.serviceWorker.controller || reg.active;
                if (worker) worker.postMessage({ type: 'PRECACHE_OPTIONAL' });
              } catch (e) {}
            };
            if ('requestIdleCallback' in window) requestIdleCallback(askPrecache, { timeout: 20000 });
            else setTimeout(askPrecache, 12000);
          })
          .catch((err) => console.log('SW registration failed', err));
      });
    }

    // Remove Netlify floating badge if injected
    function hideNetlifyBadge() {
      document.querySelectorAll('[data-netlify-deploy-id], .netlify-badge, #netlify-badge').forEach(el => el.remove());
      document.querySelectorAll('a[href*="netlify.com"]').forEach(a => {
        const style = window.getComputedStyle(a);
        if (style.position === 'fixed' || (a.parentElement && window.getComputedStyle(a.parentElement).position === 'fixed')) {
          a.remove();
        }
      });
    }
    hideNetlifyBadge();
    setTimeout(hideNetlifyBadge, 500);
    setTimeout(hideNetlifyBadge, 2000);
    // Observe DOM for late injection
    if (typeof MutationObserver !== 'undefined') {
      new MutationObserver((muts) => {
        const hit = muts.some(m => [...m.addedNodes].some(n => n.nodeType === 1 &&
          (n.matches('[data-netlify-deploy-id], .netlify-badge, #netlify-badge, a[href*="netlify.com"]') ||
           (n.querySelector && n.querySelector('[data-netlify-deploy-id], .netlify-badge, #netlify-badge, a[href*="netlify.com"]')))));
        if (hit) hideNetlifyBadge();
      }).observe(document.body, { childList: true, subtree: true });
    }

    // ===== شمارندهٔ اعداد =====
    function countUpStats_() {
      try {
        if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        var FA = '۰۱۲۳۴۵۶۷۸۹';
        function toEn(s) { return String(s).replace(/[۰-۹]/g, function (d) { return FA.indexOf(d); }).replace(/[^\d.\-]/g, ''); }
        function toFa(s) { return String(s).replace(/\d/g, function (d) { return FA[+d]; }).replace(/\./g, '٫').replace(/\B(?=(\d{3})+(?!\d))/g, '٬'); }
        document.querySelectorAll('.ds-cell .v, .stat .val').forEach(function (el) {
          var txt = (el.textContent || '').trim();
          if (!txt) return;
          var num = parseFloat(toEn(txt));
          if (!isFinite(num)) return;
          if (el.dataset.prevCount === txt) return;
          el.dataset.prevCount = txt;
          var isInt = toEn(txt).indexOf('.') === -1;
          var t0 = performance.now(), dur = 700;
          function step(now) {
            var k = Math.min(1, (now - t0) / dur);
            var eased = 1 - Math.pow(1 - k, 3);
            var cur = num * eased;
            el.textContent = isInt ? toFa(String(Math.round(cur))) : toFa(cur.toFixed(2));
            if (k < 1) requestAnimationFrame(step); else el.textContent = txt;
          }
          requestAnimationFrame(step);
        });
      } catch (e) {}
    }
    (function () {
      function start() {
        countUpStats_();
        var t = null;
        new MutationObserver(function (muts) {
          const hit = muts.some(m => [...m.addedNodes].some(n => n.nodeType === 1 &&
            !(n.closest && n.closest('.ds-cell,.stat')) &&
            ((n.classList && (n.classList.contains('ds-cell') || n.classList.contains('stat'))) ||
             (n.querySelector && n.querySelector('.ds-cell .v, .stat .val')))));
          if (!hit) return;
          clearTimeout(t); t = setTimeout(countUpStats_, 120);
        }).observe(document.body, { childList: true, subtree: true });
      }
      if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
    })();

/* ===== v5.7.3 — دفتر حساب مشتریان (Customer Ledger) ===== */
    function ensurePayments_() { if (!Array.isArray(state.payments)) state.payments = []; return state.payments; }
    function faDigitsToEn_(s) {
      const FA_ = '۰۱۲۳۴۵۶۷۸۹', AR_ = '٠١٢٣٤٥٦٧٨٩';
      return String(s == null ? '' : s).replace(/[۰-۹]/g, d => FA_.indexOf(d)).replace(/[٠-٩]/g, d => AR_.indexOf(d));
    }
    function parseTomanAmount_(raw, allowZero) {
      let value = faDigitsToEn_(raw).replace(/[٬،]/g, ',').replace(/[  ]/g, ' ').trim();
      if (!value) return null;
      // Accept either ungrouped digits or correctly grouped thousands; reject decimals and trailing junk.
      const groupedComma = /^\d{1,3}(?:,\d{3})+$/;
      const groupedSpace = /^\d{1,3}(?: \d{3})+$/;
      if (value.includes(',')) {
        if (!groupedComma.test(value)) return null;
        value = value.replace(/,/g, '');
      } else if (/\s/.test(value)) {
        if (!groupedSpace.test(value)) return null;
        value = value.replace(/\s/g, '');
      } else if (!/^\d+$/.test(value)) return null;
      const amount = Number(value);
      return Number.isSafeInteger(amount) && (allowZero ? amount >= 0 : amount > 0) ? amount : null;
    }
    window.__parseTomanAmount_ = parseTomanAmount_;
    function normPhone_(p) {
      let d = faDigitsToEn_(p).replace(/\D/g, '');
      if (d.indexOf('0098') === 0) d = d.slice(4);
      else if (d.indexOf('98') === 0 && d.length >= 12) d = d.slice(2);
      else if (d.indexOf('0') === 0 && d.length >= 10) d = d.slice(1);
      return d;
    }
    function normName_(s) {
      return String(s || '').replace(/[\u200c\u200f]/g, ' ').trim().toLowerCase()
        .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/\s+/g, ' ');
    }
    function custKeyOf_(name, phone) {
      const p = normPhone_(phone);
      if (p) return 'p:' + p;
      const n = normName_(name);
      return n ? 'n:' + n : '';
    }
    function historicalPricePerM2_(sale, itemId) {
      const item = (state.items || []).find(i => i.id === itemId) || {};
      const lines = (sale && sale.items || []).filter(line => line.itemId === itemId);
      for (const line of lines) {
        const area = recordedWaybillM2_(line, item);
        const value = Number(line.value);
        if (value > 0 && area > 0) return value / area;
        if (Number(line.valuePerM2) > 0) return Number(line.valuePerM2);
      }
      return Number(item.valuePerM2) || 0;
    }
    function saleLineValue_(line, sale) {
      const item = (state.items || []).find(i => i.id === line.itemId) || {};
      const area = recordedWaybillM2_(line, item);
      const stored = Number(line.value);
      if (stored > 0 && sale && sale.kind !== 'return') return stored;
      const savedRate = Number(line.valuePerM2);
      return area * (savedRate > 0 ? savedRate : (sale && sale.kind === 'return' ? historicalPricePerM2_(sale, line.itemId) : Number(item.valuePerM2) || 0));
    }
    function saleValue_(sale) {
      return (sale && sale.kind !== 'breakage' ? (sale.items || []).reduce((sum, line) => sum + saleLineValue_(line, sale), 0) : 0);
    }
    function returnEntriesForSale_(sale) {
      if (!sale) return [];
      const entries = [], ids = new Set();
      (state.waybills || []).filter(r => r.kind === 'return' && (r.returnOf === sale.id || r.refWaybillId === sale.id || String(r.refNo || '') === String(sale.no || ''))).forEach(r => {
        const key = r.id ? 'id:' + r.id : 'wb:' + (r.no || '') + ':' + (r.date || '');
        if (ids.has(key)) return; ids.add(key); entries.push({ doc: r, legacy: false });
      });
      (state.returns || []).filter(r => String(r.refNo || '') === String(sale.no || '') || r.refWaybillId === sale.id || r.returnOf === sale.id).forEach(r => {
        const key = r.id ? 'id:' + r.id : 'legacy:' + (r.refNo || '') + ':' + (r.date || '') + ':' + (r.itemId || '');
        if (ids.has(key)) return; ids.add(key); entries.push({ doc: r, legacy: true });
      });
      return entries;
    }
    function returnEntryValue_(sale, entry) {
      const doc = entry.doc;
      if (entry.legacy) {
        const item = (state.items || []).find(i => i.id === doc.itemId) || {};
        const area = Number(doc.m2) > 0 ? Number(doc.m2) : (Number(doc.cartons) || 0) * (Number(doc.m2PerCarton) || Number(item.m2PerCarton) || 0);
        return area * historicalPricePerM2_(sale, doc.itemId);
      }
      return (doc.items || []).reduce((sum, line) => {
        const item = (state.items || []).find(i => i.id === line.itemId) || {};
        const area = recordedWaybillM2_(line, item);
        const price = historicalPricePerM2_(sale, line.itemId);
        return sum + area * price;
      }, 0);
    }
    function wTotals_(w) {
      let cartons = 0, m2 = 0;
      (w.items || []).forEach(l => {
        const it = (state.items || []).find(i => i.id === l.itemId) || {};
        cartons += Number(l.cartons) || 0;
        m2 += recordedWaybillM2_(l, it);
      });
      if (w.kind === 'return') {
        const sale = (state.waybills || []).find(row => row.kind !== 'return' && (row.id === w.returnOf || row.id === w.refWaybillId || String(row.no || '') === String(w.refNo || '')));
        const returned = sale ? returnEntryValue_(sale, { doc: w, legacy: false }) : 0;
        return { val: -returned, cartons, m2 };
      }
      return { val: saleValue_(w), cartons, m2 };
    }
    function ledgerData_() {
      ensurePayments_();
      const map = new Map();
      const get = key => {
        if (!map.has(key)) map.set(key, { key, name: 'بی‌نام', phone: '', count: 0, cartons: 0, m2: 0, amount: 0, paid: 0, balance: 0, last: '' });
        return map.get(key);
      };
      const sales = (state.waybills || []).filter(w => w.kind !== 'return' && w.kind !== 'breakage');
      sales.forEach(w => {
        const key = custKeyOf_(w.customer, w.phone); if (!key) return;
        const c = get(key);
        if ((w.customer || '').trim()) c.name = w.customer.trim();
        if ((w.phone || '').trim()) c.phone = w.phone.trim();
        const t = wTotals_(w);
        c.count += 1; c.cartons += t.cartons; c.m2 += t.m2; c.amount += saleValue_(w);
        if ((w.date || '') > c.last) c.last = w.date || '';
      });
      sales.forEach(sale => {
        const key = custKeyOf_(sale.customer, sale.phone); if (!key) return;
        const c = get(key);
        returnEntriesForSale_(sale).forEach(entry => {
          const doc = entry.doc;
          const lines = entry.legacy ? [doc] : (doc.items || []);
          lines.forEach(line => {
            const item = (state.items || []).find(i => i.id === line.itemId) || {};
            const cartons = Number(line.cartons) || 0;
            const area = entry.legacy ? (Number(line.m2) > 0 ? Number(line.m2) : cartons * (Number(line.m2PerCarton) || Number(item.m2PerCarton) || 0)) : recordedWaybillM2_(line, item);
            c.cartons -= cartons; c.m2 -= area;
          });
          c.amount -= returnEntryValue_(sale, entry);
          if ((doc.date || '') > c.last) c.last = doc.date || '';
        });
      });
      state.payments.forEach(p => {
        const key = custKeyOf_(p.customer, p.phone); if (!key) return;
        const c = get(key);
        if ((p.customer || '').trim() && c.name === 'بی‌نام') c.name = p.customer.trim();
        c.paid += Number(p.amount) || 0;
      });
      const list = Array.from(map.values());
      list.forEach(c => { c.balance = Math.round((c.amount - c.paid) * 100) / 100; });
      list.sort((a, b) => (b.balance - a.balance) || a.name.localeCompare(b.name, 'fa'));
      return list;
    }
    window.__saleValueForLedger_ = saleValue_;
    window.__returnEntriesForSale_ = returnEntriesForSale_;
    window.__returnValueForSale_ = returnEntryValue_;

    function openLedger(key) {
      ensurePayments_();
      ledgerOpenKey_ = key || null; ledgerQuery_ = '';
      let ov = document.getElementById('ledgerOverlay');
      if (!ov) {
        ov = document.createElement('div');
        ov.className = 'modal-overlay'; ov.id = 'ledgerOverlay';
        ov.innerHTML = '<div class="modal ledger-modal"><button type="button" class="close-modal" onclick="closeLedger()">✕</button><div id="ledgerBody"></div></div>';
        ov.addEventListener('click', e => { if (e.target === ov) closeLedger(); });
        document.body.appendChild(ov);
      }
      ov.classList.add('show');
      renderLedger_();
    }
    function closeLedger() { const ov = document.getElementById('ledgerOverlay'); if (ov) ov.classList.remove('show'); }
    function ledgerQuerySet_(v) { ledgerQuery_ = v; const box = document.getElementById('ledgerListBody'); if (box) box.innerHTML = ledgerRows_(ledgerFilter_()); }
    function ledgerFilter_() {
      const list = ledgerData_();
      const q = ledgerQuery_.trim().toLowerCase();
      return q ? list.filter(c => (c.name + ' ' + c.phone).toLowerCase().indexOf(q) >= 0) : list;
    }
    function ledgerBack_() { ledgerOpenKey_ = null; renderLedger_(); }
    function ledgerOpen_(key) { ledgerOpenKey_ = key; renderLedger_(); }

    function ledgerListHtml_() {
      const list = ledgerData_();
      const debt = list.reduce((s, c) => s + (c.balance > 0.5 ? c.balance : 0), 0);
      const paidSum = list.reduce((s, c) => s + c.paid, 0);
      return '<h3 style="margin:0 0 4px">💰 دفتر حساب مشتریان</h3>' +
        '<div class="lg-sum">' +
          '<div class="lg-chip"><b>' + faNum(list.length) + '</b><small>مشتری</small></div>' +
          '<div class="lg-chip"><b style="color:#b91c1c">' + (debt ? faNum(debt) : '۰') + '</b><small>جمع بدهی (تومان)</small></div>' +
          '<div class="lg-chip"><b style="color:#2B2B2B">' + (paidSum ? faNum(paidSum) : '۰') + '</b><small>جمع دریافتی</small></div>' +
        '</div>' +
        '<input id="ledgerSearch" type="search" placeholder="جستجو: نام مشتری یا موبایل…" value="' + esc(ledgerQuery_) + '" oninput="ledgerQuerySet_(this.value)" style="width:100%;margin-bottom:10px" />' +
        '<div id="ledgerListBody">' + ledgerRows_(ledgerFilter_()) + '</div>';
    }
    function ledgerRows_(shown) {
      if (!shown.length) return '<div class="muted" style="text-align:center;padding:18px">مشتری‌ای پیدا نشد — با ثبت حواله، حساب مشتری خودکار ساخته می‌شود.</div>';
      return shown.map(c => {
        const owed = c.balance > 0.5, cred = c.balance < -0.5;
        const balCls = owed ? 'owed' : (cred ? 'cred' : 'ok');
        const balTxt = owed ? faNum(c.balance) : (cred ? faNum(-c.balance) : 'تسویه');
        const balLbl = owed ? 'بدهکار (تومان)' : (cred ? 'اعتبار (تومان)' : '✓ تسویه');
        return '<div class="lg-row" data-key="' + esc(c.key) + '" onclick="ledgerOpen_(this.dataset.key)">' +
          '<div><b>' + esc(c.name) + '</b><small>' + (c.phone ? esc(c.phone) + ' · ' : '') + (c.count ? faNum(c.count) + ' حواله' : 'بدون حواله') + (c.last ? ' · ' + faDate(c.last) : '') + '</small></div>' +
          '<div class="lg-bal ' + balCls + '">' + balTxt + '<small>' + balLbl + '</small></div>' +
        '</div>';
      }).join('');
    }

    function renderLedger_() {
      const body = document.getElementById('ledgerBody');
      if (!body) return;
      if (!ledgerOpenKey_) { body.innerHTML = ledgerListHtml_(); return; }
      const list = ledgerData_();
      const c = list.find(x => x.key === ledgerOpenKey_);
      if (!c) { ledgerOpenKey_ = null; renderLedger_(); return; }
      const wbs = (state.waybills || []).filter(w => custKeyOf_(w.customer, w.phone) === c.key);
      (state.waybills || []).filter(w => w.kind !== 'return' && w.kind !== 'breakage' && custKeyOf_(w.customer, w.phone) === c.key).forEach(sale => {
        returnEntriesForSale_(sale).filter(entry => entry.legacy).forEach(entry => {
          const r = entry.doc;
          wbs.push({ id: 'legacy-view-' + (r.id || sale.id), no: (r.refNo || sale.no || '') + '-R', date: r.date, customer: sale.customer, phone: sale.phone,
            kind: 'return', returnOf: sale.id, __legacyReturn: true, items: [{ itemId: r.itemId, cartons: r.cartons, m2: r.m2, m2PerCarton: r.m2PerCarton }] });
        });
      });
      const pays = ensurePayments_().filter(p => custKeyOf_(p.customer, p.phone) === c.key).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      const owed = c.balance > 0.5;
      let html =
        '<button type="button" class="btn btn-outline btn-sm" onclick="ledgerBack_()" style="margin-bottom:8px">→ بازگشت</button>' +
        '<h3 style="margin:0 0 2px">' + esc(c.name) + '</h3>' +
        (c.phone ? '<div class="muted" style="font-size:12px;margin-bottom:6px">' + esc(c.phone) + '</div>' : '<div style="height:8px"></div>') +
        '<div class="lg-stats">' +
          '<div class="lg-stat"><b>' + faNum(c.count) + '</b><small>حواله</small></div>' +
          '<div class="lg-stat"><b>' + faNum(c.cartons) + '</b><small>کارتن</small></div>' +
          '<div class="lg-stat"><b>' + faNum(c.m2) + '</b><small>متر مربع</small></div>' +
          '<div class="lg-stat"><b>' + faNum(c.amount) + '</b><small>مبلغ کل</small></div>' +
          '<div class="lg-stat"><b style="color:#2B2B2B">' + faNum(c.paid) + '</b><small>دریافتی</small></div>' +
          '<div class="lg-stat"><b style="color:' + (owed ? '#b91c1c' : '#2B2B2B') + '">' + faNum(Math.abs(c.balance)) + '</b><small>' + (owed ? 'بدهکاری' : 'اعتبار') + '</small></div>' +
        '</div>';
      if (wbs.length) {
        html += '<div style="font-weight:700;margin:10px 0 4px">حواله‌ها</div>';
        wbs.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '')).forEach(w => {
          const t = wTotals_(w);
          const kindTag = w.kind === 'return' ? ' <span class="badge-pending" style="font-size:10px">برگشتی</span>' : (w.kind === 'breakage' ? ' <span class="badge-pending" style="font-size:10px">شکستگی</span>' : '');
          html += '<div class="lg-wb"><span>' + faDate(w.date) + ' · حواله ' + esc(w.no || '') + kindTag + '</span><span>' + faNum(t.cartons) + ' کارتن · ' + faNum(t.val) + ' تومان</span></div>';
        });
      }
      html += '<div class="lg-form"><div style="font-weight:700">💵 ثبت دریافت</div>' +
        '<div class="row2"><input id="lpAmount" type="text" inputmode="numeric" placeholder="مبلغ (تومان)" /><input id="lpDate" type="date" value="' + todayISO() + '" /></div>' +
        '<div class="row2"><input id="lpNote" type="text" placeholder="توضیح (اختیاری)" /><button type="button" class="btn btn-primary btn-sm" onclick="addLedgerPayment_()">ثبت</button></div></div>';
      if (pays.length) {
        html += '<div style="font-weight:700;margin:10px 0 4px">دریافت‌ها</div>';
        pays.forEach(p => {
          html += '<div class="lg-pay"><span>' + faDate(p.date) + (p.note ? ' · ' + esc(p.note) : '') + '</span><span><b style="color:#2B2B2B">' + faNum(p.amount) + '</b> <button type="button" class="lg-del" onclick="delLedgerPayment_(\'' + escJsAttr(p.id) + '\')" title="حذف">✕</button></span></div>';
        });
      }
      body.innerHTML = html;
    }

    function addLedgerPayment_() {
      ensurePayments_();
      const amt = parseTomanAmount_(document.getElementById('lpAmount').value || '');
      if (amt === null) { toast('مبلغ صحیح را با ارقام و جداکننده هزارگان معتبر وارد کنید'); return; }
      const c = ledgerData_().find(x => x.key === ledgerOpenKey_) || { name: '', phone: '' };
      state.payments.push({
        id: 'p' + Date.now() + '' + Math.floor(Math.random() * 1000),
        customer: c.name, phone: c.phone, amount: amt,
        date: document.getElementById('lpDate').value || todayISO(),
        note: (document.getElementById('lpNote').value || '').trim(),
        createdAt: new Date().toISOString()
      });
      if (!saveState()) return false;
      renderLedger_();
      toast('دریافت ثبت شد ✅');
    }
    function delLedgerPayment_(id) {
      if (!confirm('این دریافت حذف شود؟')) return;
      ensurePayments_();
      state.payments = state.payments.filter(p => p.id !== id);
      if (!saveState()) return false;
      renderLedger_();
      toast('دریافت حذف شد');
    }
/* ===== v5.7.4 — میکروراکشن: ریپل طلایی + هپتیک سبک ===== */
(function () {
  function ripple_(e) {
    try {
      var el = (e.target && e.target.closest) ? e.target.closest('.btn, .chip, .ds-cell, .quick-tool-btn, .lg-row') : null;
      if (!el || el.disabled) return;
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      var r = el.getBoundingClientRect();
      var s = Math.max(r.width, r.height) * 2.1;
      var cx = e.clientX || 0, cy = e.clientY || 0;
      if (!cx && !cy) { cx = r.left + r.width / 2; cy = r.top + r.height / 2; }
      var span = document.createElement('span');
      span.className = 'ripple-ink';
      span.style.width = span.style.height = s + 'px';
      span.style.left = (cx - r.left - s / 2) + 'px';
      span.style.top = (cy - r.top - s / 2) + 'px';
      try { if (getComputedStyle(el).position === 'static') el.style.position = 'relative'; } catch (e2) {}
      el.appendChild(span);
      setTimeout(function () { try { span.remove(); } catch (e3) {} }, 620);
      if (el.classList.contains('btn-primary') || el.classList.contains('btn-danger')) {
        if (navigator.vibrate) { try { navigator.vibrate(8); } catch (e4) {} }
      }
    } catch (err) { /* بی‌صدا */ }
  }
  document.addEventListener('pointerdown', ripple_, { passive: true });
})();
/* ===== v5.7.6 — آیکون‌های سریع (هدف ماه + کمبودها + نقشه انبار) به‌شکل مودال؛ صفحه‌ی اصلی پاک ===== */
(function () {
  'use strict';

  function digitsEn_(s) {
    const FA_ = '۰۱۲۳۴۵۶۷۸۹', AR_ = '٠١٢٣٤٥٦٧٨٩';
    return String(s == null ? '' : s).replace(/[۰-۹]/g, d => FA_.indexOf(d)).replace(/[٠-٩]/g, d => AR_.indexOf(d));
  }
  function fa0_(n) { return (typeof faNum === 'function') ? faNum(Math.round(n), 0) : String(Math.round(n)); }
  function prevYM_(y, m) { return m === 1 ? { y: y - 1, m: 12 } : { y: y, m: m - 1 }; }

  function monthSales_(y, m) {
    let sum = 0;
    const bills = state.waybills || [];
    bills.forEach(w => {
      if (w.kind === 'breakage' || w.kind === 'return' || !w.date) return;
      let k; try { k = jalaliYM(w.date); } catch (e) { return; }
      if (k.y !== y || k.m !== m) return;
      const value = typeof window.__saleValueForLedger_ === 'function'
        ? window.__saleValueForLedger_(w)
        : (w.items || []).reduce((acc, line) => acc + (Number(line.value) || 0), 0);
      sum += value;
    });
    bills.filter(w => w.kind !== 'return' && w.kind !== 'breakage').forEach(sale => {
      const entries = typeof window.__returnEntriesForSale_ === 'function' ? window.__returnEntriesForSale_(sale) : [];
      entries.forEach(entry => {
        let k; try { k = jalaliYM(entry.doc.date); } catch (e) { return; }
        if (k.y === y && k.m === m && typeof window.__returnValueForSale_ === 'function') sum -= window.__returnValueForSale_(sale, entry);
      });
    });
    return sum;
  }

  function minForItem_(it) {
    const ms = (state.settings && state.settings.minStock) || {};
    const bySize = Number(ms[it.size]) || 0;
    const byCode = Number(ms['#' + (it.code || '')]) || 0;
    return Math.max(bySize, byCode);
  }
  function lowItems_() {
    return (state.items || [])
      .filter(it => { const mn = minForItem_(it); return mn > 0 && (Number(it.stockM2) || 0) < mn; })
      .sort((a, b) => (Number(a.stockM2) || 0) - (Number(b.stockM2) || 0));
  }
  function hasAnyThreshold_() {
    const ms = (state.settings && state.settings.minStock) || {};
    return Object.keys(ms).some(k => Number(ms[k]) > 0);
  }

  /* ---------- ردیف آیکون‌ها روی کارت داشبورد ---------- */
  function buildTools_(card) {
    let tools = card.querySelector('.ds-tools');
    if (tools) return tools;
    card.style.position = 'relative';
    tools = document.createElement('div');
    tools.className = 'ds-tools';
    const svgGoal = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="0.9" fill="currentColor" stroke="none"/></svg>';
    const svgLow = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5 22 20H2Z"/><line x1="12" y1="10" x2="12" y2="14.5"/><circle cx="12" cy="17.3" r="0.8" fill="currentColor" stroke="none"/></svg>';
    const svgMap = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z"/><line x1="9" y1="4" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="20"/></svg>';
    tools.innerHTML =
      '<button type="button" class="ds-tool" id="goalToolBtn" title="هدف ماه" aria-label="هدف ماه">' + svgGoal + '</button>' +
      '<button type="button" class="ds-tool" id="lowToolBtn" title="موجودی رو به اتمام" aria-label="موجودی رو به اتمام">' + svgLow + '<span class="ds-tool-badge" id="lowToolBadge" style="display:none"></span></button>' +
      '<button type="button" class="ds-tool" id="mapToolBtn" title="نقشه انبار" aria-label="نقشه انبار">' + svgMap + '</button>';
    card.appendChild(tools);
    tools.querySelector('#goalToolBtn').addEventListener('click', function (e) { e.stopPropagation(); openGoalModal_(); });
    tools.querySelector('#lowToolBtn').addEventListener('click', function (e) { e.stopPropagation(); openLowModal_(); });
    tools.querySelector('#mapToolBtn').addEventListener('click', function (e) { e.stopPropagation(); switchTab('more'); showMore('whmap'); });
    return tools;
  }
  function ensureTools_() {
    const grid = document.querySelector('.ds-grid');
    if (!grid) return;
    const card = grid.closest('.card') || grid.parentElement;
    if (!card) return;
    const tools = buildTools_(card);
    const lows = lowItems_();
    const badge = tools.querySelector('#lowToolBadge');
    const lowBtn = tools.querySelector('#lowToolBtn');
    lowBtn.style.display = (lows.length || hasAnyThreshold_()) ? 'inline-flex' : 'none';
    if (lows.length) {
      badge.style.display = 'inline-flex';
      const txt = fa0_(lows.length);
      if (badge.textContent !== txt) badge.textContent = txt;  // فقط در تغییر، تا حلقه‌ی observer نشود
    } else { badge.style.display = 'none'; }
  }

  /* ---------- مودال هدف ماه ---------- */
  function ensureGoalOverlay_() {
    let ov = document.getElementById('goalOverlay');
    if (ov) return ov;
    ov = document.createElement('div');
    ov.className = 'modal-overlay'; ov.id = 'goalOverlay';
    ov.innerHTML = '<div class="modal goal-modal"><button type="button" class="close-modal" aria-label="بستن">✕</button><div id="goalModalBody"></div></div>';
    ov.addEventListener('click', function (e) { if (e.target === ov) ov.classList.remove('show'); });
    ov.querySelector('.close-modal').addEventListener('click', function () { ov.classList.remove('show'); });
    document.body.appendChild(ov);
    return ov;
  }
  function openGoalModal_() {
    ensureGoalOverlay_();
    document.getElementById('goalOverlay').classList.add('show');
    renderGoalModal_();
  }
  function renderGoalModal_() {
    const body = document.getElementById('goalModalBody');
    if (!body) return;
    const now = jalaliYM(todayISO());
    const prev = prevYM_(now.y, now.m);
    const cur = monthSales_(now.y, now.m);
    const last = monthSales_(prev.y, prev.m);
    const goal = Number((state.settings || {}).monthlyGoal) || 0;
    const pct = goal > 0 ? Math.round(cur / goal * 100) : 0;
    const C = 2 * Math.PI * 36;
    let html =
      '<div class="goal-head"><h3 style="margin:0">🎯 هدف ماه</h3><span class="goal-note">فروش حواله‌های این ماه — برگشتی‌ها کم می‌شود</span></div>' +
      '<div class="goal-body">' +
        '<div class="goal-ring">' +
          '<svg viewBox="0 0 84 84" aria-hidden="true">' +
            '<defs><linearGradient id="goalGrad" x1="0" y1="0" x2="1" y2="1">' +
              '<stop offset="0" stop-color="#989898"/><stop offset="1" stop-color="#7E7E7E"/>' +
            '</linearGradient></defs>' +
            '<circle class="gr-track" cx="42" cy="42" r="36"/>' +
            '<circle class="gr-bar" cx="42" cy="42" r="36" transform="rotate(-90 42 42)" style="stroke-dasharray:' + C + ';stroke-dashoffset:' + (C * (1 - Math.min(1, Math.max(0, pct / 100)))) + '"/>' +
          '</svg>' +
          '<div class="gr-center"><b>' + (goal > 0 ? (fa0_(pct) + '٪') : '—') + '</b><small>از هدف</small></div>' +
        '</div>' +
        '<div class="goal-stats">' +
          '<div class="goal-line"><span>فروش این ماه</span><b>' + fa0_(cur) + ' تومان</b></div>' +
          '<div class="goal-line"><span>هدف (تومان)</span><input id="goalInput" type="text" inputmode="numeric" placeholder="مثلاً 500000000" value="' + (goal > 0 ? goal : '') + '" /></div>' +
          '<div id="goalCmp">' +
            (goal <= 0
              ? '<span class="goal-chip warn">اول هدف ماه را وارد کنید</span>'
              : (last > 0
                ? (function () { const diff = Math.round((cur - last) / last * 100); const up = diff >= 0; return '<span class="goal-chip ' + (up ? 'up' : 'down') + '">' + (up ? '▲' : '▼') + ' ' + fa0_(Math.abs(diff)) + '٪ نسبت به ماه قبل (' + fa0_(last) + ')</span>'; })()
                : '<span class="goal-chip">ماه قبل حرکتی ثبت نشده</span>')) +
          '</div>' +
        '</div>' +
      '</div>';
    body.innerHTML = html;
    const inp = body.querySelector('#goalInput');
    inp.addEventListener('change', function () {
      const val = parseTomanAmount_(inp.value, true);
      if (val === null) { toast('هدف را با ارقام و جداکننده هزارگان معتبر وارد کنید'); return; }
      if (!state.settings) state.settings = {};
      state.settings.monthlyGoal = val;
      if (!saveState()) { renderGoalModal_(); return; }
      renderGoalModal_();
      toast('هدف ماه ثبت شد 🎯');
    });
  }

  /* ---------- مودال کمبودها ---------- */
  function ensureLowOverlay_() {
    let ov = document.getElementById('lowOverlay');
    if (ov) return ov;
    ov = document.createElement('div');
    ov.className = 'modal-overlay'; ov.id = 'lowOverlay';
    ov.innerHTML = '<div class="modal low-modal"><button type="button" class="close-modal" aria-label="بستن">✕</button><div id="lowModalBody"></div></div>';
    ov.addEventListener('click', function (e) { if (e.target === ov) ov.classList.remove('show'); });
    ov.querySelector('.close-modal').addEventListener('click', function () { ov.classList.remove('show'); });
    document.body.appendChild(ov);
    return ov;
  }
  function openLowModal_() {
    ensureLowOverlay_();
    document.getElementById('lowOverlay').classList.add('show');
    renderLowModal_();
  }
  function renderLowModal_() {
    const body = document.getElementById('lowModalBody');
    if (!body) return;
    const lows = lowItems_();
    if (!lows.length) {
      const ms = (state.settings || {}).minStock || {};
      const n = Object.keys(ms).filter(k => Number(ms[k]) > 0).length;
      body.innerHTML = '<h3 style="margin:0 0 6px">⚠️ موجودی رو به اتمام</h3><div class="muted" style="font-size:12.5px">موجودی‌ها سالم است ✓ — حد هشدار برای ' + fa0_(n) + ' سایز/کد فعال است.</div>' +
        '<div style="margin-top:10px"><button type="button" class="btn btn-outline btn-sm" id="lowGoSettings">تنظیم حد موجودی</button></div>';
      body.querySelector('#lowGoSettings').addEventListener('click', function () {
        document.getElementById('lowOverlay').classList.remove('show');
        switchTab('settings');
      });
      return;
    }
    let html = '<div class="goal-head"><h3 style="margin:0;color:#b91c1c">⚠️ موجودی رو به اتمام</h3><span class="goal-note">' + fa0_(lows.length) + ' قلم زیر حد هشدار</span></div>';
    lows.slice(0, 12).forEach(it => {
      const mn = minForItem_(it);
      const st = (typeof faNum === 'function') ? faNum(Number(it.stockM2) || 0) : String(it.stockM2);
      html += '<div class="lg-wb low-row"><span><b>' + esc(it.code || '') + '</b> · ' + esc(it.name || '') + (it.size ? ' · ' + esc(it.size) : '') + '</span><span class="low-vals">' + st + ' از ' + fa0_(mn) + ' متر</span></div>';
    });
    if (lows.length > 12) html += '<div class="muted" style="font-size:11px;padding:4px">…و ' + fa0_(lows.length - 12) + ' قلم دیگر</div>';
    html += '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">' +
      '<button type="button" class="btn btn-outline btn-sm" id="lowSeeList">دیدن در فهرست</button>' +
      '<button type="button" class="btn btn-outline btn-sm" id="lowGoSettings">تنظیم حد موجودی</button></div>';
    body.innerHTML = html;
    body.querySelector('#lowSeeList').addEventListener('click', function () {
      document.getElementById('lowOverlay').classList.remove('show');
      if (window.showLowStockFilter) showLowStockFilter();
    });
    body.querySelector('#lowGoSettings').addEventListener('click', function () {
      document.getElementById('lowOverlay').classList.remove('show');
      switchTab('settings');
    });
  }

  function renderGoalTools_() { try { ensureTools_(); } catch (e) { /* بی‌صدا */ } }
  window.renderGoalTools_ = renderGoalTools_;
  window.openGoalModal_ = openGoalModal_;
  window.openLowModal_ = openLowModal_;
  setTimeout(renderGoalTools_, 100);
  setTimeout(renderGoalTools_, 800);
  try {
    let toolsSch_ = false;
    new MutationObserver(function (muts) {
      const hit = muts.some(m => [...m.addedNodes].some(n => n.nodeType === 1 &&
        ((n.classList && n.classList.contains('ds-grid')) || (n.querySelector && n.querySelector('.ds-grid')))));
      if (!hit || toolsSch_) return;
      toolsSch_ = true;
      requestAnimationFrame(function () { toolsSch_ = false; try { ensureTools_(); } catch (e) {} });
    }).observe(document.body, { childList: true, subtree: true });
  } catch (e) { /* بی‌صدا */ }
})();
/* ===== v5.7.7 — تم خودکار + صفحه پیام مشتری + دفترچه گروهی + پیشنهاد شماره + کمکی نقشه ===== */
(function () {
  'use strict';

  function digitsEn_(s) {
    const FA_ = '۰۱۲۳۴۵۶۷۸۹', AR_ = '٠١٢٣٤٥٦٧٨٩';
    return String(s == null ? '' : s).replace(/[۰-۹]/g, d => FA_.indexOf(d)).replace(/[٠-٩]/g, d => AR_.indexOf(d));
  }
  function fa0_(n) { return (typeof faNum === 'function') ? faNum(n, 0) : String(n); }
  function esc_(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  /* ---------- ۱) تم خودکار: از ۱۸ تا ۶ صبح حالت شب ---------- */
  function syncAutoBtn_() {
    const b = document.getElementById('autoThemeBtn'); if (!b) return;
    const on = localStorage.getItem('themeAuto') === '1';
    b.textContent = on ? '🌙 تم خودکار: روشن' : '🌙 تم خودکار: خاموش';
    b.style.borderColor = on ? '#7E7E7E' : '';
    b.style.color = on ? '#7E7E7E' : '';
  }
  function autoThemeApply_(forceHour) {
    const on = localStorage.getItem('themeAuto') === '1';
    if (!on && forceHour == null) { syncAutoBtn_(); return document.body.classList.contains('theme-dark'); }
    const h = forceHour != null ? forceHour : new Date().getHours();
    const dark = (h >= 18 || h < 6);
    document.body.classList.toggle('theme-dark', dark);
    syncThemeChrome_();
    syncAutoBtn_();
    return dark;
  }
  function mountAutoThemeBtn_() {
    const tb = document.getElementById('themeBtn');
    if (!tb || !tb.parentElement || document.getElementById('autoThemeBtn')) return;
    const b = document.createElement('button');
    b.id = 'autoThemeBtn';
    b.className = 'btn btn-outline btn-block';
    b.style.marginTop = '8px';
    b.onclick = function () {
      const on = localStorage.getItem('themeAuto') === '1';
      if (on) { localStorage.setItem('themeAuto', '0'); syncAutoBtn_(); toast('تم خودکار خاموش شد'); }
      else {
        localStorage.setItem('themeAuto', '1');
        const d = autoThemeApply_();
        toast(d ? 'تم خودکار روشن — الان ساعت شب است، حالت شب فعال شد' : 'تم خودکار روشن — از ۱۸ تا ۶ شب خودش حالت شب می‌شود');
      }
    };
    tb.parentElement.appendChild(b);
    syncAutoBtn_();
  }
  const __ttOrig = window.toggleTheme;
  window.toggleTheme = function () {
    if (localStorage.getItem('themeAuto') === '1') {
      localStorage.setItem('themeAuto', '0');
      syncAutoBtn_();
      try { toast('تم خودکار خاموش شد'); } catch (e) {}
    }
    if (__ttOrig) __ttOrig();
  };
  window.__autoThemeApply_ = autoThemeApply_;

  /* ---------- ۲) صفحه پیام مشتری ---------- */
  function cmText_(wb) {
    let text = (state.settings && state.settings.smsTemplate) || (typeof DEFAULT_SETTINGS !== 'undefined' && DEFAULT_SETTINGS.smsTemplate) || '';
    return String(text)
      .replace(/\{customer\}/g, wb.customer || '')
      .replace(/\{no\}/g, wb.no || '')
      .replace(/\{address\}/g, (state.settings && state.settings.address) || '')
      .replace(/\{map\}/g, (state.settings && state.settings.mapLink) || '');
  }
  function waLink_(phone, text) {
    let p = digitsEn_(phone || '').replace(/\D/g, '');
    if (!p) return '';
    if (p.indexOf('00') === 0) p = p.slice(2);
    if (p.indexOf('98') !== 0) {
      if (p.indexOf('0') === 0) p = '98' + p.slice(1);
      else if (/^9\d{9}$/.test(p)) p = '98' + p;
    }
    return 'https://wa.me/' + p + '?text=' + encodeURIComponent(text || '');
  }
  window.__waLink_ = waLink_;
  window.__cmText_ = cmText_;

  var __cmWb_ = null;
  function cmCurrentText_() { const t = document.getElementById('cmText'); return t ? t.value : ''; }
  function saveCmEdits_(wb) {
    const n = document.getElementById('cmName').value.trim();
    const p = document.getElementById('cmPhone').value.trim();
    let changed = false;
    if (n && n !== wb.customer) { wb.customer = n; changed = true; }
    if (p !== (wb.phone || '')) { wb.phone = p; changed = true; }
    if (changed) {
      try { saveContact_('customer', wb.customer, wb.phone); } catch (e) {}
      if (!saveState()) return false;
      try { renderAll(); } catch (e) {}
    }
  }
  function ensureCustMsgOverlay_() {
    let ov = document.getElementById('custMsgOverlay');
    if (ov) return ov;
    ov = document.createElement('div');
    ov.className = 'modal-overlay'; ov.id = 'custMsgOverlay';
    ov.innerHTML =
      '<div class="modal cust-modal"><button type="button" class="close-modal" aria-label="بستن">✕</button>' +
      '<div class="cm-head"><h3 style="margin:0">💬 پیام مشتری</h3><span class="cm-note">متن از قالب پیامک ساخته شده — ویرایش کن و هرطور خواستی بفرست</span></div>' +
      '<div class="cm-row"><input id="cmName" placeholder="نام مشتری" /><input id="cmPhone" type="tel" placeholder="09…" /></div>' +
      '<textarea id="cmText" rows="6"></textarea>' +
      '<div class="cm-actions">' +
      '<button type="button" class="btn" id="cmWa">واتساپ</button>' +
      '<button type="button" class="btn btn-outline" id="cmSms">پیامک</button>' +
      '<button type="button" class="btn btn-outline" id="cmCopy">کپی متن</button>' +
      '<button type="button" class="btn btn-outline" id="cmShare">اشتراک</button>' +
      '</div></div>';
    ov.addEventListener('click', function (e) { if (e.target === ov) ov.classList.remove('show'); });
    ov.querySelector('.close-modal').addEventListener('click', function () { ov.classList.remove('show'); });
    ov.querySelector('#cmWa').addEventListener('click', function () {
      const wb = __cmWb_; if (!wb) return;
      saveCmEdits_(wb);
      const link = waLink_(document.getElementById('cmPhone').value, cmCurrentText_());
      if (!link) { toast('شماره مشتری ثبت نیست — شماره را بالا بنویس'); document.getElementById('cmPhone').focus(); return; }
      window.open(link, '_blank');
    });
    ov.querySelector('#cmSms').addEventListener('click', function () {
      const wb = __cmWb_; if (!wb) return;
      saveCmEdits_(wb);
      const ph = digitsEn_(document.getElementById('cmPhone').value).replace(/\D/g, '');
      if (!ph) { toast('شماره مشتری ثبت نیست'); document.getElementById('cmPhone').focus(); return; }
      window.location.href = 'sms:' + ph + '?body=' + encodeURIComponent(cmCurrentText_());
    });
    ov.querySelector('#cmCopy').addEventListener('click', function () {
      const t = cmCurrentText_();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(t).then(function () { toast('متن کپی شد'); }, function () { toast('کپی پشتیبانی نمی‌شود'); });
      } else toast('کپی پشتیبانی نمی‌شود');
    });
    ov.querySelector('#cmShare').addEventListener('click', function () {
      const wb = __cmWb_; if (!wb) return;
      saveCmEdits_(wb);
      const t = cmCurrentText_();
      if (navigator.share) { try { navigator.share({ text: t }).catch(function () {}); } catch (e) {} }
      else if (navigator.clipboard) { navigator.clipboard.writeText(t).then(function () { toast('متن کپی شد'); }); }
    });
    document.body.appendChild(ov);
    return ov;
  }
  function openCustMsg_(id) {
    const wb = (state.waybills || []).find(w => w.id === id);
    if (!wb) { toast('حواله پیدا نشد'); return; }
    __cmWb_ = wb;
    const ov = ensureCustMsgOverlay_();
    document.getElementById('cmName').value = wb.customer || '';
    document.getElementById('cmPhone').value = wb.phone || '';
    document.getElementById('cmText').value = cmText_(wb);
    ov.classList.add('show');
  }
  window.openCustMsg_ = openCustMsg_;

  /* ---------- ۳) دفترچه تلفن: ذخیره خودکار + ورود گروهی ---------- */
  function saveContact_(type, name, phone) {
    name = String(name || '').trim(); if (!name) return;
    state.book = state.book || { drivers: {}, colleagues: {} };
    const key = type === 'customer' ? 'customers' : (type === 'driver' ? 'drivers' : 'colleagues');
    state.book[key] = state.book[key] || {};
    const old = state.book[key][name] || {};
    state.book[key][name] = { phone: String(phone || old.phone || ''), at: Date.now() };
  }
  window.saveContact_ = saveContact_;

  window.saveBookBulk_ = function () {
    const ta = document.getElementById('bookBulk');
    if (!ta) return;
    const typeSel = document.getElementById('bookType');
    const type = (typeSel && typeSel.value) || 'customer';
    const key = type === 'customer' ? 'customers' : (type === 'driver' ? 'drivers' : 'colleagues');
    state.book = state.book || {};
    state.book[key] = state.book[key] || {};
    let ok = 0, skip = 0;
    String(ta.value || '').split(/\n+/).forEach(function (line) {
      const L = digitsEn_(line);
      const cands = L.match(/\+?\d[\d\s\-()]{7,18}\d/g) || [];
      let phoneRaw = '', best = 0;
      cands.forEach(function (c) {
        const d = c.replace(/\D/g, '');
        let score = 0;
        if (/^00989\d{9}$/.test(d) || /^989\d{9}$/.test(d)) score = 100;
        else if (/^09\d{9}$/.test(d)) score = 90;
        else if (/^9\d{9}$/.test(d)) score = 80;
        else if (d.length >= 10 && d.length <= 13) score = 40;
        if (score > best) { best = score; phoneRaw = c.trim(); }
      });
      if (!phoneRaw) { skip++; return; }
      const name = L.replace(phoneRaw, ' ').replace(/[،,;:–\-()]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (!name) { skip++; return; }
      state.book[key][name] = { phone: phoneRaw, at: Date.now() };
      ok++;
    });
    if (!saveState()) { try { renderBook(); } catch (e) {} return false; }
    try { renderBook(); } catch (e) {}
    ta.value = '';
    toast(fa0_(ok) + ' شماره ذخیره شد' + (skip ? ' — ' + fa0_(skip) + ' خط بدون شماره رد شد' : ''));
  };

  /* ---------- پیشنهاد شماره روی فرم حواله ---------- */
  function wbContacts_() {
    const book = state.book || {};
    const cust = {}, custPhone = {};
    (state.waybills || []).forEach(function (w) {
      if (w.customer && !(w.customer in cust)) { cust[w.customer] = 1; custPhone[w.customer] = w.phone || ''; }
    });
    Object.keys(book.customers || {}).forEach(function (n) {
      if (!(n in cust)) { cust[n] = 1; custPhone[n] = ''; }
      const bp = (book.customers[n] || {}).phone;
      if (bp) custPhone[n] = bp;
    });
    const drv = {}, drvPhone = {};
    (state.waybills || []).forEach(function (w) {
      if (w.driverName && !(w.driverName in drv)) { drv[w.driverName] = 1; drvPhone[w.driverName] = w.driverPhone || ''; }
    });
    Object.keys(book.drivers || {}).forEach(function (n) {
      if (!(n in drv)) { drv[n] = 1; drvPhone[n] = ''; }
      const bp = (book.drivers[n] || {}).phone;
      if (bp) drvPhone[n] = bp;
    });
    return {
      cust: Object.keys(cust).slice(0, 8).map(n => ({ n: n, p: custPhone[n] || '' })),
      drv: Object.keys(drv).slice(0, 8).map(n => ({ n: n, p: drvPhone[n] || '' }))
    };
  }
  function ensureChips_() {
    const cIn = document.getElementById('wbCustomer');
    if (cIn && cIn.closest('.row') && !document.getElementById('wbCustChips')) {
      const box = document.createElement('div');
      box.id = 'wbCustChips'; box.className = 'wb-chips';
      cIn.closest('.row').insertAdjacentElement('afterend', box);
    }
    const dIn = document.getElementById('wbDriverPhone');
    if (dIn && !document.getElementById('wbDrvChips')) {
      const box = document.createElement('div');
      box.id = 'wbDrvChips'; box.className = 'wb-chips';
      dIn.insertAdjacentElement('afterend', box);
    }
  }
  function chipHtml_(c, kind) {
    return '<button type="button" class="wb-chip" data-kind="' + kind + '" data-name="' + esc_(c.n) + '" data-phone="' + esc_(c.p) + '">' + esc_(c.n) + (c.p ? ' <span class="wb-chip-ph">' + esc_(c.p) + '</span>' : '') + '</button>';
  }
  var wbChipsOpen_ = { cust: false, drv: false };
  function wbChipsToggle_(kind) { wbChipsOpen_[kind] = !wbChipsOpen_[kind]; renderWbChips_(); }
  window.wbChipsToggle_ = wbChipsToggle_;
  function renderWbChips_() {
    ensureChips_();
    const c = wbContacts_();
    const body = (kind, list) => '<span class="wb-chips-body' + (wbChipsOpen_[kind] ? '' : ' closed') + '">' + list.map(x => chipHtml_(x, kind)).join('') + '</span>';
    const cb = document.getElementById('wbCustChips');
    const db = document.getElementById('wbDrvChips');
    if (cb) cb.innerHTML = c.cust.length ? '<button type="button" class="wb-chips-toggle" onclick="wbChipsToggle_(\'cust\')">👥 مشتری‌های اخیر (' + faNum(c.cust.length, 0) + ')</button>' + body('cust', c.cust) : '';
    if (db) db.innerHTML = c.drv.length ? '<button type="button" class="wb-chips-toggle" onclick="wbChipsToggle_(\'drv\')">🚚 راننده‌های اخیر (' + faNum(c.drv.length, 0) + ')</button>' + body('drv', c.drv) : '';
  }
  document.addEventListener('click', function (e) {
    const b = (e.target && e.target.closest) ? e.target.closest('.wb-chip') : null;
    if (!b) return;
    const name = b.getAttribute('data-name') || '', phone = b.getAttribute('data-phone') || '';
    if (b.getAttribute('data-kind') === 'cust') {
      const a = document.getElementById('wbCustomer'), p = document.getElementById('wbPhone');
      if (a) a.value = name; if (p && phone) p.value = phone;
    } else {
      const a = document.getElementById('wbDriverName'), p = document.getElementById('wbDriverPhone');
      if (a) a.value = name; if (p && phone) p.value = phone;
    }
    try { if (typeof updateWbTotals === 'function') updateWbTotals(); } catch (e2) {}
  });
  const __stw = window.switchTab;
  window.switchTab = function (t) {
    if (__stw) __stw(t);
    if (t === 'newwaybill') { try { renderWbChips_(); } catch (e) {} }
  };
  const __sww = window.saveWaybill;
  window.saveWaybill = function () {
    const r = __sww ? __sww.apply(this, arguments) : undefined;
    setTimeout(function () { try { renderWbChips_(); } catch (e) {} }, 250);
    return r;
  };

  /* ---------- ۴) کمکی نقشه برای addon تمام‌صفحه ---------- */
  try { window.whMapHelpers_ = { pref: whPref, setPref: whSetPref, render: renderWhMap }; } catch (e) {}

  /* ---------- init ---------- */
  function initAll_() {
    try { mountAutoThemeBtn_(); } catch (e) {}
    try { autoThemeApply_(); } catch (e) {}
    try { renderWbChips_(); } catch (e) {}
  }
  document.addEventListener('DOMContentLoaded', function () {
    setTimeout(initAll_, 60);
    setTimeout(initAll_, 900);
  });
  setInterval(function () { try { if (localStorage.getItem('themeAuto') === '1') autoThemeApply_(); } catch (e) {} }, 60000);
  document.addEventListener('visibilitychange', function () { try { if (!document.hidden && localStorage.getItem('themeAuto') === '1') autoThemeApply_(); } catch (e) {} });
})();
/* ===== v5.7.8 — همراه ویرایش رسید: تغییر طبیعی امضا + پله‌ی تعداد و واحد ===== */
(function () {
  'use strict';
  window.sigJitterStyle_ = function () {
    const r = (a, b) => (Math.random() * (b - a) + a).toFixed(2);
    return ';transform:rotate(' + r(-1.6, 1.6) + 'deg) translate(' + r(-2, 2) + 'px,' + r(-1.5, 1.5) + 'px) scale(' + r(0.975, 1.025) + ') skewX(' + r(-1.2, 1.2) + 'deg);transform-origin:center';
  };
  document.addEventListener('click', function (e) {
    const t = e.target;
    if (!t || !t.closest) return;
    const st = t.closest('.wb-step');
    if (st) {
      const row = st.closest('.item-row'); const inp = row && row.querySelector('.wb-item-cartons');
      if (inp) {
        const FA_ = '۰۱۲۳۴۵۶۷۸۹';
        let v = parseFloat(String(inp.value).replace(/[۰-۹]/g, d => FA_.indexOf(d)).replace(',', '.')) || 0;
        v = Math.max(0, Math.round((v + Number(st.dataset.d || 0)) * 100) / 100);
        inp.value = v;
        try { if (typeof updateWbTotals === 'function') updateWbTotals(); } catch (e2) {}
      }
      return;
    }
    const uc = t.closest('.wb-unit-chip');
    if (uc) {
      const row = uc.closest('.item-row');
      const sel = row && row.querySelector('.wb-unit');
      if (sel) {
        sel.value = uc.dataset.u;
        row.querySelectorAll('.wb-unit-chip').forEach(b => b.classList.toggle('active', b === uc));
        try { if (typeof updateWbTotals === 'function') updateWbTotals(); } catch (e2) {}
      }
    }
  });
})();
