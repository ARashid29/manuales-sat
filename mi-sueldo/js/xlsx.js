// Lectura y escritura de Excel (.xlsx) sin dependencias. Todo ocurre en el dispositivo.
// Lectura: ZIP (stored o deflate con DecompressionStream) + XML con DOMParser (sin ejecutar nada).
// Escritura: ZIP sin compresión con CRC-32, estilos propios de la app.

const MAX_DESCOMPRIMIDO = 30 * 1024 * 1024; // límite total al descomprimir (evita "bombas zip")
const MAX_ENTRADAS = 2000;

// ---------------- ZIP ----------------
function leerZip(buf) {
  const v = new DataView(buf), u8 = new Uint8Array(buf);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('No es un archivo de Excel válido.');
  const n = v.getUint16(eocd + 10, true), inicio = v.getUint32(eocd + 16, true);
  if (n > MAX_ENTRADAS) throw new Error('El archivo tiene demasiadas partes.');
  const dec = new TextDecoder();
  const entradas = new Map();
  let p = inicio, total = 0;
  for (let k = 0; k < n; k++) {
    if (p + 46 > buf.byteLength || v.getUint32(p, true) !== 0x02014b50) throw new Error('El archivo de Excel está dañado.');
    const metodo = v.getUint16(p + 10, true), comp = v.getUint32(p + 20, true), tam = v.getUint32(p + 24, true);
    const ln = v.getUint16(p + 28, true), le = v.getUint16(p + 30, true), lc = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
    const nombre = dec.decode(u8.subarray(p + 46, p + 46 + ln));
    total += tam;
    if (total > MAX_DESCOMPRIMIDO) throw new Error('El archivo de Excel es demasiado grande.');
    entradas.set(nombre, { metodo, comp, tam, off });
    p += 46 + ln + le + lc;
  }
  return {
    nombres: [...entradas.keys()],
    async texto(nombre) {
      const e = entradas.get(nombre); if (!e) return null;
      if (v.getUint32(e.off, true) !== 0x04034b50) throw new Error('El archivo de Excel está dañado.');
      const datos = e.off + 30 + v.getUint16(e.off + 26, true) + v.getUint16(e.off + 28, true);
      const crudo = u8.subarray(datos, datos + e.comp);
      if (e.metodo === 0) return dec.decode(crudo);
      if (e.metodo !== 8) throw new Error('Formato de compresión no compatible.');
      const ds = new Blob([crudo]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      const r = ds.getReader(), partes = []; let lon = 0;
      for (;;) { const { done, value } = await r.read(); if (done) break; lon += value.length; if (lon > e.tam + 1024 || lon > MAX_DESCOMPRIMIDO) { r.cancel(); throw new Error('El archivo de Excel es demasiado grande.'); } partes.push(value); }
      const out = new Uint8Array(lon); let o = 0; for (const x of partes) { out.set(x, o); o += x.length; }
      return dec.decode(out);
    },
  };
}

const xml = (t) => new DOMParser().parseFromString(t, 'application/xml');
const hijos = (el, nombre) => [...el.getElementsByTagName(nombre)];
function colIndice(ref) { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; }
const pad2 = (n) => String(n).padStart(2, '0');
function serialAFecha(s) { const d = new Date(Math.round((+s - 25569) * 86400000)); return `${pad2(d.getUTCDate())}/${pad2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`; }

/** Lee la primera hoja de un .xlsx y devuelve filas de texto (como parseCSV). Fechas como dd/mm/aaaa. */
export async function leerXLSX(buf) {
  const z = leerZip(buf);
  const compartidos = [];
  const ss = await z.texto('xl/sharedStrings.xml');
  if (ss) for (const si of hijos(xml(ss), 'si')) compartidos.push(hijos(si, 't').map((t) => t.textContent).join(''));
  // Estilos: qué formatos de celda son fechas
  const esFecha = [];
  const st = await z.texto('xl/styles.xml');
  if (st) {
    const d = xml(st), propios = {};
    for (const f of hijos(d, 'numFmt')) propios[f.getAttribute('numFmtId')] = f.getAttribute('formatCode') || '';
    const xfs = d.getElementsByTagName('cellXfs')[0];
    if (xfs) for (const xf of hijos(xfs, 'xf')) {
      const id = +xf.getAttribute('numFmtId');
      const cod = (propios[id] || '').replace(/"[^"]*"|\[[^\]]*\]/g, '').toLowerCase();
      esFecha.push((id >= 14 && id <= 22) || (id >= 45 && id <= 47) || (/[dy]/.test(cod) && /m/.test(cod)));
    }
  }
  const hoja = z.nombres.filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort((a, b) => parseInt(a.match(/\d+/)) - parseInt(b.match(/\d+/)))[0];
  if (!hoja) throw new Error('El archivo de Excel no tiene hojas.');
  const doc = xml(await z.texto(hoja));
  if (doc.getElementsByTagName('parsererror').length) throw new Error('No se pudo leer la hoja de Excel.');
  const filas = [];
  for (const row of hijos(doc, 'row').slice(0, 100000)) {
    const f = [];
    for (const c of hijos(row, 'c')) {
      const i = c.getAttribute('r') ? colIndice(c.getAttribute('r')) : f.length;
      if (i > 200) continue;
      const t = c.getAttribute('t'), vEl = c.getElementsByTagName('v')[0];
      let val = vEl ? vEl.textContent : '';
      if (t === 's') val = compartidos[+val] ?? '';
      else if (t === 'inlineStr') val = hijos(c, 't').map((x) => x.textContent).join('');
      else if (t === 'b') val = val === '1' ? 'VERDADERO' : 'FALSO';
      else if (!t || t === 'n') { if (val !== '' && esFecha[+c.getAttribute('s') || 0]) val = serialAFecha(val); }
      while (f.length < i) f.push('');
      f[i] = String(val).slice(0, 500);
    }
    filas.push(f);
  }
  return filas.filter((f) => f.some((x) => String(x).trim() !== ''));
}

// ---------------- Escritura ----------------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8) { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

function zip(archivos) {
  const enc = new TextEncoder(), partes = [], central = [];
  let off = 0;
  for (const [nombre, contenido] of archivos) {
    const n = enc.encode(nombre), d = enc.encode(contenido), crc = crc32(d);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
    h.setUint32(14, crc, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, n.length, true);
    partes.push(new Uint8Array(h.buffer), n, d);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
    c.setUint32(16, crc, true); c.setUint32(20, d.length, true); c.setUint32(24, d.length, true); c.setUint16(28, n.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), n);
    off += 30 + n.length + d.length;
  }
  const tamCentral = central.reduce((a, x) => a + x.length, 0);
  const fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true); fin.setUint16(8, archivos.length, true); fin.setUint16(10, archivos.length, true);
  fin.setUint32(12, tamCentral, true); fin.setUint32(16, off, true);
  return new Blob([...partes, ...central, new Uint8Array(fin.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

const escXML = (s) => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const letra = (i) => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };

/**
 * Estilos (índice → uso). Colores de la app: índigo #4338ca, durazno #fdba74, fondo suave #eef2ff / #fff7ed.
 * 0 normal · 1 título · 2 encabezado · 3 moneda · 4 porcentaje · 5 fecha · 6 total (moneda, negrita, fondo durazno)
 * 7 nota (gris, cursiva) · 8 moneda en rojo · 9 moneda en verde · 10 subtítulo · 11 texto negrita · 12 fila alterna texto · 13 fila alterna moneda
 */
export const EST = { normal: 0, titulo: 1, encabezado: 2, moneda: 3, porcentaje: 4, fecha: 5, total: 6, nota: 7, rojo: 8, verde: 9, subtitulo: 10, negrita: 11, altTexto: 12, altMoneda: 13 };
const ESTILOS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00;[Red]-&quot;$&quot;#,##0.00"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/></numFmts>
<fonts count="7">
<font><sz val="11"/><color rgb="FF1E1B4B"/><name val="Calibri"/></font>
<font><b/><sz val="18"/><color rgb="FF4338CA"/><name val="Calibri"/></font>
<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
<font><i/><sz val="10"/><color rgb="FF6B7280"/><name val="Calibri"/></font>
<font><sz val="11"/><color rgb="FFB91C1C"/><name val="Calibri"/></font>
<font><sz val="11"/><color rgb="FF15803D"/><name val="Calibri"/></font>
<font><b/><sz val="13"/><color rgb="FF4338CA"/><name val="Calibri"/></font>
</fonts>
<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF4338CA"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFFED7AA"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFEEF2FF"/></patternFill></fill></fills>
<borders count="2"><border/><border><bottom style="thin"><color rgb="FFC7D2FE"/></bottom></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="14">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="2" borderId="0" applyFont="1" applyFill="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="10" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="164" fontId="0" fillId="3" borderId="0" applyNumberFormat="1" applyFill="1"><alignment horizontal="right"/></xf>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" applyFont="1"><alignment wrapText="1" vertical="top"/></xf>
<xf numFmtId="164" fontId="4" fillId="0" borderId="1" applyNumberFormat="1" applyFont="1" applyBorder="1"/>
<xf numFmtId="164" fontId="5" fillId="0" borderId="1" applyNumberFormat="1" applyFont="1" applyBorder="1"/>
<xf numFmtId="0" fontId="6" fillId="0" borderId="0" applyFont="1"/>
<xf numFmtId="0" fontId="0" fillId="3" borderId="0" applyFill="1"><alignment wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="4" borderId="1" applyFill="1" applyBorder="1"><alignment wrapText="1"/></xf>
<xf numFmtId="164" fontId="0" fillId="4" borderId="1" applyNumberFormat="1" applyFill="1" applyBorder="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

function fechaASerial(iso) { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000 + 25569; }

/**
 * Celda: string, número, null, o { v, s (estilo), f (fórmula sin '=') }. Las fechas: { v: 'aaaa-mm-dd', s: EST.fecha }.
 * Los textos que empiezan con = + - @ se guardan como texto (nunca como fórmula): evita inyección.
 */
function celdaXML(c, ref) {
  if (c === null || c === undefined || c === '') return '';
  const o = typeof c === 'object' ? c : { v: c };
  const s = o.s ? ` s="${o.s}"` : '';
  if (o.f) return `<c r="${ref}"${s}><f>${escXML(o.f)}</f></c>`;
  if (o.s === EST.fecha && typeof o.v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.v)) return `<c r="${ref}"${s}><v>${fechaASerial(o.v)}</v></c>`;
  if (typeof o.v === 'number' && Number.isFinite(o.v)) return `<c r="${ref}"${s}><v>${o.v}</v></c>`;
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${escXML(String(o.v).slice(0, 32000))}</t></is></c>`;
}

/**
 * hojas: [{ nombre, anchos: [n...], filas: [[celda...]], combinar: ['A1:D1'], fijarFila: n, altoFilas: {fila: alto} }]
 */
export function crearXLSX(hojas, { titulo = 'Mi Sueldo' } = {}) {
  const archivos = [];
  const nombres = hojas.map((h, i) => (h.nombre || `Hoja${i + 1}`).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31));
  archivos.push(['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>${hojas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`]);
  archivos.push(['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`]);
  archivos.push(['docProps/core.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${escXML(titulo)}</dc:title><dc:creator>Mi Sueldo</dc:creator></cp:coreProperties>`]);
  archivos.push(['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${nombres.map((n, i) => `<sheet name="${escXML(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`]);
  archivos.push(['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${hojas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${hojas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`]);
  archivos.push(['xl/styles.xml', ESTILOS]);
  hojas.forEach((h, i) => {
    const filas = h.filas.map((f, r) => `<row r="${r + 1}"${h.altoFilas?.[r + 1] ? ` ht="${h.altoFilas[r + 1]}" customHeight="1"` : ''}>${f.map((c, k) => celdaXML(c, `${letra(k)}${r + 1}`)).join('')}</row>`).join('');
    const vista = h.fijarFila ? `<sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="${h.fijarFila}" topLeftCell="A${h.fijarFila + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` : '<sheetViews><sheetView workbookViewId="0" showGridLines="0"/></sheetViews>';
    const cols = h.anchos?.length ? `<cols>${h.anchos.map((w, k) => `<col min="${k + 1}" max="${k + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
    const merges = h.combinar?.length ? `<mergeCells count="${h.combinar.length}">${h.combinar.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '';
    archivos.push([`xl/worksheets/sheet${i + 1}.xml`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${vista}${cols}<sheetData>${filas}</sheetData>${merges}</worksheet>`]);
  });
  return zip(archivos);
}
