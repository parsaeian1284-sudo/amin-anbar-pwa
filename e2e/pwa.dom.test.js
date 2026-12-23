/* ============================================================
   تست‌های PWA: شورتکات‌ها، اسکرین‌شات‌های مانیفست و پارامتر go
   اجرا: node --test e2e/pwa.dom.test.js
   ============================================================ */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT, bootPage, seed, stopSoon } = require('./harness');

const wait = (ms) => new Promise(r => setTimeout(r, ms));

test('مانیفست: چهار شورتکات معتبر با آیکون موجود + دو اسکرین‌شات موجود', () => {
  const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  assert.ok(Array.isArray(man.shortcuts) && man.shortcuts.length === 4, 'باید ۴ شورتکات داشته باشیم');
  const wanted = ['newwaybill', 'inventory', 'loading', 'daily'];
  for (const sc of man.shortcuts) {
    assert.ok(sc.name && sc.short_name && sc.url, 'شورتکات ناقص است: ' + JSON.stringify(sc));
    const m = /\?go=([a-z]+)/.exec(sc.url);
    assert.ok(m && wanted.includes(m[1]), 'آدرس شورتکات نامعتبر: ' + sc.url);
    for (const ic of (sc.icons || [])) {
      const p = path.join(ROOT, ic.src.replace(/^\.\//, ''));
      assert.ok(fs.existsSync(p), 'آیکون شورتکات روی دیسک نیست: ' + ic.src);
    }
  }
  assert.ok(Array.isArray(man.screenshots) && man.screenshots.length === 2, 'باید ۲ اسکرین‌شات داشته باشیم');
  for (const sh of man.screenshots) {
    const p = path.join(ROOT, sh.src.replace(/^\.\//, ''));
    assert.ok(fs.existsSync(p), 'اسکرین‌شات روی دیسک نیست: ' + sh.src);
    assert.equal(sh.sizes, '720x1280');
    assert.equal(sh.form_factor, 'narrow');
    assert.ok(sh.label && sh.label.length > 3, 'اسکرین‌شات باید برچسب داشته باشد');
  }
});

test('پارامتر ?go=daily موقع بوت، مستقیم تب گزارش روزانه را باز می‌کند', async () => {
  const { window, errors } = await bootPage(seed(), { url: 'http://localhost/index.html?go=daily' });
  const doc = window.document;
  await wait(400);
  const daily = doc.getElementById('tab-daily');
  assert.ok(daily, 'تب روزانه باید وجود داشته باشد');
  assert.ok(daily.classList.contains('active'), 'با ?go=daily باید تب روزانه فعال شود');
  assert.equal(errors.length, 0, errors.join('; '));
  window.close();
});

test('پارامتر ?go=newwaybill تب حواله جدید را باز می‌کند و مقدار نامعتبر نادیده گرفته می‌شود', async () => {
  const { window, errors } = await bootPage(seed(), { url: 'http://localhost/index.html?go=newwaybill' });
  const doc = window.document;
  await wait(400);
  assert.ok(doc.getElementById('tab-newwaybill').classList.contains('active'), 'با ?go=newwaybill باید تب حواله جدید فعال شود');
  assert.equal(errors.length, 0, errors.join('; '));
  window.close();

  const r2 = await bootPage(seed(), { url: 'http://localhost/index.html?go=evil' });
  await wait(400);
  // مقدار نامعتبر نباید خطایی بسازد و تب پیش‌فرض سر جایش بماند
  assert.equal(r2.errors.length, 0, r2.errors.join('; '));
  r2.window.close();
});

stopSoon();
