// Simulador "¿y si…?": aumento de sueldo, pago extra a deudas o nuevo gasto fijo. Actual vs nuevo escenario.
import * as store from '../store.js';
import { mxn, esc, parseMonto, hoyISO, fechaLarga } from '../format.js';
import { $, legal } from '../ui.js';
import { brutoDelUsuario, brutoANeto, netoDelUsuario, PERIODOS } from '../fiscal.js';
import { gastoMensualPromedio, simularDeudas } from '../finanzas.js';
import { totalesPorGrupo } from '../presupuesto.js';
import { resumenPeriodo } from '../resumen.js';
import { lineas } from '../graficas.js';

let valores = { aumentoPct: 10, pagoExtra: 0, nuevoGasto: 0 };

function escenario(e, cfg, { aumentoPct = 0, pagoExtra = 0, nuevoGasto = 0 }) {
  const porMes = PERIODOS[e.config.periodicidad].porMes;
  const brutoMes = brutoDelUsuario(e.config, cfg) * porMes;
  const netoBase = netoDelUsuario(e.config, cfg) * porMes;
  const netoMes = aumentoPct ? brutoANeto(brutoMes * (1 + aumentoPct / 100), 'mensual', cfg, { zona: e.config.zona }).neto : netoBase;
  const r = resumenPeriodo(e, cfg);
  const pres = totalesPorGrupo(r.presupuesto);
  const gastoMes = gastoMensualPromedio(e.movimientos, hoyISO()) ?? (pres.necesidades + pres.gustos) * porMes;
  const activas = e.deudas.filter((d) => d.saldo > 0);
  const minimos = activas.reduce((a, d) => a + (+d.pagoMinimo || 0), 0);
  const deuda = activas.length ? simularDeudas(activas, minimos + pagoExtra, 'avalancha', hoyISO()) : null;
  const sobra = netoMes - gastoMes - nuevoGasto - pagoExtra;
  return { netoMes, gastoMes: gastoMes + nuevoGasto, sobra, ahorroAnual: sobra * 12, deuda };
}

const txtDeuda = (d) => !d ? 'Sin deudas' : d.factible ? `${fechaLarga(d.fecha)} · intereses ${mxn(d.intereses)}` : 'No se liquida con los mínimos';

export default {
  titulo: 'Simulador ¿y si…?',
  render(e, _p, ctx) {
    const a = escenario(e, ctx.fiscal, {}), n = escenario(e, ctx.fiscal, valores);
    const dif = (x, y, inv = false) => { const d = y - x; const bueno = inv ? d < 0 : d > 0; return d ? `<span class="${bueno ? 'pos' : 'neg'}">${d > 0 ? '+' : '−'}${mxn(Math.abs(d))}</span>` : '='; };
    const puntos = (s) => Array.from({ length: 13 }, (_, i) => Math.round(s.sobra * i));
    return `<h1>Simulador "¿y si…?"</h1>
      <p class="sec">Prueba escenarios sin cambiar tus datos.</p>
      <form class="tarjeta" id="f-sim" novalidate>
        <label for="s-a">¿Y si me aumentan el sueldo? (%)</label><input id="s-a" name="aumentoPct" type="number" step="1" min="0" max="300" value="${valores.aumentoPct}">
        <label for="s-p">¿Y si pago extra a mis deudas cada mes? ($)</label><input id="s-p" name="pagoExtra" inputmode="decimal" value="${valores.pagoExtra}">
        <label for="s-g">¿Y si tengo un nuevo gasto fijo al mes? ($) <span class="ayuda">Ej. un auto, una mascota, una renta más alta.</span></label><input id="s-g" name="nuevoGasto" inputmode="decimal" value="${valores.nuevoGasto}">
      </form>
      <section class="tarjeta" aria-live="polite">
        <div class="desplaza"><table class="tabla">
          <thead><tr><th>Al mes</th><th class="n">Actual</th><th class="n">Nuevo</th><th class="n">Diferencia</th></tr></thead>
          <tbody>
            <tr><td>Sueldo neto</td><td class="n">${mxn(a.netoMes)}</td><td class="n">${mxn(n.netoMes)}</td><td class="n">${dif(a.netoMes, n.netoMes)}</td></tr>
            <tr><td>Gastos</td><td class="n">${mxn(a.gastoMes)}</td><td class="n">${mxn(n.gastoMes)}</td><td class="n">${dif(a.gastoMes, n.gastoMes, true)}</td></tr>
            <tr><td>Te sobra</td><td class="n">${mxn(a.sobra)}</td><td class="n">${mxn(n.sobra)}</td><td class="n">${dif(a.sobra, n.sobra)}</td></tr>
            <tr><td>Ahorro posible al año</td><td class="n">${mxn(a.ahorroAnual)}</td><td class="n">${mxn(n.ahorroAnual)}</td><td class="n">${dif(a.ahorroAnual, n.ahorroAnual)}</td></tr>
          </tbody></table></div>
        <p><strong>Deudas liquidadas:</strong><br>Actual: ${esc(txtDeuda(a.deuda))}<br>Nuevo: ${esc(txtDeuda(n.deuda))}</p>
        <h3>Lo que acumulas en 12 meses</h3>
        ${lineas([{ nombre: 'Actual', color: 'var(--texto-2)', puntos: puntos(a) }, { nombre: 'Nuevo', color: 'var(--primario)', puntos: puntos(n) }], { titulo: 'Dinero acumulado en 12 meses, actual contra nuevo', etiquetas: ['Hoy', '', '', '3m', '', '', '6m', '', '', '9m', '', '', '12m'] })}
        <p class="chico">El aumento se calcula sobre tu sueldo bruto con ISR e IMSS. Los gastos usan tu promedio mensual (o tu presupuesto si aún no hay meses completos).</p>
      </section>
      ${legal()}`;
  },
  montar(raiz) {
    const f = $('#f-sim', raiz);
    let t = null;
    f.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(() => {
        const d = Object.fromEntries(new FormData(f));
        valores = { aumentoPct: Math.max(0, +d.aumentoPct || 0), pagoExtra: Math.max(0, parseMonto(d.pagoExtra) || 0), nuevoGasto: Math.max(0, parseMonto(d.nuevoGasto) || 0) };
        const id = document.activeElement?.id;
        store.refrescar();
        if (id) document.getElementById(id)?.focus();
      }, 400);
    });
    f.addEventListener('submit', (e) => e.preventDefault());
  },
};
