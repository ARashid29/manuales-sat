// Herramientas de la fase 3: quitar contraseña, comparar dos PDF y tachar datos de forma definitiva.
// Misma regla que el resto: DOM con textContent, nada sale del dispositivo.
import { h, ic, plural, base, avisar, tick, pedir, vista, seg, campo, nota, valor } from './comun.js';
import { arrastrable } from './fase2.js';

export const HERR3 = [
  { id: 'comparar', nuevo: true, grupo: 'revisar', nombre: 'Comparar dos PDF', icono: 'comparar', desc: 'Encuentra qué cambió entre dos versiones de un documento.', acepta: 'pdf', multiple: true, min: 2, max: 2, panel: 'lista', accion: 'Comparar',
    detalle: 'Marca en rojo las zonas que cambiaron y lista, página por página, el texto que se quitó o se agregó.' },
  { id: 'desproteger', nuevo: true, grupo: 'privacidad', nombre: 'Quitar contraseña', icono: 'candado-abierto', desc: 'Quita la contraseña o las restricciones de un PDF tuyo.', acepta: 'pdf', multiple: false, min: 1, panel: 'uno', accion: 'Quitar contraseña', cifrados: true,
    detalle: 'Necesitas saber la contraseña. Si el PDF solo impide imprimir o copiar, eso se quita sin contraseña. Úsalo solo con documentos tuyos o que tengas permiso de modificar.' },
  { id: 'tachar', nuevo: true, grupo: 'privacidad', nombre: 'Tachar datos', icono: 'tachar', desc: 'Oculta para siempre datos como RFC, CURP, cuentas o teléfonos.', acepta: 'pdf', multiple: false, min: 1, panel: 'uno', accion: 'Guardar tachado',
    detalle: 'No es un rectángulo negro encima: la hoja tachada se vuelve imagen y el dato desaparece del archivo, así que nadie puede copiarlo ni recuperarlo.' },
];

/* ======================= Quitar contraseña ======================= */
async function panelDesproteger(c, p) {
  const a = c.archivos[0];
  const cont = h('section', { class: 'sub', 'aria-live': 'polite' }, h('p', { class: 'mut', text: 'Revisando la protección…' }));
  p.append(cont);
  let info;
  try { info = await pedir('infoCifrado', { archivo: a.bytes.slice() }); } catch (e) { cont.replaceChildren(h('div', { class: 'alerta alerta-e' }, ic('aviso'), e.message)); return; }
  if (c.archivos[0] !== a) return;
  a.infoCif = info;
  if (!info.cifrado) { cont.replaceChildren(h('div', { class: 'alerta alerta-i' }, ic('aviso'), 'Este PDF no tiene contraseña ni restricciones: ya puedes usarlo en cualquier herramienta.')); return; }
  const no = [!info.permisos.imprimir && 'imprimir', !info.permisos.copiar && 'copiar texto', !info.permisos.editar && 'modificar'].filter(Boolean);
  cont.replaceChildren(
    h('div', { class: 'alerta alerta-i' }, ic('candado'), info.necesitaClave
      ? 'Este PDF pide contraseña para abrirse. Escríbela en «Ajustes».'
      : `Este PDF abre sin contraseña, pero tiene restricciones${no.length ? ` (no deja ${no.join(', ')})` : ''}. Se pueden quitar directo.`),
    h('p', { class: 'mut det', text: `Cifrado: ${info.metodo}.` }));
  const campoClave = c.el.opciones.querySelector('.campo-clave');
  if (campoClave) campoClave.hidden = !info.necesitaClave;
}

/* ======================= Tachar ======================= */
const PATRONES = [
  ['rfc', 'RFC y CURP', [/\b[A-ZÑ&]{3,4}\d{6}[A-Z\d]{3}\b/g, /\b[A-Z][AEIOUX][A-Z]{2}\d{6}[HM][A-Z]{5}[A-Z\d]\d\b/g]],
  ['correo', 'Correos', [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g]],
  ['telefono', 'Teléfonos', [/(?:\+?52[\s.-]?)?\(?\d{2,3}\)?[\s.-]?\d{3,4}[\s.-]?\d{4}\b/g]],
  ['cuenta', 'Cuentas, tarjetas y CLABE', [/\b\d(?:[ -]?\d){15,17}\b/g]],
];
const norm = s => s.split('').map(ch => (ch.normalize('NFD')[0] || ch).toLowerCase()).join('');

/** Rectángulo (fracciones de la página visible) de los caracteres i0..i1 de un elemento de texto de PDF.js. */
// Mide el ancho real de un trozo de texto con una fuente parecida, para ubicar las letras dentro del renglón.
const medidor = document.createElement('canvas').getContext('2d');
function fraccion(str, i, familia) {
  if (i <= 0) return 0; if (i >= str.length) return 1;
  medidor.font = `100px ${familia || 'sans-serif'}`;
  const total = medidor.measureText(str).width;
  return total ? medidor.measureText(str.slice(0, i)).width / total : i / str.length;
}
function cajaTexto(it, i0, i1, vp, familia) {
  const [a, b, c2, d, e, f] = it.transform, L = it.str.length || 1;
  const lu = Math.hypot(a, b) || 1, ux = a / lu, uy = b / lu;
  const fh = Math.hypot(c2, d) || lu, vx = c2 / fh, vy = d / fh;
  const w = it.width || lu * L * 0.5;
  const s0 = w * fraccion(it.str, i0, familia), s1 = w * fraccion(it.str, i1, familia), t0 = -0.28 * fh, t1 = 0.98 * fh;
  const pts = [[s0, t0], [s1, t0], [s1, t1], [s0, t1]].map(([s, t]) => vp.convertToViewportPoint(e + ux * s + vx * t, f + uy * s + vy * t));
  const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]), pad = 1.5;
  const x = Math.max(0, Math.min(...xs) - pad), y = Math.max(0, Math.min(...ys) - pad);
  return { x: x / vp.width, y: y / vp.height, w: Math.min(vp.width - x, Math.max(...xs) - Math.min(...xs) + 2 * pad) / vp.width, h: Math.min(vp.height - y, Math.max(...ys) - Math.min(...ys) + 2 * pad) / vp.height };
}

function panelTachar(c, p) {
  const a = c.archivos[0];
  if (!c.tachas || c.tachasDe !== a) { c.tachas = new Map(); c.tachasDe = a; c.pagTachar = 0; }
  const lista = n => (c.tachas.has(n) ? c.tachas : c.tachas.set(n, [])).get(n);

  // 1. Buscar
  const buscarInp = h('input', { type: 'search', maxlength: 100, autocomplete: 'off', placeholder: 'Ej. un nombre o un número' });
  const casillas = PATRONES.map(([id, etiqueta]) => h('label', { class: 'casilla' }, h('input', { type: 'checkbox', value: id }), etiqueta));
  const msg = h('p', { class: 'mut', 'aria-live': 'polite' });
  const btnBuscar = h('button', { type: 'button', class: 'btn btn-s' }, ic('buscar', 'ic-sm'), 'Buscar y tachar');
  buscarInp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); buscar(); } });
  btnBuscar.addEventListener('click', buscar);

  async function buscar() {
    const q = norm(buscarInp.value.trim());
    const pats = PATRONES.filter((_, k) => casillas[k].querySelector('input').checked).flatMap(x => x[2]);
    if (!q && !pats.length) return avisar('Escribe qué buscar o marca un tipo de dato.');
    btnBuscar.disabled = true; msg.textContent = 'Buscando…';
    let total = 0; const pags = new Set();
    try {
      const v = await vista(), doc = a.doc ||= await v.abrir(a.bytes);
      for (let n = 1; n <= a.paginas; n++) {
        const pag = await doc.getPage(n), vp = pag.getViewport({ scale: 1 }), tc = await pag.getTextContent();
        for (const it of tc.items) {
          if (!it.str || !it.str.trim()) continue;
          const rangos = [];
          if (q) { const s = norm(it.str); for (let i = s.indexOf(q); i >= 0; i = s.indexOf(q, i + q.length)) rangos.push([i, i + q.length]); }
          for (const re of pats) for (const m of it.str.matchAll(re)) rangos.push([m.index, m.index + m[0].length]);
          for (const [i0, i1] of rangos) {
            const k = cajaTexto(it, i0, i1, vp, tc.styles?.[it.fontName]?.fontFamily), l = lista(n - 1);
            if (l.some(o => Math.abs(o.x - k.x) < 0.003 && Math.abs(o.y - k.y) < 0.003 && Math.abs(o.w - k.w) < 0.005)) continue;
            l.push(k); total++; pags.add(n);
          }
        }
        pag.cleanup();
        if (n % 5 === 0) await tick();
      }
      msg.textContent = total ? `Se marcaron ${plural(total, 'coincidencia', 'coincidencias')} en ${plural(pags.size, 'página', 'páginas')}. Revísalas abajo antes de guardar.`
        : 'No se encontró. Si el PDF es un escaneo (foto), primero usa «Reconocer texto (OCR)» o dibuja el recuadro a mano.';
      if (pags.size && !c.tachas.get(c.pagTachar)?.length) c.pagTachar = Math.min(...pags) - 1;
      irA(c.pagTachar);
    } catch (e) { msg.textContent = e.message; }
    btnBuscar.disabled = false;
  }

  // 2. Revisar y marcar a mano
  const marco = h('div', { class: 'colocar marco-tachar', title: 'Arrastra sobre la hoja para dibujar un recuadro' });
  const capa = h('div', { class: 'capa-tachas' });
  const navTxt = h('span', { class: 'nav-txt', 'aria-live': 'polite' });
  const resumen = h('p', { class: 'mut resumen-tachas', 'aria-live': 'polite' });
  const btnAnt = h('button', { type: 'button', class: 'icono', 'aria-label': 'Página anterior', onclick: () => irA(c.pagTachar - 1) }, ic('izq'));
  const btnSig = h('button', { type: 'button', class: 'icono', 'aria-label': 'Página siguiente', onclick: () => irA(c.pagTachar + 1) }, ic('der'));

  function pintarCajas(enfocar = -1) {
    const l = lista(c.pagTachar);
    capa.replaceChildren(...l.map((k, i) => {
      const tirador = h('span', { class: 'tirador', 'aria-hidden': 'true' });
      const b = h('div', { class: 'caja-tacha', tabindex: '0', role: 'button', 'aria-label': `Tachado ${i + 1}: flechas para mover, Mayús y flechas para cambiar el tamaño, Supr para quitarlo` }, tirador);
      const poner = () => Object.assign(b.style, { left: k.x * 100 + '%', top: k.y * 100 + '%', width: k.w * 100 + '%', height: k.h * 100 + '%' });
      const limitar = () => { k.w = Math.max(0.01, Math.min(1, k.w)); k.h = Math.max(0.006, Math.min(1, k.h)); k.x = Math.max(0, Math.min(1 - k.w, k.x)); k.y = Math.max(0, Math.min(1 - k.h, k.y)); poner(); };
      poner();
      arrastrable(b, marco, (dx, dy, enTirador, ini) => {
        if (enTirador) { k.w = ini.w + dx; k.h = ini.h + dy; } else { k.x = ini.x + dx; k.y = ini.y + dy; }
        limitar();
      }, () => ({ ...k }), tirador);
      b.addEventListener('keydown', e => {
        const paso = 0.01, mov = { ArrowLeft: [-paso, 0], ArrowRight: [paso, 0], ArrowUp: [0, -paso], ArrowDown: [0, paso] }[e.key];
        if (mov) { e.preventDefault(); if (e.shiftKey) { k.w += mov[0]; k.h += mov[1]; } else { k.x += mov[0]; k.y += mov[1]; } limitar(); }
        else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); l.splice(i, 1); pintarCajas(Math.min(i, l.length - 1)); }
      });
      b.addEventListener('pointerdown', e => e.stopPropagation());
      return b;
    }));
    if (enfocar >= 0) capa.children[enfocar]?.focus();
    const tot = [...c.tachas.values()].reduce((s, x) => s + x.length, 0), pg = [...c.tachas.values()].filter(x => x.length).length;
    resumen.textContent = tot ? `${plural(tot, 'dato tachado', 'datos tachados')} en ${plural(pg, 'página', 'páginas')}. En esta: ${l.length}.` : 'Todavía no hay nada tachado.';
  }

  // Dibujar un recuadro nuevo arrastrando sobre la hoja
  let nuevo = null;
  const fr = e => { const r = marco.getBoundingClientRect(); return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))]; };
  marco.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.pointerType === 'touch') return;   // con el dedo se desplaza la pantalla; se usa «Agregar recuadro»
    e.preventDefault(); try { marco.setPointerCapture(e.pointerId); } catch { /* sin captura */ }
    const [x, y] = fr(e); nuevo = { x0: x, y0: y, el: h('div', { class: 'caja-tacha dibujando' }) }; capa.append(nuevo.el);
  });
  marco.addEventListener('pointermove', e => {
    if (!nuevo) return;
    const [x, y] = fr(e), k = { x: Math.min(x, nuevo.x0), y: Math.min(y, nuevo.y0), w: Math.abs(x - nuevo.x0), h: Math.abs(y - nuevo.y0) };
    nuevo.k = k; Object.assign(nuevo.el.style, { left: k.x * 100 + '%', top: k.y * 100 + '%', width: k.w * 100 + '%', height: k.h * 100 + '%' });
  });
  const terminar = () => {
    if (!nuevo) return;
    const k = nuevo.k; nuevo = null;
    if (k && k.w > 0.01 && k.h > 0.005) { const l = lista(c.pagTachar); l.push(k); pintarCajas(l.length - 1); } else pintarCajas();
  };
  marco.addEventListener('pointerup', terminar); marco.addEventListener('pointercancel', terminar);

  async function irA(n) {
    if (n < 0 || n >= a.paginas) return;
    c.pagTachar = n;
    navTxt.textContent = `Página ${n + 1} de ${a.paginas}`;
    btnAnt.disabled = n === 0; btnSig.disabled = n === a.paginas - 1;
    try {
      const v = await vista(); a.doc ||= await v.abrir(a.bytes);
      const l = await v.miniatura(a.doc, n + 1, Math.min(900, Math.max(320, marco.clientWidth || 600)));
      if (c.pagTachar !== n) return;
      marco.replaceChildren(l, capa);
      pintarCajas();
    } catch (e) { avisar(e.message); }
  }

  p.append(
    h('section', { class: 'sub' }, h('h3', { text: '1. Busca lo que quieres tachar' }),
      campo('Palabra, nombre o número', buscarInp, 'No distingue mayúsculas ni acentos.'),
      h('fieldset', { class: 'campo' }, h('legend', { text: 'También buscar' }), h('div', { class: 'casillas-tachar' }, casillas)),
      h('div', { class: 'acciones' }, btnBuscar), msg),
    h('section', { class: 'sub' }, h('h3', { text: '2. Revisa y marca a mano' }),
      h('p', { class: 'mut', text: 'Con el mouse, arrastra sobre la hoja para dibujar un recuadro. En el celular, toca «Agregar recuadro» y muévelo con el dedo; la esquina cambia su tamaño.' }),
      h('div', { class: 'nav-pag' }, btnAnt, navTxt, btnSig, h('span', { class: 'sep' }),
        h('button', { type: 'button', class: 'btn btn-t', onclick: () => { const l = lista(c.pagTachar); l.push({ x: 0.35, y: 0.45, w: 0.3, h: 0.04 }); pintarCajas(l.length - 1); } }, ic('mas', 'ic-sm'), 'Agregar recuadro'),
        h('button', { type: 'button', class: 'btn btn-t', onclick: () => { lista(c.pagTachar).length = 0; pintarCajas(); } }, ic('borrar', 'ic-sm'), 'Quitar los de esta página')),
      marco, resumen,
      h('p', { class: 'atajos det' }, 'Atajos sobre un recuadro: ', h('kbd', { text: '← ↑ → ↓' }), ' mover · ', h('kbd', { text: 'Mayús' }), ' + flechas tamaño · ', h('kbd', { text: 'Supr' }), ' quitar')));
  irA(Math.min(c.pagTachar, a.paginas - 1));
}

export const PANELES3 = { desproteger: panelDesproteger, tachar: panelTachar };

/* ======================= Opciones ======================= */
export const OPCIONES3 = {
  desproteger: (a) => {
    const clave = h('input', { type: 'password', name: 'clave', maxlength: 127, autocomplete: 'off', spellcheck: 'false' });
    const ver = h('input', { type: 'checkbox' });
    ver.addEventListener('change', () => { clave.type = ver.checked ? 'text' : 'password'; });
    return [h('div', { class: 'campo-clave', hidden: !!(a && a.infoCif && !a.infoCif.necesitaClave) }, campo('Contraseña del PDF', clave, 'Respeta mayúsculas, minúsculas y acentos.'), h('label', { class: 'casilla' }, ver, 'Mostrar contraseña')),
      nota('Lee el cifrado estándar de PDF: RC4 de 40 y 128 bits, AES de 128 y de 256 bits. Funciona con la contraseña de apertura o con la del propietario. El resultado es el mismo documento, sin cifrado ni restricciones. La contraseña no se guarda.')];
  },
  comparar: () => [
    h('p', { class: 'mut', text: 'El archivo 1 es la versión anterior y el 2 la nueva. Usa las flechas para cambiarlos de lugar.' }),
    seg('sensibilidad', 'Sensibilidad', [['normal', 'Normal'], ['alta', 'Alta']], 'normal', 'det'),
    nota('Cada página se dibuja a unos 100 ppp y se compara por bloques de 8 × 8 píxeles; «Alta» también detecta cambios muy pequeños (un punto o una coma), pero puede marcar diferencias de dibujo que no importan. El texto se compara palabra por palabra.')],
  tachar: () => [
    seg('calidad', 'Calidad de las hojas tachadas', [['150', 'Ligera'], ['200', 'Normal'], ['300', 'Alta']], '200', 'det'),
    h('p', { class: 'mut simple', text: 'Las hojas tachadas se guardan como imagen: el texto de esas hojas ya no se podrá copiar.' }),
    nota('Las hojas con tachados se vuelven a dibujar como imagen con los recuadros en negro, así que el dato no queda escondido debajo: deja de existir. Las demás hojas se copian tal cual, sin imágenes que no usen. También se quitan marcadores, adjuntos y metadatos del documento. Si necesitas buscar texto después, usa «Reconocer texto (OCR)».')],
};

/* ======================= Comparar ======================= */
async function palabras(doc, n) {
  const pag = await doc.getPage(n), tc = await pag.getTextContent();
  pag.cleanup();
  return tc.items.map(i => i.str || '').join(' ').normalize('NFC').split(/\s+/).filter(Boolean);
}

/** Diferencia palabra por palabra (LCS) agrupada en frases quitadas y agregadas. */
function difTexto(A, B) {
  let ini = 0; while (ini < A.length && ini < B.length && A[ini] === B[ini]) ini++;
  let fa = A.length, fb = B.length; while (fa > ini && fb > ini && A[fa - 1] === B[fb - 1]) { fa--; fb--; }
  const a = A.slice(ini, fa), b = B.slice(ini, fb), quitado = [], agregado = [];
  const frase = (lista, ws) => { if (ws.length) lista.push(ws.join(' ').slice(0, 160) + (ws.join(' ').length > 160 ? '…' : '')); };
  if (a.length * b.length > 4e6) { frase(quitado, a); frase(agregado, b); }
  else {
    const n = a.length, m = b.length, L = new Uint16Array((n + 1) * (m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i * (m + 1) + j] = a[i] === b[j] ? L[(i + 1) * (m + 1) + j + 1] + 1 : Math.max(L[(i + 1) * (m + 1) + j], L[i * (m + 1) + j + 1]);
    let i = 0, j = 0, q = [], g = [];
    const vaciar = () => { frase(quitado, q); frase(agregado, g); q = []; g = []; };
    while (i < n || j < m) {
      if (i < n && j < m && a[i] === b[j]) { vaciar(); i++; j++; }
      else if (j < m && (i === n || L[i * (m + 1) + j + 1] >= L[(i + 1) * (m + 1) + j])) g.push(b[j++]);
      else q.push(a[i++]);
    }
    vaciar();
  }
  const MAX = 25, mas = Math.max(0, quitado.length - MAX) + Math.max(0, agregado.length - MAX);
  return { quitado: quitado.slice(0, MAX), agregado: agregado.slice(0, MAX), mas };
}

/** Compara dos lienzos por bloques; devuelve las zonas distintas y una imagen de la versión nueva con ellas en rojo. */
function difVisual(la, lb, alta) {
  const W = la.width, H = la.height;
  const cb = h('canvas', { width: W, height: H }), gb = cb.getContext('2d', { willReadFrequently: true });
  gb.fillStyle = '#fff'; gb.fillRect(0, 0, W, H); gb.drawImage(lb, 0, 0, W, H);
  const da = la.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data, db = gb.getImageData(0, 0, W, H).data;
  const B = 8, gw = Math.ceil(W / B), gh = Math.ceil(H / B), marca = new Uint8Array(gw * gh), umbral = alta ? 40 : 90, minimo = alta ? 1 : 4;
  for (let by = 0; by < gh; by++) for (let bx = 0; bx < gw; bx++) {
    let n = 0;
    for (let y = by * B; y < Math.min(H, by * B + B) && n < minimo; y++) for (let x = bx * B; x < Math.min(W, bx * B + B); x++) {
      const i = (y * W + x) * 4;
      if (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) > umbral && ++n >= minimo) break;
    }
    if (n >= minimo) marca[by * gw + bx] = 1;
  }
  // Zonas: bloques marcados que se tocan (con un bloque de holgura) forman una sola zona.
  const visto = new Uint8Array(gw * gh), cajas = [];
  for (let s = 0; s < marca.length && cajas.length < 300; s++) {
    if (!marca[s] || visto[s]) continue;
    let x0 = gw, y0 = gh, x1 = 0, y1 = 0; const pila = [s]; visto[s] = 1;
    while (pila.length) {
      const k = pila.pop(), x = k % gw, y = (k - x) / gw;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
        const nk = ny * gw + nx; if (marca[nk] && !visto[nk]) { visto[nk] = 1; pila.push(nk); }
      }
    }
    cajas.push([x0 * B - 4, y0 * B - 4, (x1 - x0 + 1) * B + 8, (y1 - y0 + 1) * B + 8]);
  }
  gb.fillStyle = 'rgb(255 255 255 / .45)'; gb.fillRect(0, 0, W, H);
  for (const [x, y, w, hh] of cajas) {
    gb.fillStyle = 'rgb(180 35 24 / .16)'; gb.fillRect(x, y, w, hh);
    gb.strokeStyle = '#B42318'; gb.lineWidth = 3; gb.strokeRect(x, y, w, hh);
  }
  return { cajas, lienzo: cb };
}

/* ======================= Tareas ======================= */
export const TAREAS3 = {
  async desproteger(c, f) {
    const a = c.archivos[0];
    if (a.infoCif && !a.infoCif.cifrado) throw new Error('Este PDF no tiene contraseña ni restricciones.');
    const campoClave = f.querySelector('[name=clave]');
    const necesita = !a.infoCif || a.infoCif.necesitaClave;
    const clave = necesita ? campoClave.value : '';
    if (necesita && !clave) throw new Error('Escribe la contraseña del PDF.');
    const bytes = await pedir('desproteger', { archivo: a.bytes.slice(), clave });
    campoClave.value = '';
    return { archivos: [{ nombre: `${base(a.nombre)}-desbloqueado.pdf`, bytes }],
      aviso: 'Listo: el PDF ya no pide contraseña ni tiene restricciones. Guárdalo en un lugar seguro.' };
  },

  async comparar(c, f, av) {
    const [A, B] = c.archivos, v = await vista(), alta = valor(f, 'sensibilidad') === 'alta';
    const dA = A.doc ||= await v.abrir(A.bytes), dB = B.doc ||= await v.abrir(B.bytes);
    const n = Math.max(A.paginas, B.paginas), escala = 100 / 72, paginas = [], trans = [];
    for (let i = 1; i <= n; i++) {
      av(i - 1, n, `Comparando página ${i} de ${n}…`);
      const hayA = i <= A.paginas, hayB = i <= B.paginas;
      const e = { n: i, quitado: [], agregado: [], zonas: 0, mas: 0, estado: 'igual' };
      if (hayA && hayB) {
        const [ta, tb] = await Promise.all([palabras(dA, i), palabras(dB, i)]);
        const ra = await v.dibujar(dA, i, escala), rb = await v.dibujar(dB, i, escala);
        const vis = difVisual(ra.lienzo, rb.lienzo, alta), tx = difTexto(ta, tb);
        Object.assign(e, { zonas: vis.cajas.length, quitado: tx.quitado, agregado: tx.agregado, mas: tx.mas, tamDistinto: Math.abs(ra.anchoPt - rb.anchoPt) > 1 || Math.abs(ra.altoPt - rb.altoPt) > 1 });
        if (e.zonas || e.quitado.length || e.agregado.length || e.tamDistinto) { e.estado = 'cambios'; e.imagen = await v.aBytes(vis.lienzo, 'image/jpeg', 0.8); }
        for (const l of [ra.lienzo, rb.lienzo, vis.lienzo]) l.width = l.height = 0;
      } else {
        const r = await v.dibujar(hayA ? dA : dB, i, escala * 0.6);
        e.estado = hayA ? 'quitada' : 'nueva';
        e.imagen = await v.aBytes(r.lienzo, 'image/jpeg', 0.75); r.lienzo.width = r.lienzo.height = 0;
      }
      if (e.imagen) trans.push(e.imagen.buffer);
      paginas.push(e);
      await tick();
    }
    const fecha = new Date().toLocaleString('es-MX', { dateStyle: 'long', timeStyle: 'short' });
    const bytes = await pedir('reporteComparar', { nombreA: A.nombre, nombreB: B.nombre, paginas, fecha }, trans, (x, t) => av(x, t, `Armando el informe (${x} de ${t})…`));
    const conCambios = paginas.filter(p => p.estado !== 'igual').map(p => p.n);
    const lista = conCambios.length > 12 ? conCambios.slice(0, 12).join(', ') + '…' : conCambios.join(', ');
    return { archivos: [{ nombre: `comparacion-${base(A.nombre).slice(0, 30)}.pdf`, bytes }], sinSeguir: true,
      aviso: conCambios.length ? `Hay cambios en ${plural(conCambios.length, 'página', 'páginas')} (${lista}). El informe las marca en rojo.` : 'No se encontraron diferencias: el texto y el aspecto de las páginas coinciden.' };
  },

  async tachar(c, f, av) {
    const a = c.archivos[0];
    const lista = [...(c.tachas || new Map()).entries()].filter(([, l]) => l.length).sort((x, y) => x[0] - y[0]);
    if (!lista.length) throw new Error('Marca al menos un dato: búscalo en el paso 1 o dibuja un recuadro sobre la hoja.');
    const ppp = +valor(f, 'calidad') || 200, v = await vista(), doc = a.doc ||= await v.abrir(a.bytes);
    const paginas = []; let total = 0;
    for (let k = 0; k < lista.length; k++) {
      const [n, cajas] = lista[k];
      av(k, lista.length, `Tachando hoja ${n + 1}…`);
      const { lienzo, anchoPt, altoPt } = await v.dibujar(doc, n + 1, ppp / 72);
      const g = lienzo.getContext('2d'), W = lienzo.width, H = lienzo.height;
      g.fillStyle = '#000';
      for (const b of cajas) g.fillRect(Math.floor(b.x * W) - 1, Math.floor(b.y * H) - 1, Math.ceil(b.w * W) + 2, Math.ceil(b.h * H) + 2);
      total += cajas.length;
      paginas.push({ n, bytes: await v.aBytes(lienzo, 'image/jpeg', 0.9), anchoPt, altoPt });
      lienzo.width = lienzo.height = 0;
      await tick();
    }
    const r = await pedir('tachar', { archivo: a.bytes.slice(), paginas }, paginas.map(p => p.bytes.buffer), (x, t) => av(x, t, `Armando el PDF (${x} de ${t})…`));
    return { archivos: [{ nombre: `${base(a.nombre)}-tachado.pdf`, bytes: r.bytes }],
      aviso: `Se tacharon ${plural(total, 'dato', 'datos')} en ${plural(lista.length, 'hoja', 'hojas')}. Esas hojas ahora son imagen: lo tachado ya no existe en el archivo. Revisa el resultado antes de compartirlo.` +
        (r.sinLimpiar ? ` En ${plural(r.sinLimpiar, 'hoja sin tachar', 'hojas sin tachar')} no se pudo revisar qué imágenes usa; si te preocupa, táchalas también.` : '') };
  },
};
