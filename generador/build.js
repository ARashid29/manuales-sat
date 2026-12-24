// Ensambla los manuales SAT: node build.js
// Fuente: src/<manual>/*.html (secciones en orden de nombre), src/common.css, src/common.js, src/<manual>/config.json, glos.json
const fs = require('fs');
const path = require('path');
const SRC = __dirname;
const OUT = process.argv[2] || path.join(SRC, 'out');

const AV = {
  imp: ['⚠️', 'Importante'], tip: ['💡', 'Tip'], err: ['❌', 'Error común'],
  ok: ['✅', 'Cómo comprobar'], fecha: ['📅', 'Fecha límite'], pago: ['💰', 'Afecta tu pago'],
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
    return `<div class="av av-${t}" role="note"><p class="av-t"><span aria-hidden="true">${AV[t][0]}</span> ${AV[t][1]}</p>`;
  }).replace(/<\/av>/g, '</div>');
  body = body.replace(/<s30>/g, '<div class="s30" role="note"><p class="av-t"><span aria-hidden="true">⏱️</span> En 30 segundos</p>').replace(/<\/s30>/g, '</div>');
  // Ficha de trámite
  body = body.replace(/<ficha d="([^"]*)" t="([^"]*)" n="([^"]*)" m="([^"]*)"\s*\/>/g, (m, d, t, n, mo) =>
    `<dl class="ficha"><div><dt>Dificultad</dt><dd>${d}</dd></div><div><dt>Tiempo</dt><dd>${t}</dd></div><div><dt>Qué necesitas a la mano</dt><dd>${n}</dd></div><div><dt>En línea o presencial</dt><dd>${mo}</dd></div></dl>`);
  // Checklists
  body = body.replace(/<ul class="chk" data-k="([\w-]+)">([\s\S]*?)<\/ul>/g, (m, k, inner) => {
    let i = 0;
    return `<ul class="chk">` + inner.replace(/<li>([\s\S]*?)<\/li>/g, (mm, t) => `<li><label><input type="checkbox" data-k="${k}-${++i}"> <span>${t}</span></label></li>`) + '</ul>';
  });
  // Capturas
  body = body.replace(/\[CAPTURA: ([^\]]+)\]/g, '<span class="captura">📷 [CAPTURA: $1]</span>');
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
  const rep = { TITLE: cfg.title, SHORT: cfg.short, CSS: css, JS: js, CONFIG: conf, TOC: toc, BODY: body, STOREKEY: cfg.key };
  tpl = tpl.replace(/\{\{(\w+)\}\}/g, (m, k) => rep[k] !== undefined ? rep[k] : m);
  tpl = tpl.replace(/\r\n?/g, "\n"); // saltos LF: el navegador los normaliza así y el hash debe coincidir
  // CSP estricta: solo se ejecuta el script propio del manual (hash SHA-256), nunca código inyectado.
  if (/<[a-z][^>]*\son[a-z]+=/i.test(tpl)) throw new Error(cfg.out + ": hay atributos on* (onclick, etc.) en el HTML; usa data-* y common.js");
  const scripts = [...tpl.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  const hashes = scripts.map(s => "'sha256-" + require("crypto").createHash("sha256").update(s, "utf8").digest("base64") + "'").join(" ");
  tpl = tpl.replace("script-src 'unsafe-inline'", "script-src " + hashes).replace("form-action 'none'", "form-action 'none'; base-uri 'none'");
  if (tpl.includes("script-src 'unsafe-inline'")) throw new Error("CSP sin reemplazar");

  // Validación de ids y enlaces internos
  const ids = new Set(); const dup = [];
  tpl.replace(/\sid="([^"]+)"/g, (m, id) => { if (ids.has(id)) dup.push(id); ids.add(id); return m; });
  const bad = [];
  tpl.replace(/href="#([^"]*)"/g, (m, id) => { if (id && !ids.has(id)) bad.push(id); return m; });
  if (dup.length) console.warn(cfg.out, 'IDS DUPLICADOS:', [...new Set(dup)].join(', '));
  if (bad.length) console.warn(cfg.out, 'ENLACES ROTOS:', [...new Set(bad)].join(', '));
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, cfg.out), tpl);
  console.log(cfg.out, (tpl.length / 1024).toFixed(0) + ' KB', secs.length, 'secciones,', ver.length, 'VERIFICAR,', dup.length + bad.length, 'problemas');
}

const which = process.argv[3] || 'all';
if (which === 'all' || which === 'm1') build({ dir: 'm1', out: 'Manual_SAT_Personas_Fisicas.html', title: 'Manual SAT para personas físicas 2026', short: 'SAT · Personas físicas', key: 'msat-pf', extraJs: ['nomina.js', 'mini.js'] });
if (which === 'all' || which === 'm2') build({ dir: 'm2', out: 'Manual_SAT_Pequenas_Empresas.html', title: 'Manual SAT para pequeñas empresas 2026', short: 'SAT · Pequeñas empresas', key: 'msat-pyme', extraJs: ['nomina.js', 'mini.js'] });
