// Mis Documentos · interfaz. Todo se procesa en este dispositivo; nada se sube ni se guarda (solo preferencias).
// Seguridad: el DOM se arma con textContent (nunca innerHTML con datos), los archivos se validan por su contenido.
import { crearZip } from './zip.js';

import { $, h, ic, fmtBytes, plural, base, avisar, descargar, tick, pedir, vista, seg, campo, nota, valor, rangos } from './comun.js';
import { HERR2, GRUPOS, PANELES, OPCIONES2, TAREAS2 } from './fase2.js';
import { HERR3, PANELES3, OPCIONES3, TAREAS3 } from './fase3.js';
Object.assign(PANELES, PANELES3);
import { esXml, leerCfdi } from './cfdi.js';


/* ---------- Preferencias (lo único que se guarda) ---------- */
const PREF = 'mdoc-';
const pref = (k, def) => { try { return localStorage.getItem(PREF + k) ?? def; } catch { return def; } };
const guardarPref = (k, v) => { try { localStorage.setItem(PREF + k, v); } catch { /* modo privado */ } };
function aplicarModo(m) {
  document.body.dataset.modo = m;
  $('#btn-modo').setAttribute('aria-pressed', String(m === 'detallado'));
  document.querySelectorAll('input[name=pref-modo]').forEach(r => { r.checked = r.value === m; });
}
function aplicarTema(t) {
  if (t === 'claro') document.documentElement.dataset.theme = 'light';
  else if (t === 'oscuro') document.documentElement.dataset.theme = 'dark';
  else delete document.documentElement.dataset.theme;
}


/* ---------- Lectura y validación de archivos ---------- */
const LIMITE_AVISO = 100 * 1048576, LIMITE_TOTAL = 300 * 1048576, LIMITE_MAX = 500 * 1048576;
function tipoReal(b) {
  const ini = String.fromCharCode(...b.subarray(0, 12));
  if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return 'jpg';
  if (b[0] === 0x89 && ini.slice(1, 4) === 'PNG') return 'png';
  if (ini.startsWith('RIFF') && ini.slice(8, 12) === 'WEBP') return 'webp';
  const cabeza = String.fromCharCode(...b.subarray(0, Math.min(1024, b.length)));
  if (cabeza.includes('%PDF-')) return 'pdf';
  return null;
}
async function leerArchivos(lista, acepta, actuales) {
  const salida = [];
  let total = actuales.reduce((s, a) => s + a.tam, 0);
  for (const f of lista) {
    if (total + f.size > LIMITE_MAX) { avisar(`«${f.name}» no se agregó: el total pasaría de 500 MB.`); continue; }
    if (acepta === 'xml' && f.size > 10 * 1048576) { avisar(`«${f.name}» pesa más de 10 MB; no parece una factura.`); continue; }
    const bytes = new Uint8Array(await f.arrayBuffer());
    const tipo = acepta === 'xml' ? (esXml(bytes) ? 'xml' : null) : tipoReal(bytes);
    const valido = acepta === 'pdf' ? tipo === 'pdf' : acepta === 'xml' ? tipo === 'xml' : ['jpg', 'png', 'webp'].includes(tipo);
    if (!valido) { avisar({ pdf: `«${f.name}» no es un PDF.`, xml: `«${f.name}» no es el XML de una factura (CFDI).` }[acepta] || `«${f.name}» no es una imagen JPG, PNG o WebP.`); continue; }
    total += f.size;
    salida.push({ id: crypto.randomUUID(), nombre: f.name, tam: f.size, bytes, tipo, pesado: f.size > LIMITE_AVISO });
  }
  if (total > LIMITE_TOTAL) avisar('Ojo: los archivos suman más de 300 MB; puede tardar o fallar en celulares.');
  return salida;
}

/* ---------- Herramientas ---------- */
const HERR = [
  { id: 'unir', grupo: 'paginas', nombre: 'Unir PDF', icono: 'unir', desc: 'Junta varios PDF en uno y elige el orden.', acepta: 'pdf', multiple: true, min: 2, panel: 'lista', accion: 'Unir PDF',
    detalle: 'Las páginas se copian tal cual: no se pierde calidad ni el texto seleccionable.' },
  { id: 'imagenes', grupo: 'convertir', nombre: 'Imágenes a PDF', icono: 'imagen', desc: 'Convierte fotos JPG, PNG o WebP en un PDF.', acepta: 'img', multiple: true, min: 1, panel: 'lista', accion: 'Crear PDF',
    detalle: 'Cada imagen va en una hoja. Las fotos del celular se enderezan solas según cómo se tomaron.' },
  { id: 'dividir', grupo: 'paginas', nombre: 'Dividir PDF', icono: 'dividir', desc: 'Separa un PDF en varios archivos.', acepta: 'pdf', multiple: false, min: 1, panel: 'uno', accion: 'Dividir PDF',
    detalle: 'Cada parte se guarda como un PDF independiente; si son varias, se descargan juntas en un ZIP.' },
  { id: 'organizar', grupo: 'paginas', nombre: 'Organizar páginas', icono: 'organizar', desc: 'Reordena, gira, duplica o quita páginas.', acepta: 'pdf', multiple: false, min: 1, panel: 'paginas', accion: 'Guardar PDF',
    detalle: 'Girar aquí cambia la orientación guardada en el PDF, sin volver a dibujar la página.' },
  { id: 'extraer', grupo: 'paginas', nombre: 'Extraer páginas', icono: 'extraer', desc: 'Elige páginas y sácalas a un PDF nuevo.', acepta: 'pdf', multiple: false, min: 1, panel: 'paginas', accion: 'Extraer páginas', seleccionar: true,
    detalle: 'El PDF original no cambia; solo se crea uno nuevo con las páginas marcadas.' },
  { id: 'aimagen', grupo: 'convertir', nombre: 'PDF a imágenes', icono: 'foto', desc: 'Guarda cada página como JPG o PNG.', acepta: 'pdf', multiple: false, min: 1, panel: 'uno', accion: 'Convertir',
    detalle: 'Más ppp (puntos por pulgada) = imagen más nítida y más pesada. 150 ppp sirve para pantalla y para imprimir en casa.' },
  { id: 'comprimir', grupo: 'ligero', nombre: 'Comprimir PDF', icono: 'comprimir', desc: 'Haz tu PDF más ligero para enviarlo o subirlo.', acepta: 'pdf', multiple: false, min: 1, panel: 'uno', accion: 'Comprimir',
    detalle: 'Ligero no pierde calidad. Medio y fuerte vuelven a dibujar cada página como imagen: pesa mucho menos, pero el texto ya no se puede seleccionar ni buscar.' },
  { id: 'numerar', grupo: 'paginas', nombre: 'Numerar páginas', icono: 'numerar', desc: 'Agrega el número de página abajo.', acepta: 'pdf', multiple: false, min: 1, panel: 'uno', accion: 'Numerar',
    detalle: 'El número se escribe encima del contenido, a 1 cm del borde inferior.' },
  { id: 'marca', grupo: 'firmar', nombre: 'Marca de agua', icono: 'marca', desc: 'Escribe un texto como «COPIA» en cada página.', acepta: 'pdf', multiple: false, min: 1, panel: 'uno', accion: 'Agregar marca',
    detalle: 'Útil para entregar copias de identificaciones: escribe para qué es («Solo para trámite de…»).' },
  { id: 'metadatos', grupo: 'privacidad', nombre: 'Ver y borrar metadatos', icono: 'escudo', desc: 'Revisa y quita autor, programa y fechas ocultas.', acepta: 'pdf', multiple: false, min: 1, panel: 'uno', accion: 'Borrar metadatos',
    detalle: 'Los metadatos son datos ocultos dentro del PDF. Pueden revelar tu nombre, el programa que usaste o cuándo lo hiciste.' },
];
HERR.push(...HERR2, ...HERR3);
const ORDEN = GRUPOS.map(g => g[0]);
HERR.sort((a, b) => ORDEN.indexOf(a.grupo) - ORDEN.indexOf(b.grupo));
const porId = Object.fromEntries(HERR.map(t => [t.id, t]));
const ACEPTA = { pdf: 'application/pdf,.pdf', img: 'image/jpeg,image/png,image/webp', xml: '.xml,text/xml,application/xml' };


/* ---------- Pantalla de una herramienta ---------- */
let ctx = null;          // estado de la herramienta abierta (solo en memoria)
let heredado = null;     // archivo que viene de «Seguir editando»

function pantallaHerramienta(t) {
  const c = ctx = { t, archivos: [], plan: [], sel: new Set(), deshacer: [], docVista: null, foco: 0, paginas: 0 };
  const pasos = h('ol', { class: 'pasos', 'aria-label': 'Pasos' }, h('li', { 'aria-current': 'step', text: 'Elegir' }), h('li', { text: 'Ajustar' }), h('li', { text: 'Descargar' }));
  const input = h('input', { type: 'file', class: 'sr', accept: ACEPTA[t.acepta], multiple: t.multiple, tabindex: '-1' });
  const camara = t.camara ? h('input', { type: 'file', class: 'sr', accept: 'image/*', capture: 'environment', tabindex: '-1' }) : null;
  const archivos = h('div', { class: 'panel', 'aria-label': 'Tus archivos' });
  const opciones = h('form', { class: 'panel opciones', novalidate: true, onsubmit: e => { e.preventDefault(); ejecutar(); } });
  const resultado = h('div', { 'aria-live': 'polite' });
  c.el = { pasos, input, camara, archivos, opciones, resultado };

  input.addEventListener('change', async () => { await agregar([...input.files]); input.value = ''; });
  camara?.addEventListener('change', async () => { await agregar([...camara.files]); camara.value = ''; });

  const raiz = h('section', { 'aria-labelledby': 'titulo-h' },
    h('div', { class: 'encabezado' }, h('h1', { id: 'titulo-h' }, ic(t.icono), t.nombre), h('p', { text: t.desc }), nota(t.detalle)),
    pasos, input, camara,
    h('div', { class: 'cuerpo' }, archivos, opciones),
    resultado);
  pintarArchivos();
  pintarOpciones();
  if (heredado) { const a = heredado; heredado = null; agregarLeidos([a]); }
  return raiz;
}

function marcarPaso(n) {
  [...ctx.el.pasos.children].forEach((li, k) => {
    li.toggleAttribute('aria-current', false); li.classList.toggle('hecho', k < n);
    if (k === n) li.setAttribute('aria-current', 'step');
  });
}

function zonaSoltar(mini) {
  const t = ctx.t;
  const z = h('div', { class: 'zona' + (mini ? ' zona-mini' : '') },
    ic('subir'),
    mini ? h('p', {}, t.multiple ? 'Suelta más archivos aquí o ' : 'Suelta otro archivo aquí o ') : h('p', {}, h('strong', { text: t.multiple ? 'Suelta tus archivos aquí' : 'Suelta tu archivo aquí' })),
    t.camara && h('button', { type: 'button', class: mini ? 'btn btn-s' : 'btn btn-p', onclick: () => ctx.el.camara.click() }, ic('camara', 'ic-sm'), 'Tomar foto'),
    h('button', { type: 'button', class: mini || t.camara ? 'btn btn-s' : 'btn btn-p', onclick: () => ctx.el.input.click() }, { pdf: t.multiple ? 'Elegir PDF' : 'Elegir un PDF', xml: 'Elegir XML' }[t.acepta] || 'Elegir imágenes'),
    !mini && h('small', { text: ({ pdf: 'Solo PDF.', xml: 'Archivos XML de facturas (CFDI 3.3 o 4.0).' }[t.acepta] || 'JPG, PNG o WebP.') + ' Tus archivos no salen de este dispositivo.' }));
  z.addEventListener('dragover', e => { e.preventDefault(); z.classList.add('encima'); });
  z.addEventListener('dragleave', () => z.classList.remove('encima'));
  z.addEventListener('drop', e => { e.preventDefault(); z.classList.remove('encima'); agregar([...e.dataTransfer.files]); });
  return z;
}

async function agregar(lista) {
  if (!lista.length) return;
  const leidos = await leerArchivos(ctx.t.multiple ? lista : lista.slice(0, 1), ctx.t.acepta, ctx.t.multiple ? ctx.archivos : []);
  agregarLeidos(leidos);
}
async function agregarLeidos(leidos) {
  if (!leidos.length) return;
  const c = ctx;
  if (c.t.multiple) c.archivos.push(...leidos); else c.archivos = leidos.slice(0, 1);
  c.el.resultado.replaceChildren();
  if (c.t.acepta === 'pdf') {
    for (const a of leidos) {
      try {
        a.paginas = (await pedir('contar', { archivo: a.bytes.slice() })).paginas;
        if (c.t.cifrados) a.error = 'Este PDF no tiene contraseña ni restricciones: ya puedes usarlo en cualquier herramienta.';
      } catch (e) { if (c.t.cifrados && e.codigo === 'cifrado') a.cifrado = true; else a.error = e.message; }
    }
  }
  if (c.t.acepta === 'xml') for (const a of leidos) { try { a.cfdi = leerCfdi(a.bytes, a.nombre); } catch (e) { a.error = e.message; } }
  if (c !== ctx) return;
  const malos = c.archivos.filter(a => a.error);
  if (malos.length) { malos.forEach(a => avisar(a.error.includes(a.nombre) ? a.error : `«${a.nombre}»: ${a.error}`)); c.archivos = c.archivos.filter(a => !a.error); }
  if (c.t.max && c.archivos.length > c.t.max) { avisar(`Esta herramienta usa ${c.t.max} archivos: se quedaron los primeros ${c.t.max}.`); c.archivos = c.archivos.slice(0, c.t.max); }
  if (c.t.panel === 'paginas' && c.archivos[0]) {
    c.plan = Array.from({ length: c.archivos[0].paginas }, (_, i) => ({ i, r: 0, k: crypto.randomUUID() }));
    c.sel = new Set(); c.deshacer = []; c.docVista = null;
  }
  marcarPaso(c.archivos.length >= c.t.min ? 1 : 0);
  pintarArchivos();
  pintarOpciones();
}

/* ----- Panel de archivos ----- */
function pintarArchivos() {
  const c = ctx, p = c.el.archivos;
  p.replaceChildren();
  if (!c.archivos.length) { p.append(zonaSoltar(false)); return; }
  if (c.t.panel === 'paginas') return pintarPaginas();
  if (c.t.panel === 'escaner') return PANELES.escanear(c, p, { mover, quitar, pintar: pintarArchivos, zona: zonaSoltar });
  const lista = h('ol', { class: 'lista' });
  c.archivos.forEach((a, k) => lista.append(filaArchivo(a, k)));
  p.append(h('h2', { text: c.t.multiple ? `Archivos (${c.archivos.length})` : 'Archivo' }), lista);
  if (c.t.multiple) {
    p.append(h('p', { class: 'mut det', text: 'Arrastra las filas o usa las flechas para cambiar el orden. El de arriba va primero.' }));
    p.append(zonaSoltar(true));
  } else p.append(h('div', { class: 'acciones' }, h('button', { type: 'button', class: 'btn btn-s', onclick: () => ctx.el.input.click() }, 'Cambiar archivo')));
  if (c.t.id === 'metadatos') pintarMetadatos(p);
  if (PANELES[c.t.id]) PANELES[c.t.id](c, p);
}

function filaArchivo(a, k) {
  const c = ctx, n = c.archivos.length;
  const meta = [fmtBytes(a.tam)];
  if (a.paginas) meta.unshift(plural(a.paginas, 'página', 'páginas'));
  if (a.cifrado) meta.unshift('Protegido');
  if (a.cfdi) meta.unshift(`${a.cfdi.emisor.nombre || a.cfdi.emisor.rfc} · ${a.cfdi.total}`);
  const mini = a.tipo === 'xml' || a.cifrado ? h('span', { class: 'mini mini-ic', 'aria-hidden': 'true' }, ic(a.cifrado ? 'candado' : 'factura')) : a.tipo === 'pdf' ? h('canvas', { class: 'mini', width: 40, height: 52, 'aria-hidden': 'true' }) : h('img', { class: 'mini', alt: '', src: (a.url ||= URL.createObjectURL(new Blob([a.bytes]))) });
  const fila = h('li', { class: 'fila', draggable: c.t.multiple ? 'true' : null, dataset: { k } },
    c.t.multiple && h('span', { class: 'num', text: k + 1, 'aria-hidden': 'true' }),
    mini,
    h('span', { class: 'info' }, h('span', { class: 'nombre', text: a.nombre, title: a.nombre }),
      h('span', { class: 'meta' }, a.pesado && h('span', { class: 'punto', title: 'Archivo pesado' }), meta.join(' · '), a.pesado && ' · pesado')),
    c.t.multiple && h('button', { type: 'button', class: 'icono', 'aria-label': `Subir ${a.nombre}`, disabled: k === 0, onclick: () => mover(k, k - 1) }, ic('arriba')),
    c.t.multiple && h('button', { type: 'button', class: 'icono', 'aria-label': `Bajar ${a.nombre}`, disabled: k === n - 1, onclick: () => mover(k, k + 1) }, ic('abajo')),
    h('button', { type: 'button', class: 'icono', 'aria-label': `Quitar ${a.nombre}`, onclick: () => quitar(k) }, ic('borrar')));
  if (a.tipo === 'pdf' && !a.cifrado) primeraPagina(a, mini);
  if (c.t.multiple) {
    fila.addEventListener('dragstart', e => { e.dataTransfer.setData('text/plain', String(k)); e.dataTransfer.effectAllowed = 'move'; fila.classList.add('arrastrando'); });
    fila.addEventListener('dragend', () => fila.classList.remove('arrastrando'));
    fila.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('text/plain')) { e.preventDefault(); fila.classList.add('destino'); } });
    fila.addEventListener('dragleave', () => fila.classList.remove('destino'));
    fila.addEventListener('drop', e => { const de = +e.dataTransfer.getData('text/plain'); if (Number.isInteger(de) && e.dataTransfer.types.includes('text/plain') && !e.dataTransfer.files.length) { e.preventDefault(); mover(de, k); } });
  }
  return fila;
}
async function primeraPagina(a, destino) {
  try {
    const v = await vista();
    a.doc ||= await v.abrir(a.bytes);
    const l = await v.miniatura(a.doc, 1, 40);
    destino.width = l.width; destino.height = l.height;
    destino.getContext('2d').drawImage(l, 0, 0);
  } catch { /* la miniatura es opcional */ }
}
function mover(de, a) {
  const arr = ctx.archivos; if (a < 0 || a >= arr.length || de === a) return;
  const [x] = arr.splice(de, 1); arr.splice(a, 0, x);
  pintarArchivos();
  ctx.el.archivos.querySelectorAll('.fila')[a]?.querySelector('.icono:not(:disabled)')?.focus();
}
function quitar(k) {
  const [a] = ctx.archivos.splice(k, 1);
  if (a?.url) URL.revokeObjectURL(a.url);
  marcarPaso(ctx.archivos.length >= ctx.t.min ? 1 : 0);
  ctx.el.resultado.replaceChildren();
  pintarArchivos(); pintarOpciones();
}

/* ----- Miniaturas de páginas (organizar / extraer) ----- */
function guardarEstado() { ctx.deshacer.push(ctx.plan.map(p => ({ ...p }))); if (ctx.deshacer.length > 50) ctx.deshacer.shift(); }
function deshacer() { const prev = ctx.deshacer.pop(); if (!prev) return avisar('No hay nada que deshacer.'); ctx.plan = prev; ctx.sel.clear(); pintarPaginas(); }

function pintarPaginas() {
  const c = ctx, p = c.el.archivos, a = c.archivos[0];
  const elegir = !!c.t.seleccionar;
  const haySel = c.sel.size > 0;
  const barra = h('div', { class: 'barra-herr' },
    h('strong', { text: a.nombre, class: 'nombre' }),
    h('span', { class: 'sep' }),
    elegir && h('button', { type: 'button', class: 'btn btn-t', onclick: () => { c.sel = c.sel.size === c.plan.length ? new Set() : new Set(c.plan.map(x => x.k)); pintarPaginas(); } }, c.sel.size === c.plan.length ? 'Quitar selección' : 'Elegir todas'),
    !elegir && h('button', { type: 'button', class: 'btn btn-t', disabled: !haySel, onclick: () => accionPag('rotar') }, ic('rotar', 'ic-sm'), 'Girar'),
    !elegir && h('button', { type: 'button', class: 'btn btn-t', disabled: !haySel, onclick: () => accionPag('borrar') }, ic('borrar', 'ic-sm'), 'Quitar'),
    !elegir && h('button', { type: 'button', class: 'btn btn-t', onclick: () => accionPag('blanca') }, ic('mas', 'ic-sm'), 'Hoja en blanco'),
    !elegir && h('button', { type: 'button', class: 'btn btn-t', disabled: !c.deshacer.length, onclick: deshacer }, ic('deshacer', 'ic-sm'), 'Deshacer'),
    h('button', { type: 'button', class: 'btn btn-t', onclick: () => ctx.el.input.click() }, 'Cambiar PDF'));
  const lista = h('ul', { class: 'paginas', role: 'listbox', 'aria-multiselectable': 'true', 'aria-label': elegir ? 'Páginas: marca las que quieres extraer' : 'Páginas del documento' });
  c.plan.forEach((pg, k) => lista.append(tarjetaPagina(pg, k)));
  lista.addEventListener('keydown', teclasPaginas);
  p.replaceChildren(barra, lista,
    h('p', { class: 'atajos det' }, 'Atajos: ', h('kbd', { text: 'Espacio' }), ' marcar · ', h('kbd', { text: '← →' }), ' moverte · ',
      !elegir && [h('kbd', { text: 'Ctrl + ← →' }), ' mover página · ', h('kbd', { text: 'R' }), ' girar · ', h('kbd', { text: 'Supr' }), ' quitar · ', h('kbd', { text: 'Ctrl + Z' }), ' deshacer']),
    h('p', { class: 'mut simple', text: elegir ? 'Toca las páginas que quieres sacar.' : 'Toca una página para elegirla; usa los botones de abajo de cada una para moverla o girarla.' }));
  pintarOpcionesResumen();
  miniaturasPerezosas(lista);
}

function tarjetaPagina(pg, k) {
  const c = ctx, elegir = !!c.t.seleccionar, sel = c.sel.has(pg.k);
  const lienzo = h('div', { class: 'lienzo' });
  if (pg.i < 0) lienzo.append(h('div', { class: 'blanca' }));
  const etiqueta = pg.i < 0 ? 'Hoja en blanco' : `Página ${pg.i + 1}`;
  const li = h('li', { class: 'pag', role: 'option', 'aria-selected': String(sel), tabindex: k === c.foco ? '0' : '-1', 'aria-label': `${etiqueta}, posición ${k + 1}${pg.r ? `, girada ${pg.r}°` : ''}`, draggable: elegir ? null : 'true', dataset: { k, i: pg.i } },
    h('span', { class: 'marca-sel', 'aria-hidden': 'true' }, sel && ic('ok')),
    lienzo,
    h('span', { class: 'pie' }, h('b', { text: k + 1 }), h('span', { class: 'mut', text: pg.i < 0 ? 'en blanco' : `orig. ${pg.i + 1}` })),
    !elegir && h('span', { class: 'herramientas' },
      h('button', { type: 'button', class: 'icono', tabindex: '-1', 'aria-label': 'Mover a la izquierda', disabled: k === 0, onclick: e => { e.stopPropagation(); moverPag(k, k - 1); } }, ic('izq', 'ic-sm')),
      h('button', { type: 'button', class: 'icono', tabindex: '-1', 'aria-label': 'Girar', onclick: e => { e.stopPropagation(); guardarEstado(); pg.r = (pg.r + 90) % 360; pintarPaginas(); } }, ic('rotar', 'ic-sm')),
      h('button', { type: 'button', class: 'icono', tabindex: '-1', 'aria-label': 'Duplicar', onclick: e => { e.stopPropagation(); guardarEstado(); c.plan.splice(k + 1, 0, { ...pg, k: crypto.randomUUID() }); pintarPaginas(); } }, ic('copiar', 'ic-sm')),
      h('button', { type: 'button', class: 'icono', tabindex: '-1', 'aria-label': 'Mover a la derecha', disabled: k === c.plan.length - 1, onclick: e => { e.stopPropagation(); moverPag(k, k + 1); } }, ic('der', 'ic-sm'))));
  li.addEventListener('click', () => { alternar(pg.k); c.foco = k; pintarPaginas(); enfocar(k); });
  if (!elegir) {
    li.addEventListener('dragstart', e => { e.dataTransfer.setData('application/x-pagina', String(k)); e.dataTransfer.effectAllowed = 'move'; li.classList.add('arrastrando'); });
    li.addEventListener('dragend', () => li.classList.remove('arrastrando'));
    li.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('application/x-pagina')) { e.preventDefault(); li.classList.add('destino'); } });
    li.addEventListener('dragleave', () => li.classList.remove('destino'));
    li.addEventListener('drop', e => { const de = e.dataTransfer.getData('application/x-pagina'); if (de !== '') { e.preventDefault(); moverPag(+de, k); } });
  }
  li._pg = pg;
  return li;
}
function alternar(k) { ctx.sel.has(k) ? ctx.sel.delete(k) : ctx.sel.add(k); }
function enfocar(k) { const el = ctx.el.archivos.querySelectorAll('.pag')[k]; el && el.focus(); }
function moverPag(de, a) {
  if (a < 0 || a >= ctx.plan.length || de === a) return;
  guardarEstado();
  const [x] = ctx.plan.splice(de, 1); ctx.plan.splice(a, 0, x);
  ctx.foco = a; pintarPaginas(); enfocar(a);
}
function accionPag(cual) {
  const c = ctx;
  if (cual === 'blanca') {
    guardarEstado();
    const ult = Math.max(-1, ...c.plan.map((p, k) => c.sel.has(p.k) ? k : -1));
    c.plan.splice(ult >= 0 ? ult + 1 : c.plan.length, 0, { i: -1, r: 0, k: crypto.randomUUID() });
  } else if (cual === 'rotar') { guardarEstado(); c.plan.forEach(p => { if (c.sel.has(p.k)) p.r = (p.r + 90) % 360; }); }
  else if (cual === 'borrar') {
    if (c.sel.size >= c.plan.length) return avisar('El PDF debe quedar con al menos una página.');
    guardarEstado(); c.plan = c.plan.filter(p => !c.sel.has(p.k)); c.sel.clear(); c.foco = Math.min(c.foco, c.plan.length - 1);
  }
  pintarPaginas();
}
function teclasPaginas(e) {
  const c = ctx, k = c.foco, n = c.plan.length, elegir = !!c.t.seleccionar;
  const ctrl = e.ctrlKey || e.metaKey;
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    const d = e.key === 'ArrowRight' ? 1 : -1;
    e.preventDefault();
    if (ctrl && !elegir) return moverPag(k, k + d);
    c.foco = Math.max(0, Math.min(n - 1, k + d)); pintarPaginas(); enfocar(c.foco);
  } else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); alternar(c.plan[k].k); pintarPaginas(); enfocar(k); }
  else if (!elegir && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); if (!c.sel.size) c.sel.add(c.plan[k].k); accionPag('borrar'); enfocar(c.foco); }
  else if (!elegir && (e.key === 'r' || e.key === 'R') && !ctrl) { e.preventDefault(); if (!c.sel.size) c.sel.add(c.plan[k].k); accionPag('rotar'); enfocar(k); }
  else if (!elegir && ctrl && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); deshacer(); enfocar(Math.min(k, ctx.plan.length - 1)); }
}

const cacheMini = new Map(); // i de página → lienzo (de este PDF)
async function miniaturasPerezosas(lista) {
  const c = ctx, a = c.archivos[0];
  const v = await vista();
  try { c.docVista ||= await v.abrir(a.bytes); } catch (e) { avisar(e.message); return; }
  if (c.docMini !== a.id) { cacheMini.clear(); c.docMini = a.id; }
  const obs = new IntersectionObserver(async (entradas) => {
    for (const en of entradas) {
      if (!en.isIntersecting) continue;
      obs.unobserve(en.target);
      const li = en.target, pg = li._pg; if (!pg || pg.i < 0) continue;
      let l = cacheMini.get(pg.i);
      if (!l) { try { l = await v.miniatura(c.docVista, pg.i + 1, 140); cacheMini.set(pg.i, l); } catch { continue; } }
      const copia = h('canvas', { width: l.width, height: l.height });
      copia.getContext('2d').drawImage(l, 0, 0);
      if (pg.r) copia.style.transform = `rotate(${pg.r}deg) scale(${pg.r % 180 ? 0.75 : 1})`;
      li.querySelector('.lienzo').replaceChildren(copia);
    }
  }, { rootMargin: '300px' });
  lista.querySelectorAll('.pag').forEach(li => obs.observe(li));
}

/* ----- Metadatos ----- */
async function pintarMetadatos(p) {
  const a = ctx.archivos[0];
  const cont = h('div', { 'aria-live': 'polite' }, h('p', { class: 'mut', text: 'Leyendo metadatos…' }));
  p.append(cont);
  try {
    const m = await pedir('leerMetadatos', { archivo: a.bytes.slice() });
    const filas = [['Título', m.titulo], ['Autor', m.autor], ['Asunto', m.asunto], ['Palabras clave', m.palabras], ['Programa que lo creó', m.creador], ['Programa que lo generó', m.productor],
      ['Creado', m.creado && new Date(m.creado).toLocaleString('es-MX')], ['Modificado', m.modificado && new Date(m.modificado).toLocaleString('es-MX')], ['Metadatos XMP', m.xmp ? 'Sí tiene' : 'No tiene']];
    const vacios = filas.slice(0, 8).every(f => !f[1]) && !m.xmp;
    cont.replaceChildren(h('h2', { text: 'Lo que guarda el PDF' }),
      vacios ? h('div', { class: 'alerta alerta-i' }, ic('ok'), 'Este PDF no tiene metadatos visibles.') : null,
      h('table', { class: 'tabla' }, h('tbody', {}, filas.map(([k, v]) => h('tr', {}, h('th', { scope: 'row', text: k }), h('td', { text: v || '—' }))))),
      nota('XMP es una copia de los metadatos en otro formato que algunos programas también leen; al borrar se quitan ambos.'));
  } catch (e) { cont.replaceChildren(h('div', { class: 'alerta alerta-e' }, ic('aviso'), e.message)); }
}

/* ----- Panel de opciones ----- */
function pintarOpcionesResumen() {
  const c = ctx; if (c.t.panel !== 'paginas') return;
  const r = c.el.opciones.querySelector('.resumen');
  if (r) r.textContent = c.t.seleccionar ? (c.sel.size ? `${plural(c.sel.size, 'página marcada', 'páginas marcadas')}.` : 'Marca al menos una página.') : `${plural(c.plan.length, 'página', 'páginas')} en el nuevo PDF.`;
}

function pintarOpciones() {
  const c = ctx, t = c.t, f = c.el.opciones;
  f.replaceChildren(h('h2', { text: 'Ajustes' }));
  const a = c.archivos[0];
  const listo = c.archivos.length >= t.min;
  const extra = OPCIONES[t.id]?.(a) || [];
  f.append(...extra);
  if (t.panel === 'paginas') f.append(h('p', { class: 'resumen mut' }));
  f.append(h('div', { class: 'error-op', 'aria-live': 'assertive' }));
  const btn = h('button', { type: 'submit', class: 'btn btn-p btn-ancho' }, ic({ metadatos: 'escudo', proteger: 'candado', ocr: 'ocr', firmar: 'firma', desproteger: 'candado-abierto', tachar: 'tachar', comparar: 'comparar' }[t.id] || 'descargar'), t.accion);
  f.append(h('div', { class: 'accion-fija' }, btn));
  f.append(h('div', { class: 'progreso', hidden: true }, h('progress', { max: 100, value: 0 }), h('p', { class: 'estado' })));
  if (!listo) f.append(h('p', { class: 'mut', text: t.min > 1 ? `Agrega al menos ${t.min} archivos para continuar.` : 'Primero elige tu archivo.' }));
  pintarOpcionesResumen();
}

const OPCIONES = {
  unir: () => [campo('Nombre del archivo', h('input', { type: 'text', name: 'nombre', value: 'documentos-unidos', maxlength: 80, autocomplete: 'off' }), 'Se agrega «.pdf» al final.', 'det')],
  imagenes: () => [
    seg('hoja', 'Tamaño de hoja', [['carta', 'Carta'], ['oficio', 'Oficio'], ['a4', 'A4'], ['ajustar', 'Igual a la foto']], 'carta'),
    seg('orientacion', 'Orientación', [['auto', 'Automática'], ['vertical', 'Vertical'], ['horizontal', 'Horizontal']], 'auto', 'det'),
    seg('margen', 'Margen', [['0', 'Sin margen'], ['10', '1 cm'], ['20', '2 cm']], '10', 'det'),
    seg('calidad', 'Calidad', [['ligera', 'Ligera'], ['normal', 'Normal'], ['alta', 'Alta']], 'normal', 'det'),
    nota('Ligera: fotos de hasta 1600 px (ideal para enviar). Normal: 2500 px. Alta: tamaño original. «Automática» pone la hoja horizontal si la foto es horizontal.'),
    campo('Nombre del archivo', h('input', { type: 'text', name: 'nombre', value: 'imagenes', maxlength: 80, autocomplete: 'off' }), null, 'det')],
  dividir: (a) => [
    seg('modo', '¿Cómo lo divido?', [['cada', 'Cada página'], ['rangos', 'Por rangos'], ['n', 'Cada N páginas']], 'cada'),
    campo('Rangos', h('input', { type: 'text', name: 'rangos', value: a ? `1-${Math.max(1, Math.ceil(a.paginas / 2))}, ${Math.min(a.paginas, Math.ceil(a.paginas / 2) + 1)}-` : '1-3, 4-', inputmode: 'text', autocomplete: 'off' }), 'Ejemplo: 1-3, 5, 8-  (8- = de la 8 al final). Cada rango es un PDF.'),
    campo('Páginas por archivo', h('input', { type: 'number', name: 'n', value: 2, min: 1, max: 999, inputmode: 'numeric' }), 'Solo para «Cada N páginas».', 'det'),
    nota('Con varias partes se descarga un ZIP: ábrelo para ver los PDF.')],
  organizar: () => [campo('Nombre del archivo', h('input', { type: 'text', name: 'nombre', value: '', placeholder: 'mismo nombre-organizado', maxlength: 80, autocomplete: 'off' }), null, 'det')],
  extraer: () => [seg('salida', 'Guardar como', [['uno', 'Un solo PDF'], ['separadas', 'Un PDF por página']], 'uno', 'det')],
  aimagen: (a) => [
    seg('formato', 'Formato', [['jpg', 'JPG (ligero)'], ['png', 'PNG (nítido)']], 'jpg'),
    seg('ppp', 'Resolución', [['72', '72 ppp'], ['150', '150 ppp'], ['300', '300 ppp']], '150', 'det'),
    campo('Páginas', h('input', { type: 'text', name: 'rangos', value: '', placeholder: a ? `Todas (1-${a.paginas})` : 'Todas', autocomplete: 'off' }), 'Déjalo vacío para todas, o escribe 1-3, 5.', 'det'),
    nota('PNG conserva mejor el texto pequeño pero pesa más. A 300 ppp una hoja carta mide 2550 × 3300 px.')],
  comprimir: () => [
    seg('nivel', 'Nivel', [['ligero', 'Ligero'], ['medio', 'Medio'], ['fuerte', 'Fuerte']], 'medio'),
    h('p', { class: 'mut simple', text: 'Medio y fuerte convierten las páginas en imagen: el texto ya no se podrá seleccionar.' }),
    nota('Ligero: sin pérdida (quita objetos sin usar y reorganiza). Medio: 150 ppp, JPEG 70 %. Fuerte: 100 ppp, JPEG 50 %; bien para enviar por WhatsApp o portales con límite de tamaño.')],
  numerar: () => [
    seg('posicion', 'Posición', [['izquierda', 'Izquierda'], ['centro', 'Centro'], ['derecha', 'Derecha']], 'centro'),
    seg('formato', 'Formato', [['numero', '1'], ['de', 'Página 1 de N'], ['guion', '- 1 -']], 'numero', 'det'),
    campo('Empezar en', h('input', { type: 'number', name: 'inicio', value: 1, min: 1, max: 9999, inputmode: 'numeric' }), null, 'det'),
    seg('tam', 'Tamaño de letra', [['9', 'Chico'], ['11', 'Normal'], ['14', 'Grande']], '11', 'det'),
    h('label', { class: 'casilla det' }, h('input', { type: 'checkbox', name: 'omitirPrimera' }), 'No numerar la primera página (portada)')],
  marca: () => [
    campo('Texto', h('input', { type: 'text', name: 'texto', value: 'COPIA', maxlength: 80, autocomplete: 'off' }), 'Máximo 80 letras. Los emojis y símbolos raros se omiten.'),
    seg('intensidad', 'Intensidad', [['0.15', 'Suave'], ['0.3', 'Media'], ['0.5', 'Fuerte']], '0.3'),
    seg('angulo', 'Dirección', [['45', 'Diagonal'], ['0', 'Horizontal']], '45', 'det'),
    seg('color', 'Color', [['gris', 'Gris'], ['rojo', 'Rojo'], ['marino', 'Marino']], 'gris', 'det'),
    seg('tamano', 'Tamaño', [['36', 'Chico'], ['60', 'Mediano'], ['90', 'Grande']], '60', 'det'),
    nota('Para identificaciones, escribe para qué entregas la copia («Solo para trámite de crédito»). Así es más difícil que la usen para otra cosa.')],
  metadatos: () => [h('p', { class: 'mut', text: 'Se crea una copia sin título, autor, programa ni fechas. El contenido de las páginas no cambia.' })],
  ...OPCIONES2,
  ...OPCIONES3,
};

/* ---------- Ejecutar ---------- */
async function ejecutar() {
  const c = ctx, t = c.t, f = c.el.opciones;
  const err = f.querySelector('.error-op'); err.replaceChildren();
  if (c.archivos.length < t.min) return mostrarError(t.min > 1 ? `Agrega al menos ${t.min} archivos.` : 'Primero elige tu archivo.');
  if (t.seleccionar && !c.sel.size) return mostrarError('Marca al menos una página.');
  const btn = f.querySelector('button[type=submit]'), prog = f.querySelector('.progreso');
  btn.setAttribute('aria-busy', 'true'); btn.disabled = true; prog.hidden = false;
  const avance = (hecho, total, texto) => { prog.querySelector('progress').value = total ? Math.round(hecho / total * 100) : 0; prog.querySelector('.estado').textContent = texto || `${hecho} de ${total}`; };
  avance(0, 1, 'Preparando…');
  try {
    const r = await TAREAS[t.id](c, f, avance);
    if (c !== ctx) return;
    marcarPaso(2);
    mostrarResultado(r);
  } catch (e) {
    mostrarError(e.message || 'Algo salió mal.');
  } finally {
    btn.removeAttribute('aria-busy'); btn.disabled = false; prog.hidden = true;
  }
}
function mostrarError(texto) {
  const err = ctx.el.opciones.querySelector('.error-op');
  err.replaceChildren(h('div', { class: 'alerta alerta-e', role: 'alert' }, ic('aviso'), texto));
}
const nombreDe = (f, def) => base((valor(f, 'nombre') || '').trim() || def);

const TAREAS = {
  async unir(c, f, av) {
    const bytes = await pedir('unir', { archivos: c.archivos.map(a => a.bytes.slice()) }, [], (x, n) => av(x, n, `Uniendo archivo ${x} de ${n}…`));
    return { archivos: [{ nombre: nombreDe(f, 'documentos-unidos') + '.pdf', bytes }], antes: c.archivos.reduce((s, a) => s + a.tam, 0) };
  },
  async imagenes(c, f, av) {
    const cal = valor(f, 'calidad') || 'normal';
    const max = { ligera: 1600, normal: 2500, alta: Infinity }[cal], q = { ligera: 0.75, normal: 0.85, alta: 0.92 }[cal];
    const imgs = [];
    for (let k = 0; k < c.archivos.length; k++) {
      av(k, c.archivos.length, `Preparando imagen ${k + 1} de ${c.archivos.length}…`);
      const a = c.archivos[k];
      let bmp;
      try { bmp = await createImageBitmap(new Blob([a.bytes]), { imageOrientation: 'from-image' }); }
      catch { throw new Error(`No se pudo abrir la imagen «${a.nombre}».`); }
      const esc = Math.min(1, max / Math.max(bmp.width, bmp.height));
      const w = Math.round(bmp.width * esc), hh = Math.round(bmp.height * esc);
      const lienzo = h('canvas', { width: w, height: hh });
      const g = lienzo.getContext('2d');
      const png = a.tipo === 'png' && cal === 'alta';
      if (!png) { g.fillStyle = '#fff'; g.fillRect(0, 0, w, hh); }
      g.drawImage(bmp, 0, 0, w, hh); bmp.close();
      const bytes = await (await vista()).aBytes(lienzo, png ? 'image/png' : 'image/jpeg', q);
      imgs.push({ tipo: png ? 'png' : 'jpg', bytes, ancho: w, alto: hh });
      await tick();
    }
    const bytes = await pedir('imagenes', { imagenes: imgs, hoja: valor(f, 'hoja'), orientacion: valor(f, 'orientacion'), margenMm: +valor(f, 'margen') }, imgs.map(i => i.bytes.buffer), (x, n) => av(x, n, `Armando hoja ${x} de ${n}…`));
    return { archivos: [{ nombre: nombreDe(f, 'imagenes') + '.pdf', bytes }], antes: c.archivos.reduce((s, a) => s + a.tam, 0) };
  },
  async dividir(c, f, av) {
    const a = c.archivos[0], total = a.paginas, b = base(a.nombre), modo = valor(f, 'modo');
    let grupos;
    if (modo === 'cada') grupos = Array.from({ length: total }, (_, i) => ({ nombre: `${b}-pagina-${i + 1}.pdf`, plan: [{ i, r: 0 }] }));
    else if (modo === 'n') {
      const n = Math.floor(+valor(f, 'n'));
      if (!(n >= 1)) throw new Error('Escribe cuántas páginas va a tener cada archivo (1 o más).');
      grupos = [];
      for (let i = 0; i < total; i += n) { const fin = Math.min(total, i + n); grupos.push({ nombre: `${b}-paginas-${i + 1}-${fin}.pdf`, plan: Array.from({ length: fin - i }, (_, j) => ({ i: i + j, r: 0 })) }); }
    } else {
      grupos = rangos(valor(f, 'rangos'), total).map(([x, y]) => ({ nombre: x === y ? `${b}-pagina-${x}.pdf` : `${b}-paginas-${x}-${y}.pdf`, plan: Array.from({ length: y - x + 1 }, (_, j) => ({ i: x - 1 + j, r: 0 })) }));
    }
    if (grupos.length === 1 && grupos[0].plan.length === total) throw new Error('Con esos rangos el resultado sería el mismo PDF. Escribe al menos dos partes.');
    const res = await pedir('dividir', { archivo: a.bytes.slice(), grupos }, [], (x, n) => av(x, n, `Creando parte ${x} de ${n}…`));
    return { archivos: res, zip: `${b}-dividido.zip` };
  },
  async organizar(c, f) {
    const a = c.archivos[0];
    const bytes = await pedir('organizar', { archivo: a.bytes.slice(), plan: c.plan.map(p => ({ i: p.i, r: p.r })) });
    return { archivos: [{ nombre: nombreDe(f, base(a.nombre) + '-organizado') + '.pdf', bytes }] };
  },
  async extraer(c, f, av) {
    const a = c.archivos[0], b = base(a.nombre);
    const marcadas = c.plan.filter(p => c.sel.has(p.k));
    if (valor(f, 'salida') === 'separadas') {
      const grupos = marcadas.map(p => ({ nombre: `${b}-pagina-${p.i + 1}.pdf`, plan: [{ i: p.i, r: p.r }] }));
      const res = await pedir('dividir', { archivo: a.bytes.slice(), grupos }, [], (x, n) => av(x, n, `Creando ${x} de ${n}…`));
      return { archivos: res, zip: `${b}-paginas.zip` };
    }
    const bytes = await pedir('organizar', { archivo: a.bytes.slice(), plan: marcadas.map(p => ({ i: p.i, r: p.r })) });
    return { archivos: [{ nombre: `${b}-extracto.pdf`, bytes }] };
  },
  async aimagen(c, f, av) {
    const a = c.archivos[0], b = base(a.nombre), v = await vista();
    const fmt = valor(f, 'formato'), ppp = +(valor(f, 'ppp') || 150);
    const txt = (valor(f, 'rangos') || '').trim();
    const nums = txt ? rangos(txt, a.paginas).flatMap(([x, y]) => Array.from({ length: y - x + 1 }, (_, j) => x + j)) : Array.from({ length: a.paginas }, (_, j) => j + 1);
    const doc = a.doc ||= await v.abrir(a.bytes);
    const salida = [], dig = String(a.paginas).length;
    for (let k = 0; k < nums.length; k++) {
      av(k, nums.length, `Dibujando página ${nums[k]} (${k + 1} de ${nums.length})…`);
      const { lienzo } = await v.dibujar(doc, nums[k], ppp / 72);
      salida.push({ nombre: `${b}-p${String(nums[k]).padStart(dig, '0')}.${fmt}`, bytes: await v.aBytes(lienzo, fmt === 'png' ? 'image/png' : 'image/jpeg', 0.88), tipo: fmt });
      lienzo.width = lienzo.height = 0;
      await tick();
    }
    return { archivos: salida, zip: `${b}-imagenes.zip` };
  },
  async comprimir(c, f, av) {
    const a = c.archivos[0], b = base(a.nombre), nivel = valor(f, 'nivel');
    let bytes;
    if (nivel === 'ligero') bytes = await pedir('comprimirLigero', { archivo: a.bytes.slice() });
    else {
      const v = await vista(), doc = a.doc ||= await v.abrir(a.bytes);
      const ppp = nivel === 'fuerte' ? 100 : 150, q = nivel === 'fuerte' ? 0.5 : 0.7;
      const paginas = [];
      for (let n = 1; n <= a.paginas; n++) {
        av(n - 1, a.paginas, `Comprimiendo página ${n} de ${a.paginas}…`);
        const { lienzo, anchoPt, altoPt } = await v.dibujar(doc, n, ppp / 72);
        paginas.push({ bytes: await v.aBytes(lienzo, 'image/jpeg', q), anchoPt, altoPt });
        lienzo.width = lienzo.height = 0;
        await tick();
      }
      bytes = await pedir('desdeImagenes', { paginas }, paginas.map(p => p.bytes.buffer), (x, n) => av(x, n, `Armando PDF (${x} de ${n})…`));
    }
    if (bytes.length >= a.tam) return { archivos: [{ nombre: `${b}.pdf`, bytes: a.bytes }], antes: a.tam, aviso: 'Tu PDF ya estaba optimizado: comprimirlo no lo hacía más ligero, así que te damos el original.' + (nivel === 'ligero' ? ' Prueba el nivel medio.' : '') };
    return { archivos: [{ nombre: `${b}-comprimido.pdf`, bytes }], antes: a.tam };
  },
  async numerar(c, f) {
    const a = c.archivos[0];
    const inicio = Math.max(1, Math.floor(+valor(f, 'inicio') || 1));
    const bytes = await pedir('numerar', { archivo: a.bytes.slice(), posicion: valor(f, 'posicion'), formato: valor(f, 'formato') || 'numero', inicio, tam: +(valor(f, 'tam') || 11), omitirPrimera: !!valor(f, 'omitirPrimera') });
    return { archivos: [{ nombre: `${base(a.nombre)}-numerado.pdf`, bytes }] };
  },
  async marca(c, f) {
    const a = c.archivos[0], texto = (valor(f, 'texto') || '').trim();
    if (!texto) throw new Error('Escribe el texto de la marca de agua.');
    const bytes = await pedir('marcaAgua', { archivo: a.bytes.slice(), texto, opacidad: +valor(f, 'intensidad'), angulo: +(valor(f, 'angulo') || 45), color: valor(f, 'color') || 'gris', tam: +(valor(f, 'tamano') || 60) });
    return { archivos: [{ nombre: `${base(a.nombre)}-marca.pdf`, bytes }] };
  },
  async metadatos(c) {
    const a = c.archivos[0];
    const bytes = await pedir('borrarMetadatos', { archivo: a.bytes.slice() });
    return { archivos: [{ nombre: `${base(a.nombre)}-sin-metadatos.pdf`, bytes }] };
  },
  ...TAREAS2,
  ...TAREAS3,
};

/* ---------- Resultado ---------- */
function mostrarResultado(r) {
  const c = ctx, cont = c.el.resultado;
  const total = r.archivos.reduce((s, a) => s + a.bytes.length, 0);
  const varios = r.archivos.length > 1;
  const esPdf = !varios && r.archivos[0].nombre.endsWith('.pdf');
  const tipo = esPdf ? 'application/pdf' : r.archivos[0].nombre.endsWith('.txt') ? 'text/plain;charset=utf-8' : r.archivos[0].nombre.endsWith('.csv') ? 'text/csv;charset=utf-8' : 'application/octet-stream';
  const bajar = () => varios ? descargar(crearZip(r.archivos), r.zip || 'archivos.zip') : descargar(new Blob([r.archivos[0].bytes], { type: tipo }), r.archivos[0].nombre);
  const cifras = h('div', { class: 'cifras' },
    h('div', {}, h('b', { text: r.archivos.length }), h('span', { text: varios ? 'archivos' : 'archivo' })),
    h('div', {}, h('b', { text: fmtBytes(total) }), h('span', { text: 'tamaño final' })));
  if (r.antes && (c.t.id === 'comprimir' || c.t.id === 'ajustar') && total < r.antes) cifras.append(h('div', {}, h('b', { text: `−${Math.round((1 - total / r.antes) * 100)} %` }), h('span', { text: `antes ${fmtBytes(r.antes)}` })));
  const destinos = HERR.filter(x => x.acepta === 'pdf' && x.id !== c.t.id);
  const sel = h('select', { name: 'seguir' }, destinos.map(x => h('option', { value: x.id, text: x.nombre })));
  cont.replaceChildren(h('section', { class: 'resultado', 'aria-labelledby': 'res-t' },
    h('h2', { id: 'res-t', tabindex: '-1' }, ic('ok'), 'Listo'),
    r.aviso && h('div', { class: 'alerta alerta-i' }, ic('aviso'), r.aviso),
    cifras,
    h('div', { class: 'acciones' },
      h('button', { type: 'button', class: 'btn btn-p', onclick: bajar }, ic('descargar'), varios ? 'Descargar ZIP' : 'Descargar'),
      h('button', { type: 'button', class: 'btn btn-s', onclick: () => { c.archivos = []; c.plan = []; c.sel.clear(); cont.replaceChildren(); marcarPaso(0); pintarArchivos(); pintarOpciones(); } }, 'Empezar de nuevo')),
    varios && h('details', { class: 'det' }, h('summary', { text: 'Descargar uno por uno' }),
      h('ul', {}, r.archivos.slice(0, 100).map(a => h('li', {}, h('a', { href: '#', onclick: e => { e.preventDefault(); descargar(new Blob([a.bytes]), a.nombre); }, text: a.nombre }), ` · ${fmtBytes(a.bytes.length)}`)))),
    esPdf && !r.sinSeguir && h('div', { class: 'seguir' }, campo('Seguir editando este resultado con', sel), h('button', { type: 'button', class: 'btn btn-s', onclick: () => {
      const a = r.archivos[0];
      heredado = { id: crypto.randomUUID(), nombre: a.nombre, tam: a.bytes.length, bytes: a.bytes, tipo: 'pdf' };
      location.hash = '#/h/' + sel.value;
    } }, 'Abrir'))));
  cont.querySelector('#res-t').focus();
}

/* ---------- Otras pantallas ---------- */
const CORTO = { paginas: 'Páginas', convertir: 'Convertir', revisar: 'Revisar', ligero: 'Ligero', firmar: 'Firmar', privacidad: 'Privacidad' };
function pantallaInicio() {
  const tarjeta = t => h('a', { class: 'tarjeta', href: '#/h/' + t.id }, t.nuevo && h('span', { class: 'insignia', text: 'Nuevo' }), ic(t.icono), h('strong', { text: t.nombre }), h('span', { class: 'desc', text: t.desc }));
  const pestanas = [['todas', 'Todas'], ...GRUPOS.map(([g]) => [g, CORTO[g] || g])];
  let elegida = pref('pestana', 'todas'); if (!pestanas.some(p => p[0] === elegida)) elegida = 'todas';
  const lista = h('div', { class: 'pestanas', role: 'tablist', 'aria-label': 'Filtrar herramientas' },
    pestanas.map(([id, nombre]) => h('button', { type: 'button', role: 'tab', id: 'tab-' + id, 'aria-controls': 'panel-herr', 'aria-selected': String(id === elegida), tabindex: id === elegida ? '0' : '-1', dataset: { pestana: id }, text: nombre })));
  const panel = h('div', { id: 'panel-herr', role: 'tabpanel', 'aria-labelledby': 'tab-' + elegida });
  const pintar = () => panel.replaceChildren(...GRUPOS.filter(([g]) => elegida === 'todas' || g === elegida).map(([g, titulo]) =>
    h('section', { class: 'grupo', 'aria-labelledby': 'g-' + g }, h('h2', { id: 'g-' + g, text: titulo }), h('div', { class: 'rejilla' }, HERR.filter(t => t.grupo === g).map(tarjeta)))));
  const ir = (id, foco) => {
    elegida = id; guardarPref('pestana', id);
    lista.querySelectorAll('[role=tab]').forEach(b => { const si = b.dataset.pestana === id; b.setAttribute('aria-selected', String(si)); b.tabIndex = si ? 0 : -1; if (si && foco) { b.focus(); b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } });
    panel.setAttribute('aria-labelledby', 'tab-' + id); pintar();
  };
  lista.addEventListener('click', e => { const b = e.target.closest('[role=tab]'); if (b) ir(b.dataset.pestana, true); });
  lista.addEventListener('keydown', e => {
    const ids = pestanas.map(p => p[0]), i = ids.indexOf(elegida);
    const n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: ids.length - 1 }[e.key];
    if (n === undefined) return; e.preventDefault(); ir(ids[(n + ids.length) % ids.length], true);
  });
  lista.addEventListener('scroll', () => lista.classList.toggle('al-final', lista.scrollLeft + lista.clientWidth >= lista.scrollWidth - 4), { passive: true });
  pintar();
  return h('section', { 'aria-labelledby': 'titulo-i' },
    h('div', { class: 'encabezado' }, h('h1', { id: 'titulo-i', text: '¿Qué quieres hacer?' }),
      h('p', { text: 'Arregla tus PDF e imágenes para trámites, escuela o trabajo.' })),
    lista, panel,
    h('p', { class: 'confianza' }, ic('escudo'), h('span', {}, h('strong', { text: 'Tus archivos no salen de tu dispositivo. ' }), 'Todo se hace dentro de tu navegador, funciona sin internet y no hay cuentas ni anuncios.')));
}

function pantallaAyuda() {
  const p = (q, ...r) => h('details', {}, h('summary', { text: q }), ...r.map(x => typeof x === 'string' ? h('p', { text: x }) : x));
  return h('section', { class: 'ayuda', 'aria-labelledby': 'titulo-a' },
    h('div', { class: 'encabezado' }, h('h1', { id: 'titulo-a' }, ic('ayuda'), 'Ayuda')),
    p('¿Se suben mis archivos a internet?', 'No. Todo se procesa en tu propio celular o computadora. La app no tiene servidor y no envía nada a ningún lado.'),
    p('¿Funciona sin internet?', 'Sí. Después de abrirla una vez con internet, funciona aunque estés sin conexión.'),
    p('¿Cómo la instalo como app?', 'Android (Chrome): menú ⋮ y luego «Instalar app». iPhone (Safari): Compartir y luego «Agregar a inicio». Computadora (Chrome o Edge): ícono de instalar a la derecha de la barra de direcciones.',
      h('p', {}, h('a', { href: '../#tuto-t', text: 'Ver el video de cómo instalar' }))),
    p('Dice que mi PDF tiene contraseña', 'Usa «Quitar contraseña»: escribe la contraseña y la app te da el mismo PDF sin protección para usarlo en las demás herramientas. Si solo tiene restricciones (no deja imprimir o copiar), se quitan sin contraseña.'),
    p('¿«Tachar datos» es seguro?', 'Sí, si revisas el resultado. A diferencia de dibujar un rectángulo negro encima (que deja el texto debajo), aquí la hoja tachada se vuelve imagen y el dato deja de existir. Si el PDF es una foto o escaneo, la búsqueda no encuentra texto: dibuja los recuadros a mano.'),
    p('¿Qué compara «Comparar dos PDF»?', 'El aspecto de cada página (marca en rojo lo que cambió) y el texto palabra por palabra. Sirve para revisar la nueva versión de un contrato o una cotización. Si las páginas se movieron de lugar, verás cambios en todas las que se recorrieron.'),
    p('¿La firma de «Firmar PDF» es la e.firma del SAT?', 'No. Es una imagen de tu firma, igual que firmar en papel y escanear. Para trámites que piden e.firma (FIEL) usa los programas del SAT.'),
    p('¿Qué tan segura es la contraseña?', 'El PDF se cifra con AES de 256 bits, el estándar actual. Usa una contraseña de 10 o más caracteres y no la pierdas: no hay forma de recuperarla.'),
    p('El OCR se equivocó en algunas palabras', 'El reconocimiento depende de la calidad de la imagen. Usa «Escanear con cámara» con buena luz y la hoja derecha, o elige precisión alta en modo detallado.'),
    p('¿El PDF de mi factura sirve como comprobante?', 'El comprobante fiscal válido es el XML. El PDF es una vista para leerla o imprimirla; incluye el QR para verificarla en el portal del SAT.'),
    p('Comprimí mi PDF y ya no puedo seleccionar el texto', 'Los niveles medio y fuerte convierten cada página en imagen para que pese menos. Si necesitas el texto, usa el nivel ligero.'),
    p('Mi foto sale girada', 'La app endereza las fotos según cómo se tomaron. Si aun así sale girada, usa «Organizar páginas» y gira esa hoja.'),
    p('Licencias y código', 'Esta app es gratuita y usa pdf-lib (licencia MIT), PDF.js de Mozilla y Tesseract.js (licencia Apache 2.0), incluidas dentro de la app.',
      h('p', {}, h('a', { href: 'vendor/licencias/', text: 'Ver licencias' }), ' · ', h('a', { href: 'https://github.com/ARashid29/proyectos', rel: 'noopener noreferrer', text: 'Código fuente' }))));
}

function pantallaAjustes() {
  const modo = pref('modo', 'simple'), tema = pref('tema', 'sistema');
  const fModo = seg('pref-modo', 'Modo', [['simple', 'Simple'], ['detallado', 'Detallado']], modo);
  fModo.addEventListener('change', e => { guardarPref('modo', e.target.value); aplicarModo(e.target.value); });
  const fTema = seg('pref-tema', 'Apariencia', [['sistema', 'Como el sistema'], ['claro', 'Clara'], ['oscuro', 'Oscura']], tema);
  fTema.addEventListener('change', e => { guardarPref('tema', e.target.value); aplicarTema(e.target.value); });
  return h('section', { 'aria-labelledby': 'titulo-aj' },
    h('div', { class: 'encabezado' }, h('h1', { id: 'titulo-aj' }, ic('ajustes'), 'Ajustes')),
    h('div', { class: 'panel' }, fModo,
      h('p', { class: 'mut', text: 'Simple muestra solo lo necesario. Detallado muestra todas las opciones y explica qué hace cada una.' }),
      fTema),
    h('div', { class: 'panel', style: null },
      h('h2', { text: 'Privacidad' }),
      h('p', { class: 'mut', text: 'La app solo recuerda tu modo y tu apariencia en este navegador. Tus archivos viven en memoria mientras la usas y desaparecen al cerrarla.' }),
      h('button', { type: 'button', class: 'btn btn-d', onclick: borrarTodo }, ic('borrar'), 'Borrar todo')));
}
function borrarTodo() {
  try { Object.keys(localStorage).filter(k => k.startsWith(PREF)).forEach(k => localStorage.removeItem(k)); } catch { /* nada */ }
  if (ctx) ctx.archivos = [];
  ctx = null; heredado = null; cacheMini.clear();
  aplicarModo('simple'); aplicarTema('sistema');
  avisar('Listo: se borraron tus archivos abiertos y tus preferencias.');
  render();
}

/* ---------- Navegación ---------- */
function pintarLateral() {
  const nav = $('#nav-lateral');
  nav.replaceChildren(
    h('a', { href: '#/', dataset: { ruta: 'inicio' } }, ic('inicio'), 'Inicio'),
    ...GRUPOS.flatMap(([g, titulo]) => [h('h2', { text: titulo }), ...HERR.filter(t => t.grupo === g).map(t => h('a', { href: '#/h/' + t.id, dataset: { ruta: t.id } }, ic(t.icono), t.nombre))]),
    h('h2', { text: 'App' }),
    h('a', { href: '#/ayuda', dataset: { ruta: 'ayuda' } }, ic('ayuda'), 'Ayuda'),
    h('a', { href: '#/ajustes', dataset: { ruta: 'ajustes' } }, ic('ajustes'), 'Ajustes'));
}
function render() {
  const ruta = location.hash.replace(/^#\/?/, '');
  const main = $('#principal');
  let actual = 'inicio', vistaEl;
  if (ruta.startsWith('h/') && porId[ruta.slice(2)]) { actual = ruta.slice(2); vistaEl = pantallaHerramienta(porId[actual]); }
  else if (ruta === 'ayuda') { actual = 'ayuda'; vistaEl = pantallaAyuda(); }
  else if (ruta === 'ajustes') { actual = 'ajustes'; vistaEl = pantallaAjustes(); }
  else { ctx = null; vistaEl = pantallaInicio(); }
  main.replaceChildren(vistaEl);
  document.querySelectorAll('[data-ruta]').forEach(a => a.toggleAttribute('aria-current', false));
  document.querySelectorAll(`[data-ruta="${actual}"]`).forEach(a => a.setAttribute('aria-current', 'page'));
  if (porId[actual]) document.querySelector('.inferior [data-ruta=inicio]').setAttribute('aria-current', 'page');
  document.title = (porId[actual]?.nombre ? porId[actual].nombre + ' · ' : '') + 'Mis Documentos';
  window.scrollTo(0, 0);
  if (render.yaInicio) main.focus({ preventScroll: true });
  render.yaInicio = true;
}

/* ---------- Arranque ---------- */
aplicarModo(pref('modo', 'simple'));
aplicarTema(pref('tema', 'sistema'));
$('#btn-modo').addEventListener('click', () => { const m = document.body.dataset.modo === 'simple' ? 'detallado' : 'simple'; guardarPref('modo', m); aplicarModo(m); });
pintarLateral();
window.addEventListener('hashchange', render);
render();
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
