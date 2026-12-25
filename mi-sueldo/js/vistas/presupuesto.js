// Presupuesto por periodo de pago: propuesta 50/30/20 editable y por categorías.
import * as store from '../store.js';
import { mxn, esc, parseMonto, pct, hoyISO, nombreMes, fecha } from '../format.js';
import { compromisosTarjetas, listaCompromisos, totalCompromisos } from '../ppngi.js';
import { toast, confirmar, legal, porque, activarPestanas, descargarExcel } from '../ui.js';

let pestana = 'necesidades';
const CORTO = { necesidades: 'Necesidades', gustos: 'Gustos', ahorro: 'Ahorro' };
const gastoDe = (r, g) => CATEGORIAS.filter((c) => c.grupo === g).reduce((a, c) => a + (r.porCategoria[c.id] || 0), 0);   // pestaña elegida; se conserva al guardar
let desp = 0; // periodo que se ve: 0 = actual; -1, -2… anteriores
import { CATEGORIAS, GRUPOS, totalesPorGrupo, semaforo, validarPorcentajes, propuesta } from '../presupuesto.js';
import { nombrePeriodo } from '../periodos.js';
import { resumenPeriodo } from '../resumen.js';

export function barraSemaforo(gastado, presup) {
  const s = semaforo(gastado, presup);
  const p = presup ? Math.min(100, gastado / presup * 100) : (gastado ? 100 : 0);
  const txt = { verde: 'vas bien', amarillo: 'cerca del límite', rojo: 'te pasaste' }[s];
  return `<div class="barra-prog" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(p)}" aria-label="${Math.round(presup ? gastado / presup * 100 : 0)} % usado, ${txt}"><span class="s-${s}" style="width:${p}%"></span></div>`;
}

const corta = (iso) => { const [, m, d] = iso.split('-').map(Number); return `${d} ${nombreMes(m - 1, true)}`; };
const rango = (p) => `${corta(p.inicio)} – ${corta(p.fin)}`;
/** Compromisos de tarjetas (PPNGI) con fecha límite en este periodo: flujo de efectivo, no gasto. */
function compromisos(e, r) {
  const lista = compromisosTarjetas(e, hoyISO(), r.periodo.inicio, r.periodo.fin);
  if (!lista.length) return '';
  const t = totalCompromisos(lista);
  return `<section class="tarjeta"><h2>Compromisos de este periodo</h2>
    <p class="chico">Pagos para no generar intereses de tus tarjetas. Por pagar: <strong>${mxn(t.falta)}</strong>${t.pendientes ? ` y ${t.pendientes} pendiente(s) de registrar` : ''}.</p>
    ${listaCompromisos(lista, { esc, mxn, fecha })}
    <p class="chico detalle">No cuentan en «Gasto vs presupuesto»: pagar la tarjeta liquida compras que ya se contaron cuando las hiciste. Sí salen de tu efectivo, por eso conviene apartarlos. <a href="#/cuentas">Ver tarjetas</a></p></section>`;
}
/** Tabla de los últimos 6 periodos (desde el que se está viendo): lo gastado contra el presupuesto. */
function historial(e, ctx, per, totalPres) {
  const filas = Array.from({ length: 6 }, (_, k) => resumenPeriodo(e, ctx.fiscal, hoyISO(), desp - k));
  if (!filas.some((x) => x.gastos)) return '';
  return `<details class="tarjeta"><summary><strong>Mes con mes</strong> <span class="chico">últimos 6 periodos</span></summary>
    <div style="overflow-x:auto"><table class="tabla"><thead><tr><th>Periodo</th><th class="n">Gastado</th><th class="n solo-detallado">Necesidades</th><th class="n solo-detallado">Gustos</th><th class="n solo-detallado">Otros</th><th class="n">Presupuesto</th></tr></thead>
    <tbody>${filas.map((x) => `<tr><td style="white-space:nowrap">${esc(rango(x.periodo))}</td><td class="n ${x.gastos > totalPres + 0.005 ? 'neg' : ''}">${mxn(x.gastos)}</td><td class="n solo-detallado">${mxn(gastoDe(x, 'necesidades'))}</td><td class="n solo-detallado">${mxn(gastoDe(x, 'gustos'))}</td><td class="n solo-detallado">${mxn(x.porCategoria.otros || 0)}</td><td class="n">${mxn(totalPres)}</td></tr>`).join('')}</tbody></table></div>
    <p class="chico solo-detallado">Suma los gastos de cada ${per} en todas tus cuentas, tarjetas incluidas, con la fecha de la compra. «Otros» (que cuenta en gustos) incluye los gastos sin categoría.</p></details>`;
}

export default {
  titulo: 'Presupuesto',
  render(e, _p, ctx) {
    const r = resumenPeriodo(e, ctx.fiscal, hoyISO(), desp);
    const per = nombrePeriodo(e.config.periodicidad);
    const montos = r.presupuesto, tot = totalesPorGrupo(montos);
    const totalPres = tot.necesidades + tot.gustos + tot.ahorro;
    const pc = e.presupuesto.porcentajes;
    if (!r.base) return `<h1>Presupuesto</h1><div class="tarjeta">${'<p>Primero captura tu sueldo en Más › Ajustes para proponerte un presupuesto.</p><a class="btn" href="#/ajustes">Ir a Ajustes</a>'}</div>`;
    return `
      <div class="fila"><h1>Presupuesto por ${per}</h1><button type="button" class="btn sec2 chico2" id="pres-xlsx"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#upload_file"></use></svg> Excel</button></div>
      <div class="fila tarjeta" style="justify-content:space-between;align-items:center">
        <button class="icono-btn" type="button" data-pdesp="-1" aria-label="${per} anterior"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#chevron_left"></use></svg></button>
        <div class="col" style="text-align:center"><strong>${desp === 0 ? 'Esta ' + per : 'Periodo anterior'}</strong><span class="chico">${r.periodo.etiqueta}</span></div>
        <button class="icono-btn" type="button" data-pdesp="1" aria-label="Siguiente ${per}" ${desp >= 0 ? 'disabled' : ''}><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#chevron_right"></use></svg></button>
      </div>
      <p class="sec">Gastado en este periodo: <strong>${mxn(r.gastos)}</strong>, de todas tus cuentas (tarjetas incluidas). ${r.variable ? `Tu presupuesto usa ${r.promedio ? "tu ingreso promedio" : "tu ingreso estimado"}` : `Tu ingreso`} por ${per}: <strong>${mxn(r.base)}</strong>.</p>
      ${r.sinCategoria ? `<div class="aviso amarillo"><strong>${mxn(r.sinCategoria)} sin categoría</strong> se cuentan en «Otros». <a href="#/hormiga">Clasificarlos</a> los pasa a su categoría.</div>` : ''}
      ${desp === 0 ? compromisos(e, r) : ''}
      ${historial(e, ctx, per, totalPres)}
      <div class="tarjeta">
        <h2>Regla 50/30/20 ${e.presupuesto.personalizado ? '<span class="chip">personalizado</span>' : '<span class="chip">automático</span>'}</h2>
        <p class="chico">Una guía sencilla: la mitad para lo indispensable, 30 % para gustos y 20 % para tu yo del futuro. Ajusta los porcentajes a tu realidad.</p>
        ${porque('De dónde salen estos montos', `<p>Partimos de tu ingreso por ${per}: <strong>${mxn(r.base)}</strong> (tu sueldo neto más otros ingresos fijos). A cada grupo le toca su porcentaje de ese ingreso y luego se reparte entre sus categorías.</p>
          <ul>${Object.entries(GRUPOS).map(([g, v]) => `<li>${esc(v.nombre)}: ${+pc[g] || 0} % × ${mxn(r.base)} = <strong>${mxn(tot[g])}</strong></li>`).join('')}</ul>
          <p>La regla 50/30/20 la popularizó la senadora estadounidense Elizabeth Warren como punto de partida. Si tu renta o tus deudas pesan más, es normal subir "necesidades" y bajar "gustos"; lo importante es que el ahorro no sea cero.</p>`)}
        <form id="f-pct" class="rejilla" novalidate>
          ${Object.entries(GRUPOS).map(([g, v]) => `<div><label for="pc-${g}">${esc(v.nombre)} (%)</label><input id="pc-${g}" name="${g}" type="number" min="0" max="100" step="1" value="${+pc[g] || 0}" inputmode="numeric"><span class="chico">${mxn(tot[g])} · ${pct(r.base ? tot[g] / r.base * 100 : 0)}</span></div>`).join('')}
          <div style="align-self:end"><button class="btn bloque">Aplicar porcentajes</button></div>
        </form>
        <div id="pct-err" class="error" role="alert"></div>
      </div>
      ${totalPres > r.base + 1 ? `<p class="aviso amarillo">Tu presupuesto (${mxn(totalPres)}) es mayor que tu ingreso por ${per} (${mxn(r.base)}). Ajusta algunas categorías.</p>` : ''}
      <form id="f-cats" class="tarjeta" novalidate>
        <h2>Por categoría</h2>
        <p class="chico solo-simple">Si un monto no te cuadra, cámbialo y toca Guardar. Nada más.</p>
        <p class="chico">Monto para cada ${per}. Puedes editarlo; la barra muestra cuánto llevas gastado en este periodo.</p>
        <div class="pestanas" role="tablist" aria-label="Grupos del presupuesto">
          ${Object.entries(GRUPOS).map(([g, v]) => {
            const usado = tot[g] ? Math.round(gastoDe(r, g) / tot[g] * 100) : 0;
            return `<button type="button" role="tab" id="tab-${g}" data-pestana="${g}" aria-controls="panel-${g}" aria-selected="${g === pestana}" tabindex="${g === pestana ? 0 : -1}"><span>${CORTO[g] || esc(v.nombre)}</span><span class="pestana-dato">${usado} % usado</span></button>`;
          }).join('')}
        </div>
        ${Object.entries(GRUPOS).map(([g, v]) => `
          <div role="tabpanel" id="panel-${g}" aria-labelledby="tab-${g}" tabindex="0" ${g === pestana ? '' : 'hidden'}>
          <p class="chico"><strong>${esc(v.nombre)}:</strong> llevas ${mxn(gastoDe(r, g))} de ${mxn(tot[g])}. ${v.desc}</p>
          ${CATEGORIAS.filter((c) => c.grupo === g).map((c) => {
            const gastado = r.porCategoria[c.id] || 0;
            return `<div style="margin-bottom:.75rem">
              <div class="fila"><label for="m-${esc(c.id)}" style="margin:0"><span aria-hidden="true">${c.ico}</span> ${esc(c.nombre)}</label>
              <input id="m-${esc(c.id)}" name="${esc(c.id)}" inputmode="decimal" value="${+montos[c.id] || 0}" style="max-width:140px;text-align:right"></div>
              ${barraSemaforo(gastado, montos[c.id] || 0)}
              <span class="chico">Gastado: ${mxn(gastado)}${montos[c.id] ? ` de ${mxn(montos[c.id])}` : ''}</span>
            </div>`;
          }).join('')}</div>`).join('')}
        <div class="acciones"><button class="btn">Guardar presupuesto</button>${e.presupuesto.personalizado ? '<button type="button" class="btn sec2" id="reset-pres">Volver a la propuesta automática</button>' : ''}</div>
      </form>
      ${legal()}`;
  },
  montar(raiz, e, _p, ctx) {
    const irA = activarPestanas(raiz, (id) => { pestana = id; });
    raiz.querySelectorAll('[data-pdesp]').forEach((b) => b.addEventListener('click', () => { desp = Math.min(0, desp + +b.dataset.pdesp); store.refrescar(); }));
    raiz.querySelector('#pres-xlsx')?.addEventListener('click', () => descargarExcel(store.obtener(), ctx.fiscal));
    raiz.querySelector('#f-pct')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const d = Object.fromEntries(new FormData(ev.target));
      const p = { necesidades: +d.necesidades, gustos: +d.gustos, ahorro: +d.ahorro };
      const err = validarPorcentajes(p);
      if (err) { raiz.querySelector('#pct-err').textContent = err; return; }
      if (e.presupuesto.personalizado && !(await confirmar('Se recalcularán los montos por categoría con los nuevos porcentajes.', { ok: 'Recalcular' }))) return;
      store.cambiar((s) => { s.presupuesto.porcentajes = p; s.presupuesto.personalizado = false; s.presupuesto.montos = {}; });
      toast('Presupuesto recalculado.');
    });
    raiz.querySelector('#f-cats')?.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const d = Object.fromEntries(new FormData(ev.target));
      const montos = {};
      for (const c of CATEGORIAS) {
        const v = parseMonto(d[c.id] || '0');
        if (Number.isNaN(v) || v < 0) { const i = ev.target.elements[c.id]; irA(c.grupo); i.setAttribute('aria-invalid', 'true'); i.focus(); toast(`Revisa el monto de ${c.nombre}: escribe solo números.`); return; }
        montos[c.id] = v;
      }
      store.cambiar((s) => { s.presupuesto.montos = montos; s.presupuesto.personalizado = true; });
      toast('Presupuesto guardado.');
    });
    raiz.querySelector('#reset-pres')?.addEventListener('click', () => {
      store.cambiar((s) => { s.presupuesto.personalizado = false; s.presupuesto.montos = {}; });
      toast('Volvimos a la propuesta automática.');
    });
  },
};

export { propuesta };
