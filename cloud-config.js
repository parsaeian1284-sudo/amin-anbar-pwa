// Only the Supabase project URL and public publishable/anon key belong here.
// NEVER put service_role or secret keys in this file.
window.WAREHOUSE_CLOUD_CONFIG = {
  url: "https://bhyuhfmtiuigbmmzsvqb.supabase.co",
  anonKey: "sb_publishable_P4yWo8NxfUh59HN342r0Og_ZU9KjVpG"
};

/* v5.18.29 — luxury styles + lazy images + local fonts */
(function () {
  function injectLink(href, rel) {
    rel = rel || 'stylesheet';
    if (document.querySelector('link[href="' + href + '"]')) return;
    var l = document.createElement('link');
    l.rel = rel;
    l.href = href;
    if (rel === 'stylesheet') l.type = 'text/css';
    (document.head || document.documentElement).appendChild(l);
  }
  function injectScript(src) {
    if (document.querySelector('script[src="' + src + '"]')) return;
    var s = document.createElement('script');
    s.src = src;
    s.defer = true;
    (document.head || document.documentElement).appendChild(s);
  }
  function forceLocalFonts() {
    try {
      document.querySelectorAll('link[rel="stylesheet"]').forEach(function (l) {
        var h = l.getAttribute('href') || '';
        if (/jsdelivr\.net.*vazirmatn|rastikerdar\/vazirmatn/i.test(h)) {
          l.remove();
        }
      });
    } catch (e) {}
    injectLink('./fonts/vazirmatn.css');
    if (!document.querySelector('link[href*="Vazirmatn-Variable.woff2"]')) {
      var p = document.createElement('link');
      p.rel = 'preload';
      p.as = 'font';
      p.type = 'font/woff2';
      p.href = './fonts/Vazirmatn-Variable.woff2';
      p.crossOrigin = 'anonymous';
      (document.head || document.documentElement).appendChild(p);
    }
  }
  function inject() {
    forceLocalFonts();
    injectLink('./design-fix.css');
    injectLink('./luxury-orbit.css');
    injectScript('./lazy-images.js');
  }
  if (document.head) inject();
  else document.addEventListener('DOMContentLoaded', inject);
})();
