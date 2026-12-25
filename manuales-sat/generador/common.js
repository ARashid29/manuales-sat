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
