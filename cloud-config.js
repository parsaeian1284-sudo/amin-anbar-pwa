// Only the Supabase project URL and public publishable/anon key belong here.
// NEVER put service_role or secret keys in this file.
window.WAREHOUSE_CLOUD_CONFIG = {
  url: "https://bhyuhfmtiuigbmmzsvqb.supabase.co",
  anonKey: "sb_publishable_P4yWo8NxfUh59HN342r0Og_ZU9KjVpG"
};

/* v5.18.28 — luxury styles + lazy images */
(function () {
  function injectLink(href, attrs) {
    if (document.querySelector('link[href="' + href + '"],link[href*="' + href.replace('./', '') + '"]')) return;
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = href;
    if (attrs) Object.keys(attrs).forEach(function (k) { l.setAttribute(k, attrs[k]); });
    (document.head || document.documentElement).appendChild(l);
  }
  function injectScript(src) {
    if (document.querySelector('script[src="' + src + '"]')) return;
    var s = document.createElement('script');
    s.src = src;
    s.defer = true;
    (document.head || document.documentElement).appendChild(s);
  }
  function inject() {
    injectLink('./luxury-orbit.css');
    injectScript('./lazy-images.js');
  }
  if (document.head) inject();
  else document.addEventListener('DOMContentLoaded', inject);
})();
