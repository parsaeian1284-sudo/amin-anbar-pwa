/* ============================================================
   تست قواعد موجودی — انبار امین
   هر تست یک قاعده‌ی «نباید» را چک می‌کند: موجودی هرگز نباید
   بی‌صدا غلط شود (نه منفیِ پنهان، نه NaN، نه صفرِ کذایی).
   اجرا: node --test e2e/stock.dom.test.js
   ============================================================ */
const test = require('node:test');
const assert = require('node:assert');
const { seed, bootPage, stopSoon } = require('./harness');

test.after(stopSoon);

function stockOf(window, id = 'i1') {
  return window.eval(`(state.items.find(i => i.id === '${id}') || {}).stockM2`);
}
function itemOf(window, id = 'i1') {
  return window.eval(`JSON.parse(JSON.stringify(state.items.find(i => i.id === '${id}') || {}))`);
}

async function boot(extra = {}) {
  const s = seed(extra);
  return bootPage(s);
}

test('حذف ورودی موجودی را دقیقاً برمی‌گرداند (بدون خطای گرد کردن)', async () => {
  const { window } = await boot();
  // موجودی 21.6 و ورودی 14.4 → بعد از حذف باید 7.2 باشد
  window.deleteIncoming('in1');
  const after = stockOf(window);
  assert.ok(Math.abs(after - 7.2) < 1e-9, 'موجودی بعد از حذف ورودی: ' + after + ' (انتظار 7.2)');
});

test('حذف ورودی‌ای که موجودی را منفی می‌کند، نباید آن را بی‌صدا صفر کند', async () => {
  // داده‌ی ناسازگار: موجودی 5 ولی رسید 14.4 است (مثلاً بعد از بازیابی پشتیبان قدیمی)
  const s = seed();
  s.items[0].stockM2 = 5;
  const { window } = await bootPage(s);
  window.deleteIncoming('in1');
  const after = stockOf(window);
  const removed = window.eval("(state.incomings || []).length");
  const silentZero = removed === 0 && after === 0;
  assert.strictEqual(silentZero, false, 'ورودی حذف شد و موجودی بی‌صدا ۰ شد (مقدار واقعی −9.4 بود)');
});

test('حذف برگشتی که موجودی را منفی می‌کند رد می‌شود', async () => {
  const s = seed();
  s.returns = [{ id: 'r1', date: '2026-12-01', refNo: 'WB-101', itemId: 'i1', code: 'AM1', name: 'آبادیس', size: '60×60', cartons: 4, m2: 5.76, reason: 'برگشتی مشتری' }];
  s.items[0].stockM2 = 2; // کمتر از 5.76
  const { window } = await bootPage(s);
  const ok = window.deleteReturn('r1');
  assert.strictEqual(ok, false, 'حذف برگشتی انجام شد و موجودی منفی شد');
  assert.ok(Math.abs(stockOf(window) - 2) < 1e-9, 'موجودی نباید تغییر کند');
});

test('برگشتی برای کالای بدون «متراژ کارتن» و بدون نرخ تاریخی موجودی را NaN نمی‌کند', async () => {
  const s = seed();
  s.items[0].m2PerCarton = 0;
  delete s.waybills[0].items[0].m2PerCarton;
  delete s.waybills[0].items[0].m2;
  delete s.waybills[0].items[0].rate;
  const { window } = await bootPage(s);
  window.document.getElementById('retRef').value = 'WB-101';
  window.document.getElementById('retCode').value = 'AM1';
  window.document.getElementById('retQty').value = '2';
  const before = stockOf(window);
  const ok = window.addReturn();
  const after = stockOf(window);
  assert.strictEqual(ok, false, 'برگشتی بدون نرخ باید رد شود');
  assert.ok(Number.isFinite(after), 'موجودی NaN شد');
  assert.strictEqual(after, before, 'موجودی نباید تغییر کند');
});

test('برگشتی دستی با وجود نرخ تاریخی روی حواله، با نرخ ثبت‌شده محاسبه می‌شود', async () => {
  const s = seed();
  s.items[0].m2PerCarton = 1.6;
  const { window } = await bootPage(s);
  window.document.getElementById('retRef').value = 'WB-101';
  window.document.getElementById('retCode').value = 'AM1';
  window.document.getElementById('retQty').value = '2';
  const ok = window.addReturn();
  assert.strictEqual(ok, true);
  assert.ok(Math.abs(stockOf(window) - 24.48) < 1e-9);
});

test('حواله‌ی بارگیری‌شده حذف نمی‌شود (موجودی مغایرت پیدا نکند)', async () => {
  const s = seed();
  s.waybills[0].items[0].loaded = 2;
  const { window } = await bootPage(s);
  const before = stockOf(window);
  window.deleteWaybill('w1');
  assert.strictEqual(window.eval('state.waybills.length'), 1, 'حواله‌ی بارگیری‌شده حذف شد');
  assert.strictEqual(stockOf(window), before, 'موجودی نباید تغییر کند');
});

test('حواله‌ای که برگشتی دارد حذف نمی‌شود', async () => {
  const s = seed();
  s.returns = [{ id: 'r1', date: '2026-12-01', refNo: 'WB-101', itemId: 'i1', code: 'AM1', name: 'آبادیس', size: '60×60', cartons: 1, m2: 1.44 }];
  const { window } = await bootPage(s);
  window.deleteWaybill('w1');
  assert.strictEqual(window.eval('state.waybills.length'), 1, 'حواله‌ای که برگشتی دارد حذف شد');
});

test('وقتی حذف رسید رد می‌شود، رسید و موجودی دست‌نخورده می‌مانند', async () => {
  const s = seed();
  s.items[0].stockM2 = 5;
  const { window } = await bootPage(s);
  window.deleteIncoming('in1');
  assert.strictEqual(window.eval('(state.incomings || []).length'), 1, 'رسید نباید حذف شود');
  assert.strictEqual(stockOf(window), 5, 'موجودی نباید دست بخورد');
});

test('حذف ورودی، گردش موجودی (audit) را ثبت می‌کند', async () => {
  const { window } = await boot();
  window.deleteIncoming('in1');
  const moves = window.eval('(state.stockMovements || []).length');
  assert.ok(moves >= 1, 'برای حذف ورودی هیچ گردشی ثبت نشد');
});
