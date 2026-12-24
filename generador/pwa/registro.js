/* ---- PWA: service worker, aviso de versión nueva y botón «Instalar» ---- */
(function () {
  'use strict';
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  var recargando = false;
  navigator.serviceWorker.addEventListener('controllerchange', function () { if (!recargando) { recargando = true; location.reload(); } });
  function aviso(sw) {
    if (document.querySelector('.pwa-aviso')) return;
    var b = document.createElement('div');
    b.className = 'pwa-aviso'; b.setAttribute('role', 'status');
    var t = document.createElement('span'); t.textContent = 'Hay una versión nueva de la guía.';
    var btn = document.createElement('button'); btn.type = 'button'; btn.textContent = 'Actualizar';
    btn.addEventListener('click', function () { btn.disabled = true; sw.postMessage('actualizar'); });
    b.appendChild(t); b.appendChild(btn); document.body.appendChild(b);
  }
  navigator.serviceWorker.register('./sw.js').then(function (reg) {
    if (reg.waiting && navigator.serviceWorker.controller) aviso(reg.waiting);
    reg.addEventListener('updatefound', function () {
      var n = reg.installing;
      if (n) n.addEventListener('statechange', function () { if (n.state === 'installed' && navigator.serviceWorker.controller) aviso(n); });
    });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') reg.update().catch(function () {}); });
  }).catch(function (e) { console.warn('Service worker no registrado:', e.message); });

  // Botón «Instalar app» cuando el navegador lo permite (Chrome, Edge, Android).
  var diferido = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); diferido = e;
    document.querySelectorAll('[data-instalar]').forEach(function (b) { b.hidden = false; });
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-instalar]'); if (!b || !diferido) return;
    diferido.prompt(); diferido.userChoice.finally(function () { diferido = null; b.hidden = true; });
  });
  window.addEventListener('appinstalled', function () { document.querySelectorAll('[data-instalar]').forEach(function (b) { b.hidden = true; }); });
})();
