window.STOREKEY = "msat-pyme";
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
  /* Secciones largas: cada subtema (h3) va en su pestaña. Sin JS o al imprimir se ve todo. */
  var SEC_PESTANAS = ['efirma', 'pm', 'constancias', 'regimen', 'facturacion', 'deducibles', 'nomina', 'nomina-patron', 'declaraciones', 'provisionales', 'anual', 'fallas', 'casos', 'anexo-ejemplos', 'anexo-calculadoras'];
  var CORTOS = {
    'pm-constituir': 'Constituir', 'pm-rfc': 'RFC', 'pm-efirma': 'e.firma',
    'efirma-obtener': 'Obtener', 'efirma-renovacion': 'Renovar', 'efirma-revocacion': 'Revocar',
    'constancias-csf': 'Constancia fiscal', 'constancias-opinion': 'Opinión 32-D', 'constancias-clientes': 'Para clientes',
    'regimen-sueldos': 'Sueldos', 'regimen-resico': 'RESICO', 'regimen-actividad': 'Actividad', 'regimen-arrendamiento': 'Rentas', 'regimen-plataformas': 'Plataformas', 'regimen-tabla': 'Comparar', 'regimen-arbol': '¿Cuál me toca?',
    'regimen-pf': 'Persona física', 'regimen-resico-pm': 'RESICO PM', 'regimen-general': 'General PM',
    'factura-emitir': 'Emitir', 'factura-global': 'Global', 'factura-cancelar': 'Cancelar', 'factura-validar': 'Validar', 'factura-pue-ppd': 'PUE y PPD',
    'ded-requisitos': 'Requisitos', 'ded-personales': 'Personales', 'ded-actividad': 'De tu actividad', 'ded-no': 'No deducibles', 'ded-resico': 'RESICO vs AE', 'ded-iva': 'IVA', 'ded-tabla': 'Tabla', 'ded-empresa': 'Comunes', 'ded-inversiones': 'Inversiones',
    'nom-recibo': 'Tu recibo', 'nom-prestaciones': 'Prestaciones', 'nom-descuentos': 'Descuentos', 'nom-subsidio': 'Subsidio', 'nom-afore': 'AFORE', 'nom-semanas': 'Semanas', 'nom-finiquito': 'Finiquito', 'nom-dos-patrones': 'Dos patrones', 'nom-constancia': 'Constancia',
    'nom-registro': 'Registro patronal', 'nom-alta': 'Alta y SBC', 'nom-timbrar': 'Timbrar', 'nom-pagos': 'Pagos',
    'decl-mensual': 'Mensuales', 'decl-anual': 'Anual', 'decl-linea': 'Pagar', 'decl-complementaria': 'Complementarias',
    'prov-general': 'General PM', 'prov-resico-pm': 'RESICO PM', 'prov-pf': 'Persona física', 'prov-iva': 'IVA', 'prov-pasos': 'Pasos',
    'anual-pm': 'Persona moral', 'anual-ptu': 'PTU', 'anual-pf': 'Persona física',
    'fallas-diagnostico': 'Diagnóstico', 'fallas-acceso': 'Acceso', 'fallas-rfc': 'RFC', 'fallas-factura': 'Facturas', 'fallas-nomina': 'Nómina', 'fallas-deducciones': 'Deducciones', 'fallas-declaraciones': 'Declaraciones', 'fallas-constancias': 'Constancias', 'fallas-buzon': 'Buzón', 'fallas-escalar': 'A quién acudir',
    'caso-freelance': 'Freelance', 'caso-asalariado': 'Asalariado', 'caso-renta': 'Renta', 'caso-plataformas': 'Plataformas', 'caso-dos-patrones': 'Dos patrones', 'caso-comercio': 'Comercio', 'caso-servicios': 'Servicios', 'caso-empleados': 'Con empleados',
    'ej-resico': 'RESICO', 'ej-iva': 'IVA', 'ej-anual': 'Anual PM', 'ej-nomina': 'Nómina', 'ej-provisional-pm': 'Provisional PM',
    'calc-pm': 'Provisional PM', 'calc-rpm': 'RESICO PM', 'calc-resico': 'RESICO PF', 'calc-tope': 'Tope deducciones', 'calc-iva': 'IVA', 'calc-empleado': 'Costo empleado'
  };
  function corto(h) {
    if (CORTOS[h.id]) return CORTOS[h.id];
    var t = h.textContent.replace(/\s+/g, ' ').trim().replace(/^[a-z]\)\s*/i, '').replace(/^Ejemplo:\s*/i, '').split(/ \(|:/)[0];
    return t.length > 22 ? t.slice(0, 20).trim() + '…' : t;
  }
  SEC_PESTANAS.forEach(function (sid) {
    var sec = d.getElementById(sid); if (!sec) return;
    var hijos = [].slice.call(sec.children), inicios = [];
    hijos.forEach(function (c) {
      if (c.tagName === 'H3' && c.id) inicios.push({ el: c, h: c });
      else if (c.classList.contains('calc')) { var h = c.querySelector('h3[id]'); if (h) inicios.push({ el: c, h: h }); }
    });
    if (inicios.length < 2) return;
    var lista = d.createElement('div'); lista.className = 'pestanas pestanas-sec'; lista.setAttribute('role', 'tablist'); lista.setAttribute('data-pestanas', ''); lista.setAttribute('aria-label', 'Temas de esta sección');
    sec.insertBefore(lista, inicios[0].el);
    var guardada = Store.get('tab-' + sid, '');
    inicios.forEach(function (x, i) {
      var panel = d.createElement('div'); panel.setAttribute('role', 'tabpanel'); panel.id = 'pn-' + x.h.id; panel.className = 'panel-sec';
      sec.insertBefore(panel, x.el);
      var fin = inicios[i + 1] ? inicios[i + 1].el : sec.querySelector(':scope > nav.secnav');
      var n = x.el; while (n && n !== fin) { var sig = n.nextSibling; panel.appendChild(n); n = sig; }
      var b = d.createElement('button'); b.type = 'button'; b.setAttribute('role', 'tab'); b.id = 'tab-' + x.h.id; b.setAttribute('aria-controls', panel.id); b.textContent = corto(x.h);
      panel.setAttribute('aria-labelledby', b.id); lista.appendChild(b);
    });
    var ini = 'pn-' + inicios[0].h.id; if (guardada && d.getElementById(guardada) && d.getElementById(guardada).parentNode === sec) ini = guardada;
    [].forEach.call(lista.children, function (b) { var si = b.getAttribute('aria-controls') === ini; b.setAttribute('aria-selected', String(si)); b.tabIndex = si ? 0 : -1; d.getElementById(b.getAttribute('aria-controls')).hidden = !si; if (si) setTimeout(function () { alCentro(lista, b); }, 0); });
    lista.addEventListener('click', function (e) { var b = e.target.closest('[role=tab]'); if (b) Store.set('tab-' + sid, b.getAttribute('aria-controls')); });
    lista.addEventListener('scroll', function () { lista.classList.toggle('al-final', lista.scrollLeft + lista.clientWidth >= lista.scrollWidth - 4); }, { passive: true });
  });
  /* Pestañas accesibles: [role=tablist][data-pestanas]; window.verPestana(idPanel) abre una desde otro script */
  function alCentro(l, b) { if (l.scrollWidth > l.clientWidth) l.scrollLeft = Math.max(0, b.offsetLeft - l.offsetLeft - (l.clientWidth - b.offsetWidth) / 2); }
  function verPestana(id, foco) {
    var p = d.getElementById(id), lista = p && d.querySelector('[role=tab][aria-controls="' + id + '"]');
    if (!lista) return; lista = lista.parentNode;
    lista.querySelectorAll('[role=tab]').forEach(function (b) {
      var si = b.getAttribute('aria-controls') === id, panel = d.getElementById(b.getAttribute('aria-controls'));
      b.setAttribute('aria-selected', String(si)); b.tabIndex = si ? 0 : -1; if (panel) panel.hidden = !si; if (si && foco) b.focus(); if (si) alCentro(lista, b);
    });
  }
  window.verPestana = verPestana;
  // Al mostrarse una sección (celular), su tira de pestañas se desplaza hasta la elegida
  function ajustaTiras() { d.querySelectorAll('.pestanas-sec').forEach(function (l) { var b = l.querySelector('[aria-selected=true]'); if (b && l.offsetParent) alCentro(l, b); }); }
  d.addEventListener('click', function () { setTimeout(ajustaTiras, 60); });
  addEventListener('hashchange', function () { setTimeout(ajustaTiras, 60); });
  setTimeout(ajustaTiras, 120);
  d.querySelectorAll('[role=tablist][data-pestanas]').forEach(function (l) {
    var tabs = [].slice.call(l.querySelectorAll('[role=tab]'));
    l.addEventListener('click', function (e) { var b = e.target.closest('[role=tab]'); if (b) verPestana(b.getAttribute('aria-controls'), true); });
    l.addEventListener('keydown', function (e) {
      var i = tabs.indexOf(d.activeElement); if (i < 0) return;
      var n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (n === undefined) return; e.preventDefault(); verPestana(tabs[(n + tabs.length) % tabs.length].getAttribute('aria-controls'), true);
    });
  });
  // Un enlace o un campo dentro de una pestaña cerrada la abre
  function abrePestanaDe(el) { var p = el && el.closest && el.closest('[role=tabpanel]'); if (p && p.hidden) verPestana(p.id); }
  d.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[href^="#"]'); if (a) { try { abrePestanaDe(d.getElementById(decodeURIComponent(a.getAttribute('href').slice(1)))); } catch (x) { } } }, true);
  if (location.hash) { try { abrePestanaDe(d.getElementById(decodeURIComponent(location.hash.slice(1)))); } catch (x) { } }
  d.addEventListener('focusin', function (e) { abrePestanaDe(e.target); });
  addEventListener('hashchange', function () { try { abrePestanaDe(d.getElementById(decodeURIComponent(location.hash.slice(1)))); } catch (e) { } });
  var bModo = d.getElementById('modo'), dets = d.querySelectorAll('details.det');
  function ponModo(todo, guardar) {
    root.classList.toggle('m-todo', todo);
    dets.forEach(function (x) { x.open = todo; });
    bModo.setAttribute('aria-pressed', todo ? 'true' : 'false');
    bModo.querySelector('.mi').className = 'mi ' + (todo ? 'i-description' : 'i-menu-book'); bModo.querySelector('span:last-child').textContent = todo ? 'Sencillo' : 'Ver todo';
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
    if (root.classList.contains('paginado') && actual) p = Math.round((secs.indexOf(actual) + (max > 0 ? h.scrollTop / max : 1)) / secs.length * 100);
    bar.style.width = p + '%'; pb.setAttribute('aria-valuenow', p);
    var top = 140, sec = null, sub = null;
    for (var i = 0; i < heads.length; i++) {
      var el = heads[i]; if (el.closest('[hidden]') || !el.getClientRects().length) continue;
      if (el.getBoundingClientRect().top <= top) { if (el.tagName === 'SECTION') { sec = el; sub = null; } else if (sec && sec.contains(el)) sub = el; } else break;
    }
    if (!sec && actual && root.classList.contains('paginado')) sec = actual;
    var txt = sec ? sec.getAttribute('data-t') + (sub ? ' › ' + sub.textContent : '') : 'Inicio';
    if (typeof pintaRail === 'function') pintaRail(sec || secs[0], sub);
    if (crumb.textContent !== txt) {
      crumb.textContent = txt;
      toc.querySelectorAll('a.activo').forEach(function (a) { a.classList.remove('activo'); a.removeAttribute('aria-current'); });
      if (sec) { var a = toc.querySelector('a[data-sec="' + sec.id + '"]'); if (a) { a.classList.add('activo'); a.setAttribute('aria-current', 'location'); } }
    }
  }
  addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });

  // ---- Versión celular (una sección por pantalla) y escritorio (panel «En esta sección») ----
  // Cambia sola según el ancho de la pantalla: <48rem celular, 48–64rem tableta, ≥64rem escritorio.
  var mqMovil = matchMedia('(max-width: 47.99rem)'), actual = null;
  var bAnt = d.getElementById('mv-ant'), bSig = d.getElementById('mv-sig'), bIdx = d.getElementById('mv-indice');
  var bBus = d.getElementById('mv-buscar'), bAju = d.getElementById('mv-ajustes'), ajustes = d.getElementById('ajustes');
  function paginado() { return root.classList.contains('paginado'); }
  function secDe(el) { return !el ? null : (el.matches && el.matches('section.sec')) ? el : (el.closest ? el.closest('section.sec') : null); }
  function activa(sec) {
    if (!sec || sec === actual) return;
    secs.forEach(function (s) { s.classList.toggle('actual', s === sec); });
    actual = sec; Store.set('ultima', sec.id);
    root.classList.toggle('en-primera', sec === secs[0]);
    var i = secs.indexOf(sec); bAnt.disabled = i <= 0; bSig.disabled = i >= secs.length - 1;
  }
  function vePorId(id, alTope) {
    var t = id && d.getElementById(id), s = secDe(t); if (!s || !paginado()) return;
    activa(s);
    if (alTope || t === s) scrollTo(0, 0); else t.scrollIntoView();
    onScroll();
  }
  function aplicaVista() {
    if (mqMovil.matches) {
      var ini = secDe(d.getElementById(idDe(location.hash))) || d.getElementById(Store.get('ultima', '')) || actual || secs[0];
      var nuevo = !paginado(); root.classList.add('paginado'); actual = null; activa(secDe(ini) || secs[0]);
      if (nuevo && !location.hash) scrollTo(0, 0);
    } else if (paginado()) {
      root.classList.remove('paginado', 'en-primera'); cierraAjustes();
      if (actual) actual.scrollIntoView();
    }
    onScroll();
  }
  // Enlaces internos: en celular primero se muestra la sección de destino
  d.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]'); if (!a || !paginado()) return;
    if (a.classList.contains('term') && !a.classList.contains('ver')) return; // primer toque: solo muestra la definición
    var id = idDe(a.getAttribute('href'));
    if (id === 'indice') { e.preventDefault(); abrir(true); return; }
    var s = secDe(d.getElementById(id)); if (s) activa(s);
  }, true);
  addEventListener('hashchange', function () { vePorId(idDe(location.hash)); });
  function paso(n) { var i = secs.indexOf(actual) + n; if (i >= 0 && i < secs.length) { activa(secs[i]); scrollTo(0, 0); onScroll(); if (history.replaceState) history.replaceState(null, '', '#' + secs[i].id); } }
  bAnt.addEventListener('click', function () { paso(-1); });
  bSig.addEventListener('click', function () { paso(1); });
  bIdx.addEventListener('click', function () { cierraAjustes(); abrir(!aside.classList.contains('abierto')); });
  bBus.addEventListener('click', function () { cierraAjustes(); abrir(true); q.focus(); });
  function cierraAjustes() { ajustes.classList.remove('abierto'); bAju.setAttribute('aria-expanded', 'false'); }
  bAju.addEventListener('click', function (e) { e.stopPropagation(); if (aside.classList.contains('abierto')) abrir(false); var si = !ajustes.classList.contains('abierto'); ajustes.classList.toggle('abierto', si); bAju.setAttribute('aria-expanded', si ? 'true' : 'false'); if (si) ajustes.querySelector('button').focus(); });
  d.addEventListener('click', function (e) { if (ajustes.classList.contains('abierto') && !e.target.closest('#ajustes')) cierraAjustes(); });
  d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && ajustes.classList.contains('abierto')) { cierraAjustes(); bAju.focus(); } });
  // El cajón del índice refleja su estado también en la barra inferior
  new MutationObserver(function () { bIdx.setAttribute('aria-expanded', aside.classList.contains('abierto') ? 'true' : 'false'); }).observe(aside, { attributes: true, attributeFilter: ['class'] });
  // Al buscar en celular, la sección actual no se oculta mientras eliges un resultado
  if (mqMovil.addEventListener) mqMovil.addEventListener('change', aplicaVista); else mqMovil.addListener(aplicaVista);
  aplicaVista();

  // Panel lateral de escritorio
  var rail = d.getElementById('rail'), railL = d.getElementById('rail-l'), railSec = d.getElementById('rail-sec'), railSig = d.getElementById('rail-sig'), railDe = null;
  function pintaRail(sec, sub) {
    if (!rail || !sec) return;
    if (railDe !== sec) {
      railDe = sec; railSec.textContent = sec.getAttribute('data-t'); railL.textContent = '';
      sec.querySelectorAll('h3[id]').forEach(function (h) { var li = d.createElement('li'), a = d.createElement('a'); a.href = '#' + h.id; a.textContent = h.textContent; li.appendChild(a); railL.appendChild(li); });
      railL.hidden = !railL.children.length; railSig.textContent = '';
      var nx = secs[secs.indexOf(sec) + 1];
      if (nx) { var a = d.createElement('a'); a.href = '#' + nx.id; a.textContent = 'Siguiente: ' + nx.getAttribute('data-t') + ' →'; railSig.appendChild(a); }
    }
    railL.querySelectorAll('a').forEach(function (a) { if (sub && a.getAttribute('href') === '#' + sub.id) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); });
  }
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

/* Calculadora de nómina 2026. Todo se calcula en tu navegador; ningún dato sale de tu equipo. */
(function (G) {
  'use strict';
  var r2 = function (n) { return Math.round((n + Number.EPSILON) * 100) / 100; };
  function tarifaT(tabla, base, mult) {
    mult = mult || 1;
    if (!(base > 0)) return { li: 0, exc: 0, pct: 0, cuota: 0, marginal: 0, isr: 0 };
    var r = tabla[0];
    for (var i = 0; i < tabla.length; i++) if (base >= tabla[i][0] * mult - (i ? 0 : 1)) r = tabla[i];
    var li = r[0] * mult, cuota = r[1] * mult, exc = base - li, marg = exc * r[2] / 100;
    return { li: li, exc: exc, pct: r[2], cuota: cuota, marginal: marg, isr: r2(cuota + marg) };
  }
  function vacDias(C, anios) {
    anios = Math.max(1, Math.floor(anios || 1));
    var t = C.prestaciones.vacacionesLFT;
    for (var i = 0; i < t.length; i++) if (anios <= t[i][0]) return t[i][1];
    return t[t.length - 1][1];
  }
  function cvPatron(C, sbc, uma, esSM) {
    var t = C.imss.cesantiaVejezPatron2026;
    if (esSM) return t[0][1];
    var veces = sbc / uma;
    for (var i = 1; i < t.length; i++) if (veces <= t[i][0]) return t[i][1];
    return t[t.length - 1][1];
  }

  /* Motor: recibe datos de un periodo y regresa el desglose completo */
  function calcular(C, e) {
    var P = C.periodicidad[e.periodicidad];
    if (!P) throw new Error('Elige la periodicidad de pago.');
    var dias = P.dias, uma = e.mes === 'ene' ? C.uma.enero : C.uma;
    var subPct = e.mes === 'ene' ? C.subsidioEmpleo.porcentajeUMAEnero : C.subsidioEmpleo.porcentajeUMA;
    var sm = e.zona === 'frontera' ? C.salarioMinimo.zonaFrontera : C.salarioMinimo.general;
    var bruto = +e.bruto || 0;
    var sd = bruto / dias;
    var esSM = bruto > 0 && sd <= sm + 0.005;
    var vd = vacDias(C, e.antiguedad);
    var aguD = e.aguinaldoDias == null || e.aguinaldoDias === '' ? C.prestaciones.aguinaldoDiasLey : +e.aguinaldoDias;
    var primaP = e.primaPct == null || e.primaPct === '' ? C.prestaciones.primaVacacionalPctLey : +e.primaPct;
    var factor = 1 + (aguD + vd * primaP / 100) / 365;
    var sbcCalc = r2(sd * factor);
    var sbc = e.sbc > 0 ? +e.sbc : sbcCalc;
    sbc = Math.min(Math.max(sbc, sm), uma.diaria * C.imss.topeSBCenUMA);
    if (!(bruto > 0)) sbc = 0;
    // Horas extra (art. 93 fr. I LISR)
    var he = +e.horasExtra || 0, heExe;
    if (esSM) heExe = he; else heExe = Math.min(he * C.exenciones.horasExtraPctExento / 100, C.exenciones.horasExtraTopeUMAsemana * uma.diaria * (dias / 7));
    heExe = r2(heExe);
    var gravado = r2(bruto + (+e.otrasGravadas || 0) + he - heExe);
    var exento = r2((+e.otrasExentas || 0) + heExe);
    var percepciones = r2(gravado + exento);
    // ISR
    var mult = P.tabla === 'diaria' ? dias : 1;
    var t = tarifaT(C.isr[P.tabla], gravado, mult);
    var limite = C.subsidioEmpleo.limiteIngresosMensual / C.subsidioEmpleo.diasMes * dias;
    var subMax = r2(uma.mensual * subPct / 100 / C.subsidioEmpleo.diasMes * dias);
    var aplicaSub = gravado > 0 && gravado <= limite + 0.005;
    var subsidio = aplicaSub ? Math.min(subMax, t.isr) : 0;
    var isrRet = esSM ? 0 : r2(Math.max(0, t.isr - subsidio));
    // IMSS obrero
    var base = sbc * dias, o = C.imss.obrero, U3 = 3 * uma.diaria;
    var imss = {
      excedente: r2(Math.max(0, sbc - U3) * dias * o.excedente3UMA / 100),
      dinero: r2(base * o.prestacionesDinero / 100),
      gmp: r2(base * o.gastosMedicosPensionados / 100),
      iv: r2(base * o.invalidezVida / 100),
      cv: r2(base * o.cesantiaVejez / 100)
    };
    var imssTot = r2(imss.excedente + imss.dinero + imss.gmp + imss.iv + imss.cv);
    var imssRet = esSM ? 0 : imssTot;
    // Otros descuentos
    var ds = e.descuentos || {};
    var otros = r2(['infonavit', 'fonacot', 'pension', 'caja', 'otros'].reduce(function (s, k) { return s + (+ds[k] || 0); }, 0));
    var neto = r2(percepciones - isrRet - imssRet - otros);
    // Patrón (informativo)
    var p = C.imss.patron, cvp = cvPatron(C, sbc, uma.diaria, esSM);
    var pat = {
      cuotaFija: r2(uma.diaria * dias * p.cuotaFijaUMA / 100),
      excedente: r2(Math.max(0, sbc - U3) * dias * p.excedente3UMA / 100),
      dinero: r2(base * p.prestacionesDinero / 100),
      gmp: r2(base * p.gastosMedicosPensionados / 100),
      iv: r2(base * p.invalidezVida / 100),
      rt: r2(base * (e.rt > 0 ? +e.rt : p.riesgoTrabajo) / 100),
      guarderias: r2(base * p.guarderias / 100),
      retiro: r2(base * p.retiro / 100),
      cv: r2(base * cvp / 100),
      infonavit: r2(base * p.infonavit / 100),
      obreroQuePagaElPatron: esSM ? imssTot : 0
    };
    pat.cvPct = cvp;
    pat.total = r2(['cuotaFija', 'excedente', 'dinero', 'gmp', 'iv', 'rt', 'guarderias', 'retiro', 'cv', 'infonavit', 'obreroQuePagaElPatron'].reduce(function (s, k) { return s + pat[k]; }, 0));

    // Prestaciones anuales (estimación)
    var x = C.exenciones, pr = e.prest || {};
    var mensualGrav = gravado * P.porAnio / 12;
    var isrExtra = function (g) { return g > 0 ? r2(tarifaT(C.isr.mensual, mensualGrav + g).isr - tarifaT(C.isr.mensual, mensualGrav).isr) : 0; };
    var item = function (nombre, monto, exe, nota) {
      monto = r2(Math.max(0, monto)); exe = r2(Math.min(monto, Math.max(0, exe)));
      var g = r2(monto - exe), i = esSM && nombre !== 'PTU' ? 0 : isrExtra(g);
      return { nombre: nombre, monto: monto, exento: exe, gravado: g, isr: i, neto: r2(monto - i), nota: nota };
    };
    var salAnual = sd * 365;
    var fondoPct = +pr.fondoPct || 0, fondo = salAnual * fondoPct / 100;
    var prest = [
      item('Aguinaldo', sd * aguD, x.aguinaldoUMA * uma.diaria, aguD + ' días de salario; exento hasta ' + x.aguinaldoUMA + ' UMA'),
      item('Prima vacacional', sd * vd * primaP / 100, x.primaVacacionalUMA * uma.diaria, vd + ' días de vacaciones × ' + primaP + ' %; exenta hasta ' + x.primaVacacionalUMA + ' UMA'),
      item('PTU', +pr.ptu || 0, x.ptuUMA * uma.diaria, 'Monto que tú estimas; exenta hasta ' + x.ptuUMA + ' UMA'),
      item('Prima dominical', (+pr.domingos || 0) * sd * 0.25, (+pr.domingos || 0) * x.primaDominicalUMAporDomingo * uma.diaria, (+pr.domingos || 0) + ' domingos × 25 % del salario diario; exenta 1 UMA por domingo'),
      item('Vales de despensa', (+pr.valesMes || 0) * 12, (+pr.valesMes || 0) * 12, 'Previsión social: exentos si la empresa cumple los requisitos'),
      item('Fondo de ahorro (lo que pone la empresa)', fondo, fondoPct <= x.fondoAhorroTopePctSalario ? x.fondoAhorroTopeUMAanual * uma.anual : 0, fondoPct + ' % del salario; exento si no pasa de ' + x.fondoAhorroTopePctSalario + ' % ni de ' + x.fondoAhorroTopeUMAanual + ' UMA anuales'),
      item('Bonos y otros premios anuales', +pr.bono || 0, 0, 'Gravados al 100 %')
    ].filter(function (it) { return it.monto > 0; });
    var sum = function (k) { return r2(prest.reduce(function (s, it) { return s + it[k]; }, 0)); };

    // Anual (art. 152)
    var gravAnual = r2(gravado * P.porAnio + sum('gravado'));
    var ingAnual = r2(percepciones * P.porAnio + sum('monto'));
    var dedCapt = +e.deduccionesAnual || 0;
    var topeDed = r2(Math.min(C.deduccionesPersonales.topeGlobalUMAanual * C.uma.anual, ingAnual * C.deduccionesPersonales.topeGlobalPctIngresos / 100));
    var ded = r2(Math.min(dedCapt, topeDed, gravAnual));
    var ta = tarifaT(C.isr.anual, gravAnual - ded);
    var retAnual = r2(isrRet * P.porAnio + sum('isr'));
    return {
      periodicidad: e.periodicidad, dias: dias, porAnio: P.porAnio, uma: uma.diaria, sm: sm, esSM: esSM,
      bruto: r2(bruto), sd: r2(sd), vacDias: vd, aguD: aguD, primaP: primaP, factor: factor, sbc: sbc, sbcCalc: sbcCalc,
      gravado: gravado, exento: exento, percepciones: percepciones, horasExtra: he, horasExtraExento: heExe,
      isr: t, isrCausado: t.isr, subsidio: r2(subsidio), subsidioMax: subMax, limiteSubsidio: r2(limite), aplicaSub: aplicaSub, isrRet: isrRet,
      imss: imss, imssTot: imssTot, imssRet: imssRet, otros: otros, descuentos: ds, neto: neto,
      tasaEfectiva: percepciones > 0 ? (isrRet + imssRet) / percepciones * 100 : 0,
      patron: pat,
      prest: prest, prestTot: { monto: sum('monto'), exento: sum('exento'), gravado: sum('gravado'), isr: sum('isr'), neto: sum('neto') },
      anual: { gravado: gravAnual, ingresos: ingAnual, dedCapturadas: dedCapt, topeDed: topeDed, ded: ded, base: r2(gravAnual - ded), tarifa: ta, isr: ta.isr, retenido: retAnual, saldo: r2(ta.isr - retAnual), obligado: ingAnual > C.anual.obligadoSiSalariosMayorA }
    };
  }

  /* Cálculo inverso: del neto depositado al bruto estimado */
  function inverso(C, e, netoObjetivo) {
    var lo = netoObjetivo * 0.9, hi = netoObjetivo * 2.2 + 2000, mejor = null;
    for (var i = 0; i < 80; i++) {
      var mid = (lo + hi) / 2, r = calcular(C, Object.assign({}, e, { bruto: mid }));
      if (!mejor || Math.abs(r.neto - netoObjetivo) < Math.abs(mejor.neto - netoObjetivo)) mejor = r;
      if (r.neto < netoObjetivo) lo = mid; else hi = mid;
    }
    // Ajuste fino al centavo
    var b = mejor.bruto;
    for (var k = -300; k <= 300; k++) { var rr = calcular(C, Object.assign({}, e, { bruto: r2(b + k / 100) })); if (Math.abs(rr.neto - netoObjetivo) < Math.abs(mejor.neto - netoObjetivo)) mejor = rr; }
    return mejor;
  }

  G.Nomina = { calcular: calcular, inverso: inverso, tarifa: tarifaT, vacDias: vacDias };
  /* Casos de prueba: resultados calculados a mano con la tarifa mensual del Anexo 8 RMF 2026 y las cuotas IMSS de la configuración */
  G.CASOS_PRUEBA = [
    { nombre: 'Caso 1: salario mínimo general ($315.04 diarios × 30.4 = $9,577.22 al mes)', entrada: { periodicidad: 'mensual', mes: 'feb', zona: 'general', antiguedad: 1, bruto: 9577.22 }, esperado: { sbc: 330.58, isrRet: 0, imssRet: 0, neto: 9577.22 } },
    { nombre: 'Caso 2: $15,000 mensuales, 1 año de antigüedad', entrada: { periodicidad: 'mensual', mes: 'feb', zona: 'general', antiguedad: 1, bruto: 15000 }, esperado: { sbc: 517.75, isrCausado: 1402.82, isrRet: 1402.82, imssRet: 393.97, neto: 13203.21 } },
    { nombre: 'Caso 3: $40,000 mensuales, 1 año de antigüedad', entrada: { periodicidad: 'mensual', mes: 'feb', zona: 'general', antiguedad: 1, bruto: 40000 }, esperado: { sbc: 1380.68, isrCausado: 6755.82, isrRet: 6755.82, imssRet: 1121.95, neto: 32122.23 } }
  ];
  if (typeof document === 'undefined' || !document.getElementById('calc-form')) return;

  /* ================= Interfaz ================= */
  var d = document, C = G.CFG, $ = function (id) { return d.getElementById(id); };
  var msg = $('c-msg'), out = $('c-out'), ultimo = null, xmls = [];
  var CAMPOS = ['c-per', 'c-mes', 'c-ant', 'c-zona', 'c-agu', 'c-prima', 'c-rt', 'c-bruto', 'c-ograv', 'c-oexe', 'c-he', 'c-infonavit', 'c-fonacot', 'c-pension', 'c-caja', 'c-otros', 'c-ded', 'c-ptu', 'c-vales', 'c-fondo', 'c-dom', 'c-bono', 'c-neto'];
  var guardado = Store.get('calc', {});
  CAMPOS.forEach(function (id) { var el = $(id); if (!el) return; if (guardado[id] != null) el.value = guardado[id]; el.addEventListener('change', function () { var g = Store.get('calc', {}); g[id] = el.value; Store.set('calc', g); }); });
  function aviso(t, ok) { msg.className = 'msg ' + (ok ? 'o' : 'e'); msg.textContent = t; if (!ok) msg.focus(); }

  function leer(conBruto) {
    var errores = [];
    var per = $('c-per').value;
    if (!per) errores.push('Elige cada cuánto te pagan (periodicidad).');
    var nums = {};
    CAMPOS.forEach(function (id) {
      var el = $(id); if (!el || el.tagName === 'SELECT') return;
      var v = String(el.value).replace(/[$,\s]/g, '');
      if (v !== '' && (isNaN(v) || Number(v) < 0)) { errores.push('«' + (d.querySelector('label[for=' + id + ']') || {}).textContent + '» debe ser un número sin signo negativo.'); el.setAttribute('aria-invalid', 'true'); }
      else el.removeAttribute('aria-invalid');
      nums[id] = v === '' ? 0 : Number(v);
    });
    if (conBruto && !(nums['c-bruto'] > 0)) errores.push('Escribe tu salario bruto del periodo (mayor que cero).');
    if (nums['c-fondo'] > 30) errores.push('El fondo de ahorro se captura como porcentaje (por ejemplo 5 o 13).');
    if (errores.length) { aviso(errores.join(' ')); return null; }
    return {
      periodicidad: per, mes: $('c-mes').value, zona: $('c-zona').value, antiguedad: nums['c-ant'] || 1,
      aguinaldoDias: $('c-agu').value === '' ? null : nums['c-agu'], primaPct: $('c-prima').value === '' ? null : nums['c-prima'], rt: nums['c-rt'],
      bruto: nums['c-bruto'], otrasGravadas: nums['c-ograv'], otrasExentas: nums['c-oexe'], horasExtra: nums['c-he'],
      descuentos: { infonavit: nums['c-infonavit'], fonacot: nums['c-fonacot'], pension: nums['c-pension'], caja: nums['c-caja'], otros: nums['c-otros'] },
      deduccionesAnual: nums['c-ded'],
      prest: { ptu: nums['c-ptu'], valesMes: nums['c-vales'], fondoPct: nums['c-fondo'], domingos: nums['c-dom'], bono: nums['c-bono'] },
      neto: nums['c-neto']
    };
  }

  var F = fmt, row = function (a, b, c, cls) { return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + a + '</td><td class="n">' + b + '</td><td>' + (c || '') + '</td></tr>'; };
  var NOM = { semanal: 'semana', catorcenal: 'catorcena', quincenal: 'quincena', mensual: 'mes' };

  function dona(r) {
    var partes = [['Lo que recibes (neto)', r.neto, 'c1'], ['ISR', r.isrRet, 'c2'], ['IMSS', r.imssRet, 'c3'], ['Otros descuentos', r.otros, 'c4']].filter(function (p) { return p[1] > 0; });
    var tot = partes.reduce(function (s, p) { return s + p[1]; }, 0) || 1, acc = 0, C2 = 2 * Math.PI * 40;
    var arcs = partes.map(function (p) { var l = p[1] / tot * C2, s = '<circle class="' + p[2] + '" r="40" cx="60" cy="60" fill="none" stroke-width="22" stroke-dasharray="' + l.toFixed(2) + ' ' + (C2 - l).toFixed(2) + '" stroke-dashoffset="' + (-acc).toFixed(2) + '" transform="rotate(-90 60 60)"/>'; acc += l; return s; }).join('');
    var desc = partes.map(function (p) { return p[0] + ' ' + (p[1] / tot * 100).toFixed(1) + ' %'; }).join(', ');
    return '<div class="dona"><svg width="150" height="150" viewBox="0 0 120 120" role="img" aria-label="Gráfica de a dónde va tu sueldo: ' + desc + '">' + arcs + '</svg><ul>' +
      partes.map(function (p) { return '<li><i class="' + p[2] + '"></i>' + p[0] + ': <strong>' + F(p[1]) + '</strong> (' + (p[1] / tot * 100).toFixed(1) + ' %)</li>'; }).join('') + '</ul></div>';
  }

  function pinta(r, extra) {
    ultimo = r;
    var n = NOM[r.periodicidad], m = r.porAnio / 12, t = r.isr;
    var h = (extra || '') +
      '<div class="kpis"><div><span>Bruto por ' + n + '</span><strong>' + F(r.percepciones) + '</strong></div><div><span>Neto por ' + n + '</span><strong>' + F(r.neto) + '</strong></div><div><span>Neto al mes (aprox.)</span><strong>' + F(r.neto * m) + '</strong></div><div><span>Tasa efectiva (ISR + IMSS)</span><strong>' + pct(r.tasaEfectiva) + '</strong></div></div>' +
      dona(r) +
      '<h4>1. Tu sueldo del periodo (' + r.dias + ' días)</h4><table><thead><tr><th>Concepto</th><th class="n">Importe</th><th>Qué significa</th></tr></thead><tbody>' +
      row('Salario bruto', F(r.bruto), 'Lo que ganas antes de descuentos. Salario diario: ' + F(r.sd) + '.') +
      row('Percepciones gravadas', F(r.gravado), 'La parte de tu pago que sí paga ISR.') +
      row('Percepciones exentas', F(r.exento), 'La parte libre de ISR' + (r.horasExtraExento ? ' (incluye ' + F(r.horasExtraExento) + ' de horas extra)' : '') + '.') +
      row('Total percepciones', F(r.percepciones), '', 'tot') + '</tbody></table>' +
      '<h4>2. Salario Base de Cotización (SBC)</h4><table><thead><tr><th>Concepto</th><th class="n">Valor</th><th>Explicación</th></tr></thead><tbody>' +
      row('Factor de integración', r.factor.toFixed(4), '1 + (' + r.aguD + ' días de aguinaldo + ' + r.vacDias + ' días de vacaciones × ' + r.primaP + ' % de prima) ÷ 365.') +
      row('SBC diario', F(r.sbc), 'Salario diario × factor' + (r.sbc !== r.sbcCalc ? ' (ajustado: no puede ser menor al salario mínimo ni mayor a 25 UMA)' : '') + '. Con él se calculan tus cuotas del IMSS.') +
      '</tbody></table>' +
      '<h4>3. ISR (tarifa del art. 96 LISR, ' + (r.periodicidad === 'catorcenal' ? 'tarifa diaria × 14' : 'tarifa ' + r.periodicidad) + ')</h4><table><thead><tr><th>Paso</th><th class="n">Importe</th><th>Explicación</th></tr></thead><tbody>' +
      row('Base gravable', F(r.gravado), 'Percepciones gravadas del periodo.') +
      row('Límite inferior', F(t.li), 'Renglón de la tarifa donde cae tu base.') +
      row('Excedente', F(t.exc), 'Base − límite inferior.') +
      row('% marginal', pct(t.pct), 'Se aplica solo al excedente.') +
      row('Impuesto marginal', F(t.marginal), 'Excedente × % marginal.') +
      row('Cuota fija', F(t.cuota), 'Monto fijo del renglón.') +
      row('ISR causado', F(r.isrCausado), 'Cuota fija + impuesto marginal.') +
      row('Subsidio para el empleo', '− ' + F(r.subsidio), r.aplicaSub ? 'Aplica porque tu ingreso gravado no pasa de ' + F(r.limiteSubsidio) + ' en el periodo. Máximo ' + F(r.subsidioMax) + '. Solo reduce el ISR: no se paga en efectivo.' : 'No aplica: tu ingreso gravado pasa de ' + F(r.limiteSubsidio) + ' en el periodo.') +
      row('ISR retenido', F(r.isrRet), r.esSM ? 'Ganas el salario mínimo: tu patrón no debe retenerte ISR (art. 96 LISR).' : 'Lo que tu patrón te descuenta y entera al SAT.', 'tot') + '</tbody></table>' +
      '<h4>4. Cuotas obreras del IMSS (lo que pagas tú)</h4><table><thead><tr><th>Seguro</th><th class="n">Importe</th><th>Cómo se calcula</th></tr></thead><tbody>' +
      row('Enfermedad y maternidad: excedente de 3 UMA', F(r.imss.excedente), C.imss.obrero.excedente3UMA + ' % sobre lo que tu SBC pase de 3 UMA (' + F(3 * r.uma) + ' diarios).') +
      row('Enfermedad y maternidad: prestaciones en dinero', F(r.imss.dinero), C.imss.obrero.prestacionesDinero + ' % del SBC × días.') +
      row('Enfermedad y maternidad: gastos médicos de pensionados', F(r.imss.gmp), C.imss.obrero.gastosMedicosPensionados + ' % del SBC × días.') +
      row('Invalidez y vida', F(r.imss.iv), C.imss.obrero.invalidezVida + ' % del SBC × días.') +
      row('Cesantía en edad avanzada y vejez', F(r.imss.cv), C.imss.obrero.cesantiaVejez + ' % del SBC × días (va a tu AFORE).') +
      row('Total IMSS que te descuentan', F(r.imssRet), r.esSM ? 'Ganas el salario mínimo: estas cuotas las paga tu patrón (art. 36 LSS).' : '', 'tot') + '</tbody></table>' +
      '<h4>5. Otros descuentos y neto</h4><table><tbody>' +
      row('INFONAVIT (crédito)', F(r.descuentos.infonavit || 0)) + row('FONACOT', F(r.descuentos.fonacot || 0)) + row('Pensión alimenticia', F(r.descuentos.pension || 0)) + row('Caja o fondo de ahorro (tu parte)', F(r.descuentos.caja || 0)) + row('Otros', F(r.descuentos.otros || 0)) +
      row('Salario neto', F(r.neto), 'Percepciones − ISR − IMSS − otros descuentos.', 'tot') + '</tbody></table>' +
      '<h4>6. Por periodo, mes y año</h4><table><thead><tr><th>Concepto</th><th class="n">Periodo</th><th class="n">Mes (aprox.)</th><th class="n">Año</th></tr></thead><tbody>' +
      [['Percepciones', r.percepciones], ['ISR retenido', r.isrRet], ['IMSS', r.imssRet], ['Otros descuentos', r.otros], ['Neto', r.neto]].map(function (x) { return '<tr><td>' + x[0] + '</td><td class="n">' + F(x[1]) + '</td><td class="n">' + F(x[1] * m) + '</td><td class="n">' + F(x[1] * r.porAnio) + '</td></tr>'; }).join('') +
      '</tbody></table><p class="muted">Año = ' + r.porAnio + ' pagos. Sin contar aguinaldo ni otras prestaciones (van en el punto 8).</p>' +
      '<h4>7. Lo que tu patrón paga por ti (informativo)</h4><table><thead><tr><th>Concepto</th><th class="n">Periodo</th><th>Tasa</th></tr></thead><tbody>' +
      row('Enfermedad y maternidad: cuota fija', F(r.patron.cuotaFija), C.imss.patron.cuotaFijaUMA + ' % de 1 UMA × días') +
      row('Enfermedad y maternidad: excedente de 3 UMA', F(r.patron.excedente), C.imss.patron.excedente3UMA + ' %') +
      row('Prestaciones en dinero', F(r.patron.dinero), C.imss.patron.prestacionesDinero + ' %') +
      row('Gastos médicos de pensionados', F(r.patron.gmp), C.imss.patron.gastosMedicosPensionados + ' %') +
      row('Invalidez y vida', F(r.patron.iv), C.imss.patron.invalidezVida + ' %') +
      row('Riesgos de trabajo', F(r.patron.rt), 'Prima de la empresa (editable)') +
      row('Guarderías y prestaciones sociales', F(r.patron.guarderias), C.imss.patron.guarderias + ' %') +
      row('Retiro (SAR)', F(r.patron.retiro), C.imss.patron.retiro + ' %') +
      row('Cesantía y vejez (patrón)', F(r.patron.cv), r.patron.cvPct + ' % según tu SBC (tabla 2026, por confirmar)') +
      row('INFONAVIT (aportación)', F(r.patron.infonavit), C.imss.patron.infonavit + ' %') +
      (r.patron.obreroQuePagaElPatron ? row('Cuotas obreras que el patrón cubre por salario mínimo', F(r.patron.obreroQuePagaElPatron), 'Art. 36 LSS') : '') +
      row('Total patronal', F(r.patron.total), 'Además de tu sueldo', 'tot') + '</tbody></table>' +
      pintaPrest(r) + pintaAnual(r);
    out.innerHTML = h;
    $('c-out-wrap').hidden = false;
  }

  function pintaPrest(r) {
    if (!r.prest.length) return '';
    return '<h4>8. Prestaciones del año (estimación)</h4><table><thead><tr><th>Prestación</th><th class="n">Bruto</th><th class="n">Exento</th><th class="n">Gravado</th><th class="n">ISR aprox.</th><th class="n">Te llega aprox.</th><th>Cómo se estimó</th></tr></thead><tbody>' +
      r.prest.map(function (p) { return '<tr><td>' + p.nombre + '</td><td class="n">' + F(p.monto) + '</td><td class="n">' + F(p.exento) + '</td><td class="n">' + F(p.gravado) + '</td><td class="n">' + F(p.isr) + '</td><td class="n">' + F(p.neto) + '</td><td>' + p.nota + '</td></tr>'; }).join('') +
      '<tr class="tot"><td>Total</td><td class="n">' + F(r.prestTot.monto) + '</td><td class="n">' + F(r.prestTot.exento) + '</td><td class="n">' + F(r.prestTot.gravado) + '</td><td class="n">' + F(r.prestTot.isr) + '</td><td class="n">' + F(r.prestTot.neto) + '</td><td></td></tr></tbody></table>' +
      '<p class="muted">El ISR de cada prestación se estimó como la diferencia de ISR de un mes con y sin ese pago (método general del art. 96). Tu patrón puede usar el método opcional del art. 174 del Reglamento y retener un poco distinto. Valor total de tu paquete en el año (sueldo + prestaciones, bruto): <strong>' + F(r.percepciones * r.porAnio + r.prestTot.monto) + '</strong>.</p>';
  }

  function pintaAnual(r) {
    var a = r.anual, s = a.saldo;
    if (r.esSM) return '<h4>9. Tu declaración anual</h4><p>Ganas el salario mínimo: tu patrón no te retiene ISR y, si solo tienes ese ingreso, <strong>no estás obligado</strong> a presentar declaración anual por sueldos.</p>';
    return '<h4>9. Estimación de tu declaración anual (art. 152 LISR)</h4><table><tbody>' +
      row('Ingresos gravados del año', F(a.gravado), 'Sueldo gravado × ' + r.porAnio + ' + parte gravada de prestaciones.') +
      row('Deducciones personales que capturaste', F(a.dedCapturadas), 'Médicos, dentista, intereses hipotecarios, etc.') +
      row('Tope de deducciones', F(a.topeDed), 'Lo menor entre 5 UMA anuales y 15 % de tus ingresos totales (' + F(a.ingresos) + ').') +
      row('Deducciones aplicadas', '− ' + F(a.ded), 'Colegiaturas y aportaciones voluntarias al retiro tienen su propio tope: aquí no se separan.') +
      row('Base del ISR anual', F(a.base)) +
      row('ISR del año', F(a.isr), 'Tarifa anual: cuota fija ' + F(a.tarifa.cuota) + ' + ' + pct(a.tarifa.pct) + ' sobre ' + F(a.tarifa.exc) + '.') +
      row('ISR que te retuvieron (estimado)', '− ' + F(a.retenido)) +
      row(s < 0 ? 'Saldo a favor estimado' : 'Saldo a cargo estimado', F(Math.abs(s)), s < 0 ? 'Podrías pedir devolución en tu anual.' : (s > 0 ? 'Podrías tener que pagar esa diferencia si presentas anual.' : ''), 'tot') +
      '</tbody></table><p>' + (a.obligado ? '<span class=\"mi i-warning\" aria-hidden=\"true\"></span> Con estos números <strong>sí estarías obligado</strong> a presentar declaración anual (ingresos mayores a ' + F(C.anual.obligadoSiSalariosMayorA) + ').' : 'Con estos números, si solo tienes un patrón todo el año y él hizo tu cálculo anual, <strong>no estarías obligado</strong> a presentar la anual. Aun así puedes presentarla para recuperar un saldo a favor.') + (r.aplicaSub ? ' Como recibes subsidio para el empleo, el cálculo anual puede salir «a cargo» aunque nunca te hayan dejado de retener: si no estás obligado a declarar, no tienes que presentarla.' : '') + '</p>';
  }

  function calcManual() {
    var e = leer(true); if (!e) return;
    try { pinta(Nomina.calcular(C, e)); aviso('Listo. Revisa tus resultados abajo.', true); $('c-out-wrap').scrollIntoView(); } catch (err) { aviso(err.message); }
  }
  function calcInverso() {
    var e = leer(false); if (!e) return;
    if (!(e.neto > 0)) { aviso('Escribe el neto que te depositaron por periodo (mayor que cero).'); return; }
    var r = Nomina.inverso(C, e, e.neto);
    var dif = Math.abs(r.neto - e.neto);
    pinta(r, '<div class="av av-imp" role="note"><p class="av-t"><span class=\"mi i-warning\" aria-hidden=\"true\"></span> Estimado</p><p>El banco solo muestra lo depositado; otros descuentos (INFONAVIT, FONACOT, pensión) pueden alterar el resultado. Bruto estimado: <strong>' + F(r.bruto) + '</strong> por ' + NOM[r.periodicidad] + (dif > 0.5 ? ' (el neto exacto no se puede reproducir; diferencia de ' + F(dif) + ', normalmente por el cambio de subsidio para el empleo)' : '') + '.</p></div>');
    $('c-bruto').value = r.bruto; aviso('Listo. Se estimó tu salario bruto a partir del depósito.', true); $('c-out-wrap').scrollIntoView();
  }

  /* ---------- Lectura de XML de nómina (CFDI 4.0 + Nómina 1.2) ---------- */
  var TP = { '001': 'Sueldos y salarios', '002': 'Aguinaldo', '003': 'PTU', '004': 'Reembolso de gastos médicos', '005': 'Fondo de ahorro', '006': 'Caja de ahorro', '010': 'Premio de puntualidad', '011': 'Prima de seguro de vida', '012': 'Seguro de gastos médicos mayores', '014': 'Subsidio por incapacidad', '015': 'Becas', '019': 'Horas extra', '020': 'Prima dominical', '021': 'Prima vacacional', '022': 'Prima por antigüedad', '023': 'Pagos por separación', '025': 'Indemnizaciones', '028': 'Comisiones', '029': 'Vales de despensa', '038': 'Otros ingresos por salarios', '049': 'Premio de asistencia' };
  var TD = { '001': 'IMSS (seguridad social)', '002': 'ISR', '003': 'Aportaciones a retiro', '004': 'Otros', '005': 'Aportaciones a vivienda', '006': 'Descuento por incapacidad', '007': 'Pensión alimenticia', '008': 'Renta', '009': 'Préstamo FOVISSSTE/INFONAVIT', '010': 'Crédito de vivienda (INFONAVIT)', '011': 'FONACOT', '012': 'Anticipo de salarios', '018': 'Caja de ahorro', '019': 'Cuotas sindicales', '020': 'Ausencia (faltas)', '021': 'Cuotas obrero-patronales' };
  var PER = { '01': 'diaria', '02': 'semanal', '03': 'catorcenal', '04': 'quincenal', '05': 'mensual', '10': 'decenal', '99': 'otra' };
  function porNombre(doc, n) { var all = doc.getElementsByTagName('*'), r = []; for (var i = 0; i < all.length; i++) if ((all[i].localName || all[i].nodeName.split(':').pop()) === n) r.push(all[i]); return r; }
  /* Texto del XML: se escapa antes de mostrarlo en la página. */
  function escH(v) { return String(v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function at(el, a) { return el ? escH(el.getAttribute(a) || '') : ''; }
  function nf(el, a) { var v = parseFloat(at(el, a)); return isFinite(v) ? v : 0; }
  function leeXML(texto, nombre) {
    nombre = escH(nombre);
    var doc = new DOMParser().parseFromString(texto, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error(nombre + ': no es un XML válido.');
    var comp = porNombre(doc, 'Comprobante')[0], nom = porNombre(doc, 'Nomina')[0];
    if (!comp || !nom) throw new Error(nombre + ': no es un recibo de nómina (falta el complemento Nómina).');
    var rec = porNombre(nom, 'Receptor')[0], per = porNombre(nom, 'Percepciones')[0], ded = porNombre(nom, 'Deducciones')[0];
    var x = {
      archivo: nombre, version: at(comp, 'Version'), fecha: at(nom, 'FechaPago') || at(comp, 'Fecha').slice(0, 10),
      inicio: at(nom, 'FechaInicialPago'), fin: at(nom, 'FechaFinalPago'), dias: nf(nom, 'NumDiasPagados'), tipo: at(nom, 'TipoNomina'),
      periodicidad: PER[at(rec, 'PeriodicidadPago')] || at(rec, 'PeriodicidadPago'), sbc: nf(rec, 'SalarioBaseCotApor'), sdi: nf(rec, 'SalarioDiarioIntegrado'),
      antiguedad: at(rec, 'Antigüedad') || at(rec, 'Antiguedad'),
      gravado: nf(per, 'TotalGravado'), exento: nf(per, 'TotalExento'), totalPercepciones: nf(nom, 'TotalPercepciones'), totalDeducciones: nf(nom, 'TotalDeducciones'), otrosPagos: nf(nom, 'TotalOtrosPagos'),
      total: nf(comp, 'Total'), percepciones: [], deducciones: [], isr: 0, imss: 0, subsidioCausado: 0, otrasDed: 0
    };
    porNombre(nom, 'Percepcion').forEach(function (p) { var t = at(p, 'TipoPercepcion'); x.percepciones.push({ tipo: t, nombre: TP[t] || at(p, 'Concepto') || 'Tipo ' + t, gravado: nf(p, 'ImporteGravado'), exento: nf(p, 'ImporteExento') }); });
    porNombre(nom, 'Deduccion').forEach(function (p) { var t = at(p, 'TipoDeduccion'), imp = nf(p, 'Importe'); x.deducciones.push({ tipo: t, nombre: TD[t] || at(p, 'Concepto') || 'Tipo ' + t, importe: imp }); if (t === '002') x.isr += imp; else if (t === '001') x.imss += imp; else x.otrasDed += imp; });
    porNombre(nom, 'SubsidioAlEmpleo').forEach(function (s) { x.subsidioCausado += nf(s, 'SubsidioCausado'); });
    x.neto = r2(x.totalPercepciones + x.otrosPagos - x.totalDeducciones);
    if (!x.total) x.total = x.neto;
    return x;
  }
  function revisaXML(x) {
    // Recalcula ISR e IMSS con los datos del propio recibo
    var dias = x.dias || (C.periodicidad[x.periodicidad] || {}).dias || 15;
    var tabla = x.periodicidad === 'mensual' ? C.isr.mensual : x.periodicidad === 'quincenal' && dias === 15 ? C.isr.quincenal : x.periodicidad === 'semanal' && dias === 7 ? C.isr.semanal : null;
    var mult = tabla ? 1 : dias; tabla = tabla || C.isr.diaria;
    var uma = x.fecha < C.uma.vigenteDesde ? C.uma.enero : C.uma;
    var t = tarifaT(tabla, x.gravado, mult);
    var lim = C.subsidioEmpleo.limiteIngresosMensual / 30.4 * dias, pctS = x.fecha < C.uma.vigenteDesde ? C.subsidioEmpleo.porcentajeUMAEnero : C.subsidioEmpleo.porcentajeUMA;
    var sub = x.gravado <= lim ? Math.min(t.isr, r2(uma.mensual * pctS / 100 / 30.4 * dias)) : 0;
    var isrEsp = r2(Math.max(0, t.isr - sub));
    var o = C.imss.obrero, b = x.sbc * dias;
    var imssEsp = x.sbc ? r2(r2(Math.max(0, x.sbc - 3 * uma.diaria) * dias * o.excedente3UMA / 100) + [o.prestacionesDinero, o.gastosMedicosPensionados, o.invalidezVida, o.cesantiaVejez].reduce(function (s2, t) { return s2 + r2(b * t / 100); }, 0)) : 0;
    var sm = C.salarioMinimo.general, esSM = x.gravado / dias <= sm + 0.01;
    if (esSM) { isrEsp = 0; imssEsp = 0; }
    return { isrEsp: isrEsp, imssEsp: imssEsp, difIsr: r2(x.isr - isrEsp), difImss: r2(x.imss - imssEsp), sub: sub, dias: dias };
  }
  function pintaXML() {
    if (!xmls.length) return;
    xmls.sort(function (a, b) { return a.fecha < b.fecha ? -1 : 1; });
    var tol = function (v, base) { return Math.abs(v) <= Math.max(1, Math.abs(base) * 0.01); };
    var filas = '', meses = {}, tot = { g: 0, e: 0, isr: 0, imss: 0, otras: 0, neto: 0 }, malos = 0;
    xmls.forEach(function (x) {
      var v = revisaXML(x), ok = tol(v.difIsr, v.isrEsp) && tol(v.difImss, v.imssEsp); if (!ok) malos++;
      var mes = x.fecha.slice(0, 7); meses[mes] = meses[mes] || { g: 0, e: 0, isr: 0, imss: 0, otras: 0, neto: 0 };
      [meses[mes], tot].forEach(function (a) { a.g += x.gravado; a.e += x.exento; a.isr += x.isr; a.imss += x.imss; a.otras += x.otrasDed; a.neto += x.neto; });
      filas += '<tr><td>' + x.fecha + '<br><small>' + x.archivo + '</small></td><td>' + x.periodicidad + ' (' + v.dias + ' días)</td><td class="n">' + F(x.gravado) + '</td><td class="n">' + F(x.exento) + '</td><td class="n">' + F(x.isr) + '<br><small>esperado ' + F(v.isrEsp) + '</small></td><td class="n">' + F(x.imss) + '<br><small>esperado ' + F(v.imssEsp) + '</small></td><td class="n">' + F(x.otrasDed) + '</td><td class="n">' + F(x.neto) + '</td><td>' + (ok ? '<span class="ok-t"><span class=\"mi i-check-circle\" aria-hidden=\"true\"></span> Cuadra</span>' : '<span class="bad-t"><span class=\"mi i-warning\" aria-hidden=\"true\"></span> Revisa con tu patrón</span>') + '</td></tr>';
    });
    var ult = xmls[xmls.length - 1];
    var h = '<h4>Recibos cargados (' + xmls.length + ')</h4><table><thead><tr><th>Fecha de pago</th><th>Periodo</th><th class="n">Gravado</th><th class="n">Exento</th><th class="n">ISR</th><th class="n">IMSS</th><th class="n">Otros desc.</th><th class="n">Neto</th><th>Revisión</th></tr></thead><tbody>' + filas +
      '<tr class="tot"><td colspan="2">Total del año cargado</td><td class="n">' + F(tot.g) + '</td><td class="n">' + F(tot.e) + '</td><td class="n">' + F(tot.isr) + '</td><td class="n">' + F(tot.imss) + '</td><td class="n">' + F(tot.otras) + '</td><td class="n">' + F(tot.neto) + '</td><td></td></tr></tbody></table>' +
      '<h4>Acumulado por mes</h4><table><thead><tr><th>Mes</th><th class="n">Gravado</th><th class="n">Exento</th><th class="n">ISR</th><th class="n">IMSS</th><th class="n">Neto</th></tr></thead><tbody>' +
      Object.keys(meses).sort().map(function (k) { var a = meses[k]; return '<tr><td>' + k + '</td><td class="n">' + F(a.g) + '</td><td class="n">' + F(a.e) + '</td><td class="n">' + F(a.isr) + '</td><td class="n">' + F(a.imss) + '</td><td class="n">' + F(a.neto) + '</td></tr>'; }).join('') + '</tbody></table>' +
      '<h4>Detalle del recibo más reciente (' + ult.fecha + ')</h4><table><thead><tr><th>Concepto</th><th class="n">Gravado / importe</th><th class="n">Exento</th></tr></thead><tbody>' +
      ult.percepciones.map(function (p) { return '<tr><td>+ ' + p.nombre + ' (' + p.tipo + ')</td><td class="n">' + F(p.gravado) + '</td><td class="n">' + F(p.exento) + '</td></tr>'; }).join('') +
      ult.deducciones.map(function (p) { return '<tr><td>− ' + p.nombre + ' (' + p.tipo + ')</td><td class="n">' + F(p.importe) + '</td><td></td></tr>'; }).join('') +
      (ult.subsidioCausado ? '<tr><td>Subsidio para el empleo causado</td><td class="n">' + F(ult.subsidioCausado) + '</td><td></td></tr>' : '') +
      '<tr class="tot"><td>Neto del recibo</td><td class="n">' + F(ult.neto) + '</td><td></td></tr></tbody></table>' +
      '<p>SBC del recibo: <strong>' + F(ult.sbc) + '</strong> · Días pagados: <strong>' + ult.dias + '</strong> · Antigüedad: ' + (ult.antiguedad || 'no indicada') + '</p>' +
      (malos ? '<div class="av av-err" role="note"><p class="av-t"><span class=\"mi i-cancel\" aria-hidden=\"true\"></span> Revisa con tu patrón</p><p>En ' + malos + ' recibo(s) el ISR o el IMSS no coincide con nuestro cálculo (tolerancia de $1 o 1 %). Causas posibles:</p><ul><li>Tu patrón usa otro método válido (por ejemplo, ajuste mensual del ISR o art. 174 del Reglamento en aguinaldo o PTU).</li><li>El recibo incluye días de incapacidad, faltas o pagos de otro periodo.</li><li>El SBC del recibo está mal integrado o desactualizado.</li><li>Error en el subsidio para el empleo o en la tarifa usada.</li><li>Recibo de nómina extraordinaria (TipoNomina = E).</li></ul><p>Lleva este cuadro a Recursos Humanos y pide que te expliquen la diferencia. Ve <a href="#fallas-nomina">Fallas de nómina</a>.</p></div>' : '<p class="ok-t"><span class=\"mi i-check-circle\" aria-hidden=\"true\"></span> Tus recibos cuadran con el cálculo de la guía.</p>');
    $('xml-res').innerHTML = h;
    // Llevar datos del último recibo al formulario
    if (C.periodicidad[ult.periodicidad]) $('c-per').value = ult.periodicidad;
    var sueldo = ult.percepciones.filter(function (p) { return p.tipo === '001'; }).reduce(function (s, p) { return s + p.gravado + p.exento; }, 0);
    if (sueldo) $('c-bruto').value = r2(sueldo);
  }
  $('c-xml').addEventListener('change', function () {
    var fs = [].slice.call(this.files || []); if (!fs.length) return;
    var pend = fs.length, err = [];
    fs = fs.filter(function (f) { if (f.size > 2e6) { err.push(f.name + ': pesa más de 2 MB, no parece un recibo de nómina.'); return false; } return true; }).slice(0, 60);
    pend = fs.length; if (!pend) { aviso(err.join(' ')); this.value = ''; return; }
    fs.forEach(function (f) {
      var rd = new FileReader();
      rd.onload = function () { try { var x = leeXML(rd.result, f.name); if (!xmls.some(function (y) { return y.archivo === x.archivo && y.fecha === x.fecha; })) xmls.push(x); } catch (e) { err.push(e.message); } if (!--pend) { pintaXML(); aviso(err.length ? err.join(' ') : 'Se leyeron ' + xmls.length + ' recibo(s). El último se copió al formulario B para que puedas ver el desglose completo.', !err.length); } };
      rd.onerror = function () { err.push(f.name + ': no se pudo leer.'); if (!--pend) aviso(err.join(' ')); };
      rd.readAsText(f);
    });
    this.value = '';
  });
  $('b-xml-limpiar').addEventListener('click', function () { xmls = []; $('xml-res').innerHTML = ''; aviso('Se quitaron los recibos cargados.', true); });

  /* ---------- CSV del banco ---------- */
  var movs = [];
  $('c-csv').addEventListener('change', function () {
    var f = this.files && this.files[0]; if (!f) return;
    if (f.size > 5e6) { aviso('El archivo pesa más de 5 MB. Exporta solo los movimientos del año.'); this.value = ''; return; }
    var rd = new FileReader();
    rd.onload = function () {
      var lineas = String(rd.result).split(/\r?\n/).filter(function (l) { return l.trim(); });
      if (!lineas.length) { aviso('El archivo está vacío.'); return; }
      var sep = (lineas[0].match(/;/g) || []).length > (lineas[0].match(/,/g) || []).length ? ';' : ',';
      var parte = function (l) { var r = [], c = '', q = false; for (var i = 0; i < l.length; i++) { var ch = l[i]; if (ch === '"') q = !q; else if (ch === sep && !q) { r.push(c); c = ''; } else c += ch; } r.push(c); return r.map(function (s) { return s.trim(); }); };
      var cab = parte(lineas[0]).map(function (s) { return s.toLowerCase(); });
      var col = cab.findIndex(function (s) { return /abono|dep[oó]sito|cr[eé]dito|ingreso/.test(s); });
      var inicio = col >= 0 || cab.some(function (s) { return /fecha|descrip|concepto/.test(s); }) ? 1 : 0;
      movs = [];
      lineas.slice(inicio).forEach(function (l, i) {
        var c = parte(l), monto = NaN;
        var aNum = function (s) { var v = String(s).replace(/[$\s]/g, ''); if (/^-?\d{1,3}(\.\d{3})*,\d{2}$/.test(v)) v = v.replace(/\./g, '').replace(',', '.'); else v = v.replace(/,/g, ''); return /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : NaN; };
        if (col >= 0) monto = aNum(c[col]); else for (var j = c.length - 1; j >= 0; j--) { var v = aNum(c[j]); if (isFinite(v) && v > 0 && /[.,]\d{2}$/.test(c[j])) { monto = v; break; } }
        if (!(monto > 0)) return;
        var desc = c.filter(function (s) { return isNaN(aNum(s)); }).join(' · ');
        movs.push({ i: i, desc: desc, monto: monto, nom: /n[oó]mina|sueldo|salario|pago de nom|payroll/i.test(desc) });
      });
      if (!movs.length) { aviso('No se encontraron depósitos en el archivo. Revisa que sea un CSV exportado de tu banco.'); return; }
      $('csv-lista').innerHTML = '<p>Marca los depósitos que son tu nómina:</p><ul class="chk">' + movs.map(function (m, k) { return '<li><label><input type="checkbox" data-m="' + k + '"' + (m.nom ? ' checked' : '') + '> <span>' + escH(m.desc) + ' — <strong>' + F(m.monto) + '</strong></span></label></li>'; }).join('') + '</ul>';
      $('c-usar-csv').hidden = false;
      aviso('Se encontraron ' + movs.length + ' depósitos. Marca los de nómina y oprime «Usar el promedio».', true);
    };
    rd.readAsText(f);
    this.value = '';
  });
  $('c-usar-csv').addEventListener('click', function () {
    var sel = [].slice.call(d.querySelectorAll('#csv-lista input:checked')).map(function (c) { return movs[+c.getAttribute('data-m')].monto; });
    if (!sel.length) { aviso('Marca al menos un depósito de nómina.'); return; }
    $('c-neto').value = r2(sel.reduce(function (a, b) { return a + b; }, 0) / sel.length);
    aviso('Promedio de ' + sel.length + ' depósito(s): ' + F(+$('c-neto').value) + '. Ahora oprime «Estimar mi bruto».', true);
  });

  /* ---------- Exportar, imprimir, pruebas ---------- */
  $('b-calc').addEventListener('click', calcManual);
  $('b-inv').addEventListener('click', calcInverso);
  $('b-print').addEventListener('click', function () { if (!ultimo) { aviso('Primero calcula tu nómina.'); return; } d.body.classList.add('imprime-calc'); print(); });
  $('b-csv').addEventListener('click', function () {
    if (!ultimo) { aviso('Primero calcula tu nómina.'); return; }
    var r = ultimo, L = [['Concepto', 'Importe']];
    var add = function (a, b) { L.push([a, typeof b === 'number' ? b.toFixed(2) : b]); };
    add('Periodicidad', r.periodicidad); add('Días del periodo', r.dias); add('Salario bruto', r.bruto); add('Percepciones gravadas', r.gravado); add('Percepciones exentas', r.exento);
    add('Factor de integración', r.factor.toFixed(4)); add('SBC diario', r.sbc); add('ISR causado', r.isrCausado); add('Subsidio para el empleo', r.subsidio); add('ISR retenido', r.isrRet);
    add('IMSS excedente 3 UMA', r.imss.excedente); add('IMSS prestaciones en dinero', r.imss.dinero); add('IMSS gastos médicos pensionados', r.imss.gmp); add('IMSS invalidez y vida', r.imss.iv); add('IMSS cesantía y vejez', r.imss.cv); add('IMSS total retenido', r.imssRet);
    add('Otros descuentos', r.otros); add('Salario neto', r.neto); add('Tasa efectiva %', r.tasaEfectiva.toFixed(2)); add('Costo patronal del periodo', r.patron.total);
    r.prest.forEach(function (p) { add('Prestación: ' + p.nombre + ' (bruto)', p.monto); add('Prestación: ' + p.nombre + ' (ISR aprox.)', p.isr); });
    add('ISR anual estimado', r.anual.isr); add('ISR retenido anual estimado', r.anual.retenido); add('Saldo anual (+ a cargo / − a favor)', r.anual.saldo);
    descarga('mi_nomina_2026.csv', L.map(function (l) { return l.map(function (c) { var t = String(c); if (/^[=+\-@\t\r]/.test(t) && isNaN(Number(t))) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n'));
  });
  $('b-limpiar').addEventListener('click', function () { CAMPOS.forEach(function (id) { var el = $(id); if (el && el.tagName !== 'SELECT') el.value = ''; }); $('c-per').value = ''; Store.set('calc', {}); out.innerHTML = ''; $('c-out-wrap').hidden = true; aviso('Se limpiaron los datos de la calculadora.', true); });

  $('b-pruebas').addEventListener('click', function () {
    var casos = G.CASOS_PRUEBA, h = '', todos = true;
    casos.forEach(function (cp) {
      var r = Nomina.calcular(C, cp.entrada);
      var cmp = Object.keys(cp.esperado).map(function (k) { var v = k.split('.').reduce(function (o, p) { return o[p]; }, r); var ok = Math.abs(v - cp.esperado[k]) < 0.015; if (!ok) todos = false; return '<tr><td>' + k + '</td><td class="n">' + F(cp.esperado[k]) + '</td><td class="n">' + F(v) + '</td><td>' + (ok ? '<span class="ok-t"><span class=\"mi i-check-circle\" aria-hidden=\"true\"></span></span>' : '<span class="bad-t"><span class=\"mi i-cancel\" aria-hidden=\"true\"></span></span>') + '</td></tr>'; }).join('');
      h += '<h4>' + cp.nombre + '</h4><table><thead><tr><th>Dato</th><th class="n">Esperado</th><th class="n">Calculado</th><th>¿Igual?</th></tr></thead><tbody>' + cmp + '</tbody></table>';
    });
    $('pruebas-res').innerHTML = '<p class="' + (todos ? 'ok-t' : 'bad-t') + '">' + (todos ? '<span class=\"mi i-check-circle\" aria-hidden=\"true\"></span> La calculadora reproduce los 3 casos de prueba.' : '<span class=\"mi i-cancel\" aria-hidden=\"true\"></span> Algún caso no coincide: revisa el bloque de configuración.') + '</p>' + h;
    d.body.setAttribute('data-pruebas', todos ? 'ok' : 'error');
  });
  d.querySelectorAll('[data-caso]').forEach(function (b) {
    b.addEventListener('click', function () {
      var cp = G.CASOS_PRUEBA[+b.getAttribute('data-caso')], e = cp.entrada;
      if (window.verPestana) window.verPestana('pn-manual');
      $('c-per').value = e.periodicidad; $('c-mes').value = e.mes; $('c-zona').value = e.zona; $('c-ant').value = e.antiguedad; $('c-agu').value = ''; $('c-prima').value = ''; $('c-bruto').value = e.bruto;
      ['c-ograv', 'c-oexe', 'c-he', 'c-infonavit', 'c-fonacot', 'c-pension', 'c-caja', 'c-otros', 'c-ded', 'c-ptu', 'c-vales', 'c-fondo', 'c-dom', 'c-bono'].forEach(function (id) { $(id).value = ''; });
      calcManual();
    });
  });
})(typeof window !== 'undefined' ? window : globalThis);

/* Calculadoras simples (estimaciones). Funcionan sin internet. */
(function () {
  'use strict';
  var d = document, C = window.CFG, $ = function (id) { return d.getElementById(id); };
  function val(id) { var el = $(id); if (!el) return 0; var v = String(el.value).replace(/[$,\s]/g, ''); if (v === '') return 0; var n = Number(v); if (isNaN(n) || n < 0) { el.setAttribute('aria-invalid', 'true'); throw new Error('Revisa el campo «' + (d.querySelector('label[for=' + id + ']') || {}).textContent + '»: debe ser un número sin signo negativo.'); } el.removeAttribute('aria-invalid'); return n; }
  function enlaza(btn, outId, fn) {
    var b = $(btn); if (!b) return;
    b.addEventListener('click', function () { var o = $(outId); try { o.innerHTML = fn(); o.className = 'res'; } catch (e) { o.innerHTML = '<p class="msg e">' + e.message + '</p>'; } });
  }
  // ISR RESICO personas físicas (mensual)
  enlaza('m-resico-b', 'm-resico-o', function () {
    var ing = val('m-resico-ing'), ret = val('m-resico-ret'), t = C.resicoPF.mensual, p = t[t.length - 1][1];
    for (var i = 0; i < t.length; i++) if (ing <= t[i][0]) { p = t[i][1]; break; }
    var isr = r2(ing * p / 100), pagar = r2(Math.max(0, isr - ret));
    return '<table><tbody><tr><td>Ingresos cobrados del mes (sin IVA)</td><td class="n">' + fmt(ing) + '</td></tr><tr><td>Tasa que te toca</td><td class="n">' + pct(p) + '</td></tr><tr><td>ISR del mes</td><td class="n">' + fmt(isr) + '</td></tr><tr><td>Menos ISR que te retuvieron personas morales (' + C.resicoPF.retencionPersonaMoral + ' %)</td><td class="n">− ' + fmt(ret) + '</td></tr><tr class="tot"><td>ISR a pagar estimado</td><td class="n">' + fmt(pagar) + '</td></tr></tbody></table>' + (ing * 12 > C.resicoPF.limiteAnual ? '<p class="bad-t"><span class=\"mi i-warning\" aria-hidden=\"true\"></span> A este ritmo pasarías de ' + fmt(C.resicoPF.limiteAnual) + ' al año: saldrías de RESICO.</p>' : '');
  });
  // Tope de deducciones personales
  enlaza('m-tope-b', 'm-tope-o', function () {
    var ing = val('m-tope-ing'), ded = val('m-tope-ded'), u = C.uma.anual * C.deduccionesPersonales.topeGlobalUMAanual, p = ing * C.deduccionesPersonales.topeGlobalPctIngresos / 100, tope = Math.min(u, p);
    return '<table><tbody><tr><td>5 UMA anuales</td><td class="n">' + fmt(u) + '</td></tr><tr><td>15 % de tus ingresos totales</td><td class="n">' + fmt(p) + '</td></tr><tr class="tot"><td>Tu tope (el menor)</td><td class="n">' + fmt(tope) + '</td></tr><tr><td>Deducciones que tienes</td><td class="n">' + fmt(ded) + '</td></tr><tr class="tot"><td>Puedes deducir</td><td class="n">' + fmt(Math.min(ded, tope)) + '</td></tr></tbody></table>' + (ded > tope ? '<p>Te sobran ' + fmt(ded - tope) + ' que no podrás deducir (salvo colegiaturas y aportaciones voluntarias al retiro, que tienen su propio límite).</p>' : '');
  });
  // IVA a pagar o a favor
  enlaza('m-iva-b', 'm-iva-o', function () {
    var cob = val('m-iva-cob'), pag = val('m-iva-pag'), ret = val('m-iva-ret'), fav = val('m-iva-fav'), tasa = ($('m-iva-tasa') || {}).value === '8' ? 8 : 16;
    var trasl = r2(cob * tasa / 100), acr = r2(pag), res = r2(trasl - ret - acr - fav);
    return '<table><tbody><tr><td>IVA que cobraste (' + tasa + ' % de ' + fmt(cob) + ')</td><td class="n">' + fmt(trasl) + '</td></tr><tr><td>Menos IVA que te retuvieron</td><td class="n">− ' + fmt(ret) + '</td></tr><tr><td>Menos IVA acreditable de tus gastos</td><td class="n">− ' + fmt(acr) + '</td></tr><tr><td>Menos saldo a favor de meses anteriores</td><td class="n">− ' + fmt(fav) + '</td></tr><tr class="tot"><td>' + (res >= 0 ? 'IVA a pagar estimado' : 'IVA a favor estimado') + '</td><td class="n">' + fmt(Math.abs(res)) + '</td></tr></tbody></table>';
  });
  // Pago provisional persona moral, régimen general
  enlaza('m-pm-b', 'm-pm-o', function () {
    var ing = val('m-pm-ing'), cu = val('m-pm-cu'), per = val('m-pm-per'), prev = val('m-pm-prev'), ret = val('m-pm-ret');
    if (cu >= 1) throw new Error('El coeficiente de utilidad es un número menor que 1, por ejemplo 0.1250.');
    var ut = r2(ing * cu), base = Math.max(0, r2(ut - per)), isr = r2(base * 0.30), pagar = r2(Math.max(0, isr - prev - ret));
    return '<table><tbody><tr><td>Ingresos acumulados del 1 de enero al mes</td><td class="n">' + fmt(ing) + '</td></tr><tr><td>× Coeficiente de utilidad</td><td class="n">' + cu + '</td></tr><tr><td>= Utilidad fiscal estimada</td><td class="n">' + fmt(ut) + '</td></tr><tr><td>− Pérdidas fiscales pendientes</td><td class="n">− ' + fmt(per) + '</td></tr><tr><td>= Base</td><td class="n">' + fmt(base) + '</td></tr><tr><td>ISR al 30 %</td><td class="n">' + fmt(isr) + '</td></tr><tr><td>− Pagos provisionales anteriores del año</td><td class="n">− ' + fmt(prev) + '</td></tr><tr><td>− Retenciones de ISR</td><td class="n">− ' + fmt(ret) + '</td></tr><tr class="tot"><td>Pago provisional estimado</td><td class="n">' + fmt(pagar) + '</td></tr></tbody></table>';
  });
  // Pago provisional RESICO persona moral (flujo)
  enlaza('m-rpm-b', 'm-rpm-o', function () {
    var ing = val('m-rpm-ing'), ded = val('m-rpm-ded'), prev = val('m-rpm-prev'), ret = val('m-rpm-ret');
    var base = Math.max(0, r2(ing - ded)), isr = r2(base * 0.30), pagar = r2(Math.max(0, isr - prev - ret));
    return '<table><tbody><tr><td>Ingresos cobrados del 1 de enero al mes</td><td class="n">' + fmt(ing) + '</td></tr><tr><td>− Deducciones pagadas en el mismo periodo</td><td class="n">− ' + fmt(ded) + '</td></tr><tr><td>= Utilidad</td><td class="n">' + fmt(base) + '</td></tr><tr><td>ISR al 30 %</td><td class="n">' + fmt(isr) + '</td></tr><tr><td>− Pagos provisionales anteriores</td><td class="n">− ' + fmt(prev) + '</td></tr><tr><td>− Retenciones</td><td class="n">− ' + fmt(ret) + '</td></tr><tr class="tot"><td>Pago provisional estimado</td><td class="n">' + fmt(pagar) + '</td></tr></tbody></table>';
  });
  // Costo de un empleado (M2)
  enlaza('m-emp-b', 'm-emp-o', function () {
    if (!window.Nomina) return '';
    var s = val('m-emp-sal'); if (!(s > 0)) throw new Error('Escribe el sueldo mensual bruto.');
    var r = Nomina.calcular(C, { periodicidad: 'mensual', mes: 'feb', zona: ($('m-emp-zona') || {}).value || 'general', antiguedad: val('m-emp-ant') || 1, bruto: s, rt: val('m-emp-rt') });
    var agu = r.prest[0] ? r.prest[0].monto : 0, pv = r.prest[1] ? r.prest[1].monto : 0, isn = r2(s * val('m-emp-isn') / 100);
    var prop = r2((agu + pv) / 12), mes = r2(s + r.patron.total + isn + prop);
    return '<table><tbody><tr><td>Sueldo bruto mensual</td><td class="n">' + fmt(s) + '</td></tr><tr><td>Cuotas IMSS, SAR e INFONAVIT a cargo de la empresa</td><td class="n">' + fmt(r.patron.total) + '</td></tr><tr><td>Impuesto estatal sobre nómina (tasa capturada)</td><td class="n">' + fmt(isn) + '</td></tr><tr><td>Aguinaldo y prima vacacional (parte del mes)</td><td class="n">' + fmt(prop) + '</td></tr><tr class="tot"><td>Costo mensual aproximado</td><td class="n">' + fmt(mes) + '</td></tr><tr><td>Neto que recibe el trabajador</td><td class="n">' + fmt(r.neto) + '</td></tr><tr><td>ISR que retienes y enteras</td><td class="n">' + fmt(r.isrRet) + '</td></tr><tr><td>IMSS que retienes al trabajador</td><td class="n">' + fmt(r.imssRet) + '</td></tr></tbody></table>';
  });
})();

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
