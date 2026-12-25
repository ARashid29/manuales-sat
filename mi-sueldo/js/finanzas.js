// Cálculos financieros puros: saldos, tarjetas, recurrentes, metas, deudas y crédito.
import { redondear as r2, sumarDias, sumarMeses, difDias, deISO, aISO, diasDelMes, uid, mesClave } from './format.js';
import { PERIODOS } from './fiscal.js';
import { montoPropio } from './presupuesto.js';

// ---------------- Cuentas ----------------
export const TIPOS_CUENTA = {
  efectivo: { nombre: 'Efectivo', ico: '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#payments"></use></svg>' },
  debito: { nombre: 'Débito / nómina', ico: '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#account_balance"></use></svg>' },
  credito: { nombre: 'Tarjeta de crédito', ico: '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#credit_card"></use></svg>' },
};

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

/** Fechas de corte y límite de una tarjeta y el "pago para no generar intereses". */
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
  const pagosDespues = movimientos
    .filter((m) => m.fecha > ultimoCorte && ((m.tipo === 'transferencia' && m.cuentaDestinoId === cuenta.id) || (m.tipo === 'ingreso' && m.cuentaId === cuenta.id)))
    .reduce((a, m) => a + m.monto, 0);
  return {
    ultimoCorte, proximoCorte, fechaLimite,
    deudaActual: Math.max(0, -saldoCuenta(cuenta, movimientos)),
    deudaAlCorte: r2(deudaAlCorte),
    pagoNoIntereses: r2(Math.max(0, deudaAlCorte - pagosDespues)),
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
  for (const r of e.recurrentes) {
    if (r.pausado || (r.tipo || 'gasto') !== 'gasto') continue;
    let f = r.proxima, g = 0;
    while (f && f <= hasta && g++ < 20) { if (f >= hoy) lista.push({ fecha: f, nombre: r.nombre, monto: r.monto, tipo: 'recurrente', id: r.id, frecuencia: r.frecuencia }); f = avanzarFecha(f, r.frecuencia); }
  }
  for (const c of e.cuentas.filter((x) => x.tipo === 'credito')) {
    const t = infoTarjeta(c, e.movimientos, hoy);
    if (t.fechaLimite >= hoy && t.fechaLimite <= hasta) lista.push({ fecha: t.fechaLimite, nombre: `Pago de ${c.nombre} (para no generar intereses)`, monto: t.pagoNoIntereses, tipo: 'tarjeta', id: c.id });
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
  const orden = [];
  while (ds.some((d) => d.saldo > 0.005) && mes < maxMeses) {
    mes++;
    for (const d of ds) if (d.saldo > 0) { const i = d.saldo * d.tasa / 100 / 12; d.saldo += i; intereses += i; }
    let disponible = estrategia === 'minimos' ? Infinity : pagoMensual;
    for (const d of ds) if (d.saldo > 0) { const p = Math.min(d.saldo, d.minimo, disponible); d.saldo -= p; disponible -= p; }
    if (estrategia !== 'minimos') {
      const activos = ds.filter((d) => d.saldo > 0.005).sort(estrategia === 'bola' ? (a, b) => a.saldo - b.saldo || b.tasa - a.tasa : (a, b) => b.tasa - a.tasa || a.saldo - b.saldo);
      for (const d of activos) { if (disponible <= 0) break; const p = Math.min(d.saldo, disponible); d.saldo -= p; disponible -= p; }
    }
    for (const d of ds) if (d.saldo <= 0.005 && d.mes === null) { d.saldo = 0; d.mes = mes; orden.push({ id: d.id, nombre: d.nombre, mes }); }
  }
  if (ds.some((d) => d.saldo > 0.005)) return { factible: false, motivo: 'Con estos pagos la deuda no se termina de pagar (los intereses son mayores que el pago).', intereses: r2(intereses) };
  return { factible: true, meses: mes, intereses: r2(intereses), fecha: sumarMeses(hoy, mes), orden };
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
