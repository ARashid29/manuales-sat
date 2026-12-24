// "Modo quincena": calcula los periodos de pago según la periodicidad del usuario. Funciones puras.
import { deISO, aISO, sumarDias, difDias, diasDelMes, fecha } from './format.js';

const PASO = { semanal: 7, catorcenal: 14 };

function diaPagoMensual(config, y, m) {
  const ult = diasDelMes(y, m), d = +config.diaPagoMensual || 30;
  return d >= 30 ? ult : Math.min(d, ult);
}

/** Último día de pago igual o anterior a la fecha. */
export function pagoAnteriorOIgual(config, iso) {
  const d = deISO(iso), y = d.getFullYear(), m = d.getMonth(), dia = d.getDate();
  switch (config.periodicidad) {
    case 'quincenal': {
      const ult = diasDelMes(y, m);
      if (dia >= ult) return aISO(new Date(y, m, ult));
      if (dia >= 15) return aISO(new Date(y, m, 15));
      return aISO(new Date(y, m, 0)); // último día del mes anterior
    }
    case 'mensual': {
      const pd = diaPagoMensual(config, y, m);
      if (dia >= pd) return aISO(new Date(y, m, pd));
      const p = new Date(y, m - 1, 1);
      return aISO(new Date(p.getFullYear(), p.getMonth(), diaPagoMensual(config, p.getFullYear(), p.getMonth())));
    }
    default: {
      const n = PASO[config.periodicidad] || 14, ancla = config.fechaAncla || iso;
      const k = Math.floor(difDias(ancla, iso) / n);
      return sumarDias(ancla, k * n);
    }
  }
}

/** Siguiente día de pago estrictamente posterior a la fecha. */
export function pagoSiguiente(config, iso) {
  const d = deISO(iso), y = d.getFullYear(), m = d.getMonth(), dia = d.getDate();
  switch (config.periodicidad) {
    case 'quincenal': {
      const ult = diasDelMes(y, m);
      if (dia < 15) return aISO(new Date(y, m, 15));
      if (dia < ult) return aISO(new Date(y, m, ult));
      return aISO(new Date(y, m + 1, 15));
    }
    case 'mensual': {
      const pd = diaPagoMensual(config, y, m);
      if (dia < pd) return aISO(new Date(y, m, pd));
      const p = new Date(y, m + 1, 1);
      return aISO(new Date(p.getFullYear(), p.getMonth(), diaPagoMensual(config, p.getFullYear(), p.getMonth())));
    }
    default:
      return sumarDias(pagoAnteriorOIgual(config, iso), PASO[config.periodicidad] || 14);
  }
}

/** Periodo que contiene la fecha: desde el día de pago hasta el día antes del siguiente. */
export function periodoDe(config, iso) {
  const inicio = pagoAnteriorOIgual(config, iso);
  const proximoPago = pagoSiguiente(config, iso);
  const fin = sumarDias(proximoPago, -1);
  return {
    inicio, fin, proximoPago,
    diasTotales: difDias(inicio, proximoPago),
    diasRestantes: Math.max(1, difDias(iso, proximoPago)),
    transcurrido: Math.min(1, (difDias(inicio, iso) + 1) / difDias(inicio, proximoPago)),
    etiqueta: `del ${fecha(inicio)} al ${fecha(fin)}`,
  };
}

/** Periodo desplazado n periodos (negativo = anteriores). */
export function periodoDesplazado(config, iso, n) {
  let p = periodoDe(config, iso);
  for (let i = 0; i < Math.abs(n); i++) p = periodoDe(config, n < 0 ? sumarDias(p.inicio, -1) : p.proximoPago);
  return p;
}

export function enPeriodo(iso, p) { return iso >= p.inicio && iso <= p.fin; }

export function nombrePeriodo(per) {
  return { semanal: 'semana', catorcenal: 'catorcena', quincenal: 'quincena', mensual: 'mes' }[per] || 'periodo';
}
