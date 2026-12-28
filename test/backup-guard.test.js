const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { counts, pushGuard } = require('../lib/backup.js');
const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const mk = (i, w, n) => ({ items: Array(i).fill({}), waybills: Array(w).fill({}), incomings: Array(n).fill({}) });

test('شمارش داده دستگاه و سرور', () => {
  assert.deepEqual(counts(mk(3, 2, 1)), { items: 3, waybills: 2, incomings: 1, total: 6 });
  assert.equal(counts(null).total, 0);
});

test('دستگاه خالی هرگز ارسال نمی‌کند، حتی وقتی سرور نامعلوم است', () => {
  assert.equal(pushGuard(mk(0, 0, 0), mk(225, 40, 0)).blocked, true);
  assert.equal(pushGuard(mk(0, 0, 0), null).blocked, true);
});

test('دستگاه کم‌داده‌تر از نصف سرور بسته است؛ دستگاه کامل آزاد است', () => {
  assert.equal(pushGuard(mk(10, 2, 0), mk(100, 40, 0)).reason, 'less-than-half');
  assert.equal(pushGuard(mk(90, 40, 0), mk(100, 40, 0)).blocked, false);
  assert.equal(pushGuard(mk(2, 1, 0), mk(5, 2, 0)).blocked, false, 'سرور کوچک نگهبان نصف ندارد');
});

test('نگهبان در cloudPush و شمارش‌ها در پنل همگام‌سازی وصل است', () => {
  const app = read('app.js'), html = read('index.html');
  assert.match(app, /AminBackup\.pushGuard/);
  assert.match(app, /renderSyncCounts_/);
  assert.match(html, /id="cloudCounts"/);
  assert.match(html, /lib\/backup\.js/);
  assert.match(read('sw.js'), /lib\/backup\.js/);
});

test('نسخه 5.18.42 همه‌جا هم‌گام است', () => {
  for (const f of ['package.json', 'app.js', 'index.html', 'sw.js', 'manifest.json', 'AGENTS.md', 'README.md'])
    assert.match(read(f), /5\.18\.42/, f);
});
