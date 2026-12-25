// Movimientos: registrar (≤ 3 toques), editar, borrar, buscar y gastos recurrentes.
import * as store from '../store.js';
import { mxn, esc, fecha, hoyISO, parseMonto, uid, normalizar, redondear, sumar } from '../format.js';
import { $, $$, abrirDialogo, toast, confirmar, errorCampo, vacio } from '../ui.js';
import { CATEGORIAS, CATEGORIAS_INGRESO, CATEGORIA_PENDIENTE, categoria, montoPropio } from '../presupuesto.js';
import { periodoDesplazado, nombrePeriodo } from '../periodos.js';
import { FRECUENCIAS, avanzarFecha, aplicarRecurrentes, PLAZOS_MSI, compraEnTarjeta, mesesDeCompra } from '../finanzas.js';
import { ESTADOS_FACTURA, normalizarFactura } from '../facturas.js';

let desplazamiento = 0, filtro = 'todos', busqueda = '';
const POR_PAGINA = 300; // una búsqueda puede encontrar miles: se pintan de 300 en 300
let limite = POR_PAGINA;

function nombreCuenta(e, id) { return e.cuentas.find((c) => c.id === id)?.nombre || 'Sin cuenta'; }

function itemMov(e, m) {
  const c = categoria(m.categoria);
  const signo = m.tipo === 'ingreso' ? '+' : m.tipo === 'gasto' ? '−' : '';
  const titulo = m.aportacionCaja ? m.nota || 'Aportación a caja de ahorro' : m.tipo === 'transferencia' ? `${nombreCuenta(e, m.cuentaId)} → ${nombreCuenta(e, m.cuentaDestinoId)}` : (m.nota || c.nombre);
  const ico = m.tipo === 'transferencia' ? '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#swap_horiz"></use></svg>' : c.ico;
  return `<li><span aria-hidden="true" style="font-size:1.5rem">${ico}</span>
    <button type="button" class="crece col" data-editar="${esc(m.id)}" style="background:none;border:0;text-align:left;color:inherit;font:inherit;padding:0;min-height:44px">
      <strong>${esc(titulo)}</strong><span class="chico">${m.tipo === 'transferencia' ? 'Transferencia' : esc(c.nombre)} · ${esc(nombreCuenta(e, m.cuentaId))}${m.recurrenteId ? ' · <svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#repeat"></use></svg>' : ''}${m.compartido ? ' · <svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#group"></use></svg>' : ''}${m.factura ? ` · <svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#receipt_long"></use></svg><span class="sr"> Factura ${esc(ESTADOS_FACTURA[m.factura.estado]?.nombre || '')}</span>` : ''}</span>
    </button>
    <span class="monto ${m.tipo === 'ingreso' ? 'pos' : m.tipo === 'gasto' ? 'neg' : ''}">${signo}${mxn(m.monto)}</span></li>`;
}

export function listaMovimientos(e, movs) {
  if (!movs.length) return '';
  const porFecha = {};
  for (const m of movs) (porFecha[m.fecha] ||= []).push(m);
  return Object.keys(porFecha).sort().reverse().map((f) => `<h3 class="chico" style="margin:1rem 0 0">${f === hoyISO() ? 'Hoy' : fecha(f)}</h3><ul class="lista">${porFecha[f].map((m) => itemMov(e, m)).join('')}</ul>`).join('');
}

export default {
  titulo: 'Movimientos',
  render(e) {
    const p = periodoDesplazado(e.config, hoyISO(), desplazamiento);
    const q = normalizar(busqueda);
    let movs = e.movimientos.filter((m) => (filtro === 'todos' || m.tipo === filtro.replace(/s$/, '')));
    movs = q
      ? movs.filter((m) => normalizar(`${m.nota} ${categoria(m.categoria).nombre} ${m.monto} ${m.factura?.emisor || ''} ${m.factura?.folio || ''}`).includes(q))
      : movs.filter((m) => m.fecha >= p.inicio && m.fecha <= p.fin);
    const gastos = sumar(movs.filter((m) => m.tipo === 'gasto'), montoPropio);
    const ingresos = sumar(movs.filter((m) => m.tipo === 'ingreso'));
    return `
      <div class="fila"><h1>Movimientos</h1><button class="btn chico2 sec2" type="button" id="btn-recurrentes"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#repeat"></use></svg> Recurrentes</button></div>
      <label for="buscar" class="sr">Buscar movimientos</label>
      <input id="buscar" type="search" placeholder="Buscar por nota, categoría o monto" value="${esc(busqueda)}" autocomplete="off">
      <div class="segmentado" role="group" aria-label="Filtrar" style="margin-top:.75rem">
        ${['todos', 'gastos', 'ingresos', 'transferencias'].map((f) => `<button type="button" data-filtro="${f}" aria-pressed="${filtro === f}">${f[0].toUpperCase() + f.slice(1)}</button>`).join('')}
      </div>
      ${q ? `<p class="chico" style="margin-top:.75rem">${movs.length} resultado(s) en todos tus movimientos.</p>` : `
      <div class="fila" style="margin-top:.75rem">
        <button class="icono-btn" type="button" data-desp="-1" aria-label="${nombrePeriodo(e.config.periodicidad)} anterior"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#chevron_left"></use></svg></button>
        <div class="col" style="text-align:center"><strong>${desplazamiento === 0 ? 'Esta ' + nombrePeriodo(e.config.periodicidad) : 'Periodo'}</strong><span class="chico">${p.etiqueta}</span></div>
        <button class="icono-btn" type="button" data-desp="1" aria-label="Siguiente ${nombrePeriodo(e.config.periodicidad)}" ${desplazamiento >= 0 ? 'disabled' : ''}><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#chevron_right"></use></svg></button>
      </div>`}
      <div class="tarjeta" style="margin-top:.75rem">
        <div class="rejilla"><div><span class="sec">Gastos</span><div class="monto neg">${mxn(gastos)}</div></div><div><span class="sec">Ingresos</span><div class="monto pos">${mxn(ingresos)}</div></div></div>
      </div>
      <div class="tarjeta">${movs.length ? listaMovimientos(e, [...movs].sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0)).slice(0, limite)) + (movs.length > limite ? `<p class="chico">Se muestran ${limite} de ${movs.length}.</p><div class="acciones"><button type="button" class="btn sec2" id="ver-mas">Ver ${Math.min(POR_PAGINA, movs.length - limite)} más</button></div>` : '') : vacio('<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#edit_note"></use></svg>', q ? 'Sin resultados' : 'Aún no hay movimientos aquí', q ? 'Prueba con otra palabra.' : 'Toca el botón + para anotar tu primer gasto. Toma 3 toques: monto, categoría y listo.')}</div>`;
  },
  montar(raiz) {
    const b = $('#buscar', raiz);
    $('#ver-mas', raiz)?.addEventListener('click', () => { limite += POR_PAGINA; store.refrescar(); });
    b.addEventListener('input', () => {
      busqueda = b.value; limite = POR_PAGINA; const pos = b.selectionStart;
      store.refrescar();
      const nb = $('#buscar'); nb?.focus(); nb?.setSelectionRange(pos, pos);
    });
    raiz.addEventListener('click', (ev) => {
      const t = ev.target.closest('button'); if (!t) return;
      if (t.dataset.filtro) { filtro = t.dataset.filtro; limite = POR_PAGINA; store.refrescar(); }
      else if (t.dataset.desp) { desplazamiento = Math.min(0, desplazamiento + +t.dataset.desp); limite = POR_PAGINA; store.refrescar(); }
      else if (t.dataset.editar) abrirRegistro({ mov: store.obtener().movimientos.find((m) => m.id === t.dataset.editar) });
      else if (t.id === 'btn-recurrentes') abrirRecurrentes();
    });
  },
};

// ---------------- Registro rápido ----------------
export function abrirRegistro(opc = {}) {
  const e = store.obtener();
  const mov = opc.mov || null;
  let tipo = mov?.tipo || opc.tipo || 'gasto';
  if (tipo !== 'gasto' && tipo !== 'ingreso' && tipo !== 'transferencia') tipo = 'gasto';
  const cuentaDef = mov?.cuentaId || opc.cuentaOrigen || e.cuentas.find((c) => c.tipo === 'debito')?.id || e.cuentas[0]?.id;
  const personas = e.familia.personas;
  const esCredito = (id) => e.cuentas.find((c) => c.id === id)?.tipo === 'credito';
  const msiActual = mov ? mesesDeCompra(e, mov) : 1;
  const html = () => `
    <h2>${mov ? 'Editar movimiento' : 'Registrar'}</h2>
    <form id="f-reg" novalidate>
      <div class="segmentado" role="group" aria-label="Tipo de movimiento">
        ${['gasto', 'ingreso', 'transferencia'].map((t) => `<button type="button" data-accion="tipo" data-t="${t}" aria-pressed="${tipo === t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}
      </div>
      <label for="r-monto" class="sr">Monto en pesos</label>
      <input id="r-monto" name="monto" class="input-monto" inputmode="decimal" autocomplete="off" placeholder="$0" value="${mov ? mov.monto : opc.monto || ''}" autofocus style="margin-top:.75rem">
      ${tipo === 'transferencia' ? `
        <label for="r-origen">De la cuenta</label>
        <select id="r-origen" name="cuentaId">${e.cuentas.map((c) => `<option value="${esc(c.id)}" ${esc(c.id === (mov?.cuentaId || cuentaDef) ? 'selected' : '')}>${esc(c.nombre)}</option>`).join('')}</select>
        <label for="r-destino">A la cuenta <span class="ayuda">Para pagar una tarjeta, elige la tarjeta aquí.</span></label>
        <select id="r-destino" name="cuentaDestinoId">${e.cuentas.map((c, i) => `<option value="${esc(c.id)}" ${esc(c.id === (mov?.cuentaDestinoId || opc.cuentaDestino || e.cuentas.find((x) => x.tipo === 'credito')?.id || e.cuentas[1]?.id) ? 'selected' : '')}>${esc(c.nombre)}</option>`).join('')}</select>
        <div class="acciones"><button class="btn bloque">Guardar transferencia</button></div>
      ` : `
        <p class="chico" style="margin:.5rem 0 0">Toca una categoría para guardar:</p>
        <div class="cats">${(tipo === 'gasto' ? [...CATEGORIAS, ...(mov?.categoria === CATEGORIA_PENDIENTE.id ? [CATEGORIA_PENDIENTE] : [])] : CATEGORIAS_INGRESO).map((c) => `<button type="button" class="opcion" data-accion="cat" data-cat="${esc(c.id)}" aria-pressed="${(mov?.categoria || opc.categoria) === c.id}"><span class="ico" aria-hidden="true">${c.ico}</span>${esc(c.nombre)}</button>`).join('')}</div>
      `}
      <details style="margin-top:1rem" ${mov || opc.abrirOpciones ? 'open' : ''}>
        <summary style="min-height:44px;display:flex;align-items:center;cursor:pointer">Más opciones (fecha, cuenta, meses sin intereses, nota, factura, repetir)</summary>
        <label for="r-fecha">Fecha</label>
        <input id="r-fecha" name="fecha" type="date" value="${mov?.fecha || opc.fecha || hoyISO()}">
        ${tipo !== 'transferencia' ? `<label for="r-cuenta">Cuenta</label>
        <select id="r-cuenta" name="cuentaId">${e.cuentas.map((c) => `<option value="${esc(c.id)}" ${esc(c.id === cuentaDef ? 'selected' : '')}>${esc(c.nombre)}</option>`).join('')}</select>` : ''}
        ${tipo === 'gasto' ? `<div id="r-msi-caja" ${esCredito(cuentaDef) ? '' : 'hidden'}>
          <label for="r-msi">¿Cómo la pagaste con la tarjeta?</label>
          <select id="r-msi" name="msi"><option value="">De contado (una sola vez)</option>${PLAZOS_MSI.map((n) => `<option value="${n}" ${n === msiActual ? 'selected' : ''}>${n} meses sin intereses</option>`).join('')}</select>
          <span class="ayuda">Se agrega a la tarjeta. Si tienes un plan de pagos, se suma solo a los meses en que se cobra; los anteriores no cambian.</span>
        </div>` : ''}
        <label for="r-nota">Nota <span class="ayuda">Opcional. Ej. "Tacos", "Renta de mayo"</span></label>
        <input id="r-nota" name="nota" value="${esc(mov?.nota || opc.nota || '')}" maxlength="80" autocomplete="off">
        ${mov?.origen ? `<details class="chico"><summary>De dónde salió (importado)</summary><p>${esc(mov.origen.archivo || 'Archivo')}${mov.origen.pagina ? ` · página ${mov.origen.pagina}` : ''} · renglón ${mov.origen.renglon}${mov.origen.saldo !== undefined ? ` · saldo en el estado: ${mxn(mov.origen.saldo)}` : ''}</p>${mov.origen.textoOriginal ? `<p style="overflow-wrap:anywhere"><q>${esc(mov.origen.textoOriginal)}</q></p>` : ''}</details>` : ''}
        ${tipo === 'gasto' ? (() => { const f = mov?.factura || (opc.factura ? { estado: opc.factura } : null); return `
        <fieldset class="fac-campos"><legend>Factura</legend>
          <label for="r-fac">¿Pediste factura?</label>
          <select id="r-fac" name="facEstado"><option value="">No la necesito</option>${Object.entries(ESTADOS_FACTURA).map(([k, v]) => `<option value="${k}" ${f?.estado === k ? 'selected' : ''}>${v.opcion}</option>`).join('')}</select>
          <div class="fac-extra" ${f ? '' : 'hidden'}>
            <label for="r-emisor">Negocio o RFC <span class="ayuda">Opcional</span></label>
            <input id="r-emisor" name="facEmisor" value="${esc(f?.emisor || '')}" maxlength="80" autocomplete="off">
            <label for="r-folio">Folio fiscal (UUID) <span class="ayuda">Opcional; viene en la factura</span></label>
            <input id="r-folio" name="facFolio" value="${esc(f?.folio || '')}" maxlength="40" autocomplete="off" spellcheck="false">
            <label class="check"><input type="checkbox" name="facDeducible" ${f?.deducible ? 'checked' : ''}> Es deducible (médico, dentista, lentes, colegiatura…)</label>
          </div>
          ${!mov ? '<p class="chico">Elige esto antes de tocar la categoría: al tocarla se guarda.</p>' : ''}
        </fieldset>`; })() : ''}
        ${!mov && tipo !== 'transferencia' ? `<label for="r-rep">Repetir</label>
        <select id="r-rep" name="repetir"><option value="">No se repite</option>${Object.entries(FRECUENCIAS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
        <span class="ayuda">Úsalo para renta, servicios o suscripciones: se anotará solo en cada fecha.</span>` : ''}
        ${tipo === 'gasto' && personas.length > 1 ? `
        <fieldset style="margin-top:.75rem"><legend>Gasto compartido</legend>
          <label class="check"><input type="checkbox" name="compartido" ${mov?.compartido ? 'checked' : ''}> Dividir este gasto</label>
          <label for="r-pago">¿Quién pagó?</label>
          <select id="r-pago" name="pagoPor">${personas.map((p) => `<option ${mov?.compartido?.pagoPor === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select>
          <p class="chico">Se divide en partes iguales entre: ${personas.map((p) => `<label class="check" style="display:inline-flex;margin-right:1rem"><input type="checkbox" name="entre_${esc(p)}" ${!mov?.compartido || mov.compartido.entre.includes(p) ? 'checked' : ''}> ${esc(p)}</label>`).join('')}</p>
        </fieldset>` : ''}
        ${mov && tipo !== 'transferencia' ? '<div class="acciones"><button class="btn">Guardar cambios</button></div>' : ''}
      </details>
      <div class="acciones">
        ${!mov && opc.confirmar && tipo !== 'transferencia' ? '<button class="btn">Guardar</button>' : ''}
        <button type="button" class="btn sec2" data-cerrar>Cancelar</button>
        ${mov ? '<button type="button" class="btn borrar" data-accion="borrar"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#delete"></use></svg> Borrar movimiento</button>' : ''}
      </div>
    </form>`;

  let catElegida = mov?.categoria || opc.categoria || null;
  const guardar = (form, dlg) => {
    const d = Object.fromEntries(new FormData(form));
    const monto = parseMonto(d.monto);
    if (!(monto > 0)) return errorCampo(form.monto, 'Escribe un monto mayor a cero, por ejemplo 150.');
    if (monto > 10000000) return errorCampo(form.monto, 'Ese monto parece muy alto. Revísalo.');
    if (tipo === 'transferencia' && d.cuentaId === d.cuentaDestinoId) return errorCampo(form.cuentaDestinoId, 'Elige dos cuentas distintas.');
    if (tipo !== 'transferencia' && !catElegida) { toast('Elige una categoría.'); return false; }
    const nuevo = {
      id: mov?.id || uid(), tipo, monto: redondear(monto), fecha: d.fecha || hoyISO(), nota: (d.nota || '').trim(),
      cuentaId: d.cuentaId || cuentaDef, categoria: tipo === 'transferencia' ? 'transferencia' : catElegida,
    };
    if (tipo === 'transferencia') nuevo.cuentaDestinoId = d.cuentaDestinoId;
    if (mov?.recurrenteId) nuevo.recurrenteId = mov.recurrenteId;
    if (mov?.importado) nuevo.importado = mov.importado;
    if (mov?.origen) nuevo.origen = mov.origen;
    if (tipo === 'gasto' && d.facEstado) { const f = normalizarFactura({ estado: d.facEstado, emisor: d.facEmisor, folio: d.facFolio, deducible: !!d.facDeducible }); if (f) nuevo.factura = f; }
    if (d.compartido) {
      const entre = personas.filter((p) => d['entre_' + p]);
      if (entre.length) { nuevo.compartido = { pagoPor: d.pagoPor, entre }; nuevo.miParte = entre.includes(personas[0]) ? redondear(monto / entre.length) : 0; }
    }
    const msi = +d.msi || 1;
    store.cambiar((s) => {
      if (mov) {
        const i = s.movimientos.findIndex((m) => m.id === mov.id);
        const viejo = s.movimientos[i];
        // Editar: se quita lo que el gasto anterior sumó a la tarjeta y se vuelve a sumar con los datos nuevos.
        const enPlan = !!viejo?.sumadoAlPlan;
        if (viejo) compraEnTarjeta(s, viejo, -1);
        s.movimientos[i] = nuevo;
        compraEnTarjeta(s, nuevo, 1, msi, { alPlan: enPlan });
      } else {
        s.movimientos.push(nuevo);
        compraEnTarjeta(s, nuevo, 1, msi);
        if (tipo === 'gasto' && s.retos.activos && s.retos.redondeo?.activo) {
          const extra = redondear(Math.ceil(monto / 10) * 10 - monto);
          s.retos.redondeo.acumulado = redondear((s.retos.redondeo.acumulado || 0) + extra);
        }
      }
      if (!mov && d.repetir) s.recurrentes.push({ id: uid(), nombre: nuevo.nota || categoria(nuevo.categoria).nombre, monto: nuevo.monto, categoria: nuevo.categoria, cuentaId: nuevo.cuentaId, tipo, frecuencia: d.repetir, proxima: avanzarFecha(nuevo.fecha, d.repetir) });
    });
    dlg.close('ok');
    toast(mov ? 'Cambios guardados.' : `${tipo === 'gasto' ? 'Gasto' : tipo === 'ingreso' ? 'Ingreso' : 'Transferencia'} de ${mxn(nuevo.monto)} ${tipo === 'transferencia' ? 'guardada' : 'guardado'}.`, mov ? {} : {
      accion: 'Deshacer', fn: () => store.cambiar((s) => { const m = s.movimientos.find((x) => x.id === nuevo.id); if (m) compraEnTarjeta(s, m, -1); s.movimientos = s.movimientos.filter((x) => x.id !== nuevo.id); }),
    });
    return true;
  };

  const dlg = abrirDialogo(html(), {
    etiqueta: 'Registrar movimiento',
    alAbrir: (d) => d.addEventListener('change', (ev) => {
      if (ev.target.name === 'facEstado') { const x = $('.fac-extra', d); if (x) x.hidden = !ev.target.value; }
      if (ev.target.id === 'r-cuenta') { const x = $('#r-msi-caja', d); if (x) { x.hidden = !esCredito(ev.target.value); if (x.hidden) $('#r-msi', d).value = ''; } }
    }),
    onSubmit: (_d, form, dlg2) => { guardar(form, dlg2); return false; },
    onAccion: async (accion, el, dlg2) => {
      const form = $('#f-reg', dlg2);
      if (accion === 'tipo') {
        const monto = form.monto.value;
        tipo = el.dataset.t; catElegida = null;
        $('.contenido', dlg2).innerHTML = html();
        $('#r-monto', dlg2).value = monto; $('#r-monto', dlg2).focus();
      } else if (accion === 'cat') {
        catElegida = el.dataset.cat;
        $$('[data-accion="cat"]', dlg2).forEach((b) => b.setAttribute('aria-pressed', b === el));
        guardar(form, dlg2);
      } else if (accion === 'borrar') {
        if (await confirmar('Este movimiento se borrará.', { ok: 'Borrar', peligro: true })) {
          const copia = { ...mov };
          let meses = 1, enPlan = false;
          store.cambiar((s) => {
            const m = s.movimientos.find((x) => x.id === mov.id);
            if (m) { meses = mesesDeCompra(s, m); enPlan = !!m.sumadoAlPlan; compraEnTarjeta(s, m, -1); }
            s.movimientos = s.movimientos.filter((x) => x.id !== mov.id);
          });
          dlg2.close();
          toast('Movimiento borrado.', { accion: 'Deshacer', fn: () => store.cambiar((s) => { s.movimientos.push(copia); compraEnTarjeta(s, copia, 1, meses, { alPlan: enPlan }); }) });
        }
      }
    },
  });
  return dlg;
}

// ---------------- Recurrentes ----------------
export function abrirRecurrentes() {
  const pintar = () => {
    const e = store.obtener();
    return `<h2>Gastos e ingresos recurrentes</h2>
      <p class="chico">Se anotan solos en su fecha. Ideal para renta, servicios y suscripciones.</p>
      ${e.recurrentes.length ? `<ul class="lista">${e.recurrentes.map((r) => `<li><span aria-hidden="true">${categoria(r.categoria).ico}</span>
        <div class="crece col"><strong>${esc(r.nombre)}</strong><span class="chico">${FRECUENCIAS[r.frecuencia]} · próximo: ${fecha(r.proxima)}${r.pausado ? ' · en pausa' : ''}</span></div>
        <span class="monto">${mxn(r.monto)}</span>
        <button type="button" class="icono-btn" data-accion="pausar" data-id="${esc(r.id)}" aria-label="${r.pausado ? 'Reanudar' : 'Pausar'} ${esc(r.nombre)}">${r.pausado ? '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#play_arrow"></use></svg>' : '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#pause"></use></svg>'}</button>
        <button type="button" class="icono-btn quitar" data-accion="quitar" data-id="${esc(r.id)}" aria-label="Quitar ${esc(r.nombre)}"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#delete"></use></svg></button></li>`).join('')}</ul>`
      : vacio('<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#repeat"></use></svg>', 'Sin recurrentes', 'Agrega tu renta, luz, internet o suscripciones para que se anoten solas.')}
      <form id="f-rec" class="tarjeta" style="margin-top:1rem" novalidate>
        <h3>Agregar</h3>
        <label for="rc-n">Nombre</label><input id="rc-n" name="nombre" required placeholder="Ej. Renta, Netflix, Luz" maxlength="60">
        <label for="rc-m">Monto</label><input id="rc-m" name="monto" inputmode="decimal" required placeholder="Ej. 3,500">
        <label for="rc-c">Categoría</label><select id="rc-c" name="categoria">${CATEGORIAS.map((c) => `<option value="${esc(c.id)}">${esc(c.nombre)}</option>`).join('')}</select>
        <label for="rc-f">Frecuencia</label><select id="rc-f" name="frecuencia">${Object.entries(FRECUENCIAS).map(([k, v]) => `<option value="${k}" ${k === 'mensual' ? 'selected' : ''}>${v}</option>`).join('')}</select>
        <label for="rc-p">Próxima fecha de pago</label><input id="rc-p" name="proxima" type="date" value="${hoyISO()}" required>
        <label for="rc-cu">Cuenta</label><select id="rc-cu" name="cuentaId">${e.cuentas.map((c) => `<option value="${esc(c.id)}">${esc(c.nombre)}</option>`).join('')}</select>
        <div class="acciones"><button class="btn">Agregar</button><button type="button" class="btn sec2" data-cerrar>Cerrar</button></div>
      </form>`;
  };
  abrirDialogo(pintar(), {
    onSubmit: (d, form, dlg) => {
      const monto = parseMonto(d.monto);
      if (!d.nombre.trim()) return errorCampo(form.nombre, 'Ponle un nombre, por ejemplo "Renta".');
      if (!(monto > 0)) return errorCampo(form.monto, 'Escribe un monto mayor a cero.');
      store.cambiar((s) => {
        s.recurrentes.push({ id: uid(), nombre: d.nombre.trim(), monto, categoria: d.categoria, frecuencia: d.frecuencia, proxima: d.proxima, cuentaId: d.cuentaId, tipo: 'gasto' });
        aplicarRecurrentes(s, hoyISO());
      });
      $('.contenido', dlg).innerHTML = pintar();
      toast('Recurrente agregado.');
      return false;
    },
    onAccion: async (a, el, dlg) => {
      const id = el.dataset.id;
      if (a === 'quitar') {
        if (!(await confirmar('Ya no se anotará solo. Los movimientos que ya se registraron se conservan.', { ok: 'Quitar', peligro: true }))) return;
        store.cambiar((s) => { s.recurrentes = s.recurrentes.filter((r) => r.id !== id); });
      } else if (a === 'pausar') store.cambiar((s) => { const r = s.recurrentes.find((x) => x.id === id); r.pausado = !r.pausado; });
      $('.contenido', dlg).innerHTML = pintar();
    },
  });
}
