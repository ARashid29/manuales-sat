// Facturas: gastos para los que pediste (o debes pedir) factura, con tarjeta, fecha y categoría para distinguirlas.
import * as store from '../store.js';
import { mxn, esc, fecha, nombreMes } from '../format.js';
import { porque, legal, vacio, toast, descargarExcel } from '../ui.js';
import { CATEGORIAS, categoria } from '../presupuesto.js';
import { ESTADOS_FACTURA, gastosConFactura, filtrarFacturas, resumenFacturas, deducibleEnEfectivo } from '../facturas.js';
import { abrirRegistro } from './movimientos.js';

const ICO = (n) => `<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#${n}"></use></svg>`;
const filtros = { estado: '', cuenta: '', mes: '', categoria: '' }; // se recuerdan mientras la app está abierta
const etiquetaMes = (k) => { const [y, m] = k.split('-').map(Number); return `${nombreMes(m - 1)} ${y}`; };
const opciones = (pares, sel, todos) => `<option value="">${todos}</option>${pares.map(([v, t]) => `<option value="${esc(v)}" ${v === sel ? 'selected' : ''}>${esc(t)}</option>`).join('')}`;

function item(e, m) {
  const f = m.factura, est = ESTADOS_FACTURA[f.estado], c = categoria(m.categoria);
  const cuenta = e.cuentas.find((x) => x.id === m.cuentaId)?.nombre || 'Sin cuenta';
  return `<li class="fac-item">
    <div class="crece col">
      <strong>${esc(m.nota || c.nombre)}</strong>
      <span class="chico">${fecha(m.fecha)} · ${ICO('credit_card')} ${esc(cuenta)} · ${esc(c.nombre)}</span>
      ${f.emisor || f.folio ? `<span class="chico sec">${f.emisor ? esc(f.emisor) : ''}${f.emisor && f.folio ? ' · ' : ''}${f.folio ? `Folio …${esc(f.folio.slice(-8))}` : ''}</span>` : ''}
      <span class="fac-chips"><span class="chip fac-${f.estado}">${est.nombre}</span>${f.deducible ? '<span class="chip">Deducible</span>' : ''}${deducibleEnEfectivo(m, e.cuentas) ? '<span class="chip fac-alerta">Pagado en efectivo: el SAT no lo deduce</span>' : ''}</span>
    </div>
    <span class="monto">${mxn(m.monto)}</span>
    <div class="fac-acc">
      ${est.accion ? `<button type="button" class="btn chico2 sec2" data-avanzar="${esc(m.id)}">${ICO('check_circle')} ${est.accion}</button>` : ''}
      <button type="button" class="icono-btn" data-editar="${esc(m.id)}" aria-label="Editar ${esc(m.nota || c.nombre)} del ${fecha(m.fecha)}">${ICO('edit')}</button>
    </div></li>`;
}

export default {
  titulo: 'Mis facturas',
  render(e) {
    const todas = gastosConFactura(e.movimientos);
    const r = resumenFacturas(todas);
    const lista = filtrarFacturas(todas, filtros);
    const meses = [...new Set(todas.map((m) => m.fecha.slice(0, 7)))].map((k) => [k, etiquetaMes(k)]);
    const cuentas = e.cuentas.filter((c) => todas.some((m) => m.cuentaId === c.id)).map((c) => [c.id, c.nombre]);
    const cats = CATEGORIAS.filter((c) => todas.some((m) => m.categoria === c.id)).map((c) => [c.id, c.nombre]);
    const activos = Object.values(filtros).filter(Boolean).length;
    return `<div class="fila-titulo"><h1>Mis facturas</h1><button type="button" class="btn chico2" id="fac-nuevo">${ICO('receipt_long')} Gasto con factura</button></div>
      <div class="fac-resumen" role="group" aria-label="Filtrar por estado">
        ${Object.entries(ESTADOS_FACTURA).map(([k, v]) => `<button type="button" class="tarjeta fac-estado fac-${k}" data-estado="${k}" aria-pressed="${filtros.estado === k}"><span class="sec">${v.nombre}</span><strong class="grande">${r[k].n}</strong><span class="chico">${mxn(r[k].monto)}</span></button>`).join('')}
      </div>
      ${todas.length ? `<div class="fac-grid">
        <details class="tarjeta fac-filtros" id="fac-filtros" ${activos ? 'open' : ''}>
          <summary>${ICO('tune')} Filtrar${activos ? ` (${activos})` : ''}</summary>
          <form id="f-fac" novalidate>
            <label for="ff-estado">Estado</label><select id="ff-estado" name="estado">${opciones(Object.entries(ESTADOS_FACTURA).map(([k, v]) => [k, v.nombre]), filtros.estado, 'Todos')}</select>
            <label for="ff-cuenta">Tarjeta o cuenta</label><select id="ff-cuenta" name="cuenta">${opciones(cuentas, filtros.cuenta, 'Todas')}</select>
            <label for="ff-mes">Mes</label><select id="ff-mes" name="mes">${opciones(meses, filtros.mes, 'Todos')}</select>
            <label for="ff-cat">Categoría</label><select id="ff-cat" name="categoria">${opciones(cats, filtros.categoria, 'Todas')}</select>
            ${activos ? '<div class="acciones"><button type="button" class="btn sec2" id="fac-limpiar">Quitar filtros</button></div>' : ''}
          </form>
        </details>
        <section class="tarjeta fac-lista" aria-labelledby="fac-t">
          <h2 id="fac-t" class="fila"><span>${lista.length} factura(s)</span><span class="monto">${mxn(lista.reduce((a, m) => a + m.monto, 0))}</span></h2>
          ${lista.length ? `<ul class="lista">${lista.map((m) => item(e, m)).join('')}</ul>` : '<p class="chico">Ninguna factura coincide con los filtros.</p>'}
          <div class="acciones"><button type="button" class="btn sec2" id="fac-excel">${ICO('save')} Descargar Excel (hoja «Facturas»)</button></div>
        </section>
      </div>` : `<div class="tarjeta">${vacio(ICO('receipt_long'), 'Aún no tienes facturas', 'Al registrar un gasto, abre «Más opciones» y elige si debes pedir factura o si ya la tienes. También puedes tocar «Gasto con factura».')}</div>`}
      ${porque('¿Para qué sirve y qué es deducible?', `<p>Aquí ves en un solo lugar las facturas que pediste o te faltan, con la tarjeta, la fecha y la categoría de cada gasto, para no confundirlas.</p>
        <p>En tu declaración anual puedes deducir, entre otros: honorarios médicos, dentales y de psicología, lentes, hospital, gastos funerarios, colegiaturas (con tope) e intereses reales de crédito hipotecario. Para que cuenten, la factura debe estar a tu nombre (tu RFC) y los gastos médicos deben pagarse con tarjeta, transferencia o cheque, no en efectivo.</p>
        <p>Total marcado como deducible: <strong>${mxn(r.deducible)}</strong>. Es una guía: revisa los requisitos y topes vigentes en el SAT.</p>`)}
      ${legal()}`;
  },
  montar(raiz, _e, _p, ctx) {
    const det = raiz.querySelector('#fac-filtros');
    if (det && matchMedia('(min-width: 1024px)').matches) det.open = true; // en escritorio los filtros siempre a la vista
    raiz.querySelector('#f-fac')?.addEventListener('change', (ev) => {
      if (ev.target.name in filtros) { filtros[ev.target.name] = ev.target.value; store.refrescar(); }
    });
    raiz.addEventListener('click', (ev) => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.estado) { filtros.estado = filtros.estado === b.dataset.estado ? '' : b.dataset.estado; store.refrescar(); }
      else if (b.id === 'fac-limpiar') { Object.keys(filtros).forEach((k) => { filtros[k] = ''; }); store.refrescar(); }
      else if (b.id === 'fac-nuevo') abrirRegistro({ tipo: 'gasto', abrirOpciones: true, factura: 'pedir' });
      else if (b.id === 'fac-excel') descargarExcel(store.obtener(), ctx?.fiscal);
      else if (b.dataset.editar) abrirRegistro({ mov: store.obtener().movimientos.find((m) => m.id === b.dataset.editar) });
      else if (b.dataset.avanzar) {
        const id = b.dataset.avanzar;
        let nuevo = null;
        store.cambiar((s) => { const m = s.movimientos.find((x) => x.id === id); const sig = m?.factura && ESTADOS_FACTURA[m.factura.estado].siguiente; if (sig) { m.factura.estado = sig; nuevo = sig; } });
        if (nuevo) toast(`Factura marcada como «${ESTADOS_FACTURA[nuevo].nombre.toLowerCase()}».`);
      }
    });
  },
};
