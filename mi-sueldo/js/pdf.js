// Lee el texto de un PDF en el dispositivo con pdf.js de Mozilla (vendor/pdfjs, v6.5.438).
// El archivo y su contraseña nunca salen del dispositivo ni se guardan: solo se devuelven sus renglones de texto.

const MAX_PDF = 10 * 1024 * 1024; // 10 MB
const MAX_PAGINAS = 50;
const MAX_PIEZAS = 20000; // por página
const base = new URL('../vendor/pdfjs/', import.meta.url);

/** Agrupa las piezas de texto de una página en renglones según su altura (y), de arriba abajo. */
function renglonesDePagina(items) {
  const piezas = items.filter((it) => typeof it.str === 'string' && it.str.trim() && Array.isArray(it.transform))
    .slice(0, MAX_PIEZAS)
    .map((it) => ({ s: it.str.slice(0, 500), x: +it.transform[4] || 0, x2: (+it.transform[4] || 0) + (+it.width || 0), y: +it.transform[5] || 0, h: Math.abs(+it.transform[3]) || 8 }));
  piezas.sort((a, b) => b.y - a.y || a.x - b.x);
  const renglones = [];
  for (const p of piezas) {
    const r = renglones[renglones.length - 1];
    if (r && Math.abs(r.y - p.y) <= Math.max(2, Math.min(r.h, p.h) * 0.5)) r.piezas.push(p);
    else renglones.push({ y: p.y, h: p.h, piezas: [p] });
  }
  for (const r of renglones) {
    r.piezas.sort((a, b) => a.x - b.x);
    // Une piezas pegadas (el PDF parte palabras en varias piezas)
    const unidas = [];
    for (const p of r.piezas) {
      const u = unidas[unidas.length - 1];
      if (u && p.x - u.x2 < Math.max(1.5, p.h * 0.25)) { u.s += (p.x - u.x2 > p.h * 0.1 ? ' ' : '') + p.s; u.x2 = p.x2; } else unidas.push({ ...p });
    }
    r.piezas = unidas.map(({ s, x, x2 }) => ({ s, x, x2 }));
  }
  return renglones.map(({ piezas: ps }) => ({ piezas: ps }));
}

/**
 * Devuelve los renglones de texto de todas las páginas.
 * pedirContrasena(incorrecta: boolean) → Promise<string|null>: null cancela.
 */
export async function renglonesDePDF(archivo, { pedirContrasena, alProgreso = () => {} } = {}) {
  if (!archivo) throw new Error('Elige un archivo PDF.');
  if (archivo.size > MAX_PDF) throw new Error('El PDF es muy grande (más de 10 MB).');
  const datos = new Uint8Array(await archivo.arrayBuffer());
  const cabecera = new TextDecoder('latin1').decode(datos.subarray(0, 1024));
  if (!cabecera.includes('%PDF-')) throw new Error('Ese archivo no es un PDF.');
  const pdfjs = await import('../vendor/pdfjs/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', base).href;
  const tarea = pdfjs.getDocument({
    data: datos,
    disableFontFace: true, // no se cargan fuentes del PDF en la página
    useSystemFonts: false,
    enableXfa: false, // sin formularios XFA
    disableAutoFetch: true,
    disableStream: true,
    useWasm: false, // solo se lee texto: no hace falta decodificar imágenes
    verbosity: 0,
  });
  let cancelado = false;
  tarea.onPassword = (responder, razon) => {
    if (!pedirContrasena) { cancelado = true; tarea.destroy(); return; }
    pedirContrasena(razon === pdfjs.PasswordResponses.INCORRECT_PASSWORD).then((clave) => {
      if (clave === null || clave === undefined) { cancelado = true; tarea.destroy(); } else responder(String(clave).slice(0, 128));
    });
  };
  let doc;
  try { doc = await tarea.promise; } catch (err) {
    if (cancelado) throw new Error('Se canceló la apertura del PDF.');
    throw new Error(/password/i.test(err?.name || '') ? 'El PDF necesita contraseña.' : 'No pudimos abrir ese PDF. Puede estar dañado.');
  }
  try {
    if (doc.numPages > MAX_PAGINAS) throw new Error(`El PDF tiene demasiadas páginas (más de ${MAX_PAGINAS}).`);
    const renglones = [];
    for (let n = 1; n <= doc.numPages; n++) {
      alProgreso(n / doc.numPages);
      const pagina = await doc.getPage(n);
      const contenido = await pagina.getTextContent();
      for (const r of renglonesDePagina(contenido.items)) { r.pagina = n; renglones.push(r); }
      pagina.cleanup();
      if (renglones.length > 20000) break;
    }
    return renglones;
  } finally {
    await tarea.destroy(); // libera el worker y la copia del archivo
  }
}
