// Cálculo de sueldo bruto <-> neto en México (ISR Art. 96 LISR, subsidio para el empleo, cuotas obreras IMSS).
// Funciones puras: reciben la configuración (config/2026.json) como parámetro. Es una ESTIMACIÓN.
import { redondear as r2, mxn, pct } from './format.js';

// paso: cada cuántos días (desde un día de pago conocido); meses: cada cuántos meses. comun: se muestra primero.
// Los periodos de más de un mes se calculan con su equivalente mensual (estimación).
export const PERIODOS = {
  diario: { nombre: 'Diario', dias: 1, porMes: 30.4, paso: 1 },
  semanal: { nombre: 'Semanal', dias: 7, porMes: 30.4 / 7, paso: 7, comun: true },
  decenal: { nombre: 'Decenal (cada 10 días)', dias: 10, porMes: 3.04, paso: 10 },
  catorcenal: { nombre: 'Catorcenal', dias: 14, porMes: 30.4 / 14, paso: 14, comun: true },
  quincenal: { nombre: 'Quincenal', dias: 15.2, porMes: 2, comun: true },
  mensual: { nombre: 'Mensual', dias: 30.4, porMes: 1, meses: 1, comun: true },
  bimestral: { nombre: 'Bimestral (cada 2 meses)', dias: 60.8, porMes: 1 / 2, meses: 2 },
  trimestral: { nombre: 'Trimestral (cada 3 meses)', dias: 91.2, porMes: 1 / 3, meses: 3 },
  cuatrimestral: { nombre: 'Cuatrimestral (cada 4 meses)', dias: 121.6, porMes: 1 / 4, meses: 4 },
  semestral: { nombre: 'Semestral (cada 6 meses)', dias: 182.4, porMes: 1 / 6, meses: 6 },
};
/** Qué dato extra pide cada periodicidad para saber los días de pago. */
export function datoDePago(per) {
  const p = PERIODOS[per] || {};
  if (per === 'diario') return 'ninguno';
  if (per === 'quincenal') return 'quincena';
  if (per === 'mensual') return 'dia';
  return p.paso || p.meses ? 'ancla' : 'ninguno';
}

export const aMensual = (monto, per) => (+monto || 0) * PERIODOS[per].porMes;
export const dePeriodoMensual = (montoMensual, per) => (+montoMensual || 0) / PERIODOS[per].porMes;

export function isrMensual(base, cfg) {
  const tramos = cfg.isrMensual.tramos;
  if (base <= 0) return { isr: 0, tramo: null, excedente: 0 };
  const tramo = tramos.findLast((t) => base >= t.inferior) || tramos[0];
  const excedente = base - tramo.inferior;
  const isr = tramo.cuota + excedente * tramo.tasa / 100;
  return { isr: r2(isr), tramo, excedente: r2(excedente) };
}

export function subsidioMensual(base, cfg) {
  const s = cfg.subsidioEmpleo;
  if (base <= 0 || base > s.ingresoMaximoMensual) return 0;
  return r2(cfg.uma.mensual * s.porcentajeUMA / 100);
}

/** Cuotas obreras IMSS mensuales. factor = factor de integración del salario base de cotización. */
export function imssMensual(brutoMensual, cfg, { factor, salarioMinimo = false } = {}) {
  const im = cfg.imss, f = factor || im.factorIntegracionMinimo;
  const sdi = Math.min(brutoMensual / cfg.diasMes * f, cfg.uma.diaria * im.topeSBCenUMA);
  const sbcMes = sdi * cfg.diasMes;
  const tresUMA = cfg.uma.diaria * 3 * cfg.diasMes;
  const conceptos = im.cuotasObreras.map((c) => {
    const base = c.base === 'excedente3UMA' ? Math.max(0, sbcMes - tresUMA) : sbcMes;
    return { concepto: c.concepto, tasa: c.tasa, monto: salarioMinimo ? 0 : r2(base * c.tasa / 100) };
  });
  return { sdi: r2(sdi), conceptos, total: r2(conceptos.reduce((a, c) => a + c.monto, 0)), pagaPatron: salarioMinimo };
}

/**
 * Bruto -> neto para un periodo de pago.
 * opciones: { zona: 'general'|'zlfn', factor }
 */
export function brutoANeto(brutoPeriodo, periodicidad, cfg, opciones = {}) {
  const per = PERIODOS[periodicidad] || PERIODOS.mensual;
  const brutoMes = aMensual(brutoPeriodo, periodicidad);
  const sm = cfg.salarioMinimo[opciones.zona === 'zlfn' ? 'zlfn' : 'general'];
  const diario = brutoMes / cfg.diasMes;
  const esMinimo = diario > 0 && diario <= sm + 0.005;

  const { isr, tramo, excedente } = isrMensual(brutoMes, cfg);
  const subsidio = subsidioMensual(brutoMes, cfg);
  const isrRetenido = esMinimo ? 0 : Math.max(0, r2(isr - subsidio));
  const imss = imssMensual(brutoMes, cfg, { factor: opciones.factor, salarioMinimo: esMinimo });
  const netoMes = r2(brutoMes - isrRetenido - imss.total);
  const k = 1 / per.porMes;
  const p = (v) => r2(v * k);

  const lineas = [
    { concepto: 'Sueldo bruto', monto: p(brutoMes), explicacion: 'Lo que acordaste con tu empleador antes de descuentos.' },
  ];
  if (esMinimo) {
    lineas.push({ concepto: 'ISR', monto: 0, explicacion: 'Quien gana el salario mínimo no paga ISR por su sueldo (Art. 96 LISR).' });
    lineas.push({ concepto: 'Cuotas IMSS', monto: 0, explicacion: 'Con salario mínimo, tu patrón paga tus cuotas del IMSS (Art. 36 LSS).' });
  } else {
    lineas.push({
      concepto: 'ISR según tabla', monto: -p(isr),
      explicacion: tramo ? `Tu ingreso mensual cae en el renglón que inicia en ${mxn(tramo.inferior)}: cuota fija ${mxn(tramo.cuota)} + ${pct(tramo.tasa, 2)} sobre ${mxn(excedente)} de excedente.` : '',
    });
    if (subsidio > 0) lineas.push({ concepto: 'Subsidio para el empleo', monto: p(Math.min(subsidio, isr)), explicacion: `Apoyo del gobierno para ingresos de hasta ${mxn(cfg.subsidioEmpleo.ingresoMaximoMensual)} al mes; se resta de tu ISR (no se paga en efectivo si es mayor).` });
    for (const c of imss.conceptos) if (c.monto) lineas.push({ concepto: `IMSS: ${c.concepto}`, monto: -p(c.monto), explicacion: `${pct(c.tasa, 3)} de tu salario base de cotización.` });
  }
  lineas.push({ concepto: 'Sueldo neto (lo que recibes)', monto: p(netoMes), explicacion: 'Lo que debería llegar a tu cuenta, sin otras deducciones (INFONAVIT, FONACOT, préstamos, caja de ahorro).' });

  return {
    periodicidad, esMinimo,
    bruto: p(brutoMes), isr: p(isr), subsidio: p(Math.min(subsidio, isr)), isrRetenido: p(isrRetenido),
    imss: p(imss.total), neto: p(netoMes),
    mensual: { bruto: r2(brutoMes), isr, subsidio, isrRetenido, imss: imss.total, neto: netoMes, sdi: imss.sdi },
    tasaEfectiva: brutoMes ? r2((isrRetenido + imss.total) / brutoMes * 100) : 0,
    lineas,
    estimacion: !!(cfg.isrMensual.verificar || cfg.subsidioEmpleo.verificar || cfg.salarioMinimo.verificar),
  };
}

/** Neto -> bruto (búsqueda binaria sobre brutoANeto). */
export function netoABruto(netoPeriodo, periodicidad, cfg, opciones = {}) {
  if (!(netoPeriodo > 0)) return brutoANeto(0, periodicidad, cfg, opciones);
  let lo = netoPeriodo, hi = netoPeriodo * 2 + 1000;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (brutoANeto(mid, periodicidad, cfg, opciones).neto < netoPeriodo) lo = mid; else hi = mid;
  }
  return brutoANeto(r2(hi), periodicidad, cfg, opciones);
}

/** Neto por periodo según lo que capturó el usuario (bruto o neto). */
export function netoDelUsuario(config, cfg) {
  if (!config.salario) return 0;
  return config.tipo === 'bruto'
    ? brutoANeto(config.salario, config.periodicidad, cfg, { zona: config.zona }).neto
    : +config.salario;
}
export function brutoDelUsuario(config, cfg) {
  if (!config.salario) return 0;
  return config.tipo === 'bruto' ? +config.salario : netoABruto(config.salario, config.periodicidad, cfg, { zona: config.zona }).bruto;
}
