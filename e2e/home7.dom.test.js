/* ============================================================
   گلِ نگین: چیدمان ۷ لوزیِ صفحهٔ اول (مرکز + ۶ نگین دور آن)
   اجرا: node --test e2e/home7.dom.test.js
   ============================================================ */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { bootPage, seed, stopSoon } = require('./harness');

test.after(stopSoon);

const wait = (ms) => new Promise(r => setTimeout(r, ms));

const LABELS = ['حواله خروجی', 'بارگیری', 'موجودی', 'گزارش روزانه', 'منو', 'حواله ورودی', 'حواله‌های ثبت‌شده'];

test('صفحهٔ اول دقیقاً ۷ لوزی با برچسب‌های اصلی دارد', async () => {
  const { window } = await bootPage(seed());
  const doc = window.document;
  await wait(250);
  const items = [...doc.querySelectorAll('.orbit2-item')];
  assert.equal(items.length, 7, 'باید دقیقاً ۷ لوزی ساخته شود');
  const lbl = (x) => ((x.querySelector('.orbit2-lbl') || {}).textContent || '').trim();
  const found = items.map(lbl).sort();
  assert.deepEqual(found, [...LABELS].sort(), 'برچسب‌های ۷ لوزی باید کامل و بدون تغییر باشند');
});

test('چیدمان گل نگین: مرکز + شش جایگاه g1..g6', async () => {
  const { window } = await bootPage(seed());
  const doc = window.document;
  await wait(250);
  const items = [...doc.querySelectorAll('.orbit2-item')];
  const lbl = (x) => ((x.querySelector('.orbit2-lbl') || {}).textContent || '').trim();
  const center = items.find(x => lbl(x) === 'حواله خروجی');
  assert.ok(center && center.classList.contains('p-c'), 'لوزی «حواله خروجی» باید نگین مرکزی (p-c) باشد');
  const satellites = items.filter(x => x !== center);
  const slots = satellites.map(x => (['g1', 'g2', 'g3', 'g4', 'g5', 'g6'].find(g => x.classList.contains('p-' + g)) || null));
  assert.ok(slots.every(Boolean), 'هر شش لوزی دیگر باید یکی از جایگاه‌های p-g1..p-g6 را داشته باشند');
  assert.equal(new Set(slots).size, 6, 'جایگاه‌های g1..g6 باید یکتا باشند');
});

test('لوزی‌های گل نگین به مقصد درست می‌روند و منو پاپ‌آپ MFS دارد', async () => {
  const { window } = await bootPage(seed());
  const doc = window.document;
  await wait(250);
  const items = [...doc.querySelectorAll('.orbit2-item')];
  const lbl = (x) => ((x.querySelector('.orbit2-lbl') || {}).textContent || '').trim();
  items.find(x => lbl(x) === 'بارگیری').click();
  await wait(1000);
  assert.equal(doc.querySelector('.tab-content.active').id, 'tab-loading', 'لوزی بارگیری باید تب بارگیری را باز کند');
  items.find(x => lbl(x) === 'گزارش روزانه').click();
  await wait(1000);
  assert.equal(doc.querySelector('.tab-content.active').id, 'tab-daily', 'لوزی گزارش روزانه باید تب گزارش را باز کند');
  items.find(x => lbl(x) === 'منو').click();
  await wait(120);
  assert.ok(doc.querySelector('.mfs-pop'), 'لوزی منو باید پاپ‌آپ MFS را بسازد');
});

test('قواعد CSS گل نگین در design.css ساخته شده است', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'design.css'), 'utf8');
  for (const g of ['g1', 'g2', 'g3', 'g4', 'g5', 'g6']) {
    assert.ok(css.includes('.orbit2-item.p-' + g), 'جایگاه p-' + g + ' باید در design.css باشد');
  }
  assert.ok(/\.orbit2-item\.p-c \{[^}]*conic-gradient/.test(css), 'نگین مرکزی باید تراش conic-gradient داشته باشد');
  assert.ok(css.includes('width:100vw'), 'ظرف لوزی‌ها باید تمام‌عرض باشد تا بیرون‌زدگی پیش نیاید');
});
