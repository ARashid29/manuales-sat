// Service worker de «Mis Documentos» (generado por herramientas/empaquetar.js). Offline primero.
// Solo cachea archivos de su propia carpeta; nunca guarda los documentos del usuario.
const CACHE = 'mis-documentos-a8f9b0e383c8';
const ARCHIVOS = ["./","./css/app.css","./css/tokens.css","./icons/apple-touch-icon.png","./icons/favicon-32.png","./icons/icon-192.png","./icons/icon-512.png","./icons/maskable-192.png","./icons/maskable-512.png","./icons/ui.svg","./index.html","./js/app.js","./js/trabajador.js","./js/vista.js","./js/zip.js","./manifest.webmanifest","./vendor/licencias/index.html","./vendor/licencias/licencias.css","./vendor/licencias/pdf-lib-LICENSE.md","./vendor/licencias/pdfjs-LICENSE","./vendor/pdf-lib.min.js","./vendor/pdf.min.js","./vendor/pdf.worker.min.js","./vendor/standard_fonts/FoxitDingbats.pfb","./vendor/standard_fonts/FoxitFixed.pfb","./vendor/standard_fonts/FoxitFixedBold.pfb","./vendor/standard_fonts/FoxitFixedBoldItalic.pfb","./vendor/standard_fonts/FoxitFixedItalic.pfb","./vendor/standard_fonts/FoxitSerif.pfb","./vendor/standard_fonts/FoxitSerifBold.pfb","./vendor/standard_fonts/FoxitSerifBoldItalic.pfb","./vendor/standard_fonts/FoxitSerifItalic.pfb","./vendor/standard_fonts/FoxitSymbol.pfb","./vendor/standard_fonts/LICENSE_FOXIT","./vendor/standard_fonts/LICENSE_LIBERATION","./vendor/standard_fonts/LiberationSans-Bold.ttf","./vendor/standard_fonts/LiberationSans-BoldItalic.ttf","./vendor/standard_fonts/LiberationSans-Italic.ttf","./vendor/standard_fonts/LiberationSans-Regular.ttf","./vendor/wasm/LICENSE_JBIG2","./vendor/wasm/LICENSE_OPENJPEG","./vendor/wasm/LICENSE_PDFJS_JBIG2","./vendor/wasm/LICENSE_PDFJS_OPENJPEG","./vendor/wasm/jbig2_nowasm_fallback.js","./vendor/wasm/openjpeg_nowasm_fallback.js"];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('mis-documentos-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(new URL('./', self.location).pathname)) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try { return await fetch(req); }
    catch (err) { return (req.mode === 'navigate' && await c.match('./index.html')) || new Response('Sin conexión', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }); }
  }));
});
