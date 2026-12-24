// Gráficas en SVG propio (sin librerías). Accesibles: incluyen título y tabla equivalente para lector de pantalla.
import { esc, mxn, mxn0 } from './format.js';

/**
 * Barras verticales agrupadas.
 * datos: [{ etiqueta, valores: [n, n] }], series: [{ nombre, color }]
 */
export function barras(datos, series, { titulo = 'Gráfica', alto = 180 } = {}) {
  const ancho = 340, margenIzq = 8, margenInf = 24, margenSup = 16;
  const max = Math.max(1, ...datos.flatMap((d) => d.valores));
  const grupoAncho = (ancho - margenIzq) / Math.max(1, datos.length);
  const barraAncho = Math.min(22, (grupoAncho - 10) / series.length);
  const h = alto - margenInf - margenSup;
  let svg = `<svg class="grafica" viewBox="0 0 ${ancho} ${alto}" role="img" aria-labelledby="g-t-${titulo.length}"><title id="g-t-${titulo.length}">${esc(titulo)}</title>`;
  svg += `<line x1="0" x2="${ancho}" y1="${alto - margenInf}" y2="${alto - margenInf}" stroke="currentColor" stroke-opacity=".25"/>`;
  datos.forEach((d, i) => {
    const x0 = margenIzq + i * grupoAncho + (grupoAncho - barraAncho * series.length) / 2;
    d.valores.forEach((v, j) => {
      const bh = Math.max(v > 0 ? 2 : 0, v / max * h);
      svg += `<rect x="${x0 + j * barraAncho}" y="${alto - margenInf - bh}" width="${barraAncho - 3}" height="${bh}" rx="3" style="fill:${series[j].color}"><title>${esc(d.etiqueta)} · ${esc(series[j].nombre)}: ${mxn(v)}</title></rect>`;
    });
    svg += `<text x="${margenIzq + i * grupoAncho + grupoAncho / 2}" y="${alto - 6}" text-anchor="middle">${esc(d.etiqueta)}</text>`;
  });
  svg += `<text x="${ancho - 2}" y="12" text-anchor="end">máx. ${mxn0(max)}</text></svg>`;
  const leyenda = `<div class="leyenda" aria-hidden="true">${series.map((s) => `<span><i class="punto" style="background:${s.color}"></i>${esc(s.nombre)}</span>`).join('')}</div>`;
  const tabla = `<table class="sr"><caption>${esc(titulo)}</caption><thead><tr><th>Periodo</th>${series.map((s) => `<th>${esc(s.nombre)}</th>`).join('')}</tr></thead><tbody>${datos.map((d) => `<tr><td>${esc(d.etiqueta)}</td>${d.valores.map((v) => `<td>${mxn(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  return svg + leyenda + tabla;
}

/** Línea de saldo (para comparar escenarios). series: [{nombre,color,puntos:[n...]}] */
export function lineas(series, { titulo = 'Gráfica', alto = 180, etiquetas = [] } = {}) {
  const ancho = 340, m = 20;
  const todos = series.flatMap((s) => s.puntos);
  const max = Math.max(1, ...todos), min = Math.min(0, ...todos);
  const n = Math.max(2, ...series.map((s) => s.puntos.length));
  const X = (i) => m + i * (ancho - 2 * m) / (n - 1);
  const Y = (v) => alto - m - (v - min) / (max - min || 1) * (alto - 2 * m);
  let svg = `<svg class="grafica" viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="${esc(titulo)}">`;
  svg += `<line x1="${m}" x2="${ancho - m}" y1="${Y(0)}" y2="${Y(0)}" stroke="currentColor" stroke-opacity=".25"/>`;
  for (const s of series) svg += `<polyline fill="none" style="stroke:${s.color}" stroke-width="3" stroke-linejoin="round" points="${s.puntos.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ')}"/>`;
  etiquetas.forEach((t, i) => { if (t) svg += `<text x="${X(i)}" y="${alto - 4}" text-anchor="middle">${esc(t)}</text>`; });
  svg += `<text x="${ancho - 2}" y="12" text-anchor="end">${mxn0(max)}</text></svg>`;
  return svg + `<div class="leyenda">${series.map((s) => `<span><i class="punto" style="background:${s.color}"></i>${esc(s.nombre)}</span>`).join('')}</div>`;
}
