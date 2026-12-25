// Web Worker (módulo): todas las operaciones de edición de PDF con pdf-lib, fuera del hilo de la interfaz.
// Mensaje de entrada: { id, op, args }  ·  salida: { id, ok, res } | { id, ok:false, error:{codigo,mensaje} } | { id, progreso }
import { PDFDocument, PDFDict, PDFName, StandardFonts, rgb, degrees } from '../vendor/pdf-lib.min.js';
import { crearOps } from './ops2.js';
import { crearOps3 } from './ops3.js';

const SIN_MARCAS = { updateMetadata: false };              // no agregar «pdf-lib» ni fechas al documento
const GUARDAR = { useObjectStreams: true };

const PT_MM = 72 / 25.4;
const HOJAS = { carta: [612, 792], oficio: [612, 936], a4: [595.28, 841.89] };

class ErrorApp extends Error { constructor(codigo, mensaje) { super(mensaje); this.codigo = codigo; } }

async function abrir(bytes) {
  try {
    return await PDFDocument.load(bytes, SIN_MARCAS);
  } catch (e) {
    if (/encrypt/i.test(e && (e.name + ' ' + e.message))) throw new ErrorApp('cifrado', 'Este PDF tiene contraseña o restricciones. Primero usa «Quitar contraseña».');
    throw new ErrorApp('danado', 'No se pudo leer este PDF. Puede estar dañado o no ser un PDF real.');
  }
}

async function nuevo() { return PDFDocument.create(SIN_MARCAS); }

/** Unir varios PDF en el orden recibido. */
async function unir({ archivos }, avance) {
  const destino = await nuevo();
  for (let k = 0; k < archivos.length; k++) {
    const origen = await abrir(archivos[k]);
    const paginas = await destino.copyPages(origen, origen.getPageIndices());
    paginas.forEach(p => destino.addPage(p));
    avance(k + 1, archivos.length);
  }
  return destino.save(GUARDAR);
}

/**
 * Armar un PDF a partir de una lista de páginas: sirve para organizar, extraer y dividir.
 * plan: [{ i: índice de página o -1 si es hoja en blanco, r: giro extra en grados }]
 */
async function armar(origen, plan) {
  const destino = await nuevo();
  const indices = [...new Set(plan.filter(p => p.i >= 0).map(p => p.i))];
  const copias = new Map();
  if (indices.length) (await destino.copyPages(origen, indices)).forEach((p, k) => copias.set(indices[k], p));
  const usadas = new Set();
  let tam = origen.getPageCount() ? origen.getPage(0).getSize() : { width: 612, height: 792 };
  for (const paso of plan) {
    let pag;
    if (paso.i < 0) { pag = destino.addPage([tam.width, tam.height]); }
    else {
      // Una página copiada solo puede agregarse una vez: si se duplica, se copia de nuevo.
      pag = usadas.has(paso.i) ? (await destino.copyPages(origen, [paso.i]))[0] : copias.get(paso.i);
      usadas.add(paso.i);
      destino.addPage(pag);
      tam = pag.getSize();
    }
    if (paso.r) pag.setRotation(degrees(((pag.getRotation().angle + paso.r) % 360 + 360) % 360));
  }
  return destino.save(GUARDAR);
}

async function organizar({ archivo, plan }) { return armar(await abrir(archivo), plan); }

/** Varios PDF a partir de grupos de páginas. grupos: [{ nombre, plan }] */
async function dividir({ archivo, grupos }, avance) {
  const origen = await abrir(archivo);
  const salida = [];
  for (let k = 0; k < grupos.length; k++) {
    salida.push({ nombre: grupos[k].nombre, bytes: await armar(origen, grupos[k].plan) });
    avance(k + 1, grupos.length);
  }
  return salida;
}

async function contar({ archivo }) {
  const doc = await abrir(archivo);
  return { paginas: doc.getPageCount() };
}

/** Imágenes (JPEG o PNG ya decodificadas y orientadas en la interfaz) a un PDF. */
async function imagenes({ imagenes, hoja, orientacion, margenMm }, avance) {
  const doc = await nuevo();
  const m = Math.max(0, margenMm || 0) * PT_MM;
  for (let k = 0; k < imagenes.length; k++) {
    const im = imagenes[k];
    const img = im.tipo === 'png' ? await doc.embedPng(im.bytes) : await doc.embedJpg(im.bytes);
    let w, h;
    if (hoja === 'ajustar') {
      // La hoja toma la proporción de la imagen (150 ppp) más el margen.
      const esc = 72 / 150;
      w = im.ancho * esc + 2 * m; h = im.alto * esc + 2 * m;
    } else {
      [w, h] = HOJAS[hoja] || HOJAS.carta;
      const horizontal = orientacion === 'horizontal' || (orientacion === 'auto' && im.ancho > im.alto);
      if (horizontal) [w, h] = [h, w];
    }
    const pag = doc.addPage([w, h]);
    const cabeW = w - 2 * m, cabeH = h - 2 * m;
    const esc = Math.min(cabeW / im.ancho, cabeH / im.alto);
    const dw = im.ancho * esc, dh = im.alto * esc;
    pag.drawImage(img, { x: (w - dw) / 2, y: (h - dh) / 2, width: dw, height: dh });
    avance(k + 1, imagenes.length);
  }
  return doc.save(GUARDAR);
}

/** Compresión sin pérdida: copia solo lo que se usa y guarda con flujos de objetos. */
async function comprimirLigero({ archivo }) {
  const origen = await abrir(archivo);
  const destino = await nuevo();
  (await destino.copyPages(origen, origen.getPageIndices())).forEach(p => destino.addPage(p));
  return destino.save(GUARDAR);
}

/** Compresión con pérdida: cada página ya viene como JPEG; se respeta el tamaño original en puntos. */
async function desdeImagenes({ paginas }, avance) {
  const doc = await nuevo();
  for (let k = 0; k < paginas.length; k++) {
    const p = paginas[k];
    const img = await doc.embedJpg(p.bytes);
    const pag = doc.addPage([p.anchoPt, p.altoPt]);
    pag.drawImage(img, { x: 0, y: 0, width: p.anchoPt, height: p.altoPt });
    avance(k + 1, paginas.length);
  }
  return doc.save(GUARDAR);
}

// Helvetica estándar usa WinAnsi: se omiten los caracteres que no puede escribir.
const texto = s => String(s).replace(/[^\x20-\x7E\xA0-\xFF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20AC]/g, '').replace(/\s+/g, ' ').trim();

async function numerar({ archivo, posicion, formato, inicio, tam, omitirPrimera }) {
  const doc = await abrir(archivo);
  const fuente = await doc.embedFont(StandardFonts.Helvetica);
  const paginas = doc.getPages();
  const total = paginas.length - (omitirPrimera ? 1 : 0) + (inicio - 1);
  let n = inicio;
  paginas.forEach((pag, k) => {
    if (omitirPrimera && k === 0) return;
    const t = texto(formato === 'de' ? `Página ${n} de ${total}` : formato === 'guion' ? `- ${n} -` : String(n));
    n++;
    const { width } = pag.getSize();
    const w = fuente.widthOfTextAtSize(t, tam);
    const margen = 28;
    const x = posicion === 'derecha' ? width - margen - w : posicion === 'izquierda' ? margen : (width - w) / 2;
    pag.drawText(t, { x, y: margen - tam / 3, size: tam, font: fuente, color: rgb(0.2, 0.24, 0.27) });
  });
  return doc.save(GUARDAR);
}

const COLORES = { gris: rgb(0.45, 0.5, 0.53), rojo: rgb(0.71, 0.14, 0.09), marino: rgb(0.07, 0.2, 0.3) };

async function marcaAgua({ archivo, texto: t, opacidad, tam, angulo, color }) {
  const doc = await abrir(archivo);
  const fuente = await doc.embedFont(StandardFonts.HelveticaBold);
  const s = texto(t).slice(0, 80);
  if (!s) throw new ErrorApp('texto', 'Ese texto solo tiene símbolos que no se pueden escribir en el PDF. Usa letras y números.');
  const rad = angulo * Math.PI / 180;
  for (const pag of doc.getPages()) {
    const { width, height } = pag.getSize();
    const w = fuente.widthOfTextAtSize(s, tam);
    const cx = width / 2, cy = height / 2;
    const x = cx - (w / 2) * Math.cos(rad) + (tam / 3) * Math.sin(rad);
    const y = cy - (w / 2) * Math.sin(rad) - (tam / 3) * Math.cos(rad);
    pag.drawText(s, { x, y, size: tam, font: fuente, color: COLORES[color] || COLORES.gris, opacity: opacidad, rotate: degrees(angulo) });
  }
  return doc.save(GUARDAR);
}

const fecha = d => (d instanceof Date && !isNaN(d)) ? d.toISOString() : '';

async function leerMetadatos({ archivo }) {
  const doc = await abrir(archivo);
  const leer = f => { try { return f() || ''; } catch { return ''; } };
  return {
    titulo: leer(() => doc.getTitle()), autor: leer(() => doc.getAuthor()), asunto: leer(() => doc.getSubject()),
    palabras: leer(() => doc.getKeywords()), creador: leer(() => doc.getCreator()), productor: leer(() => doc.getProducer()),
    creado: fecha(leer(() => doc.getCreationDate())), modificado: fecha(leer(() => doc.getModificationDate())),
    xmp: !!doc.catalog.get(PDFName.of('Metadata')), paginas: doc.getPageCount(),
  };
}

async function borrarMetadatos({ archivo }) {
  const doc = await abrir(archivo);
  const info = doc.context.lookup(doc.context.trailerInfo.Info);
  if (info instanceof PDFDict) for (const k of info.keys()) info.delete(k);
  doc.catalog.delete(PDFName.of('Metadata'));      // metadatos XMP
  doc.context.trailerInfo.ID = undefined;          // identificador del archivo
  return doc.save(GUARDAR);
}

const OPS = { unir, organizar, dividir, contar, imagenes, comprimirLigero, desdeImagenes, numerar, marcaAgua, leerMetadatos, borrarMetadatos,
  ...crearOps({ abrir, nuevo, texto, ErrorApp, SIN_MARCAS, GUARDAR }),
  ...crearOps3({ abrir, nuevo, texto, ErrorApp, GUARDAR }) };

self.onmessage = async ({ data }) => {
  const { id, op, args } = data || {};
  const avance = (hecho, total) => self.postMessage({ id, progreso: { hecho, total } });
  try {
    if (!Object.hasOwn(OPS, op)) throw new ErrorApp('op', 'Operación desconocida.');
    const res = await OPS[op](args, avance);
    const transferir = [];
    if (res instanceof Uint8Array) transferir.push(res.buffer);
    else if (Array.isArray(res)) res.forEach(r => r.bytes && transferir.push(r.bytes.buffer));
    else if (res && res.datos instanceof ArrayBuffer) transferir.push(res.datos);
    else if (res && res.bytes instanceof Uint8Array) transferir.push(res.bytes.buffer);
    self.postMessage({ id, ok: true, res }, transferir);
  } catch (e) {
    self.postMessage({ id, ok: false, error: { codigo: e.codigo || 'error', mensaje: e.codigo ? e.message : 'Algo salió mal al procesar el archivo. Intenta de nuevo o con otro archivo.' } });
  }
};
