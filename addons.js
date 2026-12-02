/* --- addon block --- */
/* ===== بهبودهای رابط: تنظیمات مرتب‌تر، سربرگ جدا، فونت‌ها، ابر فشرده، جستجوی هوشمند ===== */
(function () {
  const $ = id => document.getElementById(id);
  const fold = c => { if (!c || c.dataset.folded) return; c.dataset.folded = '1'; c.classList.add('fold');
    const h = c.querySelector(':scope > h3'); if (h) bindFoldHead(c, h); };
  // یک شنونده‌ی واحد برای هر عنوان: باز کردن یک بخش، بقیه را می‌بندد؛ دوباره لمس = بستن
  function bindFoldHead(c, h) {
    h.classList.add('foldHead');
    if (h.dataset.tog) return;
    h.dataset.tog = '1';
    h.addEventListener('click', () => {
      const willOpen = !c.classList.contains('open');
      const tab = c.parentElement;
      if (tab) tab.querySelectorAll(':scope > .card.fold.open').forEach(x => { if (x !== c) x.classList.remove('open'); });
      c.classList.toggle('open', willOpen);
    });
  }

  window.bindFoldHead = bindFoldHead;
  // 1) همه کارت‌های تنظیمات جمع‌شو هستند: فقط عنوان دیده می‌شود، با لمس باز می‌شود
  function foldSettings() {
    const t = $('tab-settings'); if (!t) return;
    t.querySelectorAll(':scope > .card').forEach(fold);
  }

  // 2) کارت جدا «سربرگ و لوگو» با همه‌ی تنظیمات سربرگ (به‌جای پخش شدن در تنظیمات)
  function buildLetterheadCard() {
    const t = $('tab-settings'); if (!t || $('letterCard')) return;
    const card = document.createElement('div'); card.className = 'card'; card.id = 'letterCard';
    card.innerHTML = '<h3>🖼️ سربرگ و لوگو</h3><div style="font-size:11px;color:#666;margin-bottom:6px">رنگ، فونت، لوگو و متن‌های سربرگ اصلی برنامه، جدول‌ها و گزارش‌ها.</div>';
    const ids = ['setAppHeaderColor','setLetterBg','setLetterColor','setLetterLatin','setLetterSub','setHeaderMain','setHeaderSub','setFootLogo','setFootOpacity','setFootSize','setPrepSig','setStockSig','setTblFam','setTblSize','setTblWeight','setTblColor','setTblHeadWeight','setTblHeadColor','setTblHeadBg'];
    ids.forEach(id => {
      const el = $(id); if (!el) return;
      const wrap = el.closest('label') ? el.closest('label') : el;
      let node = wrap; const prev = wrap.previousElementSibling;
      if (prev && prev.tagName === 'LABEL' && !prev.querySelector('input,select,textarea')) { card.appendChild(prev); }
      card.appendChild(wrap);
    });
    const logoRow = document.createElement('div');
    logoRow.innerHTML = '<label style="margin-top:8px">لوگوی اصلی سربرگ (عکس PNG یا JPG، کوچک)</label><input type="file" id="setMainLogo" accept="image/*">';
    card.appendChild(logoRow);
    const anchor = t.querySelector(':scope > .card');
    t.insertBefore(card, anchor || t.firstChild);
    fold(card);
    $('setMainLogo').addEventListener('change', e => {
      const f = e.target.files[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        const img = new Image();
        img.onload = () => {
          const c = document.createElement('canvas'); const sc = Math.min(1, 260 / Math.max(img.width, img.height));
          c.width = Math.max(1, Math.round(img.width * sc)); c.height = Math.max(1, Math.round(img.height * sc));
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          state.settings.logoData = c.toDataURL('image/png');
          LOGO_DATA = state.settings.logoData; saveState(); renderAll(); toast('لوگوی سربرگ ذخیره شد'); e.target.value = '';
        };
        img.src = r.result;
      };
      r.readAsDataURL(f);
    });
  }

  // 3) فونت‌های بیشتر (روی گوشی‌هایی که فونت را دارند نمایش داده می‌شود؛ وگرنه فونت پیش‌فرض)
  const FONTS = [
    ['Vazirmatn (پیش‌فرض)', 'Vazirmatn, Tahoma, sans-serif'],
    ['Tahoma', 'Tahoma, Arial, sans-serif'],
    ['Noto Naskh Arabic (کلاسیک)', "'Noto Naskh Arabic', Tahoma, serif"],
    ['Noto Kufi Arabic (مدرن)', "'Noto Kufi Arabic', Tahoma, sans-serif"],
    ['Lalezar (تیتر)', "Lalezar, Tahoma, sans-serif"],
    ['Shabnam (ساده و شیک)', "Shabnam, Tahoma, sans-serif"],
    ['Samim (گرد و نرم)', "Samim, Tahoma, sans-serif"],
    ['Arial', 'Arial, sans-serif'],
    ['Times New Roman (رسمی)', "'Times New Roman', serif"],
    ['Georgia (کتابی)', 'Georgia, serif'],
    ['Verdana', 'Verdana, sans-serif'],
    ['Courier New (ماشینی)', "'Courier New', monospace"]
  ];
  function addFonts() {
    ['setFontFamily', 'setTblFam'].forEach(id => {
      const s = $(id); if (!s || s.dataset.ext) return; s.dataset.ext = '1';
      s.innerHTML = FONTS.map(f => '<option value="' + f[1].replace(/"/g, '&quot;') + '">' + f[0] + '</option>').join('');
    });
  }

  // 4) کادر آنلاین فشرده‌تر
  function compactCloud() {
    const st = document.createElement('style');
    st.textContent = '#cloudPanel{max-width:560px!important;margin:8px auto!important;padding:10px 12px!important;border-radius:14px!important} #cloudPanel strong{font-size:14px!important} #cloudPanel button{padding:7px 10px!important;font-size:12px!important;border-radius:9px!important} #cloudStatus{font-size:11px!important;line-height:1.6!important}' +
      '.fold>*:not(.foldHead){display:none} .fold.open>*:not(.foldHead){display:block} .foldHead{cursor:pointer;user-select:none;display:flex;justify-content:space-between;align-items:center} .foldHead::after{content:"▾";color:#101012;transition:transform .2s} .fold.open>.foldHead::after{transform:rotate(180deg)}' +
      '#smartSug{position:absolute;z-index:99999;background:#fff;border:1px solid #cbd5e1;border-radius:10px;box-shadow:0 8px 20px rgba(0,0,0,.12);max-height:260px;overflow:auto;font-size:13px;direction:rtl} #smartSug div{padding:8px 10px;border-bottom:1px solid #f1f5f9;cursor:pointer} #smartSug div:hover,#smartSug div.on{background:#fff7e0} #smartSug small{color:#64748b;display:block}';
    document.head.appendChild(st);
  }

  // 5) جستجوی هوشمند در فرم حواله: غلط املایی، ترتیب کلمات، کد، سایز
  const norm = s => String(s || '').replace(/[يى]/g, 'ی').replace(/[ك]/g, 'ک').replace(/[\u200c\u200f\u200e]/g, '').replace(/[*xX]/g, '×').replace(/\s+/g, '').toLowerCase();
  function lev(a, b) { if (a === b) return 0; const m = a.length, n = b.length; if (!m) return n; if (!n) return m; let p = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[n]; }
  function scoreItem(q, it) {
    const raw = [it.name, it.code, it.size, it.grade, it.brand, it.description].join(' ');
    const hay = norm(raw);
    const hw = raw.split(/[\s|()·,،\-\/]+/).map(norm).filter(Boolean);
    const words = String(q).trim().split(/\s+/).map(norm).filter(Boolean);
    if (!words.length) return 0;
    let score = 0;
    for (const w of words) {
      if (hay.includes(w)) { score += 3; continue; }
      const near = hw.some(x => w.length >= 4 && lev(w, x) <= 1);
      if (near) { score += 1.5; continue; }
      return 0;
    }
    return score;
  }
  window.smartScore = scoreItem;
  let sugBox = null, sugTarget = null;
  function showSug(input) {
    const q = input.value.trim();
    if (!sugBox) { sugBox = document.createElement('div'); sugBox.id = 'smartSug'; document.body.appendChild(sugBox); }
    if (!q) { sugBox.style.display = 'none'; return; }
    const list = (state.items || []).map(it => ({ it, s: scoreItem(q, it) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 8);
    if (!list.length) { sugBox.style.display = 'none'; return; }
    const r = input.getBoundingClientRect();
    sugBox.style.display = 'block'; sugBox.style.left = (r.left + window.scrollX) + 'px'; sugBox.style.top = (r.bottom + window.scrollY + 2) + 'px'; sugBox.style.width = r.width + 'px';
    sugBox.innerHTML = list.map((x, i) => '<div data-i="' + i + '" class="' + (i === 0 ? 'on' : '') + '">' + esc(x.it.name) + ' <span style="color:#101012">' + esc(x.it.size || '') + '</span> · گرید ' + esc(gradeShow(x.it.grade)) + '<small>کد ' + esc(x.it.code || '') + ' · موجودی ' + faNum(Math.round((x.it.stockM2 || 0) * 100) / 100, 2) + ' متر</small></div>').join('');
    sugTarget = { input, list };
    sugBox.querySelectorAll('div[data-i]').forEach(d => d.addEventListener('mousedown', ev => { ev.preventDefault(); pick(Number(d.dataset.i)); }));
  }
  function pick(i) { if (!sugTarget) return; const it = sugTarget.list[i].it; sugTarget.input.value = itemLabel(it); sugBox.style.display = 'none'; sugTarget.input.dispatchEvent(new Event('change', { bubbles: true })); if (typeof updateWbTotals === 'function') updateWbTotals(); }
  function wireSmartSearch() {
    document.addEventListener('input', e => { if (e.target && e.target.classList && e.target.classList.contains('wb-item-select')) showSug(e.target); });
    document.addEventListener('keydown', e => {
      if (!sugBox || sugBox.style.display !== 'block' || !sugTarget || e.target !== sugTarget.input) return;
      if (e.key === 'Enter') { e.preventDefault(); pick(0); }
      if (e.key === 'Escape') sugBox.style.display = 'none';
    });
    document.addEventListener('focusout', e => { if (e.target && e.target.classList && e.target.classList.contains('wb-item-select')) setTimeout(() => { if (sugBox) sugBox.style.display = 'none'; }, 150); });
  }


  // انتقال پنل اتصال به تنظیمات بعد از ورود؛ صفحهٔ اصلی کاملاً خلوت می‌ماند
  function relocateCloudPanel() {
    const panel = $('cloudPanel');
    const settings = $('tab-settings');
    if (!panel || !settings) return;
    const authenticated = document.body.classList.contains('manager-authenticated') || document.body.classList.contains('inventory-viewer-mode');
    let card = $('cloudSettingsCloudCard');
    if (authenticated) {
      if (!card) {
        card = document.createElement('div');
        card.id = 'cloudSettingsCloudCard';
        card.className = 'card cloud-settings-card';
        const title = document.createElement('h3');
        title.textContent = 'اتصال آنلاین و پشتیبان‌گیری';
        card.appendChild(title);
        settings.appendChild(card);
      }
      if (panel.parentElement !== card) card.appendChild(panel);
    } else {
      if (panel.parentElement !== document.body) document.body.insertBefore(panel, document.body.firstElementChild);
      if (card) card.remove();
    }
  }
  function watchCloudPanelLocation() {
    relocateCloudPanel();
    const observer = new MutationObserver(relocateCloudPanel);
    observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }


  function wireCloudNetworkIndicator() {
    window.addEventListener('offline', () => {
      if (typeof cloudStatus === 'function') cloudStatus('اینترنت قطع است؛ برنامه همچنان با اطلاعات محلی کار می‌کند.', true);
    });
    window.addEventListener('online', () => {
      if (typeof cloudStatus === 'function') cloudStatus('اینترنت برقرار شد؛ وضعیت اتصال آنلاین در حال بررسی است.');
    });
  }

  // 6) لوگوی سربرگ ذخیره‌شده را هنگام شروع بارگذاری کن
  function loadMainLogo() { if (state && state.settings && state.settings.logoData) LOGO_DATA = state.settings.logoData; }

  document.addEventListener('DOMContentLoaded', () => {
    compactCloud(); loadMainLogo(); addFonts(); foldSettings(); buildLetterheadCard(); wireSmartSearch(); watchCloudPanelLocation(); wireCloudNetworkIndicator();
    const tabBtn = document.querySelector('[onclick*="settings"]');
    if (tabBtn) tabBtn.addEventListener('click', () => { setTimeout(() => { foldSettings(); buildLetterheadCard(); addFonts(); }, 0); });
  });
})();

/* --- addon block --- */
/* ===== v2.7: مرحله‌ی ۱ — بارگیری کامل‌تر، برگه‌ی جدا برای هر ماشین، وضعیت، جلوگیری از تکرار، حواله بدون راننده ===== */
(function () {
  const VEH = [
    { k: 'وانت بار', i: '🛻' }, { k: 'نیسان', i: '🚐' }, { k: 'تک محور', i: '🚚' },
    { k: 'دو محور', i: '🚛' }, { k: 'تریلی', i: '🚚' }, { k: 'نیمه‌تریلی', i: '🚛' }
  ];
  const vIcon = name => { const f = VEH.find(v => v.k === name); return f ? f.i : '🚚'; };
  const wbStatus = wb => {
    const total = (wb.items || []).reduce((s, l) => s + (Number(l.cartons) || 0), 0);
    const loaded = (wb.items || []).reduce((s, l) => s + (Number(l.loaded) || 0), 0);
    if (loaded <= 0) return { k: 'بارگیری‌نشده', c: '#64748b' };
    if (loaded >= total) return { k: 'کامل‌بارگیری', c: '#15803d' };
    return { k: 'نیمه‌بارگیری', c: '#b45309' };
  };
  const sameTrip = (a, b) => a.plate && b.plate && a.plate === b.plate && a.driver === b.driver && a.date === b.date && a.time === b.time;

  // ---- ثبت بارگیری: راننده، شهر، نوع ماشین، پلاک، تحویل‌گیرنده، تعداد و امضا ----
  window.openTripModal = function (wbId) {
    const wb = state.waybills.find(w => w.id === wbId); if (!wb) return;
    const lines = (wb.items || []).map((l, idx) => ({ l, idx, rem: tripRemaining_(wb, idx) })).filter(x => x.rem > 0);
    if (!lines.length) { toast('همه کالاهای این حواله بارگیری شده‌اند'); return; }
    const viewOv = document.body.lastElementChild;
    const ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:100005;display:flex;align-items:flex-end;justify-content:center';
    const vopts = VEH.map(v => '<option value="' + v.k + '">' + v.i + ' ' + v.k + '</option>').join('');
    ov.innerHTML = '<div style="background:#fff;border-radius:18px 18px 0 0;padding:16px;width:100%;max-width:560px;max-height:92vh;overflow:auto;direction:rtl">' +
      '<div style="font-weight:700;color:#101012;font-size:16px">بارگیری ماشین — حواله ' + esc(wb.no) + '</div>' +
      '<div style="font-size:12px;color:#555;margin:4px 0 8px">مشخصات این ماشین و تعداد بارگیری آن. باقی‌مانده برای ماشین بعدی می‌ماند.</div>' +
      '<div class="row"><input id="tpDriver" placeholder="نام کامل راننده"><input id="tpPhone" placeholder="تلفن راننده"></div>' +
      '<div class="row" style="margin-top:6px"><input id="tpCity" placeholder="شهر"><select id="tpVt"><option value="">نوع ماشین</option>' + vopts + '</select></div>' +
      '<div class="row" style="margin-top:6px"><input id="tpVehicle" placeholder="پلاک ماشین"><input id="tpReceiver" placeholder="نام تحویل‌گیرنده"></div>' +
      lines.map(x => '<div class="tp-line" data-li="' + x.idx + '" style="padding:7px 0;border-bottom:1px solid #eee"><div style="display:flex;gap:6px;align-items:center"><div style="flex:1;font-size:13px">' + esc(((state.items || []).find(i => i.id === x.l.itemId) || {}).name || x.l.name || '') + '<div class="muted">باقی‌مانده: ' + faNum(x.rem, 0) + ' کارتن</div></div><input class="tp-qty" type="number" min="0" max="' + x.rem + '" step="1" value="0" style="width:90px"></div><label style="display:flex;align-items:center;gap:6px;font-size:11px;margin-top:4px"><input class="tp-check" type="checkbox" style="width:auto"> این ردیف را با حواله تطبیق کردم</label><input class="tp-reason" placeholder="اگر کمتر از مانده بارگیری شد، توضیح (اختیاری)" style="width:100%;margin-top:3px;font-size:11px"></div>').join('') +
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
      const v = id => ov.querySelector(id).value.trim();
      const driver = v('#tpDriver'), phone = v('#tpPhone'), city = v('#tpCity'), vt = v('#tpVt'), plate = v('#tpVehicle'), receiver = v('#tpReceiver');
      if (!driver) { toast('نام راننده را بنویسید'); return; }
      if (!plate) { toast('پلاک ماشین را بنویسید'); return; }
      const probe = { plate: plate, driver: driver, date: todayISO(), time: nowTime() };
      if ((wb.trips || []).some(t => sameTrip(t, probe))) { toast('این بارگیری همین الان ثبت شده است؛ تکراری ثبت نشد'); return; }
      ov.remove();
      openSigPad_(sig => {
        wb.trips = wb.trips || [];
        const trip = { id: uid(), at: new Date().toISOString(), date: probe.date, time: probe.time, driver: driver, phone: phone, city: city, vt: vt, plate: plate, vehicle: plate, receiver: receiver, lines: picks.map(p => ({ idx: p.idx, cartons: p.n, itemId: wb.items[p.idx].itemId })), sig: sig };
        picks.forEach(p => { if (p.n > 0) wb.items[p.idx].loaded = (Number(wb.items[p.idx].loaded) || 0) + p.n; });
        wb.trips.push(trip); saveState(); renderAll(); toast('بارگیری ثبت شد؛ خوشه خو 🚚');
        if (viewOv && viewOv.parentNode) viewOv.remove();
        openWaybillView(wb.id);
      });
    };
  };

  // ---- برگه‌ی جدا برای هر بارگیری ----
  window.loadingReceiptHtml_ = function (wb, trip) {
    const idx = (wb.trips || []).indexOf(trip);
    const td = 'border:1px solid #cbd5e1;padding:5px;text-align:center;font-size:12px';
    const th = 'border:1px solid #101012;padding:6px;background:#201d1b;color:#fff;font-size:12px';
    const rows = (trip.lines || []).map(l => {
      const it = (state.items || []).find(x => x.id === l.itemId) || {};
      const remain = l.remainingAfter == null ? '—' : faNum(l.remainingAfter, 0) + ' کارتن' + (l.reason ? ' · ' + esc(l.reason) : '');
      return '<tr><td style="' + td + '">' + esc(it.code || '') + '</td><td style="' + td + ';text-align:right">' + esc(it.name || '') + '</td><td style="' + td + '">' + esc(it.size || '') + '</td><td style="' + td + '">' + esc(gradeShow(it.grade)) + '</td><td style="' + td + '">' + faNum(l.cartons, 0) + '</td><td style="' + td + '">' + faNum(Math.round((Number(l.cartons) || 0) * (Number(it.m2PerCarton) || 0) * 100) / 100, 2) + '</td><td style="' + td + ';font-size:11px">' + remain + '</td></tr>';
    }).join('');
    const cnt = (trip.lines || []).reduce((s, l) => s + (Number(l.cartons) || 0), 0);
    const cumul = (wb.trips || []).slice(0, idx + 1).reduce((s, t) => s + (t.lines || []).reduce((a, l) => a + (Number(l.cartons) || 0), 0), 0);
    const total = (wb.items || []).reduce((s, l) => s + (Number(l.cartons) || 0), 0);
    const loadedAll = (wb.items || []).reduce((s, l) => s + (Number(l.loaded) || 0), 0);
    const st = wbStatus(wb);
    const info = (k, v) => '<div style="font-size:12px"><span style="color:#64748b">' + k + ':</span> <b>' + esc(v || '—') + '</b></div>';
    return '<div style="font-family:Vazirmatn,Tahoma,sans-serif;direction:rtl;background:#fff;color:#111;padding:10px">' +
      receiptHeaderHtml('برگه بارگیری', trip.date, 'تاریخ بارگیری', trip.time, false) +
      '<div style="display:flex;justify-content:space-between;margin:10px 2px;font-size:13px"><span>شماره حواله اصلی: <b>' + esc(wb.no) + '</b></span><span>برگه بارگیری: <b>' + esc(wb.no) + '-B' + faNum(idx + 1, 0) + '</b></span></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:4px 14px;border:1px solid #e5e7eb;border-radius:10px;padding:8px;margin-bottom:8px">' +
        info('مشتری', wb.customer) + info('تلفن مشتری', wb.phone) + info('شهر مقصد', wb.city) + info('همکار', wb.colleague) +
      '</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:4px 14px;border:1px solid #e5e7eb;border-radius:10px;padding:8px;margin-bottom:8px">' +
        info('راننده', trip.driver) + info('تلفن راننده', trip.phone) + info('شهر', trip.city) + info('نوع ماشین', trip.vt ? (vIcon(trip.vt) + ' ' + trip.vt) : '') +
        info('پلاک', trip.plate) + info('تحویل‌گیرنده', trip.receiver) + info('تاریخ و ساعت بارگیری', (trip.date || '') + ' ' + (trip.time || '')) + info('وضعیت حواله', st.k) +
      '</div>' +
      '<table style="width:100%;border-collapse:collapse"><thead><tr><th style="' + th + '">کد</th><th style="' + th + '">نام طرح</th><th style="' + th + '">سایز</th><th style="' + th + '">گرید</th><th style="' + th + '">کارتن این بارگیری</th><th style="' + th + '">متراژ این بارگیری</th><th style="' + th + '">مانده و دلیل</th></tr></thead><tbody>' + rows + '</tbody>' +
      '<tfoot><tr style="font-weight:700"><td colspan="4" style="' + td + '">جمع این بارگیری</td><td style="' + td + '">' + faNum(cnt, 0) + '</td><td style="' + td + '"></td><td style="' + td + '"></td></tr></tfoot></table>' +
      '<div style="margin-top:8px;font-size:12px;display:flex;gap:14px;flex-wrap:wrap"><span>جمع تا این ماشین: <b>' + faNum(cumul, 0) + '</b> از <b>' + faNum(total, 0) + '</b> کارتن</span><span>بارگیری‌شده کل: <b>' + faNum(loadedAll, 0) + '</b></span><span>باقی‌مانده: <b>' + faNum(Math.max(0, total - loadedAll), 0) + '</b> کارتن</span></div>' +
      '<div style="margin-top:22px;display:flex;justify-content:flex-start"><div style="width:260px;text-align:center"><div style="font-size:12px;font-weight:700">Driver / Receiver Signature</div>' +
        (trip.sig ? '<img src="' + trip.sig + '" style="height:70px;max-width:240px;margin-top:4px">' : '<div style="height:70px"></div>') +
        '<div style="border-top:1px solid #111;margin-top:4px;font-size:11px;padding-top:2px">امضای راننده / تحویل‌گیرنده</div></div></div>' +
      footLogoHtml() + '</div>';
  };
  window.printLoadingReceipt = function (wbId, tripId) {
    const wb = state.waybills.find(w => w.id === wbId), t = wb && (wb.trips || []).find(x => x.id === tripId); if (!t) return;
    printHtmlNow(loadingReceiptHtml_(wb, t));
  };
  window.pdfLoadingReceipt = function (wbId, tripId) {
    const wb = state.waybills.find(w => w.id === wbId), t = wb && (wb.trips || []).find(x => x.id === tripId); if (!t) return;
    const idx = wb.trips.indexOf(t);
    sharePdfFromHtml_(loadingReceiptHtml_(wb, t), 'برگه-بارگیری-' + wb.no + '-B' + (idx + 1) + '.pdf', 'برگه بارگیری ' + wb.no);
  };

  // ---- بلوک بارگیری‌ها در نمایش حواله: وضعیت، برگه‌ی جدا، و اطلاعات کامل‌تر ----
  window.tripBlockHtml_ = function (wb) {
    const trips = wb.trips || [];
    const rem = (wb.items || []).reduce((s, l) => s + Math.max(0, (Number(l.cartons) || 0) - (Number(l.loaded) || 0)), 0);
    const st = wbStatus(wb);
    return '<div style="border:1px solid #fde68a;background:#fffbeb;border-radius:12px;padding:10px;margin-bottom:10px">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap"><b style="color:#92400e">🚚 بارگیری‌ها (' + faNum(trips.length, 0) + ' ماشین)</b><span style="font-size:11px;padding:3px 8px;border-radius:99px;background:' + st.c + ';color:#fff">' + st.k + '</span></div>' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px"><span style="font-size:12px">باقی‌مانده برای بارگیری: <b>' + faNum(rem, 0) + '</b> کارتن</span><button class="btn btn-primary btn-sm" onclick="openTripModal(\'' + wb.id + '\')">+ ثبت بارگیری ماشین</button></div>' +
      (trips.length ? trips.map((t, i) => '<div style="margin-top:8px;padding:8px;background:#fff;border-radius:10px;border:1px solid #fde68a">' +
        '<div style="display:flex;justify-content:space-between;font-size:12px"><b>' + vIcon(t.vt) + ' ماشین ' + faNum(i + 1, 0) + (t.vt ? ' · ' + esc(t.vt) : '') + '</b><span>' + esc(t.date || '') + ' ' + esc(t.time || '') + '</span></div>' +
        '<div style="font-size:12px;color:#444;margin-top:2px">راننده: ' + esc(t.driver || '—') + (t.phone ? ' · ' + esc(t.phone) : '') + ' · پلاک: ' + esc(t.plate || t.vehicle || '—') + (t.city ? ' · شهر: ' + esc(t.city) : '') + (t.receiver ? ' · تحویل‌گیرنده: ' + esc(t.receiver) : '') + '</div>' +
        '<div style="font-size:12px;margin-top:3px">' + (t.lines || []).map(l => { const item = (state.items || []).find(i => i.id === l.itemId) || {}; const pending = l.remainingAfter == null ? 0 : Number(l.remainingAfter); return '<div>' + esc(item.name || item.code || '') + ' × ' + faNum(l.cartons, 0) + ' کارتن' + (pending > 0 ? ' <span style="color:#92400e">(مانده: ' + faNum(pending, 0) + ')</span>' : '') + (l.reason ? ' <span style="color:#64748b">— ' + esc(l.reason) + '</span>' : '') + '</div>'; }).join('') + '</div>' +
        (t.sig ? '<img src="' + t.sig + '" style="height:44px;margin-top:4px;background:#fff;border:1px solid #eee;border-radius:6px">' : '') +
        '<div style="display:flex;gap:6px;justify-content:flex-end;margin-top:6px"><button class="btn btn-outline btn-sm" onclick="printLoadingReceipt(\'' + wb.id + '\',\'' + t.id + '\')">🖨️ چاپ برگه</button><button class="btn btn-outline btn-sm" onclick="pdfLoadingReceipt(\'' + wb.id + '\',\'' + t.id + '\')">PDF و ارسال</button><button class="btn btn-outline btn-sm" onclick="deleteTrip_(\'' + wb.id + '\',\'' + t.id + '\')">حذف</button></div></div>').join('') : '<div style="font-size:12px;color:#64748b;margin-top:6px">هنوز بارگیری ثبت نشده است.</div>') +
      '</div>';
  };

  // ---- حواله‌ی جدید بدون فیلد راننده ----
  function hideDriverFields() {
    ['wbDriverName', 'wbDriverPhone', 'wbDriver'].forEach(id => {
      const el = document.getElementById(id); if (!el) return;
      const wrap = el.closest('label') || el;
      const prev = wrap.previousElementSibling;
      if (prev && prev.tagName === 'LABEL') prev.style.display = 'none';
      wrap.style.display = 'none';
    });
  }
  document.addEventListener('DOMContentLoaded', () => { hideDriverFields(); });
})();

/* --- addon block --- */
/* ===== v2.8: مرحله‌های ۲ تا ۴ — دفترچه‌ی رانندگان با فیلتر، ورودی با پالت/وزن/ارزش و ویرایش، رسیدها با آرشیو ماهانه، نقشه‌ی تمام‌صفحه ===== */
(function () {
  const $ = id => document.getElementById(id);
  const VEH = [{ k: 'وانت بار', i: '🛻' }, { k: 'نیسان', i: '🚐' }, { k: 'تک محور', i: '🚚' }, { k: 'دو محور', i: '🚛' }, { k: 'تریلی', i: '🚚' }, { k: 'نیمه‌تریلی', i: '🚛' }];
  const vIcon = n => (VEH.find(v => v.k === n) || { i: '🚚' }).i;
  const vOpts = (sel, all) => (all ? '<option value="">همه</option>' : '<option value="">نوع ماشین</option>') + VEH.map(v => '<option value="' + v.k + '"' + (sel === v.k ? ' selected' : '') + '>' + v.i + ' ' + v.k + '</option>').join('');
  const cityOpts = (sel, all) => (all ? '<option value="">همه شهرها</option>' : '<option value="">شهر</option>') + uniqCities_().map(c => '<option value="' + esc(c) + '"' + (sel === c ? ' selected' : '') + '>' + esc(c) + '</option>').join('');
  function uniqCities_() { const s = new Set(); (state.drivers || []).forEach(d => d.city && s.add(d.city)); (state.waybills || []).forEach(w => w.city && s.add(w.city)); return Array.from(s).sort((a, b) => a.localeCompare(b, 'fa')); }
  function drivers_() { return state.drivers || (state.drivers = []); }

  /* ---------- ۲) دفترچه‌ی رانندگان با فیلتر شهر و نوع ماشین ---------- */
  function renderDriverRegistry() {
    const box = $('drvRegBox'); if (!box) return;
    const q = ($('drvQ') ? $('drvQ').value : '').trim().toLowerCase();
    const fc = $('drvCity') ? $('drvCity').value : '', fv = $('drvVt') ? $('drvVt').value : '';
    const list = drivers_().filter(d => (!fc || d.city === fc) && (!fv || d.vt === fv) && (!q || [d.name, d.phone, d.plate, d.city].join(' ').toLowerCase().includes(q)));
    box.innerHTML = '<div class="row"><input id="drvQ" placeholder="جستجوی راننده، تلفن یا پلاک" value="' + esc(q) + '"></div>' +
      '<div class="row" style="margin-top:6px"><select id="drvCity">' + cityOpts(fc, true) + '</select><select id="drvVt">' + vOpts(fv, true) + '</select></div>' +
      '<div style="font-size:12px;color:#64748b;margin:6px 0">' + faNum(list.length, 0) + ' راننده' + (fc || fv ? ' (با فیلتر)' : '') + '</div>' +
      (list.length ? list.map(d => '<div style="display:flex;gap:6px;align-items:center;padding:8px;margin-bottom:6px;background:#fff;border-radius:10px;border:1px solid #e5e7eb"><div style="flex:1"><b>' + esc(d.name) + '</b> <span style="color:#64748b;font-size:12px">' + esc(d.phone || '') + '</span><div style="font-size:12px">' + vIcon(d.vt) + ' ' + esc(d.vt || '—') + ' · پلاک ' + esc(d.plate || '—') + ' · ' + esc(d.city || '—') + '</div></div><button class="btn btn-outline btn-sm" onclick="drvEdit(\'' + d.id + '\')">ویرایش</button><button class="btn btn-outline btn-sm" onclick="drvDelete(\'' + d.id + '\')">حذف</button></div>').join('') : '<div class="empty">راننده‌ای با این فیلتر پیدا نشد</div>');
    ['drvQ', 'drvCity', 'drvVt'].forEach(id => { const el = $(id); if (el) el.addEventListener('input', renderDriverRegistry); });
  }
  function drvForm(d) {
    d = d || {};
    return '<div style="font-weight:700;margin-bottom:6px">' + (d.id ? 'ویرایش راننده' : 'راننده جدید') + '</div>' +
      '<input id="dfName" placeholder="نام کامل راننده" value="' + esc(d.name || '') + '">' +
      '<div class="row" style="margin-top:6px"><input id="dfPhone" placeholder="تلفن" value="' + esc(d.phone || '') + '"><input id="dfCity" placeholder="شهر" list="dfCityList" value="' + esc(d.city || '') + '"></div>' +
      '<datalist id="dfCityList">' + uniqCities_().map(c => '<option value="' + esc(c) + '">').join('') + '</datalist>' +
      '<div class="row" style="margin-top:6px"><select id="dfVt">' + vOpts(d.vt, false) + '</select><input id="dfPlate" placeholder="پلاک" value="' + esc(d.plate || '') + '"></div>';
  }
  window.drvNew = function () { openModal_(drvForm({}), 'ثبت راننده', (ov) => { const d = readDrvForm_(); if (!d) return; drivers_().push(Object.assign({ id: uid() }, d)); saveState(); renderAll(); renderDriverRegistry(); toast('راننده ثبت شد'); return true; }); };
  window.drvEdit = function (id) { const d = drivers_().find(x => x.id === id); if (!d) return; openModal_(drvForm(d), 'ذخیره', () => { const v = readDrvForm_(); if (!v) return; Object.assign(d, v); saveState(); renderAll(); renderDriverRegistry(); toast('ذخیره شد'); return true; }); };
  window.drvDelete = function (id) { if (!confirm('این راننده از دفترچه حذف شود؟ (بارگیری‌های قبلی دست‌نخورده می‌مانند)')) return; state.drivers = drivers_().filter(d => d.id !== id); saveState(); renderAll(); renderDriverRegistry(); toast('حذف شد'); };
  function readDrvForm_() {
    const name = ($('dfName').value || '').trim(); if (!name) { toast('نام راننده را بنویسید'); return null; }
    return { name: name, phone: ($('dfPhone').value || '').trim(), city: ($('dfCity').value || '').trim(), vt: $('dfVt').value, plate: ($('dfPlate').value || '').trim() };
  }
  function openModal_(html, okLabel, onOk) {
    const ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:100006;display:flex;align-items:flex-end;justify-content:center';
    ov.innerHTML = '<div style="background:#fff;border-radius:18px 18px 0 0;padding:16px;width:100%;max-width:560px;max-height:92vh;overflow:auto;direction:rtl">' + html + '<div style="display:flex;gap:8px;margin-top:12px"><button class="btn btn-primary" id="mOk" style="flex:1">' + okLabel + '</button><button class="btn btn-outline" id="mNo" style="flex:1">انصراف</button></div></div>';
    document.body.appendChild(ov);
    ov.querySelector('#mNo').onclick = () => ov.remove();
    ov.querySelector('#mOk').onclick = () => { if (onOk(ov) !== false) ov.remove(); };
    return ov;
  }
  function addRegistryCard_() {
    const sec = $('more-book'); if (!sec || $('drvRegCard')) return;
    const c = document.createElement('div'); c.className = 'card'; c.id = 'drvRegCard';
    c.innerHTML = '<h3>🚚 رانندگان (فیلتر شهر و نوع ماشین)</h3><div id="drvRegBox"></div><button class="btn btn-primary btn-block" style="margin-top:8px" onclick="drvNew()">+ ثبت راننده جدید</button>';
    sec.insertBefore(c, sec.firstChild);
    renderDriverRegistry();
  }

  /* فرم بارگیری: انتخاب راننده‌ی ثبت‌شده یا ثبت راننده‌ی جدید از همان فرم */
  window.openTripModal = function (wbId) {
    const wb = state.waybills.find(w => w.id === wbId); if (!wb) return;
    const lines = (wb.items || []).map((l, idx) => ({ l, idx, rem: tripRemaining_(wb, idx) })).filter(x => x.rem > 0);
    if (!lines.length) { toast('همه کالاهای این حواله بارگیری شده‌اند'); return; }
    const viewOv = document.body.lastElementChild;
    const dOpts = '<option value="">— انتخاب راننده —</option>' + drivers_().map(d => '<option value="' + d.id + '">' + esc(d.name) + ' · ' + esc(d.plate || '') + ' · ' + esc(d.city || '') + '</option>').join('') + '<option value="__new">+ راننده جدید</option>';
    const ov = openModal_('<div style="font-weight:700;color:#101012;font-size:16px">بارگیری ماشین — حواله ' + esc(wb.no) + '</div>' +
      '<select id="tpPick" style="margin-top:8px">' + dOpts + '</select>' +
      '<div id="tpNewBox" style="display:none;margin-top:8px;padding:8px;border:1px dashed #cbd5e1;border-radius:10px">' + drvForm({}) + '<label style="font-size:12px;display:flex;gap:6px;align-items:center;margin-top:6px"><input type="checkbox" id="tpSaveDrv" checked style="width:auto"> در دفترچه هم ذخیره شود</label></div>' +
      '<div id="tpInfo" style="font-size:12px;color:#475569;margin-top:6px"></div>' +
      '<div style="margin-top:8px;font-size:12px;color:#555">تعداد بارگیری این ماشین را برای هر کالا بنویسید:</div>' +
      lines.map(x => '<div class="tp-line" data-li="' + x.idx + '" style="padding:7px 0;border-bottom:1px solid #eee"><div style="display:flex;gap:6px;align-items:center"><div style="flex:1;font-size:13px">' + esc(((state.items || []).find(i => i.id === x.l.itemId) || {}).name || x.l.name || '') + '<div class="muted">باقی‌مانده: ' + faNum(x.rem, 0) + ' کارتن</div></div><input class="tp-qty" type="number" min="0" max="' + x.rem + '" step="1" data-li="' + x.idx + '" value="0" style="width:90px"></div><label style="display:flex;align-items:center;gap:6px;font-size:11px;margin-top:4px"><input class="tp-check" type="checkbox" style="width:auto"> این ردیف را با حواله تطبیق کردم</label><input class="tp-reason" placeholder="در صورت باقی‌ماندن، دلیل را بنویسید" style="width:100%;margin-top:3px;font-size:11px"></div>').join(''), 'امضا و ثبت بارگیری', (ovx) => {
      const rows = Array.from(ovx.querySelectorAll('.tp-line'));
      const qtyOf = row => parseFloat(typeof toEnNum === 'function' ? toEnNum(row.querySelector('.tp-qty').value) : row.querySelector('.tp-qty').value);
      if (rows.some(row => (qtyOf(row) || 0) > 0 && !row.querySelector('.tp-check').checked)) { toast('ردیف‌هایی که بار می‌شوند را تیک تأیید بزنید'); return false; }
      const picks = []; let bad = false; let badNumber = false; let missingReason = false; const partial = [];
      rows.forEach(row => {
        const idx = Number(row.dataset.li), raw = qtyOf(row);
        if (!Number.isFinite(raw) || raw < 0) { badNumber = true; return; }
        const item = (state.items || []).find(i => i.id === wb.items[idx].itemId) || {};
        const unit = (row.querySelector('.tp-unit') || {}).value || 'carton';
        const n = unitToCartons_(item, raw, unit);
        const remain = tripRemaining_(wb, idx);
        if (n > remain + 0.0005) { bad = true; return; }
        const reason = (row.querySelector('.tp-reason').value || '').trim();
        if (n > 0 && n + 0.0005 < remain) {
          partial.push((item.name || item.code || 'کالا') + ': ' + n + ' از ' + remain + ' کارتن — ' + reason);
          if (!reason) missingReason = true;
        }
        if (n > 0) picks.push({ idx: idx, n: n, before: remain, after: Math.max(0, remain - n), reason: reason });
      });
      if (badNumber) { toast('تعداد هر ردیف باید عدد معتبر و غیرمنفی باشد'); return false; }
      if (bad) { toast('تعداد بیشتر از باقی‌مانده است'); return false; }
      if (missingReason) { toast('برای هر ردیف ناقص، دلیل مانده را وارد کنید'); return false; }
      if (!picks.length) { toast('تعداد بارگیری این ماشین را وارد کنید'); return false; }
      if (partial.length && !confirm('این موارد در این خودرو کامل بارگیری نمی‌شوند:\n\n' + partial.join('\n') + '\n\nبارگیری مرحله‌ای با ثبت مانده ادامه یابد؟')) return false;
      let d; const sel = ovx.querySelector('#tpPick').value;
      if (sel === '__new' || !sel) { d = readDrvForm_(); if (!d) return false; if (ovx.querySelector('#tpSaveDrv').checked) drivers_().push(Object.assign({ id: uid() }, d)); }
      else { d = drivers_().find(x => x.id === sel); if (!d) { toast('راننده را انتخاب کنید'); return false; } }
      const probe = { plate: d.plate, driver: d.name, date: todayISO(), time: nowTime() };
      if ((wb.trips || []).some(t => t.plate && t.plate === probe.plate && t.driver === probe.driver && t.date === probe.date && t.time === probe.time)) { toast('این بارگیری همین الان ثبت شده است'); return false; }
      const trip = { id: uid(), at: new Date().toISOString(), date: probe.date, time: probe.time, driver: d.name, phone: d.phone, city: d.city, vt: d.vt, plate: d.plate, vehicle: d.plate, receiver: '', lines: picks.map(p => ({ idx: p.idx, cartons: p.n, itemId: wb.items[p.idx].itemId, checked: true, remainingBefore: p.before, remainingAfter: p.after, reason: p.reason })), sig: '' };
      ovx.remove();
      openSigPad_(sig => {
        trip.sig = sig; const recv = (window.__recvName || '');
        wb.trips = wb.trips || [];
        picks.forEach(p => { wb.items[p.idx].loaded = (Number(wb.items[p.idx].loaded) || 0) + p.n; });
        wb.trips.push(trip); saveState(); renderAll(); toast('بارگیری ثبت شد؛ خوشه خو 🚚');
        if (viewOv && viewOv.parentNode) viewOv.remove(); openWaybillView(wb.id);
      });
      return false;
    });
    const pick = ov.querySelector('#tpPick');
    pick.addEventListener('change', () => {
      const v = pick.value; ov.querySelector('#tpNewBox').style.display = v === '__new' ? 'block' : 'none';
      const d = drivers_().find(x => x.id === v); ov.querySelector('#tpInfo').textContent = d ? ('ماشین: ' + vIcon(d.vt) + ' ' + (d.vt || '—') + ' · پلاک ' + (d.plate || '—') + ' · شهر ' + (d.city || '—')) : '';
    });
  };

  /* ---------- ۳) حواله‌ی ورودی: پالت، وزن، ارزش و قیمت + ویرایش همان رسید ---------- */
  function addIncomingFields_() {
    const notes = $('inNotes'); if (!notes || $('inExtra')) return;
    const wrap = document.createElement('div'); wrap.id = 'inExtra';
    wrap.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:8px 0';
    wrap.innerHTML = '<div><label>تعداد پالت</label><input id="inPallets" type="number" min="0" step="1" placeholder="۰"></div>' +
      '<div><label>وزن کل (کیلوگرم)</label><input id="inWeight" type="number" min="0" step="0.1" placeholder="۰"></div>' +
      '<div><label>قیمت هر متر مربع (تومان)</label><input id="inPrice" type="number" min="0" step="1000" placeholder="۰"></div>' +
      '<div><label>ارزش کل خرید (تومان)</label><input id="inValue" type="number" min="0" step="1000" placeholder="محاسبه خودکار اگر خالی باشد"></div>';
    notes.parentElement.insertBefore(wrap, notes);
  }
  let editingIncId = null;
  function fillIncomingForm_(rec) {
    $('inNo').value = rec.no || ''; $('inDate').value = rec.date || todayISO(); $('inSupplier').value = rec.supplier || ''; $('inNotes').value = rec.notes || ''; $('inDriver').value = rec.driver || '';
    $('inPallets').value = rec.pallets || ''; $('inWeight').value = rec.weight || ''; $('inPrice').value = rec.price || ''; $('inValue').value = rec.value || '';
    $('inItems').innerHTML = ''; (rec.items || []).forEach(l => { addIncomingItemRow(); const row = $('inItems').lastElementChild; const sel = row.querySelector('.in-item-select'); if (sel) sel.value = l.itemId; row.querySelector('.in-cartons').value = l.cartons; const g = row.querySelector('.in-grade'); if (g) g.value = l.grade || ''; });
  }
  window.incEdit = function (id) {
    const rec = (state.incomings || []).find(r => r.id === id); if (!rec) return;
    editingIncId = id; fillIncomingForm_(rec); switchTab('loading'); toast('ویرایش رسید #' + rec.no + ' — بعد از تغییر دوباره «ثبت» را بزنید');
  };
  const __saveIncOrig = window.saveIncoming;
  window.saveIncoming = function () {
    const num = el => parseFloat(typeof toEnNum === 'function' ? toEnNum(el && el.value) : (el && el.value)) || 0;
    const extra = { pallets: num($('inPallets')), weight: num($('inWeight')), price: num($('inPrice')), value: num($('inValue')) };
    if (editingIncId) {
      const old = (state.incomings || []).find(r => r.id === editingIncId);
      if (!old) { editingIncId = null; return __saveIncOrig(); }
      const oldM2ByItem = new Map();
      (old.items || []).forEach(line => {
        const item = (state.items || []).find(x => x.id === line.itemId);
        if (!item) return;
        const amount = Number(line.m2) || ((Number(line.cartons) || 0) * (Number(item.m2PerCarton) || 0));
        oldM2ByItem.set(line.itemId, (oldM2ByItem.get(line.itemId) || 0) + amount);
      });
      for (const [itemId, oldM2] of oldM2ByItem) {
        const item = (state.items || []).find(x => x.id === itemId);
        const currentM2 = Number(item && item.stockM2) || 0;
        if (currentM2 + 0.0001 < oldM2) {
          toast('ویرایش رد شد: موجودی فعلیِ «' + item.name + '» از مقدار رسید قبلی کمتر است. ابتدا حواله‌های خروج یا برگشتی‌های بعدی را اصلاح کنید تا مانده با رسید تطبیق داده شود.');
          return;
        }
      }
      const snap = JSON.parse(JSON.stringify({ items: state.items, incomings: state.incomings || [] }));
      oldM2ByItem.forEach((oldM2, itemId) => {
        const item = (state.items || []).find(x => x.id === itemId);
        if (item) {
          const next = (Number(item.stockM2) || 0) - oldM2;
          item.stockM2 = Math.abs(next) <= 0.0001 ? 0 : +next.toFixed(4);
        }
      });
      state.incomings = state.incomings.filter(r => r.id !== editingIncId);
      const before = state.incomings.length, createdAt = old.createdAt;
      let ok;
      try { ok = __saveIncOrig(); } catch (e) { ok = undefined; }
      if ((state.incomings || []).length === before) {
        state.items = snap.items; state.incomings = snap.incomings;
        toast('ثبت ویرایش ناموفق؛ رسید قبلی حفظ شد');
        return ok;
      }
      const rec = state.incomings[0];
      rec.id = old.id; rec.createdAt = createdAt; Object.assign(rec, extra);
      editingIncId = null; saveState(); renderAll(); toast('رسید ورودی ویرایش شد (بدون تکرار)');
      return ok;
    }
    const ok = __saveIncOrig();
    const rec = state.incomings && state.incomings[0];
    if (rec && rec.id) Object.assign(rec, extra);
    saveState(); return ok;
  }

  function incomingRowsHtml_() {
    return (state.incomings || []).filter(r => !r.archived).slice(0, 40).map(r => {
      const c = (r.items || []).reduce((s, i) => s + (i.cartons || 0), 0), m = (r.items || []).reduce((s, i) => s + (i.m2 || 0), 0);
      return '<div style="padding:8px;background:#f0fdf4;border-radius:10px;margin-bottom:6px;border:1px solid #bbf7d0;font-size:12px"><b>#' + esc(r.no) + '</b> · ' + faDate(r.date) + (r.supplier ? ' · ' + esc(r.supplier) : '') + '<div>کارتن ' + faNum(c, 0) + ' · متراژ ' + faNum(m, 2) + (r.pallets ? ' · پالت ' + faNum(r.pallets, 0) : '') + (r.weight ? ' · وزن ' + faNum(r.weight, 0) + ' کیلو' : '') + (r.value ? ' · ارزش ' + faNum(r.value, 0) + ' ت' : '') + '</div><div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;margin-top:4px"><button class="btn btn-outline btn-sm" onclick="incView(\'' + r.id + '\')">مشاهده/چاپ</button><button class="btn btn-outline btn-sm" onclick="incEdit(\'' + r.id + '\')">ویرایش</button><button class="btn btn-outline btn-sm" onclick="archiveIncoming(\'' + r.id + '\')">📁 به آرشیو</button><button class="btn btn-danger btn-sm" onclick="deleteIncoming(\'' + r.id + '\')">حذف</button></div></div>';
    }).join('');
  }
  window.incView = function (id) { const r = (state.incomings || []).find(x => x.id === id); if (r) printIncoming(r); };

  /* ---------- ۴) رسیدها: دو تب خروجی/ورودی + آرشیو ماهانه (پوشه‌ی هر ماه) ---------- */
  let recView = 'out';
  const MONTHS = ['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
  function recEntries_() {
    const q = ($('recSearch') ? $('recSearch').value : '').trim().toLowerCase();
    const arr = recView === 'out'
      ? (state.waybills || []).filter(w => w.kind !== 'return' && w.archived).map(w => ({ id: w.id, date: w.date, no: w.no, who: w.customer || '', sub: w.kind === 'breakage' ? 'شکستگی' : 'خروجی', kind: 'out' }))
      : (state.incomings || []).filter(r => r.archived).map(r => ({ id: r.id, date: r.date, no: r.no, who: r.supplier || '', sub: 'ورودی', kind: 'in' }));
    return arr.filter(e => !q || [e.no, e.who, e.date].join(' ').toLowerCase().includes(q));
  }
  function renderArchive() {
    const box = $('recArchive'); if (!box) return;
    const list = recEntries_(); const groups = {};
    list.forEach(e => { const k = jalaliYM(e.date); const key = k.y + '-' + String(k.m).padStart(2, '0'); (groups[key] = groups[key] || { y: k.y, m: k.m, items: [] }).items.push(e); });
    const keys = Object.keys(groups).sort().reverse();
    const tabs = '<div class="row" style="margin-bottom:8px"><button class="btn ' + (recView === 'out' ? 'btn-primary' : 'btn-outline') + '" onclick="recSwitch(\'out\')">📦 خروجی</button><button class="btn ' + (recView === 'in' ? 'btn-primary' : 'btn-outline') + '" onclick="recSwitch(\'in\')">📥 ورودی</button></div>' +
      '<input id="recSearch" placeholder="جستجوی شماره، مشتری یا شرکت" value="' + esc($('recSearch') ? $('recSearch').value : '') + '" style="margin-bottom:8px">';
    box.innerHTML = tabs + (keys.length ? keys.map((k, i) => {
      const g = groups[k];
      return '<details' + (i === 0 ? ' open' : '') + ' style="background:#fff;border:1px solid #e5e7eb;border-radius:12px;margin-bottom:8px;padding:8px"><summary style="cursor:pointer;font-weight:700;color:#101012">📁 ' + MONTHS[g.m - 1] + ' ' + faNum(g.y, 0) + ' <span style="font-weight:400;color:#64748b;font-size:12px">(' + faNum(g.items.length, 0) + ' رسید)</span></summary>' +
        g.items.map(e => '<div style="display:flex;gap:6px;align-items:center;padding:6px 0;border-bottom:1px solid #f1f5f9;font-size:13px"><div style="flex:1"><b>#' + esc(e.no) + '</b> · ' + esc(e.who) + '<div style="font-size:11px;color:#64748b">' + faDate(e.date) + ' · ' + e.sub + '</div></div><button class="btn btn-outline btn-sm" onclick="recOpen(\'' + e.kind + '\',\'' + e.id + '\')">باز کردن</button></div>').join('') + '</details>';
    }).join('') : '<div class="empty">رسیدی پیدا نشد</div>');
    const s = $('recSearch'); if (s) s.addEventListener('input', renderArchive);
  }
  window.recSwitch = function (v) { recView = v; renderArchive(); };
  window.recOpen = function (kind, id) { if (kind === 'out') openWaybillView(id); else incView(id); };
  function mountArchive_() {
    const tab = $('tab-waybills'); if (!tab || $('recArchive')) return;
    const box = document.createElement('div'); box.id = 'recArchive'; box.style.marginBottom = '10px';
    tab.appendChild(box);
    const incL = $('incomingsList'); if (incL) incL.style.display = '';
    const inc = document.createElement('div'); inc.id = 'incEditList'; tab.appendChild(inc);
    renderArchive();
  }

  /* ---------- ۴) نقشه‌ی تمام‌صفحه ---------- */
  window.whFullToggle = function () {
    const on = !document.body.classList.contains('whFullMode');
    document.body.classList.toggle('whFullMode', on);
    const bar = $('whFullBar'); if (bar) bar.style.display = on ? 'flex' : 'none';
    const host = document.getElementById('whMapBox');
    if (on) { if (document.documentElement.requestFullscreen) { try { document.documentElement.requestFullscreen().catch(() => {}); } catch (e) {} } }
    else if (document.fullscreenElement && document.exitFullscreen) { try { document.exitFullscreen().catch(() => {}); } catch (e) {} }
    if (host) host.scrollIntoView && host.scrollIntoView({ block: 'start' });
  };
  function mountFull_() {
    const sec = $('more-whmap'); if (!sec || $('whFullBtn')) return;
    const b = document.createElement('button'); b.id = 'whFullBtn'; b.className = 'btn btn-primary btn-block'; b.style.marginTop = '8px'; b.textContent = '⛶ نمایش تمام‌صفحه نقشه';
    b.onclick = window.whFullToggle; sec.querySelector('.card').appendChild(b);
    const bar = document.createElement('div'); bar.id = 'whFullBar';
    bar.style.cssText = 'display:none;position:fixed;top:0;left:0;right:0;z-index:100020;background:#101012;color:#fff;padding:8px 12px;justify-content:space-between;align-items:center';
    bar.innerHTML = '<b>نقشه انبار</b><button class="btn btn-outline btn-sm" style="background:#fff" onclick="whFullToggle()">خروج از تمام‌صفحه ✕</button>';
    document.body.appendChild(bar);
    const st = document.createElement('style');
    st.textContent = 'body.whFullMode header,body.whFullMode nav,body.whFullMode .bottom-nav,body.whFullMode #cloudPanel,body.whFullMode .tabs,body.whFullMode #toast-wrap{display:none!important}' +
      'body.whFullMode #tab-more{display:block!important}' +
      'body.whFullMode #more-whmap{display:block!important;position:fixed;inset:0;z-index:100015;background:#fff;overflow:auto;padding:52px 6px 10px}' +
      'body.whFullMode #more-whmap .card{box-shadow:none;border:0}' +
      'body.whFullMode #more-whmap .card > h3,body.whFullMode #more-whmap .card > div:not(#whMapBox){display:none}' +
      'body.whFullMode #whMapBox{display:block}' +
      'body.whFullMode #whMapBox svg{width:100%!important;max-height:calc(100vh - 70px)}';
    document.head.appendChild(st);
  }

  window.renderDriverRegistry = renderDriverRegistry; window.renderArchive = renderArchive;
  document.addEventListener('DOMContentLoaded', () => {
    addRegistryCard_(); addIncomingFields_(); mountArchive_(); mountFull_();
    const oldLoad = window.renderAll;
    window.renderAll = function () { oldLoad(); try { renderDriverRegistry(); if ($('recArchive')) renderArchive(); } catch (e) {} };
    const tabs = document.querySelectorAll('[onclick*="switchTab"]');
    tabs.forEach(t => t.addEventListener('click', () => setTimeout(() => { mountArchive_(); addIncomingFields_(); }, 0)));
  });
  // نمایش رسیدهای ورودی قابل ویرایش در تب رسیدها
  const __renderIncOrig = window.renderIncomings;
  window.renderIncomings = function () { try { __renderIncOrig(); } catch (e) {} const box = $('incEditList'); if (box) box.innerHTML = '<h4 style="margin:8px 0;font-size:13px;color:#101012">رسیدهای ورودی (مشاهده و ویرایش)</h4>' + (incomingRowsHtml_() || '<div class="empty">رسید ورودی نیست</div>'); };
})();

/* --- addon block --- */
/* ===== v2.9: حذف کامل حواله (از نمایش حواله و از آرشیو)، متراژ به موجودی برمی‌گردد ===== */
(function () {
  function removeWaybillCompletely(id, after) {
    if (!(state.waybills || []).some(w => w.id === id)) return false;
    if (typeof window.deleteWaybill !== 'function') { toast('مسیر امن حذف حواله در دسترس نیست'); return false; }
    window.deleteWaybill(id);
    const removed = !(state.waybills || []).some(w => w.id === id);
    if (removed && after) after();
    return removed;
  }

  window.removeWaybillCompletely = removeWaybillCompletely;

  // در نمایش حواله (هم از بایگانی هم از فهرست) دکمه‌ی حذف کامل
  const __open = window.openWaybillView;
  window.openWaybillView = function (id) {
    __open(id);
    const ov = document.body.lastElementChild; if (!ov || ov.querySelector('#wvDelete')) return;
    const close = ov.querySelector('#wvClose'); if (!close) return;
    const del = document.createElement('button'); del.id = 'wvDelete'; del.className = 'btn btn-outline'; del.style.cssText = 'flex:1;color:#b91c1c;border-color:#fca5a5'; del.textContent = '🗑️ حذف حواله';
    del.onclick = () => removeWaybillCompletely(id, () => ov.remove());
    close.parentElement.insertBefore(del, close);
  };

  // در بایگانی: کنار هر حواله‌ی خروجی، دکمه‌ی حذف
  function decorateArchive() {
    document.querySelectorAll('#recArchive button').forEach(b => {
      const oc = b.getAttribute('onclick') || '';
      const m = oc.match(/recOpen\('out','([^']+)'\)/);
      if (!m || b.nextElementSibling && b.nextElementSibling.dataset && b.nextElementSibling.dataset.del) return;
      const d = document.createElement('button'); d.className = 'btn btn-outline btn-sm'; d.dataset.del = '1'; d.style.cssText = 'color:#b91c1c;border-color:#fca5a5;margin-right:4px'; d.textContent = 'حذف';
      d.onclick = () => removeWaybillCompletely(m[1], () => { if (window.renderArchive) window.renderArchive(); });
      b.parentElement.insertBefore(d, b.nextSibling);
    });
  }
  document.addEventListener('DOMContentLoaded', () => {
    const box = document.getElementById('recArchive'); if (!box) return;
    new MutationObserver(decorateArchive).observe(box, { childList: true, subtree: true });
    decorateArchive();
  });
})();

/* --- addon block --- */
/* ===== v3.0: حواله‌ی خروجی مثل قبل (فهرست کامل با ویرایش/ارسال/امضا) + انتقال دستی به آرشیو ===== */
(function () {
  const $ = id => document.getElementById(id);
  window.archiveWaybill = function (id) {
    const wb = (state.waybills || []).find(w => w.id === id); if (!wb) return;
    wb.archived = true; saveState(); renderAll(); toast('حواله به آرشیو منتقل شد');
  };
  window.restoreWaybill = function (id) {
    const wb = (state.waybills || []).find(w => w.id === id); if (!wb) return;
    wb.archived = false; saveState(); renderAll(); toast('حواله به فهرست برگشت');
  };
  // فهرست خروجی فقط حواله‌های غیرآرشیوی را نشان بدهد؛ بقیه‌ی منطق همان قبلی است
  const __rw = window.renderWaybills;
  window.renderWaybills = function () {
    const all = state.waybills;
    state.waybills = all.filter(w => !w.archived);
    try { __rw(); } finally { state.waybills = all; }
    const box = $('waybillsList'); if (!box) return;
    box.querySelectorAll('button').forEach(b => {
      const oc = b.getAttribute('onclick') || '';
      const m = oc.match(/deleteWaybill\('([^']+)'\)/);
      if (!m || b.previousElementSibling && b.previousElementSibling.dataset && b.previousElementSibling.dataset.arch) return;
      const a = document.createElement('button'); a.className = 'btn btn-outline btn-sm'; a.dataset.arch = '1'; a.textContent = '📁 به آرشیو';
      a.onclick = () => archiveWaybill(m[1]);
      b.parentElement.insertBefore(a, b);
    });
  };
  // آرشیو: فقط حواله‌های منتقل‌شده را نشان بدهد (منبع داده در متن نسخه‌ی ۲٫۸ اصلاح شده)
  // و کنار هر آرشیوی دکمه‌ی برگرداندن به فهرست
  function decorateArchive() {
    document.querySelectorAll('#recArchive button').forEach(b => {
      const m = (b.getAttribute('onclick') || '').match(/recOpen\('out','([^']+)'\)/);
      if (!m || b.dataset.backDone) return;
      b.dataset.backDone = '1';
      const r = document.createElement('button'); r.className = 'btn btn-outline btn-sm'; r.dataset.back = '1'; r.style.marginRight = '4px'; r.textContent = 'به فهرست';
      r.onclick = () => restoreWaybill(m[1]);
      b.parentElement.insertBefore(r, b.nextSibling);
    });
  }
  document.addEventListener('DOMContentLoaded', () => {
    // آرشیو زیر فهرست و بسته؛ با یک دکمه باز می‌شود
    const tab = $('tab-waybills'), box = $('recArchive');
    if (tab && box && !$('arcToggle')) {
      box.style.display = 'none';
      const t = document.createElement('button'); t.id = 'arcToggle'; t.className = 'btn btn-outline btn-block'; t.style.margin = '10px 0';
      t.textContent = '📁 باز کردن آرشیو ماهانه';
      t.onclick = () => { const open = box.style.display === 'none'; box.style.display = open ? 'block' : 'none'; t.textContent = open ? '📁 بستن آرشیو ماهانه' : '📁 باز کردن آرشیو ماهانه'; };
      tab.appendChild(t); tab.appendChild(box);
    }
    if (box) new MutationObserver(decorateArchive).observe(box, { childList: true, subtree: true });
    const inc = $('incomingsList'); if (inc) inc.style.display = '';
    const wl = $('waybillsList'); if (wl) wl.style.display = '';
    if (window.renderAll) window.renderAll();
  });
})();

/* --- addon: حواله ورودی مثل خروجی — فهرست فعال + آرشیو دستی --- */
(function () {
  const $ = id => document.getElementById(id);

  window.archiveIncoming = function (id) {
    const rec = (state.incomings || []).find(r => r.id === id);
    if (!rec) return;
    rec.archived = true;
    saveState();
    if (typeof renderIncomings === 'function') renderIncomings();
    if (typeof renderArchive === 'function') renderArchive();
    if (typeof renderAll === 'function') renderAll();
    toast('حواله ورودی به آرشیو منتقل شد');
  };

  window.restoreIncoming = function (id) {
    const rec = (state.incomings || []).find(r => r.id === id);
    if (!rec) return;
    rec.archived = false;
    saveState();
    if (typeof renderIncomings === 'function') renderIncomings();
    if (typeof renderArchive === 'function') renderArchive();
    if (typeof renderAll === 'function') renderAll();
    toast('حواله ورودی به فهرست برگشت');
  };

  // دکمه «به فهرست» کنار حواله‌های ورودی آرشیو شده
  function decorateIncomingArchive() {
    document.querySelectorAll('#recArchive button').forEach(b => {
      const oc = b.getAttribute('onclick') || '';
      const m = oc.match(/recOpen\('in','([^']+)'\)/);
      if (!m || b.dataset.backInDone) return;
      b.dataset.backInDone = '1';
      const r = document.createElement('button');
      r.className = 'btn btn-outline btn-sm';
      r.style.marginRight = '4px';
      r.textContent = 'به فهرست';
      r.onclick = () => restoreIncoming(m[1]);
      b.parentElement.insertBefore(r, b);
    });
  }

  function ensureIncomingListVisible() {
    const inc = $('incomingsList');
    if (inc) inc.style.display = '';
    const edit = $('incEditList');
    if (edit) edit.style.display = '';
  }

  document.addEventListener('DOMContentLoaded', () => {
    ensureIncomingListVisible();
    const box = $('recArchive');
    if (box) new MutationObserver(decorateIncomingArchive).observe(box, { childList: true, subtree: true });
    setTimeout(() => {
      ensureIncomingListVisible();
      if (typeof renderIncomings === 'function') renderIncomings();
      if (typeof renderArchive === 'function') renderArchive();
    }, 0);
  });
})();

/* --- addon: progress bar + voice pro + public share + theme/touch --- */
(function () {
  const $ = id => document.getElementById(id);

  /* ========== ۴) نوار پیشرفت بارگیری ========== */
  function loadProgressHtml(wb) {
    const items = wb.items || [];
    const total = items.reduce((s, l) => s + (Number(l.cartons) || 0), 0);
    const loaded = items.reduce((s, l) => s + (Number(l.loaded) || 0), 0);
    if (total <= 0) return '';
    const pct = Math.min(100, Math.round((loaded / total) * 100));
    const cls = loaded <= 0 ? 'empty' : loaded >= total ? 'done' : 'partial';
    const label = loaded <= 0 ? 'بارگیری‌نشده' : loaded >= total ? 'کامل بارگیری شد' : 'در حال بارگیری';
    return '<div class="load-bar-meta"><span>' + label + '</span><span>' + loaded + ' / ' + total + ' کارتن (' + pct + '%)</span></div>' +
      '<div class="load-bar ' + cls + '"><span style="width:' + pct + '%"></span></div>';
  }

  function injectProgressIntoList(containerId) {
    const box = $(containerId);
    if (!box) return;
    box.querySelectorAll('.card').forEach(card => {
      if (card.dataset.progDone) return;
      const strong = card.querySelector('strong');
      if (!strong) return;
      const m = (strong.textContent || '').match(/#\s*(.+)/);
      const no = m ? m[1].trim() : '';
      const wb = (state.waybills || []).find(w => String(w.no) === no || strong.getAttribute('onclick') && strong.getAttribute('onclick').includes(w.id));
      // better: parse id from onclick on buttons
      let id = null;
      card.querySelectorAll('button[onclick], strong[onclick]').forEach(el => {
        const oc = el.getAttribute('onclick') || '';
        const mm = oc.match(/'(w?[^']+)'/);
        if (!id && /openWaybillView|openLoadModal|editWaybillInfo|openReturn|deleteWaybill|archiveWaybill/.test(oc)) {
          const m2 = oc.match(/\('([^']+)'\)/);
          if (m2) id = m2[1];
        }
      });
      const found = id ? (state.waybills || []).find(w => w.id === id) : (state.waybills || []).find(w => String(w.no) === no);
      if (!found || found.kind === 'return') return;
      card.dataset.progDone = '1';
      const bar = document.createElement('div');
      bar.innerHTML = loadProgressHtml(found);
      // insert after first stats line if possible
      const firstBlock = card.children[1] || card.firstElementChild;
      if (firstBlock && firstBlock.nextSibling) card.insertBefore(bar, firstBlock.nextSibling);
      else card.appendChild(bar);
    });
  }

  function wrapRenderWithProgress() {
    const wrap = (name) => {
      const orig = window[name];
      if (typeof orig !== 'function' || orig.__progressWrapped) return;
      const fn = function () {
        const r = orig.apply(this, arguments);
        try {
          injectProgressIntoList('waybillsList');
          injectProgressIntoList('loadingList');
        } catch (e) {}
        return r;
      };
      fn.__progressWrapped = true;
      window[name] = fn;
    };
    wrap('renderWaybills');
    wrap('renderLoading');
    wrap('renderAll');
  }

  /* ========== ۵) ورود صوتی قوی‌تر ========== */
  let voiceRec = null;
  let voiceListening = false;

  function showVoiceHint(text) {
    let h = $('voiceHint');
    if (!h) {
      h = document.createElement('div');
      h.id = 'voiceHint';
      h.className = 'voice-hint';
      document.body.appendChild(h);
    }
    h.textContent = text;
    h.classList.add('show');
  }
  function hideVoiceHint() {
    const h = $('voiceHint');
    if (h) h.classList.remove('show');
  }

  function parseVoiceCommand(text) {
    const t = String(text || '').trim();
    if (!t) return null;
    // الگوها: «مشتری احمد»، «شماره ۱۲۳»، «شهر یزد»، «جستجو کاشی»
    const rules = [
      { re: /(?:مشتری|خریدار)\s+(.+)/i, id: 'wbCustomer' },
      { re: /(?:شماره|شماره حواله)\s+(.+)/i, id: 'wbNo' },
      { re: /(?:شهر)\s+(.+)/i, id: 'wbCity' },
      { re: /(?:همکار|ویزیتور)\s+(.+)/i, id: 'wbColleague' },
      { re: /(?:تأمین|شرکت|فروشنده)\s+(.+)/i, id: 'inSupplier' },
      { re: /(?:جستجو|پیدا کن)\s+(.+)/i, id: 'uniSearch', after: () => { if (window.runUniSearch) runUniSearch(); } },
      { re: /(?:کالا|طرح)\s+(.+)/i, id: 'invSearch', after: () => { if (window.renderInventory) renderInventory(); } }
    ];
    for (const r of rules) {
      const m = t.match(r.re);
      if (m) return { id: r.id, value: m[1].trim(), after: r.after };
    }
    // اگر تب حواله جدید باز است، متن را در فیلد خالی مشتری بگذار
    const activeNew = document.getElementById('tab-newwaybill');
    if (activeNew && activeNew.classList.contains('active')) {
      const cust = $('wbCustomer');
      if (cust && !cust.value) return { id: 'wbCustomer', value: t };
      const no = $('wbNo');
      if (no && !no.value) return { id: 'wbNo', value: t };
    }
    // پیش‌فرض: جستجوی سراسری
    return { id: 'uniSearch', value: t, after: () => { if (window.runUniSearch) runUniSearch(); } };
  }

  window.voiceCommand = function () {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { toast('ورود صوتی در این مرورگر پشتیبانی نمی‌شود (Chrome/Edge بهتر است)'); return; }
    if (voiceListening && voiceRec) {
      try { voiceRec.stop(); } catch (e) {}
      voiceListening = false;
      const fab = $('voiceFab'); if (fab) fab.classList.remove('listening');
      hideVoiceHint();
      return;
    }
    voiceRec = new SR();
    voiceRec.lang = 'fa-IR';
    voiceRec.interimResults = true;
    voiceRec.maxAlternatives = 3;
    voiceRec.continuous = false;
    voiceListening = true;
    const fab = $('voiceFab'); if (fab) fab.classList.add('listening');
    showVoiceHint('🎤 گوش می‌دهم… بگویید مثلاً: «مشتری رضایی» یا «جستجو ۶۰ در ۶۰»');
    voiceRec.onresult = (e) => {
      let final = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) final += e.results[i][0].transcript;
        else showVoiceHint('🎤 ' + e.results[i][0].transcript);
      }
      if (!final) return;
      const cmd = parseVoiceCommand(final);
      if (cmd) {
        const el = $(cmd.id);
        if (el) {
          el.value = cmd.value;
          el.dispatchEvent(new Event('input', { bubbles: true }));
        }
        if (cmd.after) cmd.after();
        toast('ثبت شد: ' + final);
        showVoiceHint('✅ ' + final);
        setTimeout(hideVoiceHint, 1800);
      }
    };
    voiceRec.onerror = () => {
      voiceListening = false;
      if (fab) fab.classList.remove('listening');
      showVoiceHint('صدا شنیده نشد. دوباره میکروفون را بزنید.');
      setTimeout(hideVoiceHint, 2000);
    };
    voiceRec.onend = () => {
      voiceListening = false;
      if (fab) fab.classList.remove('listening');
    };
    try { voiceRec.start(); } catch (e) { toast('میکروفون در دسترس نیست'); }
  };

  // تقویت voiceInput قبلی: اگر after نداشت هم input event بفرستد
  const __voiceInput = window.voiceInput;
  window.voiceInput = function (targetId, after) {
    if (typeof __voiceInput === 'function') {
      __voiceInput(targetId, function () {
        const el = document.getElementById(targetId);
        if (el) el.dispatchEvent(new Event('input', { bubbles: true }));
        if (after) after();
      });
      return;
    }
    window.voiceCommand();
  };

  function mountVoiceFab() {
    if ($('voiceFab')) return;
    const b = document.createElement('button');
    b.id = 'voiceFab';
    b.className = 'voice-fab';
    b.type = 'button';
    b.title = 'فرمان صوتی';
    b.textContent = '🎤';
    b.onclick = () => voiceCommand();
    document.body.appendChild(b);
  }

  /* ========== ۱۳) لینک عمومی موجودی با انقضا ========== */
  function buildPublicPayload(hours) {
    const exp = Date.now() + hours * 3600 * 1000;
    const rows = (state.items || [])
      .filter(i => Number(i.stockM2) > 0)
      .map(i => ({
        c: String(i.code || ''),
        n: String(i.name || ''),
        s: String(i.size || ''),
        g: String(i.grade || ''),
        b: String(i.brand || ''),
        m: Number(i.stockM2) || 0
      }));
    return {
      title: 'موجودی انبار کاشی امین میبد',
      exp,
      rows
    };
  }

  function encodeShare(obj) {
    const json = JSON.stringify(obj);
    // unicode-safe base64
    const b64 = btoa(unescape(encodeURIComponent(json)));
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  window.createPublicInventoryLink = function (hours) {
    hours = Number(hours) || 24;
    const payload = buildPublicPayload(hours);
    if (!payload.rows.length) {
      toast('موجودی مثبتی برای اشتراک نیست');
      return;
    }
    const hash = encodeShare(payload);
    const url = new URL('share.html', location.href).href + '#' + hash;
    const box = $('shareLinkBox');
    if (box) {
      box.style.display = 'block';
      box.innerHTML =
        '<div style="font-weight:700;margin-bottom:6px">لینک عمومی موجودی</div>' +
        '<div style="font-size:12px;color:#64748b;margin-bottom:6px">اعتبار: ' + hours + ' ساعت — فقط‌خواندنی — ' + payload.rows.length + ' کالا</div>' +
        '<input id="shareUrlOut" readonly value="' + url.replace(/"/g, '&quot;') + '" style="width:100%;font-size:11px;direction:ltr;text-align:left" />' +
        '<div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">' +
        '<button class="btn btn-primary btn-sm" type="button" onclick="copyShareLink()">کپی لینک</button>' +
        '<button class="btn btn-outline btn-sm" type="button" onclick="sharePublicLink()">اشتراک‌گذاری</button>' +
        '</div>' +
        '<div style="font-size:11px;color:#64748b;margin-top:8px">توجه: اگر موجودی خیلی زیاد باشد لینک طولانی می‌شود. برای مخاطب دائمی از صفحه viewer با لاگین استفاده کنید.</div>';
    }
    // store last link meta
    try {
      localStorage.setItem('amin_last_share', JSON.stringify({ exp: payload.exp, hours, n: payload.rows.length, at: Date.now() }));
    } catch (e) {}
    toast('لینک ' + hours + ' ساعته ساخته شد');
    return url;
  };

  window.copyShareLink = async function () {
    const el = $('shareUrlOut');
    if (!el || !el.value) return;
    try {
      await navigator.clipboard.writeText(el.value);
      toast('لینک کپی شد');
    } catch (e) {
      el.select();
      document.execCommand('copy');
      toast('لینک کپی شد');
    }
  };

  window.sharePublicLink = async function () {
    const el = $('shareUrlOut');
    if (!el || !el.value) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'موجودی انبار امین', text: 'مشاهده موجودی انبار', url: el.value });
      } catch (e) {}
    } else {
      copyShareLink();
    }
  };

  function mountShareCard() {
    const tab = $('tab-settings') || $('tab-inventory');
    if (!tab || $('sharePublicCard')) return;
    const card = document.createElement('div');
    card.className = 'card';
    card.id = 'sharePublicCard';
    card.innerHTML =
      '<h3>لینک عمومی موجودی</h3>' +
      '<p style="font-size:12px;color:var(--muted);margin:0 0 8px">برای مشتری یا همکار، لینک فقط‌خواندنی با مهلت مشخص بسازید. نیاز به رمز ندارد و بعد از انقضا کار نمی‌کند.</p>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
      '<button class="btn btn-outline btn-sm" type="button" onclick="createPublicInventoryLink(24)">۲۴ ساعت</button>' +
      '<button class="btn btn-outline btn-sm" type="button" onclick="createPublicInventoryLink(48)">۴۸ ساعت</button>' +
      '<button class="btn btn-outline btn-sm" type="button" onclick="createPublicInventoryLink(168)">۷ روز</button>' +
      '</div>' +
      '<div id="shareLinkBox" class="share-box" style="display:none"></div>';
    // prefer settings tab
    const settings = $('tab-settings');
    if (settings) {
      const displayCard = settings.querySelector('.card');
      if (displayCard) settings.insertBefore(card, displayCard.nextSibling);
      else settings.appendChild(card);
    } else {
      tab.appendChild(card);
    }
  }

  /* ========== ۱۴) تم شب بهتر + حالت لمس بزرگ ========== */
  window.toggleTouchMode = function () {
    const on = !document.body.classList.contains('touch-large');
    document.body.classList.toggle('touch-large', on);
    localStorage.setItem('touchLarge', on ? '1' : '0');
    toast(on ? 'حالت لمس بزرگ فعال شد' : 'حالت لمس عادی');
    const b = $('touchModeBtn');
    if (b) b.textContent = on ? 'لمس بزرگ: روشن' : 'لمس بزرگ: خاموش';
  };

  const __toggleTheme = window.toggleTheme;
  window.toggleTheme = function () {
    if (typeof __toggleTheme === 'function') __toggleTheme();
    else {
      const on = !document.body.classList.contains('theme-dark');
      document.body.classList.toggle('theme-dark', on);
      localStorage.setItem('themeDark', on ? '1' : '0');
    }
    const dark = document.body.classList.contains('theme-dark');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#0b1220' : '#101012');
    const b = $('themeBtn');
    if (b) b.textContent = dark ? 'حالت روز' : 'حالت شب';
    toast(dark ? 'حالت شب فعال شد' : 'حالت روز فعال شد');
  };

  function enhanceDisplayCard() {
    const btn = $('themeBtn');
    if (!btn) return;
    const parent = btn.parentElement;
    if (!parent || $('touchModeBtn')) return;
    if (localStorage.getItem('themeDark') === '1') btn.textContent = 'حالت روز';
    const t = document.createElement('button');
    t.id = 'touchModeBtn';
    t.className = 'btn btn-outline btn-block';
    t.style.marginTop = '8px';
    t.textContent = localStorage.getItem('touchLarge') === '1' ? 'لمس بزرگ: روشن' : 'لمس بزرگ: خاموش';
    t.onclick = () => toggleTouchMode();
    parent.appendChild(t);
    const tip = document.createElement('p');
    tip.style.cssText = 'font-size:12px;color:var(--muted);margin:8px 0 0';
    tip.textContent = 'حالت شب برای کار در انبار مناسب است. لمس بزرگ برای تبلت یا دستکش بهتر عمل می‌کند.';
    parent.appendChild(tip);
  }

  function applyUiPrefs() {
    if (localStorage.getItem('themeDark') === '1') {
      document.body.classList.add('theme-dark');
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', '#0b1220');
    }
    if (localStorage.getItem('touchLarge') === '1') document.body.classList.add('touch-large');
  }

  document.addEventListener('DOMContentLoaded', () => {
    applyUiPrefs();
    wrapRenderWithProgress();
    mountVoiceFab();
    mountShareCard();
    enhanceDisplayCard();
    setTimeout(() => {
      try {
        injectProgressIntoList('waybillsList');
        injectProgressIntoList('loadingList');
      } catch (e) {}
    }, 400);
  });
})();

/* --- addon: today queue + low stock + customer suggest + sensitive PIN --- */
(function () {
  const $ = id => document.getElementById(id);

  /* ---------- helpers ---------- */
  function totalsOf(wb) {
    if (typeof getWaybillTotals === 'function') return getWaybillTotals(wb);
    const items = wb.items || [];
    const totalCartons = items.reduce((s, l) => s + (Number(l.cartons) || 0), 0);
    const totalLoaded = items.reduce((s, l) => s + (Number(l.loaded) || 0), 0);
    return { totalCartons, totalLoaded, remain: totalCartons - totalLoaded };
  }

  function minFor(item) {
    const ms = (state.settings && state.settings.minStock) || {};
    // min by size key; also allow item-level later
    const bySize = Number(ms[item.size]) || 0;
    const byCode = Number(ms['#' + (item.code || '')]) || 0;
    return Math.max(bySize, byCode);
  }

  function isLowStock(item) {
    const min = minFor(item);
    if (min <= 0) return false;
    return (Number(item.stockM2) || 0) < min;
  }

  function activeOutWaybills() {
    return (state.waybills || []).filter(w => w.kind !== 'return' && !w.archived);
  }

  function pendingLoads() {
    return activeOutWaybills().filter(w => totalsOf(w).remain > 0)
      .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  }

  function todayISO_() {
    if (typeof todayISO === 'function') return todayISO();
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function lowStockItems() {
    return (state.items || []).filter(isLowStock)
      .sort((a, b) => (Number(a.stockM2) || 0) - (Number(b.stockM2) || 0));
  }

  function todayIncomings() {
    const t = todayISO_();
    return (state.incomings || []).filter(r => !r.archived && String(r.date) === t);
  }

  function unsignedOpen() {
    return activeOutWaybills().filter(w => {
      const hasSig = w.signatures && (w.signatures.customer || w.signatures.warehouse);
      const trips = w.trips || [];
      const tripSig = trips.some(tr => tr.sig);
      return totalsOf(w).remain > 0 && !hasSig && !tripSig;
    });
  }

  /* ---------- ۱) صف کار امروز ---------- */
  function renderTodayQueue() {
    const box = $('todayQueue');
    if (!box) return;
    const loads = pendingLoads();
    const lows = lowStockItems();
    const ins = todayIncomings();
    const openWb = activeOutWaybills();
    const unsigned = unsignedOpen();

    const listHtml = (arr, emptyMsg, rowFn) => {
      if (!arr.length) return '<div class="empty" style="padding:8px;font-size:12px">' + emptyMsg + '</div>';
      return '<div class="tq-list">' + arr.slice(0, 8).map(rowFn).join('') +
        (arr.length > 8 ? '<div class="meta" style="padding:6px 0;color:#64748b">و ' + (arr.length - 8) + ' مورد دیگر…</div>' : '') +
        '</div>';
    };

    box.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
      '<h3 style="margin:0">📋 کار امروز</h3>' +
      '<button type="button" class="btn btn-outline btn-sm" onclick="renderTodayQueue()">بروزرسانی</button>' +
      '</div>' +
      '<p style="font-size:12px;color:var(--muted);margin:6px 0 0">خلاصه اقدام‌های باز انبار — برای شروع روز</p>' +
      '<div class="tq-grid">' +
      '<div class="tq-card ' + (loads.length ? 'warn' : 'ok') + '" onclick="switchTab(\'loading\')">' +
      '<div class="n">' + loads.length + '</div><div class="l">مانده بارگیری</div></div>' +
      '<div class="tq-card" onclick="switchTab(\'waybills\')">' +
      '<div class="n">' + openWb.length + '</div><div class="l">حواله فعال</div></div>' +
      '<div class="tq-card ' + (lows.length ? 'danger' : 'ok') + '" onclick="showLowStockFilter()">' +
      '<div class="n">' + lows.length + '</div><div class="l">کمبود موجودی</div></div>' +
      '<div class="tq-card" onclick="switchTab(\'inventory\')">' +
      '<div class="n">' + ins.length + '</div><div class="l">ورودی امروز</div></div>' +
      '</div>' +
      (loads.length ? (
        '<div style="margin-top:12px;font-weight:700;font-size:13px;color:#101012">اولویت بارگیری</div>' +
        listHtml(loads, '', wb => {
          const t = totalsOf(wb);
          const pct = t.totalCartons ? Math.round(t.totalLoaded / t.totalCartons * 100) : 0;
          return '<div class="tq-item">' +
            '<div><b>#' + esc(wb.no) + '</b> — ' + esc(wb.customer || '') +
            '<div class="meta">' + (typeof faDate === 'function' ? faDate(wb.date) : wb.date) +
            ' · مانده ' + t.remain + ' کارتن از ' + t.totalCartons + ' (' + pct + '%)</div></div>' +
            '<button class="btn btn-primary btn-sm" type="button" onclick="event.stopPropagation();switchTab(\'loading\');setTimeout(function(){ if(window.openLoadModal) openLoadModal(\'' + wb.id + '\'); else if(window.openTripModal) openTripModal(\'' + wb.id + '\'); }, 50)">بارگیری</button>' +
            '</div>';
        })
      ) : '<div style="margin-top:10px;font-size:13px;color:#15803d">✓ حواله مانده‌داری برای بارگیری نیست</div>') +
      (lows.length ? (
        '<div style="margin-top:12px;font-weight:700;font-size:13px;color:#b91c1c">کمبود موجودی</div>' +
        listHtml(lows, '', it => {
          const min = minFor(it);
          return '<div class="tq-item">' +
            '<div><b>' + esc(it.name) + '</b> <span class="meta">' + esc(it.code) + ' · ' + esc(it.size) + '</span>' +
            '<div class="meta">موجود ' + (typeof faNum === 'function' ? faNum(it.stockM2) : it.stockM2) +
            ' متر — حداقل ' + min + '</div></div>' +
            '<button class="btn btn-outline btn-sm" type="button" onclick="event.stopPropagation();goItem && goItem(\'' + esc(it.code) + '\')">برو</button>' +
            '</div>';
        })
      ) : '') +
      (unsigned.length ? (
        '<div style="margin-top:12px;font-size:12px;color:#b45309">⚠ ' + unsigned.length + ' حواله باز بدون امضا</div>'
      ) : '');
  }
  window.renderTodayQueue = renderTodayQueue;

  function mountTodayQueue() {
    const tab = $('tab-inventory');
    if (!tab || $('todayQueue')) return;
    const card = document.createElement('div');
    card.className = 'card today-queue';
    card.id = 'todayQueue';
    // insert near top of inventory tab (after season banner if any)
    const season = $('seasonBanner');
    if (season && season.parentNode === tab) tab.insertBefore(card, season.nextSibling);
    else tab.insertBefore(card, tab.firstChild);
    renderTodayQueue();
  }

  /* ---------- ۲) هشدار موجودی کم ---------- */
  let lowOnly = false;
  window.showLowStockFilter = function () {
    lowOnly = true;
    switchTab('inventory');
    const chip = $('lowStockChip');
    if (chip) {
      document.querySelectorAll('#brandFilters .chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
    }
    setTimeout(() => {
      if (typeof renderInventory === 'function') renderInventory();
      highlightLowStockRows();
    }, 80);
  };

  function ensureLowStockChip() {
    const bf = $('brandFilters');
    if (!bf || $('lowStockChip')) return;
    const chip = document.createElement('button');
    chip.id = 'lowStockChip';
    chip.className = 'chip danger';
    chip.type = 'button';
    chip.textContent = 'کمبودها';
    chip.onclick = function () {
      lowOnly = !lowOnly;
      document.querySelectorAll('#brandFilters .chip').forEach(c => c.classList.remove('active'));
      if (lowOnly) chip.classList.add('active');
      else {
        const all = bf.querySelector('.chip');
        if (all) all.classList.add('active');
        bf.dataset.active = '';
      }
      if (typeof renderInventory === 'function') renderInventory();
      setTimeout(highlightLowStockRows, 30);
    };
    bf.appendChild(chip);
  }

  function highlightLowStockRows() {
    const tbody = $('invBody');
    if (!tbody) return;
    const items = state.items || [];
    tbody.querySelectorAll('tr').forEach(tr => {
      const codeCell = tr.querySelector('td');
      if (!codeCell) return;
      const code = (codeCell.textContent || '').trim();
      const it = items.find(i => String(i.code) === code);
      if (it && isLowStock(it)) tr.classList.add('low-stock');
      else tr.classList.remove('low-stock');
    });
    if (lowOnly) {
      tbody.querySelectorAll('tr').forEach(tr => {
        if (!tr.classList.contains('low-stock') && !tr.querySelector('.empty')) tr.style.display = 'none';
        else tr.style.display = '';
      });
    } else {
      tbody.querySelectorAll('tr').forEach(tr => { tr.style.display = ''; });
    }
  }

  // wrap renderInventory
  function wrapInventory() {
    const orig = window.renderInventory;
    if (typeof orig !== 'function' || orig.__lowWrapped) return;
    window.renderInventory = function () {
      const r = orig.apply(this, arguments);
      try {
        ensureLowStockChip();
        highlightLowStockRows();
        // badge on stats
        const lows = lowStockItems().length;
        const stats = $('invStats');
        if (stats && lows && !stats.querySelector('.low-stat')) {
          stats.insertAdjacentHTML('beforeend',
            '<div class="stat low-stat" style="cursor:pointer" onclick="showLowStockFilter()"><div class="val" style="color:#b91c1c">' + lows + '</div><div class="lbl">کمبود</div></div>');
        }
      } catch (e) {}
      return r;
    };
    window.renderInventory.__lowWrapped = true;
  }

  /* ---------- ۳) پیشنهاد مشتری ---------- */
  function customerIndex() {
    const map = {};
    (state.waybills || []).forEach(w => {
      const name = String(w.customer || '').trim();
      if (!name) return;
      if (!map[name]) map[name] = { name, city: w.city || '', colleague: w.colleague || '', count: 0, last: w.date || '', lastId: w.id };
      map[name].count++;
      if (String(w.date || '') >= String(map[name].last || '')) {
        map[name].last = w.date;
        map[name].lastId = w.id;
        map[name].city = w.city || map[name].city;
        map[name].colleague = w.colleague || map[name].colleague;
      }
    });
    return Object.values(map).sort((a, b) => b.count - a.count);
  }

  function mountCustomerSuggest() {
    const input = $('wbCustomer');
    if (!input || input.dataset.suggestBound) return;
    input.dataset.suggestBound = '1';
    const wrap = input.parentElement;
    if (wrap) wrap.style.position = 'relative';
    let box = document.createElement('div');
    box.className = 'cust-suggest';
    box.id = 'custSuggestBox';
    box.style.display = 'none';
    (wrap || input.parentElement).appendChild(box);

    const renderSug = () => {
      const q = (input.value || '').trim().toLowerCase();
      const all = customerIndex();
      const list = (q ? all.filter(c => c.name.toLowerCase().includes(q)) : all).slice(0, 8);
      if (!list.length) { box.style.display = 'none'; return; }
      box.style.display = 'block';
      box.innerHTML = list.map(c =>
        '<div data-name="' + esc(c.name) + '" data-city="' + esc(c.city || '') + '" data-col="' + esc(c.colleague || '') + '" data-last="' + esc(c.lastId || '') + '">' +
        '<b>' + esc(c.name) + '</b>' +
        '<div style="font-size:11px;color:#64748b">' + (c.city ? esc(c.city) + ' · ' : '') +
        c.count + ' حواله' + (c.colleague ? ' · ' + esc(c.colleague) : '') + '</div></div>'
      ).join('');
    };

    input.addEventListener('input', renderSug);
    input.addEventListener('focus', renderSug);
    box.addEventListener('click', e => {
      const row = e.target.closest('div[data-name]');
      if (!row) return;
      input.value = row.dataset.name || '';
      const city = $('wbCity'); if (city && row.dataset.city) city.value = row.dataset.city;
      const col = $('wbColleague'); if (col && row.dataset.col) col.value = row.dataset.col;
      box.style.display = 'none';
      // optional: offer duplicate last waybill
      if (row.dataset.last && typeof duplicateWaybill === 'function') {
        const lastId = row.dataset.last;
        setTimeout(() => {
          if (confirm('آخرین حواله این مشتری کپی شود؟ (کالاها با تاریخ امروز)')) {
            try { duplicateWaybill(lastId); } catch (err) {}
          }
        }, 100);
      }
    });
    document.addEventListener('click', e => {
      if (!box.contains(e.target) && e.target !== input) box.style.display = 'none';
    });
  }

  /* ---------- ۵) قفل عملیات حساس ---------- */
  function getPin() {
    return localStorage.getItem('amin_ops_pin') || '';
  }
  function setPin(pin) {
    if (!pin) localStorage.removeItem('amin_ops_pin');
    else localStorage.setItem('amin_ops_pin', String(pin));
  }

  window.askOpsPin = function (title, onOk) {
    const pin = getPin();
    if (!pin) { onOk(); return; } // no pin configured → free
    const ov = document.createElement('div');
    ov.className = 'pin-overlay';
    ov.innerHTML = '<div class="pin-box">' +
      '<div style="font-weight:700;color:#101012;margin-bottom:8px">' + (title || 'تأیید عملیات') + '</div>' +
      '<p style="font-size:13px;color:#64748b;margin:0 0 10px">برای ادامه، رمز کوتاه انبار را وارد کنید.</p>' +
      '<input id="opsPinInput" type="password" inputmode="numeric" maxlength="8" placeholder="رمز" style="width:100%;padding:12px;font-size:18px;letter-spacing:4px;text-align:center" />' +
      '<div style="display:flex;gap:8px;margin-top:12px">' +
      '<button class="btn btn-primary" style="flex:1" id="opsPinOk">تأیید</button>' +
      '<button class="btn btn-outline" style="flex:1" id="opsPinCancel">انصراف</button></div></div>';
    document.body.appendChild(ov);
    const input = ov.querySelector('#opsPinInput');
    setTimeout(() => input.focus(), 50);
    const done = ok => { ov.remove(); if (ok) onOk(); };
    ov.querySelector('#opsPinCancel').onclick = () => done(false);
    ov.querySelector('#opsPinOk').onclick = () => {
      if (input.value === pin) done(true);
      else { toast('رمز اشتباه است'); input.value = ''; input.focus(); }
    };
    input.addEventListener('keydown', e => { if (e.key === 'Enter') ov.querySelector('#opsPinOk').click(); });
    ov.addEventListener('click', e => { if (e.target === ov) done(false); });
  };

  function guard(fnName) {
    const orig = window[fnName];
    if (typeof orig !== 'function' || orig.__pinGuarded) return;
    window[fnName] = function () {
      const args = arguments;
      const self = this;
      askOpsPin('تأیید: ' + fnName, function () { orig.apply(self, args); });
    };
    window[fnName].__pinGuarded = true;
  }

  function mountPinSettings() {
    const tab = $('tab-settings');
    if (!tab || $('opsPinCard')) return;
    const card = document.createElement('div');
    card.className = 'card';
    card.id = 'opsPinCard';
    const has = !!getPin();
    card.innerHTML =
      '<h3>قفل عملیات حساس</h3>' +
      '<p style="font-size:12px;color:var(--muted);margin:0 0 8px">حذف حواله/کالا و ارسال به سرور با رمز کوتاه محلی محافظت می‌شود. رمز فقط روی همین گوشی است.</p>' +
      '<div style="font-size:13px;margin-bottom:8px">وضعیت: <b id="opsPinStatus">' + (has ? 'فعال' : 'خاموش') + '</b></div>' +
      '<div class="row"><input id="opsPinNew" type="password" inputmode="numeric" maxlength="8" placeholder="رمز جدید (۴ تا ۸ رقم)" /></div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">' +
      '<button class="btn btn-primary btn-sm" type="button" onclick="saveOpsPin()">ذخیره رمز</button>' +
      '<button class="btn btn-outline btn-sm" type="button" onclick="clearOpsPin()">خاموش کردن</button></div>';
    tab.appendChild(card);
  }

  window.saveOpsPin = function () {
    const v = ($('opsPinNew') && $('opsPinNew').value || '').trim();
    if (!/^\d{4,8}$/.test(v)) { toast('رمز باید ۴ تا ۸ رقم باشد'); return; }
    setPin(v);
    if ($('opsPinNew')) $('opsPinNew').value = '';
    const st = $('opsPinStatus'); if (st) st.textContent = 'فعال';
    toast('قفل عملیات فعال شد');
  };
  window.clearOpsPin = function () {
    if (!confirm('قفل عملیات خاموش شود؟')) return;
    setPin('');
    const st = $('opsPinStatus'); if (st) st.textContent = 'خاموش';
    toast('قفل خاموش شد');
  };

  function applyGuards() {
    ['deleteWaybill', 'deleteItem', 'deleteIncoming', 'removeWaybillCompletely', 'cloudPush'].forEach(guard);
  }

  /* ---------- wire renderAll / switchTab ---------- */
  function wrapAll() {
    const orig = window.renderAll;
    if (typeof orig === 'function' && !orig.__tqWrapped) {
      window.renderAll = function () {
        const r = orig.apply(this, arguments);
        try { renderTodayQueue(); highlightLowStockRows(); } catch (e) {}
        return r;
      };
      window.renderAll.__tqWrapped = true;
    }
    const st = window.switchTab;
    if (typeof st === 'function' && !st.__tqWrapped) {
      window.switchTab = function (tab) {
        const r = st.apply(this, arguments);
        try {
          if (tab === 'inventory') renderTodayQueue();
          if (tab === 'newwaybill') mountCustomerSuggest();
          if (tab === 'settings') mountPinSettings();
        } catch (e) {}
        return r;
      };
      window.switchTab.__tqWrapped = true;
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    mountTodayQueue();
    wrapInventory();
    wrapAll();
    mountCustomerSuggest();
    mountPinSettings();
    applyGuards();
    setTimeout(() => {
      try {
        renderTodayQueue();
        if (typeof renderInventory === 'function') renderInventory();
        highlightLowStockRows();
      } catch (e) {}
    }, 300);
  });
})();

/* --- addon: UI polish icons on cards --- */
(function () {
  const TITLE_ICON = {
    'کار امروز': '📋',
    'راهنمای جایگاه': '🧭',
    'نقشه جایگاه': '🗺️',
    'ورود فایل': '📥',
    'حواله ورودی': '📦',
    'افزودن کالای دستی': '➕',
    'موجودی': '📊',
    'حواله خروجی': '📝',
    'حواله جدید': '📝',
    'بارگیری': '🚚',
    'نمایش': '🎨',
    'لینک عمومی': '🔗',
    'قفل عملیات': '🔐',
    'اتصال آنلاین': '☁️',
    'تنظیمات': '⚙️',
    'پشتیبان': '💾',
    'حداقل موجودی': '⚠️',
    'دفترچه': '📒',
    'راننده': '🚛'
  };

  function decorateCardTitles(root) {
    (root || document).querySelectorAll('.card > h3').forEach(h => {
      if (h.dataset.iconized) return;
      const text = (h.textContent || '').trim();
      for (const [key, icon] of Object.entries(TITLE_ICON)) {
        if (text.includes(key)) {
          // remove leading emoji if already present
          const clean = text.replace(/^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\s]+/u, '');
          h.textContent = icon + ' ' + clean;
          h.dataset.iconized = '1';
          break;
        }
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    decorateCardTitles();
    // observe dynamic cards
    const main = document.getElementById('main') || document.body;
    new MutationObserver(() => decorateCardTitles(main)).observe(main, { childList: true, subtree: true });
  });
})();

/* --- addon: settings declutter + accordion + search --- */
(function () {
  const $ = id => document.getElementById(id);

  const SECTION_ORDER = [
    'opsPinCard',
    'sharePublicCard',
    'letterCard',
    // then by title keywords
  ];

  const TITLE_MAP = [
    { test: /قفل عملیات/, title: '🔐 قفل و امنیت', note: 'رمز کوتاه برای حذف و ارسال به سرور' },
    { test: /لینک عمومی/, title: '🔗 لینک عمومی موجودی', note: 'اشتراک فقط‌خواندنی با مهلت' },
    { test: /نمایش/, title: '🎨 ظاهر برنامه', note: 'حالت شب و اندازه لمس' },
    { test: /لحن/, title: '💬 لحن پیام‌ها', note: 'دوستانه یا رسمی' },
    { test: /پیام‌ها و صدا/, title: '🔊 پیام و صدا', note: 'متن و صدای رویدادها' },
    { test: /سربرگ و لوگو/, title: '🖼️ سربرگ و لوگو', note: 'رنگ، لوگو و متن چاپ' },
    { test: /بازبینی اطلاعات/, title: '✅ بازبینی پس از بازیابی', note: 'چک‌لیست سلامت داده' },
    { test: /پشتیبان و داده/, title: '💾 پشتیبان و داده', note: 'دانلود، بازیابی، پاک‌سازی' },
    { test: /تنظیمات انبار/, title: '🏭 مشخصات انبار و چاپ', note: 'مسئول، آدرس، امضا، فونت، حداقل موجودی' },
    { test: /پشتیبان|وضعیت/, title: 'ℹ️ وضعیت پشتیبان', note: '' }
  ];

  function ensureSearch() {
    const tab = $('tab-settings');
    if (!tab || $('settingsSearchWrap')) return;
    const wrap = document.createElement('div');
    wrap.id = 'settingsSearchWrap';
    wrap.className = 'settings-search';
    wrap.innerHTML =
      '<div class="settings-hint">برای خلوت ماندن صفحه، هر بخش جمع است. روی عنوان بزن تا باز شود. با جستجو سریع‌تر پیدا می‌کنی.</div>' +
      '<input id="settingsSearch" type="search" placeholder="جستجو در تنظیمات: مثلاً فونت، امضا، پشتیبان…" autocomplete="off" />';
    tab.insertBefore(wrap, tab.firstChild);
    $('settingsSearch').addEventListener('input', filterSettings);
  }

  function renameAndNote(card) {
    const h = card.querySelector(':scope > h3, :scope > .foldHead');
    if (!h) return;
    const raw = (h.textContent || '').replace(/[＋−▾▲▼]/g, '').trim();
    for (const m of TITLE_MAP) {
      if (m.test.test(raw)) {
        h.textContent = m.title;
        h.classList.add('foldHead');
        if (m.note && !card.querySelector('.settings-group-note')) {
          const n = document.createElement('div');
          n.className = 'settings-group-note';
          n.textContent = m.note;
          // insert after head when open - keep as second child
          if (h.nextSibling) card.insertBefore(n, h.nextSibling);
          else card.appendChild(n);
        }
        break;
      }
    }
  }

  function makeAccordion(card) {
    if (card.dataset.accBound) return;
    card.dataset.accBound = '1';
    card.classList.add('fold');
    let h = card.querySelector(':scope > h3');
    if (!h) {
      // cards without h3 (backup status)
      h = document.createElement('h3');
      h.textContent = 'ℹ️ وضعیت پشتیبان';
      card.insertBefore(h, card.firstChild);
    }
    (window.bindFoldHead || (() => {}))(card, h);
  }

  function filterSettings() {
    const q = (($('settingsSearch') && $('settingsSearch').value) || '').trim().toLowerCase();
    const tab = $('tab-settings');
    if (!tab) return;
    tab.querySelectorAll(':scope > .card').forEach(card => {
      if (card.id === 'settingsSearchWrap') return;
      const text = (card.textContent || '').toLowerCase();
      const show = !q || text.includes(q);
      card.classList.toggle('settings-hidden', !show);
      if (q && show) card.classList.add('open');
      if (!q) {
        // keep closed when clearing search unless user opened
      }
    });
  }

  function tidySettings() {
    const tab = $('tab-settings');
    if (!tab) return;
    ensureSearch();
    // fold / accordion all cards
    tab.querySelectorAll(':scope > .card').forEach(card => {
      makeAccordion(card);
      renameAndNote(card);
      // start collapsed
      card.classList.remove('open');
    });
    // open first useful section lightly: appearance if exists
    const prefer = [...tab.querySelectorAll(':scope > .card')].find(c => /ظاهر|نمایش/.test(c.textContent || ''));
    if (prefer) prefer.classList.add('open');
  }

  // override older foldSettings behavior when settings tab opens
  const prev = window.switchTab;
  if (typeof prev === 'function') {
    window.switchTab = function (tab) {
      const r = prev.apply(this, arguments);
      if (tab === 'settings') setTimeout(tidySettings, 30);
      return r;
    };
  }

  document.addEventListener('DOMContentLoaded', () => {
    setTimeout(tidySettings, 200);
    // also when settings nav clicked
    document.querySelectorAll('.nav-btn[data-tab="settings"]').forEach(b => {
      b.addEventListener('click', () => setTimeout(tidySettings, 50));
    });
  });
})();



/* --- addon: brand splash + status strip + daily score (big & bold) --- */
(function () {
  const $ = id => document.getElementById(id);
  const brandName = () => {
    const t = document.title || '';
    if (/امین/.test(t)) return { name: 'انبار امین', sub: 'کاشی امین میبد', deep: '#152238', mid: '#201d1b' };
    return { name: 'انبار ستاره', sub: 'کاشی ستاره یزد', deep: '#4a1810', mid: '#9b3a2c' };
  };

  function todayISO_() {
    if (typeof todayISO === 'function') return todayISO();
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
  }

  function countsToday() {
    const t = todayISO_();
    const wbs = (state.waybills || []).filter(w => !w.archived && w.kind !== 'return');
    const todayOut = wbs.filter(w => String(w.date) === t);
    let loadedCartons = 0, closed = 0, openLoad = 0;
    wbs.forEach(w => {
      const items = w.items || [];
      const total = items.reduce((s,l)=>s+(Number(l.cartons)||0),0);
      const loaded = items.reduce((s,l)=>s+(Number(l.loaded)||0),0);
      if (String(w.date) === t) loadedCartons += loaded;
      if (total > 0 && loaded >= total) closed++;
      else if (total > loaded) openLoad++;
    });
    const todayIn = (state.incomings || []).filter(r => !r.archived && String(r.date) === t).length;
    const lows = (typeof lowStockItems === 'function') ? lowStockItems().length : 0;
    // fallback low count
    let lowN = lows;
    if (!lowN && state.settings && state.settings.minStock) {
      lowN = (state.items || []).filter(i => {
        const min = Number((state.settings.minStock || {})[i.size]) || 0;
        return min > 0 && (Number(i.stockM2)||0) < min;
      }).length;
    }
    return { todayOut: todayOut.length, loadedCartons, closed, openLoad, todayIn, lowN };
  }

  /* ----- Splash ----- */
  function mountSplash() {
    if ($('brandSplash') || sessionStorage.getItem('brandSplashShown') === '1') return;
    const b = brandName();
    document.documentElement.style.setProperty('--brand-deep', b.deep);
    document.documentElement.style.setProperty('--brand-mid', b.mid);
    const logo = 'amin-emblem-512.png';
    const el = document.createElement('div');
    el.id = 'brandSplash';
    el.className = 'brand-splash';
    el.innerHTML =
      '<div class="bs-logo"><img alt="ارم امین" src="' + (logo || '') + '"></div>' +
      '<div class="bs-title">' + b.name + '</div>' +
      '<div class="bs-sub">' + b.sub + '</div>' +
      '<div class="bs-line"></div>' +
      '<div class="bs-hint">آماده برای کار امروز</div>';
    document.body.appendChild(el);
    setTimeout(() => {
      el.classList.add('hide');
      sessionStorage.setItem('brandSplashShown', '1');
      setTimeout(() => el.remove(), 600);
    }, 2200);
  }

  /* ----- Status strip ----- */
  function renderStatusStrip() {
    let el = $('statusStrip');
    const host = $('tab-inventory') || $('main');
    if (!host) return;
    if (!el) {
      el = document.createElement('div');
      el.id = 'statusStrip';
      el.className = 'status-strip idle';
      const tq = $('todayQueue');
      if (tq && tq.parentNode === host) host.insertBefore(el, tq);
      else host.insertBefore(el, host.firstChild);
    }
    const c = countsToday();
    let mode = 'ok', icon = '✓', main = 'انبار مرتب است', sub = 'ماندهٔ بارگیری باز نداری';
    if (c.lowN > 0) {
      mode = 'danger'; icon = '!';
      main = c.lowN + ' کالا زیر حداقل موجودی';
      sub = (c.openLoad ? c.openLoad + ' حواله مانده بارگیری · ' : '') + 'امروز ' + c.loadedCartons + ' کارتن بارگیری شد';
    } else if (c.openLoad > 0) {
      mode = 'warn'; icon = '⏳';
      main = c.openLoad + ' حواله منتظر بارگیری';
      sub = 'امروز ' + c.loadedCartons + ' کارتن بارگیری · ' + c.todayIn + ' ورودی';
    } else {
      mode = 'ok'; icon = '✓';
      main = 'وضعیت خوب';
      sub = 'امروز ' + c.todayOut + ' حواله · ' + c.loadedCartons + ' کارتن · ' + c.todayIn + ' ورودی';
    }
    el.className = 'status-strip ' + mode;
    el.innerHTML = '<div><div class="ss-main">' + main + '</div><div class="ss-sub">' + sub + '</div></div><div class="ss-badge">' + icon + '</div>';
    el.onclick = () => { if (typeof switchTab === 'function') switchTab(c.openLoad ? 'loading' : 'inventory'); };
  }

  /* ----- Daily score (big) ----- */
  function renderDailyScore() {
    let box = $('dailyScoreCard');
    const host = $('tab-inventory');
    if (!host) return;
    if (!box) {
      box = document.createElement('div');
      box.id = 'dailyScoreCard';
      box.className = 'card daily-score';
      const strip = $('statusStrip');
      if (strip && strip.parentNode === host) host.insertBefore(box, strip.nextSibling);
      else host.insertBefore(box, host.firstChild);
    }
    const c = countsToday();
    const messages = [];
    if (c.loadedCartons > 0) messages.push('امروز ' + c.loadedCartons + ' کارتن از انبار خارج شد.');
    if (c.todayIn > 0) messages.push(c.todayIn + ' ورودی ثبت شد.');
    if (c.openLoad === 0 && c.lowN === 0) messages.push('انبار امروز منظم جلو رفته — آفرین.');
    else if (c.openLoad > 0) messages.push(c.openLoad + ' حواله هنوز بارگیری کامل نشده.');
    if (c.lowN > 0) messages.push(c.lowN + ' قلم نزدیک اتمام است؛ برای سفارش از کارخانه چک کن.');
    if (!messages.length) messages.push('هنوز حرکت امروز ثبت نشده. اولین حواله یا ورودی را بزن تا امتیاز بالا برود.');

    const fa = (n) => (typeof faNum === 'function' ? faNum(n, 0) : String(n));
    box.innerHTML =
      '<h3>⭐ کار امروز انبار</h3>' +
      '<div class="ds-grid">' +
      '<div class="ds-cell"><div class="v">' + fa(c.loadedCartons) + '</div><div class="l">کارتن بارگیری</div></div>' +
      '<div class="ds-cell"><div class="v">' + fa(c.todayOut) + '</div><div class="l">حواله امروز</div></div>' +
      '<div class="ds-cell"><div class="v">' + fa(c.todayIn) + '</div><div class="l">ورودی امروز</div></div>' +
      '</div>' +
      '<div class="ds-msg">' + messages[0] + (messages[1] ? '<br>' + messages[1] : '') + '</div>';
  }

  function refreshBrandUX() {
    try { renderStatusStrip(); renderDailyScore(); } catch (e) {}
  }

  // hook renderAll
  function wrap() {
    const o = window.renderAll;
    if (typeof o === 'function' && !o.__brandUx) {
      window.renderAll = function () {
        const r = o.apply(this, arguments);
        refreshBrandUX();
        return r;
      };
      window.renderAll.__brandUx = true;
    }
    const st = window.switchTab;
    if (typeof st === 'function' && !st.__brandUx) {
      window.switchTab = function (tab) {
        const r = st.apply(this, arguments);
        if (tab === 'inventory') setTimeout(refreshBrandUX, 40);
        return r;
      };
      window.switchTab.__brandUx = true;
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const b = brandName();
    document.documentElement.style.setProperty('--brand-deep', b.deep);
    document.documentElement.style.setProperty('--brand-mid', b.mid);
    mountSplash();
    wrap();
    setTimeout(refreshBrandUX, 350);
  });
})();



/* --- addon: management dashboard --- */
(function () {
  const $ = id => document.getElementById(id);
  const esc = (s) => {
    if (typeof window.esc === 'function') return window.esc(s);
    return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  };
  const fa0 = (n) => (typeof faNum === 'function' ? faNum(n, 0) : String(Math.round(Number(n)||0)));
  const fa2 = (n) => (typeof faNum === 'function' ? faNum(n, 2) : String(Number(n)||0));
  const brandTitle = () => (/امین/.test(document.title || '') ? 'داشبورد مدیریت امین' : 'داشبورد مدیریت ستاره');

  function todayISO_() {
    if (typeof todayISO === 'function') return todayISO();
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
  }
  function monthPrefix() {
    const t = todayISO_();
    return t.slice(0, 7); // YYYY-MM
  }

  function waybillTotals(wb) {
    if (typeof getWaybillTotals === 'function') return getWaybillTotals(wb);
    const items = wb.items || [];
    const totalCartons = items.reduce((s,l)=>s+(Number(l.cartons)||0),0);
    const totalLoaded = items.reduce((s,l)=>s+(Number(l.loaded)||0),0);
    return { totalCartons, totalLoaded, remain: totalCartons - totalLoaded };
  }

  function metrics() {
    const items = state.items || [];
    const wbs = (state.waybills || []).filter(w => w.kind !== 'return' && !w.archived);
    const t = todayISO_();
    const mp = monthPrefix();
    const totalM2 = items.reduce((s,i)=>s+(Number(i.stockM2)||0),0);
    const skus = items.length;
    const openLoad = wbs.filter(w => waybillTotals(w).remain > 0);
    const todayOut = wbs.filter(w => String(w.date) === t);
    const monthOut = wbs.filter(w => String(w.date || '').startsWith(mp));
    const todayIn = (state.incomings || []).filter(r => !r.archived && String(r.date) === t);
    const monthIn = (state.incomings || []).filter(r => !r.archived && String(r.date || '').startsWith(mp));
    let low = [];
    const ms = (state.settings && state.settings.minStock) || {};
    items.forEach(i => {
      const min = Number(ms[i.size]) || 0;
      if (min > 0 && (Number(i.stockM2)||0) < min) low.push(i);
    });
    low.sort((a,b)=>(Number(a.stockM2)||0)-(Number(b.stockM2)||0));
    // top customers this month
    const cust = {};
    monthOut.forEach(w => {
      const n = String(w.customer || '').trim() || '—';
      if (!cust[n]) cust[n] = { name: n, n: 0, cartons: 0 };
      cust[n].n++;
      cust[n].cartons += waybillTotals(w).totalCartons;
    });
    const topCust = Object.values(cust).sort((a,b)=>b.cartons-a.cartons).slice(0,5);
    // top sizes by stock
    const bySize = {};
    items.forEach(i => {
      const s = i.size || '—';
      bySize[s] = (bySize[s] || 0) + (Number(i.stockM2)||0);
    });
    const sizeRows = Object.entries(bySize).sort((a,b)=>b[1]-a[1]).slice(0,6);
    const maxSize = sizeRows.length ? sizeRows[0][1] : 1;
    // recent waybills
    const recent = wbs.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,6);
    let loadedToday = 0;
    todayOut.forEach(w => { loadedToday += waybillTotals(w).totalLoaded; });
    return {
      totalM2, skus, openLoad, todayOut, monthOut, todayIn, monthIn, low, topCust, sizeRows, maxSize, recent, loadedToday
    };
  }

  function renderDashboard() {
    const box = $('dashboardRoot');
    if (!box) return;
    const m = metrics();
    const dateLabel = (typeof faDate === 'function') ? faDate(todayISO_()) : todayISO_();

    const sizeBars = m.sizeRows.length ? m.sizeRows.map(([s,v]) => {
      const pct = Math.max(4, Math.round((v / (m.maxSize || 1)) * 100));
      return '<div class="dash-bar-row"><div>' + esc(s) + '</div><div class="dash-bar-track"><div class="dash-bar-fill" style="width:' + pct + '%"></div></div><div style="text-align:left;font-weight:800">' + fa0(v) + '</div></div>';
    }).join('') : '<div class="empty">هنوز موجودی ثبت نشده</div>';

    const lowHtml = m.low.length ? m.low.slice(0,6).map(i => {
      const min = Number(((state.settings||{}).minStock||{})[i.size])||0;
      return '<div class="dash-list-item"><div><b>' + esc(i.name) + '</b><div class="meta">' + esc(i.code) + ' · ' + esc(i.size) + '</div></div><span class="dash-pill hot">' + fa2(i.stockM2) + ' / ' + min + '</span></div>';
    }).join('') : '<div class="empty" style="padding:8px">کمبودی با حداقل تعریف‌شده نیست</div>';

    const custHtml = m.topCust.length ? m.topCust.map((c, idx) =>
      '<div class="dash-list-item"><div><b>' + (idx+1) + '. ' + esc(c.name) + '</b><div class="meta">' + c.n + ' حواله این ماه</div></div><span class="dash-pill">' + fa0(c.cartons) + ' کارتن</span></div>'
    ).join('') : '<div class="empty" style="padding:8px">این ماه هنوز خروجی ثبت نشده</div>';

    const recentHtml = m.recent.length ? m.recent.map(w => {
      const t = waybillTotals(w);
      const st = t.remain <= 0 ? '<span class="dash-pill cool">کامل</span>' : t.totalLoaded > 0 ? '<span class="dash-pill warm">ناقص</span>' : '<span class="dash-pill">باز</span>';
      return '<div class="dash-list-item" style="cursor:pointer" onclick="switchTab(\'waybills\')"><div><b>#' + esc(w.no) + '</b> — ' + esc(w.customer||'') + '<div class="meta">' + (typeof faDate==='function'?faDate(w.date):w.date) + ' · مانده ' + t.remain + '</div></div>' + st + '</div>';
    }).join('') : '<div class="empty" style="padding:8px">حواله‌ای نیست</div>';

    box.innerHTML =
      '<div class="dash-wrap">' +
      '<div class="dash-hero"><h2>' + brandTitle() + '</h2><p>' + dateLabel + ' · نمای کلی موجودی، حواله و هشدارها</p></div>' +
      '<div class="dash-kpis">' +
      '<div class="dash-kpi"><div class="k">موجودی کل</div><div class="v">' + fa0(m.totalM2) + '</div><div class="s">متر مربع · ' + fa0(m.skus) + ' کالا</div></div>' +
      '<div class="dash-kpi ' + (m.openLoad.length ? 'warn' : 'ok') + '"><div class="k">مانده بارگیری</div><div class="v">' + fa0(m.openLoad.length) + '</div><div class="s">حواله باز</div></div>' +
      '<div class="dash-kpi ' + (m.low.length ? 'danger' : 'ok') + '"><div class="k">کمبود موجودی</div><div class="v">' + fa0(m.low.length) + '</div><div class="s">زیر حداقل</div></div>' +
      '<div class="dash-kpi"><div class="k">خروجی ماه</div><div class="v">' + fa0(m.monthOut.length) + '</div><div class="s">امروز ' + fa0(m.todayOut.length) + ' · ورودی ماه ' + fa0(m.monthIn.length) + '</div></div>' +
      '</div>' +
      '<div class="dash-actions">' +
      '<button type="button" class="btn btn-primary" onclick="switchTab(\'loading\')">🚚 بارگیری‌ها</button>' +
      '<button type="button" class="btn btn-outline" onclick="switchTab(\'waybills\')">📋 حواله‌ها</button>' +
      '<button type="button" class="btn btn-outline" onclick="switchTab(\'inventory\')">📦 موجودی</button>' +
      '<button type="button" class="btn btn-outline" onclick="switchTab(\'newwaybill\')">➕ حواله جدید</button>' +
      '</div>' +
      '<div style="height:12px"></div>' +
      '<div class="dash-section"><h3>📊 ترکیب موجودی بر اساس سایز</h3><div class="dash-bars">' + sizeBars + '</div></div>' +
      '<div class="dash-section"><h3>⚠️ کمبودها <span class="more" onclick="showLowStockFilter && showLowStockFilter()">مشاهده</span></h3>' + lowHtml + '</div>' +
      '<div class="dash-section"><h3>👥 مشتریان پرتکرار این ماه</h3>' + custHtml + '</div>' +
      '<div class="dash-section"><h3>🕒 آخرین حواله‌ها <span class="more" onclick="switchTab(\'waybills\')">همه</span></h3>' + recentHtml + '</div>' +
      '</div>';
  }
  window.renderDashboard = renderDashboard;

  function ensureDashboardTab() {
    // panel
    let panel = $('tab-dashboard');
    if (!panel) {
      const main = $('main');
      if (!main) return;
      panel = document.createElement('div');
      panel.className = 'tab-content';
      panel.id = 'tab-dashboard';
      panel.innerHTML = '<div id="dashboardRoot"></div>';
      main.insertBefore(panel, main.firstChild);
    }
    // nav button - insert as first
    const nav = document.querySelector('.bottom-nav');
    if (nav && !nav.querySelector('[data-tab="dashboard"]')) {
      const btn = document.createElement('button');
      btn.className = 'nav-btn';
      btn.setAttribute('data-tab', 'dashboard');
      btn.setAttribute('onclick', "switchTab('dashboard')");
      btn.innerHTML = '<span class="nav-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="5" rx="1.5"/><rect x="13" y="10" width="8" height="11" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/></svg></span><span class="nav-lbl">مدیریت</span>';
      nav.insertBefore(btn, nav.firstChild);
    }
  }

  const _st = window.switchTab;
  if (typeof _st === 'function' && !_st.__dash) {
    window.switchTab = function (tab) {
      if (tab === 'dashboard') {
        document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
        document.querySelectorAll('.nav-btn').forEach(el => el.classList.remove('active'));
        const p = $('tab-dashboard'); if (p) p.classList.add('active');
        const b = document.querySelector('.nav-btn[data-tab="dashboard"]'); if (b) b.classList.add('active');
        renderDashboard();
        return;
      }
      return _st.apply(this, arguments);
    };
    window.switchTab.__dash = true;
  }

  const _ra = window.renderAll;
  if (typeof _ra === 'function' && !_ra.__dash) {
    window.renderAll = function () {
      const r = _ra.apply(this, arguments);
      try {
        if ($('tab-dashboard') && $('tab-dashboard').classList.contains('active')) renderDashboard();
      } catch (e) {}
      return r;
    };
    window.renderAll.__dash = true;
  }

  document.addEventListener('DOMContentLoaded', () => {
    ensureDashboardTab();
    // optional: open dashboard first for managers after splash
    setTimeout(() => {
      ensureDashboardTab();
      // don't force tab change if user already navigated
    }, 100);
  });
})();



/* --- addon: phonebook cards + cash hero/quick --- */
(function () {
  const $ = id => document.getElementById(id);
  const esc_ = (s) => (typeof esc === 'function' ? esc(s) : String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])));
  const fa0 = n => (typeof faNum === 'function' ? faNum(n, 0) : String(Math.round(Number(n)||0)));

  function tripStatsByDriver() {
    // map phone/name/plate -> { lastDate, tripsMonth, trips }
    const mp = (typeof todayISO === 'function' ? todayISO() : new Date().toISOString().slice(0,10)).slice(0,7);
    const map = {};
    const keyOf = (name, phone, plate) => {
      const p = String(phone || '').replace(/\D/g, '');
      if (p) return 'p:' + p;
      if (plate) return 'pl:' + String(plate).trim();
      return 'n:' + String(name || '').trim();
    };
    (state.waybills || []).forEach(w => {
      (w.trips || []).forEach(tr => {
        const k = keyOf(tr.driver, tr.phone, tr.plate);
        if (k === 'n:') return;
        if (!map[k]) map[k] = { lastDate: '', trips: 0, tripsMonth: 0, name: tr.driver || '', phone: tr.phone || '', plate: tr.plate || '' };
        map[k].trips++;
        if (String(tr.date || w.date || '').startsWith(mp)) map[k].tripsMonth++;
        const dt = String(tr.date || w.date || '');
        if (dt >= map[k].lastDate) map[k].lastDate = dt;
      });
      // also legacy driver fields on waybill
      if (w.driver || w.driverPhone) {
        const k = keyOf(w.driver, w.driverPhone, w.vehicle);
        if (k === 'n:') return;
        if (!map[k]) map[k] = { lastDate: '', trips: 0, tripsMonth: 0, name: w.driver || '', phone: w.driverPhone || '', plate: w.vehicle || '' };
        map[k].trips++;
        if (String(w.date || '').startsWith(mp)) map[k].tripsMonth++;
        if (String(w.date || '') >= map[k].lastDate) map[k].lastDate = String(w.date || '');
      }
    });
    return map;
  }

  function matchStat(d, stats) {
    const p = String(d.phone || '').replace(/\D/g, '');
    if (p && stats['p:' + p]) return stats['p:' + p];
    if (d.plate && stats['pl:' + String(d.plate).trim()]) return stats['pl:' + String(d.plate).trim()];
    if (d.name && stats['n:' + String(d.name).trim()]) return stats['n:' + String(d.name).trim()];
    return null;
  }

  function initial(name) {
    const s = String(name || '').trim();
    return s ? s[0] : '?';
  }

  window.copyDriverCard = async function (id) {
    const d = (state.drivers || []).find(x => x.id === id);
    if (!d) return;
    const text = [d.name, d.phone, d.vt, d.plate, d.city].filter(Boolean).join(' | ');
    try {
      await navigator.clipboard.writeText(text);
      toast('مشخصات کپی شد');
    } catch (e) {
      toast(text);
    }
  };

  // Override renderDriverRegistry with card UI
  const _renderDrv = window.renderDriverRegistry;
  window.renderDriverRegistry = function () {
    const box = $('drvRegBox');
    if (!box) {
      if (typeof _renderDrv === 'function') return _renderDrv();
      return;
    }
    const q = ($('drvQ') ? $('drvQ').value : '').trim().toLowerCase();
    const fc = $('drvCity') ? $('drvCity').value : '';
    const fv = $('drvVt') ? $('drvVt').value : '';
    const listAll = state.drivers || [];
    // city/vt option builders may exist
    const cities = [...new Set(listAll.map(d => d.city).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fa'));
    const VEH = ['وانت بار','نیسان','تک محور','دو محور','تریلی','نیمه‌تریلی'];
    const cityOpts = '<option value="">همه شهرها</option>' + cities.map(c => '<option value="' + esc_(c) + '"' + (fc===c?' selected':'') + '>' + esc_(c) + '</option>').join('');
    const vOpts = '<option value="">همه ماشین‌ها</option>' + VEH.map(v => '<option value="' + v + '"' + (fv===v?' selected':'') + '>' + v + '</option>').join('');

    let list = listAll.filter(d =>
      (!fc || d.city === fc) &&
      (!fv || d.vt === fv) &&
      (!q || [d.name, d.phone, d.plate, d.city, d.vt].join(' ').toLowerCase().includes(q))
    );
    const stats = tripStatsByDriver();
    list = list.map(d => {
      const st = matchStat(d, stats);
      return Object.assign({}, d, { _st: st, _month: st ? st.tripsMonth : 0, _last: st ? st.lastDate : '' });
    }).sort((a,b) => (b._month - a._month) || String(a.name||'').localeCompare(String(b.name||''),'fa'));

    const topIds = new Set(list.filter(d => d._month > 0).slice(0, 3).map(d => d.id));

    box.innerHTML =
      '<div class="row"><input id="drvQ" placeholder="جستجوی راننده، تلفن یا پلاک" value="' + esc_(q) + '"></div>' +
      '<div class="row" style="margin-top:6px"><select id="drvCity">' + cityOpts + '</select><select id="drvVt">' + vOpts + '</select></div>' +
      '<div style="font-size:12px;color:#64748b;margin:8px 0">' + fa0(list.length) + ' راننده' + (fc||fv ? ' (فیلتر)' : '') + '</div>' +
      (list.length ? list.map(d => {
        const star = topIds.has(d.id);
        const phone = String(d.phone || '').replace(/\s/g, '');
        const tel = phone ? ('tel:' + phone) : '';
        const sms = phone ? ('sms:' + phone) : '';
        const lastTxt = d._last
          ? ('آخرین بار: ' + (typeof faDate === 'function' ? faDate(d._last) : d._last) + (d._month ? ' · این ماه ' + d._month + ' سفر' : ''))
          : 'هنوز در بارگیری ثبت نشده';
        return '<div class="drv-card' + (star ? ' star' : '') + '">' +
          '<div class="drv-top">' +
          '<div class="drv-avatar">' + esc_(initial(d.name)) + '</div>' +
          '<div style="flex:1;min-width:0">' +
          '<div class="drv-name">' + esc_(d.name) + (star ? ' <span class="drv-star-badge">★ ثابت</span>' : '') + '</div>' +
          '<div class="drv-meta">' + esc_(d.phone || 'بدون تلفن') +
          '<br>' + esc_(d.vt || 'ماشین نامشخص') + (d.city ? ' · ' + esc_(d.city) : '') + '</div>' +
          (d.plate ? '<div class="drv-plate">' + esc_(d.plate) + '</div>' : '') +
          '<div class="drv-last">' + lastTxt + '</div>' +
          '</div></div>' +
          '<div class="drv-actions">' +
          (tel ? '<a class="btn btn-primary btn-sm" href="' + tel + '">📞 تماس</a>' : '') +
          (sms ? '<a class="btn btn-outline btn-sm" href="' + sms + '">💬 پیام</a>' : '') +
          '<button type="button" class="btn btn-outline btn-sm" onclick="copyDriverCard(\'' + d.id + '\')">کپی</button>' +
          '<button type="button" class="btn btn-outline btn-sm" onclick="drvEdit(\'' + d.id + '\')">ویرایش</button>' +
          '<button type="button" class="btn btn-outline btn-sm" onclick="drvDelete(\'' + d.id + '\')">حذف</button>' +
          '</div></div>';
      }).join('') : '<div class="empty">راننده‌ای پیدا نشد</div>');

    ['drvQ','drvCity','drvVt'].forEach(id => {
      const el = $(id);
      if (el) el.oninput = () => renderDriverRegistry();
    });
  };

  /* ----- Cash hero + quick buttons ----- */
  function money(n) {
    return fa0(n) + ' تومان';
  }

  function enhanceCashUI() {
    const root = $('more-cash');
    if (!root) return;
    let hero = $('cashHero');
    if (!hero) {
      hero = document.createElement('div');
      hero.id = 'cashHero';
      hero.className = 'cash-hero';
      root.insertBefore(hero, root.firstChild);
    }
    const today = (typeof todayISO === 'function' ? todayISO() : new Date().toISOString().slice(0,10));
    const cash = state.cash || [];
    const bal = cash.reduce((s,c) => s + ((String(c.type||'').startsWith('in-')) ? Number(c.amount)||0 : -(Number(c.amount)||0)), 0);
    const day = cash.filter(c => c.date === today);
    const dayIn = day.filter(c => String(c.type||'').startsWith('in-')).reduce((s,c)=>s+(Number(c.amount)||0),0);
    const dayOut = day.filter(c => !String(c.type||'').startsWith('in-')).reduce((s,c)=>s+(Number(c.amount)||0),0);
    hero.innerHTML =
      '<div class="ch-label">موجودی فعلی صندوق</div>' +
      '<div class="ch-bal">' + money(bal) + '</div>' +
      '<div class="ch-today">' +
      '<span>امروز +' + fa0(dayIn) + '</span>' +
      '<span>امروز −' + fa0(dayOut) + '</span>' +
      '<span>خالص ' + fa0(dayIn - dayOut) + '</span>' +
      '</div>';

    // quick buttons near form
    const formCard = root.querySelector('.card');
    if (formCard && !$('cashQuick')) {
      const q = document.createElement('div');
      q.id = 'cashQuick';
      q.className = 'cash-quick';
      q.innerHTML =
        '<button type="button" class="btn btn-primary" onclick="cashQuick(\'in-barbari\')">💰 دریافت باربری</button>' +
        '<button type="button" class="btn btn-outline" onclick="cashQuick(\'in-pallet\')">🅿️ فروش پالت</button>' +
        '<button type="button" class="btn btn-outline" onclick="cashQuick(\'out-forklift\')">🏗️ لیفتراک</button>' +
        '<button type="button" class="btn btn-outline" onclick="cashQuick(\'out-breakfast\')">☕ هزینه انبار</button>';
      const h = formCard.querySelector('h3');
      if (h && h.nextSibling) formCard.insertBefore(q, h.nextSibling);
      else formCard.insertBefore(q, formCard.firstChild);
    }
  }

  window.cashQuick = function (type) {
    const sel = $('cashType');
    if (sel) {
      sel.value = type;
      if (typeof cashTypeChanged === 'function') cashTypeChanged();
    }
    const amount = $('cashAmount');
    if (amount) amount.focus();
    toast('نوع انتخاب شد — مبلغ را بزن و ثبت کن');
  };

  const _renderCash = window.renderCash;
  window.renderCash = function () {
    if (typeof _renderCash === 'function') _renderCash();
    try { enhanceCashUI(); } catch (e) {}
  };

  // also when showMore cash
  const _showMore = window.showMore;
  if (typeof _showMore === 'function') {
    window.showMore = function (k) {
      const r = _showMore.apply(this, arguments);
      if (k === 'cash') setTimeout(() => { try { enhanceCashUI(); if (typeof renderCash==='function') renderCash(); } catch(e){} }, 30);
      if (k === 'book') setTimeout(() => { try { if (typeof renderDriverRegistry==='function') renderDriverRegistry(); } catch(e){} }, 30);
      return r;
    };
  }

  document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
      try {
        if (typeof renderDriverRegistry === 'function') renderDriverRegistry();
        enhanceCashUI();
      } catch (e) {}
    }, 400);
  });
})();



/* --- addon: reliability layer (offline, SW update, online resume) --- */
(function () {
  const $ = id => document.getElementById(id);

  function ensureNetBanner() {
    let b = $('netBanner');
    if (!b) {
      b = document.createElement('div');
      b.id = 'netBanner';
      b.className = 'net-banner';
      document.body.insertBefore(b, document.body.firstChild);
    }
    return b;
  }

  function setOfflineUI(offline) {
    const b = ensureNetBanner();
    if (offline) {
      b.className = 'net-banner show offline';
      b.textContent = 'بدون اینترنت — کار روی همین گوشی ادامه دارد؛ داده محلی ذخیره می‌شود';
    } else {
      b.className = 'net-banner show online-back';
      b.textContent = 'اینترنت برگشت — در صورت نیاز از بخش اتصال، دریافت/ارسال ابر را بزن';
      setTimeout(() => {
        if (navigator.onLine) {
          b.classList.remove('show');
          b.className = 'net-banner';
        }
      }, 4500);
    }
  }

  function flashSaved() {
    let host = document.querySelector('.header-title h1') || document.querySelector('header h1');
    if (!host) return;
    let d = $('autosaveDot');
    if (!d) {
      d = document.createElement('span');
      d.id = 'autosaveDot';
      d.className = 'autosave-dot';
      d.title = 'ذخیره خودکار فعال';
      host.appendChild(d);
    }
    d.classList.remove('pulse');
    void d.offsetWidth;
    d.classList.add('pulse');
  }

  // wrap saveState to pulse indicator
  function hookSave() {
    const o = window.saveState;
    if (typeof o !== 'function' || o.__reliab) return;
    window.saveState = function () {
      const r = o.apply(this, arguments);
      try { flashSaved(); } catch (e) {}
      return r;
    };
    window.saveState.__reliab = true;
  }

  // Service Worker update prompt
  function watchSW() {
    if (!('serviceWorker' in navigator)) return;
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      // soft reload after new SW takes control when user clicked update
    });

    navigator.serviceWorker.getRegistration().then(reg => {
      if (!reg) return;
      const showBar = (worker) => {
        let bar = $('swUpdateBar');
        if (!bar) {
          bar = document.createElement('div');
          bar.id = 'swUpdateBar';
          bar.className = 'sw-update-bar';
          bar.innerHTML = '<span>نسخه جدید برنامه آماده است</span><button type="button" id="swUpdateBtn">بروزرسانی</button>';
          document.body.appendChild(bar);
          bar.querySelector('#swUpdateBtn').onclick = () => {
            if (worker && worker.state === 'installed') {
              worker.postMessage && worker.postMessage({ type: 'SKIP_WAITING' });
            }
            // force activate path used by our SW (skipWaiting already on install)
            window.location.reload();
          };
        }
        bar.classList.add('show');
      };

      if (reg.waiting) showBar(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) {
            showBar(nw);
          }
        });
      });

      // periodic check while page open
      setInterval(() => { try { reg.update(); } catch (e) {} }, 15 * 60 * 1000);
    });
  }

  // Online / offline
  window.addEventListener('offline', () => setOfflineUI(true));
  window.addEventListener('online', () => {
    setOfflineUI(false);
    try {
      if (typeof toast === 'function') toast('آنلاین شدید');
    } catch (e) {}
  });

  // When tab becomes visible again: quiet health check
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (!navigator.onLine) setOfflineUI(true);
    try {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.getRegistration().then(r => r && r.update());
      }
    } catch (e) {}
  });

  // Safety: flush state on page hide (mobile backgrounding)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      try { if (typeof saveState === 'function') saveState(); } catch (e) {}
    }
  });
  window.addEventListener('pagehide', () => {
    try { if (typeof saveState === 'function') saveState(); } catch (e) {}
  });

  document.addEventListener('DOMContentLoaded', () => {
    hookSave();
    watchSW();
    if (!navigator.onLine) setOfflineUI(true);
    // small boot toast once
    setTimeout(() => {
      try {
        if (!navigator.onLine && typeof toast === 'function') {
          toast('حالت آفلاین فعال است');
        }
      } catch (e) {}
    }, 800);
  });
})();

/* v4.2: لمس روی نام کالا در موجودی، کارتکس همان کالا را باز می‌کند */
document.addEventListener('click', function (e) {
  const td = e.target && e.target.closest && e.target.closest('#tab-inventory td');
  if (!td || e.target.closest('button,input,select,textarea,label')) return;
  const tr = td.parentElement;
  if (!tr || tr.parentElement.tagName !== 'TBODY' || td !== tr.children[1]) return;
  const btn = tr.querySelector('button[onclick*="itemKardex"]');
  if (btn) btn.click();
});

/* v4.3: کشیدن ردیف کالا به راست = ایکون‌های ویرایش و کارتکس؛ بدون چیپ کمبودها و بدون کارت کار روزانه؛ لوگوی شروع بدون قاب */
(function () {
  const old = document.getElementById('todayQueue'); if (old) old.remove();
  window.mountTodayQueue = function () { const o = document.getElementById('todayQueue'); if (o) o.remove(); };
  window.renderTodayQueue = function () {};
  const lc = document.getElementById('lowStockChip'); if (lc) lc.remove();
  window.ensureLowStockChip = function () {};

  let sx = 0, sy = 0, sTr = null;
  document.addEventListener('touchstart', e => {
    const tr = e.target.closest && e.target.closest('#tab-inventory tbody tr[data-item-id]');
    if (!tr || e.target.closest('button,input,select,textarea,label,.swipe-strip')) { sTr = null; return; }
    sTr = tr; sx = e.touches[0].clientX; sy = e.touches[0].clientY;
  }, { passive: true });
  document.addEventListener('touchend', e => {
    if (!sTr) return;
    const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    const tr = sTr; sTr = null;
    if (dx < 60 || Math.abs(dy) > 30) return;
    const id = tr.getAttribute('data-item-id');
    if (!id) return;
    const isArchived = tr.getAttribute('data-archived') === '1';
    document.querySelectorAll('.swipe-strip').forEach(x => x.remove());
    const strip = document.createElement('tr'); strip.className = 'swipe-strip';
    const td = document.createElement('td'); td.colSpan = tr.children.length;
    td.innerHTML = isArchived
      ? '<button class="btn btn-gold btn-sm swipe-btn" data-act="restore">♻️ بازگردانی</button><button class="btn btn-outline btn-sm swipe-btn" data-act="kardex">📒 کارتکس</button><button class="btn btn-outline btn-sm swipe-btn" data-act="close">بستن</button>'
      : '<button class="btn btn-primary btn-sm swipe-btn" data-act="edit">✏️ ویرایش</button><button class="btn btn-outline btn-sm swipe-btn" data-act="kardex">📒 کارتکس</button><button class="btn btn-danger btn-sm swipe-btn" data-act="delete">🗑️ بایگانی</button><button class="btn btn-outline btn-sm swipe-btn" data-act="close">بستن</button>';
    strip.appendChild(td); tr.parentNode.insertBefore(strip, tr.nextSibling);
    td.querySelectorAll('.swipe-btn').forEach(btn => {
      btn.onclick = () => {
        const act = btn.getAttribute('data-act');
        strip.remove();
        if (act === 'edit') editItem(id);
        else if (act === 'kardex') itemKardex(id);
        else if (act === 'delete') deleteItem(id);
        else if (act === 'restore') restoreArchivedItem_(id);
      };
    });
  }, { passive: true });
})();

/* v4.4: حذف بخش‌های اضافی: نوار وضعیت، میکروفون‌ها، و کمبودها از داشبورد */
(function () {
  const style = document.createElement('style');
  style.textContent = '#statusStrip, .status-strip, .voice-fab, #voiceFab, [onclick*="voiceInput"], [onclick*="voiceCommand"] { display: none !important; }';
  document.head.appendChild(style);
  function pruneDashboard(root) {
    root.querySelectorAll('.dash-kpi').forEach(k => { const t = (k.querySelector('.k') || {}).textContent || ''; if (t.indexOf('کمبود') >= 0) k.remove(); });
    root.querySelectorAll('.dash-section').forEach(s => { const h = (s.querySelector('h3') || {}).textContent || ''; if (h.indexOf('کمبود') >= 0) s.remove(); });
  }
  let pending = false;
  const obs = new MutationObserver(() => { if (pending) return; pending = true; requestAnimationFrame(() => { pending = false; pruneDashboard(document.body); }); });
  document.addEventListener('DOMContentLoaded', () => { pruneDashboard(document.body); obs.observe(document.body, { childList: true, subtree: true }); });
  if (document.readyState !== 'loading') { pruneDashboard(document.body); obs.observe(document.body, { childList: true, subtree: true }); }
})();


/* ===== Compact inventory tools: keep the mobile inventory tab calm ===== */
(function () {
  function setupInventoryQuickPanels_() {
    const tab = document.getElementById('tab-inventory');
    if (!tab || document.getElementById('inventoryQuickTools')) return;
    const cards = Array.from(tab.children).filter(el => el.classList && el.classList.contains('card'));
    const findCard = text => cards.find(el => (el.querySelector('h3')?.textContent || '').includes(text));
    const locationGuide = findCard('راهنمای جایگاه');
    const locationMap = findCard('نقشه جایگاه');
    const incoming = findCard('حواله ورودی');
    const manual = findCard('افزودن کالای دستی');
    if (!locationGuide && !locationMap && !incoming && !manual) return;

    const toolbar = document.createElement('div');
    toolbar.id = 'inventoryQuickTools';
    toolbar.className = 'inventory-quick-tools';
    toolbar.innerHTML =
      '<button type="button" class="quick-tool-btn" data-panel="entry" aria-expanded="false"><span class="quick-tool-icon">📦</span><span><b>ورود کالا</b><small>حواله شرکت و کالای دستی</small></span><span class="quick-tool-chevron">⌄</span></button>' +
      '<button type="button" class="quick-tool-btn" data-panel="location" aria-expanded="false"><span class="quick-tool-icon">📍</span><span><b>جایگاه</b><small>راهنما و نقشه انبار</small></span><span class="quick-tool-chevron">⌄</span></button>';

    const makePanel = (id, title, children) => {
      const panel = document.createElement('section');
      panel.id = id;
      panel.className = 'inventory-collapsible-panel';
      panel.hidden = true;
      panel.setAttribute('aria-label', title);
      children.filter(Boolean).forEach(child => panel.appendChild(child));
      return panel;
    };
    const entryPanel = makePanel('inventoryEntryPanel', 'فرم‌های ورود کالا', [incoming, manual]);
    const locationPanel = makePanel('inventoryLocationPanel', 'ابزارهای جایگاه', [locationGuide, locationMap]);
    const anchor = [locationGuide, locationMap, incoming, manual].find(Boolean);
    // نشانه‌ی درج باید فرزند همین تب باشد؛ وگرنه کارت‌های ورود گم می‌شدند
    const ref = anchor && anchor.parentNode === tab ? anchor : tab.firstChild;
    tab.insertBefore(toolbar, ref);
    if (incoming || manual) tab.insertBefore(entryPanel, toolbar.nextSibling);
    if (locationGuide || locationMap) tab.insertBefore(locationPanel, (entryPanel.parentNode === tab ? entryPanel : toolbar).nextSibling);

    toolbar.querySelectorAll('.quick-tool-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.panel === 'entry' ? 'inventoryEntryPanel' : 'inventoryLocationPanel';
        const panel = document.getElementById(id);
        const willOpen = !!panel && panel.hidden;
        document.querySelectorAll('.inventory-collapsible-panel').forEach(p => { p.hidden = true; });
        toolbar.querySelectorAll('.quick-tool-btn').forEach(b => b.setAttribute('aria-expanded', 'false'));
        if (panel && willOpen) {
          panel.hidden = false;
          btn.setAttribute('aria-expanded', 'true');
          panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    });
  }
  window.setupInventoryQuickPanels_ = setupInventoryQuickPanels_;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(setupInventoryQuickPanels_, 0));
  else setTimeout(setupInventoryQuickPanels_, 0);
})();

/* v4.x-incoming: فرم حواله‌ی ورودی شرکت کم‌حجم‌تر شد؛ فیلدهای اصلی بالا، بقیه زیر «جزئیات بیشتر» (همه‌ی فیلدها حفظ می‌شوند) */
(function () {
  const ROW_MORE = ['کارتن در پالت', 'تعداد پالت', 'وزن هر کارتن', 'ارزش هر متر', 'جایگاه', 'توضیحات', 'ارزش'];
  const HEAD_MORE = ['inPallets', 'inWeight', 'inPrice', 'inValue', 'inNotes'];
  function tidy() {
    document.querySelectorAll('#inItems .incoming-item-row').forEach(row => {
      if (row.dataset.tidy) return; row.dataset.tidy = '1';
      const det = document.createElement('details'); det.className = 'in-more';
      det.style.cssText = 'margin-top:6px;grid-column:1/-1';
      det.innerHTML = '<summary style="cursor:pointer;font-size:12px;color:#7d2519">جزئیات بیشتر (اختیاری)</summary>';
      const grid = document.createElement('div'); grid.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px';
      det.appendChild(grid);
      Array.from(row.children).forEach(ch => {
        const lab = ((ch.querySelector('label') || {}).textContent || '').trim();
        if (lab && ROW_MORE.some(s => lab.indexOf(s) >= 0)) grid.appendChild(ch);
      });
      if (grid.children.length) row.appendChild(det);
    });
    const first = document.getElementById('inPallets');
    if (first && !first.dataset.tidy) {
      first.dataset.tidy = '1';
      const box = document.createElement('details'); box.className = 'in-more'; box.style.cssText = 'margin:8px 0';
      box.innerHTML = '<summary style="cursor:pointer;font-size:12px;color:#7d2519">جزئیات رسید: پالت، وزن، قیمت و ارزش (اختیاری)</summary>';
      const grid = document.createElement('div'); grid.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px';
      box.appendChild(grid);
      HEAD_MORE.forEach(id => { const el = document.getElementById(id); if (!el) return; const holder = el.parentElement; if (holder && holder.parentElement && holder !== grid) grid.appendChild(holder); });
      const anchor = document.querySelector('#inItems') || null;
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(box, anchor);
    }
  }
  let scheduled = false;
  const run = () => { if (scheduled) return; scheduled = true; requestAnimationFrame(() => { scheduled = false; try { tidy(); } catch (e) {} }); };
  new MutationObserver(run).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', run);
  run();
})();

/* v4.8: ورود کالا (حواله‌ی ورودی شرکت و کالای دستی) با یک ایکون در صفحه‌ی جدا باز می‌شود؛ صفحه‌ی موجودی خلوت می‌ماند */
(function () {
  let done = false;
  function build() {
    if (done) return true;
    const tb = document.getElementById('inventoryQuickTools');
    const panel = document.getElementById('inventoryEntryPanel');
    if (!tb || !panel) return false;
    const old = tb.querySelector('[data-panel="entry"]'); if (!old) return false;
    const btn = old.cloneNode(true); old.parentNode.replaceChild(btn, old);
    const sheet = document.createElement('div'); sheet.id = 'entrySheet';
    sheet.style.cssText = 'display:none;position:fixed;inset:0;z-index:100040;background:#f5f2eb;overflow:auto;direction:rtl;padding:12px 12px 90px';
    sheet.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><b style="font-size:17px;color:#241f18">📦 ورود کالا</b><button type="button" id="entryClose" class="btn btn-outline">✕ بستن</button></div><div id="entryBody"></div>';
    document.body.appendChild(sheet);
    const body = sheet.querySelector('#entryBody');
    const openSheet = () => { Array.from(panel.children).forEach(c => body.appendChild(c)); panel.hidden = true; sheet.style.display = 'block'; sheet.scrollTop = 0; };
    const closeSheet = () => { Array.from(body.children).forEach(c => panel.appendChild(c)); sheet.style.display = 'none'; };
    btn.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); openSheet(); });
    sheet.querySelector('#entryClose').addEventListener('click', closeSheet);
    panel.hidden = true; done = true; return true;
  }
  const tryBuild = () => { try { build(); } catch (e) {} };
  new MutationObserver(() => { if (!done) tryBuild(); }).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', tryBuild);
  tryBuild();
})();

/* v4.9b: دکمه‌های عملیات ردیف موجودی به آیکون تبدیل شوند تا ستون‌ها داخل صفحه جا شوند؛ عنوان هر دکمه نام کامل را نشان می‌دهد */
(function () {
  const MAP = { 'ویرایش': '✏️', 'کارتکس': '📒', 'حذف': '🗑️' };
  function iconize() {
    document.querySelectorAll('#tab-inventory table button').forEach(b => {
      const t = (b.textContent || '').trim();
      if (MAP[t]) { b.title = t; b.textContent = MAP[t]; b.style.padding = '2px 3px'; b.style.minWidth = '0'; }
    });
  }
  let sch = false;
  new MutationObserver(() => { if (sch) return; sch = true; requestAnimationFrame(() => { sch = false; iconize(); }); })
    .observe(document.body, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', iconize);
  iconize();
})();

/* v5.1: تیک تأیید بزرگ بعد از هر ثبت/ذخیره؛ صدای کوتاه اختیاری (از تنظیمات روشن یا خاموش می‌شود) */
(function () {
  const OK = /ثبت شد|ذخیره شد|منتشر شد|تأیید شد|فرستاده شد|حذف شد|منتقل شد|برگشت به فهرست|بارگیری ثبت/;
  const sfxOn = () => localStorage.getItem('sfxOn') === '1';
  let host = null, timer = null;
  function ensureHost() {
    if (host) return host;
    host = document.createElement('div'); host.id = 'okTick';
    host.innerHTML = '<div class="ok-disc"><svg viewBox="0 0 60 60" aria-hidden="true"><path d="M14 31 L25 42 L46 19"/></svg></div>';
    document.body.appendChild(host); return host;
  }
  function tick() {
    const el = ensureHost(); el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(timer); timer = setTimeout(() => el.classList.remove('show'), 1250);
  }
  function beep() {
    try {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      const ctx = window.__sfxCtx || (window.__sfxCtx = new C());
      const o = ctx.createOscillator(), g = ctx.createGain(); o.connect(g); g.connect(ctx.destination);
      o.type = 'sine'; o.frequency.setValueAtTime(660, ctx.currentTime); o.frequency.setValueAtTime(990, ctx.currentTime + .09);
      g.gain.setValueAtTime(.0001, ctx.currentTime); g.gain.exponentialRampToValueAtTime(.12, ctx.currentTime + .02); g.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + .26);
      o.start(); o.stop(ctx.currentTime + .28);
    } catch (e) {}
  }
  const prev = window.toast;
  if (typeof prev === 'function') {
    window.toast = function (m) {
      try { if (OK.test(String(m))) { tick(); if (sfxOn()) beep(); } } catch (e) {}
      return prev.apply(this, arguments);
    };
  }
  // دکمه‌ی صدا در تنظیمات
  function sfxCard() {
    const t = document.getElementById('tab-settings'); if (!t || document.getElementById('sfxCard')) return;
    const c = document.createElement('div'); c.className = 'card'; c.id = 'sfxCard';
    c.innerHTML = '<h3>🔔 تأیید با صدا</h3><div style="font-size:12px;color:var(--ink-2);margin-bottom:8px">بعد از هر ثبت یا ذخیره، تیک سبز می‌آید. صدای کوتاه هم اگر روشن باشد پخش می‌شود.</div><button type="button" class="btn btn-outline btn-block" id="sfxBtn"></button>';
    t.insertBefore(c, t.firstChild);
    const b = c.querySelector('#sfxBtn');
    const label = () => { b.textContent = sfxOn() ? '🔊 صدا روشن است (برای خاموش لمس کنید)' : '🔈 صدا خاموش است (برای روشن کردن لمس کنید)'; };
    b.onclick = () => { localStorage.setItem('sfxOn', sfxOn() ? '0' : '1'); label(); if (sfxOn()) beep(); };
    label();
  }
  let sch = false;
  new MutationObserver(() => { if (sch) return; sch = true; requestAnimationFrame(() => { sch = false; sfxCard(); }); }).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', sfxCard); sfxCard();
})();

/* v5.2: بارگیری با کارتن، متراژ یا برگ؛ همه به کارتن تبدیل می‌شوند (همان قاعده‌ی حواله) */
function unitToCartons_(item, v, unit) {
  const m = Number(item && item.m2PerCarton) || 0;
  const n = parseFloat(typeof toEnNum === 'function' ? toEnNum(v) : v);
  if (!Number.isFinite(n) || n <= 0) return 0;
  if (unit === 'm2') return m > 0 ? +(n / m).toFixed(4) : 0;
  if (unit === 'sheet') {
    const sheet = (typeof sheetM2 === 'function') ? sheetM2(item && item.size) : 0;
    return (m > 0 && sheet > 0) ? +((n * sheet) / m).toFixed(4) : 0;
  }
  return +n.toFixed(4);
}
window.unitToCartons_ = unitToCartons_;

/* v5.2: کارتن، متراژ یا برگ در فرم بارگیری — ورودی اعشاری است و یکای مناسب را انتخاب می‌کنید */
(function () {
  const addUnits = () => {
    document.querySelectorAll('.tp-qty').forEach(inp => {
      if (inp.dataset.unitAdded) return;
      inp.dataset.unitAdded = '1';
      inp.removeAttribute('max'); inp.setAttribute('step', 'any'); inp.style.width = '78px';
      if (!(inp.nextElementSibling && inp.nextElementSibling.classList.contains('tp-unit'))) {
        const s = document.createElement('select'); s.className = 'tp-unit'; s.style.cssText = 'width:auto;padding:8px 6px;margin-right:4px';
        s.innerHTML = '<option value="carton">کارتن</option><option value="m2">متراژ</option><option value="sheet">برگ</option>';
        inp.insertAdjacentElement('afterend', s);
      }
    });
  };
  const base = window.openTripModal;
  if (typeof base === 'function') {
    window.openTripModal = function () {
      const r = base.apply(this, arguments);
      setTimeout(addUnits, 0);
      return r;
    };
  }
  let sch = false;
  new MutationObserver(() => { if (sch) return; sch = true; requestAnimationFrame(() => { sch = false; addUnits(); }); })
    .observe(document.body, { childList: true, subtree: true });
})();


/* v5.3: نصب روی صفحهٔ اصلی */
(function () {
  let deferred = null;
  function ensureBtn() {
    let btn = document.getElementById('pwaInstallBtn');
    if (btn) return btn;
    btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'pwaInstallBtn';
    btn.textContent = 'نصب برنامه';
    btn.style.cssText = 'position:fixed;left:12px;bottom:78px;z-index:100060;background:#101012;color:#fff;border:1px solid rgba(201,162,39,.55);border-radius:999px;padding:10px 16px;font:inherit;font-weight:800;box-shadow:0 8px 18px rgba(0,0,0,.28);display:none';
    document.body.appendChild(btn);
    btn.addEventListener('click', async function () {
      if (deferred) {
        deferred.prompt();
        try { await deferred.userChoice; } catch (e) {}
        deferred = null;
        btn.style.display = 'none';
        return;
      }
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent || '');
      alert(ios
        ? 'در Safari دکمه اشتراک را بزنید و «افزودن به صفحهٔ اصلی» را انتخاب کنید.'
        : 'از منوی Chrome (سه نقطه) گزینهٔ «نصب برنامه» یا «افزودن به صفحهٔ اصلی» را بزنید. اگر نیست، یک بار اینترنت را وصل کنید و صفحه را تازه کنید.');
    });
    return btn;
  }
  const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  if (standalone) return;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
    ensureBtn().style.display = 'block';
  });
  window.addEventListener('appinstalled', function () {
    const btn = document.getElementById('pwaInstallBtn');
    if (btn) btn.style.display = 'none';
    deferred = null;
  });
  window.addEventListener('load', function () {
    setTimeout(function () {
      ensureBtn().style.display = 'block';
    }, 2500);
  });
})();

/* ===== امین: نبض انبار (ویژگی جدید و باحال) ===== */
(function () {
  if (window.__aminPulseInstalled) return;
  window.__aminPulseInstalled = true;

  function todayISO_() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function pulseStats_() {
    const st = window.state || { waybills: [], incomings: [], items: [] };
    const today = todayISO_();
    const wbs = st.waybills || [];
    const todaySales = wbs.filter(w => w.date === today && (w.kind || 'sale') === 'sale');
    const todayReturns = wbs.filter(w => w.date === today && w.kind === 'return');
    const openLoad = wbs.filter(w => (w.kind || 'sale') === 'sale' && (w.items || []).some(l => (Number(l.cartons) || 0) - (Number(l.loaded) || 0) > 0.001)).length;
    let cartons = 0, m2 = 0;
    todaySales.forEach(w => (w.items || []).forEach(l => {
      const it = (st.items || []).find(i => i.id === l.itemId) || {};
      const c = Number(l.cartons) || 0;
      cartons += c;
      m2 += c * (Number(it.m2PerCarton) || 0);
    }));
    const ins = (st.incomings || []).filter(r => r.date === today && !r.archived).length;
    const activeItems = (st.items || []).filter(i => !i.archived).length;
    const stockM2 = (st.items || []).filter(i => !i.archived).reduce((s, i) => s + (Number(i.stockM2) || 0), 0);
    return {
      todaySales: todaySales.length,
      todayReturns: todayReturns.length,
      openLoad,
      cartons: Math.round(cartons * 100) / 100,
      m2: Math.round(m2 * 100) / 100,
      ins,
      activeItems,
      stockM2: Math.round(stockM2)
    };
  }

  function moodLine_(s) {
    if (s.openLoad > 3) return 'امروز شلوغه — چند تا بارگیری هنوز مونده';
    if (s.openLoad > 0) return 'یه کم کار باز داری؛ باهاش کنار بیا';
    if (s.todaySales === 0 && s.ins === 0) return 'آروم و مرتب — هنوز خبری از امروز نیست';
    if (s.todaySales >= 5) return 'روز پررونق! انبار داره نفس می‌کشه';
    return 'همه‌چی تحت کنترل به نظر می‌رسه';
  }

  function ensureStyles_() {
    if (document.getElementById('aminPulseCSS')) return;
    const s = document.createElement('style');
    s.id = 'aminPulseCSS';
    s.textContent = `
      #aminPulseFab {
        position: fixed; left: 14px; bottom: 78px; z-index: 85;
        width: 54px; height: 54px; border-radius: 50%;
        border: 1.5px solid rgba(201,162,39,.55);
        background: radial-gradient(circle at 30% 25%, #f0d77e, #c9a227 45%, #101012 100%);
        box-shadow: 0 8px 28px rgba(92,18,16,.45), 0 0 0 0 rgba(201,162,39,.4);
        color: #101012; font-size: 22px; cursor: pointer;
        display: flex; align-items: center; justify-content: center;
        animation: pulseFab 2.4s ease-in-out infinite;
      }
      @keyframes pulseFab {
        0%, 100% { box-shadow: 0 8px 28px rgba(92,18,16,.45), 0 0 0 0 rgba(201,162,39,.35); transform: scale(1); }
        50% { box-shadow: 0 10px 32px rgba(92,18,16,.55), 0 0 0 10px rgba(201,162,39,0); transform: scale(1.04); }
      }
      #aminPulseOverlay {
        position: fixed; inset: 0; z-index: 200;
        background: radial-gradient(ellipse at 50% 20%, #101012 0%, #0c0c10 55%, #06060a 100%);
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        padding: 24px 18px; direction: rtl;
        opacity: 0; pointer-events: none; transition: opacity .35s ease;
      }
      #aminPulseOverlay.show { opacity: 1; pointer-events: auto; }
      .sp-star {
        width: 88px; height: 88px; margin-bottom: 10px;
        filter: drop-shadow(0 0 18px rgba(201,162,39,.55));
        animation: spSpin 8s linear infinite;
      }
      @keyframes spSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      .sp-title {
        font-size: 22px; font-weight: 900; color: #f0d77e;
        letter-spacing: -0.3px; margin: 0 0 4px;
        text-shadow: 0 2px 12px rgba(0,0,0,.4);
      }
      .sp-mood {
        color: #e8d48b; font-size: 13px; opacity: .92; margin-bottom: 18px; text-align: center; max-width: 280px; line-height: 1.6;
      }
      .sp-grid {
        display: grid; grid-template-columns: 1fr 1fr; gap: 10px; width: min(340px, 92vw);
      }
      .sp-card {
        background: linear-gradient(160deg, rgba(255,255,255,.07), rgba(255,255,255,.02));
        border: 1px solid rgba(201,162,39,.28);
        border-radius: 16px; padding: 14px 12px; text-align: center;
        backdrop-filter: blur(8px);
      }
      .sp-card .n {
        font-size: 26px; font-weight: 900; color: #f0d77e;
        font-variant-numeric: tabular-nums; line-height: 1.1;
      }
      .sp-card .l { font-size: 11px; color: #c4a882; margin-top: 4px; }
      .sp-close {
        margin-top: 22px; background: transparent; border: 1px solid rgba(201,162,39,.4);
        color: #e8d48b; border-radius: 999px; padding: 10px 22px; font-size: 13px; cursor: pointer;
      }
      .sp-line {
        width: 120px; height: 2px; margin: 8px 0 14px;
        background: linear-gradient(90deg, transparent, #c9a227, #f5e6a6, #c9a227, transparent);
      }
      @media (prefers-reduced-motion: reduce) {
        #aminPulseFab, .sp-star { animation: none !important; }
      }
    `;
    document.head.appendChild(s);
  }

  function animateNum_(el, to, dur) {
    const start = performance.now();
    const from = 0;
    function frame(t) {
      const p = Math.min(1, (t - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      const val = from + (to - from) * eased;
      el.textContent = (Math.abs(to - Math.round(to)) < 0.001)
        ? String(Math.round(val))
        : (Math.round(val * 10) / 10).toLocaleString('fa-IR');
      if (p < 1) requestAnimationFrame(frame);
      else el.textContent = (Math.abs(to - Math.round(to)) < 0.001)
        ? Number(to).toLocaleString('fa-IR')
        : Number(to).toLocaleString('fa-IR');
    }
    requestAnimationFrame(frame);
  }

  function openPulse_() {
    ensureStyles_();
    let ov = document.getElementById('aminPulseOverlay');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'aminPulseOverlay';
      document.body.appendChild(ov);
    }
    const s = pulseStats_();
    const logo = (window.LOGO_DATA || './icon-512.png');
    ov.innerHTML =
      '<img class="sp-star" src="' + logo + '" alt="امین" />' +
      '<div class="sp-title">نبض انبار</div>' +
      '<div class="sp-line"></div>' +
      '<div class="sp-mood">' + moodLine_(s) + '</div>' +
      '<div class="sp-grid">' +
        '<div class="sp-card"><div class="n" data-to="' + s.todaySales + '">0</div><div class="l">حواله امروز</div></div>' +
        '<div class="sp-card"><div class="n" data-to="' + s.openLoad + '">0</div><div class="l">مانده بارگیری</div></div>' +
        '<div class="sp-card"><div class="n" data-to="' + s.cartons + '">0</div><div class="l">کارتن خروجی</div></div>' +
        '<div class="sp-card"><div class="n" data-to="' + s.m2 + '">0</div><div class="l">متر مربع امروز</div></div>' +
        '<div class="sp-card"><div class="n" data-to="' + s.ins + '">0</div><div class="l">ورودی امروز</div></div>' +
        '<div class="sp-card"><div class="n" data-to="' + s.activeItems + '">0</div><div class="l">کالای فعال</div></div>' +
      '</div>' +
      '<button type="button" class="sp-close" id="spClose">بستن</button>';
    ov.classList.add('show');
    ov.querySelectorAll('.sp-card .n').forEach((el, i) => {
      const to = Number(el.getAttribute('data-to')) || 0;
      setTimeout(() => animateNum_(el, to, 900), 120 + i * 70);
    });
    ov.querySelector('#spClose').onclick = () => ov.classList.remove('show');
    ov.onclick = (e) => { if (e.target === ov) ov.classList.remove('show'); };
  }

  function mountFab_() {
    ensureStyles_();
    if (document.getElementById('aminPulseFab')) return;
    const btn = document.createElement('button');
    btn.id = 'aminPulseFab';
    btn.type = 'button';
    btn.title = 'نبض انبار';
    btn.setAttribute('aria-label', 'نبض انبار');
    btn.textContent = '✦';
    btn.onclick = openPulse_;
    document.body.appendChild(btn);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountFab_);
  } else {
    mountFab_();
  }
  window.openAminPulse = openPulse_;
})();


/* ===== نشان روز — مهر طلایی یکتای هر روز (ویژگی خاص) ===== */
(function () {
  if (window.__daySigilInstalled) return;
  window.__daySigilInstalled = true;

  function dayKey_() {
    const d = new Date();
    return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  }

  function mulberry32_(a) {
    return function () {
      let t = a += 0x6D2B79F5;
      t = Math.imul(t ^ t >>> 15, t | 1);
      t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function brandPalette_() {
    const isAmin = /امین|amin/i.test(document.title || '') || /amin/i.test(location.pathname || '');
    return isAmin
      ? { deep: '#101012', mid: '#1a1a22', gold: '#c9a227', bright: '#f0d77e', soft: '#e9c46a', name: 'AMIN' }
      : { deep: '#5c1210', mid: '#3a1612', gold: '#c9a227', bright: '#f0d77e', soft: '#e8d48b', name: 'SETAREH' };
  }

  function drawSigil_(canvas, size, seed) {
    const ctx = canvas.getContext('2d');
    const s = size;
    canvas.width = s;
    canvas.height = s;
    const rnd = mulberry32_(seed);
    const p = brandPalette_();
    ctx.clearRect(0, 0, s, s);

    // outer disc
    const cx = s / 2, cy = s / 2, R = s * 0.46;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = p.deep;
    ctx.fill();

    // rings
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(cx, cy, R * (0.92 - i * 0.08), 0, Math.PI * 2);
      ctx.strokeStyle = i === 1 ? p.bright : p.gold;
      ctx.globalAlpha = 0.55 + i * 0.15;
      ctx.lineWidth = s * (0.008 + i * 0.003);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // radial ticks driven by seed
    const ticks = 12 + Math.floor(rnd() * 10);
    for (let i = 0; i < ticks; i++) {
      const ang = (i / ticks) * Math.PI * 2 + rnd() * 0.04;
      const r0 = R * (0.72 + rnd() * 0.06);
      const r1 = R * (0.88 + rnd() * 0.04);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
      ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
      ctx.strokeStyle = p.soft;
      ctx.globalAlpha = 0.35 + rnd() * 0.4;
      ctx.lineWidth = s * 0.006;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // inner polygon
    const sides = 5 + Math.floor(rnd() * 3); // 5..7
    const rot = rnd() * Math.PI;
    const rPoly = R * (0.42 + rnd() * 0.08);
    ctx.beginPath();
    for (let i = 0; i <= sides; i++) {
      const ang = rot + (i / sides) * Math.PI * 2;
      const x = cx + Math.cos(ang) * rPoly;
      const y = cy + Math.sin(ang) * rPoly;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = p.bright;
    ctx.lineWidth = s * 0.012;
    ctx.stroke();

    // star-ish inner
    const spikes = sides;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const ang = rot + (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
      const rr = (i % 2 === 0) ? rPoly * 0.55 : rPoly * 0.22;
      const x = cx + Math.cos(ang) * rr;
      const y = cy + Math.sin(ang) * rr;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = p.gold;
    ctx.globalAlpha = 0.85;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = p.bright;
    ctx.lineWidth = s * 0.008;
    ctx.stroke();

    // center dot
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.03, 0, Math.PI * 2);
    ctx.fillStyle = p.bright;
    ctx.fill();

    // micro text ring concept (latin brand mark)
    ctx.fillStyle = p.soft;
    ctx.globalAlpha = 0.7;
    ctx.font = 'bold ' + Math.floor(s * 0.055) + 'px Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.name, cx, cy + R * 0.62);
    ctx.globalAlpha = 1;
  }

  function sigilDataUrl_(size) {
    const c = document.createElement('canvas');
    drawSigil_(c, size || 256, dayKey_() ^ 0x5E7A9E);
    return c.toDataURL('image/png');
  }

  function ensureStyles_() {
    if (document.getElementById('daySigilCSS')) return;
    const s = document.createElement('style');
    s.id = 'daySigilCSS';
    s.textContent = `
      #daySigilCeremony {
        position: fixed; inset: 0; z-index: 300;
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        background: radial-gradient(ellipse at 50% 40%, rgba(80,30,20,.55), rgba(0,0,0,.88) 70%);
        opacity: 0; pointer-events: none; transition: opacity .4s ease;
        direction: rtl; padding: 24px;
      }
      #daySigilCeremony.show { opacity: 1; pointer-events: auto; }
      #daySigilCeremony .ds-seal {
        width: min(42vw, 180px); height: min(42vw, 180px);
        border-radius: 50%;
        box-shadow: 0 0 0 0 rgba(201,162,39,.5), 0 20px 50px rgba(0,0,0,.5);
        animation: dsStamp .75s cubic-bezier(.15,1.6,.3,1) both;
      }
      @keyframes dsStamp {
        0% { transform: scale(1.35) rotate(-8deg); opacity: 0; filter: blur(4px); }
        60% { transform: scale(0.96) rotate(2deg); opacity: 1; filter: blur(0); }
        100% { transform: scale(1) rotate(0); }
      }
      #daySigilCeremony .ds-title {
        margin-top: 18px; color: #f0d77e; font-weight: 900; font-size: 20px;
        letter-spacing: -0.3px; text-shadow: 0 2px 16px rgba(0,0,0,.5);
      }
      #daySigilCeremony .ds-sub {
        margin-top: 6px; color: #e8d48b; font-size: 13px; opacity: .9; text-align: center; max-width: 280px; line-height: 1.6;
      }
      #daySigilCeremony .ds-no {
        margin-top: 14px; padding: 8px 16px; border-radius: 999px;
        border: 1px solid rgba(201,162,39,.45); color: #f0d77e; font-weight: 800; font-size: 14px;
        background: rgba(0,0,0,.25);
      }
      #daySigilFab {
        position: fixed; right: 14px; bottom: 78px; z-index: 84;
        width: 46px; height: 46px; border-radius: 50%; padding: 0; border: 1px solid rgba(201,162,39,.4);
        background: rgba(12,8,7,.55); backdrop-filter: blur(10px);
        box-shadow: 0 8px 24px rgba(0,0,0,.35); cursor: pointer; overflow: hidden;
      }
      #daySigilFab img { width: 100%; height: 100%; display: block; }
      @media (prefers-reduced-motion: reduce) {
        #daySigilCeremony .ds-seal { animation: none !important; }
      }
    `;
    document.head.appendChild(s);
  }


  // —— صدای مهر طلایی (ساخت داخل مرورگر، بدون فایل) ——
  function playStampSound_() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = playStampSound_._ctx || (playStampSound_._ctx = new AC());
      if (ctx.state === 'suspended') ctx.resume();
      const t0 = ctx.currentTime;
      const master = ctx.createGain();
      master.gain.value = 0.85;
      master.connect(ctx.destination);

      function tone(type, f0, f1, tStart, attack, dur, peak, dest) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(Math.max(20, f0), tStart);
        if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), tStart + dur);
        g.gain.setValueAtTime(0.0001, tStart);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak), tStart + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, tStart + dur);
        o.connect(g); g.connect(dest || master);
        o.start(tStart); o.stop(tStart + dur + 0.02);
      }

      // 1) deep wax/wood body
      tone('sine', 110, 38, t0, 0.01, 0.32, 0.62, master);
      tone('sine', 55, 28, t0, 0.012, 0.38, 0.35, master);

      // 2) metallic impact + harmonic shimmer
      tone('triangle', 740, 310, t0 + 0.008, 0.008, 0.28, 0.28, master);
      tone('triangle', 1180, 520, t0 + 0.012, 0.01, 0.34, 0.16, master);
      tone('sine', 1560, 880, t0 + 0.018, 0.015, 0.42, 0.11, master);

      // 3) gold ring linger (the pretty part)
      tone('sine', 1320, 990, t0 + 0.04, 0.03, 0.55, 0.09, master);
      tone('sine', 1980, 1480, t0 + 0.05, 0.04, 0.62, 0.05, master);

      // 4) soft second press (seal settles)
      tone('sine', 70, 36, t0 + 0.14, 0.02, 0.22, 0.18, master);

      // 5) paper/wax noise texture
      const nLen = Math.floor(ctx.sampleRate * 0.16);
      const nBuf = ctx.createBuffer(1, nLen, ctx.sampleRate);
      const nData = nBuf.getChannelData(0);
      for (let i = 0; i < nLen; i++) {
        const env = Math.pow(1 - i / nLen, 1.6);
        nData[i] = (Math.random() * 2 - 1) * env;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = nBuf;
      const nF = ctx.createBiquadFilter();
      nF.type = 'bandpass';
      nF.frequency.setValueAtTime(900, t0);
      nF.frequency.exponentialRampToValueAtTime(1600, t0 + 0.1);
      nF.Q.value = 0.9;
      const nG = ctx.createGain();
      nG.gain.setValueAtTime(0.0001, t0);
      nG.gain.exponentialRampToValueAtTime(0.22, t0 + 0.012);
      nG.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.15);
      noise.connect(nF); nF.connect(nG); nG.connect(master);
      noise.start(t0); noise.stop(t0 + 0.17);

      // 6) tiny air click at start
      const cLen = Math.floor(ctx.sampleRate * 0.025);
      const cBuf = ctx.createBuffer(1, cLen, ctx.sampleRate);
      const cData = cBuf.getChannelData(0);
      for (let i = 0; i < cLen; i++) cData[i] = (Math.random() * 2 - 1) * (1 - i / cLen);
      const click = ctx.createBufferSource();
      click.buffer = cBuf;
      const cF = ctx.createBiquadFilter();
      cF.type = 'highpass';
      cF.frequency.value = 2500;
      const cG = ctx.createGain();
      cG.gain.value = 0.12;
      click.connect(cF); cF.connect(cG); cG.connect(master);
      click.start(t0); click.stop(t0 + 0.03);
    } catch (e) {}
  }

  function showCeremony_(opts) {
    ensureStyles_();
    let el = document.getElementById('daySigilCeremony');
    if (!el) {
      el = document.createElement('div');
      el.id = 'daySigilCeremony';
      document.body.appendChild(el);
    }
    const url = sigilDataUrl_(320);
    const title = (opts && opts.title) || 'نشان امروز ثبت شد';
    const sub = (opts && opts.sub) || 'این مهر فقط برای امروز است و روی سندهای امروز می‌نشیند';
    const no = (opts && opts.no) ? ('شماره: ' + opts.no) : '';
    el.innerHTML =
      '<img class="ds-seal" src="' + url + '" alt="نشان روز" />' +
      '<div class="ds-title">' + title + '</div>' +
      '<div class="ds-sub">' + sub + '</div>' +
      (no ? '<div class="ds-no">' + no + '</div>' : '');
    el.classList.add('show');
    try { playStampSound_(); } catch (e) {}
    const close = () => el.classList.remove('show');
    el.onclick = close;
    setTimeout(close, 2800);
  }

  function mountFab_() {
    ensureStyles_();
    if (document.getElementById('daySigilFab')) return;
    const btn = document.createElement('button');
    btn.id = 'daySigilFab';
    btn.type = 'button';
    btn.title = 'نشان امروز';
    btn.innerHTML = '<img alt="نشان" src="' + sigilDataUrl_(96) + '" />';
    btn.onclick = () => showCeremony_({ title: 'نشان امروز', sub: 'هر روز یک مهر یکتا — امضای بصری انبار شما' });
    document.body.appendChild(btn);
  }

  // Inject seal into print HTML when possible
  const _build = () => window.buildReceiptHtml;
  function wrapPrintBuilders_() {
    if (typeof window.buildReceiptHtml !== 'function' || window.buildReceiptHtml.__sigil) return;
    const orig = window.buildReceiptHtml;
    window.buildReceiptHtml = function (wb, isLoading) {
      let html = orig.apply(this, arguments);
      try {
        const seal = sigilDataUrl_(120);
        const badge =
          '<div style="position:absolute;left:12px;bottom:12px;width:64px;height:64px;opacity:0.92">' +
          '<img src="' + seal + '" style="width:64px;height:64px;display:block" alt="seal" />' +
          '</div>';
        if (html.indexOf('class="doc-print"') >= 0) {
          html = html.replace('class="doc-print"', 'class="doc-print" data-day-sigil="1"');
          html = html.replace('printShellClose_()', '') // no-op safety
          // insert before final closing of outer relative container
          html = html.replace(
            /(<div class="doc-print"[^>]*>)/,
            '$1<div style="position:relative">'
          );
          // simpler: append seal near end before last closing divs
          const inject = '<div style="text-align:left;padding:0 14px 10px"><img src="' + seal + '" style="width:58px;height:58px;opacity:.9" alt="نشان روز" /></div>';
          html = html.replace('</div></div>', inject + '</div></div>');
        }
      } catch (e) {}
      return html;
    };
    window.buildReceiptHtml.__sigil = true;
  }

  // Ceremony after successful waybill save
  function wrapSaveWaybill_() {
    if (typeof window.saveWaybill !== 'function' || window.saveWaybill.__sigil) return;
    const orig = window.saveWaybill;
    window.saveWaybill = function () {
      const before = (window.state && window.state.waybills && window.state.waybills.length) || 0;
      const r = orig.apply(this, arguments);
      try {
        const after = (window.state && window.state.waybills && window.state.waybills.length) || 0;
        if (after > before) {
          const wb = window.state.waybills[0];
          showCeremony_({
            title: 'حواله مهر شد',
            sub: 'نشان امروز روی مسیر چاپ این سند نشسته است',
            no: wb && wb.no
          });
        }
      } catch (e) {}
      return r;
    };
    window.saveWaybill.__sigil = true;
  }

  function boot_() {
    mountFab_();
    wrapPrintBuilders_();
    wrapSaveWaybill_();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot_);
  else boot_();
  // late wrap (app.js may define save later)
  setTimeout(wrapSaveWaybill_, 800);
  setTimeout(wrapPrintBuilders_, 800);
  setTimeout(wrapSaveWaybill_, 2000);
  setTimeout(wrapPrintBuilders_, 2000);

  window.showDaySigil = showCeremony_;
  window.daySigilDataUrl = sigilDataUrl_;
})();

