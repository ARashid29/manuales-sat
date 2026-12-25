// Respaldo: exportar/importar JSON cifrado (AES-GCM + PBKDF2), CSV de movimientos y borrar todos los datos.
import * as store from '../store.js';
import { esc, fecha, hoyISO, difDias } from '../format.js';
import { abrirDialogo, toast, confirmar, errorCampo, descargar, compartirArchivo, leerArchivo, descargarExcel, botonArchivos } from '../ui.js';
import { cifrar, descifrar, esCifrado } from '../cripto.js';
import { movimientosACSV } from '../csv.js';
import { categoria } from '../presupuesto.js';

export default {
  titulo: 'Respaldo',
  render(e) {
    const ult = e.ultimoRespaldo;
    const dias = ult ? difDias(ult.slice(0, 10), hoyISO()) : null;
    return `<div class="fila-titulo"><h1>Respaldo de tus datos</h1>${botonArchivos()}</div>
      <p class="sec">Tus datos viven solo en este teléfono. Si lo pierdes o borras la app, se pierden. Un respaldo los protege.</p>
      <div class="aviso ${dias === null || dias > 30 ? 'amarillo' : 'verde'}">${ult ? `Último respaldo: ${fecha(ult.slice(0, 10))} (hace ${dias} días).` : 'Aún no has hecho ningún respaldo.'} Te recomendamos respaldar una vez al mes; te lo recordaremos en Inicio.</div>
      <section class="tarjeta">
        <h2><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#lock"></use></svg> Respaldo completo</h2>
        <p>Incluye todos los perfiles, cuentas, movimientos, metas y ajustes. Se cifra con una contraseña que tú eliges: sin ella nadie puede leerlo (ni nosotros).</p>
        <div class="acciones"><button class="btn" id="exp-json">Crear respaldo</button><button class="btn sec2" id="imp-json">Restaurar respaldo</button></div>
        <input type="file" id="arch-json" accept=".json,application/json" hidden>
      </section>
      <section class="tarjeta">
        <h2><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#description"></use></svg> Movimientos en CSV</h2>
        <p>Para abrir en Excel u hojas de cálculo. No va cifrado.</p>
        <p class="chico">El Excel trae tu presupuesto por secciones: resumen, mes a mes, presupuesto vs. real, ahorros, deudas y tarjetas, y movimientos.</p>
        <div class="acciones"><button class="btn sec2" id="exp-xlsx">Descargar Excel</button><button class="btn sec2" id="exp-csv">Exportar CSV</button><a class="btn sec2" href="#/importar">Importar CSV</a></div>
      </section>
      <section class="tarjeta">
        <h2><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#delete"></use></svg> Borrar todos mis datos</h2>
        <p>Elimina todo lo guardado en este teléfono: perfiles, movimientos y ajustes. No se puede deshacer.</p>
        <div class="acciones"><button type="button" class="btn borrar" id="borrar-todo"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#delete"></use></svg> Borrar todos mis datos</button></div>
      </section>`;
  },
  montar(raiz, _e, _p, ctx) {
    const inp = raiz.querySelector('#arch-json');
    raiz.addEventListener('click', (ev) => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.id === 'exp-json') exportarJSON();
      else if (b.id === 'imp-json') inp.click();
      else if (b.id === 'exp-xlsx') descargarExcel(store.obtener(), ctx.fiscal);
      else if (b.id === 'exp-csv') {
        const e = store.obtener();
        if (!e.movimientos.length) { toast('Aún no hay movimientos para exportar.'); return; }
        descargar(`mi-sueldo-movimientos-${hoyISO()}.csv`, movimientosACSV(e.movimientos, e.cuentas, (id) => categoria(id).nombre), 'text/csv;charset=utf-8');
        toast('CSV descargado.');
      } else if (b.id === 'borrar-todo') borrarTodo();
    });
    inp.addEventListener('change', async () => {
      const f = inp.files[0]; inp.value = '';
      if (!f) return;
      // El tamaño se revisa antes de leer: más de 20 MB se rechaza sin abrir el archivo.
      let texto;
      try { texto = await store.leerRespaldo(f, (x) => leerArchivo(x, { max: store.MAX_RESPALDO })); } catch (err) { toast(err.message); return; }
      importarJSON(texto);
    });
  },
};

function exportarJSON() {
  abrirDialogo(`
    <h2>Crear respaldo cifrado</h2>
    <form novalidate>
      <label for="rp1">Contraseña del respaldo <span class="ayuda">Mínimo 8 caracteres. Anótala en un lugar seguro: sin ella no se puede abrir.</span></label>
      <input id="rp1" name="p1" type="password" autocomplete="new-password" autofocus>
      <label for="rp2">Repite la contraseña</label><input id="rp2" name="p2" type="password" autocomplete="new-password">
      <label class="check"><input type="checkbox" name="sinCifrar"> Guardar sin contraseña (no recomendado: cualquiera podría leerlo)</label>
      <div class="acciones"><button class="btn">Crear y guardar</button><button type="button" class="btn sec2" data-cerrar>Cancelar</button></div>
    </form>`, {
    onSubmit: async (d, form) => {
      if (!d.sinCifrar) {
        if ((d.p1 || '').length < 8) return errorCampo(form.p1, 'Usa al menos 8 caracteres.');
        if (d.p1 !== d.p2) return errorCampo(form.p2, 'Las contraseñas no coinciden.');
      }
      const btn = form.querySelector('.btn'); btn.disabled = true; btn.textContent = 'Cifrando…';
      try {
        const datos = await store.exportarTodo();
        const salida = d.sinCifrar ? datos : await cifrar(datos, d.p1);
        const r = await compartirArchivo(`mi-sueldo-respaldo-${hoyISO()}.json`, JSON.stringify(salida), 'application/json', 'Respaldo de Mi Sueldo');
        if (r !== 'cancelado') {
          store.cambiar((s) => { s.ultimoRespaldo = new Date().toISOString(); });
          toast(r === 'compartido' ? 'Respaldo listo. Guárdalo en tu nube o envíalo a tu correo.' : 'Respaldo descargado. Guárdalo en un lugar seguro.');
        }
      } catch (err) { toast('No se pudo crear el respaldo: ' + err.message); return false; }
    },
  });
}

async function importarJSON(texto) {
  let obj;
  try { obj = store.interpretarRespaldo(texto); } catch (err) { toast(err.message); return; }
  const restaurar = async (datos) => {
    try { store.validarRespaldo(datos); } catch (err) { toast(err.message); return false; }
    const n = datos.perfiles.reduce((a, p) => a + p.datos.movimientos.length, 0);
    if (!(await confirmar(`Respaldo del ${fecha(datos.fecha.slice(0, 10))} con ${datos.perfiles.length} perfil(es) y ${n} movimientos. Reemplazará los datos actuales de este teléfono.`, { titulo: '¿Restaurar respaldo?', ok: 'Restaurar' }))) return true;
    try { await store.importarTodo(datos); } catch (err) { toast(err.message || 'No se pudo restaurar el respaldo. Tus datos actuales no cambiaron.'); return true; }
    toast('¡Respaldo restaurado!');
    location.hash = '#/inicio';
    return true;
  };
  if (!esCifrado(obj)) { if (obj?.contenido === 'presupuesto') { toast('Este archivo es un presupuesto compartido. Ábrelo en Más › Pareja y familia.'); return; } await restaurar(obj); return; }
  if (obj.contenido === 'presupuesto') { toast('Este archivo es un presupuesto compartido. Ábrelo en Más › Pareja y familia.'); return; }
  abrirDialogo(`
    <h2>Abrir respaldo cifrado</h2>
    <form novalidate><label for="rpi">Contraseña del respaldo</label><input id="rpi" name="p" type="password" autocomplete="current-password" autofocus>
    <div class="acciones"><button class="btn">Abrir</button><button type="button" class="btn sec2" data-cerrar>Cancelar</button></div></form>`, {
    onSubmit: async (d, form, dlg) => {
      let datos;
      try { datos = await descifrar(obj, d.p); } catch (err) { return errorCampo(form.p, err.message); }
      dlg.close();
      await restaurar(datos);
    },
  });
}

async function borrarTodo() {
  abrirDialogo(`
    <h2>Borrar todos mis datos</h2>
    <p>Se eliminarán <strong>todos</strong> los perfiles, movimientos, metas, deudas y ajustes de este teléfono. No se puede deshacer.</p>
    <p>Si quieres conservarlos, primero crea un respaldo.</p>
    <form novalidate><label for="conf">Para confirmar escribe <strong>BORRAR</strong></label><input id="conf" name="t" autocomplete="off" autocapitalize="characters" autofocus>
      <div class="acciones"><button type="button" class="btn sec2" data-cerrar>Cancelar</button><button class="btn peligro">Borrar todo</button></div></form>`, {
    centro: true,
    onSubmit: async (d, form) => {
      if (d.t.trim().toUpperCase() !== 'BORRAR') return errorCampo(form.t, 'Escribe BORRAR para confirmar.');
      await store.borrarTodo();
      location.hash = ''; location.reload();
    },
  });
}

export { esc };
