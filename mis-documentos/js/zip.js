// ZIP mínimo sin compresión (método «store»): junta varios archivos en una sola descarga. Sin dependencias.
const TABLA = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = TABLA[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

/** archivos: [{ nombre, bytes:Uint8Array }] → Blob application/zip */
export function crearZip(archivos) {
  const enc = new TextEncoder();
  const partes = [], central = [];
  let desplazamiento = 0;
  const vistos = new Set();
  for (const a of archivos) {
    let nombre = a.nombre;
    for (let k = 2; vistos.has(nombre); k++) nombre = a.nombre.replace(/(\.[^.]*)?$/, `-${k}$1`);
    vistos.add(nombre);
    const n = enc.encode(nombre), crc = crc32(a.bytes), tam = a.bytes.length;
    const loc = new DataView(new ArrayBuffer(30));
    loc.setUint32(0, 0x04034B50, true); loc.setUint16(4, 20, true); loc.setUint16(6, 0x0800, true);
    loc.setUint32(14, crc, true); loc.setUint32(18, tam, true); loc.setUint32(22, tam, true); loc.setUint16(26, n.length, true);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014B50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint16(8, 0x0800, true);
    cen.setUint32(16, crc, true); cen.setUint32(20, tam, true); cen.setUint32(24, tam, true); cen.setUint16(28, n.length, true);
    cen.setUint32(42, desplazamiento, true);
    partes.push(loc, n, a.bytes);
    central.push(cen, n);
    desplazamiento += 30 + n.length + tam;
  }
  const tamCentral = central.reduce((s, p) => s + p.byteLength, 0);
  const fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054B50, true); fin.setUint16(8, archivos.length, true); fin.setUint16(10, archivos.length, true);
  fin.setUint32(12, tamCentral, true); fin.setUint32(16, desplazamiento, true);
  return new Blob([...partes, ...central, fin], { type: 'application/zip' });
}
