// Operaciones de la fase 3 (corren dentro del Web Worker): quitar contraseña, tachar de forma definitiva
// e informe de comparación. El descifrado sigue el manejador estándar de ISO 32000 (RC4 40/128, AES-128 y AES-256).
import {
  PDFDocument, PDFDict, PDFArray, PDFName, PDFRawStream, PDFString, PDFHexString, PDFRef,
  PDFParser, PDFObjectStreamParser, PDFXRefStreamParser, StandardFonts, rgb, decodePDFRawStream,
} from '../vendor/pdf-lib.min.js';
import { unir, hex, hash2B } from './ops2.js';

/* ---------- MD5 y RC4 (los pide el cifrado antiguo de PDF; no se usan para proteger nada nuevo) ---------- */
const K_MD5 = Int32Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) | 0);
const S_MD5 = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
export function md5(bytes) {
  const n = bytes.length, total = ((n + 8) >>> 6) * 64 + 64;
  const m = new Uint8Array(total); m.set(bytes); m[n] = 0x80;
  const dv = new DataView(m.buffer);
  dv.setUint32(total - 8, (n * 8) >>> 0, true); dv.setUint32(total - 4, Math.floor(n / 0x20000000), true);
  let a0 = 0x67452301, b0 = 0xefcdab89 | 0, c0 = 0x98badcfe | 0, d0 = 0x10325476;
  const M = new Int32Array(16);
  for (let off = 0; off < total; off += 64) {
    for (let j = 0; j < 16; j++) M[j] = dv.getInt32(off + j * 4, true);
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F, g;
      if (i < 16) { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) & 15; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) & 15; }
      else { F = C ^ (B | ~D); g = (7 * i) & 15; }
      const s = S_MD5[(i >> 4) * 4 + (i & 3)];
      F = (F + A + K_MD5[i] + M[g]) | 0;
      A = D; D = C; C = B; B = (B + ((F << s) | (F >>> (32 - s)))) | 0;
    }
    a0 = (a0 + A) | 0; b0 = (b0 + B) | 0; c0 = (c0 + C) | 0; d0 = (d0 + D) | 0;
  }
  const out = new Uint8Array(16), o = new DataView(out.buffer);
  o.setInt32(0, a0, true); o.setInt32(4, b0, true); o.setInt32(8, c0, true); o.setInt32(12, d0, true);
  return out;
}
export function rc4(clave, datos) {
  const S = new Uint8Array(256); for (let i = 0; i < 256; i++) S[i] = i;
  for (let i = 0, j = 0; i < 256; i++) { j = (j + S[i] + clave[i % clave.length]) & 255; const t = S[i]; S[i] = S[j]; S[j] = t; }
  const out = new Uint8Array(datos.length);
  for (let k = 0, i = 0, j = 0; k < datos.length; k++) {
    i = (i + 1) & 255; j = (j + S[i]) & 255; const t = S[i]; S[i] = S[j]; S[j] = t;
    out[k] = datos[k] ^ S[(S[i] + S[j]) & 255];
  }
  return out;
}

/** AES-CBC para descifrar. Con iv: datos sin relleno (UE/OE). Sin iv: los primeros 16 bytes son el iv y se quita el relleno PKCS#7. */
async function aesDescifrar(clave, datos, ivFijo) {
  let iv = ivFijo, c = datos;
  if (!iv) { if (datos.length < 32) return new Uint8Array(0); iv = datos.subarray(0, 16); c = datos.subarray(16); }
  c = c.subarray(0, c.length - (c.length % 16));
  if (!c.length) return new Uint8Array(0);
  const k = await crypto.subtle.importKey('raw', clave, 'AES-CBC', false, ['encrypt', 'decrypt']);
  if (!ivFijo) { try { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-CBC', iv }, k, c)); } catch { /* relleno raro: se sigue abajo */ } }
  // WebCrypto exige relleno válido: se agrega un bloque cifrado de relleno al final y luego se quita a mano.
  const ult = c.subarray(c.length - 16);
  const extra = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CBC', iv: ult }, k, new Uint8Array(16).fill(16))).subarray(0, 16);
  const p = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-CBC', iv }, k, unir(c, extra)));
  if (ivFijo) return p;
  const n = p[p.length - 1];
  return n >= 1 && n <= 16 && p.length >= n ? p.subarray(0, p.length - n) : p;
}

const PAD = Uint8Array.from([0x28, 0xBF, 0x4E, 0x5E, 0x4E, 0x75, 0x8A, 0x41, 0x64, 0x00, 0x4E, 0x56, 0xFF, 0xFA, 0x01, 0x08,
  0x2E, 0x2E, 0x00, 0xB6, 0xD0, 0x68, 0x3E, 0x80, 0x2F, 0x0C, 0xA9, 0xFE, 0x64, 0x53, 0x69, 0x7A]);
const rellenar = pw => unir(pw.subarray(0, 32), PAD).subarray(0, 32);
const iguales = (a, b, n) => { if (a.length < n || b.length < n) return false; for (let i = 0; i < n; i++) if (a[i] !== b[i]) return false; return true; };
const bytesDe = v => (v instanceof PDFString || v instanceof PDFHexString) ? v.asBytes() : new Uint8Array(0);
const num = (d, k, def) => { const v = d.lookup(PDFName.of(k)); return v && typeof v.asNumber === 'function' ? v.asNumber() : def; };
const nombre = (d, k) => { const v = d && d.lookup(PDFName.of(k)); return v instanceof PDFName ? v.decodeText() : null; };

export function crearOps3({ abrir, nuevo, texto, ErrorApp, GUARDAR }) {

  /* ======================= Quitar contraseña ======================= */

  // Se engancha al lector de pdf-lib: cada objeto se descifra en cuanto se lee, antes de abrir los flujos de objetos.
  const original = PDFParser.prototype.parseIndirectObject;
  const ENDOBJ = [101, 110, 100, 111, 98, 106];
  PDFParser.prototype.parseIndirectObject = async function () {
    const d = this.__descifrado;
    if (!d) return original.call(this);
    const ref = this.parseIndirectObjectHeader();
    this.skipWhitespaceAndComments();
    let obj = this.parseObject();
    this.skipWhitespaceAndComments();
    this.matchKeyword(ENDOBJ);
    if (obj instanceof PDFRawStream) {
      const tipo = nombre(obj.dict, 'Type');
      if (tipo === 'XRef') { PDFXRefStreamParser.forStream(obj).parseIntoContext(); return ref; }   // la tabla de referencias nunca va cifrada
      if (d.modo === 'leer') { if (tipo !== 'ObjStm') this.context.assign(ref, obj); return ref; }  // 1.ª pasada: solo hallar el diccionario de cifrado
      if (ref !== d.refEnc) obj = await d.flujo(obj, ref, tipo);
      if (tipo === 'ObjStm') { await PDFObjectStreamParser.forStream(obj, this.shouldWaitForTick).parseIntoContext(); return ref; }
    } else if (d.modo !== 'leer' && ref !== d.refEnc) obj = await d.objeto(obj, ref);
    this.context.assign(ref, obj);
    return ref;
  };
  const leer = async (bytes, descifrado) => {
    const p = PDFParser.forBytesWithOptions(bytes, Infinity, false, false);
    p.__descifrado = descifrado;
    return p.parseDocument();
  };

  /** Lee el diccionario de cifrado sin descifrar nada. */
  async function datosCifrado(bytes) {
    let ctx;
    try { ctx = await leer(bytes, { modo: 'leer' }); } catch { throw new ErrorApp('danado', 'No se pudo leer este PDF. Puede estar dañado o no ser un PDF real.'); }
    const tr = ctx.trailerInfo;
    const refEnc = tr.Encrypt instanceof PDFRef ? tr.Encrypt : null;
    const enc = tr.Encrypt ? ctx.lookup(tr.Encrypt) : null;
    if (!(enc instanceof PDFDict)) return null;
    const filtro = nombre(enc, 'Filter');
    if (filtro !== 'Standard') throw new ErrorApp('cifrado', 'Este PDF usa un cifrado con certificado digital. Solo se puede abrir con ese certificado en Adobe Acrobat.');
    const V = num(enc, 'V', 0), R = num(enc, 'R', 2), P = num(enc, 'P', -1) | 0;
    const ids = tr.ID ? ctx.lookup(tr.ID) : null;
    const id0 = ids instanceof PDFArray && ids.size() ? bytesDe(ids.lookup(0)) : new Uint8Array(0);
    const em = enc.lookup(PDFName.of('EncryptMetadata'));
    const cifraMeta = !(em && em.toString() === 'false');
    // Métodos de cadena y de flujo
    let mStr = 'rc4', mStm = 'rc4', largo = V === 1 ? 5 : Math.max(5, Math.min(16, num(enc, 'Length', 40) / 8));
    if (V >= 4) {
      const cf = enc.lookup(PDFName.of('CF'));
      const metodo = n => {
        if (!n || n === 'Identity') return 'ninguno';
        const f = cf instanceof PDFDict ? cf.lookup(PDFName.of(n)) : null;
        const cfm = nombre(f, 'CFM');
        if (f instanceof PDFDict && V === 4) { const L = num(f, 'Length', 16); largo = L > 32 ? L / 8 : L || 16; }
        return { V2: 'rc4', AESV2: 'aes128', AESV3: 'aes256', None: 'ninguno' }[cfm] || (V >= 5 ? 'aes256' : 'rc4');
      };
      mStr = metodo(nombre(enc, 'StrF') || 'Identity'); mStm = metodo(nombre(enc, 'StmF') || 'Identity');
    }
    if (V >= 4 && largo < 5) largo = 16;
    const etiqueta = V >= 5 ? 'AES de 256 bits' : (mStm === 'aes128' || mStr === 'aes128') ? 'AES de 128 bits' : `RC4 de ${largo * 8} bits`;
    return { V, R, P, O: bytesDe(enc.lookup(PDFName.of('O'))), U: bytesDe(enc.lookup(PDFName.of('U'))),
      OE: bytesDe(enc.lookup(PDFName.of('OE'))), UE: bytesDe(enc.lookup(PDFName.of('UE'))),
      id0, cifraMeta, mStr, mStm, largo, refEnc, etiqueta,
      permisos: { imprimir: !!(P & 0x4), copiar: !!(P & 0x10), editar: !!(P & 0x8) } };
  }

  /* --- Llave del archivo (algoritmos 2, 6, 7 y 2.A de ISO 32000) --- */
  function llaveRC4(e, pw) {
    const pe = new Uint8Array(4); new DataView(pe.buffer).setInt32(0, e.P, true);
    let hsh = md5(unir(rellenar(pw), e.O.subarray(0, 32), pe, e.id0, e.R >= 4 && !e.cifraMeta ? Uint8Array.of(255, 255, 255, 255) : new Uint8Array(0)));
    const n = e.R === 2 ? 5 : e.largo;
    if (e.R >= 3) for (let i = 0; i < 50; i++) hsh = md5(hsh.subarray(0, n));
    return hsh.subarray(0, n);
  }
  function validaUsuario(e, llave) {
    if (e.R === 2) return iguales(rc4(llave, PAD), e.U, 32);
    let x = rc4(llave, md5(unir(PAD, e.id0)));
    for (let i = 1; i <= 19; i++) x = rc4(llave.map(b => b ^ i), x);
    return iguales(x, e.U, 16);
  }
  function usuarioDesdeDuenio(e, pw) {
    let hsh = md5(rellenar(pw));
    const n = e.R === 2 ? 5 : e.largo;
    if (e.R >= 3) for (let i = 0; i < 50; i++) hsh = md5(hsh);
    const k = hsh.subarray(0, n);
    let u = e.O.subarray(0, 32);
    if (e.R === 2) u = rc4(k, u);
    else for (let i = 19; i >= 0; i--) u = rc4(k.map(b => b ^ i), u);
    return u;
  }
  const latin = s => Uint8Array.from(Array.from(s), ch => ch.charCodeAt(0) & 255);
  async function llave(e, clave) {
    if (e.R >= 5) {
      const pw = new TextEncoder().encode(String(clave).normalize('NFKC')).subarray(0, 127);
      const H = (sal, extra) => e.R === 5 ? crypto.subtle.digest('SHA-256', unir(pw, sal, extra)).then(b => new Uint8Array(b)) : hash2B(pw, sal, extra);
      const U48 = e.U.subarray(0, 48), vacio = new Uint8Array(0), cero = new Uint8Array(16);
      if (iguales(await H(e.O.subarray(32, 40), U48), e.O, 32)) return aesDescifrar((await H(e.O.subarray(40, 48), U48)).subarray(0, 32), e.OE.subarray(0, 32), cero);
      if (iguales(await H(e.U.subarray(32, 40), vacio), e.U, 32)) return aesDescifrar((await H(e.U.subarray(40, 48), vacio)).subarray(0, 32), e.UE.subarray(0, 32), cero);
      return null;
    }
    const s = String(clave);
    const variantes = [/^[\u0000-\u00FF]*$/.test(s) ? latin(s) : new TextEncoder().encode(s)];
    for (const pw of variantes) {
      const k1 = llaveRC4(e, pw);
      if (validaUsuario(e, k1)) return k1;
      const k2 = llaveRC4(e, usuarioDesdeDuenio(e, pw));
      if (validaUsuario(e, k2)) return k2;
    }
    return null;
  }

  function descifrador(e, k, refEnc) {
    const llaveObj = (ref, aes) => {
      const n = ref.objectNumber, g = ref.generationNumber;
      const b = unir(k, Uint8Array.of(n & 255, (n >> 8) & 255, (n >> 16) & 255, g & 255, (g >> 8) & 255), aes ? Uint8Array.of(0x73, 0x41, 0x6C, 0x54) : new Uint8Array(0));
      return md5(b).subarray(0, Math.min(k.length + 5, 16));
    };
    const aplicar = async (metodo, ref, datos) => {
      if (metodo === 'ninguno') return datos;
      if (metodo === 'aes256') return aesDescifrar(k, datos);
      if (metodo === 'aes128') return aesDescifrar(llaveObj(ref, true), datos);
      return rc4(llaveObj(ref, false), datos);
    };
    async function recorrer(o, ref) {
      if (o instanceof PDFString || o instanceof PDFHexString) return PDFHexString.of(hex(await aplicar(e.mStr, ref, o.asBytes())));
      if (o instanceof PDFDict) {
        const firma = nombre(o, 'Type') === 'Sig' || o.has(PDFName.of('ByteRange'));
        for (const [clave, v] of o.entries()) {
          if (firma && clave.decodeText() === 'Contents') continue;   // el contenido de una firma digital no se cifra
          if (v instanceof PDFString || v instanceof PDFHexString || v instanceof PDFDict || v instanceof PDFArray) o.set(clave, await recorrer(v, ref));
        }
      } else if (o instanceof PDFArray) {
        for (let i = 0; i < o.size(); i++) { const v = o.get(i); if (v instanceof PDFString || v instanceof PDFHexString || v instanceof PDFDict || v instanceof PDFArray) o.set(i, await recorrer(v, ref)); }
      }
      return o;
    }
    return {
      modo: 'descifrar', refEnc,
      objeto: (o, ref) => recorrer(o, ref),
      async flujo(s, ref, tipo) {
        await recorrer(s.dict, ref);
        if (tipo === 'Metadata' && !e.cifraMeta) return s;
        const filtros = s.dict.lookup(PDFName.of('Filter'));
        if (filtros instanceof PDFName && filtros.decodeText() === 'Crypt') return s;
        return PDFRawStream.of(s.dict, await aplicar(e.mStm, ref, s.contents));
      },
    };
  }

  async function infoCifrado({ archivo }) {
    const e = await datosCifrado(archivo);
    if (!e) return { cifrado: false };
    if (e.V < 1 || e.V === 3 || e.V > 5 || e.R < 2 || e.R > 6) throw new ErrorApp('cifrado', 'Este PDF usa un cifrado que la app todavía no conoce.');
    const sinClave = !!(await llave(e, ''));
    return { cifrado: true, necesitaClave: !sinClave, metodo: e.etiqueta, permisos: e.permisos };
  }

  async function desproteger({ archivo, clave = '' }) {
    const e = await datosCifrado(archivo);
    if (!e) throw new ErrorApp('sincifrar', 'Este PDF no tiene contraseña ni restricciones.');
    const k = await llave(e, clave);
    if (!k) throw new ErrorApp('clave', clave ? 'La contraseña no es correcta. Revisa mayúsculas y acentos.' : 'Este PDF pide contraseña para abrirse. Escríbela arriba.');
    let ctx;
    try { ctx = await leer(archivo, descifrador(e, k, e.refEnc)); }
    catch { throw new ErrorApp('danado', 'La contraseña es correcta, pero no se pudo leer el contenido del PDF.'); }
    delete ctx.trailerInfo.Encrypt;
    if (e.refEnc) ctx.delete(e.refEnc);
    const doc = new PDFDocument(ctx, true, false);
    if (!doc.getPageCount()) throw new ErrorApp('danado', 'No se encontraron páginas después de quitar la contraseña.');
    return doc.save({ ...GUARDAR, updateFieldAppearances: false });
  }

  /* ======================= Tachar de forma definitiva ======================= */
  const latin1 = new TextDecoder('latin1');
  /** Nombres de imágenes y formularios (XObject) que la página sí dibuja con el operador «Do». */
  function usados(pag) {
    const ctx = pag.doc.context, n = new Set();
    let conts = pag.node.Contents();
    if (!conts) return n;
    const lista = conts instanceof PDFArray ? conts.asArray().map(r => ctx.lookup(r)) : [conts];
    for (const s of lista) {
      if (!(s instanceof PDFRawStream)) return null;
      let txt;
      try { txt = latin1.decode(decodePDFRawStream(s).decode()); } catch { return null; }
      for (const m of txt.matchAll(/\/([^\s/[\]()<>{}%]+)\s+Do\b/g)) n.add(m[1].replace(/#([0-9a-fA-F]{2})/g, (_, x) => String.fromCharCode(parseInt(x, 16))));
    }
    return n;
  }

  /** Borra los objetos a los que ya no llega nada desde el catálogo (pdf-lib guarda todo lo copiado, aunque nadie lo use). */
  function podar(doc) {
    const ctx = doc.context, vivos = new Set(), pila = [];
    const visitar = o => {
      if (o instanceof PDFRef) { if (!vivos.has(o)) { vivos.add(o); pila.push(o); } }
      else if (o instanceof PDFDict) { for (const [, v] of o.entries()) visitar(v); }
      else if (o instanceof PDFArray) { for (const v of o.asArray()) visitar(v); }
      else if (o && o.dict instanceof PDFDict) visitar(o.dict);
    };
    visitar(ctx.trailerInfo.Root); visitar(ctx.trailerInfo.Info);
    while (pila.length) visitar(ctx.lookup(pila.pop()));
    let n = 0;
    for (const [ref] of ctx.enumerateIndirectObjects()) if (!vivos.has(ref)) { ctx.delete(ref); n++; }
    return n;
  }

  async function tachar({ archivo, paginas }, avance) {
    const src = await abrir(archivo);
    const out = await nuevo();
    const total = src.getPageCount(), tachadas = new Map(paginas.map(p => [p.n, p]));
    const conservar = src.getPageIndices().filter(i => !tachadas.has(i));
    const copias = new Map((await out.copyPages(src, conservar)).map((p, k) => [conservar[k], p]));
    let sinLimpiar = 0;
    for (let i = 0; i < total; i++) {
      const t = tachadas.get(i);
      if (t) {
        const img = await out.embedJpg(t.bytes);
        const pag = out.addPage([t.anchoPt, t.altoPt]);
        pag.drawImage(img, { x: 0, y: 0, width: t.anchoPt, height: t.altoPt });
      } else {
        const pag = out.addPage(copias.get(i));
        // Quita de los recursos las imágenes que esta página no dibuja (pueden venir compartidas con una hoja tachada).
        const res = pag.node.Resources();
        const xo = res && res.lookup(PDFName.of('XObject'));
        if (xo instanceof PDFDict) {
          const u = usados(pag);
          if (!u) sinLimpiar++;
          else {
            const limpio = out.context.obj({});
            for (const [k, v] of xo.entries()) if (u.has(k.decodeText())) limpio.set(k, v);
            const r2 = res.clone(out.context); r2.set(PDFName.of('XObject'), limpio);
            pag.node.set(PDFName.of('Resources'), r2);
          }
        }
      }
      avance(i + 1, total);
    }
    await out.flush();
    podar(out);
    return { bytes: await out.save(GUARDAR), sinLimpiar };
  }

  /* ======================= Informe de comparación ======================= */
  const MARINO = rgb(0.075, 0.204, 0.298), GRIS = rgb(0.294, 0.353, 0.388), ROJO = rgb(0.706, 0.137, 0.094), VERDE = rgb(0.118, 0.478, 0.298);
  async function reporteComparar({ nombreA, nombreB, paginas, fecha }, avance) {
    const doc = await nuevo();
    const f = await doc.embedFont(StandardFonts.Helvetica), fb = await doc.embedFont(StandardFonts.HelveticaBold);
    const W = 612, H = 792, M = 48, ancho = W - 2 * M;
    const partir = (t, fuente, tam, max) => {
      const palabras = texto(t).split(/\s+/).filter(Boolean), lineas = []; let l = '';
      for (const p of palabras) {
        const prueba = l ? l + ' ' + p : p;
        if (fuente.widthOfTextAtSize(prueba, tam) <= max) l = prueba;
        else { if (l) lineas.push(l); l = p; while (fuente.widthOfTextAtSize(l, tam) > max && l.length > 1) { let c = l.length; while (c > 1 && fuente.widthOfTextAtSize(l.slice(0, c), tam) > max) c--; lineas.push(l.slice(0, c)); l = l.slice(c); } }
      }
      if (l) lineas.push(l);
      return lineas;
    };
    let pag, y;
    const hoja = () => { pag = doc.addPage([W, H]); y = H - M; };
    const linea = (t, { fuente = f, tam = 10, color = MARINO, sangria = 0, espacio = 4 } = {}) => {
      for (const l of partir(t, fuente, tam, ancho - sangria)) {
        if (y - tam < M) hoja();
        pag.drawText(l, { x: M + sangria, y: y - tam, size: tam, font: fuente, color });
        y -= tam + espacio;
      }
    };
    // Portada con el resumen
    hoja();
    linea('Comparación de PDF', { fuente: fb, tam: 20, espacio: 10 });
    linea(`Versión anterior: ${nombreA}`, { color: GRIS });
    linea(`Versión nueva: ${nombreB}`, { color: GRIS });
    linea(`Fecha: ${fecha}`, { color: GRIS, espacio: 14 });
    const conCambios = paginas.filter(p => p.estado !== 'igual');
    linea(conCambios.length ? `Hay cambios en ${conCambios.length} de ${paginas.length} páginas.` : 'No se encontraron diferencias: el texto y el aspecto de las páginas coinciden.', { fuente: fb, tam: 12, espacio: 10 });
    for (const p of paginas) {
      const r = p.estado === 'igual' ? 'sin cambios' : p.estado === 'nueva' ? 'página nueva' : p.estado === 'quitada' ? 'se quitó en la versión nueva'
        : `${p.zonas} zona(s) con cambios visuales${p.quitado.length || p.agregado.length ? `, ${p.quitado.length} texto(s) quitado(s) y ${p.agregado.length} agregado(s)` : ''}`;
      linea(`Página ${p.n}: ${r}`, { sangria: 8, color: p.estado === 'igual' ? GRIS : MARINO });
    }
    linea('Las zonas marcadas en rojo son las que cambiaron. Los textos se comparan palabra por palabra; un escaneo sin texto solo se compara por imagen.', { tam: 9, color: GRIS, espacio: 3 });
    // Una hoja por página con cambios
    for (let k = 0; k < conCambios.length; k++) {
      const p = conCambios[k];
      hoja();
      linea(`Página ${p.n}`, { fuente: fb, tam: 16, espacio: 8 });
      if (p.imagen) {
        const img = await doc.embedJpg(p.imagen);
        const esc = Math.min(ancho / img.width, 440 / img.height);
        const w = img.width * esc, hh = img.height * esc;
        pag.drawImage(img, { x: M + (ancho - w) / 2, y: y - hh, width: w, height: hh });
        pag.drawRectangle({ x: M + (ancho - w) / 2, y: y - hh, width: w, height: hh, borderColor: rgb(0.85, 0.88, 0.88), borderWidth: 1 });
        y -= hh + 14;
      }
      if (p.estado === 'nueva') linea('Esta página solo existe en la versión nueva.', { fuente: fb });
      if (p.estado === 'quitada') linea('Esta página estaba en la versión anterior y ya no está en la nueva.', { fuente: fb });
      if (p.tamDistinto) linea('El tamaño de la hoja cambió entre las versiones.', { color: GRIS });
      if (p.quitado.length) { linea('Se quitó:', { fuente: fb, color: ROJO }); for (const t of p.quitado) linea(`– ${t}`, { sangria: 10, color: ROJO }); }
      if (p.agregado.length) { linea('Se agregó:', { fuente: fb, color: VERDE }); for (const t of p.agregado) linea(`+ ${t}`, { sangria: 10, color: VERDE }); }
      if (p.mas) linea(`… y ${p.mas} cambios de texto más en esta página.`, { color: GRIS });
      avance(k + 1, conCambios.length);
    }
    return doc.save(GUARDAR);
  }

  return { infoCifrado, desproteger, tachar, reporteComparar };
}
