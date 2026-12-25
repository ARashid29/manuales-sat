// Interpreta el texto leído de un ticket de compra: comercio, fecha, total y renglones. Funciones puras.
// El texto viene de un lector OCR y puede traer errores: todo se muestra al usuario para corregir.
import { primeraFecha } from './estado-cuenta.js';

const MAX_TEXTO = 20000;
const MAX_RENGLONES = 80;
const sinAcentos = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Renglones que no son artículos
const NO_ARTICULO = /\b(sub\s*-?\s*total|total|iva|i\.v\.a|ieps|impuesto|cambio|efectivo|tarjeta|pago|pagado|recibido|su pago|propina|descuento total|ahorro total|saldo|puntos|monedero|articulos|art\.|folio|ticket|caja|cajero|rfc|tel|cp\b|transaccion|autorizacion|aut\b|ref\b|vuelto|debito|credito|visa|master|amex)\b/;
const RE_TOTAL = /\b(total(?!\s*de\s*art)|importe total|total a pagar|gran total|tota1|t0tal)\b/;

/** Corrige confusiones típicas del OCR dentro de un número: O→0, l/I→1, S→5, coma decimal. */
function normalizarNumero(t) {
  return t.replace(/[Oo]/g, '0').replace(/[lI|]/g, '1').replace(/S/g, '5').replace(/\s/g, '');
}
/** Último monto con dos decimales de un renglón (formato 1,234.56 o 1234,56). */
export function montoFinal(linea) {
  const m = [...linea.matchAll(/(-?)\$?\s?([\dOolIS]{1,3}(?:[,.\s][\dOolIS]{3})*[.,][\dOolIS]{2})(?![\d.,])/g)];
  if (!m.length) return null;
  const ult = m[m.length - 1];
  let t = normalizarNumero(ult[2]);
  // El último separador es el decimal; los demás son de miles
  const dec = Math.max(t.lastIndexOf('.'), t.lastIndexOf(','));
  t = t.slice(0, dec).replace(/[.,]/g, '') + '.' + t.slice(dec + 1);
  const v = +t;
  if (!Number.isFinite(v) || v <= 0 || v > 1e7) return null;
  return { valor: Math.round(v * 100) / 100, negativo: ult[1] === '-', indice: ult.index };
}

/**
 * Devuelve { comercio, fecha, total, items: [{ nombre, monto }], sumaItems, diferencia }.
 * total: el renglón «total» (no subtotal) más alto; si no hay, el monto mayor del ticket.
 */
export function leerTicket(texto) {
  const lineas = String(texto || '').slice(0, MAX_TEXTO).replace(/\r/g, '').split('\n')
    .map((l) => l.replace(/[^\S\n]+/g, ' ').trim()).filter((l) => l.length > 1).slice(0, 400);
  const norm = lineas.map(sinAcentos);
  let total = null, idxTotal = -1;
  norm.forEach((l, i) => {
    if (!RE_TOTAL.test(l) || /sub\s*-?\s*total/.test(l)) return;
    const m = montoFinal(lineas[i]) || montoFinal(lineas[i + 1] || '');
    if (m && (total === null || m.valor >= total)) { total = m.valor; idxTotal = i; }
  });
  const items = [];
  const hasta = idxTotal >= 0 ? idxTotal : lineas.length;
  for (let i = 0; i < hasta && items.length < MAX_RENGLONES; i++) {
    if (NO_ARTICULO.test(norm[i])) continue;
    const m = montoFinal(lineas[i]);
    if (!m) continue;
    let nombre = lineas[i].slice(0, m.indice).replace(/^\s*\d+\s*[xX*]?\s*(?=\D)/, '').replace(/\$?\s*-?\s*$/, '')
      .replace(/[^\p{L}\p{N} .,&%/()-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!/\p{L}{2,}/u.test(nombre)) nombre = 'Artículo';
    items.push({ nombre, monto: m.negativo ? -m.valor : m.valor });
  }
  // Descuentos (montos negativos) se restan del artículo anterior
  const limpios = [];
  for (const it of items) {
    if (it.monto < 0 && limpios.length) limpios[limpios.length - 1].monto = Math.max(0, Math.round((limpios[limpios.length - 1].monto + it.monto) * 100) / 100);
    else if (it.monto > 0) limpios.push(it);
  }
  if (total === null) {
    const todos = lineas.map((l) => montoFinal(l)?.valor || 0);
    total = todos.length ? Math.max(0, ...todos) || null : null;
  }
  // Comercio: primer renglón con letras que no sea dato fiscal
  const comercio = (lineas.find((l, i) => /\p{L}{3,}/u.test(l) && !/rfc|r\.f\.c|tel|calle|av\.|col\.|c\.p|ticket|folio|fecha/.test(norm[i])) || '')
    .replace(/[^\p{L}\p{N} .,&'-]/gu, '').trim().slice(0, 40);
  const sumaItems = Math.round(limpios.reduce((a, x) => a + x.monto, 0) * 100) / 100;
  return {
    comercio, fecha: primeraFecha(lineas.join('\n')), total,
    items: limpios, sumaItems, diferencia: total !== null ? Math.round((total - sumaItems) * 100) / 100 : null,
  };
}
