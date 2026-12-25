// Operaciones de la fase 2 (corren dentro del Web Worker): contraseña, firma, formularios,
// capa de texto OCR, enderezar escaneos y factura CFDI a PDF.
import {
  PDFDocument, PDFDict, PDFArray, PDFName, PDFNumber, PDFRawStream, PDFString, PDFHexString,
  PDFTextField, PDFCheckBox, PDFDropdown, PDFRadioGroup, PDFOptionList,
  StandardFonts, rgb, degrees,
  pushGraphicsState, popGraphicsState, beginText, endText, setFontAndSize, setTextRenderingMode,
  TextRenderingMode, rotateAndSkewTextDegreesAndTranslate, setCharacterSqueeze, showText,
} from '../vendor/pdf-lib.min.js';
import { qrMatriz } from './qr.js';

/* ---------- Cifrado compartido (también lo usa ops3.js) ---------- */
export const unir = (...partes) => { const n = partes.reduce((s, p) => s + p.length, 0), r = new Uint8Array(n); let o = 0; for (const p of partes) { r.set(p, o); o += p.length; } return r; };
export const azar = n => crypto.getRandomValues(new Uint8Array(n));
export const hex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
export async function aesSinRelleno(clave, iv, datos) {
  const k = await crypto.subtle.importKey('raw', clave, 'AES-CBC', false, ['encrypt']);
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CBC', iv }, k, datos));
  return c.subarray(0, datos.length);       // AES-CBC de WebCrypto agrega relleno PKCS#7: se quita el bloque extra
}
async function aesConIv(clave, datos) {
  const iv = azar(16);
  const k = await crypto.subtle.importKey('raw', clave, 'AES-CBC', false, ['encrypt']);
  return unir(iv, new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CBC', iv }, k, datos)));
}
// Algoritmo 2.B de ISO 32000-2 (el mismo que valida PDF.js).
export async function hash2B(pw, sal, extra) {
  let K = new Uint8Array(await crypto.subtle.digest('SHA-256', unir(pw, sal, extra)));
  let E = null, i = 0;
  while (i < 64 || E[E.length - 1] > i - 32) {
    const bloque = unir(pw, K, extra);
    const K1 = new Uint8Array(bloque.length * 64);
    for (let j = 0; j < 64; j++) K1.set(bloque, j * bloque.length);
    E = await aesSinRelleno(K.subarray(0, 16), K.subarray(16, 32), K1);
    let s = 0; for (let j = 0; j < 16; j++) s += E[j];
    K = new Uint8Array(await crypto.subtle.digest(['SHA-256', 'SHA-384', 'SHA-512'][s % 3], E));
    i++;
  }
  return K.subarray(0, 32);
}

export function crearOps({ abrir, nuevo, texto, ErrorApp, SIN_MARCAS, GUARDAR }) {

  /** Envuelve el contenido existente en q … Q para que lo que se dibuje encima no herede transformaciones. */
  function envolver(doc, pag) {
    const c = doc.context;
    const ini = c.register(c.contentStream([pushGraphicsState()]));
    const fin = c.register(c.contentStream([popGraphicsState()]));
    pag.node.wrapContentStreams(ini, fin);
  }

  /** Caja visible de la página (CropBox) y giro, para pasar de coordenadas de pantalla (0..1, origen arriba-izquierda) a PDF. */
  function mapa(pag) {
    const cb = pag.getCropBox();
    const r = ((pag.getRotation().angle % 360) + 360) % 360;
    const giro = r % 180 !== 0;
    const VW = giro ? cb.height : cb.width, VH = giro ? cb.width : cb.height;
    const aPdf = (u, v) => {
      if (r === 90) return [cb.x + v, cb.y + u];
      if (r === 180) return [cb.x + cb.width - u, cb.y + v];
      if (r === 270) return [cb.x + cb.width - v, cb.y + cb.height - u];
      return [cb.x + u, cb.y + cb.height - v];
    };
    return { VW, VH, r, aPdf };
  }

  /* ---------- Proteger con contraseña: AES-256 (PDF 2.0, manejador estándar V5 R6) ---------- */

  async function proteger({ archivo, clave, permisos = {} }) {
    const pw = new TextEncoder().encode(String(clave).normalize('NFKC')).subarray(0, 127);
    if (pw.length < 4) throw new ErrorApp('clave', 'La contraseña es muy corta.');
    // 1) Se reescribe sin flujos de objetos para poder cifrar cada objeto por separado.
    const plano = await (await abrir(archivo)).save({ useObjectStreams: false, updateFieldAppearances: false });
    const doc = await PDFDocument.load(plano, SIN_MARCAS);
    const ctx = doc.context;
    const FK = azar(32), vacio = new Uint8Array(0), cero = new Uint8Array(16);
    const pwO = azar(32);  // contraseña de propietario al azar: nadie puede quitar las restricciones sin la de apertura

    const uV = azar(8), uK = azar(8);
    const U = unir(await hash2B(pw, uV, vacio), uV, uK);
    const UE = await aesSinRelleno(await hash2B(pw, uK, vacio), cero, FK);
    const oV = azar(8), oK = azar(8);
    const O = unir(await hash2B(pwO, oV, U), oV, oK);
    const OE = await aesSinRelleno(await hash2B(pwO, oK, U), cero, FK);

    let P = 0xFFFFF0C0 | 0x200;                         // bits reservados + lectura para accesibilidad
    if (permisos.imprimir !== false) P |= 0x4 | 0x800;
    if (permisos.copiar !== false) P |= 0x10;
    if (permisos.editar) P |= 0x8 | 0x20 | 0x100 | 0x400;
    else P |= 0x100;                                     // llenar formularios sí
    P |= 0;
    const perms = new Uint8Array(16);
    new DataView(perms.buffer).setInt32(0, P, true);
    perms.set([0xFF, 0xFF, 0xFF, 0xFF, 0x54, 0x61, 0x64, 0x62], 4);   // FFFFFFFF + «Tadb»
    perms.set(azar(4), 12);
    const Perms = await aesSinRelleno(FK, cero, perms);

    // 2) Cifrar cadenas y flujos de todos los objetos.
    const cifrarCadena = async s => PDFHexString.of(hex(await aesConIv(FK, s.asBytes())));
    async function recorrer(o) {
      if (o instanceof PDFDict) {
        for (const [k, v] of o.entries()) {
          if (v instanceof PDFString || v instanceof PDFHexString) o.set(k, await cifrarCadena(v));
          else if (v instanceof PDFDict || v instanceof PDFArray) await recorrer(v);
        }
      } else if (o instanceof PDFArray) {
        for (let i = 0; i < o.size(); i++) {
          const v = o.get(i);
          if (v instanceof PDFString || v instanceof PDFHexString) o.set(i, await cifrarCadena(v));
          else if (v instanceof PDFDict || v instanceof PDFArray) await recorrer(v);
        }
      }
    }
    for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
      if (obj instanceof PDFRawStream) {
        await recorrer(obj.dict);
        ctx.assign(ref, PDFRawStream.of(obj.dict, await aesConIv(FK, obj.contents)));
      } else if (obj instanceof PDFString || obj instanceof PDFHexString) ctx.assign(ref, await cifrarCadena(obj));
      else await recorrer(obj);
    }

    const H = b => PDFHexString.of(hex(b));
    const enc = ctx.obj({
      Filter: 'Standard', V: 5, R: 6, Length: 256, P: PDFNumber.of(P),
      CF: { StdCF: { AuthEvent: 'DocOpen', CFM: 'AESV3', Length: 32 } }, StmF: 'StdCF', StrF: 'StdCF',
    });
    enc.set(PDFName.of('O'), H(O)); enc.set(PDFName.of('U'), H(U));
    enc.set(PDFName.of('OE'), H(OE)); enc.set(PDFName.of('UE'), H(UE)); enc.set(PDFName.of('Perms'), H(Perms));
    ctx.trailerInfo.Encrypt = ctx.register(enc);
    const id = H(azar(16));
    ctx.trailerInfo.ID = ctx.obj([id, id]);
    return doc.save({ useObjectStreams: false, updateFieldAppearances: false });
  }

  /* ---------- Firma (imagen PNG con transparencia) ---------- */
  async function firmar({ archivo, png, paginas, caja }) {
    const doc = await abrir(archivo);
    const img = await doc.embedPng(png);
    const todas = doc.getPages();
    for (const n of paginas) {
      const pag = todas[n]; if (!pag) continue;
      const m = mapa(pag);
      const vx = caja.x * m.VW, vy = caja.y * m.VH, vw = caja.w * m.VW, vh = caja.h * m.VH;
      const [x, y] = m.aPdf(vx, vy + vh);
      envolver(doc, pag);
      pag.drawImage(img, { x, y, width: vw, height: vh, rotate: degrees(m.r) });
    }
    return doc.save(GUARDAR);
  }

  /* ---------- Formularios ---------- */
  const tipoCampo = f => f instanceof PDFTextField ? 'texto' : f instanceof PDFCheckBox ? 'casilla' : f instanceof PDFDropdown ? 'lista'
    : f instanceof PDFRadioGroup ? 'opcion' : f instanceof PDFOptionList ? 'lista' : null;

  async function campos({ archivo }) {
    const doc = await abrir(archivo);
    const form = doc.getForm();
    const salida = [];
    for (const f of form.getFields().slice(0, 500)) {
      const tipo = tipoCampo(f); if (!tipo) continue;
      const c = { nombre: f.getName().slice(0, 300), tipo, soloLectura: f.isReadOnly() };
      try {
        if (tipo === 'texto') { c.valor = f.getText() || ''; c.max = f.getMaxLength() ?? null; c.varias = f.isMultiline(); }
        else if (tipo === 'casilla') c.valor = f.isChecked();
        else if (tipo === 'opcion') { c.opciones = f.getOptions().slice(0, 200); c.valor = f.getSelected() || ''; }
        else { c.opciones = f.getOptions().slice(0, 500); c.valor = (f.getSelected() || [])[0] || ''; }
      } catch { c.valor = c.valor ?? ''; }
      salida.push(c);
    }
    return { campos: salida, xfa: form.hasXFA() };
  }

  async function llenar({ archivo, valores, aplanar }) {
    const doc = await abrir(archivo);
    const form = doc.getForm();
    if (form.hasXFA()) form.deleteXFA();
    const fuente = await doc.embedFont(StandardFonts.Helvetica);
    for (const f of form.getFields()) {
      const nombre = f.getName();
      if (!Object.hasOwn(valores, nombre) || f.isReadOnly()) continue;
      const v = valores[nombre];
      try {
        if (f instanceof PDFTextField) {
          let t = String(v).replace(/[^\n\x20-\x7E\xA0-\xFF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20AC]/g, '');
          const max = f.getMaxLength(); if (max != null) t = t.slice(0, max);
          f.setText(t);
        } else if (f instanceof PDFCheckBox) v ? f.check() : f.uncheck();
        else if ((f instanceof PDFDropdown || f instanceof PDFOptionList || f instanceof PDFRadioGroup) && v && f.getOptions().includes(v)) f.select(v);
      } catch { /* un campo raro no debe impedir guardar los demás */ }
    }
    form.updateFieldAppearances(fuente);
    if (aplanar) form.flatten();
    return doc.save(GUARDAR);
  }

  /* ---------- Capa de texto invisible (OCR) ---------- */
  async function capaTexto({ archivo, paginas }, avance) {
    const doc = await abrir(archivo);
    const fuente = await doc.embedFont(StandardFonts.Helvetica);
    const todas = doc.getPages();
    for (let k = 0; k < paginas.length; k++) {
      const p = paginas[k], pag = todas[p.n]; if (!pag) continue;
      const m = mapa(pag), clave = pag.node.newFontDictionary(fuente.name, fuente.ref);
      const sx = m.VW / p.ancho, sy = m.VH / p.alto;
      const ops = [];
      for (const w of p.palabras) {
        const t = texto(w.t); if (!t) continue;
        const alto = (w.y1 - w.y0) * sy, ancho = (w.x1 - w.x0) * sx;
        if (alto <= 0 || ancho <= 0) continue;
        const tam = alto * 0.9;
        const [x, y] = m.aPdf(w.x0 * sx, w.y1 * sy - alto * 0.15);
        const natural = fuente.widthOfTextAtSize(t, tam);
        ops.push(beginText(), setFontAndSize(clave, tam), setTextRenderingMode(TextRenderingMode.Invisible),
          setCharacterSqueeze(Math.max(10, Math.min(500, natural ? 100 * ancho / natural : 100))),
          rotateAndSkewTextDegreesAndTranslate(m.r, 0, 0, x, y), showText(fuente.encodeText(t)), endText());
      }
      if (ops.length) { envolver(doc, pag); pag.pushOperators(pushGraphicsState(), ...ops, popGraphicsState()); }
      avance(k + 1, paginas.length);
    }
    return doc.save(GUARDAR);
  }

  /* ---------- Enderezar un escaneo (perspectiva) y filtro ---------- */
  function homografia(origen, destino) {
    // Resuelve H tal que destino ≈ H·origen (8 incógnitas).
    const A = [], b = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = origen[i], [u, v] = destino[i];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
    }
    for (let c = 0; c < 8; c++) {
      let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
      if (Math.abs(A[c][c]) < 1e-12) throw new ErrorApp('esquinas', 'Las esquinas están muy juntas o cruzadas. Acomódalas en las orillas de la hoja.');
      for (let r = 0; r < 8; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k]; b[r] -= f * b[c]; }
    }
    return b.map((x, i) => x / A[i][i]);
  }

  async function enderezar({ datos, ancho, alto, esquinas, filtro, proporcion, maxLado = 2480 }) {
    const src = new Uint8ClampedArray(datos);
    const d = (a, b2) => Math.hypot(a[0] - b2[0], a[1] - b2[1]);
    const [tl, tr, br, bl] = esquinas;
    // La perspectiva engaña: se promedian los lados y, si se eligió un tamaño de hoja, se usa su proporción exacta.
    let W = (d(tl, tr) + d(bl, br)) / 2, Hh = (d(tl, bl) + d(tr, br)) / 2;
    if (proporcion) { const lado = Math.max(W, Hh); if (Hh >= W) { Hh = lado; W = lado / proporcion; } else { W = lado; Hh = lado / proporcion; } }
    const esc = Math.min(1, maxLado / Math.max(W, Hh));
    W = Math.max(8, Math.round(W * esc)); Hh = Math.max(8, Math.round(Hh * esc));
    const Hm = homografia([[0, 0], [W, 0], [W, Hh], [0, Hh]], [tl, tr, br, bl]);
    const out = new Uint8ClampedArray(W * Hh * 4);
    for (let v = 0; v < Hh; v++) {
      for (let u = 0; u < W; u++) {
        const den = Hm[6] * u + Hm[7] * v + 1;
        const x = (Hm[0] * u + Hm[1] * v + Hm[2]) / den, y = (Hm[3] * u + Hm[4] * v + Hm[5]) / den;
        const x0 = Math.max(0, Math.min(ancho - 2, Math.floor(x))), y0 = Math.max(0, Math.min(alto - 2, Math.floor(y)));
        const fx = Math.max(0, Math.min(1, x - x0)), fy = Math.max(0, Math.min(1, y - y0));
        const i00 = (y0 * ancho + x0) * 4, i10 = i00 + 4, i01 = i00 + ancho * 4, i11 = i01 + 4;
        const o = (v * W + u) * 4;
        for (let c = 0; c < 3; c++) {
          out[o + c] = (src[i00 + c] * (1 - fx) + src[i10 + c] * fx) * (1 - fy) + (src[i01 + c] * (1 - fx) + src[i11 + c] * fx) * fy;
        }
        out[o + 3] = 255;
      }
    }
    if (filtro !== 'color') filtrar(out, W, Hh, filtro);
    return { datos: out.buffer, ancho: W, alto: Hh };
  }

  /** «documento»: quita sombras dividiendo entre el fondo (promedio local) y sube el contraste. «gris»: solo escala de grises con niveles. */
  function filtrar(px, W, H, filtro) {
    const n = W * H, g = new Float32Array(n);
    for (let i = 0; i < n; i++) g[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
    let res = g;
    if (filtro === 'documento') {
      const r = Math.max(8, Math.round(Math.max(W, H) / 40));
      const S = new Float64Array((W + 1) * (H + 1));
      for (let y = 0; y < H; y++) { let fila = 0; for (let x = 0; x < W; x++) { fila += g[y * W + x]; S[(y + 1) * (W + 1) + x + 1] = S[y * (W + 1) + x + 1] + fila; } }
      res = new Float32Array(n);
      for (let y = 0; y < H; y++) {
        const ya = Math.max(0, y - r), yb = Math.min(H, y + r + 1);
        for (let x = 0; x < W; x++) {
          const xa = Math.max(0, x - r), xb = Math.min(W, x + r + 1);
          const suma = S[yb * (W + 1) + xb] - S[ya * (W + 1) + xb] - S[yb * (W + 1) + xa] + S[ya * (W + 1) + xa];
          const fondo = suma / ((yb - ya) * (xb - xa)) + 1;
          res[y * W + x] = Math.min(255, g[y * W + x] / fondo * 255);
        }
      }
    }
    // Niveles: el 1 % más oscuro a negro y el 1 % más claro a blanco.
    const hist = new Uint32Array(256); for (let i = 0; i < n; i++) hist[res[i] | 0]++;
    let lo = 0, hi = 255, acc = 0; while (lo < 254 && (acc += hist[lo]) < n * 0.01) lo++;
    acc = 0; while (hi > lo + 1 && (acc += hist[hi]) < n * 0.01) hi--;
    if (filtro === 'documento') hi = Math.min(hi, 235);
    const k = 255 / Math.max(1, hi - lo);
    for (let i = 0; i < n; i++) { const v = Math.max(0, Math.min(255, (res[i] - lo) * k)); px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v; }
  }

  /* ---------- CFDI (XML ya leído en la interfaz) a PDF ---------- */
  async function cfdi({ facturas, unirTodas }, avance) {
    const salida = [];
    let docUnico = unirTodas ? await nuevo() : null;
    for (let k = 0; k < facturas.length; k++) {
      const doc = docUnico || await nuevo();
      await dibujarCfdi(doc, facturas[k]);
      if (!docUnico) salida.push({ nombre: facturas[k].archivoSalida, bytes: await doc.save(GUARDAR) });
      avance(k + 1, facturas.length);
    }
    if (docUnico) salida.push({ nombre: 'facturas.pdf', bytes: await docUnico.save(GUARDAR) });
    return salida;
  }

  const MARINO = rgb(0.075, 0.204, 0.298), GRIS = rgb(0.294, 0.353, 0.388), LINEA = rgb(0.867, 0.89, 0.89), FONDO = rgb(0.914, 0.925, 0.91);

  async function dibujarCfdi(doc, f) {
    const N = await doc.embedFont(StandardFonts.Helvetica), B = await doc.embedFont(StandardFonts.HelveticaBold);
    const W = 612, H = 792, M = 36, ANCHO = W - 2 * M;
    let pag, y;
    const T = s => texto(s ?? '');
    const partir = (s, fuente, tam, max) => {
      const palabras = T(s).split(' '), lineas = []; let act = '';
      const empuja = w => { while (fuente.widthOfTextAtSize(w, tam) > max) { let n = w.length; while (n > 1 && fuente.widthOfTextAtSize(w.slice(0, n), tam) > max) n--; lineas.push(w.slice(0, n)); w = w.slice(n); } return w; };
      for (const p of palabras) {
        const prueba = act ? act + ' ' + p : p;
        if (fuente.widthOfTextAtSize(prueba, tam) <= max) act = prueba;
        else { if (act) lineas.push(act); act = empuja(p); }
      }
      if (act) lineas.push(act);
      return lineas.length ? lineas : [''];
    };
    const pie = () => {
      pag.drawText(T(`Representación impresa de un CFDI ${f.version} · Folio fiscal ${f.timbre.uuid || 'sin timbre'}`), { x: M, y: 22, size: 7, font: N, color: GRIS });
    };
    const nueva = () => { pag = doc.addPage([W, H]); y = H - M; pie(); };
    const espacio = h => { if (y - h < 40) { nueva(); return true; } return false; };
    const txt = (s, x, tam = 8.5, fuente = N, color = MARINO) => pag.drawText(T(s), { x, y, size: tam, font: fuente, color });
    const derecha = (s, xDer, tam = 8.5, fuente = N, color = MARINO) => { const t = T(s); pag.drawText(t, { x: xDer - fuente.widthOfTextAtSize(t, tam), y, size: tam, font: fuente, color }); };
    const titulo = s => { espacio(28); y -= 6; pag.drawRectangle({ x: M, y: y - 4, width: ANCHO, height: 15, color: FONDO }); txt(s, M + 6, 8.5, B); y -= 18; };
    const pares = (lista, x, ancho) => {
      for (const [k, v] of lista) {
        if (!v) continue;
        const lineas = partir(v, N, 8.5, ancho - 92);
        espacio(lineas.length * 11);
        txt(k, x, 7.5, B, GRIS);
        lineas.forEach((l, i) => { pag.drawText(l, { x: x + 92, y: y - i * 11, size: 8.5, font: N, color: MARINO }); });
        y -= lineas.length * 11;
      }
    };

    nueva();
    // Encabezado
    txt(f.tipoTexto.toUpperCase(), M, 16, B); derecha(f.serieFolio ? `Serie y folio: ${f.serieFolio}` : '', W - M, 10, B);
    y -= 16; txt(f.emisor.nombre || f.emisor.rfc, M, 10, B, GRIS); derecha(`Fecha: ${f.fecha}`, W - M, 8.5);
    y -= 12; derecha(`Folio fiscal (UUID): ${f.timbre.uuid || '—'}`, W - M, 8.5, B);
    y -= 8;
    pag.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 1, color: LINEA }); y -= 4;

    // Emisor y receptor en dos columnas
    const col = (ANCHO - 12) / 2, yIni = y;
    titulo('Emisor'); pares([['RFC', f.emisor.rfc], ['Nombre', f.emisor.nombre], ['Régimen fiscal', f.emisor.regimen], ['Lugar de expedición', f.lugar]], M, col);
    const yEmisor = y; y = yIni;
    espacio(28); y -= 6; pag.drawRectangle({ x: M + col + 12, y: y - 4, width: col, height: 15, color: FONDO }); txt('Receptor', M + col + 18, 8.5, B); y -= 18;
    pares([['RFC', f.receptor.rfc], ['Nombre', f.receptor.nombre], ['Domicilio fiscal (CP)', f.receptor.cp], ['Régimen fiscal', f.receptor.regimen], ['Uso del CFDI', f.receptor.uso]], M + col + 12, col);
    y = Math.min(y, yEmisor);

    titulo('Datos del comprobante');
    const datos = [['Tipo', f.tipoClave || f.tipoTexto], ['Forma de pago', f.formaPago], ['Método de pago', f.metodoPago], ['Moneda', f.moneda], ['Tipo de cambio', f.tipoCambio],
      ['Condiciones', f.condiciones], ['Exportación', f.exportacion], ['Certificado emisor', f.noCertificado]];
    const mitad = Math.ceil(datos.length / 2), y0 = y;
    pares(datos.slice(0, mitad), M, col); const y1 = y; y = y0; pares(datos.slice(mitad), M + col + 12, col); y = Math.min(y, y1);
    if (f.relacionados.length) { titulo('CFDI relacionados'); pares(f.relacionados.map(r => [r.tipo, r.uuids.join(', ')]), M, ANCHO); }

    // Conceptos
    const cols = [['Cant.', 40, 'der'], ['Unidad', 52, 'izq'], ['Clave', 52, 'izq'], ['Descripción', ANCHO - 40 - 52 - 52 - 76 - 80, 'izq'], ['P. unitario', 76, 'der'], ['Importe', 80, 'der']];
    const cabecera = () => {
      pag.drawRectangle({ x: M, y: y - 4, width: ANCHO, height: 15, color: MARINO });
      let x = M; for (const [n, w, al] of cols) { al === 'der' ? derecha(n, x + w - 4, 7.5, B, rgb(1, 1, 1)) : txt(n, x + 4, 7.5, B, rgb(1, 1, 1)); x += w; }
      y -= 16;
    };
    espacio(40); y -= 6; cabecera();
    for (const c of f.conceptos) {
      const desc = partir(c.descripcion + (c.extra ? ` (${c.extra})` : ''), N, 8, cols[3][1] - 8);
      const alto = desc.length * 10 + 4;
      if (espacio(alto)) cabecera();
      let x = M;
      const celdas = [c.cantidad, c.unidad, c.clave, null, c.valorUnitario, c.importe];
      celdas.forEach((v, i) => {
        const [, w, al] = cols[i];
        if (i === 3) desc.forEach((l, j) => pag.drawText(l, { x: x + 4, y: y - j * 10, size: 8, font: N, color: MARINO }));
        else al === 'der' ? derecha(v, x + w - 4, 8) : txt(v, x + 4, 8);
        x += w;
      });
      y -= alto;
      pag.drawLine({ start: { x: M, y: y + 6 }, end: { x: W - M, y: y + 6 }, thickness: 0.5, color: LINEA });
    }
    if (f.conceptosOmitidos) { espacio(12); txt(`… y ${f.conceptosOmitidos} conceptos más (ver el XML).`, M + 4, 8, N, GRIS); y -= 12; }

    // Totales
    espacio(16 + (2 + f.traslados.length + f.retenciones.length) * 12 + 24); y -= 8;
    const xEt = W - M - 210;
    for (const [k, v] of [['Subtotal', f.subtotal], ['Descuento', f.descuento]]) { if (!v) continue; txt(k, xEt, 8.5, B, GRIS); derecha(v, W - M, 8.5); y -= 12; }
    for (const t of f.traslados) { txt(t.etiqueta, xEt, 8.5, B, GRIS); derecha(t.importe, W - M, 8.5); y -= 12; }
    for (const t of f.retenciones) { txt(t.etiqueta, xEt, 8.5, B, GRIS); derecha(`-${t.importe}`, W - M, 8.5); y -= 12; }
    pag.drawRectangle({ x: xEt - 6, y: y - 5, width: 216, height: 17, color: FONDO });
    txt('Total', xEt, 10, B); derecha(f.total, W - M, 10, B); y -= 16;
    if (f.totalLetra) { const l = partir(f.totalLetra, N, 8, ANCHO); espacio(l.length * 10 + 4); l.forEach(s => { txt(s, M, 8, N, GRIS); y -= 10; }); }

    // Timbre fiscal, sellos y QR
    titulo('Timbre fiscal digital');
    const qrTam = 96;
    espacio(qrTam + 10);
    const yQr = y;
    if (f.urlVerificacion) {
      const mat = qrMatriz(f.urlVerificacion);
      const n = mat.length, celda = qrTam / (n + 8), x0 = M + celda * 4, yTop = y + 6 - celda * 4;
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (mat[r][c]) pag.drawRectangle({ x: x0 + c * celda, y: yTop - (r + 1) * celda, width: celda + 0.02, height: celda + 0.02, color: rgb(0, 0, 0) });
    }
    const xT = M + qrTam + 12, anchoT = ANCHO - qrTam - 12;
    const paresT = [['Folio fiscal', f.timbre.uuid], ['Fecha de timbrado', f.timbre.fecha], ['Certificado SAT', f.timbre.noCertificadoSAT], ['RFC del PAC', f.timbre.rfcPac]];
    pares(paresT, xT, anchoT);
    y = Math.min(y, yQr - qrTam - 2);
    const bloque = (titulo2, valor) => {
      if (!valor) return;
      const l = partir(valor, N, 6.5, ANCHO);
      espacio(12 + l.length * 8);
      txt(titulo2, M, 7.5, B, GRIS); y -= 10;
      for (const s of l) { espacio(8); pag.drawText(s, { x: M, y, size: 6.5, font: N, color: MARINO }); y -= 8; }
      y -= 4;
    };
    bloque('Sello digital del CFDI', f.sello);
    bloque('Sello digital del SAT', f.timbre.selloSAT);
    bloque('Cadena original del complemento de certificación digital del SAT', f.timbre.cadena);
    if (f.urlVerificacion) bloque('Verificación en el SAT', f.urlVerificacion);
    if (f.complementos.length) bloque('Complementos incluidos', f.complementos.join(', '));
    espacio(20); y -= 4;
    for (const s of partir('Esta es una vista para leer e imprimir creada en tu dispositivo a partir del XML. El comprobante fiscal válido es el archivo XML.', N, 7.5, ANCHO)) { txt(s, M, 7.5, N, GRIS); y -= 10; }
  }

  return { proteger, firmar, campos, llenar, capaTexto, enderezar, cfdi };
}
