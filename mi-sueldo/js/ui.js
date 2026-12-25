// Componentes de interfaz: avisos, diálogos accesibles, descargas.
import { esc } from './format.js';

export const $ = (sel, raiz = document) => raiz.querySelector(sel);
export const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

let tToast = null;
export function toast(msg, { accion, fn, ms = 3500 } = {}) {
  const cont = $('#avisos');
  cont.innerHTML = `<div class="toast entra"><span>${esc(msg)}</span>${accion ? `<button type="button">${esc(accion)}</button>` : ''}</div>`;
  if (accion) $('button', cont).onclick = () => { cont.innerHTML = ''; fn?.(); };
  clearTimeout(tToast);
  tToast = setTimeout(() => { cont.innerHTML = ''; }, accion ? Math.max(ms, 6000) : ms);
}

/**
 * Abre un diálogo modal con el HTML dado.
 * - Los botones con data-cerrar lo cierran.
 * - Un <form> dentro llama a onSubmit(datos, form, dialogo). Si devuelve false, el diálogo sigue abierto.
 * - Los elementos con data-accion llaman a onAccion(nombre, elemento, dialogo).
 */
export function abrirDialogo(html, { onSubmit, onAccion, alAbrir, alCerrar, centro = false, etiqueta } = {}) {
  const dlg = document.createElement('dialog');
  if (centro) dlg.classList.add('centro');
  dlg.innerHTML = `<div class="contenido entra">${html}</div>`;
  const titulo = dlg.querySelector('h2, h3');
  if (titulo) { titulo.id = titulo.id || 'dlg-' + Math.random().toString(36).slice(2); dlg.setAttribute('aria-labelledby', titulo.id); }
  else if (etiqueta) dlg.setAttribute('aria-label', etiqueta);
  document.body.appendChild(dlg);
  const devolverFoco = document.activeElement;
  dlg.addEventListener('close', () => { dlg.remove(); alCerrar?.(dlg.returnValue); devolverFoco?.focus?.(); });
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) { dlg.close(); return; }
    const c = e.target.closest('[data-cerrar]');
    if (c) { e.preventDefault(); dlg.close(c.dataset.cerrar || ''); return; }
    const a = e.target.closest('[data-accion]');
    if (a && onAccion) { e.preventDefault(); onAccion(a.dataset.accion, a, dlg); }
  });
  dlg.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!onSubmit) return;
    const form = e.target;
    const r = await onSubmit(Object.fromEntries(new FormData(form)), form, dlg);
    if (r !== false && dlg.open) dlg.close('ok');
  });
  dlg.showModal();
  alAbrir?.(dlg);
  const foco = dlg.querySelector('[autofocus]') || dlg.querySelector('input, select, textarea, button');
  foco?.focus();
  return dlg;
}

export function confirmar(mensaje, { titulo = '¿Estás seguro?', ok = 'Sí, continuar', cancelar = 'Cancelar', peligro = false } = {}) {
  return new Promise((resolve) => {
    abrirDialogo(`
      <h2>${esc(titulo)}</h2>
      <p>${esc(mensaje)}</p>
      <div class="acciones">${peligro
        ? `<button type="button" class="btn sec2" data-cerrar="no" autofocus>${esc(cancelar)}</button><button type="button" class="btn peligro" data-cerrar="si" disabled>${esc(ok)}</button>`
        : `<button type="button" class="btn" data-cerrar="si">${esc(ok)}</button><button type="button" class="btn sec2" data-cerrar="no" autofocus>${esc(cancelar)}</button>`}
      </div>`, {
      centro: true,
      alCerrar: (v) => resolve(v === 'si'),
      // Un segundo toque rápido en el mismo lugar no debe confirmar algo que no se puede deshacer
      alAbrir: (dlg) => { const b = dlg.querySelector('.btn.peligro[disabled]'); if (b) setTimeout(() => { b.disabled = false; }, 700); },
    });
  });
}

export function pedirTexto(titulo, { etiqueta = '', tipo = 'text', valor = '', ayuda = '', ok = 'Aceptar', atributos = '' } = {}) {
  return new Promise((resolve) => {
    let r = null;
    abrirDialogo(`
      <h2>${esc(titulo)}</h2>
      <form>
        <label for="pt-v">${esc(etiqueta)}${ayuda ? `<span class="ayuda">${esc(ayuda)}</span>` : ''}</label>
        <input id="pt-v" name="v" type="${tipo}" value="${esc(valor)}" required autofocus ${atributos}>
        <div class="acciones"><button class="btn">${esc(ok)}</button><button type="button" class="btn sec2" data-cerrar>Cancelar</button></div>
      </form>`, { centro: true, onSubmit: (d) => { r = d.v; }, alCerrar: () => resolve(r) });
  });
}

export function descargar(nombre, contenido, tipo = 'application/octet-stream') {
  const blob = contenido instanceof Blob ? contenido : new Blob([contenido], { type: tipo });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: nombre });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Genera y descarga el Excel de finanzas (se carga solo cuando se pide). */
export async function descargarExcel(e, fiscal) {
  try {
    const { libroDeFinanzas } = await import('./exportar-excel.js');
    const hoy = new Date().toISOString().slice(0, 10);
    descargar(`mi-sueldo-finanzas-${hoy}.xlsx`, libroDeFinanzas(e, fiscal));
    toast('Excel descargado. Trae tus datos sin cifrar: guárdalo en un lugar seguro.');
  } catch (err) { toast('No se pudo crear el Excel.'); console.error(err); }
}

/** Comparte un archivo con la hoja nativa del celular si se puede; si no, lo descarga. */
export async function compartirArchivo(nombre, contenido, tipo, titulo) {
  try {
    const archivo = new File([contenido], nombre, { type: tipo });
    if (navigator.canShare?.({ files: [archivo] })) { await navigator.share({ files: [archivo], title: titulo }); return 'compartido'; }
  } catch (e) { if (e.name === 'AbortError') return 'cancelado'; }
  descargar(nombre, contenido, tipo);
  return 'descargado';
}

export const MAX_ARCHIVO = 10 * 1024 * 1024; // 10 MB
export function leerArchivo(file, { max = MAX_ARCHIVO } = {}) {
  return new Promise((resolve, reject) => {
    if (file.size > max) { const mb = Math.round(max / 1048576); toast(`El archivo es demasiado grande (máximo ${mb} MB).`); reject(new Error(`El archivo es demasiado grande (máximo ${mb} MB).`)); return; }
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsText(file, 'utf-8');
  });
}

/** Marca un campo con error y muestra mensaje claro. */
export function errorCampo(input, msg) {
  input.setAttribute('aria-invalid', 'true');
  let e = input.parentElement.querySelector(`#err-${input.name}`);
  if (!e) { e = document.createElement('div'); e.className = 'error'; e.id = `err-${input.name}`; input.insertAdjacentElement('afterend', e); }
  e.textContent = msg;
  input.setAttribute('aria-describedby', e.id);
  input.focus();
  return false;
}

export function vacio(ico, titulo, texto, botonHtml = '') {
  return `<div class="vacio"><span class="ico" aria-hidden="true">${ico}</span><p><strong>${esc(titulo)}</strong></p><p>${esc(texto)}</p>${botonHtml}</div>`;
}

export function legal() {
  return '<p class="legal">Herramienta informativa; no es asesoría financiera ni fiscal.</p>';
}

/** Recuadro "Por qué" que solo se ve en modo detallado. Empieza cerrado para no alargar la pantalla. cuerpo es HTML ya escapado. */
export function porque(titulo, cuerpo) {
  return `<details class="porque detalle"><summary class="porque-t"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#info"></use></svg><span class="crece">${titulo}</span><svg class="mi flecha" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#chevron_right"></use></svg></summary><div class="porque-c">${cuerpo}</div></details>`;
}

/** Pestañas accesibles (patrón ARIA tablist). Flechas, Inicio y Fin cambian de pestaña. alCambiar(id) recuerda la elegida. */
export function activarPestanas(raiz, alCambiar) {
  const tabs = [...raiz.querySelectorAll('[role="tab"]')];
  const elegir = (t, enfocar) => {
    for (const x of tabs) {
      const sel = x === t;
      x.setAttribute('aria-selected', sel); x.tabIndex = sel ? 0 : -1;
      const panel = raiz.querySelector('#' + x.getAttribute('aria-controls'));
      if (panel) panel.hidden = !sel;
    }
    if (enfocar) t.focus();
    alCambiar?.(t.dataset.pestana);
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => elegir(t, false));
    t.addEventListener('keydown', (ev) => {
      const n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[ev.key];
      if (n === undefined) return;
      ev.preventDefault(); elegir(tabs[(n + tabs.length) % tabs.length], true);
    });
  });
  return (id) => { const t = tabs.find((x) => x.dataset.pestana === id); if (t) elegir(t, false); };
}

// ---------- «¿Qué pasa con mis archivos?»: explicación de privacidad al subir archivos ----------
const ICO_A = (n) => `<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#${n}"></use></svg>`;
/** Botón de duda que abre la explicación. Se coloca junto a cualquier lugar donde se suben archivos. */
export const botonArchivos = () => `<button type="button" class="btn sec2 chico2 btn-duda" data-archivos>${ICO_A('help')} ¿Qué pasa con mis archivos?</button>`;

export function explicarArchivos() {
  const punto = (ico, titulo, texto) => `<li><span class="ico-punto" aria-hidden="true">${ICO_A(ico)}</span><div><strong>${titulo}</strong><br><span class="chico">${texto}</span></div></li>`;
  abrirDialogo(`
    <h2>¿Qué pasa con tus archivos?</h2>
    <p class="chico" style="margin-top:0">Aplica a estados de cuenta (PDF, Excel o CSV), fotos de tickets y respaldos.</p>
    <h3 class="chico" style="margin:1rem 0 .25rem">Al subirlos</h3>
    <ul class="lista puntos-archivos">
      ${punto('phone_iphone', 'Se leen en tu dispositivo', 'El archivo se abre aquí mismo. No se sube a internet ni a ningún servidor: nadie más puede verlo, ni nosotros.')}
      ${punto('lock', 'La contraseña del PDF no se guarda', 'Si tu estado de cuenta tiene contraseña, solo se usa para abrirlo en ese momento.')}
    </ul>
    <h3 class="chico" style="margin:1rem 0 .25rem">Después</h3>
    <ul class="lista puntos-archivos">
      ${punto('delete', 'El archivo se descarta', 'La app solo toma el texto o los números y suelta el archivo al terminar. Las fotos de tickets tampoco se guardan.')}
      ${punto('check_circle', 'Solo se guarda lo que confirmas', 'Lo que revisas y aceptas queda cifrado en este navegador, en este dispositivo. Otros sitios no pueden leerlo. Puedes bloquear la app con PIN y borrar tus datos cuando quieras.')}
      ${punto('info', 'Lo poco que queda sin cifrar', 'Los nombres de tus perfiles, si tienes PIN, el tamaño aproximado de tus datos, el tema elegido y los intentos fallidos de PIN. Montos, conceptos y cuentas nunca: esos van cifrados.')}
      ${punto('save', 'Lo que exportas sí es un archivo', 'El Excel y el CSV quedan sin cifrar en tus descargas: guárdalos en un lugar seguro. El respaldo completo va cifrado con tu contraseña.')}
    </ul>
    <p class="chico detalle">Los lectores (pdf.js de Mozilla para PDF y Tesseract.js para fotos) vienen dentro de la app. La primera vez se descargan desde esta misma página (unos 1.7 MB y 6 MB) y después funcionan sin internet. No usan servicios externos.</p>
    <div class="acciones"><button type="button" class="btn" data-cerrar>Entendido</button><button type="button" class="btn sec2" data-cerrar="#/seguridad">Poner un PIN</button><button type="button" class="btn sec2" data-cerrar="#/respaldo">Ver respaldo y borrar datos</button></div>`,
  {
    alCerrar: (v) => { if (v === '#/seguridad' || v === '#/respaldo') location.hash = v; },
    alAbrir: (dlg) => requestAnimationFrame(() => { const c = dlg.querySelector('.contenido'); if (c) c.scrollTop = 0; }), // se lee desde el principio
  });
}
document.addEventListener('click', (ev) => { if (ev.target.closest?.('[data-archivos]')) explicarArchivos(); });
