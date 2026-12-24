/* Funciones comunes. Nada sale de tu navegador: no hay red, cookies ni rastreo. */
(function () {
  'use strict';
  var d = document, root = d.documentElement;
  root.className = root.className.replace('no-js', 'js');
  window.CFG = JSON.parse(d.getElementById('config').textContent);

  // ---- Almacenamiento local (solo en este navegador) ----
  var KEY = window.STOREKEY || 'msat';
  var mem = {};
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return mem; } }
  function save(o) { mem = o; try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* sin almacenamiento: se usa memoria */ } }
  window.Store = {
    get: function (k, def) { var o = load(); return k in o ? o[k] : def; },
    set: function (k, v) { var o = load(); o[k] = v; save(o); },
    clear: function () { try { localStorage.removeItem(KEY); } catch (e) { } mem = {}; }
  };
  window.fmt = function (n) { return (isFinite(n) ? n : 0).toLocaleString('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  window.pct = function (n, dec) { return (isFinite(n) ? n : 0).toLocaleString('es-MX', { minimumFractionDigits: dec == null ? 2 : dec, maximumFractionDigits: dec == null ? 2 : dec }) + ' %'; };

  // ---- Tema y tamaño de letra ----
  var tema = Store.get('tema'); if (tema) root.setAttribute('data-theme', tema);
  var fz = Store.get('fz', 1); root.style.setProperty('--fz', fz);
  function oscuro() { var t = root.getAttribute('data-theme'); return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; }
  d.getElementById('tema').addEventListener('click', function () { var t = oscuro() ? 'light' : 'dark'; root.setAttribute('data-theme', t); Store.set('tema', t); });
  function setFz(v) { fz = Math.min(1.6, Math.max(0.85, Math.round(v * 100) / 100)); root.style.setProperty('--fz', fz); Store.set('fz', fz); }
  d.getElementById('a-mas').addEventListener('click', function () { setFz(fz + 0.1); });
  d.getElementById('a-menos').addEventListener('click', function () { setFz(fz - 0.1); });

  // ---- Versión sencilla / completa ----
  // Por omisión se ve lo necesario; «Ver todo» abre todos los desplegables de detalle.
  var bModo = d.getElementById('modo'), dets = d.querySelectorAll('details.det');
  function ponModo(todo, guardar) {
    root.classList.toggle('m-todo', todo);
    dets.forEach(function (x) { x.open = todo; });
    bModo.setAttribute('aria-pressed', todo ? 'true' : 'false');
    bModo.textContent = todo ? '📄 Sencillo' : '📖 Ver todo';
    if (guardar) Store.set('modo', todo ? 'todo' : 'sencillo');
  }
  ponModo(Store.get('modo') === 'todo');
  bModo.addEventListener('click', function () { ponModo(!root.classList.contains('m-todo'), true); });
  // Un enlace interno a algo que está dentro de un desplegable lo abre primero.
  function abreHasta(id) {
    var t = id && d.getElementById(id); if (!t) return null;
    for (var p = t.parentElement; p; p = p.parentElement) if (p.tagName === 'DETAILS') p.open = true;
    return t;
  }
  function idDe(h) { try { return decodeURIComponent(h.replace(/^#/, '')); } catch (e) { return ''; } }
  d.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[href^="#"]'); if (a) abreHasta(idDe(a.getAttribute('href'))); }, true);
  addEventListener('hashchange', function () { var t = abreHasta(idDe(location.hash)); if (t) t.scrollIntoView(); });
  if (location.hash) { var t0 = abreHasta(idDe(location.hash)); if (t0) setTimeout(function () { t0.scrollIntoView(); }, 0); }

  // ---- Casillas que se recuerdan ----
  var toc = d.getElementById('indice');
  function marcaLeidos() {
    toc.querySelectorAll('a[data-sec]').forEach(function (a) { a.classList.toggle('leido', !!Store.get('leido-' + a.getAttribute('data-sec'))); });
  }
  d.querySelectorAll('input[type=checkbox][data-k]').forEach(function (c) {
    c.checked = !!Store.get(c.getAttribute('data-k'));
    c.addEventListener('change', function () { Store.set(c.getAttribute('data-k'), c.checked); marcaLeidos(); });
  });
  marcaLeidos();
  // Botones sin código en el HTML (permite una CSP estricta)
  d.querySelectorAll('[data-desmarcar]').forEach(function (b) {
    b.addEventListener('click', function () { var p = b.getAttribute('data-desmarcar'); d.querySelectorAll('[data-k]').forEach(function (c) { if (c.getAttribute('data-k').indexOf(p) === 0) { c.checked = false; c.dispatchEvent(new Event('change')); } }); });
  });
  d.querySelectorAll('[data-plantilla]').forEach(function (b) {
    b.addEventListener('click', function () { window.descarga(b.getAttribute('data-plantilla'), b.getAttribute('data-cols') + '\r\n'); });
  });
  d.querySelectorAll('[data-borrar]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!confirm('¿Borrar todo lo que esta guía guardó en este navegador (casillas, preferencias y datos de las calculadoras)?')) return;
      Store.clear(); location.reload();
    });
  });

  // ---- Índice como cajón en celular ----
  var aside = d.getElementById('aside'), btn = d.getElementById('btn-indice'), velo = null;
  function abrir(si) {
    aside.classList.toggle('abierto', si); btn.setAttribute('aria-expanded', si);
    if (si) { velo = d.createElement('div'); velo.className = 'velo'; velo.addEventListener('click', function () { abrir(false); }); d.body.appendChild(velo); var f = aside.querySelector('input,a'); if (f) f.focus(); }
    else if (velo) { velo.remove(); velo = null; }
  }
  btn.addEventListener('click', function (e) { if (matchMedia('(max-width: 63.99rem)').matches) { e.preventDefault(); abrir(!aside.classList.contains('abierto')); } });
  aside.addEventListener('click', function (e) { if (e.target.closest('a') && aside.classList.contains('abierto')) abrir(false); });
  d.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (aside.classList.contains('abierto')) { abrir(false); btn.focus(); } d.querySelectorAll('.term.ver').forEach(function (t) { t.classList.remove('ver'); }); } });

  // ---- Buscador ----
  var norm = function (s) { return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); };
  var secs = [].slice.call(d.querySelectorAll('section.sec'));
  var textos = secs.map(function (s) { return norm(s.textContent); });
  var q = d.getElementById('q'), qres = d.getElementById('q-res');
  q.addEventListener('input', function () {
    var v = norm(q.value.trim()), n = 0;
    secs.forEach(function (s, i) {
      var li = toc.querySelector('a[data-sec="' + s.id + '"]').parentNode;
      var si = !v || textos[i].indexOf(v) >= 0;
      s.hidden = !si; li.hidden = !si; if (si) n++;
    });
    qres.textContent = v ? (n ? n + ' sección(es) mencionan «' + q.value.trim() + '». Borra el texto para ver todo.' : 'Nada coincide. Prueba con otra palabra.') : '';
  });

  // ---- Progreso, migas e índice activo ----
  var bar = d.querySelector('#progreso span'), pb = d.getElementById('progreso'), crumb = d.getElementById('crumb');
  var heads = [].slice.call(d.querySelectorAll('section.sec, main h3[id]'));
  var ticking = false;
  function onScroll() {
    ticking = false;
    var h = d.documentElement, max = h.scrollHeight - h.clientHeight, p = max > 0 ? Math.round(h.scrollTop / max * 100) : 0;
    bar.style.width = p + '%'; pb.setAttribute('aria-valuenow', p);
    var top = 140, sec = null, sub = null;
    for (var i = 0; i < heads.length; i++) {
      var el = heads[i]; if (el.closest('[hidden]')) continue;
      if (el.getBoundingClientRect().top <= top) { if (el.tagName === 'SECTION') { sec = el; sub = null; } else if (sec && sec.contains(el)) sub = el; } else break;
    }
    var txt = sec ? sec.getAttribute('data-t') + (sub ? ' › ' + sub.textContent : '') : 'Inicio';
    if (crumb.textContent !== txt) {
      crumb.textContent = txt;
      toc.querySelectorAll('a.activo').forEach(function (a) { a.classList.remove('activo'); a.removeAttribute('aria-current'); });
      if (sec) { var a = toc.querySelector('a[data-sec="' + sec.id + '"]'); if (a) { a.classList.add('activo'); a.setAttribute('aria-current', 'location'); } }
    }
  }
  addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();

  // ---- Tooltips del glosario: primer toque muestra, segundo lleva al glosario ----
  d.addEventListener('click', function (e) {
    var t = e.target.closest('.term');
    d.querySelectorAll('.term.ver').forEach(function (x) { if (x !== t) x.classList.remove('ver'); });
    if (!t) return;
    if (matchMedia('(hover: none)').matches && !t.classList.contains('ver')) { e.preventDefault(); t.classList.add('ver'); }
  });
  function ajusta(e) {
    var t = e.target.closest && e.target.closest('.term'); if (!t) return;
    var r = t.getBoundingClientRect(), w = innerWidth;
    t.classList.toggle('izq', r.left < 170); t.classList.toggle('der', w - r.right < 170 && r.left >= 170);
  }
  d.addEventListener('mouseover', ajusta); d.addEventListener('focusin', ajusta); d.addEventListener('touchstart', ajusta, { passive: true });

  // ---- Impresión: abrir desplegables ----
  addEventListener('beforeprint', function () { d.querySelectorAll('details').forEach(function (x) { x.setAttribute('data-c', x.open ? '1' : '0'); x.open = true; }); });
  addEventListener('afterprint', function () { d.querySelectorAll('details[data-c]').forEach(function (x) { x.open = x.getAttribute('data-c') === '1'; }); d.body.classList.remove('imprime-calc'); });

  // ---- Utilidades para calculadoras ----
  window.num = function (el) { var v = String(el.value).replace(/[$,\s]/g, ''); return v === '' ? 0 : Number(v); };
  window.tarifa = function (tabla, base) {
    // tabla: [[limiteInferior, cuotaFija, porcentaje], ...] ordenada
    var r = tabla[0];
    for (var i = 0; i < tabla.length; i++) if (base >= tabla[i][0]) r = tabla[i];
    if (base <= 0) return { li: 0, exc: 0, pct: 0, cuota: 0, marginal: 0, isr: 0 };
    var exc = base - r[0], marg = exc * r[2] / 100;
    return { li: r[0], exc: exc, pct: r[2], cuota: r[1], marginal: marg, isr: r[1] + marg };
  };
  window.r2 = function (n) { return Math.round((n + Number.EPSILON) * 100) / 100; };
  window.descarga = function (nombre, texto, tipo) {
    var b = new Blob(['\ufeff' + texto], { type: tipo || 'text/csv;charset=utf-8' });
    var a = d.createElement('a'); a.href = URL.createObjectURL(b); a.download = nombre; d.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };
})();
