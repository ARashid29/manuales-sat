// Genera sw.js con la lista de archivos de la app y una versión = hash del contenido.
// Uso: node mis-documentos/herramientas/empaquetar.js  (correr después de cambiar cualquier archivo)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const raiz = path.join(__dirname, '..');
const omitir = new Set(['herramientas', 'sw.js', 'README.md', 'SECURITY.md']);
const archivos = [];
(function recorrer(dir) {
  for (const n of fs.readdirSync(dir).sort()) {
    if (omitir.has(n)) continue;
    const p = path.join(dir, n);
    if (fs.statSync(p).isDirectory()) recorrer(p);
    else archivos.push(path.relative(raiz, p).split(path.sep).join('/'));
  }
})(raiz);

const hash = crypto.createHash('sha256');
for (const a of archivos) hash.update(a).update(fs.readFileSync(path.join(raiz, a)));
const version = hash.digest('hex').slice(0, 12);
const lista = ['./', ...archivos.map(a => './' + a)];

const sw = `// Service worker de «Mis Documentos» (generado por herramientas/empaquetar.js). Offline primero.
// Solo cachea archivos de su propia carpeta; nunca guarda los documentos del usuario.
const CACHE = 'mis-documentos-${version}';
const ARCHIVOS = ${JSON.stringify(lista)};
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
`;
fs.writeFileSync(path.join(raiz, 'sw.js'), sw);
console.log(`sw.js: ${lista.length} archivos, versión ${version}`);
