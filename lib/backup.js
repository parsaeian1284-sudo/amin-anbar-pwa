/* ============================================================
   lib/backup.js — نگهبان ایمنی همگام‌سازی (مثل ستاره 6.9.53)
   دستگاه خالی یا کم‌داده هرگز نسخه کامل سرور را بازنویسی نمی‌کند.
   خالص و تست‌پذیر؛ هیچ داده‌ای را تغییر نمی‌دهد.
   ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AminBackup = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  function len(v) { return Array.isArray(v) ? v.length : 0; }
  function counts(state) {
    var s = (state && typeof state === 'object') ? state : {};
    var c = { items: len(s.items), waybills: len(s.waybills), incomings: len(s.incomings) };
    c.total = c.items + c.waybills + c.incomings;
    return c;
  }
  // local/cloud: state یا شمارش آماده. cloud نامعلوم (null) فقط جلوی دستگاه کاملاً خالی را می‌گیرد.
  function pushGuard(local, cloud) {
    var l = (local && typeof local.total === 'number') ? local : counts(local);
    var c = cloud == null ? null : ((typeof cloud.total === 'number') ? cloud : counts(cloud));
    if (l.total === 0) return { blocked: true, reason: 'empty', local: l, cloud: c };
    if (c && c.total >= 20 && l.total < c.total / 2) return { blocked: true, reason: 'less-than-half', local: l, cloud: c };
    return { blocked: false, reason: '', local: l, cloud: c };
  }
  return { counts: counts, pushGuard: pushGuard };
});
