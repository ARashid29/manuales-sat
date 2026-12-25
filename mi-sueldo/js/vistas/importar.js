// Asistente para importar estados de cuenta: CSV, Excel o PDF de cualquier banco y el resumen (PDF) de tarjetas.
import * as store from '../store.js';
import { mxn, esc, fecha, uid, hoyISO, mesClave, sumarMeses, pct } from '../format.js';
import { leerXLSX } from '../xlsx.js';
import { leerEstadoCuenta } from '../estado-cuenta.js';
import { saldoCuenta, infoTarjeta } from '../finanzas.js';
import { registrarEstado } from '../ppngi.js';
import { agregarCompraMeses } from './cuentas.js';
import { toast, leerArchivo, legal, botonArchivos, pedirTexto, abrirDialogo } from '../ui.js';
import { movimientosDePDF, textoDeRenglones } from '../pdf-movimientos.js';
import { parseCSV, filaEncabezado, sugerirMapeo, detectarOrdenFecha, convertirFilas, categorizar, aprenderRegla, marcarDuplicados, conciliarSaldos } from '../csv.js';
import { CATEGORIAS, CATEGORIAS_INGRESO } from '../presupuesto.js';

// Estado del asistente (vive mientras la app está abierta)
let paso = 1, filas = [], enc = [], mapeo = null, opciones = { orden: 'dmy', signo: 'negativo_gasto' }, cuentaId = null, revision = [], nombreArchivo = '';

let tdc = null; // { cuentaId, res } resultado de leer el resumen de una tarjeta
function reiniciar() { paso = 1; filas = []; enc = []; mapeo = null; revision = []; nombreArchivo = ''; tdc = null; }
const ICO = (n) => `<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#${n}"></use></svg>`;
const diaDe = (iso) => +String(iso).slice(8, 10);

function vistaTarjeta(e) {
  const c = e.cuentas.find((x) => x.id === tdc.cuentaId);
  if (!c) { tdc = null; return ''; }
  const { datos, compras } = tdc.res;
  const deudaHoy = Math.max(0, -saldoCuenta(c, e.movimientos));
  const ya = (x) => (c.comprasMeses || []).some((y) => y.meses === x.meses && Math.abs(y.monto - x.monto) < 1);
  const opc = [];
  if (datos.fechaCorte) opc.push(['corte', `Día de corte: <strong>${diaDe(datos.fechaCorte)}</strong> (corte del ${fecha(datos.fechaCorte)})`, diaDe(datos.fechaCorte) !== +c.diaCorte]);
  if (datos.fechaLimite) opc.push(['limite', `Día límite de pago: <strong>${diaDe(datos.fechaLimite)}</strong> (${fecha(datos.fechaLimite)})`, diaDe(datos.fechaLimite) !== +c.diaLimite]);
  if (datos.limiteCredito) opc.push(['lc', `Límite de crédito: <strong>${mxn(datos.limiteCredito)}</strong>`, datos.limiteCredito !== +c.limiteCredito]);
  if (datos.tasa) opc.push(['tasa', `Tasa de interés anual: <strong>${pct(datos.tasa, 1)}</strong>`, datos.tasa !== +c.tasa]);
  // Importes oficiales del corte → estado de cuenta de la tarjeta (fuente del pago para no generar intereses)
  const saldoCorteEC = datos.saldoCorte ?? datos.saldoTotal ?? null;
  if (datos.fechaCorte && datos.fechaLimite && datos.fechaLimite > datos.fechaCorte && [datos.pagoNoIntereses, datos.pagoMinimo, datos.pagoMinimoMsi].some((x) => x != null)) opc.push(['ec', `Guardar el estado de cuenta del corte del ${fecha(datos.fechaCorte)}: pago para no generar intereses <strong>${datos.pagoNoIntereses != null ? mxn(datos.pagoNoIntereses) : 'no encontrado'}</strong>${datos.pagoMinimo != null ? ` · mínimo ${mxn(datos.pagoMinimo)}` : ''}${datos.pagoMinimoMsi != null ? ` · mínimo + meses ${mxn(datos.pagoMinimoMsi)}` : ''}${saldoCorteEC != null ? ` · saldo al corte ${mxn(saldoCorteEC)}` : ''}`, true]);
  if (datos.saldoTotal) opc.push(['saldo', `Ajustar lo que debes de ${mxn(deudaHoy)} a <strong>${mxn(datos.saldoTotal)}</strong> (saldo del estado de cuenta). Úsalo si no has registrado movimientos después del corte.`, false]);
  return `<h1>Revisa el resumen de tu tarjeta</h1>
    <div class="tarjeta">
      <p>Esto encontramos para <strong>${esc(c.nombre)}</strong>. Marca lo que quieras guardar; cada banco lo presenta distinto, así que revisa con tu estado de cuenta.</p>
      ${datos.pagoNoIntereses || datos.pagoMinimo ? `<p class="aviso info">${datos.pagoNoIntereses ? `Pago para no generar intereses: <strong>${mxn(datos.pagoNoIntereses)}</strong>. ` : ''}${datos.pagoMinimo ? `Pago mínimo: ${mxn(datos.pagoMinimo)}.` : ''}</p>` : ''}
      ${opc.length ? `<h2>Datos de la tarjeta</h2><ul class="lista">${opc.map(([k, t, marcado]) => `<li><input type="checkbox" id="tdc-${k}" data-tdc="${k}" ${marcado ? 'checked' : ''}><label for="tdc-${k}" class="crece" style="margin:0">${t}</label></li>`).join('')}</ul>` : '<p class="chico">No encontramos fechas ni montos de la tarjeta. Revisa que hayas copiado todo el texto.</p>'}
      <h2>Compras a meses</h2>
      ${compras.length ? `<ul class="lista">${compras.map((x, i) => `<li style="flex-wrap:wrap"><input type="checkbox" id="tdc-c${i}" data-compra="${i}" ${ya(x) ? '' : 'checked'}>
        <label for="tdc-c${i}" class="crece col" style="margin:0"><strong>${esc(x.nombre)}</strong><span class="chico">${mxn(x.monto)} a ${x.meses} meses · van ${x.pagadas} de ${x.meses} · ${mxn(x.mensualidad)} al mes${x.tasa ? ` · ${pct(x.tasa, 1)}` : ''}${ya(x) ? ' · ya la tienes registrada' : ''}</span></label>
        <span class="chico detalle" style="flex-basis:100%">Línea leída: ${esc(x.linea)}</span></li>`).join('')}</ul>` : '<p class="chico">No encontramos compras a meses (buscamos textos como «4 de 12»). Puedes agregarlas a mano en Mis cuentas.</p>'}
      <div class="acciones"><button type="button" class="btn" id="tdc-ok">Guardar lo marcado</button><button type="button" class="btn sec2" data-reiniciar>Cancelar</button></div>
    </div>`;
}

const CAMPOS = [['fecha', 'Fecha *'], ['concepto', 'Concepto o descripción'], ['cargo', 'Cargo (gasto)'], ['abono', 'Abono (ingreso)'], ['monto', 'Monto único (si no hay cargo/abono)'], ['saldo', 'Saldo (para revisar que cuadre)']];

function selectCol(campo, val) {
  return `<select id="map-${campo}" name="${campo}"><option value="-1">— No está en el archivo —</option>${enc.map((h, i) => `<option value="${i}" ${val === i ? 'selected' : ''}>${esc(h || `Columna ${i + 1}`)}</option>`).join('')}</select>`;
}

function construirRevision(e) {
  const h = filaEncabezado(filas);
  const datos = filas.slice(h + 1);
  // En un PDF cada fila trae su página y renglón; en CSV/Excel, el renglón del archivo (el encabezado es el renglón h + 1).
  const origenes = filas.origenes && h === 0 ? filas.origenes : null;
  const conv = convertirFilas(datos, mapeo, { ...opciones, primerRenglon: h + 2, origenes });
  revision = conciliarSaldos(marcarDuplicados(conv, e.movimientos)).filas.map((m) => ({
    ...m, categoria: m.error ? null : categorizar(m.concepto, m.tipo, e.reglas), categoriaAuto: null,
    // Dos compras iguales el mismo día dentro del archivo pueden ser reales: se marcan, pero no se descartan.
    incluir: !m.error && (!m.duplicado || m.duplicado === 'archivo'),
  }));
  revision.forEach((r) => { r.categoriaAuto = r.categoria; });
}

const SIN_TEXTO = 'Ese PDF es una imagen escaneada y no tiene texto. Descarga el estado de cuenta digital desde tu banca en línea.';

/** Abre un PDF mostrando el avance; pide la contraseña si la tiene (no se guarda). Devuelve renglones o null. */
async function leerPDF(archivo) {
  const dlg = abrirDialogo(`<h2>Leyendo tu PDF</h2><p id="pdf-etapa" aria-live="polite">Abriendo el archivo…</p><progress id="pdf-prog" max="100" value="0" style="width:100%"></progress>
    <p class="chico">Se lee en tu dispositivo. La primera vez se descarga el lector de PDF (unos 1.7 MB) desde esta misma app.</p>`, { centro: true });
  try {
    const { renglonesDePDF } = await import('../pdf.js');
    const r = await renglonesDePDF(archivo, {
      pedirContrasena: (incorrecta) => pedirTexto(incorrecta ? 'Contraseña incorrecta' : 'Este PDF tiene contraseña', {
        etiqueta: 'Contraseña del PDF', tipo: 'password', ok: 'Abrir',
        ayuda: (incorrecta ? 'Revísala e inténtalo de nuevo. ' : '') + 'Suele ser tu RFC, tu fecha de nacimiento o los últimos dígitos de tu tarjeta; revisa el correo de tu banco. No se guarda.',
        atributos: 'autocomplete="off" maxlength="128"',
      }),
      alProgreso: (p) => { const pr = dlg.querySelector('#pdf-prog'); if (pr) { pr.value = Math.round(p * 100); dlg.querySelector('#pdf-etapa').textContent = `Leyendo páginas… ${Math.round(p * 100)} %`; } },
    });
    return r;
  } catch (err) {
    toast(err?.message && err.message.length < 140 ? err.message : 'No pudimos leer ese PDF.');
    return null;
  } finally { if (dlg.open) dlg.close(); }
}

export default {
  titulo: 'Importar estado de cuenta',
  render(e) {
    if (tdc) { const v = vistaTarjeta(e); if (v) return v; }
    cuentaId = cuentaId && e.cuentas.some((c) => c.id === cuentaId) ? cuentaId : (e.cuentas.find((c) => c.tipo === 'debito') || e.cuentas[0])?.id;
    const pasos = `<div class="pasos" aria-label="Paso ${paso} de 3">${[1, 2, 3].map((i) => `<span class="${i <= paso ? 'activo' : ''}"></span>`).join('')}</div>`;
    if (paso === 1) return `<div class="fila-titulo"><h1>Importar estado de cuenta</h1>${botonArchivos()}</div>${pasos}
      <div class="tarjeta">
        <h2>${ICO('receipt_long')} Movimientos (PDF, Excel o CSV)</h2>
        <p>Elige el estado de cuenta que descargas de tu banca en línea: <strong>PDF</strong>, <strong>Excel (.xlsx)</strong> o <strong>CSV</strong>. Se lee en tu dispositivo y no se envía a ningún lado.</p>
        <label for="imp-cta">¿A qué cuenta pertenecen?</label>
        <select id="imp-cta">${e.cuentas.map((c) => `<option value="${esc(c.id)}" ${esc(c.id === cuentaId ? 'selected' : '')}>${esc(c.nombre)}</option>`).join('')}</select>
        <div class="acciones"><button type="button" class="btn" id="imp-elegir">${ICO('upload_file')} Elegir archivo</button></div>
        <input id="imp-arch" hidden aria-label="Archivo PDF, Excel o CSV" type="file" accept=".pdf,application/pdf,.csv,text/csv,.txt,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet">
        <p class="chico detalle">En un PDF buscamos los renglones que empiezan con fecha y tienen montos; las columnas (cargo, abono, saldo) se toman de su posición en la página. En el siguiente paso puedes corregirlas.</p>
        <details style="margin-top:1rem"><summary style="min-height:44px;display:flex;align-items:center">O pega el texto del CSV</summary>
          <label for="imp-txt" class="sr">Texto CSV</label><textarea id="imp-txt" rows="6" placeholder="Fecha,Concepto,Cargo,Abono"></textarea>
          <button type="button" class="btn sec2" id="imp-pegar" style="margin-top:.5rem">Usar este texto</button></details>
        <p class="chico">¿Es tarjeta de crédito? Elige la tarjeta como cuenta; los cargos se suman a lo que debes.</p>
      </div>
      <div class="tarjeta">
        <h2>${ICO('credit_card')} Resumen de tarjeta de crédito (PDF)</h2>
        ${e.cuentas.some((c) => c.tipo === 'credito') ? `
        <p>Sube el PDF de tu estado de cuenta. Leemos la fecha de corte, la fecha límite, los pagos y tus compras a meses (por ejemplo «4 de 12»).</p>
        <label for="tdc-cta">Tarjeta</label>
        <select id="tdc-cta">${e.cuentas.filter((c) => c.tipo === 'credito').map((c) => `<option value="${esc(c.id)}">${esc(c.nombre)}</option>`).join('')}</select>
        <div class="acciones"><button type="button" class="btn" id="tdc-pdf">${ICO('upload_file')} Subir PDF</button></div>
        <input id="tdc-arch" type="file" accept=".pdf,application/pdf" hidden>
        <details style="margin-top:.75rem"><summary style="min-height:44px;display:flex;align-items:center">O pega el texto del PDF</summary>
        <label for="tdc-txt" class="sr">Texto del estado de cuenta</label><textarea id="tdc-txt" rows="6" maxlength="200000" placeholder="Pega aquí el texto copiado del PDF"></textarea>
        <div class="acciones"><button type="button" class="btn sec2" id="tdc-leer">Leer resumen</button></div></details>
        <p class="chico detalle">El texto se analiza en tu dispositivo con reglas de búsqueda (etiquetas como «Fecha de corte» o «Pago para no generar intereses»). No se guarda el PDF ni su texto, solo lo que tú marques. Si tu PDF es una imagen escaneada no tiene texto: descarga el estado de cuenta digital desde tu banca en línea.</p>`
        : '<p>Primero agrega tu tarjeta en <a href="#/cuentas">Mis cuentas</a>; después podrás leer aquí su estado de cuenta.</p>'}
      </div>${legal()}`;
    if (paso === 2) return `<h1>¿Qué es cada columna?</h1>${pasos}
      <form class="tarjeta" id="f-map" novalidate>
        <p class="chico">Archivo: ${esc(nombreArchivo)} · ${filas.length - filaEncabezado(filas) - 1} filas. Ya adivinamos las columnas; corrige si hace falta.</p>
        ${CAMPOS.map(([k, t]) => `<label for="map-${k}">${t}</label>${selectCol(k, mapeo[k])}`).join('')}
        <label for="map-orden">Formato de fecha</label>
        <select id="map-orden" name="orden"><option value="dmy" ${opciones.orden === 'dmy' ? 'selected' : ''}>Día/Mes/Año (31/12/2026)</option><option value="mdy" ${opciones.orden === 'mdy' ? 'selected' : ''}>Mes/Día/Año (12/31/2026)</option></select>
        <label for="map-signo">Si hay un solo monto…</label>
        <select id="map-signo" name="signo"><option value="negativo_gasto" ${opciones.signo === 'negativo_gasto' ? 'selected' : ''}>Negativo = gasto (cuentas de débito)</option><option value="positivo_gasto" ${opciones.signo === 'positivo_gasto' ? 'selected' : ''}>Positivo = gasto (algunas tarjetas de crédito)</option></select>
        <h3 style="margin-top:1rem">Vista previa</h3>
        <div class="desplaza"><table class="tabla"><thead><tr>${enc.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${filas.slice(filaEncabezado(filas) + 1, filaEncabezado(filas) + 4).map((f) => `<tr>${f.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
        <div id="map-err" class="error" role="alert"></div>
        <div class="acciones"><button class="btn">Siguiente</button><button type="button" class="btn sec2" data-reiniciar>Empezar de nuevo</button></div>
      </form>`;
    const incl = revision.filter((r) => r.incluir);
    const dups = revision.filter((r) => r.duplicado && !r.incluir).length, errs = revision.filter((r) => r.error).length;
    const noCuadran = revision.filter((r) => r.cuadra === false).length;
    return `<h1>Revisa y confirma</h1>${pasos}
      <div class="tarjeta">
        <p><strong>${incl.length}</strong> movimiento(s) por importar. ${dups ? `<span class="chip"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#warning"></use></svg> ${dups} posible(s) duplicado(s) sin marcar</span>` : ''} ${errs ? `<span class="chip">${errs} fila(s) no se pudieron leer</span>` : ''} ${noCuadran ? `<span class="chip"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#warning"></use></svg> ${noCuadran} fila(s) no cuadran con el saldo</span>` : ''}</p>
        ${noCuadran ? `<p class="aviso amarillo chico">El saldo de algunas filas no es el de la fila anterior más o menos su movimiento. Puede faltar un renglón o haberse leído mal un monto: compáralas con tu estado de cuenta antes de importar.</p>` : ''}
        <p class="chico">Revisa las categorías. Si corriges alguna, la app aprende y la próxima vez la pondrá sola.</p>
        <ul class="lista">${revision.map((r, i) => r.error ? `<li class="chico">Fila ${r.fila + 1}: ${esc(r.error)}</li>` : `
          <li style="flex-wrap:wrap">
            <input type="checkbox" data-incluir="${i}" ${r.incluir ? 'checked' : ''} aria-label="Importar ${esc(r.concepto)}">
            <div class="crece col"><strong>${esc(r.concepto || '(sin concepto)')}</strong><span class="chico">${fecha(r.fecha)}${r.duplicado ? ` · <svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#warning"></use></svg> ${r.duplicado === 'archivo' ? 'igual a otro del archivo (revisa si son dos compras)' : r.duplicado === 'exacto' ? 'ya lo tienes registrado' : 'posible duplicado (misma fecha y monto)'}` : ''}${r.cuadra === false ? ` · <strong class="neg"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#warning"></use></svg> el saldo no cuadra</strong><span class="detalle"> (esperábamos ${mxn(r.esperado)}; el estado dice ${mxn(r.origen.saldo)})</span>` : ''}${r.origen ? `<span class="detalle"> · ${r.origen.pagina ? `pág. ${r.origen.pagina}, ` : ''}renglón ${r.origen.renglon}</span>` : ''}</span></div>
            <span class="monto ${r.tipo === 'ingreso' ? 'pos' : 'neg'}">${r.tipo === 'ingreso' ? '+' : '−'}${mxn(r.monto)}</span>
            <label class="sr" for="cat-${i}">Categoría</label>
            <select id="cat-${i}" data-cat="${i}" style="flex-basis:100%;min-height:44px">${(r.tipo === 'ingreso' ? CATEGORIAS_INGRESO : CATEGORIAS).map((c) => `<option value="${esc(c.id)}" ${esc(c.id === r.categoria ? 'selected' : '')}>${esc(c.nombre)}</option>`).join('')}</select>
          </li>`).join('')}</ul>
        <div class="acciones"><button type="button" class="btn" id="imp-ok" ${incl.length ? '' : 'disabled'}>Importar ${incl.length}</button><button type="button" class="btn sec2" data-atras>Atrás</button><button type="button" class="btn sec2" data-reiniciar>Cancelar</button></div>
      </div>`;
  },
  montar(raiz, e) {
    const cargar = (texto, nombre, yaFilas = null) => {
      filas = yaFilas || parseCSV(texto);
      if (filas.length < 2) { toast('El archivo no tiene movimientos o no es un CSV.'); return; }
      const h = filaEncabezado(filas);
      enc = filas[h];
      mapeo = sugerirMapeo(enc);
      opciones.orden = mapeo.fecha >= 0 ? detectarOrdenFecha(filas.slice(h + 1).map((f) => f[mapeo.fecha])) : 'dmy';
      nombreArchivo = nombre; paso = 2; store.refrescar();
    };
    const leerResumen = (t) => {
      const res = leerEstadoCuenta(t);
      if (!Object.keys(res.datos).length && !res.compras.length) { toast('No encontramos datos de tarjeta en ese estado de cuenta. Revisa que sea el resumen completo.'); return; }
      tdc = { cuentaId: raiz.querySelector('#tdc-cta').value, res }; store.refrescar(); window.scrollTo(0, 0);
    };
    raiz.querySelector('#tdc-arch')?.addEventListener('change', async (ev) => {
      const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
      const r = await leerPDF(f); if (!r) return;
      const t = textoDeRenglones(r);
      if (t.trim().length < 20) { toast(SIN_TEXTO); return; }
      leerResumen(t);
    });
    raiz.querySelector('#imp-cta')?.addEventListener('change', (ev) => { cuentaId = ev.target.value; });
    raiz.querySelector('#imp-arch')?.addEventListener('change', async (ev) => {
      const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
      if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') {
        const r = await leerPDF(f); if (!r) return;
        const tabla = movimientosDePDF(r);
        if (tabla.length < 2) { toast(textoDeRenglones(r).trim().length < 20 ? SIN_TEXTO : 'No encontramos una tabla de movimientos en ese PDF. Si es de tarjeta, usa «Resumen de tarjeta de crédito».'); return; }
        cargar('', f.name, tabla); return;
      }
      if (f.size > 5 * 1024 * 1024) { toast('El archivo es muy grande (más de 5 MB).'); return; }
      if (/\.xlsx$/i.test(f.name) || f.type.includes('spreadsheetml')) {
        try { cargar('', f.name, await leerXLSX(await f.arrayBuffer())); } catch (err) { toast(err.message || 'No pudimos leer el Excel. Prueba guardarlo como CSV.'); }
        return;
      }
      if (/\.xls$/i.test(f.name)) { toast('Ese es un Excel antiguo (.xls). Ábrelo y guárdalo como .xlsx o CSV.'); return; }
      cargar(await leerArchivo(f), f.name);
    });
    raiz.querySelector('#imp-pegar')?.addEventListener('click', () => { const area = raiz.querySelector('#imp-txt'), t = area.value; if (t.trim()) cargar(t, 'texto pegado'); else { area.focus(); toast('Primero pega el texto del CSV en el cuadro.'); } });
    raiz.querySelector('#f-map')?.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const d = Object.fromEntries(new FormData(ev.target));
      mapeo = Object.fromEntries(CAMPOS.map(([k]) => [k, +d[k]]));
      opciones = { orden: d.orden, signo: d.signo };
      const err = raiz.querySelector('#map-err');
      if (mapeo.fecha < 0) { err.textContent = 'Elige la columna de la fecha.'; return; }
      if (mapeo.cargo < 0 && mapeo.abono < 0 && mapeo.monto < 0) { err.textContent = 'Elige la columna del monto (o las de cargo y abono).'; return; }
      construirRevision(store.obtener());
      if (!revision.some((r) => !r.error)) { err.textContent = 'No pudimos leer ninguna fila con estas columnas. Revisa la fecha y el monto.'; return; }
      paso = 3; store.refrescar();
    });
    raiz.addEventListener('change', (ev) => {
      const t = ev.target;
      if (t.dataset.incluir) { revision[+t.dataset.incluir].incluir = t.checked; const n = revision.filter((r) => r.incluir).length; const b = raiz.querySelector('#imp-ok'); b.textContent = `Importar ${n}`; b.disabled = !n; }
      if (t.dataset.cat) revision[+t.dataset.cat].categoria = t.value;
    });
    raiz.addEventListener('click', (ev) => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-reiniciar')) { reiniciar(); store.refrescar(); }
      else if (b.id === 'tdc-pdf') raiz.querySelector('#tdc-arch').click();
      else if (b.id === 'imp-elegir') raiz.querySelector('#imp-arch').click();
      else if (b.id === 'tdc-leer') {
        const t = raiz.querySelector('#tdc-txt').value;
        if (!t.trim()) { raiz.querySelector('#tdc-txt').focus(); toast('Primero pega el texto de tu estado de cuenta.'); return; }
        leerResumen(t);
      } else if (b.id === 'tdc-ok') {

        const marc = (k) => raiz.querySelector(`[data-tdc="${k}"]`)?.checked;
        const { datos, compras } = tdc.res, hoy = hoyISO(), id = tdc.cuentaId;
        let n = 0;
        store.cambiar((s) => {
          const c = s.cuentas.find((x) => x.id === id); if (!c) return;
          if (marc('corte')) { c.diaCorte = diaDe(datos.fechaCorte); n++; }
          if (marc('limite')) { c.diaLimite = diaDe(datos.fechaLimite); n++; }
          if (marc('lc')) { c.limiteCredito = datos.limiteCredito; n++; }
          if (marc('tasa')) { c.tasa = datos.tasa; n++; }
          if (marc('ec')) { if (registrarEstado(c, { corte: datos.fechaCorte, fechaLimite: datos.fechaLimite, ppngi: datos.pagoNoIntereses ?? null, minimo: datos.pagoMinimo ?? null, minimoMsi: datos.pagoMinimoMsi ?? null, saldoCorte: datos.saldoCorte ?? datos.saldoTotal ?? null, fuente: 'estado' }, hoy)) n++; }
          if (marc('saldo')) { c.saldoInicial = Math.round(((+c.saldoInicial || 0) + (-datos.saldoTotal - saldoCuenta(c, s.movimientos))) * 100) / 100; n++; }
          const mesInicio = datos.fechaCorte ? mesClave(sumarMeses(datos.fechaCorte, 1)) : mesClave(infoTarjeta(c, s.movimientos, hoy).proximoCorte);
          compras.forEach((x, i) => {
            if (!raiz.querySelector(`[data-compra="${i}"]`)?.checked) return;
            agregarCompraMeses(s, id, { id: uid(), nombre: x.nombre, monto: x.monto, meses: x.meses, tasa: x.tasa, pagadas: Math.min(x.pagadas, x.meses - 1), mesInicio, fecha: datos.fechaCorte || hoy, incluida: true }, hoy);
            n++;
          });
        });
        toast(n ? `Listo: se guardaron ${n} dato(s) de tu tarjeta.` : 'No marcaste nada para guardar.');
        if (n) { reiniciar(); location.hash = '#/cuentas'; }
      }
      else if (b.hasAttribute('data-atras')) { paso = 2; store.refrescar(); }
      else if (b.id === 'imp-ok') {
        const lote = 'imp-' + uid();
        const sel = revision.filter((r) => r.incluir && !r.error);
        let aprendidas = 0;
        store.cambiar((s) => {
          for (const r of sel) {
            s.movimientos.push({ id: uid(), tipo: r.tipo, monto: r.monto, fecha: r.fecha, nota: r.concepto, categoria: r.categoria, cuentaId, importado: lote,
              origen: { archivo: nombreArchivo.slice(0, 120), ...r.origen } });
            if (r.categoria !== r.categoriaAuto && aprenderRegla(s.reglas, r.concepto, r.categoria)) aprendidas++;
          }
        });
        toast(`Se importaron ${sel.length} movimientos.${aprendidas ? ` Aprendí ${aprendidas} corrección(es).` : ''}`, {
          accion: 'Deshacer', fn: () => store.cambiar((s) => { s.movimientos = s.movimientos.filter((m) => m.importado !== lote); }),
        });
        reiniciar(); location.hash = '#/movimientos';
      }
    });
  },
};
