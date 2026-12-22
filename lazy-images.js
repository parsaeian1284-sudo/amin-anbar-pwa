/* v5.18.28 — Lazy load for non-critical images */
(function () {
  if (window.__aminLazyImages) return;
  window.__aminLazyImages = true;

  var CRITICAL_RE = /(amin-emblem|splash-logo|icon-192|icon-512|apple-touch)/i;
  var CRITICAL_SEL = '.header img, .logo-area img, .logo-wrap img, .cloud-login-brand img, .bs-logo img, .amin-hero-logo';

  function isCritical(img) {
    if (!img || img.tagName !== 'IMG') return false;
    if (img.dataset.priority === 'high' || img.dataset.eager === '1') return true;
    var src = img.getAttribute('src') || img.getAttribute('data-src') || '';
    if (CRITICAL_RE.test(src)) return true;
    try {
      if (img.matches && img.matches(CRITICAL_SEL)) return true;
    } catch (e) {}
    return false;
  }

  function enhance(img) {
    if (!img || img.tagName !== 'IMG' || img.dataset.lazyDone === '1') return;
    img.dataset.lazyDone = '1';

    // data URL / blob: already in memory — skip network lazy, still async decode
    var src = img.getAttribute('src') || '';
    if (src.indexOf('data:') === 0 || src.indexOf('blob:') === 0) {
      try { img.decoding = 'async'; } catch (e) {}
      return;
    }

    if (isCritical(img)) {
      try {
        img.loading = 'eager';
        img.decoding = 'async';
        if ('fetchPriority' in img) img.fetchPriority = 'high';
      } catch (e) {}
      return;
    }

    try {
      img.loading = 'lazy';
      img.decoding = 'async';
      if ('fetchPriority' in img) img.fetchPriority = 'low';
    } catch (e) {}
  }

  function scan(root) {
    try {
      var scope = root && root.querySelectorAll ? root : document;
      if (root && root.tagName === 'IMG') enhance(root);
      scope.querySelectorAll('img').forEach(enhance);
    } catch (e) {}
  }

  function boot() {
    scan(document);
    try {
      var mo = new MutationObserver(function (muts) {
        for (var i = 0; i < muts.length; i++) {
          var m = muts[i];
          for (var j = 0; j < m.addedNodes.length; j++) {
            var n = m.addedNodes[j];
            if (!n || n.nodeType !== 1) continue;
            if (n.tagName === 'IMG') enhance(n);
            else if (n.querySelectorAll) scan(n);
          }
        }
      });
      mo.observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }

  // Re-scan after shell swap / late UI (orbit tiles, assistant, etc.)
  setTimeout(function () { scan(document); }, 0);
  setTimeout(function () { scan(document); }, 1200);
})();
