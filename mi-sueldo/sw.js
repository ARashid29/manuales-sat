// Service worker de Mi Sueldo: offline-first.
// Al cambiar cualquier archivo de la app, sube VERSION para que los usuarios vean "Hay una versión nueva".
const VERSION = 'v1.18.0';
const CACHE = 'mi-sueldo-' + VERSION;
const CACHE_OCR = 'ocr-tesseract-7.0.0'; // cambia solo si se actualiza Tesseract
const CACHE_PDF = 'pdfjs-6.5.438'; // cambia solo si se actualiza pdf.js

const ARCHIVOS = [
  './',
  './index.html',
  './manifest.json',
  './privacidad.html',
  './css/app.css',
  './config/2026.json',
  './config/marca.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-192.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png',
  './icons/simbolos.svg',
  './js/app.js',
  './js/tema.js',
  './js/sanear.js',
  './js/db.js',
  './js/llave-dispositivo.js', './js/ppngi.js',
  './js/centavos.js',
  './js/store.js',
  './js/format.js',
  './js/ui.js',
  './js/graficas.js',
  './js/fiscal.js',
  './js/periodos.js',
  './js/presupuesto.js',
  './js/resumen.js',
  './js/alertas.js',
  './js/finanzas.js', './js/xlsx.js', './js/estado-cuenta.js', './js/exportar-excel.js', './js/ticket.js', './js/ocr.js', './js/pdf.js', './js/pdf-movimientos.js',
  './js/cripto.js',
  './js/csv.js',
  './js/hormiga.js',
  './js/prestaciones.js',
  './js/voz.js',
  './js/retos.js',
  './js/familia.js',
  './js/ics.js',
  './js/aprende.js',
  './js/vistas/bienvenida.js',
  './js/vistas/inicio.js',
  './js/vistas/movimientos.js',
  './js/vistas/presupuesto.js',
  './js/vistas/metas.js',
  './js/vistas/mas.js',
  './js/vistas/calculadora.js',
  './js/vistas/cuentas.js',
  './js/vistas/deudas.js',
  './js/vistas/credito.js',
  './js/vistas/respaldo.js',
  './js/vistas/seguridad.js',
  './js/vistas/importar.js',
  './js/vistas/hormiga.js',
  './js/vistas/facturas.js',
  './js/facturas.js',
  './js/vistas/tickets.js',
  './js/vistas/simulador.js',
  './js/vistas/prestaciones.js',
  './js/vistas/comparador.js',
  './js/vistas/recordatorios.js',
  './js/vistas/retos.js',
  './js/vistas/familia.js',
  './js/vistas/aprende.js',
  './js/vistas/ayuda.js',
  './js/vistas/ajustes.js',
];

self.addEventListener('install', (e) => {
  // cache: 'reload' salta la caché HTTP del navegador (GitHub Pages guarda 10 min): la versión nueva nunca se queda con archivos viejos.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS.map((u) => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const claves = await caches.keys();
    await Promise.all(claves.filter((k) => (k.startsWith('mi-sueldo-') && k !== CACHE) || (k.startsWith('ocr-tesseract-') && k !== CACHE_OCR) || (k.startsWith('pdfjs-') && k !== CACHE_PDF)).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data === 'actualizar') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    // Navegación: la página exacta desde caché (la app y sus atajos ?accion=), si no la red, y sin internet la app.
    e.respondWith((async () => {
      const enCache = await (await caches.open(CACHE)).match(req, { ignoreSearch: true });
      if (enCache) return enCache;
      try { return await fetch(req); } catch { return (await (await caches.open(CACHE)).match('./index.html')) || Response.error(); }
    })());
    return;
  }
  // Motor de lectura de tickets (Tesseract.js, varios MB): caché propia que sobrevive a las actualizaciones de la app
  const ruta = new URL(req.url).pathname;
  if (ruta.includes('/vendor/tesseract/') || ruta.includes('/vendor/pdfjs/')) {
    e.respondWith((async () => {
      const c = await caches.open(ruta.includes('/vendor/pdfjs/') ? CACHE_PDF : CACHE_OCR);
      const hit = await c.match(req, { ignoreSearch: true });
      if (hit) return hit;
      const resp = await fetch(req);
      if (resp.ok) c.put(req, resp.clone());
      return resp;
    })());
    return;
  }
  e.respondWith((async () => {
    const enCache = await (await caches.open(CACHE)).match(req, { ignoreSearch: true });
    if (enCache) return enCache;
    try {
      const resp = await fetch(req);
      if (resp.ok) (await caches.open(CACHE)).put(req, resp.clone());
      return resp;
    } catch (err) {
      return new Response('Sin conexión', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
  })());
});
