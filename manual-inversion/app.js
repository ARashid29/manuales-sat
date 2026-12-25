
/* =====================================================================
   SIMULADORES — funciones puras, sin DOM (reutilizables en «Mi Sueldo»)
   Todas las tasas en porcentaje: 7 = 7 %.
   ===================================================================== */
(function (global) {
  'use strict';
  function num(v, d) { v = Number(v); return isFinite(v) ? v : (d || 0); }

  /**
   * Interés compuesto con capitalización mensual.
   * Aportaciones al FINAL de cada mes.
   * @param {{inicial:number, aportacionMensual:number, tasaAnual:number, anios:number}} p
   * @returns {{final:number, aportado:number, intereses:number, serie:Array<{anio:number,saldo:number,aportado:number}>}}
   */
  function interesCompuesto(p) {
    var P = num(p.inicial), A = num(p.aportacionMensual), i = num(p.tasaAnual) / 100 / 12, n = Math.max(0, Math.round(num(p.anios)));
    var saldo = P, aportado = P, serie = [{ anio: 0, saldo: saldo, aportado: aportado }];
    for (var m = 1; m <= n * 12; m++) {
      saldo = saldo * (1 + i) + A; aportado += A;
      if (m % 12 === 0) serie.push({ anio: m / 12, saldo: saldo, aportado: aportado });
    }
    return { final: saldo, aportado: aportado, intereses: saldo - aportado, serie: serie };
  }

  /**
   * Compara invertir todo al inicio vs en partes iguales (DCA) al INICIO de cada mes.
   * Capitalización mensual con tasa constante.
   * @param {{monto:number, mesesDCA:number, tasaAnual:number, anios:number}} p
   */
  function dcaVsUnica(p) {
    var M = num(p.monto), k = Math.max(1, Math.round(num(p.mesesDCA, 1))), i = num(p.tasaAnual) / 100 / 12, n = Math.max(0, Math.round(num(p.anios)));
    var u = M, d = 0, parte = M / k, sU = [M], sD = [0];
    var meses = n * 12;
    for (var m = 0; m < meses; m++) {
      if (m < k) d += parte;
      u *= (1 + i); d *= (1 + i);
      if ((m + 1) % 12 === 0) { sU.push(u); sD.push(d); }
    }
    return { unica: u, dca: d, serieUnica: sU, serieDCA: sD };
  }

  /**
   * Pérdida de poder de compra.
   * @param {{monto:number, inflacionAnual:number, anios:number}} p
   */
  function inflacion(p) {
    var M = num(p.monto), r = num(p.inflacionAnual) / 100, n = Math.max(0, Math.round(num(p.anios)));
    var serie = [], costo = [];
    for (var a = 0; a <= n; a++) { serie.push(M / Math.pow(1 + r, a)); costo.push(M * Math.pow(1 + r, a)); }
    return { poderCompra: serie[n], costoFuturo: costo[n], serie: serie, serieCosto: costo };
  }

  /**
   * Efecto de una comisión anual. Capitalización anual; tasa neta = rendimiento − comisión.
   * Aportación anual al FINAL de cada año.
   * @param {{inicial:number, aportacionAnual:number, tasaAnual:number, comisionAnual:number, anios:number}} p
   */
  function comisiones(p) {
    var P = num(p.inicial), A = num(p.aportacionAnual), r = num(p.tasaAnual) / 100, c = num(p.comisionAnual) / 100, n = Math.max(0, Math.round(num(p.anios)));
    var s = P, k = P, sS = [P], sC = [P];
    for (var a = 1; a <= n; a++) { s = s * (1 + r) + A; k = k * (1 + r - c) + A; sS.push(s); sC.push(k); }
    return { sinComision: s, conComision: k, diferencia: s - k, serieSin: sS, serieCon: sC };
  }

  /**
   * ¿Cuánto necesito para mi retiro? Todo en pesos de hoy (tasa REAL).
   * Capital = valor presente de una renta mensual (gasto − pensión) durante el retiro.
   * Aportación mensual (al final de cada mes) para cubrir el faltante tras crecer el ahorro actual.
   * @param {{edadActual:number, edadRetiro:number, aniosRetiro:number, gastoMensual:number, pensionMensual:number, ahorroActual:number, tasaRealAnual:number}} p
   */
  function retiro(p) {
    var i = num(p.tasaRealAnual) / 100 / 12;
    var N = Math.max(0, Math.round(num(p.aniosRetiro))) * 12;
    var M = Math.max(0, Math.round(num(p.edadRetiro) - num(p.edadActual))) * 12;
    var necesidad = Math.max(0, num(p.gastoMensual) - num(p.pensionMensual));
    var capital = i === 0 ? necesidad * N : necesidad * (1 - Math.pow(1 + i, -N)) / i;
    var fvAhorro = num(p.ahorroActual) * Math.pow(1 + i, M);
    var faltante = Math.max(0, capital - fvAhorro);
    var aport = M === 0 ? faltante : (i === 0 ? faltante / M : faltante * i / (Math.pow(1 + i, M) - 1));
    var serie = [], saldo = num(p.ahorroActual);
    serie.push(saldo);
    for (var m = 1; m <= M; m++) { saldo = saldo * (1 + i) + aport; if (m % 12 === 0) serie.push(saldo); }
    return { capitalNecesario: capital, valorFuturoAhorro: fvAhorro, faltante: faltante, aportacionMensual: aport, necesidadMensual: necesidad, serie: serie };
  }

  var casos = [
    { nombre: 'Interés compuesto', fn: function () { return interesCompuesto({ inicial: 10000, aportacionMensual: 0, tasaAnual: 10, anios: 10 }).final; }, esperado: 27070.41 },
    { nombre: 'DCA vs única (única)', fn: function () { return dcaVsUnica({ monto: 120000, mesesDCA: 12, tasaAnual: 7, anios: 5 }).unica; }, esperado: 170115.03 },
    { nombre: 'DCA vs única (DCA)', fn: function () { return dcaVsUnica({ monto: 120000, mesesDCA: 12, tasaAnual: 7, anios: 5 }).dca; }, esperado: 164792.37 },
    { nombre: 'Inflación (poder de compra)', fn: function () { return inflacion({ monto: 100000, inflacionAnual: 4, anios: 10 }).poderCompra; }, esperado: 67556.42 },
    { nombre: 'Comisiones (diferencia)', fn: function () { return comisiones({ inicial: 100000, aportacionAnual: 0, tasaAnual: 7, comisionAnual: 1, anios: 20 }).diferencia; }, esperado: 66254.90 },
    { nombre: 'Retiro (capital necesario)', fn: function () { return retiro(CASO_RETIRO).capitalNecesario; }, esperado: 3163146.80 },
    { nombre: 'Retiro (aportación mensual)', fn: function () { return retiro(CASO_RETIRO).aportacionMensual; }, esperado: 5217.29 }
  ];
  var CASO_RETIRO = { edadActual: 35, edadRetiro: 65, aniosRetiro: 25, gastoMensual: 20000, pensionMensual: 5000, ahorroActual: 50000, tasaRealAnual: 3 };

  /** Ejecuta los casos de prueba documentados. Tolerancia: ±0.01 */
  function pruebas() {
    return casos.map(function (c) {
      var o = Math.round(c.fn() * 100) / 100;
      return { nombre: c.nombre, esperado: c.esperado, obtenido: o, ok: Math.abs(o - c.esperado) <= 0.011 };
    });
  }

  var config = null;
  try { var el = global.document && document.getElementById('config-manual'); if (el) config = JSON.parse(el.textContent); } catch (e) { config = null; }

  global.Simuladores = { interesCompuesto: interesCompuesto, dcaVsUnica: dcaVsUnica, inflacion: inflacion, comisiones: comisiones, retiro: retiro, pruebas: pruebas, casoRetiro: CASO_RETIRO, config: config };
})(typeof window !== 'undefined' ? window : this);

/* =====================================================================
   INTERFAZ
   ===================================================================== */
(function () {
  'use strict';
  var d = document, html = d.documentElement;
  var LS = {
    get: function (k) { try { return localStorage.getItem('isvm-' + k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem('isvm-' + k, v); } catch (e) {} },
    clear: function () { try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf('isvm-') === 0) localStorage.removeItem(k); }); } catch (e) {} }
  };
  function $(s, c) { return (c || d).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); }
  var fmt = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function money(v) { return fmt.format(v); }

  html.classList.remove('no-js'); html.classList.add('js');
  $$('form').forEach(function (f) { f.addEventListener('submit', function (e) { e.preventDefault(); }); });

  /* ---- Vista: automático / móvil / escritorio ---- */
  var selVista = $('#selVista');
  function aplicarVista() {
    var pref = LS.get('vista') || 'auto', w = window.innerWidth, c;
    if (pref === 'auto') c = w < 768 ? 'm' : (w < 1024 ? 't' : 'd'); else c = pref;
    html.classList.remove('lay-m', 'lay-t', 'lay-d');
    html.classList.add('lay-' + c);
    html.classList.toggle('forzado', pref !== 'auto');
    if (selVista) selVista.value = pref;
    if (c === 'd') cerrarIndice();
    paginar();
  }
  if (selVista) selVista.addEventListener('change', function () { LS.set('vista', selVista.value); aplicarVista(); });
  window.addEventListener('resize', aplicarVista);

  /* ---- Tema ---- */
  var tema = LS.get('tema'); if (tema) html.setAttribute('data-theme', tema);
  $('#btnTema').addEventListener('click', function () {
    var actual = html.getAttribute('data-theme') || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    var nuevo = actual === 'dark' ? 'light' : 'dark';
    html.setAttribute('data-theme', nuevo); LS.set('tema', nuevo);
  });

  /* ---- Tamaño de letra ---- */
  var fs = Number(LS.get('letra')) || 18;
  function aplicarLetra() { html.style.setProperty('--fs', fs + 'px'); }
  aplicarLetra();
  $('#btnMenos').addEventListener('click', function () { fs = Math.max(16, fs - 2); aplicarLetra(); LS.set('letra', fs); });
  $('#btnMas').addEventListener('click', function () { fs = Math.min(28, fs + 2); aplicarLetra(); LS.set('letra', fs); });

  /* ---- Modo simple / detallado ---- */
  var btnModo = $('#btnModo'), detallado = false;
  function aplicarModo() {
    $$('details.detalle').forEach(function (x) { x.open = detallado; });
    btnModo.setAttribute('aria-pressed', String(detallado));
    btnModo.querySelector('span:last-child').textContent = detallado ? 'Modo detallado' : 'Modo simple';
  }
  btnModo.addEventListener('click', function () { detallado = !detallado; aplicarModo(); });
  aplicarModo();

  /* ---- Índice deslizable ---- */
  var indice = $('#indice'), velo = $('#velo'), btnIndice = $('#btnIndice');
  function abrirIndice() { indice.classList.add('abierto'); velo.classList.add('on'); btnIndice.setAttribute('aria-expanded', 'true'); var a = indice.querySelector('a.activo') || indice.querySelector('nav a'); if (a) a.focus(); }
  function cerrarIndice() { if (!indice) return; indice.classList.remove('abierto'); velo && velo.classList.remove('on'); btnIndice && btnIndice.setAttribute('aria-expanded', 'false'); }
  btnIndice.addEventListener('click', function () { indice.classList.contains('abierto') ? cerrarIndice() : abrirIndice(); });
  $('#navMas').addEventListener('click', function (e) { e.preventDefault(); abrirIndice(); });
  $('#btnCerrarIndice').addEventListener('click', function (e) { e.preventDefault(); cerrarIndice(); btnIndice.focus(); });
  velo.addEventListener('click', cerrarIndice);
  indice.addEventListener('click', function (e) { if (e.target.closest('nav a') && !html.classList.contains('lay-d')) cerrarIndice(); });
  d.addEventListener('keydown', function (e) { if (e.key === 'Escape') { cerrarIndice(); cerrarResultados(); } });

  /* ---- Abrir <details> si se navega a algo dentro ---- */
  function abrirDestino() {
    var id = decodeURIComponent(location.hash.slice(1)); if (!id) return;
    var t = d.getElementById(id); if (!t) return;
    var p = t.parentElement;
    while (p) { if (p.tagName === 'DETAILS') p.open = true; p = p.parentElement; }
  }
  window.addEventListener('hashchange', abrirDestino);

  /* ---- Tablas como tarjetas: etiquetas desde los encabezados ---- */
  $$('table').forEach(function (t) {
    var ths = $$('thead th', t).map(function (th) { return th.textContent.trim(); });
    $$('tbody tr', t).forEach(function (tr) { $$('td', tr).forEach(function (td, i) { if (ths[i]) td.setAttribute('data-label', ths[i]); }); });
  });

  /* ---- Secciones, anterior/siguiente, progreso y sección activa ---- */
  var secciones = $$('main section.sec[id]');
  secciones.forEach(function (s, i) {
    var nav = d.createElement('nav'); nav.className = 'pasos-sec'; nav.setAttribute('aria-label', 'Anterior y siguiente');
    var ant = secciones[i - 1], sig = secciones[i + 1];
    function titulo(x) { var h = x.querySelector('h1,h2'); return h ? h.textContent.replace(/\s+/g, ' ').trim() : x.id; }
    nav.innerHTML = (ant ? '<a class="ant" href="#' + ant.id + '">← ' + escTxt(titulo(ant)) + '</a>' : '<span></span>') + '<span class="cuenta">' + (i + 1) + ' de ' + secciones.length + '</span>' + (sig ? '<a class="sig" href="#' + sig.id + '">' + escTxt(titulo(sig)) + ' →</a>' : '');
    s.appendChild(nav);
  });
  function escTxt(x) { return String(x).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  /* En celular se muestra una sección a la vez; los enlaces llevan a la sección que contiene su destino */
  var actual = null;
  function seccionDe(el) {
    if (!el) return null;
    if (el.classList && el.classList.contains('grupo-titulo')) { var n = el.nextElementSibling; while (n && !(n.matches && n.matches('section.sec[id]'))) n = n.nextElementSibling; return n; }
    return el.closest ? el.closest('main section.sec[id]') : null;
  }
  function activar(sec) {
    if (!sec) return;
    actual = sec; LS.set('ultima', sec.id);
    secciones.forEach(function (x) { x.classList.toggle('actual', x === sec); });
    $$('main .grupo-titulo').forEach(function (g) { g.classList.toggle('actual', seccionDe(g) === sec); });
    marcar(sec.id);
  }
  function paginar() {
    if (!secciones) return; // la página aún no termina de armarse
    var si = html.classList.contains('lay-m');
    if (si === html.classList.contains('paginado')) return;
    html.classList.toggle('paginado', si);
    if (si) {
      var id = decodeURIComponent(location.hash.slice(1)), t = id && d.getElementById(id);
      activar(seccionDe(t) || d.getElementById(LS.get('ultima') || '') || secciones[0]);
      if (t && seccionDe(t) !== t) setTimeout(function () { t.scrollIntoView(); }, 0); else scrollTo(0, 0);
    } else if (actual) { var a = actual; setTimeout(function () { a.scrollIntoView(); }, 0); }
    onScroll();
  }
  function abrirPadres(t) { var p = t && t.parentElement; while (p) { if (p.tagName === 'DETAILS') p.open = true; p = p.parentElement; } }
  function irA(id) {
    var t = id && d.getElementById(id), sec = seccionDe(t);
    if (!sec || !html.classList.contains('paginado')) return;
    abrirPadres(t); activar(sec);
    if (t === sec || t.classList.contains('grupo-titulo')) scrollTo(0, 0); else t.scrollIntoView();
    onScroll();
  }
  d.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]'); if (!a || !html.classList.contains('paginado')) return;
    var id = decodeURIComponent(a.getAttribute('href').slice(1));
    if (!seccionDe(d.getElementById(id))) return; // #indice, #top y otros siguen igual
    e.preventDefault(); irA(id);
    if (history.pushState) history.pushState(null, '', '#' + id);
  }, true);
  /* Tablas largas: en celular cada fila muestra lo principal y se abre con «Ver detalles» */
  var TABLAS_PLEGABLES = { mapa: [0, 5], 'casa-de-bolsa': [0, 1] };
  Object.keys(TABLAS_PLEGABLES).forEach(function (sid) {
    var t = d.querySelector('#' + sid + ' table'); if (!t) return;
    var vis = TABLAS_PLEGABLES[sid]; t.classList.add('plegable-m');
    $$('tbody tr', t).forEach(function (tr, i) {
      var celdas = $$('td', tr); if (celdas.length < 3) return;
      celdas.forEach(function (td, k) { if (vis.indexOf(k) < 0) td.classList.add('ocultable'); });
      var b = d.createElement('button'); b.type = 'button'; b.className = 'ver-fila'; b.setAttribute('aria-expanded', 'false');
      var ids = celdas.filter(function (td) { return td.classList.contains('ocultable'); }).map(function (td, k) { td.id = td.id || (sid + '-f' + i + '-c' + k); return td.id; });
      b.setAttribute('aria-controls', ids.join(' ')); b.textContent = 'Ver detalles';
      b.addEventListener('click', function () { var si = !tr.classList.contains('abierta'); tr.classList.toggle('abierta', si); b.setAttribute('aria-expanded', String(si)); b.textContent = si ? 'Ocultar detalles' : 'Ver detalles'; });
      celdas[0].appendChild(b);
    });
  });
  /* Glosario: filtro (todas las vistas) y términos plegables en celular */
  var glos = d.querySelector('dl.glosario');
  function abrirTermino(dt, si) { if (!dt || !dt.classList.contains('plegable')) return; dt.classList.toggle('abierto', si); dt.setAttribute('aria-expanded', String(si)); }
  if (glos) {
    $$('dt', glos).forEach(function (dt) {
      dt.classList.add('plegable'); dt.tabIndex = 0; dt.setAttribute('role', 'button'); dt.setAttribute('aria-expanded', 'false');
      dt.addEventListener('click', function (e) { if (e.target.closest('a')) return; abrirTermino(dt, !dt.classList.contains('abierto')); });
      dt.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrirTermino(dt, !dt.classList.contains('abierto')); } });
    });
    var filtro = d.createElement('input'); filtro.type = 'search'; filtro.className = 'glos-filtro'; filtro.placeholder = 'Busca un término (ej. ETF)'; filtro.setAttribute('aria-label', 'Buscar un término del glosario');
    var vacio = d.createElement('p'); vacio.className = 'glos-vacio'; vacio.hidden = true; vacio.textContent = 'No hay términos con esa palabra.';
    glos.parentNode.insertBefore(filtro, glos); glos.parentNode.insertBefore(vacio, glos.nextSibling);
    filtro.addEventListener('input', function () {
      var q = norm(filtro.value.trim()), n = 0;
      $$('dt', glos).forEach(function (dt) {
        var dd = dt.nextElementSibling, ok = !q || norm(dt.textContent + ' ' + (dd ? dd.textContent : '')).indexOf(q) >= 0;
        dt.hidden = !ok; if (dd && dd.tagName === 'DD') dd.hidden = !ok; if (ok) n++;
        abrirTermino(dt, !!q && ok);
      });
      vacio.hidden = n > 0;
    });
  }
  d.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[href^="#g-"]'); if (a) abrirTermino(d.getElementById(decodeURIComponent(a.getAttribute('href').slice(1))), true); }, true);
  if (/^#g-/.test(location.hash)) abrirTermino(d.getElementById(decodeURIComponent(location.hash.slice(1))), true);
  /* Simuladores en pestañas: uno a la vista */
  var sims = $$('#simuladores .sim[id]');
  var simTabs = null;
  function verSim(id, foco) {
    if (!simTabs) return;
    sims.forEach(function (x) { x.hidden = x.id !== id; });
    $$('[role=tab]', simTabs).forEach(function (b) { var si = b.getAttribute('aria-controls') === id; b.setAttribute('aria-selected', String(si)); b.tabIndex = si ? 0 : -1; if (si && foco) b.focus(); });
    LS.set('sim', id);
  }
  if (sims.length > 1) {
    var CORTOS = { 'sim-interes': 'Interés', 'sim-dca': 'DCA', 'sim-inflacion': 'Inflación', 'sim-comisiones': 'Comisiones', 'sim-retiro': 'Retiro' };
    simTabs = d.createElement('div'); simTabs.className = 'sim-pestanas'; simTabs.setAttribute('role', 'tablist'); simTabs.setAttribute('aria-label', 'Elige un simulador');
    sims.forEach(function (x) {
      var b = d.createElement('button'); b.type = 'button'; b.setAttribute('role', 'tab'); b.id = 'tab-' + x.id; b.setAttribute('aria-controls', x.id);
      var h = x.querySelector('h3,h2'); b.textContent = CORTOS[x.id] || (h ? h.textContent.trim() : x.id);
      x.setAttribute('role', 'tabpanel'); x.setAttribute('aria-labelledby', b.id);
      simTabs.appendChild(b);
    });
    sims[0].parentNode.insertBefore(simTabs, sims[0]);
    simTabs.addEventListener('click', function (e) { var b = e.target.closest('[role=tab]'); if (b) verSim(b.getAttribute('aria-controls'), true); });
    simTabs.addEventListener('keydown', function (e) {
      var ids = sims.map(function (x) { return x.id; }), i = ids.indexOf(LS.get('sim') || ids[0]);
      var n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: ids.length - 1 }[e.key];
      if (n === undefined) return; e.preventDefault(); verSim(ids[(n + ids.length) % ids.length], true);
    });
    var simIni = LS.get('sim'); verSim(sims.some(function (x) { return x.id === simIni; }) ? simIni : sims[0].id);
  }
  function simDe(id) { var t = id && d.getElementById(id), x = t && t.closest && t.closest('#simuladores .sim[id]'); return x ? x.id : null; }
  d.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[href^="#"]'); var id = a && simDe(decodeURIComponent(a.getAttribute('href').slice(1))); if (id) verSim(id); }, true);
  if (simDe(decodeURIComponent(location.hash.slice(1)))) verSim(simDe(decodeURIComponent(location.hash.slice(1))));
  window.addEventListener('hashchange', function () { var id = simDe(decodeURIComponent(location.hash.slice(1))); if (id) verSim(id); irA(decodeURIComponent(location.hash.slice(1))); });
  window.addEventListener('popstate', function () { irA(decodeURIComponent(location.hash.slice(1))); });
  var barra = $('#barraProgreso');
  setTimeout(paginar, 0);
  var linksIndice = $$('#indice nav a');
  function onScroll() {
    var h = d.documentElement, max = h.scrollHeight - h.clientHeight, f = max > 0 ? h.scrollTop / max : 1;
    if (html.classList.contains('paginado') && actual) f = (secciones.indexOf(actual) + f) / secciones.length;
    barra.style.width = (f * 100) + '%';
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  var marcar = function (id) {
    linksIndice.forEach(function (a) {
      var on = a.getAttribute('href') === '#' + id;
      a.classList.toggle('activo', on);
      if (on) { a.setAttribute('aria-current', 'location'); if (html.classList.contains('lay-d')) { var ind = d.getElementById('indice'), r = a.getBoundingClientRect(), ri = ind.getBoundingClientRect(); if (r.top < ri.top || r.bottom > ri.bottom) ind.scrollTop += r.top - ri.top - ri.height / 2; } } else a.removeAttribute('aria-current');
    });
  };
  if ('IntersectionObserver' in window) {
    var objetivos = $$('main section.sec[id], main .sim[id], main .grupo-titulo[id]');
    var visibles = {};
    var io = new IntersectionObserver(function (ents) {
      ents.forEach(function (e) { visibles[e.target.id] = e.isIntersecting ? e.boundingClientRect.top : undefined; });
      var mejor = null, top = Infinity;
      objetivos.forEach(function (o) { var v = visibles[o.id]; if (v !== undefined && Math.abs(v) < top) { top = Math.abs(v); mejor = o.id; } });
      if (mejor && !html.classList.contains('paginado')) marcar(mejor);
    }, { rootMargin: '-15% 0px -60% 0px' });
    objetivos.forEach(function (o) { io.observe(o); });
  }

  /* ---- Buscador en vivo ---- */
  function norm(s) { return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  var indiceBusqueda = secciones.map(function (s) {
    var h = s.querySelector('h1,h2');
    return { id: s.id, titulo: h ? h.textContent.replace(/\s+/g, ' ').trim() : s.id, texto: s.textContent.replace(/\s+/g, ' '), n: norm(s.textContent.replace(/\s+/g, ' ')) };
  });
  var buscador = $('#buscador'), resultados = $('#resultados');
  function cerrarResultados() { resultados.hidden = true; buscador.setAttribute('aria-expanded', 'false'); }
  function esc(s) { return s.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  buscador.addEventListener('input', function () {
    var q = norm(buscador.value.trim());
    if (q.length < 2) { cerrarResultados(); return; }
    var hits = [];
    indiceBusqueda.forEach(function (it) {
      var pos = it.n.indexOf(q);
      if (pos >= 0) {
        var score = norm(it.titulo).indexOf(q) >= 0 ? 0 : 1;
        var a = Math.max(0, pos - 40), frag = it.texto.substr(a, 110);
        hits.push({ it: it, score: score, frag: (a > 0 ? '…' : '') + frag + '…' });
      }
    });
    hits.sort(function (x, y) { return x.score - y.score; });
    resultados.innerHTML = hits.length ? hits.slice(0, 12).map(function (h) {
      return '<a role="option" href="#' + h.it.id + '"><b>' + esc(h.it.titulo) + '</b><small>' + esc(h.frag) + '</small></a>';
    }).join('') : '<p style="padding:.6rem">Sin resultados. Prueba con otra palabra o revisa el <a href="#glosario">glosario</a>.</p>';
    resultados.hidden = false; buscador.setAttribute('aria-expanded', 'true');
  });
  buscador.addEventListener('keydown', function (e) { if (e.key === 'ArrowDown') { var a = resultados.querySelector('a'); if (a) { e.preventDefault(); a.focus(); } } });
  resultados.addEventListener('click', function (e) { if (e.target.closest('a')) { cerrarResultados(); } });
  d.addEventListener('click', function (e) { if (!e.target.closest('.search-wrap')) cerrarResultados(); });

  /* ---- Checklist ---- */
  var checks = $$('#listaCheck input[type=checkbox]');
  var guardado = {}; try { guardado = JSON.parse(LS.get('checklist') || '{}'); } catch (e) {}
  function actualizarCheck() {
    var n = checks.filter(function (c) { return c.checked; }).length;
    $('#medidorCheck').style.width = (n / checks.length * 100) + '%';
    $('#textoCheck').textContent = n + ' de ' + checks.length + ' listos.' + (n === checks.length ? '  ¡Completo!' : '');
  }
  checks.forEach(function (c) {
    c.checked = !!guardado[c.dataset.k];
    c.addEventListener('change', function () { guardado[c.dataset.k] = c.checked; LS.set('checklist', JSON.stringify(guardado)); actualizarCheck(); });
  });
  actualizarCheck();
  $('#btnBorrar').addEventListener('click', function () {
    if (!confirm('¿Borrar tu checklist, cuestionario y preferencias guardadas en este navegador?')) return;
    LS.clear(); guardado = {};
    checks.forEach(function (c) { c.checked = false; });
    $$('#formPerfil input').forEach(function (r) { r.checked = false; });
    $('#resPerfil').hidden = true;
    html.removeAttribute('data-theme'); fs = 18; aplicarLetra(); aplicarVista(); actualizarCheck();
  });

  /* ---- Cuestionario de perfil ---- */
  var perfilGuardado = {}; try { perfilGuardado = JSON.parse(LS.get('perfil') || '{}'); } catch (e) {}
  $$('#formPerfil input[type=radio]').forEach(function (r) {
    if (perfilGuardado[r.name] === r.value) r.checked = true;
    r.addEventListener('change', function () { perfilGuardado[r.name] = r.value; LS.set('perfil', JSON.stringify(perfilGuardado)); });
  });
  $('#btnPerfil').addEventListener('click', function () {
    var total = 0, faltan = 0;
    ['p1', 'p2', 'p3', 'p4', 'p5'].forEach(function (n) { var r = $('#formPerfil input[name=' + n + ']:checked'); if (r) total += Number(r.value); else faltan++; });
    var res = $('#resPerfil'); res.hidden = false;
    if (faltan) { res.innerHTML = '<p>Te faltan ' + faltan + ' pregunta(s) por responder.</p>'; return; }
    var p, t;
    if (total <= 8) { p = 'Conservador'; t = 'Priorizas la estabilidad. Revisa que tu dinero le gane a la inflación y lee <a href="#cetes">CETES</a> y <a href="#metas">Metas por plazo</a>.'; }
    else if (total <= 12) { p = 'Moderado'; t = 'Buscas equilibrio. Lee <a href="#asignacion">Asignación por horizonte</a> y <a href="#rebalanceo">Rebalanceo</a>.'; }
    else { p = 'Agresivo'; t = 'Toleras caídas fuertes. Antes, confirma tu fondo de emergencia y lee <a href="#errores">Errores conductuales</a>.'; }
    if (Number(($('#formPerfil input[name=p3]:checked') || {}).value) === 1) t += ' <b>Primero arma tu fondo de emergencia</b> (ver <a href="#orden">El orden correcto</a>).';
    res.innerHTML = '<p><b>Tu resultado: ' + p + '</b> (' + total + ' de 15 puntos).</p><p>' + t + '</p><p class="muted"><small>Solo autoconocimiento; no asigna productos. Tu institución hará su propio perfil.</small></p>';
  });

  /* ---- Gráfica SVG genérica ---- */
  function abreviar(v) {
    var a = Math.abs(v);
    if (a >= 1e6) return '$' + (v / 1e6).toFixed(a >= 1e7 ? 0 : 1) + ' M';
    if (a >= 1e3) return '$' + Math.round(v / 1e3) + ' k';
    return '$' + Math.round(v);
  }
  function grafica(svg, series, etiquetaX) {
    var W = 600, H = 300, L = 70, R = 15, T = 15, B = 40;
    var todos = []; series.forEach(function (s) { todos = todos.concat(s.valores); });
    var max = Math.max.apply(null, todos.concat([1])), min = Math.min.apply(null, todos.concat([0]));
    var n = Math.max.apply(null, series.map(function (s) { return s.valores.length; })) - 1 || 1;
    function x(i) { return L + (W - L - R) * i / n; }
    function y(v) { return T + (H - T - B) * (1 - (v - min) / ((max - min) || 1)); }
    var out = '';
    for (var g = 0; g <= 4; g++) {
      var v = min + (max - min) * g / 4, yy = y(v);
      out += '<line class="eje" x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '"/><text x="' + (L - 8) + '" y="' + (yy + 4) + '" text-anchor="end">' + abreviar(v) + '</text>';
    }
    var paso = Math.max(1, Math.ceil(n / 8));
    var marcas = []; for (var i = 0; i <= n; i += paso) marcas.push(i); if (marcas[marcas.length - 1] !== n) { if (n - marcas[marcas.length - 1] < paso / 2) marcas.pop(); marcas.push(n); }
    marcas.forEach(function (i) { out += '<text x="' + x(i) + '" y="' + (H - B + 20) + '" text-anchor="middle">' + i + '</text>'; });
    out += '<text x="' + ((W + L) / 2) + '" y="' + (H - 4) + '" text-anchor="middle">' + etiquetaX + '</text>';
    series.forEach(function (s, k) {
      var pts = s.valores.map(function (v, i) { return x(i).toFixed(1) + ',' + y(v).toFixed(1); }).join(' ');
      out += '<polyline class="s' + k + '" points="' + pts + '"><title>' + s.nombre + '</title></polyline>';
    });
    svg.innerHTML = out;
  }
  function leyenda(el, series) {
    var col = ['var(--brand)', 'var(--accent)', 'var(--ok)'];
    el.innerHTML = series.map(function (s, k) { return '<span><i style="background:' + col[k] + '"></i>' + s.nombre + '</span>'; }).join('');
  }
  function cifras(el, items) {
    el.innerHTML = items.map(function (c) { return '<div class="cifra"><b>' + c[1] + '</b><span>' + c[0] + '</span></div>'; }).join('');
  }

  /* ---- Conectar simuladores ---- */
  var S = window.Simuladores;
  var render = {
    interes: function (p, o) {
      var r = S.interesCompuesto(p);
      cifras(o.cifras, [['Valor final', money(r.final)], ['Total aportado', money(r.aportado)], ['Intereses ganados', money(r.intereses)]]);
      var series = [{ nombre: 'Saldo', valores: r.serie.map(function (s) { return s.saldo; }) }, { nombre: 'Aportado', valores: r.serie.map(function (s) { return s.aportado; }) }];
      grafica(o.chart, series, 'Años'); leyenda(o.leyenda, series);
    },
    dca: function (p, o) {
      var r = S.dcaVsUnica(p);
      cifras(o.cifras, [['Aportación única', money(r.unica)], ['DCA', money(r.dca)], ['Diferencia', money(r.unica - r.dca)]]);
      var series = [{ nombre: 'Aportación única', valores: r.serieUnica }, { nombre: 'DCA', valores: r.serieDCA }];
      grafica(o.chart, series, 'Años'); leyenda(o.leyenda, series);
    },
    inflacion: function (p, o) {
      var r = S.inflacion(p);
      cifras(o.cifras, [['Poder de compra al final', money(r.poderCompra)], ['Lo mismo costará', money(r.costoFuturo)], ['Pérdida de poder de compra', money(Number(p.monto) - r.poderCompra)]]);
      var series = [{ nombre: 'Poder de compra (pesos de hoy)', valores: r.serie }, { nombre: 'Costo futuro de lo mismo', valores: r.serieCosto }];
      grafica(o.chart, series, 'Años'); leyenda(o.leyenda, series);
    },
    comisiones: function (p, o) {
      var r = S.comisiones(p);
      cifras(o.cifras, [['Sin comisión', money(r.sinComision)], ['Con comisión', money(r.conComision)], ['Te cuesta la comisión', money(r.diferencia)]]);
      var series = [{ nombre: 'Sin comisión', valores: r.serieSin }, { nombre: 'Con comisión', valores: r.serieCon }];
      grafica(o.chart, series, 'Años'); leyenda(o.leyenda, series);
    },
    retiro: function (p, o) {
      var r = S.retiro(p);
      cifras(o.cifras, [['Capital necesario al retirarte', money(r.capitalNecesario)], ['Tu ahorro actual crecería a', money(r.valorFuturoAhorro)], ['Aportación mensual estimada', money(r.aportacionMensual)]]);
      var meta = r.serie.map(function () { return r.capitalNecesario; });
      var series = [{ nombre: 'Ahorro proyectado', valores: r.serie }, { nombre: 'Meta de capital', valores: meta }];
      grafica(o.chart, series, 'Años desde hoy'); leyenda(o.leyenda, series);
    }
  };
  $$('.sim[data-sim]').forEach(function (sim) {
    var tipo = sim.dataset.sim, form = sim.querySelector('form');
    var o = { cifras: sim.querySelector('[data-out=cifras]'), chart: sim.querySelector('[data-out=chart]'), leyenda: sim.querySelector('[data-out=leyenda]') };
    function leer() { var p = {}; $$('input', form).forEach(function (i) { p[i.name] = Number(i.value); }); return p; }
    function actualizar() { try { render[tipo](leer(), o); } catch (e) { o.cifras.textContent = 'Revisa los datos: ' + e.message; } }
    form.addEventListener('input', actualizar);
    $$('[data-ir]', sim).forEach(function (b) {
      b.addEventListener('click', function () {
        sim.dataset.paso = b.dataset.ir;
        var foco = b.dataset.ir === '2' ? sim.querySelector('.paso-2') : form.querySelector('input');
        sim.scrollIntoView({ block: 'start' });
        if (foco) { if (!foco.hasAttribute('tabindex') && foco.tagName !== 'INPUT') foco.setAttribute('tabindex', '-1'); foco.focus({ preventScroll: true }); }
      });
    });
    actualizar();
  });

  /* ---- Configuración visible ---- */
  var cv = $('#configVista'); if (cv && S.config) cv.textContent = JSON.stringify(S.config, null, 2);

  /* ---- Impresión: todo expandido ---- */
  var estadoDetalles = [];
  window.addEventListener('beforeprint', function () { estadoDetalles = $$('details').map(function (x) { var o = x.open; x.open = true; return o; }); });
  window.addEventListener('afterprint', function () { $$('details').forEach(function (x, i) { x.open = estadoDetalles[i]; }); });

  aplicarVista();
  abrirDestino();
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
