// Cuentas separadas en «lo que tienes» (efectivo, débito/nómina, ahorro con rendimiento) y «lo que debes» (tarjetas).
// Tarjetas: corte, límite, pago para no generar intereses, compras a meses y plan para repartir la deuda.
import * as store from '../store.js';
import { mxn, esc, fecha, hoyISO, parseMonto, uid, pct, mesClave, sumarMeses, nombreMes, sumar } from '../format.js';
import { abrirDialogo, toast, confirmar, errorCampo, activarPestanas } from '../ui.js';

let pestanaCuentas = 'ahorros'; // se recuerda mientras la app está abierta
import {
  TIPOS_CUENTA, SUBTIPOS_AHORRO, noDisponible, esDeuda, saldoCuenta, infoTarjeta, rendimientoEstimado,
  estadoCompraMeses, mensualidadesFuturas, planAutomatico, revisarPlanManual, pagoDelPlan, pagadoEnPeriodo, mesesEntre,
  rellenarPlan, sumarCompraAlPlan, PLAZOS_MSI, mesDelPeriodo, ventanaPago, editarCompraMeses, agregarCompraEnPlan, desgloseDelPlan,
} from '../finanzas.js';
import { abrirRegistro } from './movimientos.js';
import { obligacionTarjeta, registrarEstado } from '../ppngi.js';
import { nombrePeriodo, periodoDe } from '../periodos.js';

let RETENCION = 0; // % anual de retención de ISR sobre el capital (config del año)
const ICO = (n) => `<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#${n}"></use></svg>`;
const btnEditar = (c) => `<button class="icono-btn" type="button" data-editar="${esc(c.id)}" aria-label="Editar ${esc(c.nombre)}">${ICO('edit')}</button>`;
export const etiquetaMes = (clave) => { const [y, m] = clave.split('-').map(Number); return `${nombreMes(m - 1, true)} ${y}`; };
/** Etiqueta del mes de un pago de tarjeta: el mes de su periodo (corte), no el de la fecha límite. */
export const etiquetaPeriodo = (c, mesPago) => etiquetaMes(mesDelPeriodo(c, mesPago));
const fechaCorta = (iso) => { const [, m, d] = iso.split('-').map(Number); return `${d} ${nombreMes(m - 1, true)}`; };
const sumaMes = (clave, k) => mesClave(sumarMeses(`${clave}-01`, k));

function tarjetaTienes(e, c) {
  const saldo = saldoCuenta(c, e.movimientos);
  const t = TIPOS_CUENTA[c.tipo] || TIPOS_CUENTA.efectivo;
  if (c.tipo !== 'ahorro') {
    return `<li><span aria-hidden="true" style="font-size:1.5rem">${t.ico}</span>
      <div class="crece col"><strong>${esc(c.nombre)}</strong><span class="chico">${esc(t.nombre)}</span></div>
      <span class="monto ${saldo < 0 ? 'neg' : ''}">${mxn(saldo)}</span>${btnEditar(c)}</li>`;
  }
  const tasa = +c.rendimiento || 0;
  const sub = SUBTIPOS_AHORRO[c.subtipo] || SUBTIPOS_AHORRO.otro;
  const disp = c.disponibilidad === 'plazo' ? (c.vence ? `vence el ${fecha(c.vence)}` : 'a plazo')
    : noDisponible(c) ? 'plazo indefinido: no disponible hasta que lo retires' : 'lo retiras cuando quieras';
  let cuerpo;
  const caja = noDisponible(c) ? `<div class="aviso info chico">${ICO('lock')} <strong>No disponible</strong>: cuenta en tu patrimonio, pero no en el dinero que puedes gastar.
      ${+c.aportacion > 0 ? `Aportas ${mxn(c.aportacion)} cada ${nombrePeriodo(store.obtener().config.periodicidad)}${c.descuentoNomina !== false ? ' (descuento de nómina)' : ''}${+c.aportacionEmpresa > 0 ? ` y la empresa ${mxn(c.aportacionEmpresa)}` : ''}; se registra sola en cada día de pago.` : 'Sin aportación automática.'}
      <span class="detalle">Al día de pago se registra una transferencia hacia esta cuenta: no es gasto ni ingreso, así que no cambia tu presupuesto. Si es descuento de nómina, tu sueldo registrado ya llega sin ese monto.</span>
      <div class="acciones" style="margin-top:.4rem"><button type="button" class="btn sec2 chico2" data-editar="${esc(c.id)}">Cambiar aportación</button><button type="button" class="btn sec2 chico2" data-concluir="${esc(c.id)}">Retirar y concluir</button></div></div>` : '';
  if (!tasa && caja) {
    cuerpo = caja;
  } else if (!tasa) {
    cuerpo = `<p class="chico">Escribe su rendimiento anual para ver cuánto ganas. <button type="button" class="btn chico2" data-editar="${esc(c.id)}">Agregar rendimiento</button></p>`;
  } else {
    const r = rendimientoEstimado(saldo, tasa, { tope: +c.tope || 0, retencionAnual: RETENCION });
    const i = tasa / 100 / 12;
    cuerpo = caja + `<p>Ganas cerca de <strong class="pos">${mxn(r.netoMensual)} al mes</strong> y ${mxn(r.netoAnual)} al año.</p>
      ${c.tope && saldo > c.tope ? `<p class="chico aviso amarillo">Solo ${mxn(c.tope)} pagan ${pct(tasa, 2)}; lo que pasa de ese monto no gana ese rendimiento.</p>` : ''}
      <div class="detalle chico">
        <p><strong>Cómo se calcula.</strong> Dinero que gana rendimiento: ${mxn(r.base)}${c.tope ? ` (tope de ${mxn(c.tope)})` : ''}.
        Al mes: ${mxn(r.base)} × ${pct(tasa, 2)} ÷ 12 = ${mxn(r.mensual)}.
        Al año, con interés compuesto: ${mxn(r.base)} × ((1 + ${(i * 100).toFixed(4)} %)<sup>12</sup> − 1) = ${mxn(r.anual)}.</p>
        <p>Retención de ISR estimada: ${pct(RETENCION, 2)} anual sobre el capital = ${mxn(r.retencionAnual)} al año. Neto: ${mxn(r.netoAnual)}.
        Supone que la tasa no cambia; tu app o institución te dirá el monto real.</p>
        ${c.subtipo === 'sofipo' ? '<p>Las SOFIPOs autorizadas están protegidas hasta 25,000 UDIS por persona y por institución. Verifica que aparezca en el padrón de la CNBV y en el SIPRES de CONDUSEF.</p>' : ''}
      </div>
      ${c.interesAuto ? '<p class="chico"><span class="solo-simple">Se suma solo a tu saldo cada mes.</span><span class="detalle">El rendimiento se registra solo cada fin de mes como ingreso <em>estimado</em>. Corrígelo si tu app te muestra otro monto.</span></p>' : ''}
      <button type="button" class="btn sec2 chico2" data-comparar="${esc(c.id)}">${ICO('trending_up')} Comparar con otras opciones</button>`;
  }
  return `<li style="flex-wrap:wrap"><span aria-hidden="true" style="font-size:1.5rem">${t.ico}</span>
    <div class="crece col"><strong>${esc(c.nombre)}</strong><span class="chico">${esc(sub)}${tasa ? ` · ${pct(tasa, 2)} anual` : ''} · ${esc(disp)}</span></div>
    <span class="monto">${mxn(saldo)}</span>${btnEditar(c)}
    <div style="flex-basis:100%">${cuerpo}</div></li>`;
}

/** Estado del plan de una tarjeta para el periodo de pago actual (también lo usan inicio y deudas). */
export function estadoPlan(c, movimientos, hoy) {
  const i = infoTarjeta(c, movimientos, hoy);
  const mes = mesClave(i.fechaLimite);
  const pp = pagoDelPlan(c.plan, mes);
  const pagado = pp ? pagadoEnPeriodo(c, movimientos, mes) : 0;
  return { i, mes, pp, pagado, falta: pp ? Math.max(0, Math.round((pp.monto - pagado) * 100) / 100) : 0 };
}

function tarjetaCredito(e, c) {
  const hoy = hoyISO();
  const { i, mes, pp, pagado, falta } = estadoPlan(c, e.movimientos, hoy);
  // Concluidas (sin mensualidades pendientes o tarjeta saldada) no se cuentan aquí; se ven al abrir las compras de la tarjeta.
  const compras = i.deudaActual > 0.005 ? (c.comprasMeses || []).filter((x) => estadoCompraMeses(x, mesClave(i.ultimoCorte)).restantes > 0) : [];
  const planTerminado = c.plan && !pp && mesesEntre(c.plan.desde, mes) >= c.plan.pagos.length;
  const o = obligacionTarjeta(c, e.movimientos, hoy);
  const dias = o.diasParaLimite;
  const cuando = dias > 1 ? `faltan ${dias} días` : dias === 1 ? 'mañana' : dias === 0 ? 'hoy' : 'ya pasó';
  const nivel = o.cubierto ? 'verde' : o.vencido ? 'rojo' : (o.pendiente || dias <= 5) && i.deudaActual > 0.005 ? 'amarillo' : 'info';
  const fila = (txt, v) => `<li><span class="crece">${txt}</span><span class="monto">${v === null ? '<span class="chico">no registrado</span>' : mxn(v)}</span></li>`;
  return `<li style="flex-wrap:wrap"><span aria-hidden="true" style="font-size:1.5rem">${ICO('credit_card')}</span>
    <div class="crece col"><strong>${esc(c.nombre)}</strong><span class="chico">Debes hoy ${mxn(i.deudaActual)}${i.disponible !== null ? ` · disponible ${mxn(i.disponible)}` : ''}</span></div>
    ${btnEditar(c)}
    <div style="flex-basis:100%" class="aviso ${nivel} ppngi">
      <div class="sec chico">Pago para no generar intereses</div>
      ${o.pendiente
        ? `<div class="grande ppngi-monto">Pendiente de registrar</div>
           <div class="chico">Escribe el importe de tu estado de cuenta del corte del ${fecha(o.corte)}. No lo calculamos: tu saldo actual o al corte no es lo mismo.</div>`
        : `<div class="grande ppngi-monto ${o.cubierto ? 'pos' : ''}">${mxn(o.ppngi)}</div>
           <div>${o.cubierto ? `${ICO('check_circle')} <strong>Cubierto</strong>${o.confirmado + 0.005 < o.pagado ? ' · falta confirmar algún pago con tu banco' : ''}`
             : o.pagado > 0 ? `Llevas ${mxn(o.pagado)}; te faltan <strong>${mxn(o.falta)}</strong>.` : ''}</div>`}
      <div><strong>Fecha límite: ${fecha(o.fechaLimite)}</strong> (${cuando})${o.vencido ? ' · <strong>vencido</strong>' : ''}</div>
      <ul class="lista ppngi-otros">
        ${fila('Pago mínimo', o.minimo)}${fila('Pago mínimo + compras a meses', o.minimoMsi)}${fila('Saldo al corte', o.saldoCorte)}
        <li><span class="crece">Saldo actual</span><span class="monto">${mxn(o.saldoActual)}</span></li>
      </ul>
      ${o.pagos.length ? `<details class="detalle"><summary class="chico">Pagos de este periodo (${o.pagos.length}) · registrado ${mxn(o.pagado)} · confirmado ${mxn(o.confirmado)}</summary>
        <ul class="lista">${o.pagos.map((m) => `<li><span class="crece chico">${fecha(m.fecha)} · ${esc(e.cuentas.find((x) => x.id === m.cuentaId)?.nombre || (m.tipo === 'ingreso' ? 'Abono directo' : 'Cuenta borrada'))}</span><span class="monto">${mxn(m.monto)}</span>
          ${m.confirmado ? `<span class="chip">confirmado</span>` : `<button type="button" class="btn sec2 chico2" data-confirmar="${esc(m.id)}">Confirmar</button>`}</li>`).join('')}</ul></details>` : ''}
      ${pp ? `<div class="chico">Tu plan este mes: pago ${pp.n} de ${pp.de} (${esc(etiquetaPeriodo(c, mes))}) · ${mxn(pp.monto)}${falta > 0 ? `, te faltan ${mxn(falta)}` : ', cubierto'}.${!o.pendiente && pp.monto + 0.005 < o.ppngi ? ' Es menos que el PPNGI: la diferencia puede generar intereses.' : ''}</div>` : ''}
      ${planTerminado ? `<div class="chico">${ICO('celebration')} Terminaste los pagos de tu plan.</div>` : ''}
      <div class="chico solo-simple">Paga el PPNGI para evitar intereses; pagar solo el mínimo puede generarlos.</div>
      <div class="chico detalle">Pagar solo el mínimo puede generar intereses sobre lo que quede. El PPNGI es la opción prioritaria para evitarlos sobre las compras del periodo, según las condiciones de tu banco. No incluye mensualidades futuras de compras a meses que aún no se cobran. El pago de tarjeta liquida deuda: no cuenta como gasto en tu presupuesto (las compras ya contaron cuando las hiciste).</div>
      <div class="chico detalle">Corte: ${fecha(o.corte)} · Próximo corte: ${fecha(i.proximoCorte)}${o.estado ? ` · Importes ${o.estado.fuente === 'estado' ? 'leídos de tu estado de cuenta' : 'capturados por ti'}` : ''}</div>
      <div class="acciones" style="margin-top:.5rem">
        <button type="button" class="btn chico2" data-pagar="${esc(c.id)}">Registrar pago</button>
        <button type="button" class="btn ${o.pendiente ? '' : 'sec2'} chico2" data-estado="${esc(c.id)}">${ICO('receipt_long')} ${o.pendiente ? 'Registrar estado de cuenta' : 'Editar estado de cuenta'}</button>
        <button type="button" class="btn sec2 chico2" data-plan="${esc(c.id)}">${ICO('calendar_month')} ${c.plan ? 'Ver mi plan' : 'Repartir mi deuda'}</button>
        <button type="button" class="btn sec2 chico2" data-msi="${esc(c.id)}">${ICO('receipt_long')} Compras a meses${compras.length ? ` (${compras.length})` : ''}</button>
      </div>
    </div></li>`;
}

export default {
  titulo: 'Mis cuentas',
  render(e, _p, ctx) {
    RETENCION = +ctx?.fiscal?.comparador?.retencionISRInteresesAnual || 0;
    const tienes = e.cuentas.filter((c) => !esDeuda(c));
    const debes = e.cuentas.filter(esDeuda);
    const total = sumar(tienes, (c) => saldoCuenta(c, e.movimientos));
    const bloqueado = sumar(tienes.filter(noDisponible), (c) => saldoCuenta(c, e.movimientos));
    const deuda = sumar(debes, (c) => Math.max(0, -saldoCuenta(c, e.movimientos)));
    return `<h1>Mis cuentas</h1>
      <div class="tarjeta rejilla resumen-cuentas">
        <div><span class="sec">Lo que tienes</span><div class="grande">${mxn(total)}</div>${bloqueado ? `<span class="chico">${ICO('lock')} ${mxn(bloqueado)} no disponible (caja de ahorro)</span>` : ''}</div>
        <div><span class="sec">Lo que debes</span><div class="grande ${deuda ? 'neg' : ''}">${mxn(deuda)}</div></div>
        <div><span class="sec">Te queda</span><div class="grande ${total - deuda < 0 ? 'neg' : 'pos'}">${mxn(total - deuda)}</div><span class="chico detalle">Patrimonio neto: lo que tienes menos lo que debes.</span></div>
      </div>
      <div class="cuentas-split">
        <div class="pestanas" role="tablist" aria-label="Tipo de cuentas">
          <button type="button" role="tab" id="tab-ahorros" data-pestana="ahorros" aria-controls="panel-ahorros" aria-selected="${pestanaCuentas === 'ahorros'}" tabindex="${pestanaCuentas === 'ahorros' ? 0 : -1}"><span>${ICO('account_balance_wallet')} Ahorros</span><span class="pestana-dato">${tienes.length} · ${mxn(total)}</span></button>
          <button type="button" role="tab" id="tab-deudas" data-pestana="deudas" aria-controls="panel-deudas" aria-selected="${pestanaCuentas === 'deudas'}" tabindex="${pestanaCuentas === 'deudas' ? 0 : -1}"><span>${ICO('credit_card')} Deudas</span><span class="pestana-dato">${debes.length} · ${mxn(deuda)}</span></button>
        </div>
        <section class="tarjeta" role="tabpanel" id="panel-ahorros" aria-labelledby="t-tienes" ${pestanaCuentas === 'ahorros' ? '' : 'hidden'}><h2 id="t-tienes">${ICO('account_balance_wallet')} Ahorros <span class="sec chico">· ${mxn(total)}</span></h2>
          <p class="chico detalle">Tu efectivo, cuentas de débito, ahorro e inversiones.</p>
          <ul class="lista">${tienes.map((c) => tarjetaTienes(e, c)).join('') || '<li class="chico">Aún no tienes cuentas de este tipo.</li>'}</ul></section>
        <section class="tarjeta" role="tabpanel" id="panel-deudas" aria-labelledby="t-debes" ${pestanaCuentas === 'deudas' ? '' : 'hidden'}><h2 id="t-debes">${ICO('credit_card')} Deudas <span class="sec chico">· ${mxn(deuda)}</span></h2>
          <ul class="lista">${debes.map((c) => tarjetaCredito(e, c)).join('') || '<li class="chico">Sin tarjetas de crédito registradas.</li>'}</ul>
          <p class="chico detalle">Los préstamos y otras deudas se manejan en Metas › Deudas.</p></section>
      </div>
      <div class="acciones"><button class="btn" type="button" id="nueva-cuenta">+ Agregar cuenta</button><button class="btn sec2" type="button" id="transferir">${ICO('swap_horiz')} Transferir</button><a class="btn sec2" href="#/importar">${ICO('upload_file')} Importar estado de cuenta</a></div>
      <p class="chico">El saldo se calcula con lo que capturaste al crear la cuenta más tus movimientos. Si no cuadra con tu banco, edita la cuenta y ajústalo.</p>`;
  },
  montar(raiz) {
    const split = raiz.querySelector('.cuentas-split');
    if (split) activarPestanas(split, (id) => { pestanaCuentas = id; });
    raiz.addEventListener('click', (ev) => {
      const b = ev.target.closest('button'); if (!b) return;
      const buscar = (id) => store.obtener().cuentas.find((c) => c.id === id);
      if (b.id === 'nueva-cuenta') editarCuenta();
      else if (b.id === 'transferir') abrirRegistro({ tipo: 'transferencia' });
      else if (b.dataset.editar) editarCuenta(buscar(b.dataset.editar));
      else if (b.dataset.plan) repartirDeuda(buscar(b.dataset.plan));
      else if (b.dataset.msi) comprasAMeses(buscar(b.dataset.msi));
      else if (b.dataset.concluir) concluirCaja(buscar(b.dataset.concluir));
      else if (b.dataset.comparar) {
        const c = buscar(b.dataset.comparar);
        try { sessionStorage.setItem('ms-comparar', JSON.stringify({ nombre: c.nombre, tasa: +c.rendimiento || 0, saldo: saldoCuenta(c, store.obtener().movimientos) })); } catch { /* sin almacenamiento */ }
        location.hash = '#/comparador';
      } else if (b.dataset.pagar) pagarTarjeta(buscar(b.dataset.pagar));
      else if (b.dataset.estado) capturarEstado(buscar(b.dataset.estado));
      else if (b.dataset.confirmar) {
        store.cambiar((s) => { const m = s.movimientos.find((x) => x.id === b.dataset.confirmar); if (m) m.confirmado = true; });
        toast('Pago confirmado con tu banco.');
      }
    });
  },
};

// ---------------- Estado de cuenta y pagos de tarjeta (PPNGI) ----------------
/** Captura a mano los importes oficiales del estado de cuenta de un corte. */
export function capturarEstado(c, previo = null) {
  if (!c) return;
  const hoy = hoyISO();
  const o = obligacionTarjeta(c, store.obtener().movimientos, hoy);
  const v = previo || o.estado || { corte: o.corte, fechaLimite: o.fechaLimite };
  const campo = (id, nombre, etiqueta, ayuda) => `<label for="${id}">${etiqueta}${ayuda ? ` <span class="ayuda">${ayuda}</span>` : ''}</label><input id="${id}" name="${nombre}" inputmode="decimal" value="${v[nombre] ?? ''}" placeholder="Como aparece en tu estado de cuenta">`;
  abrirDialogo(`
    <h2>Estado de cuenta · ${esc(c.nombre)}</h2>
    <p class="chico">Copia los importes tal como vienen en tu estado de cuenta. Solo el pago para no generar intereses es obligatorio. También puedes leerlos del PDF en <a href="#/importar">Importar</a>.</p>
    <form novalidate>
      <div class="rejilla"><div><label for="ec-c">Fecha de corte</label><input id="ec-c" name="corte" type="date" value="${esc(v.corte)}" required></div>
        <div><label for="ec-l">Fecha límite de pago</label><input id="ec-l" name="fechaLimite" type="date" value="${esc(v.fechaLimite)}" required></div></div>
      ${campo('ec-p', 'ppngi', 'Pago para no generar intereses', 'A veces dice «pago sin intereses».')}
      ${campo('ec-m', 'minimo', 'Pago mínimo', 'Opcional.')}
      ${campo('ec-mm', 'minimoMsi', 'Pago mínimo + compras a meses', 'Opcional.')}
      ${campo('ec-s', 'saldoCorte', 'Saldo al corte', 'Opcional.')}
      <p class="chico neg" id="ec-err" role="alert"></p>
      <div class="acciones"><button class="btn">Guardar</button><button type="button" class="btn sec2" data-cerrar>Cancelar</button></div>
    </form>`, {
    onSubmit: (d, form) => {
      const err = form.querySelector('#ec-err');
      const num = (x) => (String(x).trim() === '' ? null : parseMonto(x));
      const datos = { corte: d.corte, fechaLimite: d.fechaLimite, ppngi: num(d.ppngi), minimo: num(d.minimo), minimoMsi: num(d.minimoMsi), saldoCorte: num(d.saldoCorte), fuente: previo?.fuente || 'manual' };
      if (!/^\d{4}-\d{2}-\d{2}$/.test(datos.corte) || !/^\d{4}-\d{2}-\d{2}$/.test(datos.fechaLimite)) { err.textContent = 'Escribe las fechas de corte y límite.'; return false; }
      if (datos.fechaLimite <= datos.corte) { err.textContent = 'La fecha límite debe ser después del corte.'; return false; }
      if (datos.ppngi === null || !(datos.ppngi >= 0)) { err.textContent = 'Escribe el pago para no generar intereses con números (puede ser 0).'; form.ppngi.focus(); return false; }
      for (const k of ['minimo', 'minimoMsi', 'saldoCorte']) if (datos[k] !== null && !(datos[k] >= 0)) { err.textContent = 'Revisa los importes opcionales: solo números o déjalos vacíos.'; form[k].focus(); return false; }
      let ok = false;
      store.cambiar((s) => { ok = !!registrarEstado(s.cuentas.find((x) => x.id === c.id), datos, hoy); });
      if (!ok) { err.textContent = 'No se pudo guardar. Revisa los datos.'; return false; }
      toast('Estado de cuenta guardado.');
    },
  });
}

/** Registra un pago a la tarjeta: cuenta de origen, periodo (obligación) y si ya está confirmado por el banco. */
export function pagarTarjeta(c) {
  if (!c) return;
  const e = store.obtener(), hoy = hoyISO();
  const o = obligacionTarjeta(c, e.movimientos, hoy);
  const origenes = e.cuentas.filter((x) => x.tipo !== 'credito' && !noDisponible(x));
  const def = origenes.find((x) => x.tipo === 'debito') || origenes[0];
  const periodos = [...new Map([[o.corte, o], ...(c.estados || []).map((x) => [x.corte, x])]).keys()].slice(0, 6);
  abrirDialogo(`
    <h2>Pago a ${esc(c.nombre)}</h2>
    <p class="chico">${o.pendiente ? 'El pago para no generar intereses de este corte está pendiente de registrar.' : o.cubierto ? 'El pago para no generar intereses de este corte ya está cubierto.' : `Para no generar intereses te faltan <strong>${mxn(o.falta)}</strong> (fecha límite ${fecha(o.fechaLimite)}).`}</p>
    <form novalidate>
      <label for="pt-m">Monto pagado</label><input id="pt-m" name="monto" class="input-monto" inputmode="decimal" value="${!o.pendiente && o.falta > 0 ? o.falta : ''}" autofocus>
      <label for="pt-o">¿Desde qué cuenta pagaste?</label><select id="pt-o" name="origen">${origenes.map((x) => `<option value="${esc(x.id)}" ${x === def ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('')}<option value="">Otra (no registrada en la app)</option></select>
      <label for="pt-f">Fecha del pago</label><input id="pt-f" name="fecha" type="date" value="${hoy}">
      <label for="pt-p">¿A qué corte corresponde?</label><select id="pt-p" name="obligacion">${periodos.map((k) => `<option value="${k}">Corte del ${fecha(k)}</option>`).join('')}</select>
      <label class="fila" style="gap:.5rem;justify-content:flex-start;margin-top:.75rem"><input type="checkbox" name="confirmado"> Ya aparece en mi banco (confirmado)</label>
      <p class="chico detalle">Un pago registrado es el que tú anotas; confirmado, el que ya ves aplicado en tu banco o estado de cuenta. No cuenta como gasto: solo mueve dinero de tu cuenta a la tarjeta.</p>
      <p class="chico neg" id="pt-err" role="alert"></p>
      <div class="acciones"><button class="btn">Guardar pago</button><button type="button" class="btn sec2" data-cerrar>Cancelar</button></div>
    </form>`, {
    onSubmit: (d, form) => {
      const monto = parseMonto(d.monto), err = form.querySelector('#pt-err');
      if (!(monto > 0) || monto > 1e9) { err.textContent = 'Escribe el monto pagado con números.'; form.monto.focus(); return false; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d.fecha)) { err.textContent = 'Elige la fecha del pago.'; return false; }
      const origen = origenes.some((x) => x.id === d.origen) ? d.origen : null;
      const obligacion = periodos.includes(d.obligacion) ? d.obligacion : o.corte;
      store.cambiar((s) => {
        // Transferencia (liquidación de deuda, no gasto). Sin cuenta de origen registrada, cuentaId queda en null.
        s.movimientos.push({ id: uid(), tipo: 'transferencia', monto, fecha: d.fecha, cuentaId: origen, cuentaDestinoId: c.id, nota: `Pago de tarjeta ${c.nombre}${origen ? '' : ' desde otra cuenta'}`.slice(0, 80), obligacion, ...(d.confirmado ? { confirmado: true } : {}) });
      });
      const n = obligacionTarjeta(store.obtener().cuentas.find((x) => x.id === c.id), store.obtener().movimientos, hoy);
      toast(n.pendiente ? 'Pago guardado. Registra tu estado de cuenta para saber cuánto falta.' : n.cubierto ? 'Pago guardado: PPNGI cubierto.' : `Pago guardado. Te faltan ${mxn(n.falta)} para no generar intereses.`);
    },
  });
}

// ---------------- Alta y edición ----------------
const CLASES ={ tienes: 'Dinero que tienes', debes: 'Dinero que debes' };
const AYUDA_SALDO = {
  tienes: ['¿Cuánto tienes hoy?', 'El saldo que ves hoy en tu banco o app.'],
  debes: ['¿Cuánto debes hoy?', 'La deuda total de tu estado de cuenta o app, incluidas las compras a meses. Escríbela en positivo.'],
};

export function editarCuenta(c = null) {
  const claseIni = c ? (esDeuda(c) ? 'debes' : 'tienes') : 'tienes';
  const monto = c ? (esDeuda(c) ? Math.abs(+c.saldoInicial || 0) : +c.saldoInicial || 0) : '';
  const opcionesTipo = (clase, sel) => Object.entries(TIPOS_CUENTA).filter(([, v]) => v.clase === clase)
    .map(([k, v]) => `<option value="${k}" ${sel === k ? 'selected' : ''}>${esc(v.nombre)}</option>`).join('');
  abrirDialogo(`
    <h2>${c ? 'Editar cuenta' : 'Nueva cuenta'}</h2>
    <form novalidate>
      <fieldset ${c ? 'disabled' : ''}><legend>¿Esta cuenta es dinero que tienes o dinero que debes?</legend>
        <div class="opciones">${Object.entries(CLASES).map(([k, v]) => `<label class="opcion"><input type="radio" name="clase" value="${k}" ${claseIni === k ? 'checked' : ''}><span class="ico" aria-hidden="true">${ICO(k === 'tienes' ? 'savings' : 'credit_card')}</span><strong>${v}</strong></label>`).join('')}</div>
      </fieldset>
      <label for="c-t">Tipo</label>
      <select id="c-t" name="tipo" ${c ? 'disabled' : ''}>${opcionesTipo(claseIni, c?.tipo || 'debito')}</select>
      <label for="c-n">Nombre</label><input id="c-n" name="nombre" value="${esc(c?.nombre || '')}" required maxlength="40" placeholder="Ej. Nómina, Cajita, Tarjeta azul">
      <label for="c-s"><span id="c-s-txt">${AYUDA_SALDO[claseIni][0]}</span><span class="ayuda" id="c-s-ayuda">${AYUDA_SALDO[claseIni][1]}</span></label>
      <input id="c-s" name="saldo" inputmode="decimal" value="${c ? monto : ''}" placeholder="0">
      <div id="c-ah" ${c?.tipo === 'ahorro' ? '' : 'hidden'}>
        <label for="c-sub">¿Qué es?</label><select id="c-sub" name="subtipo">${Object.entries(SUBTIPOS_AHORRO).map(([k, v]) => `<option value="${k}" ${c?.subtipo === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>
        <label for="c-r">Rendimiento anual (%) <span class="ayuda">La tasa que muestra tu app o institución (tasa anual o GAT nominal).</span></label>
        <input id="c-r" name="rendimiento" inputmode="decimal" value="${c?.rendimiento || ''}" placeholder="Ej. 10.5">
        <label for="c-tope">Paga ese rendimiento hasta (opcional) <span class="ayuda">Algunas apps solo pagan la tasa hasta cierto monto. Déjalo vacío si no hay tope.</span></label>
        <input id="c-tope" name="tope" inputmode="decimal" value="${c?.tope || ''}" placeholder="Ej. 25000">
        <fieldset><legend>¿Cuándo puedes sacar tu dinero?</legend>
          <div class="opciones"><label class="opcion"><input type="radio" name="disponibilidad" value="libre" ${c?.disponibilidad !== 'plazo' ? 'checked' : ''}>Cuando quiera</label><label class="opcion"><input type="radio" name="disponibilidad" value="plazo" ${c?.disponibilidad === 'plazo' ? 'checked' : ''}>A plazo fijo</label><label class="opcion"><input type="radio" name="disponibilidad" value="indefinido" ${c?.disponibilidad === 'indefinido' ? 'checked' : ''}>Plazo indefinido</label></div>
        </fieldset>
        <div id="c-caja" ${c?.disponibilidad === 'indefinido' ? '' : 'hidden'}>
          <p class="chico">Para una caja o fondo de ahorro: aportas cada pago y el dinero se libera hasta que lo retiras (por ejemplo, al dejar la empresa). Cuenta en tu patrimonio, pero no como dinero disponible.</p>
          <label for="c-apo">¿Cuánto aportas cada ${esc(nombrePeriodo(store.obtener().config.periodicidad))}? <span class="ayuda">Puedes cambiarlo cuando quieras. Déjalo vacío si no quieres que se registre solo.</span></label>
          <input id="c-apo" name="aportacion" inputmode="decimal" value="${+c?.aportacion || ''}" placeholder="Ej. 500">
          <label for="c-ori">¿De dónde sale? <span class="ayuda">Si es descuento de nómina, tu sueldo ya llega sin ese monto.</span></label>
          <select id="c-ori" name="origenCaja"><option value="nomina" ${c?.descuentoNomina !== false ? 'selected' : ''}>Descuento de mi nómina</option>${store.obtener().cuentas.filter((x) => !esDeuda(x) && x.id !== c?.id && !noDisponible(x)).map((x) => `<option value="${esc(x.id)}" ${c?.descuentoNomina === false && c?.cuentaOrigenId === x.id ? 'selected' : ''}>La paso desde ${esc(x.nombre)}</option>`).join('')}</select>
          <label for="c-emp">La empresa aporta cada pago (opcional) <span class="ayuda">Si tu empresa iguala o suma a tu ahorro.</span></label>
          <input id="c-emp" name="aportacionEmpresa" inputmode="decimal" value="${+c?.aportacionEmpresa || ''}" placeholder="Ej. 500">
        </div>
        <div id="c-vence" ${c?.disponibilidad === 'plazo' ? '' : 'hidden'}><label for="c-v">Fecha de vencimiento</label><input id="c-v" name="vence" type="date" value="${esc(c?.vence || '')}"></div>
        <label class="fila" style="gap:.5rem;margin-top:.75rem;justify-content:flex-start"><input type="checkbox" name="interesAuto" ${c?.interesAuto ? 'checked' : ''}> Sumar el rendimiento estimado a mi saldo cada mes</label>
        <p class="chico">Se registra como ingreso «estimado» al cierre de cada mes. Puedes editarlo o borrarlo si tu app muestra otro monto.</p>
      </div>
      <div id="c-tc" ${c?.tipo === 'credito' ? '' : 'hidden'}>
        <label for="c-corte">Día de corte <span class="ayuda">Viene en tu estado de cuenta.</span></label><input id="c-corte" name="diaCorte" type="number" min="1" max="31" value="${c?.diaCorte || ''}" placeholder="Ej. 5">
        <label for="c-lim">Día límite de pago</label><input id="c-lim" name="diaLimite" type="number" min="1" max="31" value="${+c?.diaLimite || ''}" placeholder="Ej. 25">
        <label for="c-lc">Límite de crédito <span class="ayuda">Opcional</span></label><input id="c-lc" name="limiteCredito" inputmode="decimal" value="${c?.limiteCredito || ''}">
        <label for="c-tasa">Tasa de interés anual (%) <span class="ayuda">Opcional, para calcular intereses. Viene en tu contrato.</span></label><input id="c-tasa" name="tasa" inputmode="decimal" value="${c?.tasa || ''}" placeholder="Ej. 60">
      </div>
      <div class="acciones"><button class="btn">Guardar</button><button type="button" class="btn sec2" data-cerrar>Cancelar</button>${c && store.obtener().cuentas.length > 1 ? '<button type="button" class="btn borrar" data-accion="borrar"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#delete"></use></svg> Borrar cuenta</button>' : ''}</div>
    </form>`, {
    alAbrir: (dlg) => {
      const sel = dlg.querySelector('#c-t');
      const ajustar = () => {
        const clase = c ? claseIni : dlg.querySelector('input[name=clase]:checked')?.value || 'tienes';
        const tipo = c?.tipo || sel.value;
        dlg.querySelector('#c-tc').hidden = tipo !== 'credito';
        dlg.querySelector('#c-ah').hidden = tipo !== 'ahorro';
        dlg.querySelector('#c-s-txt').textContent = AYUDA_SALDO[clase][0];
        dlg.querySelector('#c-s-ayuda').textContent = AYUDA_SALDO[clase][1];
        const disp = dlg.querySelector('input[name=disponibilidad]:checked')?.value;
        dlg.querySelector('#c-vence').hidden = disp !== 'plazo';
        dlg.querySelector('#c-caja').hidden = disp !== 'indefinido';
      };
      dlg.querySelectorAll('input[name=clase]').forEach((r) => r.addEventListener('change', () => {
        sel.innerHTML = opcionesTipo(r.value, r.value === 'debes' ? 'credito' : 'debito');
        ajustar();
      }));
      sel.addEventListener('change', ajustar);
      dlg.querySelectorAll('input[name=disponibilidad]').forEach((r) => r.addEventListener('change', ajustar));
    },
    onSubmit: (d, form) => {
      const tipo = c?.tipo || d.tipo;
      if (!TIPOS_CUENTA[tipo]) return false;
      if (!d.nombre.trim()) return errorCampo(form.nombre, 'Ponle un nombre a la cuenta.');
      const s = d.saldo === '' ? 0 : parseMonto(d.saldo);
      if (Number.isNaN(s)) return errorCampo(form.saldo, 'Escribe solo números, por ejemplo 2500.');
      const deuda = TIPOS_CUENTA[tipo].clase === 'debes';
      const datos = { nombre: d.nombre.trim(), tipo, saldoInicial: deuda ? -Math.abs(s) : s };
      if (tipo === 'credito') {
        if (!(+d.diaCorte >= 1 && +d.diaCorte <= 31)) return errorCampo(form.diaCorte, 'Escribe un día entre 1 y 31.');
        if (!(+d.diaLimite >= 1 && +d.diaLimite <= 31)) return errorCampo(form.diaLimite, 'Escribe un día entre 1 y 31.');
        Object.assign(datos, { diaCorte: +d.diaCorte, diaLimite: +d.diaLimite, limiteCredito: parseMonto(d.limiteCredito) || 0, tasa: parseMonto(d.tasa) || 0 });
      }
      if (tipo === 'ahorro') {
        const r = d.rendimiento === '' ? 0 : parseMonto(d.rendimiento);
        if (!(r >= 0 && r < 100)) return errorCampo(form.rendimiento, 'Escribe un porcentaje entre 0 y 99, por ejemplo 10.5.');
        const tope = d.tope === '' ? 0 : parseMonto(d.tope);
        if (!(tope >= 0)) return errorCampo(form.tope, 'Escribe un monto, por ejemplo 25000, o déjalo vacío.');
        const plazo = d.disponibilidad === 'plazo', indefinido = d.disponibilidad === 'indefinido';
        const apo = d.aportacion === '' || !indefinido ? 0 : parseMonto(d.aportacion), emp = d.aportacionEmpresa === '' || !indefinido ? 0 : parseMonto(d.aportacionEmpresa);
        if (!(apo >= 0 && apo < 1e9)) return errorCampo(form.aportacion, 'Escribe un monto, por ejemplo 500, o déjalo vacío.');
        if (!(emp >= 0 && emp < 1e9)) return errorCampo(form.aportacionEmpresa, 'Escribe un monto, por ejemplo 500, o déjalo vacío.');
        if (plazo && d.vence && !/^\d{4}-\d{2}-\d{2}$/.test(d.vence)) return errorCampo(form.vence, 'Elige una fecha válida.');
        Object.assign(datos, {
          subtipo: SUBTIPOS_AHORRO[d.subtipo] ? d.subtipo : 'otro', rendimiento: r, tope,
          disponibilidad: plazo ? 'plazo' : indefinido ? 'indefinido' : 'libre', vence: plazo && d.vence ? d.vence : null, interesAuto: !!d.interesAuto,
        });
        if (indefinido) {
          Object.assign(datos, { aportacion: apo, aportacionEmpresa: emp, descuentoNomina: d.origenCaja === 'nomina' });
          if (d.origenCaja !== 'nomina') datos.cuentaOrigenId = d.origenCaja;
          // Las aportaciones automáticas empiezan en el siguiente día de pago (no se registran hacia atrás)
          if ((apo || emp) && !c?.ultimaAportacion) datos.ultimaAportacion = periodoDe(store.obtener().config, hoyISO()).inicio;
        } else Object.assign(datos, { aportacion: 0, aportacionEmpresa: 0 });
        // Al activar el registro automático se cuenta desde el mes en curso (no hacia atrás)
        if (datos.interesAuto && !c?.interesAuto) datos.ultimoInteres = mesClave(sumarMeses(hoyISO().slice(0, 7) + '-01', -1));
      }
      store.cambiar((st) => { if (c) Object.assign(st.cuentas.find((x) => x.id === c.id), datos); else st.cuentas.push({ id: uid(), ...datos }); });
      toast(c ? 'Cuenta actualizada.' : 'Cuenta agregada.');
    },
    onAccion: async (a, _el, dlg) => {
      if (a !== 'borrar') return;
      const usados = store.obtener().movimientos.filter((m) => m.cuentaId === c.id || m.cuentaDestinoId === c.id).length;
      if (!(await confirmar(usados ? `Tiene ${usados} movimiento(s). Se conservarán, pero sin cuenta.` : 'Se borrará la cuenta.', { ok: 'Borrar', peligro: true }))) return;
      store.cambiar((st) => { st.cuentas = st.cuentas.filter((x) => x.id !== c.id); });
      dlg.close();
    },
  });
}

/** Retira todo el saldo de una caja de ahorro de plazo indefinido a otra cuenta y detiene sus aportaciones. */
function concluirCaja(c) {
  if (!c) return;
  const st = store.obtener(), saldo = saldoCuenta(c, st.movimientos);
  const destinos = st.cuentas.filter((x) => !esDeuda(x) && x.id !== c.id && !noDisponible(x));
  abrirDialogo(`<h2>Retirar y concluir · ${esc(c.nombre)}</h2>
    <p>Usa esto cuando recibas tu dinero (por ejemplo, al dejar la empresa). Se pasa el saldo a la cuenta que elijas y se detienen las aportaciones automáticas.</p>
    <form novalidate>
      <label for="cc-m">¿Cuánto recibiste? <span class="ayuda">Puede variar del saldo por rendimientos o retenciones.</span></label>
      <input id="cc-m" name="monto" inputmode="decimal" value="${Math.max(0, saldo)}">
      <label for="cc-d">¿A qué cuenta llegó?</label>
      <select id="cc-d" name="destino">${destinos.map((x) => `<option value="${esc(x.id)}">${esc(x.nombre)}</option>`).join('')}</select>
      <div class="acciones"><button class="btn">Retirar y concluir</button><button type="button" class="btn sec2" data-cerrar>Cancelar</button></div>
    </form>`, {
    onSubmit: (d, form) => {
      const m = parseMonto(d.monto);
      if (!(m >= 0)) return errorCampo(form.monto, 'Escribe el monto que recibiste.');
      if (!destinos.some((x) => x.id === d.destino)) return false;
      const hoy = hoyISO();
      store.cambiar((s2) => {
        const t = s2.cuentas.find((x) => x.id === c.id); if (!t) return;
        const sal = saldoCuenta(t, s2.movimientos);
        // Se pasa el saldo (hasta lo recibido); la diferencia es rendimiento (ingreso) o retención (gasto) y la caja queda en 0.
        const base = Math.max(0, sal), pasa = Math.min(m, base), dif = Math.round((m - base) * 100) / 100;
        if (pasa > 0) s2.movimientos.push({ id: uid(), tipo: 'transferencia', monto: pasa, categoria: 'transferencia', cuentaId: t.id, cuentaDestinoId: d.destino, fecha: hoy, nota: `Retiro de ${t.nombre}`.slice(0, 80) });
        if (dif > 0) s2.movimientos.push({ id: uid(), tipo: 'ingreso', monto: dif, categoria: 'otros_ingresos', cuentaId: d.destino, fecha: hoy, nota: `Rendimiento al concluir ${t.nombre}`.slice(0, 80) });
        if (dif < 0) s2.movimientos.push({ id: uid(), tipo: 'gasto', monto: -dif, categoria: 'otros', cuentaId: t.id, fecha: hoy, nota: `Retención o descuento al concluir ${t.nombre}`.slice(0, 80) });
        Object.assign(t, { aportacion: 0, aportacionEmpresa: 0, disponibilidad: 'libre' });
      });
      toast('Listo: el dinero pasó a tu cuenta y la caja quedó concluida.');
    },
  });
}

// ---------------- Compras a meses ----------------
export const PLAZOS = PLAZOS_MSI;

/** Agrega una compra a meses a una tarjeta (dentro de store.cambiar). Si no está incluida, registra el gasto. */
export function agregarCompraMeses(st, cuentaId, compra, hoy) {
  const t = st.cuentas.find((x) => x.id === cuentaId);
  if (!t) return;
  if (!compra.incluida) {
    // Compra nueva: se registra el gasto y, si la tarjeta tiene plan, cada mensualidad se suma al mes en que se paga.
    const m = { id: uid(), tipo: 'gasto', monto: compra.monto, categoria: 'otros', cuentaId, fecha: hoy, nota: `Compra a ${compra.meses} meses: ${compra.nombre}` };
    compra.movimientoId = m.id;
    if (t.plan) { t.plan = sumarCompraAlPlan(t.plan, t, { monto: compra.monto, meses: compra.meses, tasa: compra.tasa, fecha: hoy }, 1); m.sumadoAlPlan = true; }
    st.movimientos.push(m);
  }
  (t.comprasMeses ||= []).push(compra);
}

export function comprasAMeses(c) {
  if (!c) return;
  const hoy = hoyISO();
  const i = infoTarjeta(c, store.obtener().movimientos, hoy);
  const mesCorte = mesClave(i.ultimoCorte);
  const lista = (c.comprasMeses || []).map((x) => ({ x, s: estadoCompraMeses(x, mesCorte) }));
  // Una compra está concluida si ya se cobraron todas sus mensualidades o si la tarjeta ya no debe nada.
  const saldada = !(i.deudaActual > 0.005);
  const activas = saldada ? [] : lista.filter((o) => o.s.restantes > 0);
  const terminadas = lista.filter((o) => !activas.includes(o));
  const mensualTotal = activas.reduce((a, o) => a + o.s.mensualidad, 0);
  const item = ({ x, s }) => `<li><div class="crece col"><strong>${esc(x.nombre || 'Compra')}</strong>
      <span class="chico">${mxn(s.mensualidad)} al mes · ${s.restantes > 0 && !saldada ? `van ${s.cobradas} de ${s.meses} · faltan ${mxn(s.pendienteDespues)}` : 'concluida'}${+x.tasa ? ` · con intereses (${pct(x.tasa, 1)})` : ' · sin intereses'}</span></div>
      <button type="button" class="icono-btn" data-accion="editar" data-id="${esc(x.id)}" aria-label="Editar ${esc(x.nombre || 'compra')}">${ICO('edit')}</button>
      <button type="button" class="icono-btn quitar" data-accion="quitar" data-id="${esc(x.id)}" aria-label="Quitar ${esc(x.nombre || 'compra')}">${ICO('delete')}</button></li>`;
  abrirDialogo(`
    <h2>Compras a meses · ${esc(c.nombre)}</h2>
    <p class="chico">Registra cada compra a meses de esta tarjeta, nueva o ya iniciada. La app suma la mensualidad de todas en cada corte y no las pide completas en el pago para no generar intereses.</p>
    ${activas.length ? `<p>Pagas <strong>${mxn(mensualTotal)} al mes</strong> por ${activas.length} compra(s); faltan <strong>${mxn(i.diferido)}</strong> por cobrar después de este corte.</p>
      <ul class="lista">${activas.map(item).join('')}</ul>` : `<p class="chico">${saldada && lista.length ? `${ICO('check_circle')} Esta tarjeta no tiene deuda: sus compras a meses quedan como concluidas.` : 'No tienes compras a meses activas.'}</p>`}
    ${terminadas.length ? `<details><summary>Concluidas (${terminadas.length})</summary><ul class="lista">${terminadas.map(item).join('')}</ul></details>` : ''}
    <details id="m-caja" ${activas.length ? '' : 'open'} style="margin-top:1rem"><summary><strong id="m-titulo">+ Agregar compra a meses</strong></summary>
    <form novalidate>
      <input type="hidden" name="id" value="">
      <label for="m-n">¿Qué compraste?</label><input id="m-n" name="nombre" maxlength="40" placeholder="Ej. Refrigerador" required>
      <label for="m-m">Monto total de la compra</label><input id="m-m" name="monto" inputmode="decimal" placeholder="Ej. 12000" required>
      <label for="m-p">Plazo</label><select id="m-p" name="meses">${PLAZOS.map((n) => `<option value="${n}" ${n === 12 ? 'selected' : ''}>${n} meses</option>`).join('')}</select>
      <label for="m-t">Tasa de interés anual (%) <span class="ayuda">Escribe 0 si es «meses sin intereses».</span></label><input id="m-t" name="tasa" inputmode="decimal" value="0">
      <label for="m-y">¿Cuántas mensualidades ya te cobraron? <span class="ayuda">Viene en tu estado de cuenta, por ejemplo «4 de 12». Si es nueva, deja 0.</span></label>
      <input id="m-y" name="pagadas" type="number" min="0" max="47" value="0">
      <fieldset id="m-incluida"><legend>¿Ya está incluida en lo que debes de esta tarjeta?</legend>
        <div class="opciones"><label class="opcion"><input type="radio" name="incluida" value="si" checked>Sí, ya la cuenta</label><label class="opcion"><input type="radio" name="incluida" value="no">No, regístrala como gasto hoy</label></div>
      </fieldset>
      <p class="chico detalle" id="m-incluida-ayuda">Si escribiste el total de tu estado de cuenta al crear la tarjeta, normalmente ya la incluye. Si es una compra nueva que aún no registras, elige «No» para que se sume a tu deuda una sola vez.</p>
      <div class="acciones"><button class="btn" id="m-guardar">Guardar compra</button><button type="button" class="btn sec2" id="m-nueva" data-accion="nueva" hidden>Cancelar edición</button></div>
    </form></details>
    <div class="acciones"><button type="button" class="btn sec2" data-cerrar>Cerrar</button></div>`, {
    onSubmit: (d, form) => {
      const monto = parseMonto(d.monto), meses = +d.meses, tasa = d.tasa === '' ? 0 : parseMonto(d.tasa), pagadas = d.pagadas === '' ? 0 : +d.pagadas;
      if (!d.nombre.trim()) return errorCampo(form.nombre, 'Escribe qué compraste.');
      if (!(monto > 0)) return errorCampo(form.monto, 'Escribe el monto, por ejemplo 12000.');
      if (!(PLAZOS.includes(meses) || (d.id && Number.isInteger(meses) && meses >= 1 && meses <= 120))) return false;
      if (!(tasa >= 0 && tasa < 200)) return errorCampo(form.tasa, 'Escribe la tasa anual o 0.');
      if (!(Number.isInteger(pagadas) && pagadas >= 0 && pagadas < meses)) return errorCampo(form.pagadas, `Escribe un número entre 0 y ${meses - 1}.`);
      if (d.id) {
        store.cambiar((st) => editarCompraMeses(st, c.id, d.id, { nombre: d.nombre.trim(), monto, meses, tasa, pagadas }));
        toast('Compra a meses actualizada. El plan se recalculó.');
      } else {
        const compra = { id: uid(), nombre: d.nombre.trim(), monto, meses, tasa, pagadas, mesInicio: mesClave(i.proximoCorte), fecha: hoy, incluida: d.incluida !== 'no' };
        store.cambiar((st) => agregarCompraMeses(st, c.id, compra, hoy));
        toast('Compra a meses agregada.');
      }
      setTimeout(() => comprasAMeses(store.obtener().cuentas.find((x) => x.id === c.id)), 0);
    },
    onAccion: async (a, el, dlg) => {
      if (a === 'editar') {
        // Llena el mismo formulario con la compra; guardar la actualiza en lugar de agregar otra.
        const x = (c.comprasMeses || []).find((y) => y.id === el.dataset.id); if (!x) return;
        const form = dlg.querySelector('#m-caja form'), caja = dlg.querySelector('#m-caja');
        form.id.value = x.id; form.nombre.value = x.nombre || ''; form.monto.value = x.monto; form.meses.value = String(x.meses);
        if (form.meses.value !== String(x.meses)) form.meses.insertAdjacentHTML('beforeend', `<option value="${+x.meses}" selected>${+x.meses} meses</option>`);
        form.tasa.value = +x.tasa || 0; form.pagadas.value = +x.pagadas || 0;
        dlg.querySelector('#m-titulo').textContent = `Editar: ${x.nombre || 'compra'}`;
        dlg.querySelector('#m-guardar').textContent = 'Guardar cambios';
        dlg.querySelector('#m-incluida').hidden = dlg.querySelector('#m-incluida-ayuda').hidden = true;
        dlg.querySelector('#m-nueva').hidden = false;
        caja.open = true; caja.scrollIntoView({ block: 'nearest' }); form.nombre.focus();
        return;
      }
      if (a === 'nueva') { dlg.close(); comprasAMeses(store.obtener().cuentas.find((x) => x.id === c.id)); return; }
      if (a !== 'quitar') return;
      if (!(await confirmar('Se quitará esta compra a meses. Tu deuda total no cambia.', { ok: 'Quitar', peligro: true }))) return;
      store.cambiar((st) => { const t = st.cuentas.find((x) => x.id === c.id); t.comprasMeses = (t.comprasMeses || []).filter((x) => x.id !== el.dataset.id); });
      dlg.close();
      comprasAMeses(store.obtener().cuentas.find((x) => x.id === c.id));
    },
  });
}

// ---------------- Repartir la deuda ----------------
const MODOS = {
  iguales: { nombre: 'Pagos iguales', ayuda: 'El mismo monto cada mes durante los meses que elijas.' },
  mensualidades: { nombre: 'Mis mensualidades + el resto en partes', ayuda: 'Cada mes pagas lo que toca de tus compras a meses más una parte fija de lo demás.' },
  intereses: { nombre: 'Primero lo que cobra intereses', ayuda: 'Pagas un monto fijo; primero se liquida lo que genera intereses y después las compras a meses.' },
  manual: { nombre: 'Yo decido cada mes', ayuda: 'Escribes cuánto pagarás cada mes. Al cambiar un mes, los meses siguientes se ajustan solos para cubrir tu deuda exacta; los anteriores no cambian.' },
};

export function repartirDeuda(c) {
  if (!c) return;
  const e = store.obtener(), hoy = hoyISO();
  const i = infoTarjeta(c, e.movimientos, hoy);
  const obl = mensualidadesFuturas(c.comprasMeses, mesClave(i.ultimoCorte));
  const diferido = obl.reduce((a, x) => a + x, 0);
  const revolvente = Math.max(0, Math.round((i.deudaActual - diferido) * 100) / 100);
  const desdeSugerido = mesClave(i.fechaLimite >= hoy ? i.fechaLimite : sumarMeses(i.fechaLimite, 1));
  let desde = c.plan?.desde || desdeSugerido;
  // Meses que se pueden elegir como inicio: desde el plan guardado (o el próximo pago) hasta un año después
  const primerMes = mesesEntre(desde, desdeSugerido) > 0 ? desde : desdeSugerido;
  // Los pagos se guardan por el mes en que se pagan, pero se muestran con el mes de su periodo (corte).
  const etiquetaMes = (mesPago) => etiquetaPeriodo(c, mesPago);
  const opcionesMes = (inicio, n, sel) => Array.from({ length: n }, (_, k) => sumaMes(inicio, k)).map((m) => `<option value="${m}" ${m === sel ? 'selected' : ''}>${esc(etiquetaMes(m))}</option>`).join('');
  const conTasa = +c.tasa > 0;
  const plan0 = c.plan;
  let pagos = plan0?.pagos?.slice() || [];
  let tasaPlan = () => 0; // se reemplaza al abrir: tasa con la que se calculó el plan (para ajustarlo después)
  abrirDialogo(`
    <h2>${plan0 ? 'Mi plan' : 'Repartir mi deuda'} · ${esc(c.nombre)}</h2>
    <p>Debes <strong>${mxn(i.deudaActual)}</strong>${diferido ? `: ${mxn(revolvente)} que generan intereses si no los pagas y ${mxn(diferido)} de compras a meses` : ''}.</p>
    ${i.deudaActual <= 0 ? '<p class="aviso info">Esta tarjeta no tiene deuda que repartir.</p>' : ''}
    ${plan0 ? `<details class="tarjeta" id="pl-compra" style="margin:.75rem 0"><summary><strong>+ Agregar una compra a esta tarjeta</strong></summary>
      <p class="chico">El plan se ajusta solo: la compra se suma al mes en que la pagas y los meses anteriores no cambian.</p>
      <fieldset><legend>¿Qué tipo de compra es?</legend>
        <div class="opciones">
          <label class="opcion"><input type="radio" name="pc-tipo" value="contado" checked>Nueva, de contado</label>
          <label class="opcion"><input type="radio" name="pc-tipo" value="meses">Nueva, a meses sin intereses</label>
          <label class="opcion"><input type="radio" name="pc-tipo" value="incluida">A meses, ya viene en mi estado de cuenta</label>
        </div>
      </fieldset>
      <label for="pc-n">¿Qué compraste?</label><input id="pc-n" maxlength="40" placeholder="Ej. Súper, Celular">
      <div id="pc-nueva">
        <label for="pc-m">Monto</label><input id="pc-m" inputmode="decimal" placeholder="Ej. 50">
        <label for="pc-f">Fecha de la compra</label><input id="pc-f" type="date" value="${hoy}">
        <div id="pc-plazo" hidden><label for="pc-p">Plazo</label><select id="pc-p">${PLAZOS.map((n) => `<option value="${n}" ${n === 6 ? 'selected' : ''}>${n} meses</option>`).join('')}</select></div>
      </div>
      <div id="pc-incl" hidden>
        <label for="pc-mens">Mensualidad <span class="ayuda">La que aparece en tu estado de cuenta, por ejemplo 750.</span></label><input id="pc-mens" inputmode="decimal" placeholder="Ej. 750">
        <label for="pc-r">¿Cuántas mensualidades faltan después de este corte?</label><input id="pc-r" type="number" min="1" max="120" placeholder="Ej. 5">
        <p class="chico">Ya está dentro de lo que debes: no se suma otra vez, solo se aparta para que cada mes cubra su mensualidad.</p>
      </div>
      <p class="chico neg" id="pc-err" role="alert"></p>
      <div class="acciones"><button type="button" class="btn" data-accion="agregar-compra">Agregar compra</button></div>
    </details>` : ''}
    <form novalidate>
      <fieldset><legend>¿Cómo quieres repartirla?</legend>
        <div class="opciones">${Object.entries(MODOS).filter(([k]) => k !== 'mensualidades' || diferido > 0).map(([k, v]) => `<label class="opcion"><input type="radio" name="modo" value="${k}" ${(plan0?.modo || 'iguales') === k ? 'checked' : ''}><strong>${v.nombre}</strong></label>`).join('')}</div>
        <p class="chico" id="pl-ayuda" aria-live="polite"></p>
      </fieldset>
      <div id="pl-n"><label for="pl-meses">¿En cuántos meses?</label><input id="pl-meses" name="meses" type="number" min="1" max="120" value="${plan0?.pagos?.length || Math.max(6, obl.length - 1)}"></div>
      <div id="pl-m" hidden><label for="pl-monto">¿Cuánto puedes pagar al mes?</label><input id="pl-monto" name="monto" inputmode="decimal" value="${plan0?.monto || ''}" placeholder="Ej. 3000"></div>
      ${conTasa ? `<label class="fila" style="gap:.5rem;margin-top:.75rem;justify-content:flex-start"><input type="checkbox" name="intereses" id="pl-int" checked> Considerar intereses (${pct(c.tasa, 1)} anual + IVA)</label>`
        : '<p class="chico">Tu tarjeta no tiene tasa registrada, así que el plan no incluye intereses. Edita la tarjeta para agregarla.</p>'}
      <div id="pl-filas" hidden>
        <div class="rejilla pl-rango"><div><label for="pl-desde">Desde</label><select id="pl-desde" name="desde">${opcionesMes(primerMes, 13, desde)}</select></div>
          <div><label for="pl-hasta">Hasta</label><select id="pl-hasta" name="hasta"></select></div></div>
        <p class="chico" id="pl-rango-txt" aria-live="polite"></p>
        <p class="chico">${ICO('drag_indicator')} Arrastra un pago desde su agarradera para pasarlo a otro mes (o usa las flechas ↑ ↓ con la agarradera seleccionada).</p>
      </div>
      <div style="overflow-x:auto;margin-top:.75rem"><table class="tabla" id="pl-tabla"></table></div>
      <div class="pl-orden" id="pl-orden" hidden><span class="chico">Acomodar:</span><button type="button" class="btn sec2 chico2" data-accion="ordenar-mayor">Mayores primero</button><button type="button" class="btn sec2 chico2" data-accion="ordenar-menor">Menores primero</button></div>
      <p class="sr" id="pl-anuncio" aria-live="assertive"></p>
      <p id="pl-res" class="aviso info" aria-live="polite"></p>
      <div class="acciones"><button class="btn" id="pl-guardar">Guardar plan</button><button type="button" class="btn sec2" data-cerrar>Cancelar</button>${plan0 ? '<button type="button" class="btn borrar" data-accion="quitar-plan"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#delete"></use></svg> Quitar plan</button>' : ''}</div>
    </form>`, {
    alAbrir: (dlg) => {
      const pc = () => dlg.querySelector('input[name=pc-tipo]:checked')?.value;
      dlg.querySelectorAll('input[name=pc-tipo]').forEach((r) => r.addEventListener('change', () => {
        dlg.querySelector('#pc-nueva').hidden = pc() === 'incluida'; dlg.querySelector('#pc-incl').hidden = pc() !== 'incluida'; dlg.querySelector('#pc-plazo').hidden = pc() !== 'meses';
      }));
      const f = dlg.querySelector('form');
      const tabla = dlg.querySelector('#pl-tabla'), res = dlg.querySelector('#pl-res'), guardar = dlg.querySelector('#pl-guardar');
      const modo = () => f.querySelector('input[name=modo]:checked')?.value || 'iguales';
      const tasa = () => (conTasa && dlg.querySelector('#pl-int')?.checked ? +c.tasa : 0);
      tasaPlan = tasa;
      // Desglose por mes: mensualidades de cada compra a meses y compras nuevas de contado que se sumaron al plan
      const des = desgloseDelPlan(store.obtener().cuentas.find((x) => x.id === c.id) || c, store.obtener().movimientos);
      const hayMeses = diferido > 0 || Object.values(des).some((d) => d.totalMeses), hayCompras = Object.values(des).some((d) => d.totalCompras);
      const detalleMes = (d) => (d ? [...d.mensualidades.map((x) => `${esc(x.nombre)} ${mxn(x.monto)}`), ...d.compras.map((x) => `${esc(x.nombre)} ${mxn(x.monto)}`)].join(' · ') : '');
      const pintarTabla = (filas, editable) => {
        tabla.innerHTML = `<thead><tr>${editable ? '<th><span class="sr">Mover</span></th>' : ''}<th>Mes</th><th class="n">Pago</th>${hayMeses ? '<th class="n col-msi">De compras a meses</th>' : ''}${hayCompras ? '<th class="n col-msi">Compras nuevas</th>' : ''}<th class="n">Te queda</th></tr></thead><tbody>${pagos.map((p, k) => {
          const fl = filas[k] || {};
          const mes = sumaMes(desde, k);
          const d = des[mes];
          const aMeses = d ? d.totalMeses : fl.mensualidades || 0, nuevas = d?.totalCompras || 0;
          const pagado = mesesEntre(mesClave(hoy), mes) < 0 ? pagadoEnPeriodo(c, e.movimientos, mes) : null;
          return `<tr data-fila="${k}">${editable ? `<td class="pl-asa-td"><button type="button" class="icono-btn pl-asa" data-asa="${k}" aria-label="Mover el pago de ${esc(etiquetaMes(mes))}. Flechas arriba y abajo para moverlo.">${ICO('drag_indicator')}</button></td>` : ''}<td>${esc(etiquetaMes(mes))}${mesDelPeriodo(c, mes) !== mes ? `<br><span class="chico">se paga el ${esc(fechaCorta(ventanaPago(c, mes).limite))}</span>` : ''}${(aMeses || nuevas) && !(d && (d.mensualidades.length || d.compras.length)) ? `<br><span class="chico solo-angosto">${[aMeses ? `A meses ${mxn(aMeses)}` : '', nuevas ? `nuevas ${mxn(nuevas)}` : ''].filter(Boolean).join(' · ')}</span>` : ''}${d && (d.mensualidades.length || d.compras.length) ? `<br><span class="chico detalle">${detalleMes(d)}</span>` : ''}${pagado !== null ? `<br><span class="chico ${pagado + 0.005 >= p ? 'pos' : 'neg'}">${pagado + 0.005 >= p ? 'Pagado' : `Pagaste ${mxn(pagado)}`}</span>` : ''}</td>
            <td class="n">${editable ? `<input name="p${k}" inputmode="decimal" value="${Number.isFinite(p) ? p : ''}" aria-label="Pago de ${esc(etiquetaMes(mes))}" style="width:7rem;max-width:100%;text-align:right">` : mxn(p)}</td>
            ${hayMeses ? `<td class="n col-msi">${mxn(aMeses)}</td>` : ''}${hayCompras ? `<td class="n col-msi">${mxn(nuevas)}</td>` : ''}<td class="n">${mxn((fl.saldoConIntereses || 0) + (fl.diferido || 0))}</td></tr>`;
        }).join('')}</tbody>`;
      };
      const revisar = () => {
        const validos = pagos.length > 0 && pagos.every((p) => Number.isFinite(p) && p >= 0);
        const r = revisarPlanManual({ revolvente, tasa: tasa(), obligatorias: obl, pagos: pagos.map((p) => (Number.isFinite(p) ? p : 0)) });
        const extra = r.intereses ? ` Incluye ${mxn(r.intereses)} de intereses.` : '';
        let ok = false;
        if (!validos) { res.className = 'aviso rojo'; res.textContent = 'Algún mes tiene un monto no válido: escribe solo números.'; }
        else if (r.ok) { ok = true; res.className = 'aviso verde'; res.textContent = `Cuadra: pagas ${mxn(r.suma)} en ${pagos.length} mes(es) y terminas tu deuda.${extra}`; }
        else if (r.falta > 0.5) { res.className = 'aviso amarillo'; res.textContent = `Te faltan ${mxn(r.falta)}: tus pagos suman ${mxn(r.suma)} y se necesitan ${mxn(r.necesario)}.${extra} Sube algún pago o agrega meses.`; }
        else { res.className = 'aviso amarillo'; res.textContent = `Te sobran ${mxn(r.sobra)}: tus pagos suman ${mxn(r.suma)} y basta con ${mxn(r.necesario)}. Baja algún pago o quita meses.`; }
        if (validos && r.mesesBajos.length) res.textContent += ` En el mes ${r.mesesBajos.join(', ')} el pago no alcanza las mensualidades de tus compras a meses: lo que falte generaría intereses.`;
        guardar.disabled = !ok;
        return r;
      };
      const calcular = () => {
        const m = modo();
        dlg.querySelector('#pl-ayuda').textContent = MODOS[m].ayuda;
        dlg.querySelector('#pl-n').hidden = !(m === 'iguales' || m === 'mensualidades');
        dlg.querySelector('#pl-m').hidden = m !== 'intereses';
        dlg.querySelector('#pl-filas').hidden = m !== 'manual';
        dlg.querySelector('#pl-orden').hidden = m !== 'manual';
        if (m === 'manual') {
          if (!pagos.length) pagos = planAutomatico({ revolvente, tasa: tasa(), obligatorias: obl, modo: 'iguales', meses: Math.max(6, obl.length - 1) }).pagos || [];
          if (!pagos.length) pagos = [0]; // sin plan sugerido: empieza con un mes y el usuario elige el rango
          pintarTabla(revisar().filas, true); pintarHasta(); return;
        }
        desde = c.plan?.desde || desdeSugerido; // los modos automáticos empiezan en el próximo pago
        const p = planAutomatico({ revolvente, tasa: tasa(), obligatorias: obl, modo: m, meses: +f.meses.value || 1, montoMensual: parseMonto(f.monto.value) || 0 });
        if (p.error) { pagos = []; guardar.disabled = true; tabla.innerHTML = ''; res.className = 'aviso amarillo'; res.textContent = p.error; return; }
        pagos = p.pagos;
        pintarTabla(revisar().filas, false);
      };
      f.addEventListener('change', (ev) => { if (/^p\d+$/.test(ev.target.name || '') || ev.target.name === 'desde' || ev.target.name === 'hasta') return; calcular(); });
      f.addEventListener('input', (ev) => {
        const n = ev.target.name || '';
        if (/^p\d+$/.test(n)) {
          const k = +n.slice(1);
          pagos[k] = ev.target.value.trim() === '' ? 0 : parseMonto(ev.target.value);
          // Los meses siguientes se rellenan para cubrir la deuda; los anteriores y este se quedan como están.
          const lleno = rellenarPlan({ revolvente, tasa: tasa(), obligatorias: obl, pagos, desde: k });
          for (let j = k + 1; j < pagos.length; j++) {
            pagos[j] = lleno[j];
            const inp = tabla.querySelector(`input[name="p${j}"]`); if (inp) inp.value = lleno[j];
          }
          const r = revisar(); // solo actualiza valores y la columna «Te queda» para no perder el foco
          tabla.querySelectorAll('tbody tr').forEach((tr, j) => { const fl = r.filas[j]; if (fl) tr.lastElementChild.textContent = mxn(fl.saldoConIntereses + fl.diferido); });
        } else if (n === 'meses' || n === 'monto') calcular();
      });
      const selHasta = dlg.querySelector('#pl-hasta'), selDesde = dlg.querySelector('#pl-desde');
      const pintarHasta = () => {
        const fin = sumaMes(desde, Math.max(0, pagos.length - 1));
        selHasta.innerHTML = opcionesMes(desde, 120, fin);
        dlg.querySelector('#pl-rango-txt').textContent = `${pagos.length} mes(es): de ${etiquetaMes(desde)} a ${etiquetaMes(fin)}.`;
      };
      const repintar = () => { pintarTabla(revisar().filas, true); pintarHasta(); };
      /** Cambia el rango conservando el monto de cada mes que sigue dentro; los meses nuevos empiezan en 0. */
      const cambiarRango = (nuevoDesde, nuevoHasta) => {
        const n = Math.min(120, Math.max(1, mesesEntre(nuevoDesde, nuevoHasta) + 1));
        const corrimiento = mesesEntre(desde, nuevoDesde);
        const conservados = Math.max(0, Math.min(n, pagos.length - corrimiento));
        pagos = Array.from({ length: n }, (_, k) => { const v = pagos[k + corrimiento]; return Number.isFinite(v) ? v : 0; });
        // Meses nuevos al final: se llenan solos con lo que falte de la deuda.
        if (n > conservados) pagos = rellenarPlan({ revolvente, tasa: tasa(), obligatorias: obl, pagos, desde: conservados - 1 });
        desde = nuevoDesde;
        repintar();
      };
      selDesde.addEventListener('change', () => {
        const fin = sumaMes(desde, pagos.length - 1);
        cambiarRango(selDesde.value, mesesEntre(selDesde.value, fin) >= 0 ? fin : selDesde.value);
      });
      selHasta.addEventListener('change', () => cambiarRango(desde, selHasta.value));
      const anunciar = (t) => { dlg.querySelector('#pl-anuncio').textContent = t; };
      /** Mueve el pago de la fila «de» a la fila «a»; los de en medio se recorren un mes. */
      const mover = (de, a) => {
        if (de === a || a < 0 || a >= pagos.length) return;
        const [v] = pagos.splice(de, 1); pagos.splice(a, 0, v);
        repintar();
        tabla.querySelector(`[data-asa="${a}"]`)?.focus();
        anunciar(`Pago de ${mxn(v)} movido a ${etiquetaMes(sumaMes(desde, a))}.`);
      };
      dlg._ajustar = (accion) => {
        if (accion === 'ordenar-mayor') pagos.sort((x, y) => y - x);
        if (accion === 'ordenar-menor') pagos.sort((x, y) => x - y);
        repintar();
      };
      // Teclado: flechas sobre la agarradera
      tabla.addEventListener('keydown', (ev) => {
        const h = ev.target.closest('[data-asa]'); if (!h) return;
        const k = +h.dataset.asa;
        if (ev.key === 'ArrowUp') { ev.preventDefault(); mover(k, k - 1); }
        if (ev.key === 'ArrowDown') { ev.preventDefault(); mover(k, k + 1); }
      });
      // Arrastrar con dedo o ratón (Pointer Events: funciona en celular, a diferencia del arrastre nativo de HTML)
      let arr = null;
      const filaBajo = (x, y) => document.elementFromPoint(x, y)?.closest('#pl-tabla tr[data-fila]');
      tabla.addEventListener('pointerdown', (ev) => {
        const h = ev.target.closest('[data-asa]'); if (!h || ev.button > 0) return;
        ev.preventDefault();
        try { h.setPointerCapture(ev.pointerId); } catch { /* puntero ya liberado */ }
        const tr = h.closest('tr');
        arr = { de: +h.dataset.asa, a: +h.dataset.asa, tr, id: ev.pointerId, caja: dlg.querySelector('.contenido') };
        tr.classList.add('pl-arrastrando');
      });
      tabla.addEventListener('pointermove', (ev) => {
        if (!arr || ev.pointerId !== arr.id) return;
        // Desplaza el diálogo si el dedo llega al borde
        const r = arr.caja.getBoundingClientRect();
        if (ev.clientY < r.top + 48) arr.caja.scrollTop -= 12; else if (ev.clientY > r.bottom - 48) arr.caja.scrollTop += 12;
        const destino = filaBajo(ev.clientX, ev.clientY);
        tabla.querySelectorAll('.pl-destino-arriba, .pl-destino-abajo').forEach((x) => x.classList.remove('pl-destino-arriba', 'pl-destino-abajo'));
        if (!destino) return;
        arr.a = +destino.dataset.fila;
        if (arr.a !== arr.de) destino.classList.add(arr.a < arr.de ? 'pl-destino-arriba' : 'pl-destino-abajo');
      });
      const soltar = (ev) => {
        if (!arr || ev.pointerId !== arr.id) return;
        const { de, a, tr } = arr; arr = null;
        tr.classList.remove('pl-arrastrando');
        tabla.querySelectorAll('.pl-destino-arriba, .pl-destino-abajo').forEach((x) => x.classList.remove('pl-destino-arriba', 'pl-destino-abajo'));
        if (ev.type === 'pointerup') mover(de, a);
      };
      tabla.addEventListener('pointerup', soltar);
      tabla.addEventListener('pointercancel', soltar);
      calcular();
    },
    onSubmit: (d, _form, dlg) => {
      if (dlg.querySelector('#pl-guardar').disabled || !pagos.length) return false;
      const plan = { desde, pagos: pagos.map((p) => Math.round(p * 100) / 100), modo: MODOS[d.modo] ? d.modo : 'iguales', creado: hoy, total: i.deudaActual, tasa: tasaPlan(), ...(d.modo === 'intereses' ? { monto: parseMonto(d.monto) || 0 } : {}) };
      store.cambiar((st) => { st.cuentas.find((x) => x.id === c.id).plan = plan; });
      toast(`Plan guardado: ${plan.pagos.length} pago(s). Te lo recordaremos cada mes.`);
    },
    onAccion: async (a, _el, dlg) => {
      if (a === 'ordenar-mayor' || a === 'ordenar-menor') { dlg._ajustar(a); return; }
      if (a === 'agregar-compra') {
        const v = (id) => dlg.querySelector(id).value, err = dlg.querySelector('#pc-err');
        const tipo = dlg.querySelector('input[name=pc-tipo]:checked')?.value;
        const compra = { tipo, nombre: v('#pc-n').trim(), monto: parseMonto(v('#pc-m')), fecha: v('#pc-f'), meses: +v('#pc-p'), mensualidad: parseMonto(v('#pc-mens')), restantes: +v('#pc-r') };
        if (!compra.nombre) { err.textContent = 'Escribe qué compraste.'; dlg.querySelector('#pc-n').focus(); return; }
        if (tipo === 'incluida' && !(compra.mensualidad > 0)) { err.textContent = 'Escribe la mensualidad, por ejemplo 750.'; return; }
        if (tipo === 'incluida' && !(Number.isInteger(compra.restantes) && compra.restantes >= 1 && compra.restantes <= 120)) { err.textContent = 'Escribe cuántas mensualidades faltan (1 a 120).'; return; }
        if (tipo !== 'incluida' && !(compra.monto > 0)) { err.textContent = 'Escribe el monto, por ejemplo 50.'; return; }
        if (tipo !== 'incluida' && !/^\d{4}-\d{2}-\d{2}$/.test(compra.fecha)) { err.textContent = 'Elige la fecha de la compra.'; return; }
        let r = null;
        store.cambiar((st) => { r = agregarCompraEnPlan(st, c.id, compra, hoyISO()); });
        if (!r) { err.textContent = 'No se pudo agregar. Revisa los datos.'; return; }
        dlg.close();
        toast(tipo === 'incluida' ? `Compra a meses agregada: ${mxn(r.suma)} al mes desde ${etiquetaPeriodo(c, r.mes)}. Tu deuda no cambia.` : `Se sumaron ${mxn(r.suma)} al pago de ${etiquetaPeriodo(c, r.mes)}${tipo === 'meses' ? ' y a los meses siguientes' : ''}.`);
        repartirDeuda(store.obtener().cuentas.find((x) => x.id === c.id));
        return;
      }
      if (a !== 'quitar-plan') return;
      if (!(await confirmar('Se quitará tu plan de pagos. Tu deuda y tus movimientos no cambian.', { ok: 'Quitar', peligro: true }))) return;
      store.cambiar((st) => { delete st.cuentas.find((x) => x.id === c.id).plan; });
      dlg.close();
    },
  });
}
