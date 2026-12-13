/* ============================================================
   تست یکدستی ارقام فارسی/انگلیسی — انبار امین
   اجرا: node --test e2e/digits.dom.test.js
   ============================================================ */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT, seed, bootPage, visibleText, stopSoon, FA_DIGIT } = require('./harness');

function readState(window) {
  return JSON.parse(window.localStorage.getItem('amin_v4'));
}

async function bootWithDigits(digits) {
  const s = seed();
  s.settings.digits = digits;
  return bootPage(s);
}

test.after(stopSoon);

test('حالت اعداد انگلیسی: هیچ رقم فارسی در هیچ تبی دیده نمی‌شود', async () => {
  const { window } = await bootWithDigits('en');
  const tabs = ['inventory', 'newwaybill', 'loading', 'waybills', 'daily', 'more', 'settings'];
  const problems = [];
  tabs.forEach(tab => {
    try { window.switchTab(tab); } catch (e) {}
    try { window.renderAll(); } catch (e) {}
    const txt = visibleText(window);
    const m = txt.match(new RegExp('.{0,28}' + FA_DIGIT.source + '.{0,28}'));
    if (m) problems.push(tab + ' → «' + m[0].replace(/\s+/g, ' ').trim() + '»');
  });
  assert.deepStrictEqual(problems, [], 'رقم فارسی در حالت انگلیسی:\n' + problems.join('\n'));
});

test('حالت اعداد انگلیسی: شیت ویرایش سطرهای حواله رقم فارسی ندارد', async () => {
  const { window } = await bootWithDigits('en');
  window.switchTab('waybills');
  try { window.editWaybillLines('w1'); } catch (e) {}
  if (window.digitsLatin_) window.digitsLatin_();
  const m = visibleText(window).match(new RegExp('.{0,30}' + FA_DIGIT.source + '.{0,30}'));
  assert.strictEqual(m, null, 'رقم فارسی داخل ویرایش: «' + (m ? m[0] : '') + '»');
});

test('حالت اعداد انگلیسی: برچسب تاریخ زیر فیلد تاریخ لاتین است', async () => {
  const { window } = await bootWithDigits('en');
  window.switchTab('newwaybill');
  const label = window.document.getElementById('wbDateLabel');
  assert.ok(label, 'برچسب تاریخ پیدا نشد');
  window.updateWbDateLabel();
  assert.ok(!FA_DIGIT.test(label.textContent), 'برچسب تاریخ رقم فارسی دارد: ' + label.textContent);
});

test('حالت اعداد فارسی: ساعتِ ساخته‌شده توسط برنامه فارسی است', async () => {
  const { window } = await bootWithDigits('fa');
  const t = window.nowTime();
  assert.ok(/^[۰-۹]{1,2}:[۰-۹]{2}$/.test(t), 'ساعت در حالت فارسی لاتین است: ' + t);
});

test('حالت اعداد انگلیسی: ساعتِ ساخته‌شده توسط برنامه لاتین است', async () => {
  const { window } = await bootWithDigits('en');
  const t = window.nowTime();
  assert.ok(/^[0-9]{1,2}:[0-9]{2}$/.test(t), 'ساعت در حالت انگلیسی فارسی است: ' + t);
});

test('حالت اعداد انگلیسی: سند چاپ رقم فارسی ندارد', async () => {
  const { window } = await bootWithDigits('en');
  const wb = window.eval('state.waybills[0]');
  const html = window.buildReceiptHtml(wb, false);
  const out = window.printDigits_ ? window.printDigits_(html) : html;
  assert.ok(!FA_DIGIT.test(out), 'رسید چاپی در حالت انگلیسی رقم فارسی دارد');
  assert.ok(out.length > 200, 'رسید خالی است');
});

test('حالت اعداد فارسی: نوار پیشرفت بارگیری ارقامش فارسی است', async () => {
  const { window } = await bootWithDigits('fa');
  window.switchTab('waybills');
  const m = visibleText(window).match(/[0-9]+\s*\/\s*[0-9]+\s*کارتن/);
  assert.strictEqual(m, null, 'شمارنده‌ی بارگیری لاتین مانده: «' + (m ? m[0] : '') + '»');
});

test('ابزار تبدیل رقم درست کار می‌کند (رفت و برگشت)', async () => {
  const { window } = await bootWithDigits('en');
  assert.strictEqual(window.toLatinDigits_('۱۲٫۳۴'), '12.34');
  assert.strictEqual(window.toLatinDigits_('٤٥'), '45');
  assert.strictEqual(window.toFaDigits_('12.34'), '۱۲.۳۴');
  assert.strictEqual(window.digitText_('۱۴۰۵/۹/۱۴'), '1405/9/14');
});
