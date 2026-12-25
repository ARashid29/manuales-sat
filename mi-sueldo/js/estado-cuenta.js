// Lee el texto copiado del estado de cuenta (PDF) de una tarjeta de crédito: fechas, pagos y compras a meses.
// Funciones puras: no tocan el DOM ni la red. Cada banco lo presenta distinto, por eso todo se muestra para revisar.

const MAX_TEXTO = 200000;
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES_EN = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const sinAcentos = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const pad = (n) => String(n).padStart(2, '0');

const RE_DINERO = /(?<![\d.,])-?\$?\s?(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d{1,12}\.\d{2})(?!\d)/g;
export function montos(linea) { return [...linea.matchAll(RE_DINERO)].map((m) => +m[1].replace(/,/g, '')); }

const RE_FECHA = /(?<!\d)(\d{1,2})[^\S\n]*(?:[/.-]|[^\S\n]+de[^\S\n]+|[^\S\n])[^\S\n]*(\d{1,2}|[a-z]{3,10})\.?[^\S\n]*(?:[/.-]|[^\S\n]+de[^\S\n]+|[^\S\n])[^\S\n]*(\d{4}|\d{2})(?!\d)/;
/** Primera fecha que aparezca en el texto. Formatos: 05/12/2026, 05-dic-2026, 5 de diciembre de 2026, 05 DIC 26. */
export function primeraFecha(t) {
  const s = sinAcentos(t);
  const re = new RegExp(RE_FECHA.source, 'g');
  for (let m = re.exec(s); m; m = re.exec(s)) {
    re.lastIndex = m.index + 1; // permite coincidencias encimadas: un falso positivo no se «come» la fecha real
    let mes = +m[2];
    if (Number.isNaN(mes)) { const p = m[2].slice(0, 3); mes = MESES.indexOf(p) + 1 || MESES_EN.indexOf(p) + 1; }
    let y = +m[3]; if (y < 100) y += 2000;
    const d = +m[1];
    if (mes >= 1 && mes <= 12 && d >= 1 && d <= new Date(y, mes, 0).getDate() && y >= 2000 && y < 2100) return `${y}-${pad(mes)}-${pad(d)}`;
  }
  return null;
}

// Etiquetas comunes en estados de cuenta en México (sin acentos, minúsculas)
const ETIQUETAS = {
  fechaCorte: [/fecha (?:de )?corte/, /corte(?: del periodo)?:/],
  fechaLimite: [/fecha limite (?:de|para (?:realizar (?:el|tu|su) )?)?pago/, /pagar antes (?:de|del)/, /fecha limite/],
  pagoNoIntereses: [/pago para no generar intereses/, /pago sin intereses/],
  pagoMinimo: [/pago minimo(?! mas)/],
  pagoMinimoMsi: [/pago minimo mas (?:compras|mensualidades|cargos|meses|msi)/],
  saldoCorte: [/saldo (?:deudor )?(?:total )?al corte/],
  saldoTotal: [/saldo deudor total/, /adeudo total/, /saldo total/, /saldo al corte/, /saldo actual/, /deuda total/],
  limiteCredito: [/limite de credito/],
};
const TIPO = { fechaCorte: 'fecha', fechaLimite: 'fecha', pagoNoIntereses: 'monto', pagoMinimo: 'monto', pagoMinimoMsi: 'monto', saldoCorte: 'monto', saldoTotal: 'monto', limiteCredito: 'monto' };

/** Busca el valor (fecha o monto) que sigue a una etiqueta, en la misma línea o la siguiente. */
function valorTras(lineas, i, pos, tipo) {
  const resto = [lineas[i].slice(pos), lineas[i + 1] || '', lineas[i + 2] || ''];
  for (const t of resto) {
    if (tipo === 'fecha') { const f = primeraFecha(t); if (f) return f; }
    else { const m = montos(t).filter((x) => x >= 0); if (m.length) return m[0]; }
  }
  return null;
}

const RE_PLAZO = /(?:^|[^\d/])(\d{1,2})\s*(?:de|\/)\s*(\d{1,2})(?![\d/])/;
const RE_SECCION = /meses sin intereses|compras? a meses|\bmsi\b|diferid|plan(?:es)? de pago|meses con intereses|cargos diferidos/;

/**
 * Analiza el texto del estado de cuenta. Devuelve los datos encontrados y las compras a meses detectadas.
 * Una compra a meses se reconoce por «4 de 12» (o «4/12» dentro de una sección de meses) y al menos un monto.
 */
export function leerEstadoCuenta(texto) {
  const crudo = String(texto || '').slice(0, MAX_TEXTO).replace(/\r/g, '');
  const lineas = crudo.split('\n').map((l) => l.replace(/\s+/g, ' ').trim().slice(0, 1000)).filter(Boolean).slice(0, 5000);
  const norm = lineas.map(sinAcentos);
  const datos = {};
  for (const [campo, res] of Object.entries(ETIQUETAS)) {
    for (const re of res) {
      const i = norm.findIndex((l) => re.test(l));
      if (i < 0) continue;
      const v = valorTras(norm, i, norm[i].search(re), TIPO[campo]);
      if (v !== null) { datos[campo] = v; break; }
    }
  }
  const tasa = crudo && sinAcentos(crudo).match(/tasa (?:de interes )?(?:anual|ordinaria)[^%\d]{0,40}(\d{1,3}(?:\.\d{1,2})?)\s*%/);
  if (tasa && +tasa[1] > 0 && +tasa[1] < 200) datos.tasa = +tasa[1];

  const compras = [];
  let enSeccion = false;
  norm.forEach((l, i) => {
    if (RE_SECCION.test(l)) enSeccion = true;
    const m = l.match(RE_PLAZO);
    if (!m) return;
    const usaDe = /\d\s*de\s*\d/.test(m[0]);
    if (!usaDe && !enSeccion) return;
    const k = +m[1], n = +m[2];
    if (!(n >= 2 && n <= 60 && k >= 1 && k <= n)) return;
    // Quita fechas antes de buscar montos para no confundirlas
    const sinFechas = lineas[i].replace(new RegExp(RE_FECHA.source, 'gi'), ' ');
    const ms = montos(sinFechas.replace(m[0].trim(), ' ')).filter((x) => x > 0);
    if (!ms.length) return;
    const nombre = lineas[i].slice(0, lineas[i].search(/\d/) > 0 ? lineas[i].search(/\d/) : 40).replace(/[^\p{L}\p{N} .,&*-]/gu, '').trim().slice(0, 40) || `Compra a ${n} meses`;
    const original = Math.max(...ms);
    // Mensualidad: el monto que más se parece a original / n
    const ideal = original / n;
    const mensualidad = ms.reduce((a, x) => (Math.abs(x - ideal) < Math.abs(a - ideal) ? x : a), ms[0]);
    // Con «4/12» (puede ser fecha) se exige más evidencia: dos montos y una mensualidad acorde al plazo
    if (!usaDe && !(ms.length >= 2 && mensualidad >= ideal * 0.9 && mensualidad <= ideal * 1.6)) return;
    const pctM = lineas[i].match(/(\d{1,3}(?:\.\d{1,2})?)\s*%/);
    compras.push({ nombre, monto: original, meses: n, pagadas: k, mensualidad, tasa: pctM ? +pctM[1] : 0, linea: lineas[i].slice(0, 160) });
  });
  return { datos, compras: compras.slice(0, 60), lineas: lineas.length };
}
