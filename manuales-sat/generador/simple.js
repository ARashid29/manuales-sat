// Versión sencilla: deja a la vista lo necesario para hacer el trámite y agrupa el resto
// en desplegables «Ver más…» (<details class="det">). El botón «Ver todo» los abre todos.
'use strict';
const VOID = /^(br|hr|img|input|meta|link|col|wbr|source|ficha)$/i;
// Secciones que se muestran completas: herramientas o consulta rápida.
const COMPLETAS = new Set(['inicio', 'calculadora', 'anexo-calculadoras', 'faq']);
const ESENCIAL_H4 = /^\s*(pasos|requisitos|qu[eé] necesitas|c[oó]mo hacerlo)/i;
const AV_VISIBLE = /^<av t="(imp|pago|fecha|err)"/;
const strip = s => s.replace(/<[^>]+>/g, '').replace(/\{g:[^|}]+\|?([^}]*)\}/g, '$1').replace(/\s+/g, ' ').trim();

// Divide HTML en bloques de primer nivel (etiquetas balanceadas o texto suelto).
function bloques(html, donde) {
  const out = [], re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w-]*)\b(?:[^>"']|"[^"]*"|'[^']*')*?(\/?)>/g;
  let depth = 0, start = 0, m;
  while ((m = re.exec(html))) {
    if (m[0].startsWith('<!--')) { if (depth === 0) { const t = html.slice(start, m.index); if (t.trim()) out.push(t); out.push(m[0]); start = re.lastIndex; } continue; }
    const cierra = m[1] === '/', tag = m[2], auto = m[3] === '/' || VOID.test(tag);
    if (!cierra && depth === 0) { const t = html.slice(start, m.index); if (t.trim()) out.push(t); start = m.index; }
    if (cierra) depth--; else if (!auto) depth++;
    if (depth < 0) throw new Error(`${donde}: cierre </${tag}> sin apertura`);
    if (depth === 0) { out.push(html.slice(start, re.lastIndex)); start = re.lastIndex; }
  }
  if (depth !== 0) throw new Error(`${donde}: etiquetas sin cerrar`);
  const t = html.slice(start); if (t.trim()) out.push(t);
  return out;
}

function simplificaSeccion(id, inner) {
  const bs = bloques(inner, 'sección ' + id);
  const res = []; let det = [], etiqueta = '';
  let grupo = null;            // null = intro; true/false = bajo un h4 esencial / de detalle
  let vioResumen = false, vioP = false, h3 = '';
  const cierra = () => {
    if (!det.length) return;
    const txt = det.join('');
    const lab = /^Ver /.test(etiqueta) ? etiqueta : etiqueta ? 'Ver más: ' + etiqueta : h3 ? 'Ver más: ' + h3 : 'Ver más detalle';
    if (/\S/.test(txt.replace(/<(?!!--)[^>]+>/g, ''))) res.push(`<details class="det"><summary>${lab}</summary><div class="det-c">${txt}</div></details>`);
    else res.push(txt);
    det = []; etiqueta = '';
  };
  const visible = b => { cierra(); res.push(b); };
  const oculto = (b, et) => { if (!det.length) etiqueta = et || ''; det.push(b); };
  for (const b of bs) {
    const s = b.trimStart();
    if (/^<h3\b/i.test(s)) { h3 = strip(s); grupo = null; vioResumen = false; vioP = false; visible(b); continue; }
    if (/^<h4\b/i.test(s)) {
      grupo = ESENCIAL_H4.test(strip(s));
      if (grupo) visible(b); else { cierra(); oculto(b, strip(s)); }
      continue;
    }
    if (s.startsWith('<!--GLOSARIO')) { cierra(); oculto(b, 'Ver el glosario completo'); continue; }
    if (grupo === false) { det.push(b); continue; }
    const esResumen = /^<(s30|ficha)\b/.test(s) || /^<div class="s30"/.test(s);
    if (esResumen) { vioResumen = true; visible(b); continue; }
    const accion = /^<(ol|details)\b/.test(s) || /^<ul class="chk"/.test(s) || AV_VISIBLE.test(s)
      || (/^<ul\b/.test(s) && (s.match(/<li\b/g) || []).length > 0 && (s.match(/<li\b/g) || []).length === (s.match(/<li\b[\s\S]*?<a href="#/g) || []).length)
      || (/^<(div|form|fieldset|p)\b/.test(s) && /<(button|input|select|textarea)\b/.test(s));
    if (accion) { visible(b); continue; }
    if (/^<p\b/.test(s) && !vioResumen && !vioP && grupo === null) { vioP = true; visible(b); continue; }
    oculto(b);
  }
  cierra();
  return res.join('\n');
}

module.exports = function simplificar(body) {
  return body.replace(/(<section id="([\w-]+)"[^>]*>)([\s\S]*?)(<\/section>)/g, (m, open, id, inner, close) =>
    COMPLETAS.has(id) ? m : open + '\n' + simplificaSeccion(id, inner) + '\n' + close);
};
