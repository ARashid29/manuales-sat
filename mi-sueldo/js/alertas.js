// Alertas suaves dentro de la app (sin notificaciones push). Lenguaje positivo, sin culpar.
import { mxn, fecha, difDias, hoyISO } from './format.js';
import { CATEGORIAS } from './presupuesto.js';
import { obligacionTarjeta } from './ppngi.js';
import { metaAtrasada, porcentajeDeuda, aportacionSugerida, proximosPagos } from './finanzas.js';
import { PERIODOS } from './fiscal.js';
import { resumenPeriodo } from './resumen.js';
import { nombrePeriodo } from './periodos.js';

/** Devuelve [{ id, nivel: 'verde'|'amarillo'|'rojo'|'info', texto, enlace? }] */
export function calcularAlertas(e, cfg, hoy = hoyISO()) {
  const r = resumenPeriodo(e, cfg, hoy);
  const lista = [];
  const dias = r.periodo.diasRestantes;
  const per = nombrePeriodo(e.config.periodicidad);
  const clavePer = r.periodo.inicio;

  for (const c of CATEGORIAS) {
    const pres = r.presupuesto[c.id] || 0, gast = r.porCategoria[c.id] || 0;
    if (!pres || c.id === 'ahorro' || c.id === 'deudas') continue;
    const p = gast / pres;
    if (p > 1) lista.push({ id: `cat-${c.id}-${clavePer}`, nivel: 'rojo', texto: `Ya usaste todo tu presupuesto de ${c.nombre.toLowerCase()} (${mxn(gast)} de ${mxn(pres)}). Faltan ${dias} días para tu pago; si puedes, toma de "Gustos" para compensar.`, enlace: '#/presupuesto' });
    else if (p >= 0.8) lista.push({ id: `cat-${c.id}-${clavePer}`, nivel: 'amarillo', texto: `Llevas ${Math.round(p * 100)} % de tu presupuesto de ${c.nombre.toLowerCase()} y faltan ${dias} días para tu pago.`, enlace: '#/presupuesto' });
  }

  for (const c of e.cuentas.filter((x) => x.tipo === 'credito')) {
    const o = obligacionTarjeta(c, e.movimientos, hoy);
    if (o.cubierto || o.diasParaLimite < 0 || o.diasParaLimite > 7 || (o.pendiente && o.saldoActual <= 0.005)) continue;
    lista.push({ id: `tc-${c.id}-${o.fechaLimite}`, nivel: o.diasParaLimite <= 2 ? 'rojo' : 'amarillo', enlace: '#/cuentas',
      texto: o.pendiente ? `Tu tarjeta ${c.nombre} vence el ${fecha(o.fechaLimite)}. Registra el pago para no generar intereses de tu estado de cuenta.`
        : `Tu tarjeta ${c.nombre} vence el ${fecha(o.fechaLimite)}. Para no generar intereses te faltan ${mxn(o.falta)}.` });
  }

  for (const m of e.metas) {
    if (metaAtrasada(m, hoy)) lista.push({ id: `meta-${m.id}-${clavePer}`, nivel: 'amarillo', texto: `Tu meta "${m.nombre}" va un poco atrasada. Con ${mxn(aportacionSugerida(m, e.config.periodicidad, hoy))} por ${per} llegas a tiempo, o puedes mover la fecha.`, enlace: '#/metas' });
  }

  const ingresoMes = r.base * PERIODOS[e.config.periodicidad].porMes;
  const pd = porcentajeDeuda(e.deudas, ingresoMes);
  if (pd > 30) lista.push({ id: `deuda30-${clavePer}`, nivel: 'rojo', texto: `Tus pagos de deudas son ${pd} % de tu ingreso (lo recomendable es menos de 30 %). Mira el plan para salir más rápido.`, enlace: '#/deudas' });

  for (const p of proximosPagos(e, hoy, 3).filter((x) => x.tipo === 'recurrente')) {
    lista.push({ id: `rec-${p.id}-${p.fecha}`, nivel: 'info', texto: `${p.fecha === hoy ? 'Hoy' : 'El ' + fecha(p.fecha)} toca pagar ${p.nombre}: ${mxn(p.monto)}.`, enlace: '#/recordatorios' });
  }

  if (e.movimientos.length >= 5 && (!e.ultimoRespaldo || difDias(e.ultimoRespaldo.slice(0, 10), hoy) > 30)) {
    lista.push({ id: `respaldo-${hoy.slice(0, 7)}`, nivel: 'info', texto: 'Han pasado más de 30 días sin respaldar tus datos. Haz un respaldo para no perderlos si cambias de teléfono.', enlace: '#/respaldo' });
  }

  if (r.queda < 0) lista.unshift({ id: `neg-${clavePer}`, nivel: 'amarillo', texto: `Este periodo los gastos superan lo que entró por ${mxn(-r.queda)}. Está bien que pase: revisa qué gastos puedes pausar hasta tu próximo pago.` });

  return lista.filter((a) => !e.alertasOcultas[a.id]);
}
