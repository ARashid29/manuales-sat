// Herramientas de la fase 2: firmar, llenar formularios, escanear, OCR, proteger, ajustar a un tamaño y factura XML a PDF.
// Misma regla que el resto: DOM con textContent, nada sale del dispositivo.
import { h, ic, fmtBytes, plural, base, avisar, tick, pedir, vista, seg, campo, nota, valor } from './comun.js';
import { resumenCsv } from './cfdi.js';

export const HERR2 = [
  { id: 'escanear', grupo: 'convertir', nombre: 'Escanear con cámara', icono: 'camara', desc: 'Toma fotos de tus hojas, recórtalas y júntalas en un PDF.', acepta: 'img', multiple: true, min: 1, camara: true, panel: 'escaner', accion: 'Crear PDF',
    detalle: 'Mueve las 4 esquinas a las orillas de la hoja: la app la endereza y limpia las sombras, como un escáner.' },
  { id: 'cfdi', grupo: 'convertir', nombre: 'Factura XML a PDF', icono: 'factura', desc: 'Convierte una o muchas facturas XML (CFDI) en PDF, con resumen para Excel.', acepta: 'xml', multiple: true, min: 1, panel: 'lista', accion: 'Crear PDF',
    detalle: 'Lee CFDI 3.3 y 4.0 con su timbre, sellos y código QR de verificación del SAT. Con varias facturas puedes sacar un resumen en CSV para Excel. El comprobante válido sigue siendo el XML.' },
  { id: 'ocr', grupo: 'revisar', nombre: 'Reconocer texto (OCR)', icono: 'ocr', desc: 'Haz que el texto de un escaneo se pueda buscar y copiar.', acepta: 'pdf', multiple: false, min: 1, panel: 'uno', accion: 'Reconocer texto',
    detalle: 'Usa Tesseract (en español) dentro de tu navegador. Agrega una capa de texto invisible encima de cada página: se ve igual, pero ya puedes buscar y copiar.' },
  { id: 'ajustar', grupo: 'ligero', nombre: 'Ajustar a un tamaño', icono: 'peso', desc: 'Haz que tu PDF pese menos de lo que pide un portal (por ejemplo 2 MB).', acepta: 'pdf', multiple: false, min: 1, panel: 'uno', accion: 'Ajustar',
    detalle: 'Prueba primero sin perder calidad; si no alcanza, vuelve a dibujar las páginas con menos resolución hasta quedar debajo del límite.' },
  { id: 'firmar', grupo: 'firmar', nombre: 'Firmar PDF', icono: 'firma', desc: 'Dibuja tu firma o usa una imagen y colócala en la hoja.', acepta: 'pdf', multiple: false, min: 1, panel: 'uno', accion: 'Guardar firmado',
    detalle: 'Es una firma autógrafa en imagen, como firmar en papel. No es la e.firma del SAT ni una firma electrónica avanzada.' },
  { id: 'formulario', grupo: 'firmar', nombre: 'Llenar formulario', icono: 'formulario', desc: 'Escribe en los campos de un PDF rellenable.', acepta: 'pdf', multiple: false, min: 1, panel: 'uno', accion: 'Guardar',
    detalle: 'Funciona con PDF que traen campos para llenar. Si el tuyo es un escaneo, usa «Firmar PDF» con la opción «Escribir».' },
  { id: 'proteger', grupo: 'privacidad', nombre: 'Proteger con contraseña', icono: 'candado', desc: 'Pide una contraseña para abrir el PDF.', acepta: 'pdf', multiple: false, min: 1, panel: 'uno', accion: 'Proteger',
    detalle: 'Cifrado AES de 256 bits (el estándar de PDF 2.0). Si olvidas la contraseña no hay forma de recuperar el archivo.' },
];

export const GRUPOS = [['paginas', 'Juntar, separar y ordenar'], ['convertir', 'Convertir'], ['revisar', 'Revisar y leer'], ['ligero', 'Hacer más ligero'], ['firmar', 'Firmar y llenar'], ['privacidad', 'Privacidad y seguridad']];

/* ======================= Paneles propios ======================= */
export const PANELES = { firmar: panelFirma, formulario: panelFormulario, escanear: panelEscaner, ocr: panelOcr };

/* ---------- Firmar ---------- */
const TINTAS = { marino: '#13344C', negro: '#111111', azul: '#1F3FAE' };

function panelFirma(c, p) {
  const a = c.archivos[0];
  const f = c.firma ||= { modo: 'dibujar', tinta: 'marino', lienzo: null, trazos: 0, imagen: null, nombre: '' };
  c.caja ||= { x: 0.55, y: 0.8, w: 0.3, h: 0.08 };
  if (c.pagFirma == null || c.pagFirma >= a.paginas) c.pagFirma = a.paginas - 1;

  const zonaFirma = h('div', { class: 'firma-zona' });
  const modo = seg('firma-modo', '1. Tu firma', [['dibujar', 'Dibujar'], ['imagen', 'Imagen'], ['escribir', 'Escribir']], f.modo, 'firma-modo');
  modo.addEventListener('change', e => { f.modo = e.target.value; pintarZona(); actualizarCaja(); });

  function pintarZona() {
    if (f.modo === 'dibujar') {
      f.lienzo ||= lienzoDibujo(f, actualizarCaja);
      const tinta = seg('firma-tinta', 'Color', [['marino', 'Marino'], ['negro', 'Negro'], ['azul', 'Azul']], f.tinta, 'det');
      tinta.addEventListener('change', e => { f.tinta = e.target.value; recolorear(f); actualizarCaja(); });
      zonaFirma.replaceChildren(f.lienzo,
        h('div', { class: 'acciones' }, h('span', { class: 'mut', text: 'Firma con el dedo, el mouse o una pluma.' }),
          h('button', { type: 'button', class: 'btn btn-t', onclick: () => { limpiar(f); actualizarCaja(); } }, ic('borrar', 'ic-sm'), 'Borrar')),
        tinta);
    } else if (f.modo === 'imagen') {
      const inp = h('input', { type: 'file', accept: 'image/png,image/jpeg', class: 'sr', tabindex: '-1' });
      inp.addEventListener('change', async () => { const fl = inp.files[0]; inp.value = ''; if (fl) { await imagenFirma(f, fl, quitarFondo.querySelector('input').checked); pintarZona(); actualizarCaja(); } });
      const quitarFondo = h('label', { class: 'casilla' }, h('input', { type: 'checkbox', checked: true }), 'Quitar el fondo blanco');
      zonaFirma.replaceChildren(inp,
        f.imagen ? h('div', { class: 'firma-vista' }, f.imagen) : h('p', { class: 'mut', text: 'Usa una foto de tu firma en hoja blanca (PNG o JPG).' }),
        h('div', { class: 'acciones' }, h('button', { type: 'button', class: 'btn btn-s', onclick: () => inp.click() }, ic('subir', 'ic-sm'), f.imagen ? 'Cambiar imagen' : 'Elegir imagen'), quitarFondo));
    } else {
      const inp = h('input', { type: 'text', value: f.nombre, maxlength: 60, autocomplete: 'name', placeholder: 'Tu nombre' });
      inp.addEventListener('input', () => { f.nombre = inp.value; actualizarCaja(); });
      zonaFirma.replaceChildren(campo('Escribe tu nombre o el texto', inp, 'Se dibuja con letra manuscrita. También sirve para poner una fecha o una nota.'));
    }
  }

  // Vista previa de la página y caja de la firma
  const marco = h('div', { class: 'colocar' });
  const imgCaja = h('img', { alt: '' });
  const tirador = h('span', { class: 'tirador', 'aria-hidden': 'true' });
  const caja = h('div', { class: 'caja-firma', tabindex: '0', role: 'group', 'aria-label': 'Firma: arrástrala o usa las flechas para moverla; + y − para cambiar el tamaño' }, imgCaja, tirador);
  const navTxt = h('span', { class: 'nav-txt', 'aria-live': 'polite' });
  const btnAnt = h('button', { type: 'button', class: 'icono', 'aria-label': 'Página anterior', onclick: () => irA(c.pagFirma - 1) }, ic('izq'));
  const btnSig = h('button', { type: 'button', class: 'icono', 'aria-label': 'Página siguiente', onclick: () => irA(c.pagFirma + 1) }, ic('der'));
  let proporcion = 1.294;   // alto / ancho de la página visible

  async function irA(n) {
    if (n < 0 || n >= a.paginas) return;
    c.pagFirma = n;
    navTxt.textContent = `Página ${n + 1} de ${a.paginas}`;
    btnAnt.disabled = n === 0; btnSig.disabled = n === a.paginas - 1;
    try {
      const v = await vista(); a.doc ||= await v.abrir(a.bytes);
      const l = await v.miniatura(a.doc, n + 1, Math.min(900, Math.max(320, marco.clientWidth || 600)));
      proporcion = l.height / l.width;
      marco.replaceChildren(l, caja);
      actualizarCaja();
    } catch (e) { avisar(e.message); }
  }

  let urlCaja = null;
  async function actualizarCaja() {
    const firma = await firmaLienzo(f);
    if (urlCaja) URL.revokeObjectURL(urlCaja), urlCaja = null;
    if (firma) {
      const blob = await new Promise(r => firma.toBlob(r, 'image/png'));
      urlCaja = URL.createObjectURL(blob); imgCaja.src = urlCaja;
      c.caja.h = Math.min(0.9, c.caja.w * (firma.height / firma.width) / proporcion);
      caja.classList.remove('vacia');
    } else { imgCaja.removeAttribute('src'); caja.classList.add('vacia'); }
    colocarCaja();
  }
  function colocarCaja() {
    const k = c.caja;
    k.x = Math.max(0, Math.min(1 - k.w, k.x)); k.y = Math.max(0, Math.min(1 - k.h, k.y));
    Object.assign(caja.style, { left: k.x * 100 + '%', top: k.y * 100 + '%', width: k.w * 100 + '%', height: k.h * 100 + '%' });
  }
  function escalar(factor) {
    const k = c.caja, rel = k.h / k.w;
    const w = Math.max(0.06, Math.min(0.95, k.w * factor));
    const cx = k.x + k.w / 2, cy = k.y + k.h / 2;
    k.w = w; k.h = Math.min(0.95, w * rel); k.x = cx - k.w / 2; k.y = cy - k.h / 2; colocarCaja();
  }
  arrastrable(caja, marco, (dx, dy, enTirador, ini) => {
    const k = c.caja;
    if (enTirador) { const rel = ini.h / ini.w; k.w = Math.max(0.06, Math.min(1 - k.x, ini.w + dx)); k.h = Math.min(1 - k.y, k.w * rel); }
    else { k.x = ini.x + dx; k.y = ini.y + dy; }
    colocarCaja();
  }, () => ({ ...c.caja }), tirador);
  caja.addEventListener('keydown', e => {
    const paso = e.shiftKey ? 0.05 : 0.01, k = c.caja;
    const mov = { ArrowLeft: [-paso, 0], ArrowRight: [paso, 0], ArrowUp: [0, -paso], ArrowDown: [0, paso] }[e.key];
    if (mov) { e.preventDefault(); k.x += mov[0]; k.y += mov[1]; colocarCaja(); }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); escalar(1.1); }
    else if (e.key === '-') { e.preventDefault(); escalar(1 / 1.1); }
  });

  p.append(h('section', { class: 'sub' }, modo, zonaFirma),
    h('section', { class: 'sub' }, h('h3', { text: '2. Dónde va' }),
      h('p', { class: 'mut', text: 'Arrastra la firma a su lugar. Usa la esquina para hacerla más grande o más chica.' }),
      h('div', { class: 'nav-pag' }, btnAnt, navTxt, btnSig,
        h('span', { class: 'sep' }),
        h('button', { type: 'button', class: 'icono', 'aria-label': 'Firma más chica', onclick: () => escalar(1 / 1.15) }, h('b', { text: '−' })),
        h('button', { type: 'button', class: 'icono', 'aria-label': 'Firma más grande', onclick: () => escalar(1.15) }, ic('mas'))),
      marco,
      h('p', { class: 'atajos det' }, 'Atajos sobre la firma: ', h('kbd', { text: '← ↑ → ↓' }), ' mover · ', h('kbd', { text: 'Mayús' }), ' paso grande · ', h('kbd', { text: '+ −' }), ' tamaño')));
  pintarZona();
  irA(c.pagFirma);
}

/** Lienzo para firmar con el dedo, mouse o pluma (eventos de puntero). */
function lienzoDibujo(f, alCambiar) {
  const l = h('canvas', { class: 'lienzo-firma', width: 900, height: 300, 'aria-label': 'Área para dibujar tu firma', role: 'img' });
  const g = l.getContext('2d');
  f.puntos = [];
  let actual = null;
  const pos = e => { const r = l.getBoundingClientRect(); return [(e.clientX - r.left) * l.width / r.width, (e.clientY - r.top) * l.height / r.height, e.pressure || 0.5]; };
  l.addEventListener('pointerdown', e => { e.preventDefault(); try { l.setPointerCapture(e.pointerId); } catch { /* sin captura */ } actual = [pos(e)]; f.puntos.push(actual); });
  l.addEventListener('pointermove', e => { if (!actual) return; actual.push(pos(e)); dibujarTrazo(g, actual, TINTAS[f.tinta], true); });
  const fin = () => { if (!actual) return; if (actual.length === 1) actual.push([actual[0][0] + 0.5, actual[0][1] + 0.5, 0.5]); actual = null; f.trazos = f.puntos.length; alCambiar(); };
  l.addEventListener('pointerup', fin); l.addEventListener('pointercancel', fin);
  return l;
}
function dibujarTrazo(g, pts, color, soloFinal) {
  g.strokeStyle = color; g.lineCap = 'round'; g.lineJoin = 'round';
  const desde = soloFinal ? Math.max(1, pts.length - 1) : 1;
  for (let i = desde; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1, pr] = pts[i];
    g.lineWidth = 3 + 4 * pr;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  }
}
function limpiar(f) { f.puntos = []; f.trazos = 0; f.lienzo.getContext('2d').clearRect(0, 0, f.lienzo.width, f.lienzo.height); }
function recolorear(f) { if (!f.lienzo) return; const g = f.lienzo.getContext('2d'); g.clearRect(0, 0, f.lienzo.width, f.lienzo.height); for (const t of f.puntos) dibujarTrazo(g, t, TINTAS[f.tinta], false); }

async function imagenFirma(f, archivo, quitarFondo) {
  if (archivo.size > 15 * 1048576) return avisar('La imagen es muy pesada (máximo 15 MB).');
  const b = new Uint8Array(await archivo.slice(0, 16).arrayBuffer());
  const esPng = b[0] === 0x89 && b[1] === 0x50, esJpg = b[0] === 0xFF && b[1] === 0xD8;
  if (!esPng && !esJpg) return avisar('Usa una imagen PNG o JPG.');
  let bmp;
  try { bmp = await createImageBitmap(archivo, { imageOrientation: 'from-image' }); } catch { return avisar('No se pudo abrir esa imagen.'); }
  const esc = Math.min(1, 1200 / Math.max(bmp.width, bmp.height));
  const l = h('canvas', { width: Math.round(bmp.width * esc), height: Math.round(bmp.height * esc), class: 'firma-img' });
  const g = l.getContext('2d'); g.drawImage(bmp, 0, 0, l.width, l.height); bmp.close();
  if (quitarFondo) {
    const d = g.getImageData(0, 0, l.width, l.height), px = d.data;
    for (let i = 0; i < px.length; i += 4) {
      const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      px[i + 3] = Math.round(px[i + 3] * Math.max(0, Math.min(1, (225 - lum) / 70)));
    }
    g.putImageData(d, 0, 0);
  }
  f.imagen = l;
}

/** Devuelve un lienzo recortado con la firma actual, o null si no hay firma. */
async function firmaLienzo(f) {
  let fuente;
  if (f.modo === 'dibujar') { if (!f.trazos || !f.lienzo) return null; fuente = f.lienzo; }
  else if (f.modo === 'imagen') { if (!f.imagen) return null; fuente = f.imagen; }
  else {
    const t = (f.nombre || '').trim(); if (!t) return null;
    fuente = h('canvas', { width: 1400, height: 260 });
    const g = fuente.getContext('2d');
    g.font = 'italic 120px "Segoe Script", "Brush Script MT", "Lucida Handwriting", "Apple Chancery", "Snell Roundhand", cursive';
    g.fillStyle = TINTAS[f.tinta]; g.textBaseline = 'middle'; g.fillText(t, 20, 135, 1360);
  }
  return recortar(fuente);
}
function recortar(l) {
  const g = l.getContext('2d'), { width: W, height: H } = l, px = g.getImageData(0, 0, W, H).data;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[(y * W + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  const m = 6; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(W - 1, x1 + m); y1 = Math.min(H - 1, y1 + m);
  const r = h('canvas', { width: x1 - x0 + 1, height: y1 - y0 + 1 });
  r.getContext('2d').drawImage(l, x0, y0, r.width, r.height, 0, 0, r.width, r.height);
  return r;
}

/** Arrastre con puntero (mouse, dedo o pluma) relativo al tamaño del marco. */
export function arrastrable(el, marco, alMover, estado, tirador) {
  let ini = null;
  el.addEventListener('pointerdown', e => {
    e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch { /* puntero ya liberado */ } el.focus({ preventScroll: true });
    ini = { x: e.clientX, y: e.clientY, enTirador: tirador && (e.target === tirador), k: estado() };
  });
  el.addEventListener('pointermove', e => {
    if (!ini) return;
    const r = marco.getBoundingClientRect();
    alMover((e.clientX - ini.x) / r.width, (e.clientY - ini.y) / r.height, ini.enTirador, ini.k);
  });
  const fin = () => { ini = null; };
  el.addEventListener('pointerup', fin); el.addEventListener('pointercancel', fin);
}

/* ---------- Formularios ---------- */
async function panelFormulario(c, p) {
  const a = c.archivos[0];
  const cont = h('section', { class: 'sub', 'aria-live': 'polite' }, h('p', { class: 'mut', text: 'Buscando campos para llenar…' }));
  p.append(cont);
  let res;
  try { res = await pedir('campos', { archivo: a.bytes.slice() }); } catch (e) { cont.replaceChildren(h('div', { class: 'alerta alerta-e' }, ic('aviso'), e.message)); return; }
  if (c.archivos[0] !== a) return;
  const editables = res.campos.filter(x => !x.soloLectura);
  c.campos = [];
  if (!editables.length) {
    cont.replaceChildren(h('div', { class: 'alerta alerta-i' }, ic('aviso'), h('span', {}, 'Este PDF no tiene campos para llenar. Si es un escaneo o una hoja normal, usa ',
      h('a', { href: '#/h/firmar', text: '«Firmar PDF»' }), ' con la opción «Escribir» para poner texto donde quieras.')));
    return;
  }
  const lista = h('div', { class: 'campos-form' });
  for (const x of editables) {
    const etiqueta = nombreBonito(x.nombre);
    let el;
    if (x.tipo === 'casilla') {
      el = h('input', { type: 'checkbox', checked: x.valor });
      lista.append(h('div', { class: 'campo' }, h('label', { class: 'casilla' }, el, etiqueta), h('small', { class: 'det', text: x.nombre })));
    } else {
      if (x.tipo === 'texto') el = x.varias ? h('textarea', { rows: 3, maxlength: x.max ?? 2000 }) : h('input', { type: 'text', maxlength: x.max ?? 500, autocomplete: 'off' });
      else el = h('select', {}, h('option', { value: '', text: '—' }), (x.opciones || []).map(o => h('option', { value: o, text: o })));
      el.value = x.valor || '';
      lista.append(campo(etiqueta, el, x.nombre !== etiqueta ? x.nombre : null, ''));
      lista.lastChild.querySelector('small')?.classList.add('det');
    }
    c.campos.push({ x, el });
  }
  cont.replaceChildren(h('h3', { text: `Campos (${editables.length})` }),
    res.xfa ? h('div', { class: 'alerta alerta-a' }, ic('aviso'), 'Este formulario es de tipo XFA (Adobe). Se guardará como formulario normal: revisa que se vea bien.') : null,
    h('p', { class: 'mut simple', text: 'Llena lo que necesites y pulsa «Guardar».' }),
    nota('El nombre técnico de cada campo aparece abajo de él. Los campos de solo lectura no se muestran.'),
    lista);
}
const nombreBonito = n => {
  const ult = String(n).split('.').pop().replace(/\[\d+\]$/, '').replace(/[_]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim();
  const t = (ult || String(n)).slice(0, 80).toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/* ---------- Escanear ---------- */
const ESQ = () => [[0.04, 0.04], [0.96, 0.04], [0.96, 0.96], [0.04, 0.96]];

function panelEscaner(c, p, app) {
  const lista = h('ol', { class: 'escaneos' });
  c.archivos.forEach((a, k) => {
    a.esq ||= ESQ(); a.giro ||= 0;
    const img = h('img', { alt: `Foto ${k + 1}`, src: (a.url ||= URL.createObjectURL(new Blob([a.bytes]))), draggable: 'false' });
    const poli = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true'); svg.append(poli);
    const marco = h('div', { class: 'recorte' }, img, svg);
    const nombres = ['arriba a la izquierda', 'arriba a la derecha', 'abajo a la derecha', 'abajo a la izquierda'];
    const tiradores = a.esq.map((pt, i) => {
      const b = h('button', { type: 'button', class: 'esquina', 'aria-label': `Esquina ${nombres[i]} de la foto ${k + 1}. Usa las flechas para moverla.` });
      arrastrable(b, marco, (dx, dy, _t, ini) => { a.esq[i] = [Math.max(0, Math.min(1, ini[0] + dx)), Math.max(0, Math.min(1, ini[1] + dy))]; pintar(); }, () => [...a.esq[i]]);
      b.addEventListener('keydown', e => {
        const paso = e.shiftKey ? 0.03 : 0.005;
        const mov = { ArrowLeft: [-paso, 0], ArrowRight: [paso, 0], ArrowUp: [0, -paso], ArrowDown: [0, paso] }[e.key];
        if (!mov) return; e.preventDefault();
        a.esq[i] = [Math.max(0, Math.min(1, a.esq[i][0] + mov[0])), Math.max(0, Math.min(1, a.esq[i][1] + mov[1]))]; pintar();
      });
      marco.append(b); return b;
    });
    function pintar() {
      poli.setAttribute('points', a.esq.map(([x, y]) => `${x * 100},${y * 100}`).join(' '));
      tiradores.forEach((b, i) => { b.style.left = a.esq[i][0] * 100 + '%'; b.style.top = a.esq[i][1] * 100 + '%'; });
    }
    pintar();
    const n = c.archivos.length;
    lista.append(h('li', { class: 'escaneo' }, marco,
      h('div', { class: 'acciones-escaneo' },
        h('span', { class: 'num', text: `Hoja ${k + 1}` + (a.giro ? ` · girada ${a.giro}°` : '') }),
        h('span', { class: 'sep' }),
        h('button', { type: 'button', class: 'icono', 'aria-label': `Subir la hoja ${k + 1}`, disabled: k === 0, onclick: () => app.mover(k, k - 1) }, ic('arriba')),
        h('button', { type: 'button', class: 'icono', 'aria-label': `Bajar la hoja ${k + 1}`, disabled: k === n - 1, onclick: () => app.mover(k, k + 1) }, ic('abajo')),
        h('button', { type: 'button', class: 'icono', 'aria-label': `Girar la hoja ${k + 1}`, onclick: () => { a.giro = (a.giro + 90) % 360; app.pintar(); } }, ic('rotar')),
        h('button', { type: 'button', class: 'icono', 'aria-label': `Recuperar esquinas de la hoja ${k + 1}`, title: 'Recuperar esquinas', onclick: () => { a.esq = ESQ(); pintar(); } }, ic('deshacer')),
        h('button', { type: 'button', class: 'icono', 'aria-label': `Quitar la hoja ${k + 1}`, onclick: () => app.quitar(k) }, ic('borrar')))));
  });
  p.append(h('h2', { text: `Hojas (${c.archivos.length})` }),
    h('p', { class: 'mut', text: 'Arrastra los círculos a las 4 esquinas de cada hoja.' }),
    lista, app.zona(true));
}

/* ---------- OCR: avisar si ya tiene texto ---------- */
async function panelOcr(c, p) {
  const a = c.archivos[0];
  try {
    const v = await vista(); a.doc ||= await v.abrir(a.bytes);
    let n = 0;
    for (let i = 1; i <= Math.min(3, a.paginas); i++) n += (await (await a.doc.getPage(i)).getTextContent()).items.filter(x => x.str && x.str.trim()).length;
    if (c.archivos[0] !== a) return;
    if (n > 20) p.append(h('div', { class: 'alerta alerta-i' }, ic('aviso'), 'Este PDF ya tiene texto que se puede seleccionar. Solo usa el OCR si es un escaneo o una foto.'));
  } catch { /* opcional */ }
}

/* ======================= Opciones ======================= */
export const OPCIONES2 = {
  escanear: () => [
    seg('filtro', 'Estilo', [['documento', 'Documento'], ['gris', 'Gris'], ['color', 'Color']], 'documento'),
    seg('hoja', 'Tamaño de hoja', [['carta', 'Carta'], ['oficio', 'Oficio'], ['a4', 'A4'], ['ajustar', 'Igual a la hoja']], 'carta', 'det'),
    nota('Documento: blanco y negro limpio, quita sombras y sube el contraste (ideal para texto). Gris: conserva sellos y fotos con menos peso. Color: tal cual.'),
    campo('Nombre del archivo', h('input', { type: 'text', name: 'nombre', value: 'escaneo', maxlength: 80, autocomplete: 'off' }), null, 'det')],
  cfdi: () => [
    seg('salida', 'Guardar como', [['separados', 'Un PDF por factura'], ['uno', 'Todas en un PDF']], 'separados'),
    h('label', { class: 'casilla' }, h('input', { type: 'checkbox', name: 'resumen' }), 'Agregar resumen para Excel (CSV)'),
    nota('El PDF incluye emisor, receptor, conceptos, impuestos, importe con letra, sellos, cadena original del timbre y el QR para verificar en el portal del SAT. El resumen CSV trae una fila por factura (UUID, fecha, emisor, receptor, subtotal, impuestos y total) y se abre en Excel o Google Sheets.')],
  ocr: () => [
    seg('salida', 'Resultado', [['pdf', 'PDF con texto'], ['txt', 'Solo el texto (.txt)']], 'pdf'),
    seg('calidad', 'Precisión', [['normal', 'Normal'], ['alta', 'Alta (más lento)']], 'normal', 'det'),
    h('p', { class: 'mut simple', text: 'La primera vez descarga unos 5 MB; después funciona sin internet.' }),
    nota('Normal lee cada página a 200 ppp; alta a 300 ppp. Funciona mejor con escaneos derechos y con buena luz. La primera vez descarga el motor y el idioma español (unos 5 MB) desde este mismo sitio; después queda guardado para usarse sin internet.')],
  ajustar: (a) => [
    seg('meta', 'Que pese menos de', [['0.5', '500 KB'], ['1', '1 MB'], ['2', '2 MB'], ['5', '5 MB']], '2'),
    campo('Otro límite (MB)', h('input', { type: 'number', name: 'otro', min: 0.1, max: 200, step: 0.1, inputmode: 'decimal', placeholder: 'Ej. 3' }), 'Si escribes un número aquí, se usa en lugar del de arriba.', 'det'),
    h('label', { class: 'casilla det' }, h('input', { type: 'checkbox', name: 'gris' }), 'Pasar a escala de grises (pesa menos)'),
    a && h('p', { class: 'mut', text: `Tu PDF pesa ${fmtBytes(a.tam)}.` }),
    nota('Primero intenta sin pérdida. Si no alcanza, prueba de 150 ppp hacia abajo hasta 50 ppp. Por debajo de 100 ppp el texto pequeño puede verse borroso.')],
  firmar: () => [
    seg('donde', 'Poner la firma en', [['esta', 'Solo esta página'], ['todas', 'Todas las páginas']], 'esta'),
    nota('«Todas las páginas» pone la firma en el mismo lugar de cada hoja, útil para rubricar contratos.')],
  formulario: () => [
    h('label', { class: 'casilla det' }, h('input', { type: 'checkbox', name: 'aplanar' }), 'Aplanar (que ya no se pueda editar)'),
    nota('Aplanar convierte lo que escribiste en parte de la página: nadie podrá cambiarlo, pero tú tampoco.')],
  proteger: () => {
    const clave = h('input', { type: 'password', name: 'clave', minlength: 6, maxlength: 64, autocomplete: 'new-password', spellcheck: 'false' });
    const otra = h('input', { type: 'password', name: 'clave2', minlength: 6, maxlength: 64, autocomplete: 'new-password', spellcheck: 'false' });
    const fuerza = h('small', { class: 'fuerza', 'aria-live': 'polite' });
    clave.addEventListener('input', () => { const n = clave.value.length; fuerza.textContent = !n ? '' : n < 6 ? 'Muy corta: usa al menos 6.' : n < 10 ? 'Aceptable. Con 10 o más es más segura.' : 'Buena longitud.'; });
    const ver = h('input', { type: 'checkbox' });
    ver.addEventListener('change', () => { clave.type = otra.type = ver.checked ? 'text' : 'password'; });
    return [campo('Contraseña', clave), fuerza, campo('Repite la contraseña', otra),
      h('label', { class: 'casilla' }, ver, 'Mostrar contraseña'),
      h('fieldset', { class: 'campo det' }, h('legend', { text: 'Qué se permite al abrirlo' }),
        h('label', { class: 'casilla' }, h('input', { type: 'checkbox', name: 'imprimir', checked: true }), 'Imprimir'),
        h('label', { class: 'casilla' }, h('input', { type: 'checkbox', name: 'copiar', checked: true }), 'Copiar texto'),
        h('label', { class: 'casilla' }, h('input', { type: 'checkbox', name: 'editar' }), 'Modificar y comentar')),
      h('p', { class: 'mut simple', text: 'Guárdala bien: si la olvidas no hay forma de abrir el PDF.' }),
      nota('Cifrado AES-256 (PDF 2.0, R6). Lo abren Adobe Acrobat, Chrome, Edge, Firefox y la mayoría de los lectores actuales. Las restricciones de imprimir o copiar las respetan casi todos los programas, pero no son una barrera fuerte; la contraseña de apertura sí lo es. La contraseña no se guarda en ningún lado.')];
  },
};

/* ======================= Tareas ======================= */
async function rasterizar(a, ppp, q, gris, av, etiqueta) {
  const v = await vista(), doc = a.doc ||= await v.abrir(a.bytes);
  const paginas = [];
  for (let n = 1; n <= a.paginas; n++) {
    av(n - 1, a.paginas, `${etiqueta}: página ${n} de ${a.paginas}…`);
    const { lienzo, anchoPt, altoPt } = await v.dibujar(doc, n, ppp / 72);
    let l = lienzo;
    if (gris) { l = h('canvas', { width: lienzo.width, height: lienzo.height }); const g = l.getContext('2d'); g.filter = 'grayscale(1)'; g.drawImage(lienzo, 0, 0); lienzo.width = lienzo.height = 0; }
    paginas.push({ bytes: await v.aBytes(l, 'image/jpeg', q), anchoPt, altoPt });
    l.width = l.height = 0;
    await tick();
  }
  return pedir('desdeImagenes', { paginas }, paginas.map(p => p.bytes.buffer));
}

export const TAREAS2 = {
  async ajustar(c, f, av) {
    const a = c.archivos[0], b = base(a.nombre);
    const otro = parseFloat(valor(f, 'otro'));
    const metaMb = otro > 0 ? otro : +valor(f, 'meta');
    if (!(metaMb >= 0.05)) throw new Error('Escribe un límite válido, por ejemplo 2.');
    const meta = Math.floor(metaMb * 1048576), gris = !!valor(f, 'gris');
    const salida = bytes => ({ archivos: [{ nombre: `${b}-${String(metaMb).replace('.', '_')}MB.pdf`, bytes }], antes: a.tam });
    if (a.tam <= meta && !gris) return { archivos: [{ nombre: `${b}.pdf`, bytes: a.bytes }], antes: a.tam, aviso: `Tu PDF ya pesa ${fmtBytes(a.tam)}, menos que el límite. Te damos el original sin cambios.` };
    av(0, 1, 'Probando sin perder calidad…');
    if (!gris) { const l = await pedir('comprimirLigero', { archivo: a.bytes.slice() }); if (l.length <= meta) return salida(l); }
    const pasos = [[150, 0.75], [130, 0.65], [110, 0.55], [96, 0.5], [85, 0.42], [72, 0.38], [60, 0.32], [50, 0.28]];
    let mejor = null, ultimo = null;
    for (let i = 0; i < pasos.length; i++) {
      const [ppp, q] = pasos[i];
      // Estima con el último intento para saltar pasos que seguro no alcanzan.
      if (ultimo && i < pasos.length - 1) {
        const est = ultimo.tam * (ppp / ultimo.ppp) ** 2 * (q / ultimo.q);
        if (est > meta * 1.6) continue;
      }
      const bytes = await rasterizar(a, ppp, q, gris, av, `Intento a ${ppp} ppp`);
      ultimo = { tam: bytes.length, ppp, q };
      if (!mejor || bytes.length < mejor.bytes.length) mejor = { bytes, ppp };
      if (bytes.length <= meta) {
        const r = salida(bytes);
        r.aviso = `Quedó en ${fmtBytes(bytes.length)} (páginas a ${ppp} ppp${gris ? ', en grises' : ''}). El texto ya no se puede seleccionar.`;
        return r;
      }
    }
    const r = salida(mejor.bytes);
    r.aviso = `No se pudo bajar de ${fmtBytes(mejor.bytes.length)} sin que se vuelva ilegible. Prueba dividir el PDF en partes o activar «escala de grises».`;
    return r;
  },

  async firmar(c, f) {
    const a = c.archivos[0];
    const l = await firmaLienzo(c.firma || {});
    if (!l) throw new Error('Primero dibuja, elige o escribe tu firma.');
    const png = await (await vista()).aBytes(l, 'image/png');
    const paginas = valor(f, 'donde') === 'todas' ? Array.from({ length: a.paginas }, (_, i) => i) : [c.pagFirma ?? a.paginas - 1];
    const bytes = await pedir('firmar', { archivo: a.bytes.slice(), png, paginas, caja: { ...c.caja } }, [png.buffer]);
    return { archivos: [{ nombre: `${base(a.nombre)}-firmado.pdf`, bytes }] };
  },

  async formulario(c, f) {
    const a = c.archivos[0];
    if (!c.campos || !c.campos.length) throw new Error('Este PDF no tiene campos para llenar.');
    const valores = {};
    for (const { x, el } of c.campos) valores[x.nombre] = x.tipo === 'casilla' ? el.checked : el.value;
    const bytes = await pedir('llenar', { archivo: a.bytes.slice(), valores, aplanar: !!valor(f, 'aplanar') });
    return { archivos: [{ nombre: `${base(a.nombre)}-lleno.pdf`, bytes }] };
  },

  async proteger(c, f) {
    const a = c.archivos[0];
    const c1 = f.querySelector('[name=clave]'), c2 = f.querySelector('[name=clave2]');
    const clave = c1.value;
    if (clave.length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres.');
    if (clave !== c2.value) throw new Error('Las dos contraseñas no son iguales.');
    const bytes = await pedir('proteger', { archivo: a.bytes.slice(), clave, permisos: { imprimir: valor(f, 'imprimir') !== false, copiar: valor(f, 'copiar') !== false, editar: !!valor(f, 'editar') } });
    c1.value = c2.value = '';
    return { archivos: [{ nombre: `${base(a.nombre)}-protegido.pdf`, bytes }], sinSeguir: true,
      aviso: 'Listo. Pruébalo: ábrelo y escribe la contraseña. Recuerda que no se puede recuperar si la olvidas.' };
  },

  async escanear(c, f, av) {
    const filtro = valor(f, 'filtro') || 'documento', v = await vista();
    const imgs = [];
    for (let k = 0; k < c.archivos.length; k++) {
      const a = c.archivos[k];
      av(k, c.archivos.length, `Enderezando hoja ${k + 1} de ${c.archivos.length}…`);
      let bmp;
      try { bmp = await createImageBitmap(new Blob([a.bytes]), { imageOrientation: 'from-image' }); } catch { throw new Error(`No se pudo abrir la imagen «${a.nombre}».`); }
      const esc = Math.min(1, 3000 / Math.max(bmp.width, bmp.height));
      const w = Math.round(bmp.width * esc), hh = Math.round(bmp.height * esc);
      const l = h('canvas', { width: w, height: hh }), g = l.getContext('2d', { willReadFrequently: true });
      g.drawImage(bmp, 0, 0, w, hh); bmp.close();
      const datos = g.getImageData(0, 0, w, hh).data.buffer;
      l.width = l.height = 0;
      const esq = (a.esq || ESQ()).map(([x, y]) => [x * w, y * hh]);
      const proporcion = { carta: 792 / 612, oficio: 936 / 612, a4: 841.89 / 595.28 }[valor(f, 'hoja') || 'carta'];
      const r = await pedir('enderezar', { datos, ancho: w, alto: hh, esquinas: esq, filtro, proporcion }, [datos]);
      let sal = h('canvas', { width: r.ancho, height: r.alto });
      sal.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.datos), r.ancho, r.alto), 0, 0);
      if (a.giro) {
        const gi = h('canvas', { width: a.giro % 180 ? r.alto : r.ancho, height: a.giro % 180 ? r.ancho : r.alto }), gg = gi.getContext('2d');
        gg.translate(gi.width / 2, gi.height / 2); gg.rotate(a.giro * Math.PI / 180); gg.drawImage(sal, -r.ancho / 2, -r.alto / 2);
        sal.width = sal.height = 0; sal = gi;
      }
      imgs.push({ tipo: 'jpg', bytes: await v.aBytes(sal, 'image/jpeg', filtro === 'documento' ? 0.8 : 0.85), ancho: sal.width, alto: sal.height });
      sal.width = sal.height = 0;
      await tick();
    }
    const bytes = await pedir('imagenes', { imagenes: imgs, hoja: valor(f, 'hoja') || 'carta', orientacion: 'auto', margenMm: 0 }, imgs.map(i => i.bytes.buffer), (x, n) => av(x, n, `Armando hoja ${x} de ${n}…`));
    return { archivos: [{ nombre: base((valor(f, 'nombre') || '').trim() || 'escaneo') + '.pdf', bytes }], antes: c.archivos.reduce((s, a) => s + a.tam, 0) };
  },

  async ocr(c, f, av) {
    const a = c.archivos[0], b = base(a.nombre), v = await vista();
    const doc = a.doc ||= await v.abrir(a.bytes);
    const ocr = await import('./ocr.js');
    av(0, 100, 'Preparando el reconocedor de texto…');
    try {
      await ocr.iniciar(m => { if (m && typeof m.progress === 'number' && /load|init/i.test(m.status || '')) av(Math.round(m.progress * 100), 100, 'Preparando el reconocedor de texto (solo tarda la primera vez)…'); });
    } catch { await ocr.terminar(); throw new Error('No se pudo cargar el reconocedor de texto. Revisa tu conexión la primera vez y que tu navegador esté actualizado.'); }
    const ppp = valor(f, 'calidad') === 'alta' ? 300 : 200;
    const paginas = []; let todo = '', nPal = 0;
    try {
      for (let n = 1; n <= a.paginas; n++) {
        av(n - 1, a.paginas, `Leyendo página ${n} de ${a.paginas}…`);
        const { lienzo } = await v.dibujar(doc, n, ppp / 72);
        const r = await ocr.reconocer(lienzo);
        paginas.push({ n: n - 1, ancho: lienzo.width, alto: lienzo.height, palabras: r.palabras });
        nPal += r.palabras.length;
        todo += (a.paginas > 1 ? `--- Página ${n} ---\n` : '') + r.texto.trim() + '\n\n';
        lienzo.width = lienzo.height = 0;
      }
    } finally { await ocr.terminar(); }
    const aviso = nPal ? null : 'No se encontró texto. Revisa que la imagen esté derecha y se lea bien.';
    if (valor(f, 'salida') === 'txt') return { archivos: [{ nombre: `${b}.txt`, bytes: new TextEncoder().encode(todo.trim() + '\n') }], aviso };
    const bytes = await pedir('capaTexto', { archivo: a.bytes.slice(), paginas }, [], (x, n) => av(x, n, `Agregando texto a la página ${x} de ${n}…`));
    return { archivos: [{ nombre: `${b}-con-texto.pdf`, bytes }], aviso: aviso || `Se reconocieron ${plural(nPal, 'palabra', 'palabras')}. Revisa nombres y cifras: el OCR puede equivocarse.` };
  },

  async cfdi(c, f, av) {
    const facturas = c.archivos.map(a => a.cfdi).filter(Boolean);
    if (!facturas.length) throw new Error('Agrega al menos un XML de factura.');
    const vistos = new Map();
    for (const x of facturas) { const n = vistos.get(x.archivoSalida) || 0; vistos.set(x.archivoSalida, n + 1); if (n) x.archivoSalida = x.archivoSalida.replace(/\.pdf$/, `-${n + 1}.pdf`); }
    const res = await pedir('cfdi', { facturas, unirTodas: valor(f, 'salida') === 'uno' }, [], (x, n) => av(x, n, `Creando PDF ${x} de ${n}…`));
    if (valor(f, 'resumen')) res.push({ nombre: 'resumen-facturas.csv', bytes: resumenCsv(facturas) });
    return { archivos: res, zip: 'facturas.zip', aviso: facturas.length > 1 ? `Se convirtieron ${plural(facturas.length, 'factura', 'facturas')}.` : null };
  },
};
