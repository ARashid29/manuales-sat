// Deudas: saldo, tasa (CAT) y pago mínimo. Plan bola de nieve vs avalancha.
import * as store from '../store.js';
import { mxn, esc, fecha, hoyISO, parseMonto, uid, redondear, pct, nombreMes, sumarMeses } from '../format.js';
import { abrirDialogo, toast, confirmar, errorCampo, vacio, legal, porque } from '../ui.js';
import { compararEstrategias, porcentajeDeuda } from '../finanzas.js';
import { estadoPlan } from './cuentas.js';
import { obligacionTarjeta, listaCompromisos, totalCompromisos } from '../ppngi.js';
import { PERIODOS } from '../fiscal.js';
import { resumenPeriodo } from '../resumen.js';
import { subnavMetas } from './metas.js';

let pagoElegido = null;

/** Tarjetas de crédito: su compromiso principal es el PPNGI del estado de cuenta; el plan se muestra como referencia. */
function tarjetasConPlan(e, presDeudasMes) {
  const hoy = hoyISO();
  const filas = e.cuentas.filter((c) => c.tipo === 'credito').map((c) => ({ c, o: obligacionTarjeta(c, e.movimientos, hoy), s: estadoPlan(c, e.movimientos, hoy) }))
    .filter((x) => x.o.saldoActual > 0.005 || !x.o.pendiente);
  if (!filas.length) return '';
  const t = totalCompromisos(filas.map((x) => x.o));
  const planes = filas.filter((x) => x.s.pp).reduce((a, x) => a + x.s.pp.monto, 0);
  return `<section class="tarjeta"><h2>Tus tarjetas: pago para no generar intereses</h2>
    ${listaCompromisos(filas.map((x) => ({ cuenta: x.c, ...x.o })), { esc, mxn, fecha })}
    <p class="chico">Por pagar este corte: <strong>${mxn(t.falta)}</strong>${t.pendientes ? ` · ${t.pendientes} pendiente(s) de registrar` : ''}.${planes ? ` Tus planes de tarjeta piden ${mxn(planes)} este mes.` : ''}${presDeudasMes ? ` Tu presupuesto para deudas es de ${mxn(presDeudasMes)} al mes${t.falta > presDeudasMes ? ': no alcanza para cubrir los PPNGI.' : '.'}` : ''}</p>
    <p class="chico detalle">Pagar solo el mínimo puede generar intereses; el PPNGI es la opción prioritaria para evitarlos, según las condiciones de tu banco.</p>
    <a class="btn sec2 chico2" href="#/cuentas">Ver en Mis cuentas</a></section>`;
}

const ICO = (n) => `<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#${n}"></use></svg>`;
const ESTRATEGIAS = { avalancha: { nombre: 'Avalancha', ico: 'landscape', regla: 'a la de mayor tasa' }, bola: { nombre: 'Bola de nieve', ico: 'ac_unit', regla: 'a la más pequeña' } };
const mesAnio = (iso) => { const [y, m] = String(iso).split('-'); return `${nombreMes(+m - 1, true)} ${y}`; };
const duracion = (n) => { const a = Math.floor(n / 12), m = n % 12; return [a ? `${a} año${a > 1 ? 's' : ''}` : '', m ? `${m} mes${m > 1 ? 'es' : ''}` : ''].filter(Boolean).join(' y ') || 'este mes'; };

/** Parte del plan que cambia con el monto o la estrategia: resultado, orden de pago y el porqué. */
function bloquePlan(activas, pago, estrategia, hoy) {
  const sumaMin = activas.reduce((a, d) => a + (+d.pagoMinimo || 0), 0);
  const comp = compararEstrategias(activas, pago, hoy);
  const res = comp[estrategia], otra = comp[estrategia === 'bola' ? 'avalancha' : 'bola'];
  if (!res.factible) {
    return `<div class="pd-resultado"><p class="aviso rojo">${esc(res.motivo)}${res.sumaMinimos ? ` Necesitas al menos <strong>${mxn(res.sumaMinimos)}</strong> al mes.` : ''}</p></div>`;
  }
  const ahorroMin = comp.minimos.factible ? Math.max(0, comp.minimos.intereses - res.intereses) : null;
  const filas = res.cronograma.slice(0, 600);
  const orden = res.orden.map((o) => `<li><span class="crece">${esc(o.nombre)}</span><span class="chico">${mesAnio(sumarMeses(hoy, o.mes))}</span></li>`).join('');
  const tabla = `<div class="pd-tabla" tabindex="0" role="region" aria-label="Plan mes a mes"><table class="tabla"><thead><tr><th scope="col">Mes</th><th scope="col" class="n">Pagas</th><th scope="col" class="n">Intereses</th><th scope="col" class="n">Te queda</th></tr></thead><tbody>${filas.map((f) => `<tr${f.terminan.length ? ' class="pd-hito"' : ''}><td>${mesAnio(f.fecha)}${f.terminan.length ? `<br><span class="chico">${ICO('check_circle')} Terminas ${esc(f.terminan.join(', '))}</span>` : ''}</td><td class="n">${mxn(f.pago)}</td><td class="n">${mxn(f.intereses)}</td><td class="n">${mxn(f.saldo)}</td></tr>`).join('')}</tbody></table></div>`;
  const difOtra = otra.factible ? otra.intereses - res.intereses : null;
  return `<div class="pd-resultado">
      <p class="chico" style="margin:0">Terminas de pagar en</p>
      <p class="grande pd-fecha">${mesAnio(res.fecha)}</p>
      <p style="margin:.25rem 0 0">${duracion(res.meses)} pagando <strong>${mxn(pago)}</strong> al mes</p>
      ${ahorroMin ? `<p class="pd-ahorro">${ICO('savings')} Ahorras <strong>${mxn(ahorroMin)}</strong> en intereses frente a pagar solo los mínimos</p>` : !comp.minimos.factible ? `<p class="pd-ahorro">${ICO('warning')} Pagando solo los mínimos nunca terminarías: este plan sí lo logra</p>` : ''}
    </div>
    <div class="pd-orden">
      <h3 class="chico">Orden en que terminas cada deuda</h3>
      <ol class="lista">${orden}</ol>
      <details class="pd-mes"><summary>Ver mes a mes</summary>${tabla}</details>
    </div>
    <div class="pd-mes-ancho"><h3 class="chico" style="margin:0 0 .25rem">Mes a mes</h3>${tabla}</div>
    ${porque('Ver por qué', `
      <p><strong>${ESTRATEGIAS[estrategia].nombre}</strong>: cada mes pagas el mínimo de todas y lo extra va ${ESTRATEGIAS[estrategia].regla}. Al terminar una, su pago se suma a la siguiente.</p>
      <ul>
        <li>Intereses con este plan: <strong>${mxn(res.intereses)}</strong>.</li>
        ${difOtra !== null ? `<li>Con ${ESTRATEGIAS[estrategia === 'bola' ? 'avalancha' : 'bola'].nombre.toLowerCase()} pagarías ${difOtra > 0.5 ? `<strong>${mxn(difOtra)}</strong> más` : difOtra < -0.5 ? `<strong>${mxn(-difOtra)}</strong> menos` : 'lo mismo'} de intereses${otra.meses !== res.meses ? ` y terminarías en ${mesAnio(otra.fecha)}` : ''}.</li>` : ''}
        <li>Solo con mínimos (${mxn(sumaMin)} al mes): ${comp.minimos.factible ? `terminas en ${mesAnio(comp.minimos.fecha)} y pagas ${mxn(comp.minimos.intereses)} de intereses` : 'nunca terminas de pagar, porque los intereses crecen más que lo que abonas'}.</li>
      </ul>
      <p>La avalancha siempre paga igual o menos intereses; la bola de nieve motiva porque terminas deudas antes. Elige la que te ayude a no rendirte.</p>
      <p class="chico">Cálculo mensual con la tasa anual ÷ 12. El CAT incluye comisiones, así que es aproximado.</p>`)}`;
}

export default {
  titulo: 'Deudas',
  render(e, _p, ctx) {
    const hoy = hoyISO();
    const activas = e.deudas.filter((d) => d.saldo > 0);
    const r = resumenPeriodo(e, ctx.fiscal, hoy);
    const ingresoMes = r.base * PERIODOS[e.config.periodicidad].porMes;
    const pd = porcentajeDeuda(e.deudas, ingresoMes);
    const sumaMin = activas.reduce((a, d) => a + (+d.pagoMinimo || 0), 0);
    const presDeudasMes = (r.presupuesto.deudas || 0) * PERIODOS[e.config.periodicidad].porMes;
    const pago = pagoElegido ?? redondear(Math.max(sumaMin, presDeudasMes, sumaMin * 1.2), 0);
    const estrategia = ESTRATEGIAS[e.config.estrategiaDeudas] ? e.config.estrategiaDeudas : 'avalancha';
    const total = activas.reduce((a, d) => a + d.saldo, 0);
    return `
      ${subnavMetas('deudas')}
      <div class="fila"><h1>Mis deudas</h1><button type="button" class="btn chico2" id="nueva-deuda">+ Agregar</button></div>
      ${pd > 30 ? `<p class="aviso rojo">Tus pagos mínimos son <strong>${pct(pd, 1)}</strong> de tu ingreso mensual. Lo recomendable es menos de 30 %. Un plan te ayuda a bajarlo; evita adquirir nuevas deudas mientras tanto.</p>` : activas.length ? `<p class="aviso verde">Tus pagos mínimos son ${pct(pd, 1)} de tu ingreso mensual (menos de 30 %: bien).</p>` : ''}
      <div class="tarjeta">
        ${activas.length ? `<p>Debes en total <strong class="monto">${mxn(total)}</strong>. Pagos mínimos: ${mxn(sumaMin)} al mes.</p>
        <ul class="lista">${e.deudas.map((d) => `<li><span aria-hidden="true">${d.saldo > 0 ? '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#credit_card"></use></svg>' : '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#check_circle"></use></svg>'}</span>
          <div class="crece col"><strong>${esc(d.nombre)}</strong><span class="chico">Tasa/CAT ${pct(d.tasa, 1)} · mínimo ${mxn(d.pagoMinimo)}${d.diaPago ? ` · paga el día ${d.diaPago}` : ''}</span></div>
          <span class="monto">${mxn(d.saldo)}</span>
          <button class="icono-btn" type="button" data-pagar="${esc(d.id)}" aria-label="Registrar pago a ${esc(d.nombre)}"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#payments"></use></svg></button>
          <button class="icono-btn" type="button" data-editar="${esc(d.id)}" aria-label="Editar ${esc(d.nombre)}"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#edit"></use></svg></button></li>`).join('')}</ul>`
        : vacio('<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#celebration"></use></svg>', 'Sin deudas registradas', 'Si tienes tarjetas o préstamos, agrégalos para armar un plan y saber cuándo terminas de pagar.')}
      </div>
      ${tarjetasConPlan(e, presDeudasMes)}
      ${activas.length ? `
      <section class="tarjeta ancha plan-deudas" aria-labelledby="t-plan">
        <h2 id="t-plan">Plan para salir de deudas</h2>
        <div class="pd-rejilla">
          <form id="f-plan" class="pd-controles" novalidate>
            <label for="pl-m">Pago al mes para deudas</label>
            <input id="pl-m" name="pago" inputmode="decimal" value="${pago}" aria-describedby="pl-ayuda">
            <p id="pl-ayuda" class="chico" style="margin:.25rem 0 .75rem">Mínimo ${mxn(sumaMin)}. Lo extra acelera el plan.</p>
            <span class="chico" id="pl-met">Método</span>
            <div class="segmentado" role="group" aria-labelledby="pl-met">${Object.entries(ESTRATEGIAS).map(([k, v]) => `<button type="button" data-estrategia="${k}" aria-pressed="${estrategia === k}">${ICO(v.ico)} ${v.nombre}</button>`).join('')}</div>
          </form>
          <div id="pd-dyn" class="pd-dyn" aria-live="polite">${bloquePlan(activas, pago, estrategia, hoy)}</div>
        </div>
      </section>` : ''}
      ${legal()}`;
  },
  montar(raiz) {
    const form = raiz.querySelector('#f-plan');
    const actualizar = () => {
      const e = store.obtener(), v = parseMonto(form.pago.value);
      const dyn = raiz.querySelector('#pd-dyn');
      if (!(v > 0)) { dyn.innerHTML = '<p class="aviso info">Escribe cuánto puedes pagar al mes.</p>'; return; }
      pagoElegido = v;
      const abierto = dyn.querySelector('details.porque')?.open, mesAbierto = dyn.querySelector('details.pd-mes')?.open;
      dyn.innerHTML = bloquePlan(e.deudas.filter((d) => d.saldo > 0), v, ESTRATEGIAS[e.config.estrategiaDeudas] ? e.config.estrategiaDeudas : 'avalancha', hoyISO());
      if (abierto) dyn.querySelector('details.porque').open = true;
      if (mesAbierto) dyn.querySelector('details.pd-mes').open = true;
    };
    let t;
    form?.addEventListener('submit', (ev) => { ev.preventDefault(); actualizar(); });
    form?.addEventListener('input', () => { clearTimeout(t); t = setTimeout(actualizar, 250); });
    form?.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-estrategia]'); if (!b) return;
      store.cambiar((s) => { s.config.estrategiaDeudas = b.dataset.estrategia; }, { silencioso: true });
      form.querySelectorAll('[data-estrategia]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      actualizar();
    });
    raiz.addEventListener('click', (ev) => {
      const b = ev.target.closest('button'); if (!b) return;
      const e = store.obtener();
      if (b.id === 'nueva-deuda') editarDeuda();
      else if (b.dataset.editar) editarDeuda(e.deudas.find((d) => d.id === b.dataset.editar));
      else if (b.dataset.pagar) pagarDeuda(e.deudas.find((d) => d.id === b.dataset.pagar));
    });
  },
};

function editarDeuda(d = null) {
  abrirDialogo(`
    <h2>${d ? 'Editar deuda' : 'Agregar deuda'}</h2>
    <form novalidate>
      <label for="d-n">Nombre</label><input id="d-n" name="nombre" value="${esc(d?.nombre || '')}" placeholder="Ej. Tarjeta, préstamo personal" maxlength="50" autofocus>
      <label for="d-s">¿Cuánto debes hoy?</label><input id="d-s" name="saldo" inputmode="decimal" value="${d?.saldo ?? ''}">
      <label for="d-t">Tasa de interés anual o CAT (%) <span class="ayuda">Viene en tu estado de cuenta. Si no lo sabes, una tarjeta suele estar entre 40 % y 90 %.</span></label><input id="d-t" name="tasa" inputmode="decimal" value="${d?.tasa ?? ''}">
      <label for="d-m">Pago mínimo mensual</label><input id="d-m" name="pagoMinimo" inputmode="decimal" value="${d?.pagoMinimo ?? ''}">
      <label for="d-dp">Día de pago <span class="ayuda">Opcional, para tus recordatorios.</span></label><input id="d-dp" name="diaPago" type="number" min="1" max="31" value="${d?.diaPago || ''}">
      <div class="acciones"><button class="btn">Guardar</button><button type="button" class="btn sec2" data-cerrar>Cancelar</button>${d ? '<button type="button" class="btn borrar" data-accion="borrar"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#delete"></use></svg> Borrar deuda</button>' : ''}</div>
    </form>`, {
    onSubmit: (v, form) => {
      const saldo = parseMonto(v.saldo), tasa = parseMonto(v.tasa), min = parseMonto(v.pagoMinimo);
      if (!v.nombre.trim()) return errorCampo(form.nombre, 'Escribe un nombre para la deuda.');
      if (!(saldo >= 0)) return errorCampo(form.saldo, 'Escribe cuánto debes, con números.');
      if (!(tasa >= 0 && tasa < 1000)) return errorCampo(form.tasa, 'Escribe la tasa anual en porcentaje, por ejemplo 45.');
      if (!(min > 0)) return errorCampo(form.pagoMinimo, 'Escribe el pago mínimo mensual.');
      const datos = { nombre: v.nombre.trim(), saldo, tasa, pagoMinimo: min, diaPago: +v.diaPago || null };
      store.cambiar((s) => { if (d) Object.assign(s.deudas.find((x) => x.id === d.id), datos); else s.deudas.push({ id: uid(), ...datos }); });
      pagoElegido = null;
      toast(d ? 'Deuda actualizada.' : 'Deuda agregada. ¡Primer paso para salir de ella!');
    },
    onAccion: async (a, _el, dlg) => {
      if (a === 'borrar' && await confirmar('Se borrará esta deuda.', { ok: 'Borrar', peligro: true })) { store.cambiar((s) => { s.deudas = s.deudas.filter((x) => x.id !== d.id); }); dlg.close(); }
    },
  });
}

function pagarDeuda(d) {
  const e = store.obtener();
  abrirDialogo(`
    <h2>Pago a ${esc(d.nombre)}</h2>
    <form novalidate>
      <label for="pg-m">Monto pagado</label><input id="pg-m" name="monto" class="input-monto" inputmode="decimal" value="${d.pagoMinimo}" autofocus>
      <label class="check"><input type="checkbox" name="registrar" checked> Registrarlo como gasto en "Deudas"</label>
      <label for="pg-c">Cuenta</label><select id="pg-c" name="cuentaId">${e.cuentas.filter((c) => c.tipo !== 'credito').map((c) => `<option value="${esc(c.id)}">${esc(c.nombre)}</option>`).join('')}</select>
      <p class="chico">El saldo baja por el monto pagado. Cada mes actualiza el saldo con tu estado de cuenta para incluir intereses.</p>
      <div class="acciones"><button class="btn">Guardar pago</button><button type="button" class="btn sec2" data-cerrar>Cancelar</button></div>
    </form>`, {
    onSubmit: (v, form) => {
      const m = parseMonto(v.monto);
      if (!(m > 0)) return errorCampo(form.monto, 'Escribe un monto mayor a cero.');
      store.cambiar((s) => {
        const x = s.deudas.find((y) => y.id === d.id);
        x.saldo = redondear(Math.max(0, x.saldo - m));
        if (v.registrar) s.movimientos.push({ id: uid(), tipo: 'gasto', categoria: 'deudas', monto: m, fecha: hoyISO(), cuentaId: v.cuentaId, nota: `Pago ${x.nombre}` });
      });
      toast(d.saldo - m <= 0 ? `¡Terminaste de pagar ${d.nombre}!` : '¡Pago registrado! Cada pago cuenta.');
    },
  });
}
