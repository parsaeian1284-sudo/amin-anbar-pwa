# Release v5.18.17 — سخت‌سازی، رفع باگ‌های نسخهٔ ۵.۱۸.۱۶ و پرداخت مخزن

بدون تغییر در بستهٔ طراحی درایو؛ فقط رفع باگ، بهبود دسترس‌پذیری/آفلاین و نگهبان‌های تست.

## رفع باگ
- **پابرگ نسخه:** `addons.js` (بلوک v5.18.10) هنگام لود صفحه `#appVersionLabel` را با رشتهٔ ثابت «نسخه 5.18.10» بازنویسی می‌کرد (با ارقام لاتین و بدون پیشوند). حالا فقط نوار برند را می‌نویسد، `applyNumLabels_()` را صدا می‌زند و `app.js` نسخه را از `APP_VERSION` می‌گذارد. `window.APP_VERSION` هم برای تست‌ها در دسترس است.
- **تداخل دکمهٔ روز/شب با تم خودکار:** `#dnToggle` مستقیم `localStorage.themeDark` را می‌نوشت و `themeAuto` را خاموش نمی‌کرد و `theme-color`/toast را هم‌گام نمی‌کرد. حالا از `window.toggleTheme()` استفاده می‌کند؛ `aria-pressed`، `aria-label` پویا، `title`، و هم‌گام‌سازی با `MutationObserver` روی کلاس `body` دارد. کلاس‌های بی‌استفادهٔ `day-mode`/`night-mode` حذف شدند.
- **لوزی‌ها:** «حواله ورودی» حالا کارت ورودی را اسکرول و فیلد `#inNo` را فوکوس می‌کند و «موجودی» `#invSearch` را؛ بدون RegExp از روی متن.
- **theme-color تم روز:** از سبز قدیمی `#173D2A` به `#EEF6FA` (هم‌رنگ تم روز فعلی) در `app.js` و اسکریپت بوت `index.html`.

## آفلاین و کارایی
- فونت Vazirmatn متغیر (v33.0.3، ۱۰۸KB) در `fonts/Vazirmatn-Variable.woff2` میزبانی محلی شد؛ `fonts/vazirmatn.css` و لینک در `index/viewer/share/preview`؛ `preload` فونت؛ پیش‌کش در `sw.js` (required) و حذف هندلر قدیمی jsDelivr + پاک‌سازی `amin-fonts-v1`.
- `html5-qrcode.min.js` (۳۷۵KB) از لیست پیش‌کش اولیه برداشته شد (اسکنر فقط در صورت نیاز لودش می‌کند).
- `manifest.json`: حذف `orientation: portrait` برای استفاده روی تبلت افقی.

## دسترس‌پذیری و کنتراست
- placeholder تم روز: `#6B7A99` (۴.۳:۱) و `#7A86A8` (۳.۶:۱) → `#5E6B88` (۵.۳:۱ روی سفید، ۴.۸:۱ روی زمینهٔ یخی)؛ placeholder کارت کبالت `rgba(255,194,26,.88)`.
- `styles.css`: placeholder تم روشن `#CDCDCD` → `#6B7280`.
- fallback برای `prefers-reduced-transparency: reduce` و `@supports not (backdrop-filter)` در `tools/design.src.css` تا کارت‌های شیشه‌ای در مرورگرهای بدون پشتیبانی خوانا بمانند.
- تصحیح کامنت سر `tools/design.src.css` دربارهٔ اولویت `@layer` (لایه‌دار مهم بر بدون‌لایه مهم غلبه می‌کند).

## نگهبان‌ها
- `tools/build-design.py --check` (خروجی ۰/۱ بدون نوشتن) و اسکریپت‌های `npm run design:build` / `npm run design:check`.
- `test/repo-guards.test.js`: هم‌خوانی `design.css` با `tools/design.src.css`، وجود همهٔ فایل‌های پیش‌کش/required در `sw.js`، محلی‌بودن فونت و نبود jsDelivr در صفحه‌ها، کنتراست placeholder و وجود fallbackها.
- `e2e/theme-toggle.dom.test.js`: پابرگ نسخه در زمان اجرا، چرخهٔ دکمهٔ روز/شب + localStorage + `theme-color` + aria، تعامل درست با تم خودکار، و مقصد لوزی‌های «حواله ورودی» و «موجودی».

## تمیزی مخزن / استقرار
- `RELEASE-*.md` → `docs/releases/`، `PALETTE-fa.md` و گزارش‌های فنی → `docs/`، `_legacy/` → `docs/legacy/`، `preview.html` → `docs/preview.html` (لینک‌های CSS/فونت نسبی اصلاح شد).
- حذف `mfs-brand.png` (کپی بایت‌به‌بایت `brand-mfs.png` و بی‌ارجاع).
- `.vercelignore`: تست‌ها، ابزار، مستندات و آرشیوها به پروداکشن نمی‌روند.
- هم‌ترازی نسخه به `5.18.17` در `package.json`، `package-lock.json`، `app.js`، `index.html`، `manifest.json`، `sw.js`.

## بررسی
`npm run verify`: ۶۳/۶۳ تست واحد و ۹۱/۹۱ تست DOM سبز؛ `python3 tools/build-design.py --check` هم‌خوان؛ تعادل آکولاد `design.css` ۶۷۳/۶۷۳.
