# گزارش پوشش تست — amin-anbar-pwa v5.18.28

- **تاریخ:** ۲۰۲۶-۱۲-۲۴
- **دستور بررسی کامل:** `npm run verify && python3 tools/build-design.py --check`
- **دستور پوشش:** `node --test --experimental-test-coverage "test/*.test.js" "e2e/*.dom.test.js"`
- **محیط:** Node.js v22.22.3 (مطابق engines و CI پروژه)
- **وضعیت:** ✔ خروجی موفق (exit 0) — همهٔ تست‌ها سبز

## خلاصه نتیجه

| شاخص | مقدار |
|---|---|
| بررسی نحو (`npm run check`) | ۱۲/۱۲ فایل JS بدون خطا |
| بررسی هم‌خوانی طراحی (`build-design.py --check`) | ✔ `design.css` هم‌خوان با `tools/design.src.css` |
| تست‌های واحد (`test/*.test.js`، شامل `test/regression-audit.test.js`) | **۷۵/۷۵ سبز** |
| تست‌های DOM (`e2e/*.dom.test.js`، شامل `e2e/audit-fixes.dom.test.js`) | **۱۰۳/۱۰۳ سبز** |
| پوشش خط (line) | **۹۰٫۸۴٪** |
| پوشش شاخه (branch) | **۷۳٫۱۵٪** |
| پوشش تابع (function) | **۸۶٫۶۰٪** |

## نکته دربارهٔ دامنهٔ پوشش

فایل‌های سمت مرورگر (`app.js`، `addons.js`، `sw.js`، `scanner.js`، `assistant.js`، `lock.js`، `logo.js`، `cloud-config.js`) در تست‌های DOM از طریق jsdom بارگذاری می‌شوند و ابزار پوشش V8 آن‌ها را در جدول درصد خط لحاظ می‌کند. این فایل‌ها عملاً توسط ۱۰۳ تست DOM اجرا و بررسی می‌شوند (شامل هم‌ترازی نسخه، `referrerpolicy`، تم‌ها، قفل خودکار، بارکدخوان، منطق فروش/موجودی/دفتر حساب و محافظت‌های امنیتی جدید)، اما درصد پوشش خط گزارش‌شده مربوط به ماژول‌های `require`شده (`lib/*`، `api/*`) و فایل‌های تست است.
