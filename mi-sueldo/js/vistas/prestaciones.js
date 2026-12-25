// Prestaciones de ley: calendario y cálculo estimado de aguinaldo, PTU y prima vacacional, con plan sugerido.
import * as store from '../store.js';
import { mxn, esc, parseMonto, hoyISO } from '../format.js';
import { $, legal, toast } from '../ui.js';
import { brutoDelUsuario, PERIODOS } from '../fiscal.js';
import { aguinaldo, primaVacacional, ptu, planIngresoExtra } from '../prestaciones.js';
import { gastoMensualPromedio, fondoEmergencia } from '../finanzas.js';
import { bannerEstimacion } from './calculadora.js';

function fila(t, r, extra = '') {
  return `<section class="tarjeta"><h2>${t}</h2>${extra}
    <table class="tabla"><tbody>
      <tr><td>Monto bruto</td><td class="n">${mxn(r.bruto)}</td></tr>
      <tr><td>Parte exenta (no paga ISR)</td><td class="n">${mxn(r.exento)}</td></tr>
      <tr><td>ISR estimado</td><td class="n neg">−${mxn(r.isr)}</td></tr>
      <tr><td><strong>Recibirías aprox.</strong></td><td class="n"><strong>${mxn(r.neto)}</strong></td></tr>
    </tbody></table></section>`;
}

export default {
  titulo: 'Prestaciones de ley',
  render(e, _p, ctx) {
    const cfg = ctx.fiscal, pr = e.prestaciones;
    const brutoMes = brutoDelUsuario(e.config, cfg) * PERIODOS[e.config.periodicidad].porMes;
    if (!brutoMes) return '<h1>Prestaciones de ley</h1><p class="tarjeta">Captura tu sueldo en Ajustes para calcularlas.</p>';
    const anioInicio = new Date().getFullYear();
    const ag = aguinaldo(brutoMes, cfg, { dias: +pr.diasAguinaldo || 15, diasTrabajados: +pr.diasTrabajados || 365 });
    const pv = primaVacacional(brutoMes, cfg, { anios: +pr.antiguedadAnios || 1, pct: +pr.primaVacacionalPct || 25 });
    const pt = ptu(+pr.ptuEstimada || 0, brutoMes, cfg);
    const total = ag.neto + pv.neto + pt.neto;
    const deudaCara = e.deudas.filter((d) => d.saldo > 0 && d.tasa >= 20).reduce((a, d) => a + d.saldo, 0);
    const gastoMes = gastoMensualPromedio(e.movimientos, hoyISO()) ?? brutoMes * 0.5;
    const fe = e.metas.find((m) => m.tipo === 'emergencia');
    const faltaFondo = fe ? Math.max(0, fe.monto - (fe.ahorrado || 0)) : fondoEmergencia(gastoMes).minimo;
    const plan = planIngresoExtra(total, { deudaCara, faltaFondo, tieneMetas: e.metas.some((m) => m.tipo !== 'emergencia' && (m.ahorrado || 0) < m.monto) });
    return `<h1>Prestaciones de ley</h1>
      <p class="sec">Cálculo estimado con tu sueldo bruto de ${mxn(brutoMes)} al mes. Tu empresa puede darte más que el mínimo de ley.</p>
      ${bannerEstimacion(cfg)}
      <form class="tarjeta" id="f-prest" novalidate>
        <h2>Tus datos</h2>
        <div class="rejilla">
          <div><label for="pr-ant">Años en tu empleo</label><input id="pr-ant" name="antiguedadAnios" type="number" min="0" max="50" step="0.5" value="${esc(pr.antiguedadAnios)}"></div>
          <div><label for="pr-ag">Días de aguinaldo</label><input id="pr-ag" name="diasAguinaldo" type="number" min="15" max="90" value="${esc(pr.diasAguinaldo)}"></div>
          <div><label for="pr-dt">Días trabajados este año</label><input id="pr-dt" name="diasTrabajados" type="number" min="1" max="365" value="${esc(pr.diasTrabajados || 365)}"></div>
          <div><label for="pr-pv">Prima vacacional (%)</label><input id="pr-pv" name="primaVacacionalPct" type="number" min="25" max="100" value="${esc(pr.primaVacacionalPct)}"></div>
          <div><label for="pr-ptu">PTU que esperas <span class="ayuda">Si no sabes, déjalo en 0.</span></label><input id="pr-ptu" name="ptuEstimada" inputmode="decimal" value="${esc(pr.ptuEstimada || 0)}"></div>
        </div>
        <div class="acciones"><button class="btn">Recalcular</button></div>
      </form>
      <section class="tarjeta"><h2><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#calendar_month"></use></svg> Calendario</h2><ul class="lista">
        <li><span aria-hidden="true"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#redeem"></use></svg></span><div class="crece"><strong>Aguinaldo</strong><br><span class="chico">${esc(cfg.prestaciones.fechas.aguinaldo)} de ${anioInicio}</span></div></li>
        <li><span aria-hidden="true"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#apartment"></use></svg></span><div class="crece"><strong>PTU (reparto de utilidades)</strong><br><span class="chico">${esc(cfg.prestaciones.fechas.ptuEmpresa)}</span></div></li>
        <li><span aria-hidden="true"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#beach_access"></use></svg></span><div class="crece"><strong>Prima vacacional</strong><br><span class="chico">${esc(cfg.prestaciones.fechas.primaVacacional)}. Te tocan ${pv.diasVacaciones} días de vacaciones.</span></div></li>
      </ul></section>
      ${fila('<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#redeem"></use></svg> Aguinaldo', ag, `<p class="chico">${ag.dias} días de salario (${mxn(ag.salarioDiario)} diarios)${(+pr.diasTrabajados || 365) < 365 ? ', proporcional a los días trabajados' : ''}. Exentos hasta 30 UMA.</p>`)}
      ${fila('<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#beach_access"></use></svg> Prima vacacional', pv, `<p class="chico">${pr.primaVacacionalPct || 25} % de ${pv.diasVacaciones} días de vacaciones. Exenta hasta 15 UMA.</p>`)}
      ${pt.bruto > 0 ? fila('<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#apartment"></use></svg> PTU', pt, `<p class="chico">${pt.topado ? `Se aplicó el tope de 3 meses de salario (${mxn(pt.tope)}). ` : ''}Exenta hasta 15 UMA.</p>`) : ''}
      <section class="tarjeta"><h2><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#lightbulb"></use></svg> Plan sugerido para ${mxn(total)}</h2>
        <p class="chico">Una idea para que este dinero extra te deje algo duradero. Ajústalo a tus prioridades.</p>
        <ul class="lista">${plan.map((p) => `<li><div class="crece"><strong>${esc(p.concepto)}</strong><br><span class="chico">${esc(p.porque)}</span></div><span class="monto">${mxn(p.monto)}</span></li>`).join('')}</ul>
        <div class="acciones"><a class="btn sec2" href="#/deudas">Ver deudas</a><a class="btn sec2" href="#/metas">Ver metas</a></div>
      </section>
      ${legal()}`;
  },
  montar(raiz) {
    $('#f-prest', raiz)?.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const d = Object.fromEntries(new FormData(ev.target));
      const ajustes = [];
      if (d.diasAguinaldo !== '' && +d.diasAguinaldo < 15) ajustes.push('la ley marca al menos 15 días de aguinaldo');
      if (d.primaVacacionalPct !== '' && +d.primaVacacionalPct < 25) ajustes.push('la prima vacacional mínima es 25 %');
      store.cambiar((s) => {
        Object.assign(s.prestaciones, {
          antiguedadAnios: Math.max(0, +d.antiguedadAnios || 0), diasAguinaldo: Math.max(15, +d.diasAguinaldo || 15),
          diasTrabajados: Math.min(365, Math.max(1, +d.diasTrabajados || 365)), primaVacacionalPct: Math.max(25, +d.primaVacacionalPct || 25),
          ptuEstimada: Math.max(0, parseMonto(d.ptuEstimada) || 0),
        });
      });
      toast(ajustes.length ? `Recalculado. Ajustamos al mínimo: ${ajustes.join(' y ')}.` : 'Cálculo actualizado.', { ms: ajustes.length ? 6000 : 3500 });
    });
  },
};
