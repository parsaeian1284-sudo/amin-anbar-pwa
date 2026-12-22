// Only the Supabase project URL and public publishable/anon key belong here.
// NEVER put service_role or secret keys in this file.
window.WAREHOUSE_CLOUD_CONFIG = {
  url: "https://bhyuhfmtiuigbmmzsvqb.supabase.co",
  anonKey: "sb_publishable_P4yWo8NxfUh59HN342r0Og_ZU9KjVpG"
};

/* v5.18.27 — load luxury orbit styles (structure unchanged) */
(function () {
  function inject() {
    if (document.querySelector('link[href*="luxury-orbit"]')) return;
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = './luxury-orbit.css';
    (document.head || document.documentElement).appendChild(l);
  }
  if (document.head) inject();
  else document.addEventListener('DOMContentLoaded', inject);
})();
