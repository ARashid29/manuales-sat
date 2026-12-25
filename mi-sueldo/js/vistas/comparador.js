// Comparador de ahorro informativo: CETES, cuenta de ahorro y AFORE voluntaria. Sin recomendar productos.
import { mxn, esc, parseMonto, fecha, pct } from '../format.js';
import { $, legal } from '../ui.js';
import { valorFuturo } from '../prestaciones.js';

let entrada = { inicial: 1000, mensual: 500, meses: 12 };
let tasas = null;
let tuCuenta = null; // cuenta de ahorro que se quiere comparar (viene de Mis cuentas)

export default {
  titulo: 'Comparador de ahorro',
  render(_e, _p, ctx) {
    const c = { ...ctx.fiscal.comparador };
    try {
      const x = JSON.parse(sessionStorage.getItem('ms-comparar') || 'null');
      sessionStorage.removeItem('ms-comparar');
      if (x && Number.isFinite(+x.tasa) && +x.tasa >= 0 && +x.tasa < 100) {
        tuCuenta = { id: 'tu_cuenta', nombre: `Tu cuenta: ${String(x.nombre || '').slice(0, 40)}`, descripcion: 'La tasa que capturaste en Mis cuentas.', tasaAnual: +x.tasa, retieneISR: true };
        if (+x.saldo > 0) entrada = { ...entrada, inicial: Math.round(+x.saldo) };
        if (tasas) tasas.tu_cuenta = +x.tasa;
      }
    } catch { /* sin almacenamiento */ }
    if (tuCuenta) c.instrumentos = [tuCuenta, ...c.instrumentos];
    tasas ||= Object.fromEntries(c.instrumentos.map((i) => [i.id, i.tasaAnual]));
    const res = c.instrumentos.map((i) => ({ ...i, tasa: tasas[i.id], r: valorFuturo(entrada.inicial, entrada.mensual, entrada.meses, tasas[i.id], i.retieneISR ? c.retencionISRInteresesAnual : 0) }));
    const colchon = entrada.inicial + entrada.mensual * entrada.meses;
    return `<h1>Comparador de ahorro</h1>
      <p class="sec">¿Cuánto podría crecer tu dinero? Es informativo: no recomendamos ningún producto ni institución.</p>
      <p class="aviso amarillo"><span class="estimacion">Revisa</span> Tasas aproximadas al ${fecha(c.fecha)}. Cambian seguido: revisa las vigentes y escríbelas abajo. ${esc(c.nota)}</p>
      <form class="tarjeta" id="f-comp" novalidate>
        <div class="rejilla">
          <div><label for="cp-i">Monto inicial</label><input id="cp-i" name="inicial" inputmode="decimal" value="${entrada.inicial}"></div>
          <div><label for="cp-m">Ahorro mensual</label><input id="cp-m" name="mensual" inputmode="decimal" value="${entrada.mensual}"></div>
          <div><label for="cp-n">Plazo (meses)</label><input id="cp-n" name="meses" type="number" min="1" max="480" value="${entrada.meses}"></div>
        </div>
        <h3 style="margin-top:1rem">Tasas anuales (%)</h3>
        <div class="rejilla">${c.instrumentos.map((i) => `<div><label for="t-${esc(i.id)}">${esc(i.nombre)}</label><input id="t-${esc(i.id)}" name="t_${esc(i.id)}" inputmode="decimal" value="${tasas[i.id]}"></div>`).join('')}</div>
      </form>
      <section class="tarjeta" aria-live="polite">
        <p>Si lo guardas "bajo el colchón" tendrías <strong>${mxn(colchon)}</strong> (y la inflación le quita valor).</p>
        <ul class="lista">${res.sort((a, b) => b.r.final - a.r.final).map((i) => `<li style="flex-wrap:wrap"><div class="crece col"><strong>${esc(i.nombre)}</strong><span class="chico">${esc(i.descripcion)} Tasa: ${pct(i.tasa, 2)}${i.retieneISR ? ` · retención de ISR ${pct(c.retencionISRInteresesAnual, 2)} anual` : ''}</span></div>
          <div class="col" style="text-align:right"><span class="monto">${mxn(i.r.final)}</span><span class="chico pos">+${mxn(i.r.final - i.r.aportado)}</span></div></li>`).join('')}</ul>
        <p class="chico">Supone que la tasa no cambia y que los intereses se reinvierten cada mes. El rendimiento real puede ser mayor o menor. La AFORE voluntaria está pensada para el retiro y puede tener plazos para retirar.</p>
      </section>
      <a class="btn sec2" href="#/aprende/ahorro">Aprende: ahorro vs inversión</a>
      ${legal()}`;
  },
  montar(raiz, _e, _p, ctx) {
    const f = $('#f-comp', raiz);
    let t = null;
    f.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(() => {
        const d = Object.fromEntries(new FormData(f));
        entrada = { inicial: Math.max(0, parseMonto(d.inicial) || 0), mensual: Math.max(0, parseMonto(d.mensual) || 0), meses: Math.min(480, Math.max(1, +d.meses || 1)) };
        for (const i of [...(tuCuenta ? [tuCuenta] : []), ...ctx.fiscal.comparador.instrumentos]) { const v = parseMonto(d['t_' + i.id]); if (v >= 0 && v < 100) tasas[i.id] = v; }
        const id = document.activeElement?.id;
        import('../store.js').then((s) => { s.refrescar(); if (id) document.getElementById(id)?.focus(); });
      }, 400);
    });
    f.addEventListener('submit', (e) => e.preventDefault());
  },
};
