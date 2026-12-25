// Cálculos financieros puros: saldos, tarjetas, recurrentes, metas, deudas y crédito.
import { redondear as r2, sumar, sumarDias, sumarMeses, difDias, deISO, aISO, diasDelMes, uid, mesClave } from './format.js';
import { PERIODOS } from './fiscal.js';
import { montoPropio, categoria } from './presupuesto.js';
import { pagoSiguiente, periodoDe } from './periodos.js';
import { obligacionTarjeta } from './ppngi.js';

// ---------------- Cuentas ----------------
const ico = (n) => `<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#${n}"></use></svg>`;
// clase: 'tienes' (dinero tuyo) o 'debes' (deuda). Débito / nómina no cambia.
export const TIPOS_CUENTA = {
  efectivo: { nombre: 'Efectivo', clase: 'tienes', ico: ico('payments') },
  debito: { nombre: 'Débito / nómina', clase: 'tienes', ico: ico('account_balance') },
  ahorro: { nombre: 'Ahorro o inversión con rendimiento', clase: 'tienes', ico: ico('savings') },
  credito: { nombre: 'Tarjeta de crédito', clase: 'debes', ico: ico('credit_card') },
};
export const SUBTIPOS_AHORRO = {
  app: 'Cuenta o "cajita" en una app', sofipo: 'SOFIPO', cetes: 'CETES', plazo: 'Pagaré o plazo fijo', caja: 'Caja o fondo de ahorro (descuento de nómina)', otro: 'Otro',
};
/** Ahorro de plazo indefinido (caja o fondo de ahorro): cuenta en tu patrimonio, pero no es dinero disponible. */
export const noDisponible = (c) => c?.tipo === 'ahorro' && c.disponibilidad === 'indefinido';

/**
 * Aportaciones automáticas a cajas de ahorro de plazo indefinido: en cada día de pago (según tu periodicidad) registra
 * tu aportación (y la de la empresa, si hay) como transferencia hacia la caja. No es gasto ni ingreso, así que no mueve
 * tu presupuesto. Si se descuenta de nómina no sale de ninguna cuenta (tu sueldo ya llega sin ese monto); si no, sale
 * de la cuenta elegida. No registra hacia atrás: empieza en el siguiente día de pago después de activarla.
 */
export function aplicarCajasAhorro(e, hoy) {
  let n = 0;
  for (const c of e.cuentas) {
    if (!noDisponible(c) || !(+c.aportacion > 0 || +c.aportacionEmpresa > 0)) continue;
    if (!c.ultimaAportacion) { c.ultimaAportacion = periodoDe(e.config, hoy).inicio; continue; }
    let f = pagoSiguiente(e.config, c.ultimaAportacion), g = 0;
    while (f <= hoy && g++ < 400) {
      const origen = c.descuentoNomina === false && e.cuentas.some((x) => x.id === c.cuentaOrigenId && x.id !== c.id) ? c.cuentaOrigenId : null;
      if (+c.aportacion > 0) e.movimientos.push({ id: uid(), tipo: 'transferencia', monto: r2(+c.aportacion), categoria: 'transferencia', cuentaId: origen, cuentaDestinoId: c.id, fecha: f, nota: `Aportación a ${c.nombre}`.slice(0, 80), aportacionCaja: true });
      if (+c.aportacionEmpresa > 0) e.movimientos.push({ id: uid(), tipo: 'transferencia', monto: r2(+c.aportacionEmpresa), categoria: 'transferencia', cuentaId: null, cuentaDestinoId: c.id, fecha: f, nota: `Aportación de la empresa a ${c.nombre}`.slice(0, 80), aportacionCaja: true });
      c.ultimaAportacion = f; n++;
      f = pagoSiguiente(e.config, f);
    }
  }
  return n;
}
export const esDeuda = (c) => TIPOS_CUENTA[c?.tipo]?.clase === 'debes';

// ---------------- Rendimiento ----------------
/**
 * Rendimiento estimado de una cuenta de ahorro.
 * tasaAnual en %, capitalización mensual. tope: monto máximo que paga rendimiento (0 = sin tope).
 * retencionAnual: retención provisional de ISR en % anual sobre el capital (config del año).
 */
export function rendimientoEstimado(saldo, tasaAnual, { tope = 0, retencionAnual = 0 } = {}) {
  const base = Math.max(0, tope > 0 ? Math.min(+saldo || 0, tope) : +saldo || 0);
  const i = (+tasaAnual || 0) / 100 / 12;
  const mensual = base * i;
  const anual = base * ((1 + i) ** 12 - 1);
  const retencion = base * (+retencionAnual || 0) / 100;
  return { base: r2(base), mensual: r2(mensual), anual: r2(anual), retencionAnual: r2(retencion), netoAnual: r2(Math.max(0, anual - retencion)), netoMensual: r2(Math.max(0, mensual - retencion / 12)) };
}
function finDeMes(clave) { const [y, m] = clave.split('-').map(Number); return aISO(new Date(y, m, 0)); }
function mesSiguiente(clave) { const [y, m] = clave.split('-').map(Number); const d = new Date(y, m, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
function mesAnterior(clave) { const [y, m] = clave.split('-').map(Number); const d = new Date(y, m - 2, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
export const mesesEntre = (a, b) => { const [y1, m1] = a.split('-').map(Number), [y2, m2] = b.split('-').map(Number); return (y2 - y1) * 12 + (m2 - m1); };
export { mesSiguiente, mesAnterior };

/**
 * Registra como ingreso «estimado» el rendimiento de cada mes ya terminado en cuentas de ahorro con interesAuto.
 * Usa el saldo al cierre de cada mes. Modifica el estado. Devuelve cuántos movimientos agregó.
 */
export function aplicarRendimientos(e, hoy, retencionAnual = 0) {
  let n = 0;
  const actual = mesClave(hoy);
  for (const c of e.cuentas) {
    if (c.tipo !== 'ahorro' || !c.interesAuto || !(+c.rendimiento > 0)) continue;
    if (!c.ultimoInteres) { c.ultimoInteres = mesAnterior(actual); continue; }
    let m = mesSiguiente(c.ultimoInteres), g = 0;
    while (m < actual && g++ < 36) {
      if (c.vence && c.disponibilidad === 'plazo' && finDeMes(m) > c.vence && m > mesClave(c.vence)) break;
      const saldo = saldoCuenta(c, e.movimientos, finDeMes(m));
      const r = rendimientoEstimado(saldo, c.rendimiento, { tope: +c.tope || 0, retencionAnual });
      if (r.netoMensual > 0) {
        e.movimientos.push({ id: uid(), tipo: 'ingreso', monto: r.netoMensual, categoria: 'otros_ingresos', cuentaId: c.id, fecha: finDeMes(m), nota: `Rendimiento estimado de ${c.nombre}`, estimado: true });
        n++;
      }
      c.ultimoInteres = m;
      m = mesSiguiente(m);
    }
  }
  return n;
}

// ---------------- Tarjeta: compras a meses ----------------
/**
 * Compra a meses: { monto, meses, tasa, pagadas (al registrarla), mesInicio: 'aaaa-mm' del corte en que se cobra la
 * siguiente mensualidad }. Devuelve la mensualidad y cuántas van cobradas al corte del mes dado.
 */
export function estadoCompraMeses(compra, mesCorte) {
  const n = Math.max(1, Math.round(+compra.meses || 1));
  const tasa = +compra.tasa || 0;
  const mensualidad = tasa ? pagoFijo(+compra.monto, tasa, n, { iva: true }).pago : r2(+compra.monto / n);
  const desde = compra.mesInicio || mesCorte;
  const cobradas = Math.min(n, Math.max(0, +compra.pagadas || 0) + Math.max(0, mesesEntre(desde, mesCorte) + 1));
  const restantes = n - cobradas;
  return { mensualidad, cobradas, restantes, meses: n, terminada: restantes <= 0, pendienteDespues: r2(mensualidad * restantes) };
}
/**
 * Saldo diferido (mensualidades que aún no se cobran) de las compras a meses de una tarjeta.
 * hasta: fecha del corte; una compra nueva registrada después del corte todavía no está en ese corte.
 */
export function diferidoTarjeta(cuenta, mesCorte, hasta = null) {
  return r2((cuenta.comprasMeses || []).filter((c) => !hasta || c.incluida || !c.fecha || c.fecha <= hasta)
    .reduce((a, c) => a + estadoCompraMeses(c, mesCorte).pendienteDespues, 0));
}

// ---------------- Tarjeta: plan para repartir la deuda ----------------
/**
 * Mensualidades futuras de las compras a meses: obligatorias[k] es lo que se cobra en el mes k del plan
 * (k = 0 es el primer pago; su mensualidad ya está dentro de la deuda revolvente del corte).
 */
export function mensualidadesFuturas(compras, mesCorte) {
  const est = (compras || []).map((c) => estadoCompraMeses(c, mesCorte)).filter((x) => x.restantes > 0);
  const largo = est.reduce((a, x) => Math.max(a, x.restantes), 0);
  const obl = [0];
  for (let k = 1; k <= largo; k++) obl.push(r2(est.reduce((a, x) => a + (x.restantes >= k ? x.mensualidad : 0), 0)));
  return obl;
}
/**
 * Simula pagar una tarjeta mes a mes. revolvente: deuda que sí genera intereses (tasa anual + IVA 16 %).
 * obligatorias: mensualidades de compras a meses por mes. En cada pago se cubre primero la mensualidad del mes,
 * luego la parte con intereses y, si sobra, se adelantan mensualidades (de la última hacia atrás).
 * Lo que no alcance a cubrir una mensualidad pasa a generar intereses.
 */
export function simularTarjeta(revolvente, tasaAnual, obligatorias, pagos) {
  const i = (+tasaAnual || 0) / 100 / 12 * 1.16;
  let rev = Math.max(0, +revolvente || 0);
  const obl = (obligatorias || [0]).slice();
  const largo = Math.max(pagos.length, obl.length);
  while (obl.length < largo) obl.push(0);
  const filas = [];
  for (let k = 0; k < pagos.length; k++) {
    let p = r2(Math.max(0, +pagos[k] || 0));
    const mens = obl[k], aMens = Math.min(p, mens); p = r2(p - aMens); rev = r2(rev + mens - aMens);
    const aRev = Math.min(p, rev); rev = r2(rev - aRev); p = r2(p - aRev);
    for (let j = obl.length - 1; j > k && p > 0; j--) { const x = Math.min(p, obl[j]); obl[j] = r2(obl[j] - x); p = r2(p - x); }
    // Lo que quedó sin pagar genera intereses para el mes siguiente
    const interes = r2(rev * i); rev = r2(rev + interes);
    filas.push({ n: k + 1, pago: r2(+pagos[k] || 0), mensualidades: mens, interes, saldoConIntereses: rev, diferido: r2(obl.slice(k + 1).reduce((a, x) => a + x, 0)), sobra: p });
  }
  const pendienteMeses = r2(obl.slice(pagos.length).reduce((a, x) => a + x, 0));
  return { filas, falta: r2(rev + pendienteMeses), sobra: r2(filas.reduce((a, f) => a + f.sobra, 0)), intereses: r2(filas.reduce((a, f) => a + f.interes, 0)) };
}
/** Ajusta el último pago para que el plan termine exactamente en 0. */
function cuadrar(revolvente, tasa, obl, pagos) {
  for (let v = 0; v < 3; v++) { const s = simularTarjeta(revolvente, tasa, obl, pagos); pagos[pagos.length - 1] = r2(Math.max(0, pagos[pagos.length - 1] + s.falta - s.sobra)); }
  return pagos;
}
/**
 * Formas automáticas de repartir la deuda:
 *  - 'iguales': el mismo pago cada mes durante N meses.
 *  - 'mensualidades': cada mes pagas las mensualidades que toquen + una parte fija de lo que genera intereses (N meses).
 *  - 'intereses': pagas un monto fijo M al mes; primero se liquida lo que genera intereses y después lo de meses.
 * Devuelve { pagos } o { error }.
 */
export function planAutomatico({ revolvente, tasa = 0, obligatorias = [0], modo = 'iguales', meses = 6, montoMensual = 0 }) {
  const obl = obligatorias.length ? obligatorias : [0];
  const total = r2(revolvente + obl.reduce((a, x) => a + x, 0));
  if (!(total > 0)) return { error: 'No hay deuda que repartir.' };
  if (modo === 'mensualidades') {
    const n = Math.max(1, Math.min(120, Math.round(+meses || 1)));
    const largo = Math.max(n, obl.length);
    const armar = (parte) => Array.from({ length: largo }, (_, k) => r2((k < n ? parte : 0) + (obl[k] || 0)));
    let lo = 0, hi = revolvente * 2 + 1;
    for (let v = 0; v < 60; v++) { const mid = (lo + hi) / 2; if (simularTarjeta(revolvente, tasa, obl, armar(mid)).falta > 0.005) lo = mid; else hi = mid; }
    return { pagos: cuadrar(revolvente, tasa, obl, armar(Math.ceil(hi * 100) / 100)) };
  }
  if (modo === 'intereses') {
    const m = r2(+montoMensual || 0);
    if (!(m > 0)) return { error: 'Escribe cuánto puedes pagar al mes.' };
    const pagos = [];
    let s;
    do { pagos.push(m); s = simularTarjeta(revolvente, tasa, obl, pagos); } while (s.falta > 0.005 && pagos.length < 120 && !(pagos.length > 3 && s.filas[s.filas.length - 1].saldoConIntereses >= s.filas[s.filas.length - 2].saldoConIntereses && s.filas[s.filas.length - 1].saldoConIntereses > 0));
    if (s.falta > 0.005) return { error: 'Con ese pago la deuda no baja (o tardarías más de 10 años). Sube el monto.' };
    return { pagos: cuadrar(revolvente, tasa, obl, pagos) };
  }
  // iguales: búsqueda binaria del pago fijo
  const n = Math.max(1, Math.min(120, Math.round(+meses || 1)));
  let lo = 0, hi = total * 2 + 1;
  for (let v = 0; v < 60; v++) { const mid = (lo + hi) / 2; if (simularTarjeta(revolvente, tasa, obl, Array(n).fill(mid)).falta > 0.005) lo = mid; else hi = mid; }
  return { pagos: cuadrar(revolvente, tasa, obl, Array(n).fill(r2(Math.ceil(hi * 100) / 100))) };
}
/** Revisa un reparto manual: debe terminar exactamente en 0 (con tasa 0, la suma debe ser igual al total). */
export function revisarPlanManual({ revolvente, tasa = 0, obligatorias = [0], pagos }) {
  const s = simularTarjeta(revolvente, tasa, obligatorias, pagos);
  const suma = r2(pagos.reduce((a, x) => a + (+x || 0), 0));
  const bajos = s.filas.filter((f) => f.pago + 0.005 < f.mensualidades).map((f) => f.n);
  return { ok: s.falta <= 0.5 && s.sobra <= 0.5, falta: s.falta, sobra: s.sobra, suma, necesario: r2(suma + s.falta - s.sobra), intereses: s.intereses, mesesBajos: bajos, filas: s.filas };
}
/**
 * Rellena los meses del plan DESPUÉS del mes k para que el plan termine en 0 (deuda total + intereses, si hay tasa).
 * Los meses 0..k no se tocan: al cambiar un mes, solo se recalculan los siguientes.
 * Cada mes rellenado lleva el mismo pago, pero nunca menos que las mensualidades de compras a meses que toquen.
 * Si los meses anteriores ya cubren la deuda, los siguientes quedan en 0.
 */
export function rellenarPlan({ revolvente, tasa = 0, obligatorias = [0], pagos, desde }) {
  const k = Math.max(-1, Math.min(pagos.length - 1, Math.round(+desde)));
  const fijos = pagos.slice(0, k + 1).map((p) => (Number.isFinite(+p) && +p > 0 ? r2(+p) : 0));
  const resto = pagos.length - fijos.length;
  if (resto <= 0) return fijos;
  const obl = obligatorias.length ? obligatorias : [0];
  const armar = (x) => [...fijos, ...Array.from({ length: resto }, (_, j) => r2(Math.max(x, obl[fijos.length + j] || 0)))];
  if (simularTarjeta(revolvente, tasa, obl, [...fijos, ...Array(resto).fill(0)]).falta <= 0.005) return [...fijos, ...Array(resto).fill(0)];
  let lo = 0, hi = r2(revolvente + obl.reduce((a, x) => a + x, 0)) * 2 + 1;
  for (let v = 0; v < 60; v++) { const mid = (lo + hi) / 2; if (simularTarjeta(revolvente, tasa, obl, armar(mid)).falta > 0.005) lo = mid; else hi = mid; }
  const res = armar(Math.ceil(hi * 100) / 100);
  if (simularTarjeta(revolvente, tasa, obl, res).falta > 0.5) return res; // con ese plazo no alcanza a terminar (intereses)
  return cuadrar(revolvente, tasa, obl, res);
}

/** Plazos de compras a meses que se ofrecen. */
export const PLAZOS_MSI = [3, 6, 9, 12, 13, 15, 18, 24, 36, 48];

/**
 * Corte en que entra una compra hecha en «fecha» y mes en que se paga ('aaaa-mm', el de la fecha límite).
 * Una compra hecha el mismo día del corte entra en ese corte.
 */
export function corteDeCompra(cuenta, fecha) {
  const corteDia = +cuenta.diaCorte || 1, limiteDia = +cuenta.diaLimite || 20;
  const d = deISO(fecha);
  let corte = fechaConDia(d.getFullYear(), d.getMonth(), corteDia);
  if (corte < fecha) corte = fechaConDia(d.getFullYear(), d.getMonth() + 1, corteDia);
  const c = deISO(corte);
  let limite = fechaConDia(c.getFullYear(), c.getMonth(), limiteDia);
  if (limite <= corte) limite = fechaConDia(c.getFullYear(), c.getMonth() + 1, limiteDia);
  return { corte, mesCorte: mesClave(corte), mesPago: mesClave(limite) };
}

/**
 * Suma (signo 1) o resta (signo -1) una compra al plan de pagos guardado de una tarjeta. Devuelve un plan nuevo.
 * compra: { monto, meses (1 = de contado), tasa, fecha }. Cada mensualidad se suma al mes en que se paga;
 * los meses anteriores a ese no cambian. Si la compra termina después del plan, el plan se alarga (máx. 120 meses).
 */
export function sumarCompraAlPlan(plan, cuenta, compra, signo = 1) {
  if (!plan || !Array.isArray(plan.pagos) || !plan.desde) return plan;
  const n = Math.max(1, Math.min(120, Math.round(+compra.meses || 1)));
  const monto = r2(+compra.monto || 0);
  if (!(monto > 0)) return plan;
  const tasa = +compra.tasa || 0;
  const mens = n === 1 ? monto : (tasa ? pagoFijo(monto, tasa, n, { iva: true }).pago : r2(monto / n));
  const { mesPago } = corteDeCompra(cuenta, compra.fecha);
  const pagos = plan.pagos.slice();
  let total = 0;
  for (let k = 0; k < n; k++) {
    // Sin intereses, la última mensualidad absorbe los centavos para que la suma sea exacta.
    const v = !tasa && k === n - 1 ? r2(monto - mens * (n - 1)) : mens;
    const idx = mesesEntre(plan.desde, mesPago) + k;
    if (idx < 0 || idx >= 120) continue;
    while (pagos.length <= idx) pagos.push(0);
    pagos[idx] = r2(Math.max(0, pagos[idx] + signo * v));
    total = r2(total + v);
  }
  while (signo < 0 && pagos.length > 1 && pagos[pagos.length - 1] === 0) pagos.pop();
  return { ...plan, pagos, ...(Number.isFinite(+plan.total) ? { total: r2(Math.max(0, +plan.total + signo * total)) } : {}) };
}

/**
 * Refleja un gasto con tarjeta de crédito en la tarjeta (dentro de store.cambiar):
 * signo 1: si es a meses (meses > 1) lo agrega a sus compras a meses y, si la tarjeta tiene plan, suma lo que toca a cada mes.
 * signo -1: deshace lo anterior (al borrar, deshacer o editar el gasto).
 */
export function compraEnTarjeta(st, m, signo = 1, meses = 1, { alPlan = true } = {}) {
  const t = st.cuentas.find((c) => c.id === m.cuentaId && c.tipo === 'credito');
  if (!t || m.tipo !== 'gasto') return;
  if (signo > 0) {
    const n = PLAZOS_MSI.includes(+meses) ? +meses : 1;
    if (n > 1) (t.comprasMeses ||= []).push({ id: uid(), nombre: (m.nota || categoria(m.categoria)?.nombre || 'Compra').slice(0, 40), monto: m.monto, meses: n, tasa: 0, pagadas: 0, mesInicio: corteDeCompra(t, m.fecha).mesCorte, fecha: m.fecha, incluida: true, movimientoId: m.id });
    if (t.plan && alPlan) { t.plan = sumarCompraAlPlan(t.plan, t, { monto: m.monto, meses: n, fecha: m.fecha }, 1); m.sumadoAlPlan = true; } else delete m.sumadoAlPlan;
  } else {
    const c = (t.comprasMeses || []).find((x) => x.movimientoId === m.id);
    if (c) t.comprasMeses = t.comprasMeses.filter((x) => x !== c);
    if (m.sumadoAlPlan && t.plan) t.plan = sumarCompraAlPlan(t.plan, t, { monto: m.monto, meses: c?.meses || 1, tasa: c?.tasa || 0, fecha: m.fecha }, -1);
    delete m.sumadoAlPlan;
  }
}
/** Plazo (meses) de la compra a meses ligada a un gasto, o 1 si fue de contado. */
export function mesesDeCompra(st, m) {
  const t = st.cuentas.find((c) => c.id === m.cuentaId);
  return (t?.comprasMeses || []).find((x) => x.movimientoId === m.id)?.meses || 1;
}

/** Pago del plan que toca en un mes ('aaaa-mm') o null si ese mes no está en el plan. */
export function pagoDelPlan(plan, mes) {
  if (!plan || !plan.desde || !Array.isArray(plan.pagos)) return null;
  const k = mesesEntre(plan.desde, mes);
  return k >= 0 && k < plan.pagos.length ? { n: k + 1, de: plan.pagos.length, monto: plan.pagos[k] } : null;
}
/** Periodo de pago cuya fecha límite cae en el mes dado: del corte (exclusivo) a la fecha límite. */
export function ventanaPago(cuenta, mes) {
  const [y, m] = mes.split('-').map(Number);
  const limite = fechaConDia(y, m - 1, +cuenta.diaLimite || 20);
  let corte = fechaConDia(y, m - 1, +cuenta.diaCorte || 1);
  if (corte >= limite) corte = fechaConDia(y, m - 2, +cuenta.diaCorte || 1);
  return { corte, limite };
}
/**
 * Mes del periodo (el del corte) que se paga en «mesPago». Con corte el 27 y límite el 7, lo que se paga el 7 de enero
 * es el periodo de diciembre: así se muestra en el plan, aunque se guarde por el mes en que se paga.
 */
export function mesDelPeriodo(cuenta, mesPago) { return ventanaPago(cuenta, mesPago).corte.slice(0, 7); }

/** Pagos hechos a una tarjeta en el periodo de pago de un mes (transferencias o abonos recibidos). */
export function pagadoEnPeriodo(cuenta, movimientos, mes) {
  const { corte, limite } = ventanaPago(cuenta, mes);
  return sumar(movimientos.filter((m) => m.fecha > corte && m.fecha <= limite && ((m.tipo === 'transferencia' && m.cuentaDestinoId === cuenta.id) || (m.tipo === 'ingreso' && m.cuentaId === cuenta.id))));
}

/** Saldo de una cuenta. En tarjetas de crédito un saldo negativo es lo que debes. */
export function saldoCuenta(cuenta, movimientos, hasta = null) {
  let s = +cuenta.saldoInicial || 0;
  for (const m of movimientos) {
    if (hasta && m.fecha > hasta) continue;
    if (m.tipo === 'ingreso' && m.cuentaId === cuenta.id) s += m.monto;
    else if (m.tipo === 'gasto' && m.cuentaId === cuenta.id) s -= m.monto;
    else if (m.tipo === 'transferencia') {
      if (m.cuentaId === cuenta.id) s -= m.monto;
      if (m.cuentaDestinoId === cuenta.id) s += m.monto;
    }
  }
  return r2(s);
}

function fechaConDia(y, m, dia) { return aISO(new Date(y, m, Math.min(dia, diasDelMes(y, m)))); }

/**
 * Fechas de corte y límite de una tarjeta y su deuda. El pago para no generar intereses NO se calcula aquí: sale solo
 * del estado de cuenta registrado (ver ppngi.js).
 */
export function infoTarjeta(cuenta, movimientos, hoy) {
  const corteDia = +cuenta.diaCorte || 1, limiteDia = +cuenta.diaLimite || 20;
  const d = deISO(hoy);
  let ultimoCorte = fechaConDia(d.getFullYear(), d.getMonth(), corteDia);
  if (ultimoCorte > hoy) { const p = new Date(d.getFullYear(), d.getMonth() - 1, 1); ultimoCorte = fechaConDia(p.getFullYear(), p.getMonth(), corteDia); }
  const c = deISO(ultimoCorte);
  let fechaLimite = fechaConDia(c.getFullYear(), c.getMonth(), limiteDia);
  if (fechaLimite <= ultimoCorte) fechaLimite = fechaConDia(c.getFullYear(), c.getMonth() + 1, limiteDia);
  const cc = new Date(c.getFullYear(), c.getMonth() + 1, 1);
  const proximoCorte = fechaConDia(cc.getFullYear(), cc.getMonth(), corteDia);
  const deudaAlCorte = Math.max(0, -saldoCuenta(cuenta, movimientos, ultimoCorte));
  return {
    ultimoCorte, proximoCorte, fechaLimite,
    deudaActual: Math.max(0, -saldoCuenta(cuenta, movimientos)),
    deudaAlCorte: r2(deudaAlCorte),
    diferido: diferidoTarjeta(cuenta, mesClave(ultimoCorte)),
    diasParaLimite: difDias(hoy, fechaLimite),
    disponible: cuenta.limiteCredito ? r2(cuenta.limiteCredito - Math.max(0, -saldoCuenta(cuenta, movimientos))) : null,
  };
}

// ---------------- Recurrentes ----------------
export const FRECUENCIAS = {
  semanal: 'Cada semana', catorcenal: 'Cada 14 días', quincenal: 'Cada quincena', mensual: 'Cada mes',
  bimestral: 'Cada 2 meses (bimestral)', trimestral: 'Cada 3 meses (trimestral)', cuatrimestral: 'Cada 4 meses (cuatrimestral)',
  semestral: 'Cada 6 meses (semestral)', anual: 'Cada año',
};
// Meses entre pagos (las demás frecuencias van por días)
const MESES_FREC = { mensual: 1, bimestral: 2, trimestral: 3, cuatrimestral: 4, semestral: 6, anual: 12 };
export function avanzarFecha(iso, frecuencia) {
  switch (frecuencia) {
    case 'semanal': return sumarDias(iso, 7);
    case 'catorcenal': return sumarDias(iso, 14);
    case 'quincenal': return sumarDias(iso, 15);
    default: return sumarMeses(iso, MESES_FREC[frecuencia] || 1);
  }
}
/** Registra los movimientos recurrentes vencidos. Modifica el estado. Devuelve cuántos agregó. */
export function aplicarRecurrentes(e, hoy) {
  let n = 0;
  for (const r of e.recurrentes) {
    if (r.pausado) continue;
    let guard = 0;
    while (r.proxima && r.proxima <= hoy && guard++ < 60) {
      e.movimientos.push({ id: uid(), tipo: r.tipo || 'gasto', monto: r.monto, categoria: r.categoria, cuentaId: r.cuentaId, fecha: r.proxima, nota: r.nombre, recurrenteId: r.id });
      r.proxima = avanzarFecha(r.proxima, r.frecuencia);
      n++;
    }
  }
  return n;
}
export function costoMensualRecurrente(r) {
  if (r.frecuencia === 'semanal') return r.monto * 52 / 12;
  if (r.frecuencia === 'catorcenal') return r.monto * 26 / 12;
  if (r.frecuencia === 'quincenal') return r.monto * 2;
  return r.monto / (MESES_FREC[r.frecuencia] || 1);
}

/** Próximos pagos: recurrentes de gasto, fechas límite de tarjetas y deudas con día de pago. */
export function proximosPagos(e, hoy, dias = 45) {
  const hasta = sumarDias(hoy, dias), lista = [];
  // Un recurrente que en realidad es el pago de una tarjeta («Pago Nu», categoría Deudas) no se repite: ya va su PPNGI.
  const tarjetas = e.cuentas.filter((x) => x.tipo === 'credito').map((x) => String(x.nombre || '').toLowerCase()).filter((n) => n.length >= 2);
  const esPagoDeTarjeta = (r) => r.categoria === 'deudas' && tarjetas.some((n) => String(r.nombre || '').toLowerCase().includes(n));
  for (const r of e.recurrentes) {
    if (r.pausado || (r.tipo || 'gasto') !== 'gasto' || esPagoDeTarjeta(r)) continue;
    let f = r.proxima, g = 0;
    while (f && f <= hasta && g++ < 20) { if (f >= hoy) lista.push({ fecha: f, nombre: r.nombre, monto: r.monto, tipo: 'recurrente', id: r.id, frecuencia: r.frecuencia }); f = avanzarFecha(f, r.frecuencia); }
  }
  for (const c of e.cuentas.filter((x) => x.tipo === 'credito')) {
    // Una sola obligación por tarjeta y corte: el PPNGI del estado de cuenta. El plan solo se menciona, no se suma aparte.
    const o = obligacionTarjeta(c, e.movimientos, hoy);
    if (o.fechaLimite < hoy || o.fechaLimite > hasta || o.cubierto || (o.pendiente && o.saldoActual <= 0.005)) continue;
    const pp = pagoDelPlan(c.plan, mesClave(o.fechaLimite));
    lista.push({ fecha: o.fechaLimite, nombre: `Pago para no generar intereses: ${c.nombre}`, monto: o.pendiente ? null : o.falta, pendiente: o.pendiente, parcial: !o.pendiente && o.pagado > 0, ppngi: o.ppngi, plan: pp ? pp.monto : null, tipo: 'tarjeta', id: c.id });
  }
  for (const d of e.deudas.filter((x) => x.diaPago && x.saldo > 0)) {
    const h = deISO(hoy);
    let f = fechaConDia(h.getFullYear(), h.getMonth(), +d.diaPago);
    if (f < hoy) f = fechaConDia(h.getFullYear(), h.getMonth() + 1, +d.diaPago);
    if (f <= hasta) lista.push({ fecha: f, nombre: `Pago de ${d.nombre}`, monto: d.pagoMinimo, tipo: 'deuda', id: d.id });
  }
  return lista.sort((a, b) => a.fecha.localeCompare(b.fecha));
}

// ---------------- Metas ----------------
export function periodosHasta(hoy, fechaMeta, periodicidad) {
  const dias = difDias(hoy, fechaMeta);
  return Math.max(1, Math.ceil(dias / PERIODOS[periodicidad].dias));
}
export function aportacionSugerida(meta, periodicidad, hoy) {
  const falta = Math.max(0, meta.monto - (meta.ahorrado || 0));
  if (!falta) return 0;
  if (!meta.fecha || meta.fecha <= hoy) return r2(falta);
  return r2(falta / periodosHasta(hoy, meta.fecha, periodicidad));
}
/** Atrasada si lo ahorrado va más de 10 % debajo de lo esperado según el tiempo transcurrido. */
export function metaAtrasada(meta, hoy) {
  if (!meta.fecha || !meta.creada || (meta.ahorrado || 0) >= meta.monto) return false;
  const total = difDias(meta.creada, meta.fecha);
  if (total <= 0) return true;
  const esperado = meta.monto * Math.min(1, Math.max(0, difDias(meta.creada, hoy) / total));
  return (meta.ahorrado || 0) < esperado - meta.monto * 0.1;
}
/** Gasto mensual promedio de los últimos meses completos con datos (o null si no hay). */
export function gastoMensualPromedio(movimientos, hoy, meses = 3) {
  const actual = mesClave(hoy), porMes = {};
  for (const m of movimientos) if (m.tipo === 'gasto') { const k = mesClave(m.fecha); if (k < actual) porMes[k] = (porMes[k] || 0) + montoPropio(m); }
  const claves = Object.keys(porMes).sort().slice(-meses);
  if (!claves.length) return null;
  return r2(claves.reduce((a, k) => a + porMes[k], 0) / claves.length);
}
export function fondoEmergencia(gastoMensual) { return { minimo: r2(gastoMensual * 3), ideal: r2(gastoMensual * 6) }; }

// ---------------- Deudas ----------------
/**
 * Simula el pago de deudas mes a mes.
 * estrategia: 'bola' (bola de nieve: saldo menor primero), 'avalancha' (tasa mayor primero) o 'minimos'.
 * pagoMensual: total disponible al mes para deudas (debe cubrir al menos los mínimos).
 */
export function simularDeudas(deudas, pagoMensual, estrategia = 'avalancha', hoy = aISO(new Date()), maxMeses = 600) {
  const ds = deudas.filter((d) => d.saldo > 0).map((d) => ({ id: d.id, nombre: d.nombre, saldo: +d.saldo, tasa: +d.tasa || 0, minimo: +d.pagoMinimo || 0, mes: null }));
  const sumaMin = ds.reduce((a, d) => a + d.minimo, 0);
  if (!ds.length) return { factible: true, meses: 0, intereses: 0, fecha: hoy, orden: [] };
  if (estrategia !== 'minimos' && pagoMensual < sumaMin - 0.005) return { factible: false, motivo: 'El pago mensual no alcanza para cubrir los pagos mínimos.', sumaMinimos: r2(sumaMin) };
  let intereses = 0, mes = 0;
  const orden = [], cronograma = [];
  while (ds.some((d) => d.saldo > 0.005) && mes < maxMeses) {
    mes++;
    let intMes = 0;
    for (const d of ds) if (d.saldo > 0) { const i = d.saldo * d.tasa / 100 / 12; d.saldo += i; intereses += i; intMes += i; }
    const antes = ds.reduce((a, d) => a + d.saldo, 0);
    let disponible = estrategia === 'minimos' ? Infinity : pagoMensual;
    for (const d of ds) if (d.saldo > 0) { const p = Math.min(d.saldo, d.minimo, disponible); d.saldo -= p; disponible -= p; }
    if (estrategia !== 'minimos') {
      const activos = ds.filter((d) => d.saldo > 0.005).sort(estrategia === 'bola' ? (a, b) => a.saldo - b.saldo || b.tasa - a.tasa : (a, b) => b.tasa - a.tasa || a.saldo - b.saldo);
      for (const d of activos) { if (disponible <= 0) break; const p = Math.min(d.saldo, disponible); d.saldo -= p; disponible -= p; }
    }
    const terminan = [];
    for (const d of ds) if (d.saldo <= 0.005 && d.mes === null) { d.saldo = 0; d.mes = mes; orden.push({ id: d.id, nombre: d.nombre, mes }); terminan.push(d.nombre); }
    const despues = ds.reduce((a, d) => a + Math.max(0, d.saldo), 0);
    cronograma.push({ mes, fecha: sumarMeses(hoy, mes), pago: r2(antes - despues), intereses: r2(intMes), saldo: r2(despues), terminan });
  }
  if (ds.some((d) => d.saldo > 0.005)) return { factible: false, motivo: 'Con estos pagos la deuda no se termina de pagar (los intereses son mayores que el pago).', intereses: r2(intereses) };
  return { factible: true, meses: mes, intereses: r2(intereses), fecha: sumarMeses(hoy, mes), orden, cronograma };
}

export function compararEstrategias(deudas, pagoMensual, hoy) {
  const bola = simularDeudas(deudas, pagoMensual, 'bola', hoy);
  const avalancha = simularDeudas(deudas, pagoMensual, 'avalancha', hoy);
  const minimos = simularDeudas(deudas, 0, 'minimos', hoy);
  return { bola, avalancha, minimos };
}

/** Pagos mínimos de deudas (mensual) / ingreso neto mensual. */
export function porcentajeDeuda(deudas, ingresoMensual) {
  const min = deudas.filter((d) => d.saldo > 0).reduce((a, d) => a + (+d.pagoMinimo || 0), 0);
  return ingresoMensual > 0 ? r2(min / ingresoMensual * 100, 1) : 0;
}

// ---------------- Crédito ----------------
/** Pago fijo mensual (amortización francesa). iva: suma 16 % de IVA a los intereses. */
export function pagoFijo(monto, tasaAnual, meses, { iva = false } = {}) {
  const i = (+tasaAnual || 0) / 100 / 12 * (iva ? 1.16 : 1);
  const n = Math.max(1, Math.round(meses));
  const pago = i ? monto * i / (1 - (1 + i) ** -n) : monto / n;
  const total = pago * n;
  return { pago: r2(pago), total: r2(total), intereses: r2(total - monto), meses: n, tasaMensual: r2(i * 100, 4) };
}

/** ¿Cuánto tardas en pagar la tarjeta si pagas siempre lo mismo cada mes? */
export function plazoConPagoFijo(saldo, tasaAnual, pagoMensual, { iva = true, maxMeses = 600 } = {}) {
  const i = (+tasaAnual || 0) / 100 / 12 * (iva ? 1.16 : 1);
  let s = +saldo, meses = 0, intereses = 0;
  if (pagoMensual <= s * i) return { factible: false, interesPrimerMes: r2(s * i), motivo: 'El pago es menor o igual que los intereses del mes: la deuda nunca baja.' };
  while (s > 0.005 && meses < maxMeses) { const int = s * i; intereses += int; s = s + int - Math.min(pagoMensual, s + int); meses++; }
  return { factible: true, meses, intereses: r2(intereses), total: r2(+saldo + intereses) };
}

/** Pago mínimo aproximado de tarjeta (regla de Banxico): el mayor entre 1.5 % del saldo + intereses con IVA, y 1.25 % del límite. */
export function pagoMinimoTarjeta(saldo, tasaAnual, limiteCredito = 0) {
  const intereses = saldo * (+tasaAnual || 0) / 100 / 12 * 1.16;
  return r2(Math.max(saldo * 0.015 + intereses, limiteCredito * 0.0125));
}

/**
 * Cambia una compra a meses (dentro de store.cambiar). Si la compra creó un gasto, el gasto toma el nuevo monto; si se
 * sumó al plan, se quitan sus mensualidades anteriores y se suman las nuevas (solo cambian los meses en que se cobra).
 */
export function editarCompraMeses(st, cuentaId, id, cambios) {
  const t = st.cuentas.find((x) => x.id === cuentaId);
  const x = t?.comprasMeses?.find((y) => y.id === id);
  if (!x) return;
  const m = x.movimientoId ? st.movimientos.find((y) => y.id === x.movimientoId) : null;
  const fecha = m?.fecha || x.fecha;
  if (m?.sumadoAlPlan && t.plan) t.plan = sumarCompraAlPlan(t.plan, t, { monto: x.monto, meses: x.meses, tasa: x.tasa, fecha }, -1);
  Object.assign(x, cambios);
  if (m) { m.monto = cambios.monto; if (/^Compra a \d+ meses: /.test(m.nota || '')) m.nota = `Compra a ${x.meses} meses: ${x.nombre}`.slice(0, 80); }
  if (m?.sumadoAlPlan && t.plan) t.plan = sumarCompraAlPlan(t.plan, t, { monto: x.monto, meses: x.meses, tasa: x.tasa, fecha }, 1);
}

/**
 * Agrega una compra a una tarjeta desde su plan de pagos (dentro de store.cambiar). tipo:
 * - 'contado': compra nueva; se registra el gasto y su monto se suma al mes del plan en que se paga.
 * - 'meses': compra nueva a meses sin intereses; cada mensualidad se suma al mes en que se cobra.
 * - 'incluida': compra a meses que ya viene en el estado de cuenta (mensualidad y cuántas faltan después de este
 *   corte). No cambia lo que debes; si algún mes del plan quedaba por debajo de sus mensualidades, se rellenan los
 *   meses siguientes al actual (los anteriores y el actual no cambian).
 * El plan pasa a «Yo decido cada mes» para conservar los montos ajustados. Devuelve { mes, suma } o null.
 */
export function agregarCompraEnPlan(st, cuentaId, compra, hoy) {
  const t = st.cuentas.find((c) => c.id === cuentaId && c.tipo === 'credito');
  if (!t || !t.plan) return null;
  const nombre = String(compra.nombre || 'Compra').trim().slice(0, 40) || 'Compra';
  if (compra.tipo === 'incluida') {
    const restantes = Math.round(+compra.restantes), mensualidad = r2(+compra.mensualidad);
    if (!(restantes >= 1 && restantes <= 120 && mensualidad > 0)) return null;
    const i = infoTarjeta(t, st.movimientos, hoy);
    (t.comprasMeses ||= []).push({ id: uid(), nombre, monto: r2(mensualidad * restantes), meses: restantes, tasa: 0, pagadas: 0, mesInicio: mesClave(i.proximoCorte), fecha: hoy, incluida: true });
    const obl = mensualidadesFuturas(t.comprasMeses, mesClave(i.ultimoCorte));
    const revolvente = Math.max(0, r2(i.deudaActual - obl.reduce((a, x) => a + x, 0)));
    const actual = mesClave(i.fechaLimite >= hoy ? i.fechaLimite : sumarMeses(i.fechaLimite, 1));
    const k0 = Math.max(0, Math.min(t.plan.pagos.length, mesesEntre(t.plan.desde, actual)));
    const resto = t.plan.pagos.slice(k0);
    if (resto.some((p, j) => p + 0.005 < (obl[j] || 0))) {
      t.plan.pagos = [...t.plan.pagos.slice(0, k0), ...rellenarPlan({ revolvente, tasa: +t.plan.tasa || 0, obligatorias: obl, pagos: resto, desde: 0 })];
    }
    t.plan.modo = 'manual';
    return { mes: corteDeCompra(t, i.proximoCorte).mesPago, suma: mensualidad };
  }
  const monto = r2(+compra.monto);
  if (!(monto > 0) || !esFechaValida(compra.fecha)) return null;
  const meses = compra.tipo === 'meses' && PLAZOS_MSI.includes(+compra.meses) ? +compra.meses : 1;
  const m = { id: uid(), tipo: 'gasto', monto, fecha: compra.fecha, cuentaId, categoria: compra.categoria || 'otros', nota: meses > 1 ? `Compra a ${meses} meses: ${nombre}`.slice(0, 80) : nombre };
  st.movimientos.push(m);
  compraEnTarjeta(st, m, 1, meses);
  t.plan.modo = 'manual';
  return { mes: corteDeCompra(t, m.fecha).mesPago, suma: meses > 1 ? r2(monto / meses) : monto };
}
const esFechaValida = (f) => typeof f === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(f);

/**
 * Desglose de lo que se paga cada mes (mes de pago 'aaaa-mm') en una tarjeta:
 * - mensualidades: cada compra a meses, en los meses en que se cobra (la mensualidad del corte se paga al mes siguiente
 *   si el día límite cae después del corte del mes siguiente, como en «corte 27, límite 7»).
 * - compras: compras nuevas de contado que se sumaron al plan, en el mes en que se pagan.
 * Devuelve { [mesPago]: { mensualidades: [{ nombre, monto }], compras: [{ nombre, monto }], totalMeses, totalCompras } }.
 */
export function desgloseDelPlan(t, movimientos) {
  const r = {};
  const de = (mes) => (r[mes] ||= { mensualidades: [], compras: [], totalMeses: 0, totalCompras: 0 });
  const desfase = (mesCorte) => -mesesEntre(mesCorte, mesDelPeriodo(t, mesCorte)); // 0 o 1 mes entre el corte y su pago
  const ligadas = new Set();
  for (const c of t?.comprasMeses || []) {
    if (c.movimientoId) ligadas.add(c.movimientoId);
    const { mensualidad, meses } = estadoCompraMeses(c, c.mesInicio);
    const quedan = Math.max(0, meses - Math.max(0, Math.round(+c.pagadas || 0)));
    for (let j = 0; j < quedan; j++) {
      const corte = sumarMeses(`${c.mesInicio}-01`, j).slice(0, 7);
      const d = de(sumarMeses(`${corte}-01`, desfase(corte)).slice(0, 7));
      d.mensualidades.push({ nombre: c.nombre || 'Compra a meses', monto: mensualidad }); d.totalMeses = r2(d.totalMeses + mensualidad);
    }
  }
  for (const m of movimientos || []) {
    if (m.cuentaId !== t?.id || m.tipo !== 'gasto' || !m.sumadoAlPlan || ligadas.has(m.id)) continue;
    const d = de(corteDeCompra(t, m.fecha).mesPago);
    d.compras.push({ nombre: m.nota || 'Compra', monto: m.monto }); d.totalCompras = r2(d.totalCompras + m.monto);
  }
  return r;
}
