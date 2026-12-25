// Asistente para importar el estado de cuenta en CSV de cualquier banco.
import * as store from '../store.js';
import { mxn, esc, fecha, uid } from '../format.js';
import { toast, leerArchivo, legal } from '../ui.js';
import { parseCSV, filaEncabezado, sugerirMapeo, detectarOrdenFecha, convertirFilas, categorizar, aprenderRegla, marcarDuplicados } from '../csv.js';
import { CATEGORIAS, CATEGORIAS_INGRESO } from '../presupuesto.js';

// Estado del asistente (vive mientras la app está abierta)
let paso = 1, filas = [], enc = [], mapeo = null, opciones = { orden: 'dmy', signo: 'negativo_gasto' }, cuentaId = null, revision = [], nombreArchivo = '';

function reiniciar() { paso = 1; filas = []; enc = []; mapeo = null; revision = []; nombreArchivo = ''; }

const CAMPOS = [['fecha', 'Fecha *'], ['concepto', 'Concepto o descripción'], ['cargo', 'Cargo (gasto)'], ['abono', 'Abono (ingreso)'], ['monto', 'Monto único (si no hay cargo/abono)']];

function selectCol(campo, val) {
  return `<select id="map-${campo}" name="${campo}"><option value="-1">— No está en el archivo —</option>${enc.map((h, i) => `<option value="${i}" ${val === i ? 'selected' : ''}>${esc(h || `Columna ${i + 1}`)}</option>`).join('')}</select>`;
}

function construirRevision(e) {
  const datos = filas.slice(filaEncabezado(filas) + 1);
  const conv = convertirFilas(datos, mapeo, opciones);
  revision = marcarDuplicados(conv, e.movimientos).map((m) => ({
    ...m, categoria: m.error ? null : categorizar(m.concepto, m.tipo, e.reglas), categoriaAuto: null,
    incluir: !m.error && !m.duplicado,
  }));
  revision.forEach((r) => { r.categoriaAuto = r.categoria; });
}

export default {
  titulo: 'Importar estado de cuenta',
  render(e) {
    cuentaId = cuentaId && e.cuentas.some((c) => c.id === cuentaId) ? cuentaId : (e.cuentas.find((c) => c.tipo === 'debito') || e.cuentas[0])?.id;
    const pasos = `<div class="pasos" aria-label="Paso ${paso} de 3">${[1, 2, 3].map((i) => `<span class="${i <= paso ? 'activo' : ''}"></span>`).join('')}</div>`;
    if (paso === 1) return `<h1>Importar estado de cuenta</h1>${pasos}
      <div class="tarjeta">
        <p>Descarga de tu banca en línea los movimientos en formato <strong>CSV</strong> (a veces dice "Excel/CSV" o "texto separado por comas") y elígelo aquí. El archivo no sale de tu teléfono.</p>
        <label for="imp-cta">¿A qué cuenta pertenecen?</label>
        <select id="imp-cta">${e.cuentas.map((c) => `<option value="${esc(c.id)}" ${esc(c.id === cuentaId ? 'selected' : '')}>${esc(c.nombre)}</option>`).join('')}</select>
        <label for="imp-arch">Archivo CSV</label>
        <input id="imp-arch" type="file" accept=".csv,text/csv,.txt">
        <details style="margin-top:1rem"><summary style="min-height:44px;display:flex;align-items:center">O pega el texto del CSV</summary>
          <label for="imp-txt" class="sr">Texto CSV</label><textarea id="imp-txt" rows="6" placeholder="Fecha,Concepto,Cargo,Abono"></textarea>
          <button type="button" class="btn sec2" id="imp-pegar" style="margin-top:.5rem">Usar este texto</button></details>
        <p class="chico">¿Es tarjeta de crédito? Elige la tarjeta como cuenta; los cargos se suman a lo que debes.</p>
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
    const dups = revision.filter((r) => r.duplicado).length, errs = revision.filter((r) => r.error).length;
    return `<h1>Revisa y confirma</h1>${pasos}
      <div class="tarjeta">
        <p><strong>${incl.length}</strong> movimiento(s) por importar. ${dups ? `<span class="chip"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#warning"></use></svg> ${dups} posible(s) duplicado(s) sin marcar</span>` : ''} ${errs ? `<span class="chip">${errs} fila(s) no se pudieron leer</span>` : ''}</p>
        <p class="chico">Revisa las categorías. Si corriges alguna, la app aprende y la próxima vez la pondrá sola.</p>
        <ul class="lista">${revision.map((r, i) => r.error ? `<li class="chico">Fila ${r.fila + 1}: ${esc(r.error)}</li>` : `
          <li style="flex-wrap:wrap">
            <input type="checkbox" data-incluir="${i}" ${r.incluir ? 'checked' : ''} aria-label="Importar ${esc(r.concepto)}">
            <div class="crece col"><strong>${esc(r.concepto || '(sin concepto)')}</strong><span class="chico">${fecha(r.fecha)}${r.duplicado ? ` · <svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#warning"></use></svg> ${r.duplicado === 'archivo' ? 'repetido en el archivo' : r.duplicado === 'exacto' ? 'ya lo tienes registrado' : 'posible duplicado (misma fecha y monto)'}` : ''}</span></div>
            <span class="monto ${r.tipo === 'ingreso' ? 'pos' : 'neg'}">${r.tipo === 'ingreso' ? '+' : '−'}${mxn(r.monto)}</span>
            <label class="sr" for="cat-${i}">Categoría</label>
            <select id="cat-${i}" data-cat="${i}" style="flex-basis:100%;min-height:44px">${(r.tipo === 'ingreso' ? CATEGORIAS_INGRESO : CATEGORIAS).map((c) => `<option value="${esc(c.id)}" ${esc(c.id === r.categoria ? 'selected' : '')}>${esc(c.nombre)}</option>`).join('')}</select>
          </li>`).join('')}</ul>
        <div class="acciones"><button type="button" class="btn" id="imp-ok" ${incl.length ? '' : 'disabled'}>Importar ${incl.length}</button><button type="button" class="btn sec2" data-atras>Atrás</button><button type="button" class="btn sec2" data-reiniciar>Cancelar</button></div>
      </div>`;
  },
  montar(raiz, e) {
    const cargar = (texto, nombre) => {
      filas = parseCSV(texto);
      if (filas.length < 2) { toast('El archivo no tiene movimientos o no es un CSV.'); return; }
      const h = filaEncabezado(filas);
      enc = filas[h];
      mapeo = sugerirMapeo(enc);
      opciones.orden = mapeo.fecha >= 0 ? detectarOrdenFecha(filas.slice(h + 1).map((f) => f[mapeo.fecha])) : 'dmy';
      nombreArchivo = nombre; paso = 2; store.refrescar();
    };
    raiz.querySelector('#imp-cta')?.addEventListener('change', (ev) => { cuentaId = ev.target.value; });
    raiz.querySelector('#imp-arch')?.addEventListener('change', async (ev) => {
      const f = ev.target.files[0]; if (!f) return;
      if (f.size > 5 * 1024 * 1024) { toast('El archivo es muy grande (más de 5 MB).'); return; }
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
      else if (b.hasAttribute('data-atras')) { paso = 2; store.refrescar(); }
      else if (b.id === 'imp-ok') {
        const lote = 'imp-' + uid();
        const sel = revision.filter((r) => r.incluir && !r.error);
        let aprendidas = 0;
        store.cambiar((s) => {
          for (const r of sel) {
            s.movimientos.push({ id: uid(), tipo: r.tipo, monto: r.monto, fecha: r.fecha, nota: r.concepto, categoria: r.categoria, cuentaId, importado: lote });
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
