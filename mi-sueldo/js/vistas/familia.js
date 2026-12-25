// Pareja y familia sin servidor: perfiles en el mismo teléfono, compartir presupuesto cifrado y gastos compartidos.
import * as store from '../store.js';
import { mxn, esc, hoyISO, fecha, uid, parseMonto } from '../format.js';
import { abrirDialogo, toast, confirmar, errorCampo, pedirTexto, compartirArchivo, leerArchivo, vacio, legal } from '../ui.js';
import { balances, quienDebe, paquetePresupuesto, validarPaquetePresupuesto } from '../familia.js';
import { cifrar, descifrar, esCifrado, paqueteACodigo, codigoAPaquete } from '../cripto.js';
import { CATEGORIAS, categoria } from '../presupuesto.js';
import { PERIODOS } from '../fiscal.js';
import { resumenPeriodo } from '../resumen.js';

export function abrirSelectorPerfil() {
  const meta = store.obtenerMeta();
  abrirDialogo(`<h2>Cambiar de perfil</h2>
    <ul class="menu">${meta.perfiles.map((p) => `<li><button type="button" data-accion="ir" data-id="${esc(p.id)}"><span class="ico" aria-hidden="true">${p.id === meta.activo ? '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#check_circle"></use></svg>' : '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#person"></use></svg>'}</span>${esc(p.nombre)}</button></li>`).join('')}</ul>
    <div class="acciones"><button type="button" class="btn sec2" data-accion="admin">Administrar perfiles</button></div>`, {
    onAccion: async (a, el, dlg) => {
      if (a === 'admin') { dlg.close(); location.hash = '#/familia'; return; }
      if (a !== 'ir') return;
      dlg.close();
      if (el.dataset.id === meta.activo) return;
      await store.cambiarPerfil(el.dataset.id);
      toast(`Ahora estás en el perfil de ${store.obtener().nombre}.`);
    },
  });
}

export default {
  titulo: 'Pareja y familia',
  render(e, _p, ctx) {
    const meta = store.obtenerMeta();
    const pers = e.familia.personas;
    const compartidos = e.movimientos.filter((m) => m.compartido).sort((a, b) => b.fecha.localeCompare(a.fecha));
    const bal = balances(pers, e.movimientos, e.familia.liquidaciones || []);
    const pagos = quienDebe(bal);
    return `<h1>Pareja y familia</h1>
      <p class="sec">Todo funciona sin servidor: los datos se comparten con archivos cifrados que tú envías.</p>

      <section class="tarjeta"><h2>Perfiles en este teléfono</h2>
        <p class="chico">Cada perfil tiene su propio sueldo, cuentas y movimientos. Útil si comparten el mismo teléfono o tableta.</p>
        <ul class="lista">${meta.perfiles.map((p) => `<li><span aria-hidden="true">${p.id === meta.activo ? '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#check_circle"></use></svg>' : '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#person"></use></svg>'}</span><span class="crece">${esc(p.nombre)}${p.id === meta.activo ? ' <span class="chip">actual</span>' : ''}</span>
          ${p.id !== meta.activo ? `<button type="button" class="btn chico2 sec2" data-ir="${esc(p.id)}">Usar</button>` : ''}
          <button type="button" class="icono-btn" data-renombrar="${esc(p.id)}" aria-label="Renombrar ${esc(p.nombre)}"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#edit"></use></svg></button>
          ${meta.perfiles.length > 1 ? `<button type="button" class="icono-btn" data-borrarperfil="${esc(p.id)}" aria-label="Borrar perfil ${esc(p.nombre)}"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#delete"></use></svg></button>` : ''}</li>`).join('')}</ul>
        <button type="button" class="btn" id="nuevo-perfil">+ Nuevo perfil</button>
      </section>

      <section class="tarjeta"><h2>Compartir presupuesto</h2>
        <p>Envía tu presupuesto a tu pareja o familia en un archivo cifrado con contraseña. La otra persona lo importa en su app. No incluye tus movimientos ni tus cuentas.</p>
        <div class="acciones"><button type="button" class="btn" id="compartir-pres">Compartir mi presupuesto</button><button type="button" class="btn sec2" id="importar-pres">Importar presupuesto</button></div>
        <input type="file" id="arch-pres" accept=".json,application/json" hidden>
        ${e.familia.presupuestoCompartido ? `<p class="chico" style="margin-top:.75rem">Último presupuesto recibido: de ${esc(e.familia.presupuestoCompartido.de)} el ${fecha(e.familia.presupuestoCompartido.fecha.slice(0, 10))}.</p>` : ''}
      </section>

      <section class="tarjeta"><h2>Gastos compartidos</h2>
        <p class="chico">Personas con quienes divides gastos. Al registrar un gasto, abre "Más opciones" y marca "Dividir este gasto".</p>
        <div class="acciones" style="margin-top:0">${pers.map((p, i) => `<span class="chip">${esc(p)}${i ? ` <button type="button" class="icono-btn" style="min-height:32px;min-width:32px" data-quitarpersona="${esc(p)}" aria-label="Quitar a ${esc(p)}"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#close"></use></svg></button>` : ' (tú)'}</span>`).join('')}
          <button type="button" class="btn chico2 sec2" id="nueva-persona">+ Persona</button></div>
        <h3 style="margin-top:1rem">¿Quién le debe a quién?</h3>
        ${pers.length < 2 ? '<p class="chico">Agrega al menos una persona para dividir gastos.</p>' : pagos.length ? `<ul class="lista">${pagos.map((p) => `<li><span class="crece"><strong>${esc(p.de)}</strong> le debe a <strong>${esc(p.a)}</strong></span><span class="monto">${mxn(p.monto)}</span><button type="button" class="btn chico2" data-saldar='${esc(JSON.stringify(p))}'>Saldar</button></li>`).join('')}</ul>` : '<p class="aviso verde">¡Están a mano! Nadie le debe a nadie.</p>'}
        ${compartidos.length ? `<h3>Últimos gastos compartidos</h3><ul class="lista">${compartidos.slice(0, 10).map((m) => `<li><span aria-hidden="true">${categoria(m.categoria).ico}</span><span class="crece">${esc(m.nota || categoria(m.categoria).nombre)}<br><span class="chico">${fecha(m.fecha)} · pagó ${esc(m.compartido.pagoPor)} · entre ${m.compartido.entre.map(esc).join(', ')}</span></span><span class="monto">${mxn(m.monto)}</span></li>`).join('')}</ul>` : (pers.length > 1 ? vacio('<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#receipt"></use></svg>', 'Sin gastos compartidos', 'Registra un gasto y márcalo como compartido.') : '')}
      </section>
      ${legal()}`;
  },
  montar(raiz, e, _p, ctx) {
    const arch = raiz.querySelector('#arch-pres');
    arch.addEventListener('change', async () => { const f = arch.files[0]; arch.value = ''; if (f) importarPresupuesto(await leerArchivo(f)); });
    raiz.addEventListener('click', async (ev) => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.ir) { await store.cambiarPerfil(b.dataset.ir); toast(`Perfil de ${store.obtener().nombre}.`); }
      else if (b.id === 'nuevo-perfil') {
        const n = await pedirTexto('Nuevo perfil', { etiqueta: 'Nombre', atributos: 'maxlength="30"' });
        if (n?.trim()) { const id = await store.crearPerfil(n.trim()); await store.cambiarPerfil(id); toast(`Perfil "${n.trim()}" creado. Configúralo con su sueldo.`); }
      } else if (b.dataset.renombrar) {
        const p = store.obtenerMeta().perfiles.find((x) => x.id === b.dataset.renombrar);
        const n = await pedirTexto('Renombrar perfil', { etiqueta: 'Nombre', valor: p.nombre, atributos: 'maxlength="30"' });
        if (n?.trim()) { await store.renombrarPerfil(p.id, n.trim()); store.refrescar(); }
      } else if (b.dataset.borrarperfil) {
        const p = store.obtenerMeta().perfiles.find((x) => x.id === b.dataset.borrarperfil);
        if (await confirmar(`Se borrarán todos los datos del perfil "${p.nombre}". No se puede deshacer.`, { ok: 'Borrar perfil', peligro: true })) { await store.borrarPerfil(p.id); store.refrescar(); }
      } else if (b.id === 'nueva-persona') {
        const n = await pedirTexto('Agregar persona', { etiqueta: 'Nombre', atributos: 'maxlength="20"' });
        if (n?.trim() && !store.obtener().familia.personas.includes(n.trim())) store.cambiar((s) => { s.familia.personas.push(n.trim()); });
      } else if (b.dataset.quitarpersona) {
        if (await confirmar(`¿Quitar a ${b.dataset.quitarpersona}? Sus gastos compartidos se conservan.`, { ok: 'Quitar' })) store.cambiar((s) => { s.familia.personas = s.familia.personas.filter((p) => p !== b.dataset.quitarpersona); });
      } else if (b.dataset.saldar) {
        const p = JSON.parse(b.dataset.saldar);
        if (await confirmar(`Registrar que ${p.de} le pagó ${mxn(p.monto)} a ${p.a}.`, { titulo: 'Saldar cuenta', ok: 'Registrar pago' })) {
          store.cambiar((s) => { (s.familia.liquidaciones ||= []).push({ id: uid(), ...p, fecha: hoyISO() }); });
          toast('¡Cuentas claras!');
        }
      } else if (b.id === 'compartir-pres') compartirPresupuesto(ctx);
      else if (b.id === 'importar-pres') {
        abrirDialogo(`<h2>Importar presupuesto</h2><p>Elige el archivo que te enviaron o pega el código.</p>
          <div class="acciones"><button type="button" class="btn" data-accion="archivo">Elegir archivo</button></div>
          <form novalidate><label for="cod">O pega el código (empieza con MS1.)</label><textarea id="cod" name="codigo" rows="4"></textarea>
          <div class="acciones"><button class="btn sec2">Usar código</button><button type="button" class="btn sec2" data-cerrar>Cancelar</button></div></form>`, {
          onAccion: (a, _el, dlg) => { if (a === 'archivo') { dlg.close(); arch.click(); } },
          onSubmit: (d, form) => {
            try { const p = codigoAPaquete(d.codigo); importarPresupuesto(JSON.stringify(p)); } catch (err) { return errorCampo(form.codigo, err.message); }
          },
        });
      }
    });
  },
};

function compartirPresupuesto(ctx) {
  const e = store.obtener();
  const r = resumenPeriodo(e, ctx.fiscal);
  const paquete = paquetePresupuesto(e, r.presupuesto, r.base);
  abrirDialogo(`<h2>Compartir mi presupuesto</h2>
    <form novalidate>
      <label for="cp1">Contraseña para el archivo <span class="ayuda">Mínimo 8 caracteres. Díctala en persona o por llamada; no la envíes junto con el archivo.</span></label>
      <input id="cp1" name="p" type="password" autocomplete="new-password" autofocus>
      <div class="acciones"><button class="btn">Crear archivo cifrado</button><button type="button" class="btn sec2" data-cerrar>Cancelar</button></div>
    </form><div id="cp-cod"></div>`, {
    onSubmit: async (d, form, dlg) => {
      if ((d.p || '').length < 8) return errorCampo(form.p, 'Usa al menos 8 caracteres.');
      const cif = await cifrar(paquete, d.p, 'presupuesto');
      const r2 = await compartirArchivo(`presupuesto-${e.nombre.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${hoyISO()}.json`, JSON.stringify(cif), 'application/json', 'Presupuesto de Mi Sueldo');
      const codigo = paqueteACodigo(cif);
      dlg.querySelector('#cp-cod').innerHTML = `<p class="aviso verde">${r2 === 'compartido' ? 'Archivo compartido.' : 'Archivo descargado: envíalo por WhatsApp o correo.'}</p>
        <label for="cp-c">También puedes copiar este código cifrado:</label><textarea id="cp-c" rows="4" readonly>${esc(codigo)}</textarea>
        <button type="button" class="btn sec2" data-accion="copiar">Copiar código</button>`;
      return false;
    },
    onAccion: async (a, _el, dlg) => {
      if (a === 'copiar') { try { await navigator.clipboard.writeText(dlg.querySelector('#cp-c').value); toast('Código copiado.'); } catch { dlg.querySelector('#cp-c').select(); } }
    },
  });
}

async function importarPresupuesto(texto) {
  let obj; try { obj = JSON.parse(texto); } catch { toast('El archivo no es válido.'); return; }
  const aplicar = (p) => {
    try { validarPaquetePresupuesto(p); } catch (err) { toast(err.message); return; }
    abrirDialogo(`<h2>Presupuesto de ${esc(p.de)}</h2>
      <p class="chico">Del ${esc(fecha(String(p.fecha).slice(0, 10)))} · por ${esc(PERIODOS[p.periodicidad]?.nombre.toLowerCase() || p.periodicidad)} · ingreso ${mxn(p.ingreso)}</p>
      <table class="tabla"><tbody>${CATEGORIAS.map((c) => `<tr><td>${c.ico} ${esc(c.nombre)}</td><td class="n">${mxn(p.montos[c.id] || 0)}</td></tr>`).join('')}</tbody></table>
      <div class="acciones"><button type="button" class="btn" data-accion="usar">Usar como mi presupuesto</button><button type="button" class="btn sec2" data-accion="perfil">Crear perfil "${esc(p.de)}"</button><button type="button" class="btn sec2" data-cerrar>Solo verlo</button></div>`, {
      onAccion: async (a, _el, dlg) => {
        if (a === 'usar') {
          if (!(await confirmar('Tus montos por categoría se reemplazarán por los de este presupuesto.', { ok: 'Usar' }))) return;
          store.cambiar((s) => { s.presupuesto.montos = { ...p.montos }; s.presupuesto.personalizado = true; s.presupuesto.porcentajes = { ...p.porcentajes }; s.familia.presupuestoCompartido = { de: p.de, fecha: p.fecha }; });
          toast('Presupuesto aplicado.');
        } else if (a === 'perfil') {
          const base = store.obtener();
          const datos = { ...JSON.parse(JSON.stringify(base)), movimientos: [], cuentas: [{ id: 'efectivo', nombre: 'Efectivo', tipo: 'efectivo', saldoInicial: 0 }], metas: [], deudas: [], recurrentes: [], presupuesto: { personalizado: true, porcentajes: p.porcentajes, montos: p.montos } };
          await store.crearPerfil(p.de, datos);
          store.refrescar();
          toast(`Perfil "${p.de}" creado con su presupuesto.`);
        }
        dlg.close();
      },
    });
  };
  if (!esCifrado(obj)) { aplicar(obj); return; }
  abrirDialogo(`<h2>Archivo cifrado</h2><form novalidate><label for="ip">Contraseña que te dieron</label><input id="ip" name="p" type="password" autofocus>
    <div class="acciones"><button class="btn">Abrir</button><button type="button" class="btn sec2" data-cerrar>Cancelar</button></div></form>`, {
    onSubmit: async (d, form, dlg) => {
      let p; try { p = await descifrar(obj, d.p); } catch (err) { return errorCampo(form.p, err.message); }
      dlg.close(); aplicar(p);
    },
  });
}

export { parseMonto };
