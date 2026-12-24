// Reconocimiento de texto (OCR) con Tesseract.js, todo dentro del navegador.
// Los archivos del motor y del idioma están en vendor/ocr/ (mismo sitio): no se usa ningún CDN.
// Se cargan solo al usar esta herramienta; el service worker los guarda para usarlos sin internet.
const BASE = new URL('../vendor/ocr/', import.meta.url).href;
let motor = null;

export async function iniciar(alAvance) {
  if (motor) return motor;
  const mod = await import('../vendor/ocr/tesseract.esm.min.js');
  const { createWorker } = mod.default || mod;
  motor = await createWorker('spa', 1, {
    workerPath: BASE + 'worker.min.js',
    corePath: BASE + 'tesseract-core-simd-lstm.js',
    langPath: BASE,
    gzip: true,
    cacheMethod: 'none',      // no se guarda nada en IndexedDB
    workerBlobURL: false,     // el trabajador se carga desde su archivo (respeta la CSP)
    logger: m => alAvance && alAvance(m),
    errorHandler: () => {},
  });
  return motor;
}

/** Devuelve el texto y las palabras con su caja en píxeles de la imagen. */
export async function reconocer(lienzo) {
  const { data } = await motor.recognize(lienzo, {}, { text: true, blocks: true });
  const palabras = [];
  for (const b of data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) for (const w of l.words || []) {
    if (w.confidence < 20 || !w.text.trim()) continue;
    palabras.push({ t: w.text, x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1 });
  }
  return { texto: data.text || '', palabras };
}

export async function terminar() {
  if (!motor) return;
  const m = motor; motor = null;
  try { await m.terminate(); } catch { /* ya se cerró */ }
}
