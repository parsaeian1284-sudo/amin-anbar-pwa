'use strict';
// ترتیب الفبایی گزارش روزانه: توابع از بین نشانگرهای FA-SORT در app.js بیرون کشیده و جداگانه آزموده می‌شوند.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const m = src.match(/\/\/ FA-SORT-BEGIN([\s\S]*?)\/\/ FA-SORT-END/);
assert.ok(m, 'نشانگر FA-SORT در app.js پیدا نشد');
const ctx = vm.createContext({ Intl, String });
vm.runInContext(m[1] + '\nthis.sortItemsAlpha_ = sortItemsAlpha_; this.faSortKey_ = faSortKey_;', ctx);
const { sortItemsAlpha_, faSortKey_ } = ctx;
const names = list => Array.from(sortItemsAlpha_(list.map(n => ({ name: n, code: '', grade: '' })))).map(i => i.name);

test('حروف فارسی به ترتیب الفبا مرتب می‌شوند (پ، چ، ژ، گ در جای درست)', () => {
  assert.deepEqual(names(['گلسنگ', 'کاشی', 'ژاله', 'سنگ', 'چوب', 'تاج', 'پارسا', 'بهار', 'الماس']),
    ['الماس', 'بهار', 'پارسا', 'تاج', 'چوب', 'ژاله', 'سنگ', 'کاشی', 'گلسنگ']);
});

test('عدد داخل نام عددی مرتب می‌شود (۲ قبل از ۱۰) و رقم فارسی و انگلیسی یکسان است', () => {
  assert.deepEqual(names(['طرح ۱۰', 'طرح ۲', 'طرح 3']), ['طرح ۲', 'طرح 3', 'طرح ۱۰']);
});

test('ی و ک عربی با فارسی یکی حساب می‌شوند و نیم‌فاصله نادیده گرفته می‌شود', () => {
  assert.equal(faSortKey_('كاشي'), 'کاشی');
  assert.equal(faSortKey_('می\u200cبد'), 'میبد');
});

test('نام یکسان: بر اساس کد و بعد گرید مرتب می‌شود و آرایهٔ اصلی تغییر نمی‌کند', () => {
  const src2 = [{ name: 'الماس', code: 'B2', grade: '2' }, { name: 'الماس', code: 'B1', grade: '2' }, { name: 'الماس', code: 'B1', grade: '1' }];
  const copy = JSON.stringify(src2);
  const out = sortItemsAlpha_(src2);
  assert.deepEqual(Array.from(out).map(i => i.code + i.grade), ['B11', 'B12', 'B22']);
  assert.equal(JSON.stringify(src2), copy);
});

test('نام خالی یا نامعتبر خطا نمی‌دهد', () => {
  assert.doesNotThrow(() => sortItemsAlpha_([{ name: undefined }, { name: null }, { name: 'الف' }]));
});
