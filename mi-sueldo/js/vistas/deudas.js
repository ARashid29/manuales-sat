// Deudas: saldo, tasa (CAT) y pago mínimo. Plan bola de nieve vs avalancha.
import * as store from '../store.js';
import { mxn, esc, fecha, fechaLarga, hoyISO, parseMonto, uid, redondear, pct } from '../format.js';
import { abrirDialogo, toast, confirmar, errorCampo, vacio, legal, porque } from '../ui.js';
import { compararEstrategias, porcentajeDeuda } from '../finanzas.js';
import { estadoPlan } from './cuentas.js';
import { PERIODOS } from '../fiscal.js';
import { resumenPeriodo } from '../resumen.js';
import { subnavMetas } from './metas.js';

let pagoElegido = null;

/** Tarjetas de crédito con plan de pagos: lo que toca este mes contra el presupuesto de deudas. */
function tarjetasConPlan(e, presDeudasMes) {
  const hoy = hoyISO();
  const filas = e.cuentas.filter((c) => c.tipo === 'credito' && c.plan).map((c) => ({ c, s: estadoPlan(c, e.movimientos, hoy) })).filter((x) => x.s.pp);
  if (!filas.length) return '';
  const total = filas.reduce((a, x) => a + x.s.pp.monto, 0);
  return `<section class="tarjeta"><h2>Planes de tus tarjetas</h2>
    <ul class="lista">${filas.map(({ c, s }) => `<li><div class="crece col"><strong>${esc(c.nombre)}</strong><span class="chico">Pago ${s.pp.n} de ${s.pp.de} · límite ${fecha(s.i.fechaLimite)}${s.falta > 0 ? ` · faltan ${mxn(s.falta)}` : ' · cubierto'}</span></div><span class="monto">${mxn(s.pp.monto)}</span></li>`).join('')}</ul>
    <p class="chico">Este mes tus planes de tarjeta piden <strong>${mxn(total)}</strong>${presDeudasMes ? `; tu presupuesto para deudas es de ${mxn(presDeudasMes)} al mes${total > presDeudasMes ? ': no alcanza, ajusta tu presupuesto o el plan.' : '.'}` : '.'}</p>
    <a class="btn sec2 chico2" href="#/cuentas">Ver en Mis cuentas</a></section>`;
}

function describe(res) {
  if (!res.factible) return `<p class="aviso rojo">${esc(res.motivo)}</p>`;
  const anios = Math.floor(res.meses / 12), meses = res.meses % 12;
  return `<p>Terminas de pagar en <strong>${anios ? `${anios} año(s) ` : ''}${meses ? `${meses} mes(es)` : ''}</strong> (${fechaLarga(res.fecha)}).</p><p>Intereses totales: <strong>${mxn(res.intereses)}</strong></p>${res.orden?.length ? `<ol class="chico">${res.orden.map((o) => `<li>${esc(o.nombre)}: mes ${o.mes}</li>`).join('')}</ol>` : ''}`;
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
    let comp = null;
    if (activas.length) comp = compararEstrategias(activas, pago, hoy);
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
      <section class="tarjeta">
        <h2>Plan para salir de deudas</h2>
        <form id="f-plan" novalidate>
          <label for="pl-m">¿Cuánto puedes destinar al mes a tus deudas? <span class="ayuda">Debe cubrir al menos los mínimos (${mxn(sumaMin)}). Lo extra acelera el plan.</span></label>
          <div class="fila"><input id="pl-m" name="pago" inputmode="decimal" value="${pago}"><button class="btn">Calcular</button></div>
        </form>
        <div class="rejilla" style="margin-top:1rem">
          <div class="aviso info"><h3><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#ac_unit"></use></svg> Bola de nieve</h3><p class="chico">Pagas primero la deuda más pequeña. Ganas motivación al ver deudas terminadas.</p>${describe(comp.bola)}</div>
          <div class="aviso info"><h3><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#landscape"></use></svg> Avalancha</h3><p class="chico">Pagas primero la de mayor tasa. Pagas menos intereses.</p>${describe(comp.avalancha)}</div>
        </div>
        ${comp.bola.factible && comp.avalancha.factible ? `<p class="aviso verde">Con avalancha ahorras <strong>${mxn(Math.max(0, comp.bola.intereses - comp.avalancha.intereses))}</strong> en intereses frente a bola de nieve. Ambos funcionan: elige el que te motive a seguir.</p>` : ''}
        <div class="aviso amarillo"><h3>Si solo pagas los mínimos</h3>${comp.minimos.factible ? `<p>Terminas el ${fechaLarga(comp.minimos.fecha)} y pagas ${mxn(comp.minimos.intereses)} de intereses.</p>${comp.avalancha.factible ? `<p>Con el plan ahorras <strong>${mxn(Math.max(0, comp.minimos.intereses - comp.avalancha.intereses))}</strong> en intereses.</p>` : ''}` : `<p>${esc(comp.minimos.motivo)}</p>`}</div>
        <p class="chico">Simulación mensual con la tasa anual que capturaste dividida entre 12. El CAT incluye comisiones, así que el cálculo es aproximado.</p>
        ${porque('Cómo funciona la simulación', `<ol>
          <li>Cada mes, a cada deuda se le suma su interés: saldo × (tasa anual ÷ 12).</li>
          <li>Pagas el mínimo de todas. Lo que sobra de los ${mxn(pago)} que destinas se va completo a una sola deuda: la de <strong>menor saldo</strong> (bola de nieve) o la de <strong>mayor tasa</strong> (avalancha).</li>
          <li>Cuando una deuda se termina, su pago se suma al de la siguiente. Por eso el plan se acelera con el tiempo.</li>
        </ol>
        <p>Matemáticamente la avalancha siempre paga igual o menos intereses. La bola de nieve gana en motivación: terminar deudas pronto ayuda a no rendirse.</p>`)}
      </section>` : ''}
      ${legal()}`;
  },
  montar(raiz) {
    raiz.querySelector('#f-plan')?.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const v = parseMonto(ev.target.pago.value);
      if (!(v > 0)) { errorCampo(ev.target.pago, 'Escribe un monto mayor a cero.'); return; }
      pagoElegido = v; store.refrescar();
      toast(`Plan actualizado con ${mxn(v)} al mes.`);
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
      <div class="acciones"><button class="btn">Guardar</button>${d ? '<button type="button" class="btn peligro" data-accion="borrar">Borrar</button>' : ''}<button type="button" class="btn sec2" data-cerrar>Cancelar</button></div>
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
