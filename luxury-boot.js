/* inject luxury orbit styles without changing tile structure */
(function () {
  if (document.querySelector('link[href*="luxury-orbit"]')) return;
  var l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = './luxury-orbit.css';
  document.head.appendChild(l);
})();
