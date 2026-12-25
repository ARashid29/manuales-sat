// Pago para no generar intereses (PPNGI): el compromiso principal de cada tarjeta de crédito.
// Regla: el PPNGI sale SOLO del estado de cuenta (capturado a mano o leído del PDF). Si no está registrado se muestra
// «Pendiente de registrar»; nunca se sustituye por el saldo actual, el saldo al corte ni una estimación.
// Funciones puras: no tocan el DOM ni la red.
// Ojo: la fecha límite se llama fechaLimite (no «limite»): el sanitizador trata «limite» como número (límite de crédito).
import { sumarDias, sumarMeses } from './format.js';
import { infoTarjeta, saldoCuenta } from './finanzas.js';

const r2 = (n) => Math.round(n * 100) / 100;
const RE_DIA = /^\d{4}-\d{2}-\d{2}$/;
export const MAX_ESTADOS = 24;
/** Importes del estado de cuenta que se guardan (en pesos; en disco van en centavos). */
export const CAMPOS_ESTADO = ['ppngi', 'minimo', 'minimoMsi', 'saldoCorte'];
const TOLERANCIA_CORTE = 3; // días: el banco puede mover el corte por fin de semana o día festivo

const montoOpcional = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(+v) || +v < 0 || +v > 1e10 ? null : r2(+v));

/** Limpia un estado de cuenta (al capturar o al importar un respaldo). Devuelve null si no sirve. */
export function normalizarEstado(x) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
  if (!RE_DIA.test(x.corte || '') || !RE_DIA.test(x.fechaLimite || '') || x.fechaLimite <= x.corte) return null;
  const o = { corte: x.corte, fechaLimite: x.fechaLimite, fuente: x.fuente === 'estado' ? 'estado' : 'manual' };
  for (const k of CAMPOS_ESTADO) o[k] = montoOpcional(x[k]);
  if (RE_DIA.test(x.registrado || '')) o.registrado = x.registrado;
  return o;
}

/** Guarda (o reemplaza, si ya hay uno con el mismo corte) el estado de cuenta de una tarjeta. Modifica la cuenta. */
export function registrarEstado(c, datos, hoy) {
  const est = normalizarEstado({ ...datos, registrado: hoy });
  if (!est) return null;
  c.estados = [est, ...(Array.isArray(c.estados) ? c.estados : []).filter((x) => x.corte !== est.corte)]
    .sort((a, b) => b.corte.localeCompare(a.corte)).slice(0, MAX_ESTADOS);
  return est;
}

/** ¿El movimiento es un pago a esta tarjeta? (transferencia desde otra cuenta, o abono directo). */
export const esPagoA = (c, m) => (m.tipo === 'transferencia' && m.cuentaDestinoId === c.id) || (m.tipo === 'ingreso' && m.cuentaId === c.id);

/**
 * Pagos que cubren la obligación de un corte: los ligados a ese periodo y los no ligados hechos después del corte y
 * antes del siguiente. Un pago ligado a otro periodo nunca se cuenta aquí.
 */
export function pagosDeObligacion(c, movimientos, corte) {
  const siguiente = sumarMeses(corte, 1);
  return movimientos.filter((m) => esPagoA(c, m) && (m.obligacion ? m.obligacion === corte : m.fecha > corte && m.fecha <= siguiente));
}

/**
 * Obligación vigente de una tarjeta. Devuelve:
 * { pendiente, estado, fechaLimite, ppngi, minimo, minimoMsi, saldoCorte, saldoActual, pagado, confirmado, falta,
 *   cubierto, pagos, diasParaLimite, vencido }
 * pendiente = true cuando no hay estado de cuenta registrado del último corte: ppngi y demás importes quedan en null.
 */
export function obligacionTarjeta(c, movimientos, hoy) {
  const i = infoTarjeta(c, movimientos, hoy);
  const saldoActual = r2(Math.max(0, -saldoCuenta(c, movimientos)));
  const desde = sumarDias(i.ultimoCorte, -TOLERANCIA_CORTE);
  const estado = (Array.isArray(c.estados) ? c.estados : []).find((x) => x.corte <= hoy && x.corte >= desde) || null;
  const corte = estado ? estado.corte : i.ultimoCorte;
  const pagos = pagosDeObligacion(c, movimientos, corte);
  const pagado = r2(pagos.reduce((a, m) => a + m.monto, 0));
  const confirmado = r2(pagos.filter((m) => m.confirmado).reduce((a, m) => a + m.monto, 0));
  const fechaLimite = estado ? estado.fechaLimite : i.fechaLimite;
  const ppngi = estado ? estado.ppngi : null;
  const falta = ppngi === null ? null : r2(Math.max(0, ppngi - pagado));
  const dias = Math.round((Date.parse(fechaLimite) - Date.parse(hoy)) / 86400000);
  return {
    pendiente: ppngi === null, estado, corte, fechaLimite, ppngi,
    minimo: estado?.minimo ?? null, minimoMsi: estado?.minimoMsi ?? null, saldoCorte: estado?.saldoCorte ?? null,
    saldoActual, pagado, confirmado, falta, cubierto: falta !== null && falta <= 0.005, pagos,
    diasParaLimite: dias, vencido: dias < 0 && falta !== null && falta > 0.005,
  };
}

/**
 * Compromisos de tarjetas con fecha límite entre dos fechas (presupuesto y flujo de efectivo). Una entrada por tarjeta y
 * corte: el plan de pagos de la tarjeta no agrega otra obligación, solo se muestra como referencia.
 */
export function compromisosTarjetas(e, hoy, desde, hasta) {
  const r = [];
  for (const c of e.cuentas.filter((x) => x.tipo === 'credito')) {
    const o = obligacionTarjeta(c, e.movimientos, hoy);
    if (o.fechaLimite < desde || o.fechaLimite > hasta) continue;
    if (o.pendiente && o.saldoActual <= 0.005 && !o.pagado) continue; // tarjeta en ceros y sin estado: nada que pagar
    r.push({ cuenta: c, ...o });
  }
  return r.sort((a, b) => a.fechaLimite.localeCompare(b.fechaLimite));
}

/** Texto del importe de un pago próximo (HTML ya escapado: solo cifras y texto fijo). */
export function montoProximo(p, mxn) {
  if (p.pendiente) return '<span class="chip">Pendiente de registrar</span>';
  if (p.parcial) return `${mxn(p.monto)}<br><span class="chico">falta de ${mxn(p.ppngi)}</span>`;
  return mxn(p.monto);
}

/**
 * Lista de compromisos de tarjetas (HTML). esc y mxn se reciben para no depender del DOM.
 * Devuelve '' si no hay compromisos.
 */
export function listaCompromisos(lista, { esc, mxn, fecha }) {
  if (!lista.length) return '';
  return `<ul class="lista">${lista.map((o) => `<li><span class="crece"><strong>${esc(o.cuenta.nombre)}</strong><br><span class="chico">PPNGI · vence el ${fecha(o.fechaLimite)}</span></span>
    <span class="monto">${o.pendiente ? '<span class="chip">Pendiente de registrar</span>' : o.cubierto ? `${mxn(o.ppngi)}<br><span class="chico pos">cubierto</span>` : o.pagado > 0 ? `${mxn(o.falta)}<br><span class="chico">falta de ${mxn(o.ppngi)}</span>` : mxn(o.ppngi)}</span></li>`).join('')}</ul>`;
}
/** Suma de lo que falta pagar de los compromisos registrados y cuántos siguen pendientes de registrar. */
export function totalCompromisos(lista) {
  return { falta: r2(lista.reduce((a, o) => a + (o.falta || 0), 0)), pendientes: lista.filter((o) => o.pendiente).length };
}
