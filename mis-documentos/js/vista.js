// Lectura y dibujo de PDF con pdf.js (Mozilla): miniaturas, páginas a imagen y compresión con pérdida.
// Seguridad: sin eval, sin scripts del PDF, sin WebAssembly (usa los respaldos JS), sin peticiones externas.
import * as pdfjs from '../vendor/pdf.min.js';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdf.worker.min.js', import.meta.url).href;
const BASE = new URL('../vendor/', import.meta.url).href;

/** Abre un PDF para dibujarlo. Copia los bytes porque pdf.js se queda con el búfer. */
export async function abrir(bytes) {
  const tarea = pdfjs.getDocument({
    data: bytes.slice(0),
    isEvalSupported: false,
    enableXfa: false,
    useWasm: false,
    wasmUrl: BASE + 'wasm/',
    standardFontDataUrl: BASE + 'standard_fonts/',
    useSystemFonts: false,
    stopAtErrors: false,
    verbosity: 0,
  });
  try {
    return await tarea.promise;
  } catch (e) {
    if (e && e.name === 'PasswordException') throw Object.assign(new Error('Este PDF tiene contraseña. Quítasela y vuelve a intentarlo.'), { codigo: 'cifrado' });
    throw Object.assign(new Error('No se pudo leer este PDF. Puede estar dañado o no ser un PDF real.'), { codigo: 'danado' });
  }
}

const MAX_PX = 16e6; // límite de píxeles por lienzo para no agotar la memoria del celular

/** Dibuja una página en un lienzo nuevo. escala 1 = 72 ppp. */
export async function dibujar(doc, num, escala) {
  const pag = await doc.getPage(num);
  let vp = pag.getViewport({ scale: escala });
  const px = vp.width * vp.height;
  if (px > MAX_PX) vp = pag.getViewport({ scale: escala * Math.sqrt(MAX_PX / px) });
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.max(1, Math.floor(vp.width));
  lienzo.height = Math.max(1, Math.floor(vp.height));
  const ctx = lienzo.getContext('2d', { alpha: false });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  await pag.render({ canvas: lienzo, canvasContext: ctx, viewport: vp, annotationMode: pdfjs.AnnotationMode.ENABLE }).promise;
  const base = pag.getViewport({ scale: 1 });
  pag.cleanup();
  return { lienzo, anchoPt: base.width, altoPt: base.height };
}

/** Miniatura con ancho fijo en px de pantalla. */
export async function miniatura(doc, num, ancho = 160) {
  const pag = await doc.getPage(num);
  const vp = pag.getViewport({ scale: 1 });
  const escala = (ancho * Math.min(2, window.devicePixelRatio || 1)) / vp.width;
  return (await dibujar(doc, num, escala)).lienzo;
}

export function aBytes(lienzo, tipo = 'image/jpeg', calidad = 0.85) {
  return new Promise((ok, mal) => lienzo.toBlob(b => b ? b.arrayBuffer().then(a => ok(new Uint8Array(a)), mal) : mal(new Error('No se pudo convertir la imagen.')), tipo, calidad));
}
