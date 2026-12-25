// Arranque de Mi Sueldo: datos, tema, marca, rutas, service worker y bloqueo con PIN.
import * as store from './store.js';
import { pedirPersistencia } from './db.js';
import { $, $$, toast } from './ui.js';
import { esc, hoyISO, mxn } from './format.js';
import { resumenPeriodo } from './resumen.js';

export const contexto = { fiscal: null, marca: null };

// Ruta -> [módulo, pestaña que se marca en la barra inferior]
const RUTAS = {
  inicio: ['inicio', 'inicio'],
  movimientos: ['movimientos', 'movimientos'],
  presupuesto: ['presupuesto', 'presupuesto'],
  metas: ['metas', 'metas'],
  mas: ['mas', 'mas'],
  deudas: ['deudas', 'metas'],
  credito: ['credito', 'metas'],
  calculadora: ['calculadora', 'mas'],
  cuentas: ['cuentas', 'mas'],
  respaldo: ['respaldo', 'mas'],
  seguridad: ['seguridad', 'mas'],
  importar: ['importar', 'mas'],
  hormiga: ['hormiga', 'mas'],
  facturas: ['facturas', 'mas'],
  simulador: ['simulador', 'mas'],
  prestaciones: ['prestaciones', 'mas'],
  comparador: ['comparador', 'mas'],
  recordatorios: ['recordatorios', 'mas'],
  retos: ['retos', 'mas'],
  familia: ['familia', 'mas'],
  aprende: ['aprende', 'mas'],
  ayuda: ['ayuda', 'mas'],
  ajustes: ['ajustes', 'mas'],
};

// ---------- Tema ----------
export function aplicarTema(pref = localStorage.getItem('ms-tema') || 'auto') {
  localStorage.setItem('ms-tema', pref);
  const oscuro = pref === 'oscuro' || (pref === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.tema = oscuro ? 'oscuro' : 'claro';
  aplicarColoresMarca();
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => aplicarTema());

// ---------- Marca ----------
function aplicarColoresMarca() {
  const m = contexto.marca; if (!m?.colores) return;
  const oscuro = document.documentElement.dataset.tema === 'oscuro';
  const c = oscuro ? m.colores.primarioOscuro : m.colores.primario;
  if (c) document.documentElement.style.setProperty('--primario', c);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta && m.colores.primario) meta.content = m.colores.primario;
}
function aplicarMarca() {
  const m = contexto.marca; if (!m) return;
  document.title = m.nombre || 'Mi Sueldo';
  $('#titulo').textContent = m.nombreCorto || m.nombre || 'Mi Sueldo';
  if (m.logo) $('.barra .logo').src = m.logo;
  aplicarColoresMarca();
}

async function cargarJSON(ruta) {
  const r = await fetch(ruta);
  if (!r.ok) throw new Error('No se pudo leer ' + ruta);
  return r.json();
}

// ---------- Router ----------
let rutaActual = null;
export function ir(ruta) { location.hash = '#/' + ruta; }

function leerRuta() {
  const [nombre, ...resto] = location.hash.replace(/^#\/?/, '').split('/');
  const decodificar = (s) => { try { return decodeURIComponent(s); } catch { return ''; } };
  return { nombre: RUTAS[nombre] ? nombre : 'inicio', params: resto.map(decodificar) };
}

export async function pintar() {
  const e = store.obtener();
  const main = $('#contenido');
  const nav = $('#nav'), fab = $('#btn-mas');
  // Sin configurar se muestra la bienvenida, salvo Respaldo: así se puede restaurar sin pasar por los 3 pasos.
  if (!e.configurado && leerRuta().nombre !== 'respaldo') {
    nav.hidden = true; fab.hidden = true; $('#btn-voz').hidden = true; $('#btn-modo').hidden = true;
    const v = (await import('./vistas/bienvenida.js')).default;
    montarVista(main, v, e, []);
    return;
  }
  nav.hidden = false; fab.hidden = false;
  aplicarModo(e);
  const voz = await import('./voz.js');
  $('#btn-voz').hidden = !voz.soportaVoz();
  const { nombre, params } = leerRuta();
  const [modulo, pestana] = RUTAS[nombre];
  $$('#nav a').forEach((a) => a.removeAttribute('aria-current'));
  ($(`#nav a[data-ruta="${nombre}"]`) || $(`#nav a[data-ruta="${pestana}"]`))?.setAttribute('aria-current', 'page');
  try {
    const v = (await import(`./vistas/${modulo}.js`)).default;
    const cambioRuta = rutaActual !== location.hash;
    rutaActual = location.hash;
    montarVista(main, v, e, params);
    if (cambioRuta) { window.scrollTo(0, 0); main.focus({ preventScroll: true }); }
  } catch (err) {
    console.error(err);
    main.innerHTML = `<div class="aviso rojo"><p><strong>No se pudo abrir esta sección.</strong></p><p>${esc(err.message)}</p></div>`;
  }
  actualizarResumenFijo(e, nombre);
  const perfiles = store.obtenerMeta().perfiles;
  $('#btn-perfil').hidden = perfiles.length < 2;
  $('#btn-perfil').setAttribute('aria-label', `Perfil actual: ${e.nombre}. Cambiar de perfil`);
}

// Barra delgada bajo el encabezado: al bajar, sigue a la vista lo que te queda y cuánto puedes gastar al día.
let rutaResumen = 'inicio';
function actualizarResumenFijo(e, nombre) {
  rutaResumen = nombre;
  const el = $('#resumen-fijo');
  try {
    const r = resumenPeriodo(e, contexto.fiscal, hoyISO());
    el.textContent = r.queda > 0
      ? `Te quedan ${mxn(r.queda)} · ${mxn(r.porDia)}/día`
      : `Te quedan ${mxn(r.queda)} · prioriza lo indispensable`;
    el.classList.toggle('neg', r.queda <= 0);
    el.setAttribute('aria-label', el.textContent + '. Ir al inicio');
  } catch { el.textContent = ''; }
  revisarDesplazamiento();
}

// Al bajar: aparece el resumen fijo y se esconden los botones flotantes; al subir, vuelven.
let ultimoY = 0, pendiente = false;
function revisarDesplazamiento() {
  const y = window.scrollY, el = $('#resumen-fijo');
  const saldo = rutaResumen === 'inicio' ? $('#saldo') : null;
  const alto = $('.barra').getBoundingClientRect().height;
  const mostrar = !!el.textContent && !$('#nav').hidden &&
    (saldo ? saldo.getBoundingClientRect().bottom < alto : y > 120);
  el.hidden = !mostrar;
  const baja = y > ultimoY + 6, sube = y < ultimoY - 6;
  const enfoqueEnFab = document.activeElement?.classList?.contains('fab');
  if (baja && y > 80 && !enfoqueEnFab) document.body.classList.add('fab-oculto');
  else if (sube || y <= 80) document.body.classList.remove('fab-oculto');
  if (baja || sube) ultimoY = y;
}
window.addEventListener('scroll', () => {
  if (pendiente) return; pendiente = true;
  requestAnimationFrame(() => { pendiente = false; revisarDesplazamiento(); });
}, { passive: true });
document.addEventListener('focusin', (ev) => { if (ev.target.classList?.contains('fab')) document.body.classList.remove('fab-oculto'); });

function montarVista(main, vista, e, params) {
  const div = document.createElement('div');
  div.className = 'entra';
  div.innerHTML = vista.render(e, params, contexto);
  main.replaceChildren(div);
  vista.montar?.(div, e, params, contexto);
  if (vista.titulo) document.title = `${typeof vista.titulo === 'function' ? vista.titulo(e, params) : vista.titulo} · ${contexto.marca?.nombre || 'Mi Sueldo'}`;
}

// ---------- Service worker y aviso de versión nueva ----------
function registrarSW() {
  if (!('serviceWorker' in navigator)) return;
  let recargando = false;
  // En la primera visita no había versión anterior: no hace falta recargar cuando el service worker toma el control.
  const habiaControl = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (habiaControl && !recargando) { recargando = true; location.reload(); } });
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    const avisar = (sw) => mostrarAvisoVersion(() => sw.postMessage('actualizar'));
    // Al abrir la app no hay nada a medias: si ya hay versión nueva lista, se aplica sola (recarga una vez).
    if (reg.waiting && navigator.serviceWorker.controller) reg.waiting.postMessage('actualizar');
    reg.addEventListener('updatefound', () => {
      const nuevo = reg.installing;
      nuevo?.addEventListener('statechange', () => {
        if (nuevo.state === 'installed' && navigator.serviceWorker.controller) avisar(nuevo);
      });
    });
    // Busca actualizaciones al volver a la app.
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch((err) => console.warn('Service worker no registrado:', err.message));
}
function mostrarAvisoVersion(fn) {
  if ($('.banner-update')) return;
  const b = document.createElement('div');
  b.className = 'banner-update'; b.setAttribute('role', 'alert');
  b.innerHTML = '<span>Hay una versión nueva de la app.</span><button type="button" class="btn chico2">Recargar</button>';
  b.querySelector('button').onclick = () => { b.querySelector('button').disabled = true; fn(); };
  document.body.appendChild(b);
}

// ---------- Aviso fijo cuando no se puede guardar ----------
// No se quita solo: desaparece únicamente cuando un guardado vuelve a salir bien.
function vigilarGuardado() {
  store.alCambiarGuardado((err) => {
    let b = $('#aviso-guardado');
    if (!err) { b?.remove(); return; }
    if (!b) {
      b = document.createElement('div');
      b.id = 'aviso-guardado'; b.className = 'aviso-guardado'; b.setAttribute('role', 'alert');
      b.innerHTML = `<p><strong>No se pudo guardar tu último cambio.</strong> Libera espacio en el dispositivo o descarga un respaldo para no perder tus datos.<span class="detalle" data-detalle></span></p>
        <div class="aviso-guardado-acciones"><button type="button" class="btn chico2" data-reintentar>Reintentar</button><a class="btn sec2 chico2" href="#/respaldo">Descargar respaldo</a></div>`;
      b.querySelector('[data-reintentar]').onclick = async (ev) => {
        ev.currentTarget.disabled = true;
        try { await store.guardarYa(); toast('Listo: tus cambios quedaron guardados.'); } catch { toast('Todavía no se puede guardar.'); }
        const btn = $('#aviso-guardado [data-reintentar]'); if (btn) btn.disabled = false;
      };
      ($('.barra') || document.body).appendChild(b);
    }
    // Modo detallado: el motivo técnico (por ejemplo, QuotaExceededError = almacenamiento lleno).
    const motivo = err.name === 'QuotaExceededError' ? 'el almacenamiento del navegador está lleno' : 'el navegador no permitió escribir los datos';
    b.querySelector('[data-detalle]').textContent = ` Motivo: ${motivo} (${String(err.name || 'Error').slice(0, 40)}). Lo que ves en pantalla aún no está guardado; cada cambio nuevo lo vuelve a intentar.`;
  });
}

// ---------- Acciones desde atajos (?accion=gasto | saldo) ----------
async function atenderAccionURL() {
  const p = new URLSearchParams(location.search);
  const accion = p.get('accion');
  if (!accion || !store.obtener().configurado) return;
  history.replaceState(null, '', location.pathname + location.hash);
  if (accion === 'gasto' || accion === 'ingreso') {
    const { abrirRegistro } = await import('./vistas/movimientos.js');
    abrirRegistro({ tipo: accion });
  } else if (accion === 'saldo') ir('inicio');
}

// ---------- Modo simple / detallado ----------
export function aplicarModo(e = store.obtener()) {
  const modo = e?.config?.modo === 'detallado' ? 'detallado' : 'simple';
  document.documentElement.dataset.modo = modo;
  const b = $('#btn-modo');
  b.hidden = false;
  b.setAttribute('aria-pressed', String(modo === 'detallado'));
  b.setAttribute('aria-label', `Modo ${modo}. Cambiar a modo ${modo === 'simple' ? 'detallado' : 'simple'}`);
  $('#btn-modo-txt').textContent = modo === 'simple' ? 'Simple' : 'Detallado';
}
export function alternarModo() {
  let nuevo;
  store.cambiar((s) => { nuevo = s.config.modo === 'detallado' ? 'simple' : 'detallado'; s.config.modo = nuevo; });
  toast(nuevo === 'detallado' ? 'Modo detallado: verás el porqué de cada cifra.' : 'Modo simple: solo lo esencial.');
}

// ---------- Atajos de teclado (escritorio) ----------
function atajosTeclado() {
  const pestanas = ['inicio', 'movimientos', 'presupuesto', 'metas', 'mas'];
  document.addEventListener('keydown', async (ev) => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.defaultPrevented) return;
    const t = ev.target;
    if (t.closest?.('input, textarea, select, [contenteditable], dialog') || document.querySelector('dialog[open]')) return;
    if (!store.obtener()?.configurado || document.querySelector('.bloqueo')) return;
    const k = ev.key.toLowerCase();
    if (k === 'n') { ev.preventDefault(); (await import('./vistas/movimientos.js')).abrirRegistro(); }
    else if (k === 'm') { ev.preventDefault(); alternarModo(); }
    else if (/^[1-5]$/.test(k)) { ev.preventDefault(); ir(pestanas[+k - 1]); }
  });
}

// ---------- Perfiles ----------
async function elegirPerfil() {
  const { abrirSelectorPerfil } = await import('./vistas/familia.js');
  abrirSelectorPerfil();
}

// ---------- Arranque ----------
async function arrancar() {
  try {
    const [fiscal, marca] = await Promise.all([cargarJSON('config/2026.json'), cargarJSON('config/marca.json').catch(() => null)]);
    contexto.fiscal = fiscal; contexto.marca = marca;
    aplicarMarca();
    const seg = await import('./vistas/seguridad.js');
    // Con PIN, los datos no se pueden leer hasta escribirlo: primero se pide y luego se cargan.
    if (!(await store.iniciar())) { await seg.bloquearSiHayPin(); await store.cargar(); } else await seg.bloquearSiHayPin();
    if (store.fueAlteradaMeta()) toast('Se detectó un cambio externo en los ajustes de tus perfiles y se restauró la versión protegida.', { ms: 8000 });
    vigilarGuardado();
    const { aplicarRecurrentes, aplicarRendimientos, aplicarCajasAhorro } = await import('./finanzas.js');
    store.cambiar((s) => { aplicarRecurrentes(s, hoyISO()); aplicarCajasAhorro(s, hoyISO()); aplicarRendimientos(s, hoyISO(), +fiscal?.comparador?.retencionISRInteresesAnual || 0); }, { silencioso: true });
    aplicarTema();
    pedirPersistencia();
    store.suscribir(() => pintar());
    window.addEventListener('hashchange', () => pintar());
    $('#btn-mas').addEventListener('click', async () => (await import('./vistas/movimientos.js')).abrirRegistro());
    $('#btn-voz').addEventListener('click', async () => (await import('./voz.js')).registrarPorVoz());
    $('#btn-perfil').addEventListener('click', elegirPerfil);
    $('#btn-modo').addEventListener('click', alternarModo);
    atajosTeclado();
    seg.vigilarInactividad();
    await pintar();
    await atenderAccionURL();
  } catch (err) {
    console.error(err);
    $('#contenido').innerHTML = `<div class="aviso rojo"><p><strong>No se pudo iniciar la app.</strong></p><p>${esc(err.message)}</p><p>Revisa que tu navegador permita guardar datos (no uses modo incógnito) y vuelve a abrirla.</p><p>Si el problema sigue, puedes borrar los datos guardados en este dispositivo y empezar de nuevo.</p><div class="acciones"><button type="button" class="btn" id="restaurar">Borrar y restaurar un respaldo</button><button type="button" class="btn peligro" id="restablecer">Borrar datos y empezar de nuevo</button></div></div>`;
    $('#restaurar')?.addEventListener('click', () => {
      if (!window.confirm('Se borrarán los datos de Mi Sueldo en este dispositivo y podrás elegir tu archivo de respaldo. ¿Continuar?')) return;
      const r = indexedDB.deleteDatabase('mi-sueldo');
      r.onsuccess = r.onerror = r.onblocked = () => { location.hash = '#/respaldo'; location.reload(); };
    });
    $('#restablecer')?.addEventListener('click', () => {
      if (!window.confirm('Se borrarán todos los datos de Mi Sueldo en este dispositivo. No se puede deshacer. ¿Continuar?')) return;
      const r = indexedDB.deleteDatabase('mi-sueldo');
      r.onsuccess = r.onerror = r.onblocked = () => location.reload();
    });
  }
  registrarSW();
}

window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); window.__promptInstalar = e; });
window.addEventListener('appinstalled', () => toast('¡Listo! La app quedó instalada.'));

arrancar();
