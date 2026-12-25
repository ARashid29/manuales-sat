// Varias cuentas: efectivo, débito y tarjetas de crédito (corte, límite y pago para no generar intereses).
import * as store from '../store.js';
import { mxn, esc, fecha, hoyISO, parseMonto, uid } from '../format.js';
import { abrirDialogo, toast, confirmar, errorCampo } from '../ui.js';
import { TIPOS_CUENTA, saldoCuenta, infoTarjeta } from '../finanzas.js';
import { abrirRegistro } from './movimientos.js';

function tarjetaCuenta(e, c) {
  const saldo = saldoCuenta(c, e.movimientos);
  const t = TIPOS_CUENTA[c.tipo];
  if (c.tipo !== 'credito') {
    return `<li><span aria-hidden="true" style="font-size:1.5rem">${t.ico}</span>
      <div class="crece col"><strong>${esc(c.nombre)}</strong><span class="chico">${esc(t.nombre)}</span></div>
      <span class="monto ${saldo < 0 ? 'neg' : ''}">${mxn(saldo)}</span>
      <button class="icono-btn" type="button" data-editar="${esc(c.id)}" aria-label="Editar ${esc(c.nombre)}"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#edit"></use></svg></button></li>`;
  }
  const i = infoTarjeta(c, e.movimientos, hoyISO());
  return `<li style="flex-wrap:wrap"><span aria-hidden="true" style="font-size:1.5rem">${t.ico}</span>
    <div class="crece col"><strong>${esc(c.nombre)}</strong><span class="chico">Debes ${mxn(i.deudaActual)}${i.disponible !== null ? ` · disponible ${mxn(i.disponible)}` : ''}</span></div>
    <button class="icono-btn" type="button" data-editar="${esc(c.id)}" aria-label="Editar ${esc(c.nombre)}"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#edit"></use></svg></button>
    <div style="flex-basis:100%" class="aviso ${i.pagoNoIntereses > 0 && i.diasParaLimite <= 5 ? 'amarillo' : 'info'}">
      <div><strong>Pago para no generar intereses: ${mxn(i.pagoNoIntereses)}</strong></div>
      <div class="chico">Fecha límite: ${fecha(i.fechaLimite)} (${i.diasParaLimite >= 0 ? `faltan ${i.diasParaLimite} días` : 'ya pasó'}) · Último corte: ${fecha(i.ultimoCorte)} · Próximo corte: ${fecha(i.proximoCorte)}</div>
      <div class="chico">Las compras después del corte se pagan hasta el siguiente periodo.</div>
      <button type="button" class="btn chico2" style="margin-top:.5rem" data-pagar="${esc(c.id)}" data-monto="${i.pagoNoIntereses}">Registrar pago</button>
    </div></li>`;
}

export default {
  titulo: 'Mis cuentas',
  render(e) {
    const total = e.cuentas.filter((c) => c.tipo !== 'credito').reduce((a, c) => a + saldoCuenta(c, e.movimientos), 0);
    const deuda = e.cuentas.filter((c) => c.tipo === 'credito').reduce((a, c) => a + Math.max(0, -saldoCuenta(c, e.movimientos)), 0);
    return `<h1>Mis cuentas</h1>
      <div class="tarjeta rejilla">
        <div><span class="sec">Dinero disponible</span><div class="grande">${mxn(total)}</div></div>
        <div><span class="sec">Deuda en tarjetas</span><div class="grande ${deuda ? 'neg' : ''}">${mxn(deuda)}</div></div>
      </div>
      <div class="tarjeta"><ul class="lista">${e.cuentas.map((c) => tarjetaCuenta(e, c)).join('')}</ul>
        <div class="acciones"><button class="btn" type="button" id="nueva-cuenta">+ Agregar cuenta</button><button class="btn sec2" type="button" id="transferir"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#swap_horiz"></use></svg> Transferir</button></div>
      </div>
      <p class="chico">El saldo se calcula con el saldo inicial que capturaste más tus movimientos. Si no cuadra con tu banco, edita la cuenta y ajusta el saldo inicial.</p>`;
  },
  montar(raiz) {
    raiz.addEventListener('click', (ev) => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.id === 'nueva-cuenta') editarCuenta();
      else if (b.id === 'transferir') abrirRegistro({ tipo: 'transferencia' });
      else if (b.dataset.editar) editarCuenta(store.obtener().cuentas.find((c) => c.id === b.dataset.editar));
      else if (b.dataset.pagar) {
        const e = store.obtener();
        const origen = e.cuentas.find((c) => c.tipo === 'debito') || e.cuentas.find((c) => c.tipo === 'efectivo');
        abrirRegistro({ tipo: 'transferencia', monto: +b.dataset.monto || '', cuentaOrigen: origen?.id, cuentaDestino: b.dataset.pagar });
      }
    });
  },
};

export function editarCuenta(c = null) {
  const deuda = c?.tipo === 'credito' ? -(+c.saldoInicial || 0) : (+c?.saldoInicial || 0);
  abrirDialogo(`
    <h2>${c ? 'Editar cuenta' : 'Nueva cuenta'}</h2>
    <form novalidate>
      <label for="c-n">Nombre</label><input id="c-n" name="nombre" value="${esc(c?.nombre || '')}" required maxlength="40" placeholder="Ej. Nómina, Tarjeta azul" autofocus>
      <label for="c-t">Tipo</label>
      <select id="c-t" name="tipo" ${c ? 'disabled' : ''}>${Object.entries(TIPOS_CUENTA).map(([k, v]) => `<option value="${k}" ${c?.tipo === k ? 'selected' : ''}>${esc(v.nombre)}</option>`).join('')}</select>
      <label for="c-s"><span id="c-s-txt">${c?.tipo === 'credito' ? 'Cuánto debes hoy' : 'Saldo inicial'}</span><span class="ayuda">Lo que hay hoy en la cuenta (o lo que debes, si es tarjeta).</span></label>
      <input id="c-s" name="saldo" inputmode="decimal" value="${c ? deuda : ''}" placeholder="0">
      <div id="c-tc" ${c?.tipo === 'credito' ? '' : 'hidden'}>
        <label for="c-corte">Día de corte <span class="ayuda">Viene en tu estado de cuenta.</span></label><input id="c-corte" name="diaCorte" type="number" min="1" max="31" value="${c?.diaCorte || ''}" placeholder="Ej. 5">
        <label for="c-lim">Día límite de pago</label><input id="c-lim" name="diaLimite" type="number" min="1" max="31" value="${c?.diaLimite || ''}" placeholder="Ej. 25">
        <label for="c-lc">Límite de crédito <span class="ayuda">Opcional</span></label><input id="c-lc" name="limiteCredito" inputmode="decimal" value="${c?.limiteCredito || ''}">
        <label for="c-tasa">Tasa de interés anual (%) <span class="ayuda">Opcional, para calcular intereses. Viene en tu contrato.</span></label><input id="c-tasa" name="tasa" inputmode="decimal" value="${c?.tasa || ''}" placeholder="Ej. 60">
      </div>
      <div class="acciones"><button class="btn">Guardar</button>${c && store.obtener().cuentas.length > 1 ? '<button type="button" class="btn peligro" data-accion="borrar">Borrar</button>' : ''}<button type="button" class="btn sec2" data-cerrar>Cancelar</button></div>
    </form>`, {
    alAbrir: (dlg) => {
      const sel = dlg.querySelector('#c-t');
      sel.addEventListener('change', () => {
        dlg.querySelector('#c-tc').hidden = sel.value !== 'credito';
        dlg.querySelector('#c-s-txt').textContent = sel.value === 'credito' ? 'Cuánto debes hoy' : 'Saldo inicial';
      });
    },
    onSubmit: (d, form) => {
      const tipo = c?.tipo || d.tipo;
      if (!d.nombre.trim()) return errorCampo(form.nombre, 'Ponle un nombre a la cuenta.');
      const s = d.saldo === '' ? 0 : parseMonto(d.saldo);
      if (Number.isNaN(s)) return errorCampo(form.saldo, 'Escribe solo números, por ejemplo 2500.');
      if (tipo === 'credito') {
        if (!(+d.diaCorte >= 1 && +d.diaCorte <= 31)) return errorCampo(form.diaCorte, 'Escribe un día entre 1 y 31.');
        if (!(+d.diaLimite >= 1 && +d.diaLimite <= 31)) return errorCampo(form.diaLimite, 'Escribe un día entre 1 y 31.');
      }
      const datos = {
        nombre: d.nombre.trim(), tipo, saldoInicial: tipo === 'credito' ? -Math.abs(s) : s,
        ...(tipo === 'credito' ? { diaCorte: +d.diaCorte, diaLimite: +d.diaLimite, limiteCredito: parseMonto(d.limiteCredito) || 0, tasa: parseMonto(d.tasa) || 0 } : {}),
      };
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
