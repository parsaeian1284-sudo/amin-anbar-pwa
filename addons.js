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
    card.innerHTML = '<h3>🖼️ سربرگ و لوگو</h3><div style="font-size:11px;color:var(--muted);margin-bottom:6px">رنگ، فونت، لوگو و متن‌های سربرگ اصلی برنامه، جدول‌ها و گزارش‌ها.</div>';
    // فونت برنامه، فونت چاپ و دو رنگ کاربردی در جدول تنظیمات خودشان قرار دارند؛
    // نباید هنگام ساخت کارت سربرگ از جدول جدا شوند.
    const ids = ['setLetterLatin','setLetterSub','setHeaderMain','setHeaderSub','setFootLogo','setFootOpacity','setFootSize','setPrepSig','setStockSig'];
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
          if (!saveState()) { renderAll(); return; }
          LOGO_DATA = state.settings.logoData; renderAll(); toast('لوگوی سربرگ ذخیره شد'); e.target.value = '';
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
      '.fold>*:not(.foldHead){display:none} .fold.open>*:not(.foldHead){display:block} .foldHead{cursor:pointer;user-select:none;display:flex;justify-content:space-between;align-items:center} .foldHead::after{content:"▾";color:#000000;transition:transform .2s} .fold.open>.foldHead::after{transform:rotate(180deg)}' +
      '#smartSug{position:absolute;z-index:99999;background:var(--ds-surface);border:1px solid var(--ds-line);border-radius:10px;box-shadow:0 8px 20px rgba(0,0,0,.12);max-height:260px;overflow:auto;font-size:13px;direction:rtl} #smartSug div{padding:8px 10px;border-bottom:1px solid var(--ds-line);cursor:pointer} #smartSug div:hover,#smartSug div.on{background:var(--ds-surface-2)} #smartSug small{color:var(--muted);display:block}';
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
    sugBox.innerHTML = list.map((x, i) => '<div data-i="' + i + '" class="' + (i === 0 ? 'on' : '') + '">' + esc(x.it.name) + ' <span style="color:var(--text)">' + esc(x.it.size || '') + '</span> · گرید ' + esc(gradeShow(x.it.grade)) + '<small>کد ' + esc(x.it.code || '') + ' · موجودی ' + faNum(Math.round((x.it.stockM2 || 0) * 100) / 100, 2) + ' متر</small></div>').join('');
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
    const viewerMode = document.body.classList.contains('inventory-viewer-mode');
    const authenticated = document.body.classList.contains('manager-authenticated') || viewerMode;
    let card = $('cloudSettingsCloudCard');
    if (viewerMode) {
      const viewer = $('inventoryViewer');
      if (viewer && panel.parentElement !== viewer) viewer.insertBefore(panel, viewer.firstChild);
      if (card) card.remove();
    } else if (authenticated) {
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
    if (loaded <= 0) return { k: 'بارگیری‌نشده', c: 'var(--ds-muted)' };
    if (loaded >= total) return { k: 'کامل‌بارگیری', c: 'var(--ds-ok)' };
    return { k: 'نیمه‌بارگیری', c: 'var(--ds-warn)' };
  };
  const sameTrip = (a, b) => a.plate && b.plate && a.plate === b.plate && a.driver === b.driver && a.date === b.date && a.time === b.time;

  // ---- برگه‌ی جدا برای هر بارگیری ----
  window.loadingReceiptHtml_ = function (wb, trip) {
    const idx = (wb.trips || []).indexOf(trip);
    const td = 'border:1px solid #E1E5E1;padding:5px;text-align:center;font-size:12px';
    const th = 'border:1px solid #000000;padding:6px;background:#ffffff;color:#000000;font-size:12px';
    let missingTripRate = false;
    const rows = (trip.lines || []).map(l => {
      const it = (state.items || []).find(x => x.id === l.itemId) || {};
      const source = l.idx != null && Number.isInteger(Number(l.idx)) && (wb.items || [])[Number(l.idx)]?.itemId === l.itemId ? wb.items[Number(l.idx)] : null;
      const recordedRate = Number(source?.m2PerCarton) > 0 ? Number(source.m2PerCarton) : (Number(source?.m2) > 0 && Number(source?.cartons) > 0 ? Number(source.m2) / Number(source.cartons) : 0);
      if (!recordedRate) missingTripRate = true;
      const rate = recordedRate || (Number(it.m2PerCarton) || 0);
      const remain = l.remainingAfter == null ? '—' : faNum(l.remainingAfter, 0) + ' کارتن' + (l.reason ? ' · ' + esc(l.reason) : '');
      return '<tr><td style="' + td + '">' + esc(it.code || '') + '</td><td style="' + td + ';text-align:right">' + esc(it.name || '') + '</td><td style="' + td + '">' + esc(it.size || '') + '</td><td style="' + td + '">' + esc(gradeShow(it.grade)) + '</td><td style="' + td + '">' + faNum(l.cartons, 0) + '</td><td style="' + td + '">' + faNum(Math.round((Number(l.cartons) || 0) * rate * 100) / 100, 2) + '</td><td style="' + td + ';font-size:11px">' + remain + '</td></tr>';
    }).join('');
    const cnt = (trip.lines || []).reduce((s, l) => s + (Number(l.cartons) || 0), 0);
    const cumul = (wb.trips || []).slice(0, idx + 1).reduce((s, t) => s + (t.lines || []).reduce((a, l) => a + (Number(l.cartons) || 0), 0), 0);
    const total = (wb.items || []).reduce((s, l) => s + (Number(l.cartons) || 0), 0);
    const loadedAll = (wb.items || []).reduce((s, l) => s + (Number(l.loaded) || 0), 0);
    const st = wbStatus(wb);
    const info = (k, v) => '<div style="font-size:12px"><span style="color:var(--muted)">' + k + ':</span> <b>' + esc(v || '—') + '</b></div>';
    return '<div class="wb-paper wb-paper-out" style="font-family:Vazirmatn,Tahoma,sans-serif;direction:rtl;background:#ffffff;color:#000000;padding:10px">' +
      receiptHeaderHtml('برگه بارگیری', trip.date, 'تاریخ بارگیری', trip.time, false, true) +
      (missingTripRate ? '<div style="color:#9a3412;background:#fff7ed;padding:7px">هشدار: نرخ تاریخی برخی ردیف‌ها مشخص نیست؛ متراژ با نرخ فعلی محاسبه شده است.</div>' : '') +
      '<div style="display:flex;justify-content:space-between;margin:10px 2px;font-size:13px"><span>شماره حواله اصلی: <b>' + esc(wb.no) + '</b></span><span>برگه بارگیری: <b>' + esc(wb.no) + '-B' + faNum(idx + 1, 0) + '</b></span></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:4px 14px;border:1px solid #E1E5E1;border-radius:10px;padding:8px;margin-bottom:8px">' +
        info('مشتری', wb.customer) + info('تلفن مشتری', wb.phone) + info('شهر مقصد', wb.city) + info('همکار', wb.colleague) +
      '</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:4px 14px;border:1px solid #E1E5E1;border-radius:10px;padding:8px;margin-bottom:8px">' +
        info('راننده', trip.driver) + info('تلفن راننده', trip.phone) + info('شهر', trip.city) + info('نوع ماشین', trip.vt ? (vIcon(trip.vt) + ' ' + trip.vt) : '') +
        info('پلاک', trip.plate) + info('تحویل‌گیرنده', trip.receiver) + info('تاریخ و ساعت بارگیری', (trip.date || '') + ' ' + (trip.time || '')) + info('وضعیت حواله', st.k) +
      '</div>' +
      '<table style="width:100%;border-collapse:collapse"><thead><tr><th style="' + th + '">کد</th><th style="' + th + '">نام طرح</th><th style="' + th + '">سایز</th><th style="' + th + '">گرید</th><th style="' + th + '">کارتن این بارگیری</th><th style="' + th + '">متراژ این بارگیری</th><th style="' + th + '">مانده و دلیل</th></tr></thead><tbody>' + rows + '</tbody>' +
      '<tfoot><tr style="font-weight:700"><td colspan="4" style="' + td + '">جمع این بارگیری</td><td style="' + td + '">' + faNum(cnt, 0) + '</td><td style="' + td + '"></td><td style="' + td + '"></td></tr></tfoot></table>' +
      '<div style="margin-top:8px;font-size:12px;display:flex;gap:14px;flex-wrap:wrap"><span>جمع تا این ماشین: <b>' + faNum(cumul, 0) + '</b> از <b>' + faNum(total, 0) + '</b> کارتن</span><span>بارگیری‌شده کل: <b>' + faNum(loadedAll, 0) + '</b></span><span>باقی‌مانده: <b>' + faNum(Math.max(0, total - loadedAll), 0) + '</b> کارتن</span></div>' +
      '<div style="margin-top:22px;display:flex;justify-content:flex-start"><div style="width:260px;text-align:center"><div style="font-size:12px;font-weight:700">Driver / Receiver Signature</div>' +
        (trip.sig ? '<img src="' + trip.sig + '" style="height:70px;max-width:240px;margin-top:4px;background:#ffffff;filter:none">' + (trip.driver ? '<div style="font-size:12px;font-weight:700;margin-top:2px;color:#000000">' + esc(trip.driver) + '</div>' : '') : '<div style="height:70px"></div>') +
        '<div style="border-top:1px solid #000000;margin-top:4px;font-size:11px;padding-top:2px">امضای راننده / تحویل‌گیرنده</div></div></div>' +
      footLogoHtml() + '</div>';
  };
  window.printLoadingReceipt = function (wbId, tripId) {
    const wb = state.waybills.find(w => w.id === wbId), t = wb && (wb.trips || []).find(x => x.id === tripId); if (!t) return;
    printHtmlNow(loadingReceiptHtml_(wb, t));
  };
  window.pdfLoadingReceipt = function (wbId, tripId) {
    const wb = state.waybills.find(w => w.id === wbId), t = wb && (wb.trips || []).find(x => x.id === tripId); if (!t) return;
    const idx = wb.trips.indexOf(t);
    sharePdfFromHtml_(loadingReceiptHtml_(wb, t), 'برگه-بارگیری-' + wb.no + '-B' + (idx + 1) + '.pdf', 'برگه بارگیری ' + wb.no, null, { paper: true });
  };

  // ---- بلوک بارگیری‌ها در نمایش حواله: وضعیت، برگه‌ی جدا، و اطلاعات کامل‌تر ----
  window.tripBlockHtml_ = function (wb) {
    const trips = wb.trips || [];
    const rem = (wb.items || []).reduce((s, l) => s + Math.max(0, (Number(l.cartons) || 0) - (Number(l.loaded) || 0)), 0);
    const st = wbStatus(wb);
    return '<div style="border:1px solid var(--ds-gold);background:var(--ds-gold-soft);border-radius:12px;padding:10px;margin-bottom:10px">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap"><b style="color:var(--ds-gold-ink)">🚚 بارگیری‌ها (' + faNum(trips.length, 0) + ' ماشین)</b><span style="font-size:11px;padding:3px 8px;border-radius:99px;background:' + st.c + ';color:#fff">' + st.k + '</span></div>' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px"><span style="font-size:12px">باقی‌مانده برای بارگیری: <b>' + faNum(rem, 0) + '</b> کارتن</span><button class="btn btn-primary btn-sm" onclick="openTripModal(\'' + escJsAttr(wb.id) + '\')">+ ثبت بارگیری ماشین</button></div>' +
      (trips.length ? trips.map((t, i) => '<div style="margin-top:8px;padding:8px;background:var(--ds-surface);border-radius:10px;border:1px solid var(--ds-gold)">' +
        '<div style="display:flex;justify-content:space-between;font-size:12px"><b>' + vIcon(t.vt) + ' ماشین ' + faNum(i + 1, 0) + (t.vt ? ' · ' + esc(t.vt) : '') + '</b><span>' + esc(t.date || '') + ' ' + esc(t.time || '') + '</span></div>' +
        '<div style="font-size:12px;color:var(--ds-muted);margin-top:2px">راننده: ' + esc(t.driver || '—') + (t.phone ? ' · ' + esc(t.phone) : '') + ' · پلاک: ' + esc(t.plate || t.vehicle || '—') + (t.city ? ' · شهر: ' + esc(t.city) : '') + (t.receiver ? ' · تحویل‌گیرنده: ' + esc(t.receiver) : '') + '</div>' +
        '<div style="font-size:12px;margin-top:3px">' + (t.lines || []).map(l => { const item = (state.items || []).find(i => i.id === l.itemId) || {}; const pending = l.remainingAfter == null ? 0 : Number(l.remainingAfter); return '<div>' + esc(item.name || item.code || '') + ' × ' + faNum(l.cartons, 0) + ' کارتن' + (pending > 0 ? ' <span style="color:#92400e">(مانده: ' + faNum(pending, 0) + ')</span>' : '') + (l.reason ? ' <span style="color:var(--muted)">— ' + esc(l.reason) + '</span>' : '') + '</div>'; }).join('') + '</div>' +
        (t.sig ? '<div style="margin-top:4px"><img src="' + esc(t.sig) + '" style="height:44px;background:#fff;border:1px solid var(--ds-line);border-radius:6px">' + (t.driver ? '<div style="font-size:11px;color:#373737;margin-top:2px">امضای راننده: ' + esc(t.driver) + '</div>' : '') + '</div>' : '') +
        '<div style="display:flex;gap:6px;justify-content:flex-end;margin-top:6px"><button class="btn btn-outline btn-sm" onclick="printLoadingReceipt(\'' + escJsAttr(wb.id) + '\',\'' + escJsAttr(t.id) + '\')">🖨️ چاپ برگه</button><button class="btn btn-outline btn-sm" onclick="pdfLoadingReceipt(\'' + escJsAttr(wb.id) + '\',\'' + escJsAttr(t.id) + '\')">PDF و ارسال</button><button class="btn btn-outline btn-sm" onclick="deleteTrip_(\'' + escJsAttr(wb.id) + '\',\'' + escJsAttr(t.id) + '\')">حذف</button></div></div>').join('') : '<div style="font-size:12px;color:var(--muted);margin-top:6px">هنوز بارگیری ثبت نشده است.</div>') +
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
      '<div style="font-size:12px;color:var(--muted);margin:6px 0">' + faNum(list.length, 0) + ' راننده' + (fc || fv ? ' (با فیلتر)' : '') + '</div>' +
      (list.length ? list.map(d => '<div style="display:flex;gap:6px;align-items:center;padding:8px;margin-bottom:6px;background:var(--ds-surface);border-radius:10px;border:1px solid var(--ds-line)"><div style="flex:1"><b>' + esc(d.name) + '</b> <span style="color:var(--muted);font-size:12px">' + esc(d.phone || '') + '</span><div style="font-size:12px">' + vIcon(d.vt) + ' ' + esc(d.vt || '—') + ' · پلاک ' + esc(d.plate || '—') + ' · ' + esc(d.city || '—') + '</div></div><button class="btn btn-outline btn-sm" onclick="drvEdit(\'' + escJsAttr(d.id) + '\')">ویرایش</button><button class="btn btn-outline btn-sm" onclick="drvDelete(\'' + escJsAttr(d.id) + '\')">حذف</button></div>').join('') : '<div class="empty">راننده‌ای با این فیلتر پیدا نشد</div>');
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
  window.drvNew = function () { openModal_(drvForm({}), 'ثبت راننده', () => { const d = readDrvForm_(); if (!d) return false; drivers_().push(Object.assign({ id: uid() }, d)); if (!saveState()) return false; renderAll(); renderDriverRegistry(); toast('راننده ثبت شد'); return true; }); };
  window.drvEdit = function (id) { const d = drivers_().find(x => x.id === id); if (!d) return; openModal_(drvForm(d), 'ذخیره', () => { const v = readDrvForm_(); if (!v) return false; Object.assign(d, v); if (!saveState()) return false; renderAll(); renderDriverRegistry(); toast('ذخیره شد'); return true; }); };
  window.drvDelete = function (id) { if (!confirm('این راننده از دفترچه حذف شود؟ (بارگیری‌های قبلی دست‌نخورده می‌مانند)')) return; state.drivers = drivers_().filter(d => d.id !== id); if (!saveState()) { renderDriverRegistry(); return false; } renderAll(); renderDriverRegistry(); toast('حذف شد'); };
  function readDrvForm_() {
    const name = ($('dfName').value || '').trim(); if (!name) { toast('نام راننده را بنویسید'); return null; }
    return { name: name, phone: ($('dfPhone').value || '').trim(), city: ($('dfCity').value || '').trim(), vt: $('dfVt').value, plate: ($('dfPlate').value || '').trim() };
  }
  function openModal_(html, okLabel, onOk) {
    const ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(24,20,14,.5);z-index:100006;display:flex;align-items:flex-end;justify-content:center';
    ov.innerHTML = '<div style="background:var(--ds-surface);border-radius:18px 18px 0 0;padding:16px;width:100%;max-width:560px;max-height:92vh;overflow:auto;direction:rtl">' + html + '<div style="display:flex;gap:8px;margin-top:12px"><button class="btn btn-primary" id="mOk" style="flex:1">' + okLabel + '</button><button class="btn btn-outline" id="mNo" style="flex:1">انصراف</button></div></div>';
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
    if (wb.archived || (wb.kind || 'sale') !== 'sale') { toast('بارگیری فقط برای حوالهٔ فروش فعال مجاز است'); return; }
    const lines = (wb.items || []).map((l, idx) => ({ l, idx, rem: tripRemaining_(wb, idx) })).filter(x => x.rem > 0);
    if (!lines.length) { toast('همه کالاهای این حواله بارگیری شده‌اند'); return; }
    const __viewOv = (function () { const kids = document.body.children; for (let i = kids.length - 1; i >= 0; i--) { const el = kids[i]; if (el.tagName === 'DIV' && el.style && el.style.position === 'fixed' && (el.style.zIndex === '100003' || el.style.zIndex === '100005')) return el; } return null; })();
    const viewOv = __viewOv;
    const dOpts = '<option value="">— انتخاب راننده —</option>' + drivers_().map(d => '<option value="' + d.id + '">' + esc(d.name) + ' · ' + esc(d.plate || '') + ' · ' + esc(d.city || '') + '</option>').join('') + '<option value="__new">+ راننده جدید</option>';
    const ov = openModal_('<div style="font-weight:700;color:var(--text);font-size:16px">بارگیری ماشین — حواله ' + esc(wb.no) + '</div>' +
      '<select id="tpPick" style="margin-top:8px">' + dOpts + '</select>' +
      '<div id="tpNewBox" style="display:none;margin-top:8px;padding:8px;border:1px dashed var(--ds-line-2);border-radius:10px">' + drvForm({}) + '<label style="font-size:12px;display:flex;gap:6px;align-items:center;margin-top:6px"><input type="checkbox" id="tpSaveDrv" checked style="width:auto"> در دفترچه هم ذخیره شود</label></div>' +
      '<div id="tpInfo" style="font-size:12px;color:var(--muted);margin-top:6px"></div>' +
      '<div style="margin-top:8px;font-size:12px;color:var(--muted)">تعداد بارگیری این ماشین را برای هر کالا بنویسید:</div>' +
      lines.map(x => '<div class="tp-line" data-li="' + x.idx + '" style="padding:7px 0;border-bottom:1px solid var(--ds-line)"><div style="display:flex;gap:6px;align-items:center"><div style="flex:1;font-size:13px">' + esc(((state.items || []).find(i => i.id === x.l.itemId) || {}).name || x.l.name || '') + '<div class="muted">باقی‌مانده: ' + faNum(x.rem, 0) + ' کارتن</div></div><input class="tp-qty" type="number" min="0" max="' + x.rem + '" step="1" data-li="' + x.idx + '" value="0" style="width:90px"></div><label style="display:flex;align-items:center;gap:6px;font-size:11px;margin-top:4px"><input class="tp-check" type="checkbox" style="width:auto"> این ردیف را با حواله تطبیق کردم</label><input class="tp-reason" placeholder="در صورت باقی‌ماندن، دلیل را بنویسید" style="width:100%;margin-top:3px;font-size:11px"></div>').join(''), 'امضا و ثبت بارگیری', (ovx) => {
      const rows = Array.from(ovx.querySelectorAll('.tp-line'));
      const qtyOf = row => parseFloat(typeof toEnNum === 'function' ? toEnNum(row.querySelector('.tp-qty').value) : row.querySelector('.tp-qty').value);
      if (rows.some(row => (qtyOf(row) || 0) > 0 && !row.querySelector('.tp-check').checked)) { toast('ردیف‌هایی که بار می‌شوند را تیک تأیید بزنید'); return false; }
      const picks = []; let bad = false; let badNumber = false; let missingReason = false; const partial = [];
      rows.forEach(row => {
        const idx = Number(row.dataset.li), raw = qtyOf(row);
        if (!Number.isFinite(raw) || raw < 0) { badNumber = true; return; }
        const item = (state.items || []).find(i => i.id === wb.items[idx].itemId) || {};
        const lineSnapshot = wb.items[idx] || {};
        const unit = (row.querySelector('.tp-unit') || {}).value || 'carton';
        const n = unitToCartons_(item, raw, unit, lineSnapshot);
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
        trip.sig = sig; trip.receiver = String(window.__recvName || '').trim();
        wb.trips = wb.trips || [];
        picks.forEach(p => { wb.items[p.idx].loaded = (Number(wb.items[p.idx].loaded) || 0) + p.n; });
        wb.trips.push(trip);
        if (!saveState()) { toast('بارگیری ذخیره نشد؛ دوباره تلاش کنید'); return; }
        renderAll(); toast('بارگیری ثبت شد؛ خوشه خو 🚚');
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
      '<div><label>قیمت هر متر مربع (تومان)</label><input id="inPrice" type="text" inputmode="numeric" placeholder="۰"></div>' +
      '<div><label>ارزش کل خرید (تومان)</label><input id="inValue" type="text" inputmode="numeric" placeholder="محاسبه خودکار اگر خالی باشد"></div>';
    notes.parentElement.insertBefore(wrap, notes);
  }
  let editingIncId = null;
  function clearIncomingExtraFields_() {
    ['inPallets', 'inWeight', 'inPrice', 'inValue'].forEach(id => { const el = $(id); if (el) el.value = ''; });
  }
  function updateIncEditBanner_(rec) {
    const oldBar = $('incEditBanner');
    if (oldBar) oldBar.remove();
    if (!rec) return;
    const anchor = $('inNo') && $('inNo').closest('.card');
    if (!anchor) return;
    const bar = document.createElement('div');
    bar.id = 'incEditBanner';
    bar.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;margin:0 0 10px;border-radius:8px;background:var(--ds-warn-soft);border:1px solid var(--ds-line-2);color:var(--ds-warn412;font-size:12px';
    const lbl = document.createElement('span');
    lbl.textContent = 'در حال ویرایش رسید ورودی #' + (rec.no || '');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-outline btn-sm';
    btn.textContent = 'انصراف از ویرایش';
    btn.onclick = () => window.incCancelEdit();
    bar.appendChild(lbl);
    bar.appendChild(btn);
    const h3 = anchor.querySelector('h3');
    if (h3 && h3.nextSibling) anchor.insertBefore(bar, h3.nextSibling);
    else anchor.prepend(bar);
  }
  window.incCancelEdit = function () {
    editingIncId = null;
    updateIncEditBanner_(null);
    ['inNo', 'inSupplier', 'inDriver', 'inNotes'].forEach(id => { const el = $(id); if (el) el.value = ''; });
    clearIncomingExtraFields_();
    const itemsBox = $('inItems');
    if (itemsBox) { itemsBox.innerHTML = ''; if (typeof addIncomingItemRow === 'function') addIncomingItemRow(); }
    toast('ویرایش رسید لغو شد');
  };
  function fillIncomingForm_(rec) {
    addIncomingFields_();
    if ($('inNo')) $('inNo').value = rec.no || '';
    if ($('inDate')) { $('inDate').value = rec.date || todayISO(); if (typeof updateInDateLabel === 'function') updateInDateLabel(); }
    if ($('inSupplier')) $('inSupplier').value = rec.supplier || '';
    if ($('inNotes')) $('inNotes').value = rec.notes || '';
    if ($('inDriver')) $('inDriver').value = rec.driver || '';
    if ($('inPallets')) $('inPallets').value = rec.pallets || '';
    if ($('inWeight')) $('inWeight').value = rec.weight || '';
    if ($('inPrice')) $('inPrice').value = rec.price || '';
    if ($('inValue')) $('inValue').value = rec.value || '';
    if ($('inItems')) {
      $('inItems').innerHTML = '';
      (rec.items || []).forEach(l => {
        addIncomingItemRow();
        const row = $('inItems').lastElementChild;
        row.dataset.originalLine = JSON.stringify(l);
        const sel = row.querySelector('.in-item-select');
        if (sel) sel.value = l.itemId || '';
        const cInp = row.querySelector('.in-cartons');
        if (cInp) cInp.value = l.cartons != null ? l.cartons : '';
        const rateInp = row.querySelector('.in-m2c');
        if (rateInp) rateInp.value = Number(l.m2PerCarton) > 0 ? l.m2PerCarton : ((Number(l.m2) > 0 && Number(l.cartons) > 0) ? Number(l.m2) / Number(l.cartons) : '');
        const g = row.querySelector('.in-grade');
        if (g) g.value = l.grade || '';
      });
    }
  }
  window.incEdit = function (id) {
    const rec = (state.incomings || []).find(r => r.id === id); if (!rec) return;
    editingIncId = id;
    switchTab('inventory');
    const panel = $('inventoryEntryPanel');
    if (panel && panel.hidden) {
      panel.hidden = false;
      const btn = document.querySelector('#inventoryQuickTools .quick-tool-btn[data-panel="entry"]');
      if (btn) btn.setAttribute('aria-expanded', 'true');
    }
    fillIncomingForm_(rec);
    updateIncEditBanner_(rec);
    const inNoEl = $('inNo');
    if (inNoEl && inNoEl.scrollIntoView) { try { inNoEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {} }
    toast('ویرایش رسید #' + rec.no + ' — بعد از تغییر دوباره «ثبت حواله ورودی» را بزنید');
  };
  const __saveIncOrig = window.saveIncoming;
  window.saveIncoming = function () {
    const num = el => {
      const raw = typeof toEnNum === 'function' ? toEnNum(el && el.value) : (el && el.value);
      const v = parseFloat(raw);
      return Number.isFinite(v) && v > 0 ? v : 0;
    };
    for (const id of ['inPrice', 'inValue']) {
      const el = $(id), raw = String(el && el.value || '').trim();
      if (raw && typeof window.__parseTomanAmount_ === 'function' && window.__parseTomanAmount_(raw) === null) {
        toast('مبلغ رسید را با ارقام و جداکننده هزارگان معتبر وارد کنید'); return false;
      }
    }
    const wasEditing = !!editingIncId;
    const old = wasEditing && (state.incomings || []).find(r => r.id === editingIncId);
    if (wasEditing && !old) { editingIncId = null; updateIncEditBanner_(null); toast('رسید برای ویرایش پیدا نشد'); return false; }
    const readExtra = (id, key, parse) => {
      const el = $(id), raw = String(el && el.value || '').trim();
      if (wasEditing && !raw && old && old[key] != null) return old[key];
      return parse ? (parse(raw) || 0) : num(el);
    };
    const money = raw => typeof window.__parseTomanAmount_ === 'function' ? window.__parseTomanAmount_(raw) : num({ value: raw });
    const extra = {
      pallets: readExtra('inPallets', 'pallets'), weight: readExtra('inWeight', 'weight'),
      price: readExtra('inPrice', 'price', money), value: readExtra('inValue', 'value', money)
    };
    if (old && typeof incomingReversalBlockers_ === 'function') {
      const blockers = incomingReversalBlockers_(old.items, []);
      if (blockers.bad.length || blockers.unresolved.length) {
        toast(typeof incomingBlockMessage_ === 'function' ? incomingBlockMessage_(blockers) : 'ویرایش رد شد: موجودی فعلی از مقدار رسید قبلی کمتر است.');
        return false;
      }
    }
    window.__editingIncomingId = old ? old.id : null;
    window.__incomingExtra = extra;
    let ok = false;
    try { ok = __saveIncOrig(); } catch (e) { ok = false; }
    finally { window.__editingIncomingId = null; window.__incomingExtra = null; }
    if (!ok) return false;
    clearIncomingExtraFields_();
    if (wasEditing) {
      editingIncId = null;
      updateIncEditBanner_(null);
      renderAll();
      toast('رسید ورودی ویرایش شد — موجودی فقط به‌اندازه تغییر اصلاح شد');
    }
    return true;
  };

  function incomingRowsHtml_() {
    return (state.incomings || []).filter(r => !r.archived).slice(0, 40).map(r => {
      const c = (r.items || []).reduce((s, i) => s + (i.cartons || 0), 0), m = (r.items || []).reduce((s, i) => s + (i.m2 || 0), 0);
      const rid = escJsAttr(r.id);
      return '<div style="padding:8px;background:var(--ds-ok-soft);border-radius:10px;margin-bottom:6px;border:1px solid var(--ds-ok);font-size:12px"><b>#' + esc(r.no) + '</b> · ' + faDate(r.date) + (r.supplier ? ' · ' + esc(r.supplier) : '') + '<div>کارتن ' + faNum(c, 0) + ' · متراژ ' + faNum(m, 2) + (r.pallets ? ' · پالت ' + faNum(r.pallets, 0) : '') + (r.weight ? ' · وزن ' + faNum(r.weight, 0) + ' کیلو' : '') + (r.value ? ' · ارزش ' + faNum(r.value, 0) + ' ت' : '') + '</div><div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;margin-top:4px"><button class="btn btn-outline btn-sm" onclick="incView(\'' + rid + '\')">مشاهده/چاپ</button><button class="btn btn-outline btn-sm" onclick="incEdit(\'' + rid + '\')">ویرایش</button><button class="btn btn-outline btn-sm" onclick="archiveIncoming(\'' + rid + '\')">📁 به آرشیو</button><button class="btn btn-danger btn-sm" onclick="deleteIncoming(\'' + rid + '\')">حذف</button></div></div>';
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
    let tabRow = box.querySelector('#recTabRow');
    let searchEl = $('recSearch');
    let listBox = box.querySelector('#recArchiveList');
    if (!tabRow || !searchEl || !listBox) {
      box.innerHTML =
        '<div id="recTabRow" class="row" style="margin-bottom:8px">' +
          '<button id="recTabOut" type="button" class="btn" onclick="recSwitch(\'out\')">📦 خروجی</button>' +
          '<button id="recTabIn" type="button" class="btn" onclick="recSwitch(\'in\')">📥 ورودی</button>' +
        '</div>' +
        '<input id="recSearch" placeholder="جستجوی شماره، مشتری یا شرکت" style="margin-bottom:8px">' +
        '<div id="recArchiveList"></div>';
      searchEl = $('recSearch');
      listBox = box.querySelector('#recArchiveList');
      if (searchEl) searchEl.addEventListener('input', renderArchive);
    }
    const btnOut = box.querySelector('#recTabOut');
    const btnIn = box.querySelector('#recTabIn');
    if (btnOut) btnOut.className = 'btn ' + (recView === 'out' ? 'btn-primary' : 'btn-outline');
    if (btnIn) btnIn.className = 'btn ' + (recView === 'in' ? 'btn-primary' : 'btn-outline');

    const list = recEntries_(); const groups = {};
    list.forEach(e => { const k = jalaliYM(e.date); const key = k.y + '-' + String(k.m).padStart(2, '0'); (groups[key] = groups[key] || { y: k.y, m: k.m, items: [] }).items.push(e); });
    const keys = Object.keys(groups).sort().reverse();
    listBox.innerHTML = keys.length ? keys.map((k, i) => {
      const g = groups[k];
      return '<details' + (i === 0 ? ' open' : '') + ' style="background:var(--ds-surface);border:1px solid var(--ds-line);border-radius:12px;margin-bottom:8px;padding:8px"><summary style="cursor:pointer;font-weight:700;color:#000000">📁 ' + MONTHS[g.m - 1] + ' ' + faNum(g.y, 0) + ' <span style="font-weight:400;color:var(--muted);font-size:12px">(' + faNum(g.items.length, 0) + ' رسید)</span></summary>' +
        g.items.map(e => '<div style="display:flex;gap:6px;align-items:center;padding:6px 0;border-bottom:1px solid var(--ds-line);font-size:13px"><div style="flex:1"><b>#' + esc(e.no) + '</b> · ' + esc(e.who) + '<div style="font-size:11px;color:var(--muted)">' + faDate(e.date) + ' · ' + e.sub + '</div></div><button class="btn btn-outline btn-sm" data-rec-kind="' + esc(e.kind) + '" data-rec-id="' + esc(e.id) + '" onclick="recOpen(\'' + escJsAttr(e.kind) + '\',\'' + escJsAttr(e.id) + '\')">باز کردن</button></div>').join('') + '</details>';
    }).join('') : '<div class="empty">رسیدی پیدا نشد</div>';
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
    const H = window.whMapHelpers_;
    if (on) {
      try {
        if (H) {
          const cur = H.pref().orient;
          window.__whPrevOrient_ = cur === 'v' ? null : cur;
          if (cur !== 'v') { H.setPref({ orient: 'v' }); H.render(); }
        }
      } catch (e) {}
    } else if (window.__whPrevOrient_) {
      try { if (H) { H.setPref({ orient: window.__whPrevOrient_ }); H.render(); } } catch (e) {}
      window.__whPrevOrient_ = null;
    }
    document.body.classList.toggle('whFullMode', on);
    const bar = $('whFullBar'); if (bar) bar.style.display = on ? 'flex' : 'none';
    const host = document.getElementById('whMapBox');
    if (on) { if (document.documentElement.requestFullscreen) { try { document.documentElement.requestFullscreen().catch(() => {}); } catch (e) {} } }
    else if (document.fullscreenElement && document.exitFullscreen) { try { document.exitFullscreen().catch(() => {}); } catch (e) {} }
    if (host) host.scrollIntoView && host.scrollIntoView({ block: 'start' });
  };
  function mountFull_() {
    const sec = $('more-whmap'); if (!sec || $('whFullBtn')) return;
    try { const kids = sec.querySelectorAll('.card > div'); for (let i = 0; i < kids.length; i++) { const kd = kids[i]; if (kd.id !== 'whPanel' && kd.id !== 'whMapBox' && kd.id !== 'whUnplaced' && kd.querySelector('input,button,select')) kd.classList.add('wh-keep'); } } catch (e) {}
    const b = document.createElement('button'); b.id = 'whFullBtn'; b.className = 'btn btn-primary btn-block'; b.style.marginTop = '8px'; b.textContent = '⛶ نمایش تمام‌صفحه نقشه';
    b.onclick = window.whFullToggle; sec.querySelector('.card').appendChild(b);
    const bar = document.createElement('div'); bar.id = 'whFullBar';
    bar.style.cssText = 'display:none;position:fixed;top:0;left:0;right:0;z-index:100020;background:var(--ds-acc);color:var(--ds-on-acc);padding:8px 12px;justify-content:space-between;align-items:center';
    bar.innerHTML = '<b>نقشه انبار</b><button class="btn btn-outline btn-sm" style="background:var(--ds-surface)" onclick="whFullToggle()">خروج از تمام‌صفحه ✕</button>';
    document.body.appendChild(bar);
    const st = document.createElement('style');
    st.textContent = 'body.whFullMode header,body.whFullMode nav,body.whFullMode .bottom-nav,body.whFullMode #cloudPanel,body.whFullMode .tabs,body.whFullMode #toast-wrap{display:none!important}' +
      'body.whFullMode #tab-more{display:block!important}' +
      'body.whFullMode #more-whmap{display:block!important;position:fixed;inset:0;z-index:100015;background:var(--ds-bg);overflow:auto;padding:52px 6px 10px}' +
      'body.whFullMode #more-whmap .card{box-shadow:none;border:0}' +
      'body.whFullMode #more-whmap .card > h3,body.whFullMode #more-whmap .card > div:not(#whMapBox):not(#whPanel):not(.wh-keep){display:none}' +
      'body.whFullMode #whMapBox{display:block}' +
      'body.whFullMode #whMapBox svg{width:100%!important;height:auto!important;max-height:calc(100vh - 120px)!important;display:block;margin:0 auto}' +
      'body.whFullMode #whMapBox{scroll-margin-top:64px}' +
      'body.whFullMode #whFullBtn{display:none!important}' +
      'body.whFullMode #whPanel{display:block!important;position:fixed;left:8px;right:8px;bottom:8px;z-index:100016;background:var(--ds-surface);color:var(--text);border:1px solid var(--ds-line);border-radius:12px;padding:10px;margin:0;max-height:36vh;overflow:auto;box-shadow:0 -6px 20px rgba(0,0,0,.18)}' +
      'body.whFullMode #whUnplaced{display:none!important}';
    document.head.appendChild(st);
  }

  window.renderDriverRegistry = renderDriverRegistry; window.renderArchive = renderArchive;
  document.addEventListener('DOMContentLoaded', () => {
    addRegistryCard_(); addIncomingFields_(); mountArchive_(); mountFull_();
    const oldLoad = window.renderAll;
    window.renderAll = function () {
      const r = oldLoad.apply(this, arguments);
      try {
        const moreTab = $('tab-more');
        if (!moreTab || moreTab.classList.contains('active')) renderDriverRegistry();
        const wbTab = $('tab-waybills');
        if ($('recArchive') && (!wbTab || wbTab.classList.contains('active'))) renderArchive();
      } catch (e) {}
      return r;
    };
    const oldSt = window.switchTab;
    if (typeof oldSt === 'function' && !oldSt.__v28Wrapped) {
      window.switchTab = function (tab) {
        const r = oldSt.apply(this, arguments);
        try {
          if (tab === 'waybills') { mountArchive_(); renderArchive(); }
          if (tab === 'more') renderDriverRegistry();
          if (tab === 'inventory') addIncomingFields_();
        } catch (e) {}
        return r;
      };
      window.switchTab.__v28Wrapped = true;
    }
    const tabs = document.querySelectorAll('[onclick*="switchTab"]');
    tabs.forEach(t => t.addEventListener('click', () => setTimeout(() => { mountArchive_(); addIncomingFields_(); }, 0)));
  });
  // نمایش رسیدهای ورودی قابل ویرایش در تب رسیدها
  const __renderIncOrig = window.renderIncomings;
  window.renderIncomings = function () { try { __renderIncOrig(); } catch (e) {} const box = $('incEditList'); if (box) box.innerHTML = '<h4 style="margin:8px 0;font-size:13px;color:var(--text)">رسیدهای ورودی (مشاهده و ویرایش)</h4>' + (incomingRowsHtml_() || '<div class="empty">رسید ورودی نیست</div>'); };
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
    let ov = null; { const kids = document.body.children; for (let i = kids.length - 1; i >= 0; i--) { const el = kids[i]; if (el.tagName === 'DIV' && el.style && el.style.position === 'fixed' && el.style.zIndex === '100003' && el.querySelector('#wvClose')) { ov = el; break; } } } if (!ov || ov.querySelector('#wvDelete')) return;
    const close = ov.querySelector('#wvClose'); if (!close) return;
    const del = document.createElement('button'); del.id = 'wvDelete'; del.className = 'btn btn-outline'; del.style.cssText = 'flex:1;color:var(--ds-danger);border-color:#fca5a5'; del.textContent = '🗑️ حذف حواله';
    del.onclick = () => removeWaybillCompletely(id, () => ov.remove());
    close.parentElement.insertBefore(del, close);
  };

  // در بایگانی: کنار هر حواله‌ی خروجی، دکمه‌ی حذف
  function decorateArchive() {
    document.querySelectorAll('#recArchive button').forEach(b => {
      let id = (b.dataset && b.dataset.recKind === 'out') ? (b.dataset.recId || '') : '';
      if (!id) {
        const oc = b.getAttribute('onclick') || '';
        const m = oc.match(/recOpen\('out','([^']+)'\)/);
        if (m) id = m[1];
      }
      if (!id || (b.nextElementSibling && b.nextElementSibling.dataset && b.nextElementSibling.dataset.del)) return;
      const d = document.createElement('button'); d.className = 'btn btn-outline btn-sm'; d.dataset.del = '1'; d.style.cssText = 'color:var(--ds-danger);border-color:#fca5a5;margin-right:4px'; d.textContent = 'حذف';
      d.onclick = () => removeWaybillCompletely(id, () => { if (window.renderArchive) window.renderArchive(); });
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
    wb.archived = true; if (!saveState()) { renderAll(); return false; } renderAll(); toast('حواله به آرشیو منتقل شد');
  };
  window.restoreWaybill = function (id) {
    const wb = (state.waybills || []).find(w => w.id === id); if (!wb) return;
    wb.archived = false; if (!saveState()) { renderAll(); return false; } renderAll(); toast('حواله به فهرست برگشت');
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
    if (!saveState()) { if (typeof renderIncomings === 'function') renderIncomings(); if (typeof renderArchive === 'function') renderArchive(); return false; }
    if (typeof renderIncomings === 'function') renderIncomings();
    if (typeof renderArchive === 'function') renderArchive();
    if (typeof renderAll === 'function') renderAll();
    toast('حواله ورودی به آرشیو منتقل شد');
  };

  window.restoreIncoming = function (id) {
    const rec = (state.incomings || []).find(r => r.id === id);
    if (!rec) return;
    rec.archived = false;
    if (!saveState()) { if (typeof renderIncomings === 'function') renderIncomings(); if (typeof renderArchive === 'function') renderArchive(); return false; }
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
    const numTxt = (typeof window.digitText_ === 'function') ? window.digitText_ : (v => String(v));
    return '<div class="load-bar-meta"><span>' + label + '</span><span>' + numTxt(loaded) + ' / ' + numTxt(total) + ' کارتن (' + numTxt(pct) + '%)</span></div>' +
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
    b.innerHTML = '<svg class="ds-mic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" width="20" height="20"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21"/></svg>';
    b.onclick = () => voiceCommand();
    document.body.appendChild(b);
  }

  /* ========== ۱۳) لینک عمومی موجودی با انقضا ========== */
  function buildPublicPayload(hours) {
    const exp = Date.now() + hours * 3600 * 1000;
    const rows = (state.items || [])
      .filter(i => !i.archived && Number(i.stockM2) > 0)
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
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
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
        '<div style="font-size:12px;color:var(--muted);margin-bottom:6px">اعتبار: ' + hours + ' ساعت — فقط‌خواندنی — ' + payload.rows.length + ' کالا</div>' +
        '<input id="shareUrlOut" readonly value="' + url.replace(/"/g, '&quot;') + '" style="width:100%;font-size:11px;direction:ltr;text-align:left" />' +
        '<div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">' +
        '<button class="btn btn-primary btn-sm" type="button" onclick="copyShareLink()">کپی لینک</button>' +
        '<button class="btn btn-outline btn-sm" type="button" onclick="sharePublicLink()">اشتراک‌گذاری</button>' +
        '</div>' +
        '<div style="font-size:11px;color:var(--muted);margin-top:8px">توجه: اگر موجودی خیلی زیاد باشد لینک طولانی می‌شود. برای مخاطب دائمی از صفحه viewer با لاگین استفاده کنید.</div>';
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
    if (typeof syncThemeChrome_ === 'function') syncThemeChrome_();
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
      if (meta) meta.setAttribute('content', '#0B0A08');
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
        (arr.length > 8 ? '<div class="meta" style="padding:6px 0;color:var(--muted)">و ' + (arr.length - 8) + ' مورد دیگر…</div>' : '') +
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
        '<div style="margin-top:12px;font-weight:700;font-size:13px;color:var(--text)">اولویت بارگیری</div>' +
        listHtml(loads, '', wb => {
          const t = totalsOf(wb);
          const pct = t.totalCartons ? Math.round(t.totalLoaded / t.totalCartons * 100) : 0;
          return '<div class="tq-item">' +
            '<div><b>#' + esc(wb.no) + '</b> — ' + esc(wb.customer || '') +
            '<div class="meta">' + (typeof faDate === 'function' ? faDate(wb.date) : wb.date) +
            ' · مانده ' + t.remain + ' کارتن از ' + t.totalCartons + ' (' + pct + '%)</div></div>' +
            '<button class="btn btn-primary btn-sm" type="button" onclick="event.stopPropagation();switchTab(\'loading\');setTimeout(function(){ if(window.openLoadModal) openLoadModal(\'' + escJsAttr(wb.id) + '\'); else if(window.openTripModal) openTripModal(\'' + escJsAttr(wb.id) + '\'); }, 50)">بارگیری</button>' +
            '</div>';
        })
      ) : '<div style="margin-top:10px;font-size:13px;color:var(--ds-ok)">✓ حواله مانده‌داری برای بارگیری نیست</div>') +
      (lows.length ? (
        '<div style="margin-top:12px;font-weight:700;font-size:13px;color:var(--ds-danger)">کمبود موجودی</div>' +
        listHtml(lows, '', it => {
          const min = minFor(it);
          return '<div class="tq-item">' +
            '<div><b>' + esc(it.name) + '</b> <span class="meta">' + esc(it.code) + ' · ' + esc(it.size) + '</span>' +
            '<div class="meta">موجود ' + (typeof faNum === 'function' ? faNum(it.stockM2) : it.stockM2) +
            ' متر — حداقل ' + min + '</div></div>' +
            '<button class="btn btn-outline btn-sm" type="button" onclick="event.stopPropagation();goItem && goItem(\'' + escJsAttr(it.code) + '\')">برو</button>' +
            '</div>';
        })
      ) : '') +
      (unsigned.length ? (
        '<div style="margin-top:12px;font-size:12px;color:var(--ds-warn)">⚠ ' + unsigned.length + ' حواله باز بدون امضا</div>'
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
            '<div class="stat low-stat" style="cursor:pointer" onclick="showLowStockFilter()"><div class="val" style="color:var(--ds-danger)">' + lows + '</div><div class="lbl">کمبود</div></div>');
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
        '<div style="font-size:11px;color:var(--muted)">' + (c.city ? esc(c.city) + ' · ' : '') +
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
  const PIN_STORAGE_KEY = 'amin_ops_pin';
  const PIN_LABELS = {
    deleteWaybill: 'حذف حواله',
    deleteItem: 'حذف کالا',
    deleteIncoming: 'حذف رسید ورودی',
    deleteReturn: 'حذف برگشتی',
    removeWaybillCompletely: 'حذف کامل حواله',
    cloudPush: 'ارسال اطلاعات به سرور',
    clearAllData: 'پاک کردن همهٔ داده‌ها',
    restoreJSON: 'بازیابی فایل پشتیبان (JSON)',
    handleExcelImport: 'ورود موجودی از اکسل'
  };
  let __pinVerifiedDepth = 0;

  function normPinDigits_(s) {
    const raw = String(s == null ? '' : s).trim();
    if (typeof window.toEnNum === 'function') return window.toEnNum(raw).trim();
    return raw
      .replace(/[\u06F0-\u06F9]/g, d => String(d.charCodeAt(0) - 0x06F0))
      .replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x0660));
  }

  function sha256Hex_(str) {
    const bytes = (typeof TextEncoder !== 'undefined')
      ? new TextEncoder().encode(String(str))
      : Uint8Array.from(unescape(encodeURIComponent(String(str))), c => c.charCodeAt(0));
    const K = [
      0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
      0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
      0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
      0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
      0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
    ];
    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    const bitLen = bytes.length * 8;
    const padLen = ((bytes.length + 9 + 63) & ~63);
    const buf = new Uint8Array(padLen);
    buf.set(bytes);
    buf[bytes.length] = 0x80;
    const dv = new DataView(buf.buffer);
    dv.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
    dv.setUint32(padLen - 4, bitLen >>> 0, false);
    const W = new Uint32Array(64);
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let off = 0; off < padLen; off += 64) {
      for (let i = 0; i < 16; i++) W[i] = dv.getUint32(off + i * 4, false);
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
        const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ ((~e) & g);
        const t1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0;
        d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }
    return [h0, h1, h2, h3, h4, h5, h6, h7].map(v => v.toString(16).padStart(8, '0')).join('');
  }

  function safeEq_(a, b) {
    const sa = String(a || ''), sb = String(b || '');
    if (sa.length !== sb.length) return false;
    let diff = 0;
    for (let i = 0; i < sa.length; i++) diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
    return diff === 0;
  }

  function makePinSalt_() {
    const arr = new Uint8Array(12);
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
      window.crypto.getRandomValues(arr);
    } else {
      for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
    }
    return Array.from(arr, b => b.toString(16).padStart(2, '0')).join('');
  }

  function hashPin_(pin, salt) {
    const s = salt || makePinSalt_();
    return 'sha256$' + s + '$' + sha256Hex_(s + ':' + pin);
  }

  function getPin() {
    return localStorage.getItem(PIN_STORAGE_KEY) || '';
  }
  function setPin(pin) {
    if (!pin) localStorage.removeItem(PIN_STORAGE_KEY);
    else localStorage.setItem(PIN_STORAGE_KEY, hashPin_(normPinDigits_(pin)));
  }
  function verifyPin_(entered) {
    const stored = getPin();
    if (!stored) return true;
    const norm = normPinDigits_(entered);
    if (!norm) return false;
    if (stored.startsWith('sha256$')) {
      const parts = stored.split('$');
      if (parts.length !== 3 || !parts[1] || !parts[2]) return false;
      return safeEq_(sha256Hex_(parts[1] + ':' + norm), parts[2]);
    }
    // مهاجرت خودکار رمز متنی نسخه‌های قدیمی به هش SHA-256 پس از تأیید موفق
    if (safeEq_(norm, normPinDigits_(stored))) {
      try { setPin(norm); } catch (e) {}
      return true;
    }
    return false;
  }

  window.askOpsPin = function (title, onOk, onCancel) {
    const stored = getPin();
    if (!stored) return typeof onOk === 'function' ? onOk() : undefined; // بدون رمز ← اجرای هم‌زمان
    const ov = document.createElement('div');
    ov.className = 'pin-overlay';
    ov.innerHTML = '<div class="pin-box">' +
      '<div class="pin-title" style="font-weight:700;color:var(--text);margin-bottom:8px"></div>' +
      '<p style="font-size:13px;color:var(--muted);margin:0 0 10px">برای ادامه، رمز کوتاه انبار را وارد کنید.</p>' +
      '<input id="opsPinInput" type="password" inputmode="numeric" maxlength="8" placeholder="رمز" style="width:100%;padding:12px;font-size:18px;letter-spacing:4px;text-align:center" />' +
      '<div style="display:flex;gap:8px;margin-top:12px">' +
      '<button class="btn btn-primary" style="flex:1" id="opsPinOk">تأیید</button>' +
      '<button class="btn btn-outline" style="flex:1" id="opsPinCancel">انصراف</button></div></div>';
    const titleEl = ov.querySelector('.pin-title');
    if (titleEl) titleEl.textContent = String(title || 'تأیید عملیات');
    document.body.appendChild(ov);
    const input = ov.querySelector('#opsPinInput');
    setTimeout(() => { try { input.focus(); } catch (e) {} }, 50);
    const done = ok => {
      ov.remove();
      if (ok) { if (typeof onOk === 'function') onOk(); }
      else if (typeof onCancel === 'function') onCancel();
    };
    ov.querySelector('#opsPinCancel').onclick = () => done(false);
    ov.querySelector('#opsPinOk').onclick = () => {
      if (verifyPin_(input.value)) done(true);
      else { toast('رمز اشتباه است'); input.value = ''; input.focus(); }
    };
    input.addEventListener('keydown', e => { if (e.key === 'Enter') ov.querySelector('#opsPinOk').click(); });
    ov.addEventListener('click', e => { if (e.target === ov) done(false); });
  };

  function guard(fnName) {
    const orig = window[fnName];
    if (typeof orig !== 'function' || orig.__pinGuarded) return;
    const isFileEvent = fnName === 'restoreJSON' || fnName === 'handleExcelImport';
    window[fnName] = function () {
      const args = arguments;
      const self = this;
      if (!getPin() || __pinVerifiedDepth > 0) {
        return orig.apply(self, args);
      }
      const label = PIN_LABELS[fnName] || 'عملیات حساس';
      const fileInp = isFileEvent && args[0] && args[0].target ? args[0].target : null;
      return askOpsPin(
        'تأیید: ' + label,
        function () {
          __pinVerifiedDepth++;
          try { return orig.apply(self, args); }
          finally { __pinVerifiedDepth--; }
        },
        function () {
          if (fileInp && 'value' in fileInp) { try { fileInp.value = ''; } catch (e) {} }
        }
      );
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
      '<p style="font-size:12px;color:var(--muted);margin:0 0 8px">حذف اسناد/کالا، پاک‌سازی، بازیابی پشتیبان، ورود اکسل و ارسال به سرور با رمز کوتاه محلی (هش SHA-256) محافظت می‌شود. رمز فقط روی همین دستگاه است.</p>' +
      '<div style="font-size:13px;margin-bottom:8px">وضعیت: <b id="opsPinStatus">' + (has ? 'فعال' : 'خاموش') + '</b></div>' +
      '<div class="row"><input id="opsPinNew" type="password" inputmode="numeric" maxlength="8" placeholder="رمز جدید (۴ تا ۸ رقم)" /></div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">' +
      '<button class="btn btn-primary btn-sm" type="button" onclick="saveOpsPin()">ذخیره رمز</button>' +
      '<button class="btn btn-outline btn-sm" type="button" onclick="clearOpsPin()">خاموش کردن</button></div>';
    tab.appendChild(card);
  }

  window.saveOpsPin = function () {
    const v = normPinDigits_($('opsPinNew') && $('opsPinNew').value || '');
    if (!/^\d{4,8}$/.test(v)) { toast('رمز باید ۴ تا ۸ رقم باشد'); return; }
    const commit = function () {
      setPin(v);
      if ($('opsPinNew')) $('opsPinNew').value = '';
      const st = $('opsPinStatus'); if (st) st.textContent = 'فعال';
      toast('قفل عملیات فعال شد');
    };
    if (getPin()) askOpsPin('تأیید رمز فعلی برای تغییر رمز', commit);
    else commit();
  };
  window.clearOpsPin = function () {
    if (!getPin()) { toast('قفل عملیات از قبل خاموش است'); return; }
    askOpsPin('تأیید رمز فعلی برای خاموش کردن قفل', function () {
      if (!confirm('قفل عملیات خاموش شود؟')) return;
      setPin('');
      const st = $('opsPinStatus'); if (st) st.textContent = 'خاموش';
      toast('قفل خاموش شد');
    });
  };

  function applyGuards() {
    [
      'deleteWaybill', 'deleteItem', 'deleteIncoming', 'deleteReturn',
      'removeWaybillCompletely', 'cloudPush',
      'clearAllData', 'restoreJSON', 'handleExcelImport'
    ].forEach(guard);
  }

  /* ---------- wire renderAll / switchTab ---------- */
  function wrapAll() {
    const orig = window.renderAll;
    if (typeof orig === 'function' && !orig.__tqWrapped) {
      window.renderAll = function () {
        const r = orig.apply(this, arguments);
        try {
          const invTab = $('tab-inventory');
          if (!invTab || invTab.classList.contains('active')) {
            renderTodayQueue(); highlightLowStockRows();
          }
        } catch (e) {}
        return r;
      };
      window.renderAll.__tqWrapped = true;
    }
    const st = window.switchTab;
    if (typeof st === 'function' && !st.__tqWrapped) {
      window.switchTab = function (tab) {
        const r = st.apply(this, arguments);
        try {
          if (tab === 'inventory') { renderTodayQueue(); highlightLowStockRows(); }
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

/* --- addon: UI polish icons on cards (v5.18: یک خانوادهٔ آیکون SVG یکدست به‌جای ایموجی) --- */
(function () {
  const P = {
    clipboard: '<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9.5 4h5v2.5h-5zM9 13.5l2 2 4-4"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
    map: '<path d="M9 4L3 6.5v13L9 17l6 3 6-2.5v-13L15 7zM9 4v13M15 7v13"/>',
    download: '<path d="M12 4v10M8 10.5l4 4 4-4"/><path d="M4 15v3a2 2 0 002 2h12a2 2 0 002-2v-3"/>',
    box: '<path d="M3.5 7.5L12 3l8.5 4.5v9L12 21l-8.5-4.5z"/><path d="M3.5 7.5L12 12l8.5-4.5M12 12v9"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    home: '<path d="M3 9.5L12 4l9 5.5V20a1 1 0 01-1 1H4a1 1 0 01-1-1V9.5z"/><path d="M9 21V12h6v9"/>',
    doc: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M12 8v8M8 12h8"/>',
    truck: '<path d="M3 17h13l3-7H7l-1.5 4"/><circle cx="7.5" cy="19.5" r="1.5"/><circle cx="15.5" cy="19.5" r="1.5"/><path d="M16 10V6h3"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    link: '<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',
    cloud: '<path d="M7 18a4 4 0 01-.5-7.97A5.5 5.5 0 0117 8.5 4.5 4.5 0 0117.5 18z"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
    save: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
    alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.4v.1"/>',
    book: '<path d="M6 4h12v16H6z"/><path d="M10 8h5M10 12h5"/>',
    user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0114 0"/>'
  };
  /* ترتیب مهم است: عنوان‌های خاص‌تر قبل از عمومی‌ترها */
  const TITLE_ICON = [
    ['حداقل موجودی', 'alert'], ['کار امروز', 'clipboard'], ['راهنمای جایگاه', 'compass'], ['نقشه', 'map'],
    ['ورود فایل', 'download'], ['حواله ورودی', 'box'], ['افزودن کالای دستی', 'plus'], ['موجودی', 'home'],
    ['حواله خروجی', 'doc'], ['حواله جدید', 'doc'], ['بارگیری', 'truck'], ['نمایش', 'sliders'], ['ظاهر', 'sliders'], ['فونت', 'sliders'],
    ['لینک عمومی', 'link'], ['قفل عملیات', 'lock'], ['اتصال آنلاین', 'cloud'], ['تنظیمات', 'gear'], ['پشتیبان', 'save'],
    ['دفترچه', 'book'], ['راننده', 'user']
  ];
  const svg = (k) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + P[k] + '</svg>';

  const LEAD = /^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\uFE0F\s]+/u;
  function stripLeadEmoji(root) {
    (root || document).querySelectorAll('.settings-group-title, .card > h3, .nh-more > summary, .chip').forEach(el => {
      const n = [...el.childNodes].find(x => x.nodeType === 3 && x.nodeValue.trim());
      if (n && LEAD.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(LEAD, '');
    });
  }

  function decorateCardTitles(root) {
    (root || document).querySelectorAll('.card > h3').forEach(h => {
      if (h.dataset.iconized) return;
      const text = (h.textContent || '').trim();
      const clean = text.replace(/^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\uFE0F\s]+/u, '');
      for (const [key, icon] of TITLE_ICON) {
        if (text.includes(key)) {
          h.textContent = clean;
          h.insertAdjacentHTML('afterbegin', '<span class="ds-ic">' + svg(icon) + '</span>');
          h.dataset.iconized = '1';
          return;
        }
      }
      if (clean !== text) { h.textContent = clean; }   /* ایموجی بدون آیکون هم‌ردیف حذف شود */
      h.dataset.iconized = '1';
    });
    stripLeadEmoji(root);
  }

  document.addEventListener('DOMContentLoaded', () => {
    decorateCardTitles();
    // observe dynamic cards
    const main = document.getElementById('main') || document.body;
    let decoSch = false;
    new MutationObserver((muts) => {
      if (!muts.some(m => [...m.addedNodes].some(n => n.nodeType === 1 && (n.tagName === 'H3' || (n.querySelector && n.querySelector('h3')))))) return;
      if (decoSch) return; decoSch = true;
      requestAnimationFrame(() => { decoSch = false; decorateCardTitles(main); });
    }).observe(main, { childList: true, subtree: true });
  });
})();

/* --- addon: settings declutter + accordion + search --- */
(function () {
  const $ = id => document.getElementById(id);

  /* ترتیب واحد و قطعی کارت‌های تنظیمات — همهٔ کارت‌های پویا (sfx، letter، pin، share، cloud)
     بعد از ساخته شدن با این لیست مرتب می‌شوند تا صداها و تم‌ها هرگز با بخش‌های دیگر قاطی نشوند. */
  const SETTINGS_GROUPS = [
    { title: '🔔 صداها و پیام‌ها', match: [
        c => c.id === 'sfxCard',
        c => /پیام‌ها و صدای|پیام و صدا/.test(cardHead_(c)),
        c => /لحن/.test(cardHead_(c))
    ]},
    { title: '🎨 ظاهر و تم', match: [
        c => /نمایش|ظاهر برنامه/.test(cardHead_(c)),
        c => c.id === 'fontColorCard',
        c => c.id === 'themePartsCard',
        c => c.id === 'letterCard'
    ]},
    { title: '🔐 عملیات و امنیت', match: [
        c => c.id === 'opsPinCard',
        c => c.id === 'sharePublicCard',
        c => c.id === 'cloudSettingsCloudCard'
    ]},
    { title: '🏭 مشخصات انبار', match: [
        c => /تنظیمات انبار|مشخصات انبار/.test(cardHead_(c))
    ]},
    { title: '💾 داده و پشتیبان', match: [
        c => c.id === 'backupStatus',
        c => /پشتیبان و داده/.test(cardHead_(c)),
        c => /بازبینی/.test(cardHead_(c))
    ]}
    // کارت‌های ناشناخته (مثل پابرگ نسخه) آخر می‌مانند
  ];

  function cardHead_(card) {
    const h = card.querySelector(':scope > h3, :scope > .foldHead');
    return h ? (h.textContent || '') : '';
  }

  /* اعمال ترتیب + درج تیتر هر گروه؛ idempotent و بدون دست زدن به شنونده‌ها/ مقادیر فیلدها */
  function applySettingsGroups(tab) {
    if (!tab) return;
    tab.querySelectorAll(':scope > .settings-group-title').forEach(el => el.remove());
    const ranked = Array.from(tab.querySelectorAll(':scope > .card')).map((card, seq) => {
      let key = Infinity;
      search: for (let g = 0; g < SETTINGS_GROUPS.length; g++) {
        const rules = SETTINGS_GROUPS[g].match;
        for (let r = 0; r < rules.length; r++) {
          if (rules[r](card)) { key = g * 100 + r; break search; }
        }
      }
      return { card, key, seq };
    });
    ranked.sort((a, b) => (a.key - b.key) || (a.seq - b.seq));
    let curGroup = -1;
    ranked.forEach(({ card, key }) => {
      const g = key === Infinity ? -1 : Math.floor(key / 100);
      if (g !== curGroup) {
        if (g >= 0) {
          const t = document.createElement('div');
          t.className = 'settings-group-title';
          t.textContent = SETTINGS_GROUPS[g].title;
          tab.appendChild(t);
        }
        curGroup = g;
      }
      tab.appendChild(card);
    });
  }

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
      // کارت بدون عنوان: پابرگ نسخه vs کارت وضعیت پشتیبان
      h = document.createElement('h3');
      h.textContent = /amin_v4/.test(card.textContent || '') ? 'ℹ️ درباره برنامه' : 'ℹ️ وضعیت پشتیبان';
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
    // تیتر گروه فقط وقتی دیده شود که دست‌کم یک کارت گروهش در نتیجه هست
    let header = null, visible = 0;
    const flush = () => { if (header) header.classList.toggle('settings-hidden', visible === 0); };
    Array.from(tab.children).forEach(node => {
      if (!(node instanceof Element)) return;
      if (node.classList.contains('settings-group-title')) { flush(); header = node; visible = 0; }
      else if (header && node.classList.contains('card') && !node.classList.contains('settings-hidden')) visible++;
    });
    flush();
  }

  function tidySettings() {
    const tab = $('tab-settings');
    if (!tab) return;
    ensureSearch();
    applySettingsGroups(tab);
    // fold / accordion all cards
    tab.querySelectorAll(':scope > .card').forEach(card => {
      makeAccordion(card);
      renameAndNote(card);
      // start collapsed
      card.classList.remove('open');
    });
    // هیچ بخشی خودکار باز نمی‌شود؛ همه جمع می‌مانند تا کاربر خودش باز کند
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
    // فقط وقتی کاربر به تب تنظیمات می‌رود مرتب می‌شود — نه با هر بار باز کردن برنامه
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
    if (/امین/.test(t)) return { name: 'انبار امین', sub: 'کاشی امین میبد', deep: '#000000', mid: '#000000' };
    return { name: 'انبار ستاره', sub: 'کاشی ستاره یزد', deep: '#000000', mid: '#000000' };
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
        const msx = (state.settings.minStock || {});
        const min = Math.max(Number(msx[i.size]) || 0, Number(msx['#' + (i.code || '')]) || 0);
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
    const logo = 'splash-logo.webp';
    const el = document.createElement('div');
    el.id = 'brandSplash';
    el.className = 'brand-splash';
    el.innerHTML =
      '<div class="bs-logo"><img alt="لوگوی انبار امین" src="' + (logo || '') + '"></div>';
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
    else if (c.openLoad > 0) messages.push(((typeof window.digitText_ === 'function') ? window.digitText_(c.openLoad) : c.openLoad) + ' حواله هنوز بارگیری کامل نشده.');
    if (c.lowN > 0) messages.push(c.lowN + ' قلم نزدیک اتمام است؛ برای سفارش از کارخانه چک کن.');
    if (!messages.length) messages.push('هنوز حرکت امروز ثبت نشده. اولین حواله یا ورودی را بزن تا امتیاز بالا برود.');

    const fa = (n) => (typeof faNum === 'function' ? faNum(n, 0) : String(n));
    box.innerHTML =
      '<h3>کار امروز انبار</h3>' +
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
        const inv = $('tab-inventory');
        if (!inv || inv.classList.contains('active')) refreshBrandUX();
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
      '<div class="dash-hero"><div class="dash-hero-top"><span class="dash-eyebrow">مرکز عملیات انبار</span><span class="dash-live"><i></i> زنده</span></div><h2>' + brandTitle() + '</h2><p>' + dateLabel + ' · نمای کلی موجودی، حواله و هشدارها</p><div class="dash-hero-foot"><span>امروز چه چیزی را جلو ببریم؟</span><button type="button" class="dash-assist-btn" onclick="var a=document.getElementById(\'aiFab\');if(a)a.click()">✦ راهنمای امین</button></div></div>' +
      '<div class="dash-quick-grid">' +
      '<button type="button" class="dash-quick quick-in" onclick="switchTab(\'inventory\');setTimeout(function(){var e=document.getElementById(\'inventoryEntryPanel\');if(e)e.scrollIntoView({behavior:\'smooth\',block:\'start\'});},80)"><span class="dash-quick-icon">↙</span><span><b>ورود کالا</b><small>ثبت رسید جدید</small></span></button>' +
      '<button type="button" class="dash-quick quick-out" onclick="switchTab(\'newwaybill\')"><span class="dash-quick-icon">↗</span><span><b>خروج کالا</b><small>حواله تازه</small></span></button>' +
      '<button type="button" class="dash-quick quick-scan" onclick="openScanner()"><span class="dash-quick-icon">⌗</span><span><b>اسکن سریع</b><small>پیدا کردن کالا</small></span></button>' +
      '<button type="button" class="dash-quick quick-map" onclick="switchTab(\'more\');setTimeout(function(){var e=document.getElementById(\'more-whmap\');if(e)e.scrollIntoView({behavior:\'smooth\',block:\'start\'});},80)"><span class="dash-quick-icon">⌖</span><span><b>نقشه انبار</b><small>جایگاه‌ها</small></span></button>' +
      '</div>' +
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
      const __m = document.getElementById('main');
      if (__m) [...__m.children].forEach(el => {
        if (el.classList.contains('tab-content')) return;
        if (tab === 'dashboard') { if (!el.hasAttribute('data-dash-hide')) el.setAttribute('data-dash-hide', '1'); el.style.display = 'none'; }
        else if (el.hasAttribute('data-dash-hide')) { el.removeAttribute('data-dash-hide'); el.style.display = ''; }
      });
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
      '<div style="font-size:12px;color:var(--muted);margin:8px 0">' + fa0(list.length) + ' راننده' + (fc||fv ? ' (فیلتر)' : '') + '</div>' +
      (list.length ? list.map(d => {
        const star = topIds.has(d.id);
        const phone = String(d.phone || '').replace(/[^0-9+*#()-]/g, '');
        const tel = phone ? ('tel:' + phone) : '';
        const sms = phone ? ('sms:' + phone) : '';
        const lastTxt = d._last
          ? ('آخرین بار: ' + (typeof faDate === 'function' ? faDate(d._last) : d._last) + (d._month ? ' · این ماه ' + d._month + ' سفر' : ''))
          : 'هنوز در بارگیری ثبت نشده';
        const did = typeof escJsAttr === 'function' ? escJsAttr(d.id) : esc_(d.id);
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
          (tel ? '<a class="btn btn-primary btn-sm" href="' + esc_(tel) + '">📞 تماس</a>' : '') +
          (sms ? '<a class="btn btn-outline btn-sm" href="' + esc_(sms) + '">💬 پیام</a>' : '') +
          '<button type="button" class="btn btn-outline btn-sm" onclick="copyDriverCard(\'' + did + '\')">کپی</button>' +
          '<button type="button" class="btn btn-outline btn-sm" onclick="drvEdit(\'' + did + '\')">ویرایش</button>' +
          '<button type="button" class="btn btn-outline btn-sm" onclick="drvDelete(\'' + did + '\')">حذف</button>' +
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

  // wrap saveState to pulse indicator only when save succeeds
  function hookSave() {
    const o = window.saveState;
    if (typeof o !== 'function' || o.__reliab) return;
    window.saveState = function () {
      const r = o.apply(this, arguments);
      if (r !== false) {
        window.__stateDirty = false;
        try { flashSaved(); } catch (e) {}
      } else {
        window.__stateDirty = true;
      }
      return r;
    };
    window.saveState.__reliab = true;
  }

  function flushStateIfDirty_() {
    let unsavedFlag = false;
    try { unsavedFlag = localStorage.getItem('amin_unsaved_v1') === '1'; } catch (e) {}
    if (!window.__stateDirty && !unsavedFlag) return;
    try { if (typeof saveState === 'function') saveState(); } catch (e) {}
  }

  // Service Worker update prompt
  function watchSW() {
    if (!('serviceWorker' in navigator)) return;
    let refreshing = false;
    let userApprovedUpdate = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing || !userApprovedUpdate) return;
      refreshing = true;
      window.location.reload();
    });

    const attach = (reg) => {
      if (!reg || reg.__swWatched) return;
      reg.__swWatched = true;
      const showBar = (worker) => {
        let bar = $('swUpdateBar');
        if (!bar) {
          bar = document.createElement('div');
          bar.id = 'swUpdateBar';
          bar.className = 'sw-update-bar';
          bar.innerHTML = '<span>نسخه جدید برنامه آماده است</span><button type="button" id="swUpdateBtn">بروزرسانی</button>';
          document.body.appendChild(bar);
        }
        const btn = bar.querySelector('#swUpdateBtn');
        if (btn) {
          btn.onclick = () => {
            userApprovedUpdate = true;
            if (worker && worker.state === 'installed') {
              try { worker.postMessage({ type: 'SKIP_WAITING' }); } catch (e) {}
              setTimeout(() => { if (!refreshing) { refreshing = true; window.location.reload(); } }, 800);
            } else {
              refreshing = true;
              window.location.reload();
            }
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
      setInterval(() => { try { reg.update().catch(err => console.warn('[SW] update check failed', err)); } catch (e) {} }, 15 * 60 * 1000);
    };

    navigator.serviceWorker.getRegistration().then(reg => {
      if (reg) attach(reg);
      else if (navigator.serviceWorker.ready) navigator.serviceWorker.ready.then(attach).catch(() => {});
    }).catch(err => console.warn('[SW] getRegistration failed', err));
  }

  // Online / offline
  window.addEventListener('offline', () => setOfflineUI(true));
  window.addEventListener('online', () => {
    setOfflineUI(false);
    try {
      if (typeof toast === 'function') toast('آنلاین شدید');
    } catch (e) {}
  });

  // When tab becomes visible again: quiet health check; when hidden: flush only if dirty/unsaved
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushStateIfDirty_();
      return;
    }
    if (document.visibilityState !== 'visible') return;
    if (!navigator.onLine) setOfflineUI(true);
    try {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.getRegistration().then(r => r && r.update().catch(() => {}));
      }
    } catch (e) {}
  });
  window.addEventListener('pagehide', flushStateIfDirty_);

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

/* v5.6: inventory actions appear only after a horizontal swipe on the item name. */
(function () {
  let sx = 0, sy = 0, activeRow = null, ignoreClickUntil = 0;
  document.addEventListener('click', function (e) {
    const td = e.target && e.target.closest && e.target.closest('#tab-inventory td');
    if (!td || Date.now() < ignoreClickUntil || e.target.closest('button,input,select,textarea,label')) return;
    const tr = td.parentElement;
    if (!tr || tr.parentElement.tagName !== 'TBODY' || td !== tr.children[1]) return;
    const id = tr.dataset.itemId;
    if (id && typeof itemKardex === 'function') itemKardex(id);
  });
  document.addEventListener('touchstart', e => {
    const tr = e.target.closest && e.target.closest('#tab-inventory tbody tr[data-item-id]');
    const td = e.target.closest && e.target.closest('#tab-inventory tbody td');
    if (!tr || !td || td !== tr.children[1] || e.target.closest('button,input,select,textarea,label')) { activeRow = null; return; }
    activeRow = tr; sx = e.touches[0].clientX; sy = e.touches[0].clientY;
  }, { passive: true });
  document.addEventListener('touchend', e => {
    if (!activeRow) return;
    const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    const tr = activeRow; activeRow = null;
    if (Math.abs(dx) < 58 || Math.abs(dy) > 34) return;
    ignoreClickUntil = Date.now() + 850;
    const id = tr.dataset.itemId, archived = tr.dataset.archived === 'true';
    if (!id) return;
    document.querySelectorAll('.swipe-strip').forEach(x => x.remove());
    const strip = document.createElement('tr'); strip.className = 'swipe-strip';
    const td = document.createElement('td'); td.colSpan = tr.children.length;
    td.innerHTML = archived
      ? '<div class="inventory-swipe-actions"><button class="btn btn-outline btn-sm" data-action="kardex">📒 کارتکس</button><button class="btn btn-gold btn-sm" data-action="restore">بازگردانی</button><button class="btn btn-outline btn-sm" data-action="close">بستن</button></div>'
      : '<div class="inventory-swipe-actions"><button class="btn btn-outline btn-sm" data-action="edit">✏️ ویرایش</button><button class="btn btn-outline btn-sm" data-action="kardex">📒 کارتکس</button><button class="btn btn-danger btn-sm" data-action="delete">🗑️ حذف</button><button class="btn btn-outline btn-sm" data-action="close">بستن</button></div>';
    strip.appendChild(td); tr.parentNode.insertBefore(strip, tr.nextSibling);
    td.querySelector('[data-action="edit"]')?.addEventListener('click', () => { strip.remove(); editItem(id); });
    td.querySelector('[data-action="kardex"]')?.addEventListener('click', () => { strip.remove(); itemKardex(id); });
    td.querySelector('[data-action="delete"]')?.addEventListener('click', () => { strip.remove(); deleteItem(id); });
    td.querySelector('[data-action="restore"]')?.addEventListener('click', () => { strip.remove(); restoreArchivedItem_(id); });
    td.querySelector('[data-action="close"]')?.addEventListener('click', () => strip.remove());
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
  const obs = new MutationObserver((muts) => {
    const relevant = muts.some(m => [...m.addedNodes].some(n => n.nodeType === 1 && (n.classList.contains('dash-kpi') || n.classList.contains('dash-section') || (n.querySelector && n.querySelector('.dash-kpi,.dash-section')))));
    if (!relevant || pending) return; pending = true; requestAnimationFrame(() => { pending = false; pruneDashboard(document.body); });
  });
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
      det.innerHTML = '<summary style="cursor:pointer;font-size:12px;color:var(--muted)">جزئیات بیشتر (اختیاری)</summary>';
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
      box.innerHTML = '<summary style="cursor:pointer;font-size:12px;color:var(--muted)">جزئیات رسید: پالت، وزن، قیمت و ارزش (اختیاری)</summary>';
      const grid = document.createElement('div'); grid.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px';
      box.appendChild(grid);
      HEAD_MORE.forEach(id => { const el = document.getElementById(id); if (!el) return; const holder = el.parentElement; if (holder && holder.parentElement && holder !== grid) grid.appendChild(holder); });
      const anchor = document.querySelector('#inItems') || null;
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(box, anchor);
    }
  }
  let scheduled = false;
  const run = () => { if (scheduled) return; scheduled = true; requestAnimationFrame(() => { scheduled = false; try { tidy(); } catch (e) {} }); };
  new MutationObserver((muts) => {
    if (muts.some(m => [...m.addedNodes].some(n => n.nodeType === 1 && (n.classList.contains('incoming-item-row') || (n.querySelector && n.querySelector('.incoming-item-row,#inPallets')))))) run();
  }).observe(document.body, { childList: true, subtree: true });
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
    sheet.style.cssText = 'display:none;position:fixed;inset:0;z-index:100040;background:var(--ds-bg);overflow:auto;direction:rtl;padding:12px 12px 90px';
    sheet.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><b style="font-size:17px;color:var(--text)">📦 ورود کالا</b><button type="button" id="entryClose" class="btn btn-outline">✕ بستن</button></div><div id="entryBody"></div>';
    document.body.appendChild(sheet);
    const body = sheet.querySelector('#entryBody');
    const openSheet = () => { Array.from(panel.children).forEach(c => body.appendChild(c)); panel.hidden = true; sheet.style.display = 'block'; sheet.scrollTop = 0; };
    const closeSheet = () => { Array.from(body.children).forEach(c => panel.appendChild(c)); sheet.style.display = 'none'; };
    btn.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); openSheet(); });
    sheet.querySelector('#entryClose').addEventListener('click', closeSheet);
    panel.hidden = true; done = true; return true;
  }
  const tryBuild = () => { try { build(); } catch (e) {} };
  const entryObs = new MutationObserver(() => { if (!done) tryBuild(); if (done) entryObs.disconnect(); });
  entryObs.observe(document.body, { childList: true, subtree: true });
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
  const iconObs = new MutationObserver(() => { if (sch) return; sch = true; requestAnimationFrame(() => { sch = false; iconize(); }); });
  const invTab = document.getElementById('tab-inventory');
  iconObs.observe(invTab || document.body, { childList: true, subtree: true });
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
  document.addEventListener('DOMContentLoaded', sfxCard); sfxCard();
  let sfxTries = 0; const sfxTimer = setInterval(() => { sfxCard(); if (document.getElementById('sfxCard') || ++sfxTries > 10) clearInterval(sfxTimer); }, 1000);
})();

/* v5.2: بارگیری با کارتن، متراژ یا برگ؛ همه به کارتن تبدیل می‌شوند (همان قاعده‌ی حواله) */
function unitToCartons_(item, v, unit, historicalLine) {
  const m = Number(historicalLine && historicalLine.m2PerCarton) || Number(item && item.m2PerCarton) || 0;
  const size = String(historicalLine && historicalLine.size || item && item.size || '');
  const n = parseFloat(typeof toEnNum === 'function' ? toEnNum(v) : v);
  if (!Number.isFinite(n) || n <= 0) return 0;
  if (unit === 'm2') return m > 0 ? +(n / m).toFixed(4) : 0;
  if (unit === 'sheet') {
    const sheet = (typeof sheetM2 === 'function') ? sheetM2(size) : 0;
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
  new MutationObserver((muts) => {
    if (!muts.some(m => [...m.addedNodes].some(n => n.nodeType === 1 && (n.classList.contains('tp-qty') || (n.querySelector && n.querySelector('.tp-qty')))))) return;
    if (sch) return; sch = true; requestAnimationFrame(() => { sch = false; addUnits(); });
  }).observe(document.body, { childList: true, subtree: true });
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
    btn.style.cssText = 'position:fixed;left:12px;bottom:78px;z-index:100060;background:var(--ds-gold-grad);color:var(--ds-on-gold);border:1px solid var(--ds-gold);border-radius:999px;padding:10px 16px;font:inherit;font-weight:800;box-shadow:0 8px 18px rgba(0,0,0,.28);display:none';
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

/* ===== v5.9.1 — بررسی سلامت داده‌ی انبار (فقط گزارش، بدون تغییر داده) ===== */
(function () {
  'use strict';
  const esc_ = s => (typeof esc === 'function' ? esc(s) : String(s == null ? '' : s));
  const num_ = (n, d = 0) => (typeof faNum === 'function' ? faNum(n, d) : String(n));
  const fa0_ = n => (typeof window.digitText_ === 'function' ? window.digitText_(String(Math.round(Number(n) || 0))) : String(Math.round(Number(n) || 0)));

  function rowHtml_(it) {
    const isErr = it.level === 'error';
    const bg = isErr ? 'var(--ds-danger-soft)' : 'var(--ds-warn-soft)';
    const bd = isErr ? 'var(--ds-danger)' : 'var(--ds-gold)';
    const tx = isErr ? 'var(--ds-danger)' : 'var(--ds-gold-ink)';
    return '<div style="padding:7px 9px;border-radius:8px;margin-bottom:6px;font-size:12px;line-height:1.9;background:' + bg + ';border:1px solid ' + bd + ';color:' + tx + '">' +
      (isErr ? '⛔ ' : '⚠️ ') + esc_(it.message) + '</div>';
  }

  window.runHealthCheck_ = function () {
    if (!window.Health || typeof window.Health.checkState !== 'function') {
      if (typeof toast === 'function') toast('ابزار بررسی آماده نیست؛ صفحه را یک بار ببندید و باز کنید');
      return;
    }
    let issues = [];
    try { issues = window.Health.checkState(state) || []; }
    catch (e) { if (typeof toast === 'function') toast('بررسی انجام نشد: ' + e.message); return; }

    const sum = window.Health.summarize(issues);
    const errors = issues.filter(i => i.level === 'error');
    const warns = issues.filter(i => i.level === 'warn');

    const body = sum.ok
      ? '<div style="background:var(--ds-ok-soft);border:1px solid var(--ds-ok);color:var(--ds-ok);border-radius:10px;padding:12px;font-size:13px;text-align:center">' +
        '✅ هیچ ایرادی پیدا نشد.<br><span style="font-size:12px">' + fa0_((state.items || []).length) + ' کالا · ' +
        fa0_((state.waybills || []).length) + ' حواله · ' + fa0_((state.incomings || []).length) + ' رسید ورودی بررسی شد.</span></div>'
      : '<div style="font-size:13px;margin-bottom:8px">' +
        (errors.length ? '<b class="hc-sum-err">' + fa0_(errors.length) + ' خطا</b>' : '') +
        (errors.length && warns.length ? ' · ' : '') +
        (warns.length ? '<b class="hc-sum-warn">' + fa0_(warns.length) + ' هشدار</b>' : '') + '</div>' +
        errors.map(rowHtml_).join('') + warns.map(rowHtml_).join('');

    const ov = document.createElement('div');
    ov.id = 'healthOv';
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:100030;display:flex;align-items:flex-end;justify-content:center';
    ov.innerHTML = '<div class="hc-panel" style="border-radius:18px 18px 0 0;padding:16px;width:100%;max-width:560px;max-height:88vh;overflow:auto;direction:rtl">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">' +
        '<b class="hc-title" style="font-size:15px">🩺 بررسی سلامت داده</b>' +
        '<button id="hcClose" class="btn btn-outline btn-sm" type="button">بستن</button></div>' +
      '<div class="hc-note" style="font-size:11px;margin-bottom:10px">فقط گزارش است — هیچ داده‌ای تغییر نکرد.</div>' +
      body + '</div>';
    document.body.appendChild(ov);
    const close = () => ov.remove();
    ov.querySelector('#hcClose').onclick = close;
    ov.addEventListener('click', e => { if (e.target === ov) close(); });
    try { if (typeof window.digitsLatin_ === 'function') window.digitsLatin_(ov); } catch (e) {}
  };
})();

/* --- addon: منوی سه‌خط سربرگ (جایگزین دکمهٔ گوشه/نوار پایین) --- */
(function () {
  function ready(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true });
    else fn();
  }
  ready(function () {
    const btn = document.getElementById('navToggle');
    const nav = document.getElementById('bottomNav');
    const backdrop = document.getElementById('navBackdrop');
    if (!btn || !nav) return;

    function setOpen(open) {
      nav.classList.toggle('open', open);
      document.body.classList.toggle('nav-open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (backdrop) backdrop.classList.toggle('show', open);
    }
    window.toggleAppNav = function () { setOpen(!nav.classList.contains('open')); };
    window.closeAppNav = function () { setOpen(false); };

    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      window.toggleAppNav();
    });
    if (backdrop) backdrop.addEventListener('click', function () { setOpen(false); });
    // انتخاب هر بخش، منو را می‌بندد
    nav.querySelectorAll('.nav-btn').forEach(function (b) {
      b.addEventListener('click', function () { setTimeout(function () { setOpen(false); }, 120); });
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setOpen(false); });
    document.addEventListener('click', function (e) {
      if (!nav.classList.contains('open')) return;
      if (nav.contains(e.target) || btn.contains(e.target)) return;
      setOpen(false);
    });
  });
})();


/* --- addon v5.18.1: دکمهٔ برگشت بین صفحه‌ها + دکمهٔ برگشت گوشی (Android/iOS) --- */
(function () {
  const stack = [];            /* صفحه‌هایی که از آن‌ها رد شده‌ایم */
  let cur = 'inventory', busy = false, histOK = true;

  function sync() {
    const b = document.getElementById('navBack');
    if (b) b.hidden = !(stack.length > 0 || cur !== 'inventory');
  }
  function go(tab) {          /* رفتن به صفحه بدون ثبت در پشته */
    const fn = window.switchTab;
    if (typeof fn !== 'function') return;
    busy = true;
    try { fn(tab); cur = tab; } finally { busy = false; }
    try { window.scrollTo(0, 0); } catch (e) {}
    sync();
  }
  function wrap() {
    const orig = window.switchTab;
    if (typeof orig !== 'function' || orig.__navBack) return;
    const w = function (tab) {
      const r = orig.apply(this, arguments);
      if (!busy && tab && tab !== cur) {
        stack.push(cur); if (stack.length > 30) stack.shift();
        cur = tab;
        if (histOK) { try { history.pushState({ amTab: tab }, ''); } catch (e) { histOK = false; } }
      }
      sync();
      return r;
    };
    w.__navBack = true;
    window.switchTab = w;
  }
  function back() {           /* یک قدم عقب؛ در پایان همیشه به «موجودی» */
    if (stack.length) go(stack.pop());
    else if (cur !== 'inventory') go('inventory');
  }
  window.goBackTab = function () {
    if (histOK && stack.length) { try { history.back(); return; } catch (e) { histOK = false; } }
    back();
  };
  window.addEventListener('popstate', function () { back(); });

  function init() {
    wrap();
    try { history.replaceState({ amTab: 'inventory' }, ''); } catch (e) { histOK = false; }
    const act = document.querySelector('.tab-content.active');
    if (act && act.id) cur = act.id.replace(/^tab-/, '') || 'inventory';
    sync();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

/* --- v5.18.3 (Setareh): انتخاب چرخشی شماره‌ی حواله + ورود دستی شماره‌ی قدیمی --- */
(function () {
  function ready(fn) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true }); else fn(); }
  const IH = 44;
  function wheel(items, selected, label) {
    const col = document.createElement('div'); col.className = 'pk-col';
    const lab = document.createElement('div'); lab.className = 'pk-lab'; lab.textContent = label || '';
    const list = document.createElement('div'); list.className = 'pk-list';
    items.forEach(function (t) { const d = document.createElement('div'); d.className = 'pk-item'; d.textContent = t; list.appendChild(d); });
    col.appendChild(lab); col.appendChild(list);
    col._value = function () { return Math.max(0, Math.min(items.length - 1, Math.round(list.scrollTop / IH))); };
    col._set = function (i) { list.scrollTop = i * IH; };
    requestAnimationFrame(function () { col._set(selected); });
    return col;
  }
  function sheet(title, cols, onOk) {
    const bg = document.createElement('div'); bg.className = 'pk-bg';
    const box = document.createElement('div'); box.className = 'pk-box';
    box.innerHTML = '<div class="pk-title"></div>';
    box.querySelector('.pk-title').textContent = title;
    const row = document.createElement('div'); row.className = 'pk-row';
    cols.forEach(function (c) { row.appendChild(c); });
    box.appendChild(row);
    const btns = document.createElement('div'); btns.className = 'pk-btns';
    const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'pk-cancel'; cancel.textContent = 'انصراف';
    const ok = document.createElement('button'); ok.type = 'button'; ok.className = 'pk-ok'; ok.textContent = 'تأیید';
    btns.appendChild(cancel); btns.appendChild(ok); box.appendChild(btns);
    bg.appendChild(box); document.body.appendChild(bg);
    requestAnimationFrame(function () { bg.classList.add('show'); });
    function close() { bg.classList.remove('show'); setTimeout(function () { bg.remove(); }, 180); }
    cancel.onclick = close;
    bg.addEventListener('click', function (e) { if (e.target === bg) close(); });
    ok.onclick = function () { onOk(); close(); };
    return { close: close, box: box };
  }
  function nextFromHint(inp) {
    const m = /(\d+)/.exec(inp.placeholder || '');
    return m ? parseInt(m[1], 10) : 1;
  }
  function openNumber(inp) {
    const next = nextFromHint(inp);
    const last = next - 1;
    const start = Math.max(1, last - 30), end = Math.max(next + 300, last + 300);
    const items = []; for (let n = start; n <= end; n++) items.push(String(n));
    const col = wheel(items, next - start, 'شماره حواله');
    let manual = null;
    sheet('شماره حواله', [col], function () {
      const typed = manual ? String(manual.value || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).trim() : '';
      inp.value = /^\d+$/.test(typed) ? typed : items[col._value()];
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    }).box.insertBefore((function () {
      const wrap = document.createElement('div'); wrap.className = 'pk-manual';
      wrap.innerHTML = '<label>یا شماره‌ی دلخواه (مثلاً حواله‌ی قدیمی)</label>';
      manual = document.createElement('input'); manual.type = 'text'; manual.inputMode = 'numeric'; manual.placeholder = 'مثلاً 1234';
      wrap.appendChild(manual); return wrap;
    })(), document.querySelector('.pk-bg .pk-btns'));
    setTimeout(function () { manual && manual.focus({ preventScroll: true }); }, 350);
  }
  ready(function () {
    const inp = document.getElementById('wbNo');
    if (!inp) return;
    inp.addEventListener('focus', function () { inp.blur(); openNumber(inp); });
  });
})();

/* (حذف شد: بازرنگ‌آمیزی دوره‌ای کبالت — پالت واحد design.css جایگزین است) --- */

/* --- addon: صفحه‌ی اصلی ورق‌زدنی (v6.3.2: نئون رنگی + صدا) --- */
(function () {
  function ready(fn) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true }); else fn(); }
  const EN = { 'حواله خروجی': 'OUTBOUND', 'حواله ورودی': 'INBOUND', 'بارگیری': 'LOADING', 'حواله‌های ثبت‌شده': 'ARCHIVE', 'موجودی': 'STOCK', 'گزارش روزانه': 'DAILY' };
  /* رنگ‌های نئونی قدیمی حذف شد — پالت واحد */
  const SUBS = { 'حواله خروجی': 'ثبت خروج کالا', 'حواله ورودی': 'خرید از شرکت / دستی', 'بارگیری': 'ماندهٔ بار امروز', 'حواله‌های ثبت‌شده': 'جستجو و چاپ', 'موجودی': 'متراژ، کارتن، پالت', 'گزارش روزانه': 'خلاصهٔ امروز' };
  const KEY = 'setareh_pager_sound';
  let ctx = null;
  function soundOn() { return localStorage.getItem(KEY) !== '0'; }
  function beep(freq, dur, type) {
    if (!soundOn()) return;
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume();
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.16, ctx.currentTime + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + dur + 0.02);
    } catch (e) {}
  }
  ready(function () {
    document.querySelectorAll('.card').forEach(function (c) {
      if (/کار امروز انبار/.test(c.textContent) && !c.closest('nav.nh')) c.classList.add('home-today');
    });
    const grid = document.querySelector('nav.nh .nh-grid');
    if (!grid) return;
    const rowEl = document.querySelector('nav.nh .nh-row');
    if (rowEl && rowEl.parentElement !== grid) grid.appendChild(rowEl);
    const tiles = [...grid.children];
    tiles.forEach(function (t) {
      const lbl = (t.querySelector('.nh-t') || t).textContent.trim();
      t.style.setProperty('--n', 'var(--ds-acc)');
      if (!t.querySelector('.nh-sub')) {
        const sp = document.createElement('span'); sp.className = 'nh-sub'; sp.textContent = SUBS[lbl] || '';
        (t.querySelector('.nh-t') || t).insertAdjacentElement('afterend', sp);
      }
      if (!t.querySelector('.nh-en')) {
        const en = document.createElement('span'); en.className = 'nh-en'; en.textContent = EN[lbl] || 'SETAREH';
        t.insertBefore(en, t.firstChild);
      }
    });
    const bar = document.createElement('div'); bar.className = 'pager-bar';
    const dots = document.createElement('div'); dots.className = 'pager-dots';
    tiles.forEach(function () { dots.appendChild(document.createElement('i')); });
    const sbtn = document.createElement('button'); sbtn.type = 'button'; sbtn.className = 'pager-sound';
    function paintSound() { sbtn.textContent = soundOn() ? 'صدا' : 'ساکت'; sbtn.setAttribute('aria-label', soundOn() ? 'خاموش کردن صدا' : 'روشن کردن صدا'); }
    sbtn.addEventListener('click', function () { localStorage.setItem(KEY, soundOn() ? '0' : '1'); paintSound(); beep(880, 0.08); });
    paintSound();
    bar.appendChild(dots); bar.appendChild(sbtn);
    const hint = document.createElement('p'); hint.className = 'deck-hint'; hint.textContent = 'کارت را بچرخانید، سپس کارت روبرو را لمس کنید';
    grid.insertAdjacentElement('afterend', bar);
    bar.insertAdjacentElement('afterend', hint);
    let last = -1;
    function update() {
      const r = grid.getBoundingClientRect(); const cx = r.left + r.width / 2; let bi = 0, bd = 1e9;
      tiles.forEach(function (t, i) {
        const b = t.getBoundingClientRect(); const d = Math.abs(b.left + b.width / 2 - cx);
        if (d < bd) { bd = d; bi = i; }
        const k = Math.max(0, 1 - d / (r.width * 0.55));
        const ang = Math.max(-1, Math.min(1, (b.left + b.width / 2 - cx) / (b.width * 0.85)));
        t.style.setProperty('--k', k.toFixed(3));
        t.style.setProperty('--ang', ang.toFixed(3));
      });
      tiles.forEach(function (t, i) { t.classList.toggle('is-front', i === bi); });
      [...dots.children].forEach(function (x, i) { x.classList.toggle('on', i === bi); x.style.background = ''; });
      if (bi !== last) { if (last !== -1) beep(520 + bi * 90, 0.07, 'triangle'); last = bi; }
    }
    grid.addEventListener('scroll', function () { requestAnimationFrame(update); }, { passive: true });
    window.addEventListener('resize', update);
    tiles.forEach(function (t) {
      t.addEventListener('click', function (e) {
        if (!t.classList.contains('is-front')) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          t.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
          return;
        }
        beep(880, 0.12, 'sine');
      }, true);
    });

    /* موجودی: بخش پایین صفحه به‌جای ماندن روی صفحه‌ی اصلی، با کاشی «موجودی» باز می‌شود */
    const invTab = document.getElementById('tab-inventory');
    const backBtn = document.getElementById('navBack');
    if (invTab) {
      [...invTab.children].forEach(function (c) {
        if (c.matches('nav.nh, details.nh-more, .home-today, .ds-banner, #seasonBanner')) return;
        c.classList.add('inv-part');
      });
    }
    tiles.forEach(function (t) {
      const lbl = (t.querySelector('.nh-t') || t).textContent.trim();
      if (lbl !== 'موجودی') return;
      t.removeAttribute('onclick');
      t.addEventListener('click', function (e) {
        if (!t.classList.contains('is-front')) {
          e.preventDefault();
          e.stopPropagation();
          t.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
          return;
        }
        document.body.classList.add('inv-open');
        if (backBtn) backBtn.hidden = false;
        const first = invTab && invTab.querySelector('.inv-part');
        if (first) first.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
    document.addEventListener('click', function (e) {
      if (!document.body.classList.contains('inv-open')) return;
      if (!e.target.closest || !e.target.closest('#navBack')) return;
      e.stopImmediatePropagation(); e.preventDefault();
      document.body.classList.remove('inv-open'); document.body.classList.remove('stock-open');
      if (backBtn) backBtn.hidden = true;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, true);
    requestAnimationFrame(function () { grid.style.scrollBehavior = 'auto'; grid.scrollLeft = 0; update(); });
    update();
    dots.addEventListener('click', function (e) {
      const i = [...dots.children].indexOf(e.target); if (i < 0) return;
      tiles[i].scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    });
  });
})();


/* --- v5.18.6: سربرگ صفحه‌ی اصلی مثل ستاره (لوگوی الماس امین + HOLDING SAMAN + نام لاتین) --- */
(function () {
  function ready(fn) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true }); else fn(); }
  ready(function () {
    const inv = document.getElementById('tab-inventory') || document.getElementById('tab-dashboard');
    if (!inv || inv.querySelector('.amin-hero')) return;
    const hero = document.createElement('div');
    hero.className = 'amin-hero';
    hero.innerHTML = '<img class="amin-hero-logo" src="./amin-emblem.png" alt="" />' +
      '<p class="amin-hero-hold">HOLDING SAMAN</p>' +
      '<h1 class="amin-hero-name">ANBAR KASHI AMIN</h1>';
    inv.insertBefore(hero, inv.firstChild);
  });
})();

/* --- v5.18.8: چیدمان لوزی دور دایره؛ با لمس، کاشی به مرکز بزرگ می‌شود و بعد وارد بخش می‌شود --- */
(function () {
  function ready(fn) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true }); else fn(); }
  ready(function () {
    const home = document.getElementById('tab-inventory'); if (!home) return;
    const grid = home.querySelector('nav.nh .nh-grid') || document.querySelector('nav.nh .nh-grid');
    if (!grid || home.querySelector('.orbit')) return;
    const src = [...document.querySelectorAll('nav.nh .nh-tile, nav.nh .nh-row')];
    if (!src.length) return;
    const orbit = document.createElement('div'); orbit.className = 'orbit';
    orbit.innerHTML = '<div class="orbit-ring"></div><div class="orbit-core"></div>';
    const pos = ['n', 'e', 's', 'w', 'x'];
    src.slice(0, 5).forEach(function (t, idx) {
      const lbl = (t.querySelector('.nh-t') || t).textContent.trim();
      const ico = t.querySelector('.nh-ico') ? t.querySelector('.nh-ico').innerHTML : '';
      const act = t.getAttribute('onclick') || '';
      const b = document.createElement('button'); b.type = 'button';
      b.className = 'orbit-item orbit-' + (pos[idx] || 'x');
      b.innerHTML = '<span class="orbit-ico">' + ico + '</span><span class="orbit-lbl">' + lbl + '</span>';
      b.addEventListener('click', function () {
        orbit.classList.add('picked'); b.classList.add('chosen');
        setTimeout(function () { try { new Function(act)(); } catch (e) {} setTimeout(function () { orbit.classList.remove('picked'); b.classList.remove('chosen'); }, 400); }, 420);
      });
      orbit.appendChild(b);
    });
    grid.style.display = 'none';
    const dots = document.querySelector('.pager-bar'); if (dots) dots.style.display = 'none';
    grid.insertAdjacentElement('afterend', orbit);
  });
})();

/* --- v5.18.29: لوزی‌ها جمع‌وجورتر (بازسازی از بستهٔ Drive؛ اندازه و جای لوزی‌ها در tools/design.src.css است و ساختار .orbit2-ico/.orbit2-lbl به‌عنوان فرزند مستقیم لوزی برای وسط‌چینی دقیق لازم است) --- */
/* --- v5.18.10: چیدمان لوزی‌ها + MFS محو + تپ = MFS بزرگ و ورود + فوتر نسخه/گروه --- */
(function () {
  function ready(fn) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true }); else fn(); }
  const LAYOUT = [
    { key: 'حواله خروجی', pos: 'c' },
    { key: 'بارگیری', pos: 'tr' },
    { key: 'حواله‌های ثبت‌شده', pos: 'tl' },
    { key: 'موجودی', pos: 'br' },
    { key: 'گزارش روزانه', pos: 'bl' },
    { key: 'حواله ورودی', pos: 'st' },
    { key: 'منو', pos: 'sb' },
  ];
  function findAction(key) {
    const tiles = [...document.querySelectorAll('#tab-inventory nav.nh .nh-tile, #tab-inventory nav.nh .nh-row, #tab-inventory .nh-tile, #tab-inventory .nh-row')];
    const t = tiles.find(function (x) { return ((x.querySelector('.nh-t') || x).textContent || '').trim() === key; });
    return t ? t.getAttribute('onclick') || '' : null;
  }
  function spinThen(el, done) {
    if (el.classList.contains('spinning')) return;
    el.classList.add('spinning');
    setTimeout(function () { el.classList.remove('spinning'); done(); }, 520);
  }
  function pop(label, after) {
    const ov = document.createElement('div'); ov.className = 'mfs-pop';
    ov.innerHTML = '<img src="./brand-mfs.png" alt="">';
    document.body.appendChild(ov);
    requestAnimationFrame(function () { ov.classList.add('show'); });
    setTimeout(function () { ov.classList.add('out'); setTimeout(function () { ov.remove(); if (after) after(); }, 260); }, 620);
  }
  ready(function () {
    const home = document.getElementById('tab-inventory'); if (!home) return;
    // کاشی‌های اصلی را از کد اصلی بگیر
    const old = home.querySelector('.orbit'); if (old) old.remove();
    const orbit = document.createElement('div'); orbit.className = 'orbit2';
    LAYOUT.forEach(function (it) {
      const b = document.createElement('button'); b.type = 'button';
      b.className = 'orbit2-item p-' + it.pos;
      const lbl = it.key === 'منو' ? 'منو' : it.key;
      let ico = '';
      const src = [...document.querySelectorAll('#tab-inventory .nh-tile, #tab-inventory .nh-row')].find(function (x) { return ((x.querySelector('.nh-t') || x).textContent || '').trim() === it.key; });
      if (src && src.querySelector('.nh-ico')) ico = src.querySelector('.nh-ico').innerHTML;
      if (it.key === 'منو') ico = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
      b.innerHTML = '<span class="orbit2-ico">' + ico + '</span><span class="orbit2-lbl">' + lbl + '</span>';
      b.addEventListener('click', function () {
        if (it.key === 'منو') { const t = document.getElementById('navToggle'); pop('', function () { t && t.click(); }); return; }
        if (it.key === 'حواله ورودی') { spinThen(b, function () { const el = [...document.querySelectorAll('#tab-inventory h3')].find(function (x) { return /حواله ورودی/.test(x.textContent); }); const card = el && el.closest('.card'); const main = document.getElementById('main') || document.querySelector('.main'); if (card) { const more = card.closest('details.nh-more'); if (more) { more.setAttribute('open', ''); more.style.setProperty('display', 'block', 'important'); } document.body.classList.add('inv-open'); const bk = document.getElementById('navBack'); if (bk) bk.hidden = false; card.style.setProperty('display', 'block', 'important'); try { if (main && main.scrollTo) { const tr = card.getBoundingClientRect(), mr = main.getBoundingClientRect(); main.scrollTo({ top: main.scrollTop + (tr.top - mr.top) - 110, behavior: 'smooth' }); } } catch (e) {} const inp = document.getElementById('inNo'); if (inp) setTimeout(function () { try { inp.focus(); } catch (e) {} }, 80); } }); return; }
        const src = [...document.querySelectorAll('nav.nh .nh-tile, nav.nh .nh-row')].find(function (x) { return ((x.querySelector('.nh-t') || x).textContent || '').trim() === it.key; });
        const act = src ? (src.getAttribute('onclick') || '') : '';
        spinThen(b, function () {
          const m = /switchTab\('([a-z]+)'\)/.exec(act);
          if (m && typeof window.switchTab === 'function') { document.body.classList.remove('stock-open'); window.switchTab(m[1]); return; }
          if (act) { try { new Function(act)(); } catch (e) {} }
          if (it.key === 'موجودی') { document.body.classList.add('stock-open'); document.body.classList.add('inv-open'); const bk = document.getElementById('navBack'); if (bk) bk.hidden = false; const tbl = document.getElementById('invTable'); const target = (tbl && tbl.closest('.card')) || document.getElementById('invSearch'); if (target && target.closest('.card')) { let c = target.closest('.card'); c.style.setProperty('display', 'block', 'important'); } if (tbl) { let w = tbl.closest('.table-wrap'); if (w) w.style.setProperty('display', 'block', 'important'); } if (target) { try { const main = document.getElementById('main') || document.querySelector('.main'); const tr = target.getBoundingClientRect(); const mr = main ? main.getBoundingClientRect() : { top: 0 }; if (main && main.scrollTo) main.scrollTo({ top: main.scrollTop + (tr.top - mr.top) - 110, behavior: 'smooth' }); else if (target.scrollIntoView) target.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) {} } const sInp = document.getElementById('invSearch'); if (sInp) setTimeout(function () { try { sInp.focus({ preventScroll: true }); } catch (e) {} }, 80); return; }
          document.body.classList.remove('stock-open'); document.body.classList.remove('inv-open'); document.body.classList.remove('stock-open');
          const inv = document.getElementById('invSearch'); if (inv) inv.scrollIntoView({ block: 'start', behavior: 'smooth' });
        });
      });
      orbit.appendChild(b);
    });
    const mps = document.createElement('img'); mps.className = 'home-mps2'; mps.src = './brand-mfs.png'; mps.alt = '';
    home.insertBefore(orbit, home.firstChild);
    document.body.appendChild(mps);
    // فوتر: گروه طراحی و نسخه
    const f = document.getElementById('appFooter');
    if (f) f.innerHTML = '<div class="fbrand">گروه امپارس | طراحی و توسعه وب و اپلیکیشن</div><div id="appVersionLabel">نسخه ' + (window.digitText_ ? digitText_(APP_VERSION) : APP_VERSION) + '</div>';
    setTimeout(function () { const f2 = document.getElementById('appFooter'); if (f2 && !/امپارس/.test(f2.textContent)) f2.innerHTML = '<div class="fbrand">گروه امپارس | طراحی و توسعه وب و اپلیکیشن</div><div id="appVersionLabel">نسخه ' + (window.digitText_ ? digitText_(APP_VERSION) : APP_VERSION) + '</div>'; }, 1500);
  });
})();

/* --- v5.18.11: صفحه‌ی اصلی خلوت: بدون پشتیبان/کار امروز/جستجو/بخش‌های اضافه --- */
(function () {
  function ready(fn) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true }); else fn(); }
  function clean() {
    const home = document.getElementById('tab-inventory');
    if (!home || !home.classList.contains('active')) return;
    const main = document.getElementById('main') || document.querySelector('.main');
    if (document.body.classList.contains('stock-open') || document.body.classList.contains('inv-open')) { ['#backupBanner', '.ds-banner'].forEach(function (q) { document.querySelectorAll(q).forEach(function (el) { el.style.setProperty('display', 'none', 'important'); }); }); return; }
    const kill = ['.ds-banner', '#backupBanner', '#seasonBanner', '.season-banner', '#uniSearchCard', '.ds-search', '.nh-more', '.home-today', '.daily-score', '.today-queue', '.home-hint'];
    kill.forEach(function (s) { document.querySelectorAll(s).forEach(function (el) { if (!el.closest('.orbit2')) el.style.setProperty('display', 'none', 'important'); }); });
    // هر کارتی که متنش «کار امروز» یا «پشتیبان» دارد و بیرون از لوزی‌هاست، پنهان شود
    if (main) [...main.querySelectorAll('.card, .banner, [class*="banner"]')].forEach(function (c) {
      if (c.closest('.orbit2') || c.closest('.amin-hero') || c.closest('#tab-settings') || c.closest('.app-footer')) return;
      // کارت فرم حواله متن «پشتیبان کلادفلر» دارد؛ هرگز نباید به‌خاطر آن پنهان شود
      if (c.querySelector('.ocr-waybill')) { c.style.removeProperty('display'); return; }
      if (/کار امروز|پشتیبان|وضعیت پشتیبان|شب یلدا/.test(c.textContent) && c.children.length < 40) c.style.setProperty('display', 'none', 'important');
    });
  }
  ready(function () { clean(); setInterval(function () { if (!document.hidden) clean(); }, 8000); document.addEventListener('click', function () { setTimeout(clean, 80); }, true); });
})();

/* --- v5.18.13: آیکن دستیار = ربات MFS؛ تأیید نمایش --- */
(function () {
  function ready(fn) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true }); else fn(); }
  function swapAssistant() {
    document.querySelectorAll('button, .fab, [class*="assistant"], [class*="dastyar"]').forEach(function (b) {
      if (!/دستیار/.test(b.textContent || '') || b.dataset.botSwap) return;
      b.dataset.botSwap = '1';
      const ico = b.querySelector('svg, .ico, .icon, span:first-child') || null;
      const img = document.createElement('img'); img.src = './amin-assistant.png'; img.alt = ''; img.className = 'bot-ico';
      if (ico) ico.replaceWith(img); else b.insertBefore(img, b.firstChild);
    });
  }
  ready(function () {
    swapAssistant();
    let tries = 0;
    const t = setInterval(function () { swapAssistant(); if (++tries >= 8) clearInterval(t); }, 1500);
  });
})();

/* --- v5.18.14: رفع باگ ورود از لوزی‌ها + دکمه‌ی روز/شب (ماه و خورشید) --- */
(function () {
  function ready(fn) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true }); else fn(); }
  function setDark(on, fromUser) {
    localStorage.setItem('themeDark', on ? '1' : '0');
    document.body.classList.toggle('theme-dark', on);
    document.body.classList.toggle('day-mode', !on);
    document.body.classList.toggle('night-mode', on);
    try { if (typeof applyStoredTheme === 'function') applyStoredTheme(); } catch (e) {}
    const btn = document.getElementById('dnToggle');
    if (btn) {
      btn.classList.toggle('is-night', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.setAttribute('aria-label', on ? 'حالت شب فعال است — برای رفتن به روز بزنید' : 'حالت روز فعال است — برای رفتن به شب بزنید');
    }
    if (fromUser) {
      try { localStorage.setItem('themeAuto', '0'); } catch (e) {}
      try { if (typeof syncAutoBtn_ === 'function') syncAutoBtn_(); } catch (e) {}
      try { if (typeof toast === 'function') toast(on ? 'حالت شب فعال شد' : 'حالت روز فعال شد'); } catch (e) {}
    }
  }
  function isDark() { return document.body.classList.contains('theme-dark'); }
  ready(function () {
    if (!document.getElementById('dnToggle')) {
      const b = document.createElement('button'); b.type = 'button'; b.id = 'dnToggle'; b.setAttribute('aria-label', 'روز / شب');
      b.innerHTML = '<span class="dn-sun"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/></svg></span><span class="dn-moon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg></span>';
      b.addEventListener('click', function () { setDark(!isDark(), true); });
      document.body.appendChild(b);
    }
    setDark(isDark());
    // بازکردن بخش‌های لوزی: اسکرول به هدف و بدون پنهان‌کردن محتوا
    document.addEventListener('click', function (e) {
      const it = e.target.closest && e.target.closest('.orbit2-item');
      if (!it) return;
      const lbl = (it.querySelector('.orbit2-lbl') || {}).textContent || '';
      if (lbl.trim() === 'حواله ورودی' || lbl.trim() === 'موجودی') {
        setTimeout(function () {
          const t = [...document.querySelectorAll('#tab-inventory *')].find(function (x) { return x.children.length === 0 && new RegExp(lbl.trim()).test(x.textContent); });
          const first = document.querySelector('#invSearch') || t;
          if (first) first.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 700);
      }
    }, true);
  });
})();

/* --- v5.18.18: در تم شب، بلوک‌های سفید (پیش‌نمایش چاپ/گزارش) تیره و خوانا شوند --- */
(function () {
  function ready(fn) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true }); else fn(); }
  function lum(s) { const m = s && s.match(/[\d.]+/g); if (!m || m.length < 3) return -1; const a = m.length > 3 ? +m[3] : 1; if (a < 0.5) return -1; return (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) / 255; }
  function flip() {
    const dark = document.body.classList.contains('theme-dark');
    document.querySelectorAll('.dark-flip').forEach(function (el) { if (!dark || !el.isConnected) el.classList.remove('dark-flip'); });
    if (!dark) return;
    const act = document.querySelector('.tab-content.active'); if (!act) return;
    act.querySelectorAll('div, section, iframe, pre, table').forEach(function (el) {
      if (el.closest('.orbit2') || el.closest('.dark-flip') || el.closest('.wb-paper') || el.closest('#receipt') || el.closest('#pdf-temp')) return;
      const r = el.getBoundingClientRect(); if (r.width < 120 || r.height < 60) return;
      const L = lum(getComputedStyle(el).backgroundColor);
      if (L > 0.82) el.classList.add('dark-flip');
    });
  }
  ready(function () {
    document.addEventListener('click', function () {
      setTimeout(function () { try { flip(); } catch (e) {} }, 40);
      setTimeout(function () { try { flip(); } catch (e) {} }, 700);
    }, true);
    setTimeout(function () { try { flip(); } catch (e) {} }, 600);
  });
})();

/* --- v5.18.23: تنظیم پس‌زمینه‌ی صفحه‌ی اول (تصویر دلخواه یا ساده) --- */
(function () {
  function ready(fn) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true }); else fn(); }
  const KEY = 'homeBgImg';
  function apply() {
    const img = localStorage.getItem(KEY);
    if (img) { document.body.style.setProperty('--home-bg', 'url("' + img + '")'); document.body.classList.add('custom-bg'); }
    else { document.body.style.removeProperty('--home-bg'); document.body.classList.remove('custom-bg'); }
  }
  function ensureCard() {
    const tab = document.getElementById('tab-settings'); if (!tab || tab.querySelector('.bg-card')) return;
    const card = document.createElement('div'); card.className = 'card bg-card';
    card.innerHTML = '<h3>پس‌زمینه‌ی صفحه‌ی اول</h3>' +
      '<p style="font-size:12px;opacity:.85;margin:4px 0 10px">یک عکس از گوشی انتخاب کن، یا برگرد به حالت ساده.</p>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><label class="btn btn-primary" style="flex:1;text-align:center;cursor:pointer">انتخاب عکس<input type="file" accept="image/*" class="bg-file" style="display:none"></label>' +
      '<button type="button" class="btn btn-outline bg-reset" style="flex:1">حالت ساده</button></div>';
    tab.insertBefore(card, tab.firstChild);
    card.querySelector('.bg-file').addEventListener('change', function (e) {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      const r = new FileReader();
      r.onload = function () {
        const im = new Image();
        im.onload = function () {
          const c = document.createElement('canvas'); const max = 900; const k = Math.min(1, max / Math.max(im.width, im.height));
          c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
          c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
          try { localStorage.setItem(KEY, c.toDataURL('image/jpeg', 0.82)); } catch (err) { alert('حجم عکس زیاد است، عکس کوچک‌تری انتخاب کن'); return; }
          apply();
        };
        im.src = r.result;
      };
      r.readAsDataURL(f);
    });
    card.querySelector('.bg-reset').addEventListener('click', function () { localStorage.removeItem(KEY); apply(); });
  }
  ready(function () {
    apply(); ensureCard();
    let tries = 0;
    const t = setInterval(function () { ensureCard(); const tab = document.getElementById('tab-settings'); if ((tab && tab.querySelector('.bg-card')) || ++tries >= 8) clearInterval(t); }, 2000);
  });
})();

/* --- v5.18.31: کهکشان لوزی‌ها (آرام و لوکس) + عدد زنده روی هر لوزی --- */
(function () {
  function ready(fn) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true }); else fn(); }
  function fa(n) { try { return Number(n).toLocaleString('fa-IR'); } catch (e) { return String(n); } }
  function readState() {
    try { if (typeof state !== 'undefined' && state) return state; } catch (e) {}
    try { return JSON.parse(localStorage.getItem('amin_v4') || '{}') || {}; } catch (e) { return {}; }
  }
  function liveNumbers(st) {
    var today = new Date().toISOString().slice(0, 10);
    var wbs = (st.waybills || []).filter(function (w) { return w && w.kind !== 'return'; });
    var pending = wbs.filter(function (w) {
      return (w.lines || w.items || []).some(function (l) { return (Number(l.cartons || l.qty) || 0) > (Number(l.loaded) || 0); });
    }).length;
    var items = (st.items || []).filter(function (i) { return i && !i.archived && (Number(i.stockM2) || 0) > 0.0001; });
    var mins = (st.settings && st.settings.minStock) || {};
    var low = items.filter(function (i) {
      var th = Number(mins[i.id] != null ? mins[i.id] : mins[i.code]);
      return th > 0 ? (Number(i.stockM2) || 0) <= th : (Number(i.stockM2) || 0) < 50;
    }).length;
    var todayOut = wbs.filter(function (w) { return w.date === today; }).length;
    var todayIn = (st.incomings || []).filter(function (r) { return r && r.date === today; }).length;
    return {
      'حواله خروجی': { text: todayOut ? fa(todayOut) + ' حواله امروز' : '', urgent: false },
      'بارگیری': { text: pending ? fa(pending) + ' منتظر بارگیری' : 'همه بارگیری شده ✓', urgent: pending > 0 },
      'حواله‌های ثبت‌شده': { text: wbs.length ? fa(wbs.length) + ' حواله' : '', urgent: false },
      'موجودی': { text: low ? fa(low) + ' کم‌موجود' : fa(items.length) + ' کالا', urgent: low > 0 },
      'گزارش روزانه': { text: 'امروز', urgent: false },
      'حواله ورودی': { text: todayIn ? fa(todayIn) + ' ورودی امروز' : '', urgent: false },
      'منو': { text: '', urgent: false }
    };
  }
  function paint() {
    var orbit = document.querySelector('.orbit2');
    if (!orbit) return;
    orbit.classList.add('galaxy');
    var nums = liveNumbers(readState());
    orbit.querySelectorAll('.orbit2-item').forEach(function (b) {
      var lbl = ((b.querySelector('.orbit2-lbl') || {}).textContent || '').trim();
      var info = nums[lbl];
      var badge = b.querySelector('.orbit2-live');
      if (!info || !info.text) { if (badge) badge.remove(); b.classList.remove('urgent'); return; }
      if (!badge) { badge = document.createElement('span'); badge.className = 'orbit2-live'; b.appendChild(badge); }
      if (badge.textContent !== info.text) badge.textContent = info.text;
      b.classList.toggle('urgent', !!info.urgent);
    });
  }
  ready(function () {
    paint();
    setInterval(function () {
      if (document.hidden) return;
      const home = document.getElementById('tab-inventory');
      if (home && !home.classList.contains('active')) return;
      paint();
    }, 15000);
    document.addEventListener('click', function () { setTimeout(paint, 300); }, true);
    // کشیدن روی فضای خالی مدار: تمرکز نور روی لوزی بعدی می‌چرخد (بدون جابه‌جایی چیدمان)
    var orbit = document.querySelector('.orbit2');
    if (!orbit) return;
    var startX = null, focusIdx = -1;
    orbit.addEventListener('pointerdown', function (e) { if (!e.target.closest('.orbit2-item')) startX = e.clientX; });
    orbit.addEventListener('pointerup', function (e) {
      if (startX === null) return;
      var dx = e.clientX - startX; startX = null;
      if (Math.abs(dx) < 36) return;
      var items = [...orbit.querySelectorAll('.orbit2-item')];
      focusIdx = (focusIdx + (dx < 0 ? 1 : -1) + items.length) % items.length;
      items.forEach(function (b, i) { b.classList.toggle('galaxy-focus', i === focusIdx); });
    });
  });
  window.__aminGalaxyLiveNumbers = liveNumbers;
})();

/* --- v5.18.40: الماس‌های شیشه‌ای مایع + حباب انتخاب liquid glass ---
   لمس الماس آن را مثل قطره فشرده می‌کند، کشیدن ملایم آن را در جهت
   کشش می‌کشد و رهاکردن با برگشت فنری به جایش برمی‌گرداند؛ ضربه
   معمولی مثل قبل بخش را باز می‌کند و کشیدن واقعی کلیک را لغو می‌کند.
   حباب انتخاب فیلترها/واحد حواله بین گزینه‌ها سر می‌خورد و می‌چسبد.
   داده و ثبت هیچ تغییری نمی‌کند. */
(function () {
  'use strict';
  function reducedMotion() {
    return !!(window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /* --- لمس و کشیدن الماس‌ها --- */
  var drag = null;
  var suppressClickUntil = 0;
  function clearDragVars(el) {
    el.style.removeProperty('--drag-x');
    el.style.removeProperty('--drag-y');
    el.style.removeProperty('--liquid-sx');
    el.style.removeProperty('--liquid-sy');
  }
  function springBack(el) {
    el.classList.remove('liquid-press', 'liquid-drag');
    clearDragVars(el);
    if (reducedMotion()) return;
    el.classList.remove('liquid-spring');
    void el.offsetWidth;
    el.classList.add('liquid-spring');
    setTimeout(function () { el.classList.remove('liquid-spring'); }, 620);
  }
  document.addEventListener('pointerdown', function (e) {
    var el = e.target && e.target.closest && e.target.closest('.orbit2.galaxy .orbit2-item');
    if (!el) return;
    drag = { el: el, x: e.clientX, y: e.clientY, moved: 0 };
    el.classList.remove('liquid-spring');
    el.classList.add('liquid-press');
  }, { passive: true });
  document.addEventListener('pointermove', function (e) {
    if (!drag) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    var dist = Math.hypot(dx, dy);
    drag.moved = Math.max(drag.moved, dist);
    if (dist < 7 || reducedMotion()) return;
    var el = drag.el;
    el.classList.remove('liquid-press');
    el.classList.add('liquid-drag');
    var clamp = function (v) { return Math.max(-16, Math.min(16, v * 0.45)); };
    el.style.setProperty('--drag-x', clamp(dx) + 'px');
    el.style.setProperty('--drag-y', clamp(dy) + 'px');
    var stretch = Math.min(0.14, dist / 420);
    var horizontal = Math.abs(dx) >= Math.abs(dy);
    el.style.setProperty('--liquid-sx', String(horizontal ? 1 + stretch : 1 - stretch * 0.5));
    el.style.setProperty('--liquid-sy', String(horizontal ? 1 - stretch * 0.5 : 1 + stretch));
  }, { passive: true });
  function endDrag() {
    if (!drag) return;
    var el = drag.el;
    if (drag.moved > 18) suppressClickUntil = Date.now() + 350;
    drag = null;
    springBack(el);
  }
  document.addEventListener('pointerup', endDrag, { passive: true });
  document.addEventListener('pointercancel', endDrag, { passive: true });
  document.addEventListener('click', function (e) {
    if (Date.now() < suppressClickUntil &&
        e.target && e.target.closest && e.target.closest('.orbit2-item')) {
      e.preventDefault();
      e.stopPropagation();
      suppressClickUntil = 0;
    }
  }, true);

  /* --- حباب انتخاب سرخورنده --- */
  var GROUP_SELECTOR = '.filter-chips, .wb-units';
  var OPTION_SELECTOR = ':scope > .chip.active, :scope > .chip.on, ' +
    ':scope > .wb-unit-chip.active, :scope > .wb-unit-chip.on';
  var scheduled = false;
  function ensureBubble(group) {
    if (!group.classList.contains('liquid-select')) group.classList.add('liquid-select');
    var bubble = group.querySelector(':scope > .liquid-selection');
    if (!bubble) {
      bubble = document.createElement('span');
      bubble.className = 'liquid-selection';
      bubble.setAttribute('aria-hidden', 'true');
      group.insertBefore(bubble, group.firstChild);
    }
    return bubble;
  }
  function moveBubble(group, animate) {
    if (!group || !group.querySelector) return;
    var bubble = ensureBubble(group);
    var active = group.querySelector(OPTION_SELECTOR);
    if (!active || !active.offsetWidth || !active.offsetHeight) {
      bubble.classList.remove('is-visible');
      return;
    }
    var x = active.offsetLeft, y = active.offsetTop;
    var prevX = parseFloat(bubble.dataset.x), prevY = parseFloat(bubble.dataset.y);
    var hasPrev = isFinite(prevX) && isFinite(prevY) && bubble.classList.contains('is-visible');
    var distance = hasPrev ? Math.hypot(x - prevX, y - prevY) : 0;
    bubble.style.width = active.offsetWidth + 'px';
    bubble.style.height = active.offsetHeight + 'px';
    bubble.style.transform = 'translate(' + x + 'px,' + y + 'px)';
    bubble.dataset.x = String(x);
    bubble.dataset.y = String(y);
    bubble.classList.add('is-visible');
    if (animate && hasPrev && distance > 2 && !reducedMotion() && bubble.animate) {
      var stretch = Math.min(.22, distance / 520);
      var midX = prevX + (x - prevX) * .58, midY = prevY + (y - prevY) * .58;
      var horizontal = Math.abs(x - prevX) >= Math.abs(y - prevY);
      var sx = horizontal ? 1 + stretch : 1 - stretch * .45;
      var sy = horizontal ? 1 - stretch * .45 : 1 + stretch;
      bubble.animate([
        { transform: 'translate(' + prevX + 'px,' + prevY + 'px) scale(1,1)' },
        { transform: 'translate(' + midX + 'px,' + midY + 'px) scale(' + sx + ',' + sy + ')', offset: .55 },
        { transform: 'translate(' + x + 'px,' + y + 'px) scale(1.035,.96)', offset: .82 },
        { transform: 'translate(' + x + 'px,' + y + 'px) scale(1,1)' }
      ], { duration: 430, easing: 'cubic-bezier(.2,.9,.25,1)' });
    }
  }
  function refreshAll(animate) {
    document.querySelectorAll(GROUP_SELECTOR).forEach(function (group) {
      moveBubble(group, !!animate);
    });
  }
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(function () { scheduled = false; refreshAll(false); }, 16);
  }
  document.addEventListener('click', function (e) {
    var option = e.target && e.target.closest &&
      e.target.closest('.filter-chips > .chip, .wb-units > .wb-unit-chip');
    if (!option) return;
    var group = option.parentElement;
    setTimeout(function () { moveBubble(group, true); }, 0);
  });
  window.addEventListener('resize', schedule, { passive: true });
  window.addEventListener('orientationchange', schedule, { passive: true });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(schedule);
  function init() {
    refreshAll(false);
    setTimeout(schedule, 250);
    if (typeof MutationObserver === 'function' && document.body) {
      new MutationObserver(function (muts) {
        const relevant = muts.some(function (m) {
          if (m.type === 'attributes') {
            const t = m.target;
            return t && t.classList && (t.classList.contains('chip') || t.classList.contains('wb-unit-chip') || t.classList.contains('tab-content'));
          }
          return [...m.addedNodes].some(n => n.nodeType === 1 && n.querySelector && n.querySelector(GROUP_SELECTOR));
        });
        if (relevant) schedule();
      }).observe(document.body, {
        childList: true, subtree: true,
        attributes: true, attributeFilter: ['class']
      });
    }
  }
  window.__aminLiquidSelectionRefresh = refreshAll;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
