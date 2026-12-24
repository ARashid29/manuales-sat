// Empaqueta una guía como PWA independiente en su propia carpeta:
// index.html + app.css + app.js + manifest.json + sw.js + icons/.
// Cada carpeta tiene su propio alcance (scope) e id, así cada guía se instala por separado.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const iconos = require('./iconos.js');

// CSP estricta (igual criterio que Mi Sueldo): solo archivos del propio sitio, sin scripts en línea.
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; font-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'";

// Emojis → íconos de Material (los que no estén aquí se quitan del texto visible).
const EMOJI = {
  '⚠️': 'warning', '⚠': 'warning', '❗': 'warning', '💡': 'lightbulb', '❌': 'cancel', '✅': 'check_circle', '✔️': 'check_circle',
  '🛡️': 'shield', '💰': 'payments', '📅': 'event', '⏱️': 'timer', '📷': 'photo_camera', '📖': 'menu_book', '📘': 'menu_book',
  '📄': 'description', '📝': 'description', '🌓': 'dark_mode', '☰': 'menu', '🔎': 'search', '🔍': 'search', '⚙️': 'settings',
  '🏠': 'home', '📚': 'school', '🧭': 'explore', '🗺️': 'explore', '🧮': 'calculate', '🌱': 'savings', '📈': 'trending_up',
  '⬇️': 'download', '🗑️': 'delete', '🎯': 'flag', '👔': 'work', '💻': 'computer', '🛒': 'shopping_cart', '🔁': 'autorenew',
  '🖨️': 'print', '🧹': 'cleaning_services', '🏪': 'store', '🧰': 'build', '👥': 'group', '☑️': 'checklist', '⚖️': 'info',
  '🐣': 'school', '🧓': 'savings', '🎉': 'check_circle', '🏦': 'account_balance', '👩': 'person', '👨': 'person', '👨‍👩‍👧': 'group',
  '🕴️': 'person', '📱': 'install_mobile', '🔺': 'warning', '💸': 'payments', '🪜': 'trending_up', '🛒 ': 'shopping_cart',
};
const RE_EMOJI = /(?:\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}\uFE0F?)*)/gu;
const icon = n => `<span class="mi i-${n.replace(/_/g, '-')}" aria-hidden="true"></span>`;
const usados = new Set(['menu', 'search', 'dark_mode', 'menu_book', 'description', 'settings', 'arrow_upward', 'arrow_back', 'arrow_forward', 'close', 'install_mobile', 'text_increase', 'text_decrease', 'home', 'warning', 'lightbulb', 'cancel', 'check_circle', 'shield', 'payments', 'event', 'timer', 'photo_camera', 'info', 'delete', 'checklist', 'open_in_new']);

/** Cambia emojis por íconos en el HTML visible; en atributos, <option>, <title> y <script> solo los quita. */
function emojisAIconos(html) {
  const sinEmoji = s => s.replace(RE_EMOJI, '').replace(/\s{2,}/g, ' ');
  return html.split(/(<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<title>[\s\S]*?<\/title>|<option[\s\S]*?<\/option>|<[^>]+>)/).map((parte, i) => {
    if (i % 2 === 1) { // etiqueta o bloque especial
      if (/^<(script|style)/.test(parte)) return parte;
      if (/^<(title|option)/.test(parte)) return parte.replace(/>([\s\S]*?)</, (m, t) => '>' + sinEmoji(t).trim() + '<');
      return parte.replace(/="([^"]*)"/g, (m, v) => '="' + sinEmoji(v).trim() + '"');
    }
    return parte.replace(RE_EMOJI, e => {
      const n = EMOJI[e] || EMOJI[e.replace(/\uFE0F/g, '')] || EMOJI[e + '\uFE0F'];
      if (n) { usados.add(n); return icon(n); }
      return '';
    });
  }).join('');
}
/** Igual, para cadenas dentro de JS (resultados de calculadoras). */
function emojisEnJs(js) {
  return js.replace(RE_EMOJI, e => {
    const n = EMOJI[e] || EMOJI[e.replace(/\uFE0F/g, '')];
    if (!n) return e === '➕' ? '+' : e === '➖' ? '−' : '';
    usados.add(n); return icon(n).replace(/"/g, '\\"');
  }).replace(/[➕]/g, '+').replace(/[➖]/g, '−');
}

/** Al imprimir se usan siempre los colores claros, aunque el usuario tenga el modo oscuro (si no, quedan cajas oscuras o texto claro en papel). */
function impresionClara(css) {
  const decl = [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/(?:^|})\s*:root\s*\{([^}]*)\}/g)].map(m => m[1]).join(";")
    .split(";").map(s => s.trim()).filter(s => /^--[\w-]+\s*:/.test(s) && !/!important/.test(s))
    .filter(s => /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|transparent|var\(--/i.test(s.slice(s.indexOf(':') + 1))); // solo colores: respeta A−/A+
  if (!decl.length) return "";
  return "\n@media print{:root,:root[data-theme],html[data-theme]{" + decl.map(s => s + " !important").join(";") + ";color-scheme:light}}\n";
}

/** Si un título salta niveles (h2 → h4), le pone aria-level para que el lector de pantalla oiga niveles seguidos; el estilo no cambia. */
function nivelesTitulos(html) {
  let prev = 1;
  return html.replace(/<h([1-6])(\s[^>]*)?>/g, (m, n, at) => {
    n = +n; at = at || "";
    const nivel = n > prev + 1 ? prev + 1 : n;
    prev = nivel;
    return nivel === n || /aria-level=/.test(at) ? m : "<h" + n + at + " aria-level=\"" + nivel + "\">";
  });
}

/**
 * @param {string} raiz   carpeta del sitio (repo)
 * @param {{carpeta:string, nombre:string, corto:string, descripcion:string, color:string, fondo:string, icono:string}} app
 * @param {{html:string, css:string, js:string}} f
 */
function empaquetar(raiz, app, f) {
  const dir = path.join(raiz, app.carpeta);
  fs.mkdirSync(path.join(dir, 'icons'), { recursive: true });
  usados.add(app.icono);
  f.css += impresionClara(f.css);
  const css = f.css + '\n/* Íconos: Material Icons (Google), licencia Apache 2.0 */\n' + iconos.css([...usados].sort());
  const head = `<meta http-equiv="Content-Security-Policy" content="${CSP}">\n<meta name="theme-color" content="${app.color}">\n` +
    `<link rel="manifest" href="manifest.json">\n<link rel="icon" href="icons/favicon-32.png" type="image/png">\n` +
    `<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">\n<meta name="apple-mobile-web-app-title" content="${app.corto}">\n` +
    `<link rel="stylesheet" href="app.css">\n`;
  f.html = nivelesTitulos(f.html);
  let html = f.html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\n?/, '').replace('</title>', '</title>\n' + head.trimEnd());
  if (/<script>(?![\s]*<\/script>)/.test(html)) throw new Error(app.carpeta + ': quedan scripts en línea');
  if (/<style>/.test(html)) throw new Error(app.carpeta + ': quedan estilos en línea');
  if (/<[a-z][^>]*\son[a-z]+=/i.test(html)) throw new Error(app.carpeta + ': hay atributos on*');
  const archivos = Object.assign({ 'index.html': html, 'app.css': css, 'app.js': f.js }, f.extra || {});
  for (const [k, v] of Object.entries(archivos)) fs.writeFileSync(path.join(dir, k), v);
  const ic = iconos.juego(app.icono, app.color);
  for (const [k, v] of Object.entries(ic)) fs.writeFileSync(path.join(dir, k), v);
  const manifest = {
    id: './', name: app.nombre, short_name: app.corto, description: app.descripcion, lang: 'es-MX', dir: 'ltr',
    start_url: './', scope: './', display: 'standalone', background_color: app.fondo, theme_color: app.color,
    categories: ['education', 'finance'],
    icons: [
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: 'icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
  const man = JSON.stringify(manifest, null, 2) + '\n';
  fs.writeFileSync(path.join(dir, 'manifest.json'), man);
  const lista = ['./', ...Object.keys(archivos).map(k => './' + k), './manifest.json', ...Object.keys(ic).map(k => './' + k)];
  const hash = crypto.createHash('sha256');
  [html, css, f.js, man, ...Object.values(f.extra || {})].forEach(x => hash.update(x));
  Object.values(ic).forEach(x => hash.update(x));
  const version = hash.digest('hex').slice(0, 12);
  const pref = 'guia-' + app.carpeta + '-';
  const sw = `// Service worker de «${app.nombre}» (generado por generador/pwa/empaquetar.js). Offline primero.
// La versión es un hash del contenido: cambia sola al regenerar la guía.
const CACHE = '${pref}${version}';
const ARCHIVOS = ${JSON.stringify(lista)};
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS))); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('${pref}') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'actualizar') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try { return await fetch(req); }
    catch (err) { return (req.mode === 'navigate' && await c.match('./index.html')) || new Response('Sin conexión', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }); }
  }));
});
`;
  fs.writeFileSync(path.join(dir, 'sw.js'), sw);
  console.log(app.carpeta + '/', (html.length / 1024).toFixed(0) + ' KB html,', (css.length / 1024).toFixed(0) + ' KB css,', (f.js.length / 1024).toFixed(0) + ' KB js · versión', version);
}

/** Página de redirección para las direcciones viejas (conserva el #ancla). */
function redireccion(raiz, archivoViejo, carpeta, titulo) {
  const html = `<!DOCTYPE html>
<html lang="es-MX">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; base-uri 'none'; form-action 'none'">
<meta http-equiv="refresh" content="0; url=${carpeta}/">
<link rel="canonical" href="${carpeta}/">
<title>${titulo}: se mudó</title>
<script src="redirigir.js"></script>
</head>
<body>
<p>Esta guía se mudó a <a href="${carpeta}/">${carpeta}/</a>. Ahora también puedes instalarla como app.</p>
</body>
</html>
`;
  fs.writeFileSync(path.join(raiz, archivoViejo), html);
}
const REDIRIGIR_JS = `// Redirige las direcciones viejas a la carpeta nueva conservando el #ancla.
(function () {
  var m = { 'Manual_SAT_Personas_Fisicas.html': 'personas/', 'Manual_SAT_Pequenas_Empresas.html': 'empresas/' };
  var f = location.pathname.split('/').pop(); if (m[f]) location.replace(m[f] + location.hash);
})();
`;
module.exports = { empaquetar, redireccion, REDIRIGIR_JS, emojisAIconos, emojisEnJs, icon, CSP };
