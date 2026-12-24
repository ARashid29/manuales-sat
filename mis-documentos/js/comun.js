// Utilidades comunes de Mis Documentos: DOM seguro (textContent), formularios, trabajador de pdf-lib y PDF.js.
// Las usan app.js y los módulos de cada herramienta.
/* ---------- Utilidades de DOM ---------- */
export const $ = s => document.querySelector(s);
export function h(tag, props = {}, ...hijos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const c of hijos.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}
const NS = 'http://www.w3.org/2000/svg';
export function ic(nombre, clase = '') {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('class', ('ic ' + clase).trim()); s.setAttribute('aria-hidden', 'true');
  const u = document.createElementNS(NS, 'use'); u.setAttribute('href', 'icons/ui.svg#' + nombre);
  s.append(u); return s;
}
export const fmtBytes = n => n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toLocaleString('es-MX', { maximumFractionDigits: 0 })} KB` : `${(n / 1048576).toLocaleString('es-MX', { maximumFractionDigits: 1 })} MB`;
export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
export const base = nombre => (String(nombre).replace(/\.[^.]{1,5}$/, '').replace(/[\\/:*?"<>|\u0000-\u001F]+/g, '-').trim().slice(0, 80) || 'documento');
let idAviso;
export function avisar(texto) {
  const el = $('#aviso'); el.textContent = texto; el.classList.add('ver');
  clearTimeout(idAviso); idAviso = setTimeout(() => el.classList.remove('ver'), 4000);
}
export function descargar(blob, nombre) {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: nombre }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export const pdfBlob = bytes => new Blob([bytes], { type: 'application/pdf' });
export const tick = () => new Promise(r => setTimeout(r, 0));

/* ---------- Trabajador (pdf-lib) ---------- */
let trabajador, sigId = 0;
export const pendientes = new Map();
export function pedir(op, args, transferir = [], alAvance) {
  if (!trabajador) {
    trabajador = new Worker(new URL('./trabajador.js', import.meta.url), { type: 'module' });
    trabajador.onmessage = ({ data }) => {
      const p = pendientes.get(data.id); if (!p) return;
      if (data.progreso) return p.alAvance && p.alAvance(data.progreso.hecho, data.progreso.total);
      pendientes.delete(data.id);
      data.ok ? p.ok(data.res) : p.mal(Object.assign(new Error(data.error.mensaje), { codigo: data.error.codigo }));
    };
    trabajador.onerror = () => { for (const p of pendientes.values()) p.mal(new Error('El navegador detuvo el proceso. Prueba con archivos más pequeños.')); pendientes.clear(); trabajador = null; };
  }
  const id = ++sigId;
  return new Promise((ok, mal) => { pendientes.set(id, { ok, mal, alAvance }); trabajador.postMessage({ id, op, args }, transferir); });
}
let vistaMod;
export const vista = async () => (vistaMod ||= await import('./vista.js'));

/* ---------- Componentes de formulario ---------- */
let sigCampo = 0;
export function seg(nombre, leyenda, opciones, valor, clase = '') {
  const fs = h('fieldset', { class: 'campo ' + clase }, h('legend', { text: leyenda }));
  const g = h('div', { class: 'opciones-seg' });
  for (const [v, t] of opciones) g.append(h('label', {}, h('input', { type: 'radio', name: nombre, value: v, checked: v === valor }), t));
  fs.append(g); return fs;
}
export function campo(etiqueta, input, ayuda, clase = '') {
  const id = 'c' + (++sigCampo); input.id = id;
  return h('div', { class: 'campo ' + clase }, h('label', { for: id, text: etiqueta }), input, ayuda && h('small', { text: ayuda }));
}
export const nota = (texto) => h('p', { class: 'det-nota det' }, texto);
export const valor = (form, nombre) => { const el = form.querySelector(`[name="${nombre}"]:checked`) || form.querySelector(`[name="${nombre}"]`); return el ? (el.type === 'checkbox' ? el.checked : el.value) : null; };

/* ---------- Rangos de páginas «1-3, 5, 8-» ---------- */
export function rangos(texto, total) {
  const partes = String(texto).split(/[,;]+/).map(s => s.trim()).filter(Boolean);
  if (!partes.length) throw new Error('Escribe al menos un rango, por ejemplo 1-3, 5.');
  return partes.map(p => {
    const m = p.match(/^(\d+)?\s*(-)?\s*(\d+)?$/);
    if (!m || (!m[1] && !m[3])) throw new Error(`«${p}» no es un rango válido. Usa números como 1-3 o 5.`);
    const a = m[1] ? +m[1] : 1, b = m[2] ? (m[3] ? +m[3] : total) : a;
    if (a < 1 || b > total || a > b) throw new Error(`El rango «${p}» no cabe: el PDF tiene ${plural(total, 'página', 'páginas')}.`);
    return [a, b];
  });
}
