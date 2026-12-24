// Ensambla los manuales SAT: node build.js
// Fuente: src/<manual>/*.html (secciones en orden de nombre), src/common.css, src/common.js, src/<manual>/config.json, glos.json
const fs = require('fs');
const path = require('path');
const SRC = __dirname;
const OUT = process.argv[2] || path.join(SRC, 'out');

const PWA = require('./pwa/empaquetar.js');
const AV = {
  imp: ['warning', 'Importante'], tip: ['lightbulb', 'Tip'], err: ['cancel', 'Error común'],
  ok: ['check_circle', 'Cómo comprobar'], fecha: ['event', 'Fecha límite'], pago: ['payments', 'Afecta tu pago'],
};
const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const strip = s => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

function build(cfg) {
  const dir = path.join(SRC, cfg.dir);
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.html')).sort();
  let body = files.map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  body = require('./simple.js')(body); // versión sencilla con detalle desplegable
  const glos = Object.assign({}, JSON.parse(fs.readFileSync(path.join(SRC, 'glos.json'), 'utf8')),
    fs.existsSync(path.join(dir, 'glos.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'glos.json'), 'utf8')) : {});

  // Glosario generado
  const gkeys = Object.keys(glos).sort((a, b) => glos[a][0].localeCompare(glos[b][0], 'es'));
  body = body.replace('<!--GLOSARIO-->', '<dl class="glos">' + gkeys.map(k =>
    `<dt id="g-${k}">${glos[k][0]}</dt><dd>${glos[k][1]}</dd>`).join('') + '</dl>');

  // Términos de glosario {g:clave|texto}
  body = body.replace(/\{g:([a-z0-9-]+)(?:\|([^}]+))?\}/g, (m, k, label) => {
    if (!glos[k]) throw new Error('Glosario sin clave: ' + k);
    return `<a class="term" href="#g-${k}" data-def="${esc(strip(glos[k][1]))}">${label || glos[k][0]}</a>`;
  });

  // Avisos
  body = body.replace(/<av t="(\w+)">/g, (m, t) => {
    if (!AV[t]) throw new Error('Aviso desconocido ' + t);
    return `<div class="av av-${t}" role="note"><p class="av-t">${PWA.icon(AV[t][0])} ${AV[t][1]}</p>`;
  }).replace(/<\/av>/g, '</div>');
  body = body.replace(/<s30>/g, '<div class="s30" role="note"><p class="av-t">' + PWA.icon('timer') + ' En 30 segundos</p>').replace(/<\/s30>/g, '</div>');
  // Ficha de trámite
  body = body.replace(/<ficha d="([^"]*)" t="([^"]*)" n="([^"]*)" m="([^"]*)"\s*\/>/g, (m, d, t, n, mo) =>
    `<dl class="ficha"><div><dt>Dificultad</dt><dd>${d}</dd></div><div><dt>Tiempo</dt><dd>${t}</dd></div><div><dt>Qué necesitas a la mano</dt><dd>${n}</dd></div><div><dt>En línea o presencial</dt><dd>${mo}</dd></div></dl>`);
  // Checklists
  body = body.replace(/<ul class="chk" data-k="([\w-]+)">([\s\S]*?)<\/ul>/g, (m, k, inner) => {
    let i = 0;
    return `<ul class="chk">` + inner.replace(/<li>([\s\S]*?)<\/li>/g, (mm, t) => `<li><label><input type="checkbox" data-k="${k}-${++i}"> <span>${t}</span></label></li>`) + '</ul>';
  });
  // Capturas
  body = body.replace(/\[CAPTURA: ([^\]]+)\]/g, '<span class="captura">' + PWA.icon('photo_camera') + ' [CAPTURA: $1]</span>');
  // Tablas: con encabezado se vuelven tarjetas en celular (cada celda lleva su etiqueta); sin encabezado, scroll
  body = body.replace(/<table([^>]*)>([\s\S]*?)<\/table>/g, (m, at, inner) => {
    const th = /<thead>([\s\S]*?)<\/thead>/.exec(inner); if (!th) return m;
    const labels = [...th[1].matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/g)].map(x => esc(strip(x[1])));
    const tb = inner.replace(/<tbody>([\s\S]*?)<\/tbody>/g, (mb, rows) => '<tbody>' + rows.replace(/<tr\b([^>]*)>([\s\S]*?)<\/tr>/g, (mt, ta, cells) => {
      let i = 0;
      return `<tr${ta}>` + cells.replace(/<(td|th)\b([^>]*)>/g, (mc, tag, ca) => {
        const l = labels[i]; i += +((/colspan="(\d+)"/.exec(ca) || [])[1] || 1);
        return tag === 'td' && l && !/data-label/.test(ca) ? `<td${ca} data-label="${l}">` : mc;
      }) + '</tr>';
    }) + '</tbody>');
    const cls = /class="/.test(at) ? at.replace(/class="([^"]*)"/, 'class="$1 tc"') : at + ' class="tc"';
    return `<table${cls}>${tb}</table>`;
  });
  body = body.replace(/<table\b([^>]*)>/g, (m, a) => /\btc\b/.test(a)
    ? `<div class="tw twc" role="region" aria-label="Tabla"><table${a}>`
    : `<div class="tw" tabindex="0" role="region" aria-label="Tabla: desliza para ver más"><table${a}>`).replace(/<\/table>/g, '</table></div>');
  // Enlaces externos
  body = body.replace(/<a href="(https?:[^"]+)"/g, '<a class="ext" href="$1" target="_blank" rel="noopener noreferrer"');

  // Secciones
  const secs = [];
  body.replace(/<section id="([\w-]+)" data-t="([^"]+)"/g, (m, id, t) => { secs.push({ id, t }); return m; });
  // Subsecciones
  let cur = null;
  const re = /<section id="([\w-]+)"|<h3 id="([\w-]+)">([\s\S]*?)<\/h3>/g;
  let mm; const subs = {};
  while ((mm = re.exec(body))) {
    if (mm[1]) { cur = mm[1]; subs[cur] = []; } else subs[cur].push({ id: mm[2], t: strip(mm[3]) });
  }
  // h2 + navegación de sección
  secs.forEach((s, i) => {
    const prev = secs[i - 1], next = secs[i + 1];
    body = body.replace(new RegExp(`<section id="${s.id}" data-t="[^"]+">`),
      `<section id="${s.id}" data-t="${esc(s.t)}" class="sec"><h2>${s.t}</h2>`);
    const nav = `<nav class="secnav" aria-label="Navegación entre secciones"><a href="#indice">↑ Índice</a>` +
      (prev ? `<a href="#${prev.id}">← Anterior<span class="sr"> sección: ${esc(prev.t)}</span></a>` : '<span></span>') +
      (next ? `<a href="#${next.id}">Siguiente →<span class="sr"> sección: ${esc(next.t)}</span></a>` : '<span></span>') +
      `<label class="leido"><input type="checkbox" data-k="leido-${s.id}"> Ya leí esta sección</label></nav>`;
    body = body.replace(new RegExp(`(<section id="${s.id}"[\\s\\S]*?)</section>`), `$1${nav}</section>`);
  });

  // [VERIFICAR] con id y lista
  const ver = []; let n = 0;
  let curSec = '';
  body = body.replace(/<section id="([\w-]+)"|\[VERIFICAR([^\]]*)\]/g, (m, sid, txt) => {
    if (sid) { curSec = sid; return m; }
    n++; ver.push({ n, sec: curSec, txt: txt.replace(/^[:\s]+/, '') });
    return `<mark class="verif" id="v-${n}">[VERIFICAR${txt}]</mark>`;
  });
  const secTitle = id => (secs.find(s => s.id === id) || { t: id }).t;
  body = body.replace('<!--VERIFICAR-->', `<p>Hay <strong>${ver.length}</strong> datos marcados como pendientes de confirmar en una fuente oficial.</p><ol class="vlist">` +
    ver.map(v => `<li><a href="#v-${v.n}">${esc(secTitle(v.sec))}</a>${v.txt ? ': ' + v.txt : ''}</li>`).join('') + '</ol>');

  // Índice
  const toc = '<ol class="toc">' + secs.map(s => `<li><a href="#${s.id}" data-sec="${s.id}">${s.t}</a>` +
    (subs[s.id] && subs[s.id].length ? '<ol>' + subs[s.id].map(x => `<li><a href="#${x.id}">${x.t}</a></li>`).join('') + '</ol>' : '') + '</li>').join('') + '</ol>';

  let tpl = fs.readFileSync(path.join(SRC, 'template.html'), 'utf8');
  const css = fs.readFileSync(path.join(SRC, 'common.css'), 'utf8');
  let js = fs.readFileSync(path.join(SRC, 'common.js'), 'utf8');
  (cfg.extraJs || []).forEach(f => { js += '\n' + fs.readFileSync(path.join(SRC, f), 'utf8'); });
  const conf = fs.readFileSync(path.join(dir, 'config.json'), 'utf8');
  JSON.parse(conf);
  const rep = { TITLE: cfg.title, SHORT: cfg.short, ICONO: cfg.pwa.icono.replace(/_/g, '-'), CONFIG: conf, TOC: toc, BODY: body };
  tpl = tpl.replace(/\{\{(\w+)\}\}/g, (m, k) => rep[k] !== undefined ? rep[k] : m);
  tpl = tpl.replace(/\r\n?/g, "\n"); // saltos LF: el navegador los normaliza así y el hash debe coincidir
  tpl = PWA.emojisAIconos(tpl);
  // Validación de ids y enlaces internos
  const ids = new Set(); const dup = [];
  tpl.replace(/\sid="([^"]+)"/g, (m, id) => { if (ids.has(id)) dup.push(id); ids.add(id); return m; });
  const bad = [];
  tpl.replace(/href="#([^"]*)"/g, (m, id) => { if (id && !ids.has(id)) bad.push(id); return m; });
  if (dup.length) console.warn(cfg.out, 'IDS DUPLICADOS:', [...new Set(dup)].join(', '));
  if (bad.length) console.warn(cfg.out, 'ENLACES ROTOS:', [...new Set(bad)].join(', '));
  // PWA independiente en su carpeta; CSS y JS como archivos (CSP sin scripts en línea).
  const acento = `:root{--acc:${cfg.pwa.color};--link:${cfg.pwa.color};--acc-d:${cfg.pwa.colorOscuro}}\n`;
  const cssFinal = css + '\n' + fs.readFileSync(path.join(SRC, 'pwa/minimal-sat.css'), 'utf8') + acento;
  const jsFinal = `window.STOREKEY = "${cfg.key}";\n` + PWA.emojisEnJs(js) + '\n' + fs.readFileSync(path.join(SRC, 'pwa/registro.js'), 'utf8');
  PWA.empaquetar(OUT, cfg.pwa, { html: tpl, css: cssFinal, js: jsFinal });
  PWA.redireccion(OUT, cfg.out, cfg.pwa.carpeta, cfg.title);
  console.log(cfg.out, '→', cfg.pwa.carpeta + '/:', secs.length, 'secciones,', ver.length, 'VERIFICAR,', dup.length + bad.length, 'problemas');
}

const which = process.argv[3] || 'all';
if (which === 'all' || which === 'm1') build({ dir: 'm1', out: 'Manual_SAT_Personas_Fisicas.html', title: 'Manual SAT para personas físicas 2026', short: 'SAT · Personas físicas', key: 'msat-pf', extraJs: ['nomina.js', 'mini.js'],
  pwa: { carpeta: 'personas', nombre: 'Guía SAT · Personas físicas 2026', corto: 'SAT Personas', descripcion: 'Trámites ante el SAT paso a paso para personas físicas: RFC, e.firma, facturas, declaración anual y calculadora de nómina. Funciona sin internet.', color: '#1d4ed8', colorOscuro: '#93b4ff', fondo: '#ffffff', icono: 'person' } });
if (which === 'all' || which === 'm2') build({ dir: 'm2', out: 'Manual_SAT_Pequenas_Empresas.html', title: 'Manual SAT para pequeñas empresas 2026', short: 'SAT · Pequeñas empresas', key: 'msat-pyme', extraJs: ['nomina.js', 'mini.js'],
  pwa: { carpeta: 'empresas', nombre: 'Guía SAT · Pequeñas empresas 2026', corto: 'SAT Empresas', descripcion: 'Obligaciones ante el SAT para pequeñas empresas: sellos, nómina, pagos provisionales, DIOT y contabilidad. Funciona sin internet.', color: '#6d28d9', colorOscuro: '#c4b5fd', fondo: '#ffffff', icono: 'business' } });

/* ---- «Invertir sin miedo»: fuente en inv/Manual_Inversion.html (archivo único) → PWA en ../../manual-inversion/ (raíz del repo) ---- */
function buildInv() {
  let h = fs.readFileSync(path.join(SRC, 'inv/Manual_Inversion.html'), 'utf8').replace(/\r\n?/g, '\n');
  const css = /<style>([\s\S]*?)<\/style>/.exec(h)[1];
  h = h.replace(/<style>[\s\S]*?<\/style>\n?/, '');
  const vista = /<script>(\n\/\* Aplica la vista[\s\S]*?)<\/script>/.exec(h)[1];
  h = h.replace(/<script>\n\/\* Aplica la vista[\s\S]*?<\/script>/, '<script src="vista.js"></script>');
  const partes = h.split(/<script>([\s\S]*?)<\/script>\n<\/body>/);
  if (partes.length !== 3) throw new Error('inv: no encontré el script final');
  const js = partes[1];
  h = partes[0] + '<script src="app.js"></script>\n</body>' + partes[2];
  const SEM = { '🟢': 'v', '🟡': 'a', '🔴': 'r' };
  h = h.replace(/🟢|🟡|🔴/gu, x => '<span class="dot ' + SEM[x] + '" aria-hidden="true"></span>');
  const AVI = { riesgo: 'warning', tip: 'lightbulb', error: 'cancel', comprobar: 'check_circle', seguridad: 'shield', costo: 'payments' };
  h = h.replace(/<(div|p) class="aviso (\w+)">/g, (m, tag, t) => m + PWA.icon(AVI[t]));
  h = h.replace(/href="https:\/\/arashid29\.github\.io\/manuales-sat\/" rel="noopener"/, 'href="../manuales-sat/personas/"');
  h = h.replace('· <a href="#verificar">Datos por verificar</a></p>', '· <a href="#verificar">Datos por verificar</a> · <a href="../manuales-sat/">Guías SAT</a></p>');
  h = h.replace(/(<button type="button" class="btn" id="btnModo"[\s\S]*?<\/button>)/, '$1\n      <button type="button" class="btn" data-instalar hidden aria-label="Instalar app" title="Instalar app"><span class="mi i-install-mobile" aria-hidden="true"></span> <span class="bt">Instalar app</span></button>');
  h = PWA.emojisAIconos(h);
  const RE = /\p{Extended_Pictographic}\uFE0F?/gu;
  const cssFinal = css.replace(/content:"[^"]*\p{Extended_Pictographic}[^"]*"/gu, 'content:none') + '\n' + fs.readFileSync(path.join(SRC, 'pwa/minimal-inv.css'), 'utf8');
  const jsFinal = js.replace(RE, '') + '\n' + fs.readFileSync(path.join(SRC, 'pwa/registro.js'), 'utf8');
  const ids = new Set([...h.matchAll(/\sid="([^"]+)"/g)].map(x => x[1]));
  const rotos = [...h.matchAll(/href="#([^"]+)"/g)].map(x => x[1]).filter(x => !ids.has(x));
  if (rotos.length) console.warn('inv ENLACES ROTOS:', rotos.join(', '));
  // Carpeta propia en la raíz del repo (/proyectos/manual-inversion/), al lado de manuales-sat/ y mi-sueldo/.
  PWA.empaquetar(path.join(OUT, '..'), { carpeta: 'manual-inversion', nombre: 'Invertir sin miedo · Guía 2026', corto: 'Invertir', descripcion: 'Aprende a invertir desde cero en México: CETES, SOFIPOs, ETFs, AFORE y PPR, impuestos y simuladores. Material educativo, funciona sin internet.', color: '#047857', colorOscuro: '#6ee7b7', fondo: '#ffffff', icono: 'trending_up' },
    { html: h, css: cssFinal, js: jsFinal, extra: { 'vista.js': vista } });
}
if (which === 'all' || which === 'inv') buildInv();
if (which === 'all') fs.writeFileSync(path.join(OUT, 'redirigir.js'), PWA.REDIRIGIR_JS);

/* ---- Portada (raíz del sitio): enlaza las 3 guías; cada una se instala aparte ---- */
const SITIO = 'Guías de finanzas 2026'; // nombre visible del sitio: cámbialo aquí
function buildPortada() {
  const I = require('./pwa/iconos.js');
  const svg = (n, c) => `<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" focusable="false"><path fill="${c}" d="${I.ICONOS[n]}"/></svg>`;
  const guias = [
    ['personas/', 'person', '#1d4ed8', 'SAT · Personas físicas', 'Sueldo, rentas, ventas por apps o negocio a tu nombre: RFC, e.firma, facturas, declaración anual y calculadora de nómina.'],
    ['empresas/', 'business', '#6d28d9', 'SAT · Pequeñas empresas', 'RESICO o régimen general (menos de 35 millones): sellos digitales, nómina como patrón, pagos provisionales, DIOT y contabilidad.'],
    ['../manual-inversion/', 'trending_up', '#047857', 'Invertir sin miedo', 'Invertir desde cero en México: CETES, SOFIPOs, ETFs, AFORE y PPR, impuestos y simuladores. Material educativo.'],
  ];
  const html = `<!DOCTYPE html>
<html lang="es-MX">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<meta name="color-scheme" content="light dark">
<title>${SITIO}</title>
<link rel="icon" href="favicon-32.png" type="image/png">
<link rel="stylesheet" href="portada.css">
</head>
<body>
<main>
<h1>${SITIO}</h1>
<p class="lead">Guías gratuitas para hacer tus trámites ante el SAT y aprender a invertir, paso a paso y sin saber de impuestos ni de finanzas.</p>
<nav class="guias" aria-label="Guías">
${guias.map(g => `<a class="guia" href="${g[0]}" style="--c:${g[2]}"><span class="ico">${svg(g[1], '#ffffff')}</span><span><strong>${g[3]}</strong><span>${g[4]}</span></span>${svg('chevron_right', 'currentColor')}</a>`).join('\n')}
</nav>
<h2>Instálalas como app</h2>
<p>Cada guía se instala por separado y funciona sin internet. Instala solo las que uses.</p>
<ul class="pasos">
<li><strong>Android y computadora (Chrome o Edge):</strong> abre la guía y toca <em>Instalar app</em> en la barra de arriba, o el menú del navegador → <em>Instalar</em>.</li>
<li><strong>iPhone y iPad (Safari):</strong> abre la guía, toca <em>Compartir</em> → <em>Agregar a pantalla de inicio</em>.</li>
</ul>
<p class="nota">¿El trámite es a tu nombre (sueldo, negocio propio, rentas)? Usa <strong>Personas físicas</strong>. ¿Es de una empresa (S.A., S. de R.L., S.A.S.)? Usa <strong>Pequeñas empresas</strong>.</p>
<p class="nota">Cada guía abre en versión sencilla (solo lo necesario); el botón de modo muestra las explicaciones completas. En el celular navegas con la barra de abajo y en la computadora tienes el índice siempre a la vista.</p>
<p class="nota">Lo que escribes en las calculadoras y las casillas que marcas se quedan en tu dispositivo: no se envía nada a ningún servidor.</p>
<p class="mut"><strong>Sitio independiente:</strong> no pertenece al SAT ni al gobierno, no pide datos personales ni contraseñas y no cobra nada. Cifras 2026 tomadas de fuentes oficiales; los datos marcados [VERIFICAR] están pendientes de confirmar. Las guías son informativas: no sustituyen la asesoría de un contador ni de un asesor de inversiones autorizado por la CNBV.</p>
<p class="mut">Íconos: Material Icons de Google (licencia Apache 2.0).</p>
</main>
</body>
</html>
`;
  if (/style="/.test(html)) { /* style-src-attr: las variables de color van en atributo; permitido abajo */ }
  fs.writeFileSync(path.join(OUT, 'index.html'), html.replace("style-src 'self';", "style-src 'self'; style-src-attr 'unsafe-inline';"));
  fs.writeFileSync(path.join(OUT, 'portada.css'), fs.readFileSync(path.join(SRC, 'pwa/portada.css'), 'utf8'));
  fs.writeFileSync(path.join(OUT, 'favicon-32.png'), I.png('menu_book', 32, { bg: '#111827', rounded: true }));
  console.log('index.html (portada)');
}
if (which === 'all' || which === 'portada') buildPortada();
