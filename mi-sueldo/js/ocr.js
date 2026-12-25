// Lectura de texto de una foto (ticket) con Tesseract.js alojado en la propia app (vendor/tesseract, v7.0.0).
// La foto nunca sale del dispositivo. Todas las rutas son propias: el worker no puede ir a un CDN.

const MAX_FOTO = 15 * 1024 * 1024; // 15 MB
const LADO_MAX = 2000;
const PIXELES_MAX = 60e6; // ~60 megapíxeles: más que eso no es una foto de celular normal // se reduce la foto para leer más rápido y con menos memoria
const base = new URL('../vendor/tesseract/', import.meta.url);

/** Reduce y pasa a escala de grises la foto en un canvas (mejora la lectura de papel térmico). */
async function prepararImagen(archivo) {
  // Lee las dimensiones sin decodificar toda la imagen y la decodifica ya reducida (evita agotar la memoria)
  const url = URL.createObjectURL(archivo);
  let ancho, alto;
  try {
    const img = new Image();
    await new Promise((ok, mal) => { img.onload = ok; img.onerror = () => mal(new Error('No se pudo abrir la foto.')); img.src = url; });
    ancho = img.naturalWidth; alto = img.naturalHeight;
  } finally { URL.revokeObjectURL(url); }
  if (!ancho || !alto || ancho * alto > PIXELES_MAX) throw new Error('La foto es demasiado grande. Tómala de nuevo con la cámara normal.');
  const k = Math.min(1, LADO_MAX / Math.max(ancho, alto));
  const w = Math.max(1, Math.round(ancho * k)), h = Math.max(1, Math.round(alto * k));
  const bmp = await createImageBitmap(archivo, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' });
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  const img = ctx.getImageData(0, 0, w, h), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; d[i] = d[i + 1] = d[i + 2] = g; }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * Lee el texto de una foto. alProgreso(fraccion 0–1, etapa) informa el avance.
 * La primera vez descarga el motor (~3.9 MB) y el idioma español (~2.1 MB); después funciona sin internet.
 */
export async function leerTextoDeFoto(archivo, alProgreso = () => {}, senal = null) {
  if (!archivo || !/^image\//.test(archivo.type || '')) throw new Error('Elige una foto (JPG, PNG o similar).');
  if (archivo.size > MAX_FOTO) throw new Error('La foto es muy grande (más de 15 MB).');
  if (typeof WebAssembly !== 'object') throw new Error('Tu navegador no puede leer fotos. Captura los montos a mano.');
  alProgreso(0, 'Preparando la foto');
  const imagen = await prepararImagen(archivo);
  const { default: Tesseract } = await import('../vendor/tesseract/tesseract.esm.min.js');
  const worker = await Tesseract.createWorker('spa', 1, {
    workerPath: new URL('worker.min.js', base).href,
    corePath: new URL('core/', base).href,
    langPath: new URL('lang/', base).href,
    workerBlobURL: false, // el worker se carga desde la app, no desde un blob
    gzip: true,
    logger: (m) => { if (typeof m?.progress === 'number') alProgreso(m.progress, m.status === 'recognizing text' ? 'Leyendo el ticket' : 'Preparando el lector'); },
    errorHandler: () => {},
    cacheMethod: 'none', // el service worker ya guarda el idioma; no se usa IndexedDB
  });
  let parar, terminado = false;
  const terminar = () => { if (terminado) return Promise.resolve(); terminado = true; return worker.terminate().catch(() => {}); };
  const abortado = new Promise((_, rechazar) => { parar = () => { terminar(); rechazar(new Error('Cancelado')); }; });
  abortado.catch(() => {});
  senal?.addEventListener('abort', parar, { once: true });
  try {
    if (senal?.aborted) throw new Error('Cancelado');
    await Promise.race([worker.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' }), abortado]);
    const { data } = await Promise.race([worker.recognize(imagen), abortado]);
    return String(data?.text || '').slice(0, 20000);
  } finally {
    senal?.removeEventListener('abort', parar);
    await terminar();
  }
}
