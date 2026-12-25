// Foto de ticket → gastos «Por clasificar». El usuario decide después a qué categoría va cada parte.
import * as store from '../store.js';
import { mxn, esc, fecha, hoyISO, parseMonto, uid } from '../format.js';
import { abrirDialogo, toast, botonArchivos } from '../ui.js';
import { CATEGORIAS, CATEGORIA_PENDIENTE } from '../presupuesto.js';
import { leerTicket } from '../ticket.js';
import { categorizar, aprenderRegla } from '../csv.js';

const ICO = (n) => `<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#${n}"></use></svg>`;
const MAX_RENGLONES = 80;
const opcionesCat = (sel) => [CATEGORIA_PENDIENTE, ...CATEGORIAS].map((c) => `<option value="${esc(c.id)}" ${c.id === sel ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('');
const r2 = (n) => Math.round(n * 100) / 100;

export const pendientes = (e) => e.movimientos.filter((m) => m.tipo === 'gasto' && m.categoria === CATEGORIA_PENDIENTE.id);

/** Tarjeta para tomar o elegir la foto del ticket. */
export function tarjetaTicket() {
  return `<section class="tarjeta" aria-labelledby="t-ticket"><h2 id="t-ticket">${ICO('receipt')} Registrar un ticket con foto</h2>
    <p class="chico">Toma foto a tu ticket: la app lee el total y cada artículo, y los deja <strong>por clasificar</strong> hasta que decidas a qué categoría va cada parte. Ya cuentan en lo que gastaste.</p>
    <div class="acciones">
      <button type="button" class="btn" data-tk="tk-camara">${ICO('phone_iphone')} Tomar foto</button><input id="tk-camara" type="file" accept="image/*" capture="environment" hidden>
      <button type="button" class="btn sec2" data-tk="tk-galeria">${ICO('upload_file')} Elegir foto</button><input id="tk-galeria" type="file" accept="image/*" hidden>
      <button type="button" class="btn sec2" id="tk-manual">${ICO('edit')} Escribir a mano</button>
    </div>
    ${botonArchivos()}
    <p class="chico detalle">La foto se lee en tu dispositivo con Tesseract.js (código abierto) y no se guarda ni se envía. La primera vez se descargan unos 6 MB del lector desde esta misma app; después funciona sin internet. Revisa los montos: en papel térmico borroso puede equivocarse.</p>
  </section>`;
}

/** Lista de gastos por clasificar, agrupados por ticket. */
export function seccionPendientes(e) {
  const lista = pendientes(e);
  if (!lista.length) return '';
  const total = r2(lista.reduce((a, m) => a + (m.miParte ?? m.monto), 0));
  const grupos = new Map();
  for (const m of lista) { const k = m.ticket || m.id; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(m); }
  return `<section class="tarjeta" id="pendientes" aria-labelledby="t-pend"><h2 id="t-pend">${ICO('help')} Por clasificar · ${mxn(total)}</h2>
    <p class="chico">${lista.length} gasto(s) que ya cuentan en lo que gastaste, pero aún no están en ninguna categoría de tu presupuesto. Elige la categoría de cada uno y guarda. Usa «Dividir» si una parte va en otra categoría.</p>
    <form id="f-pend" novalidate>
    ${[...grupos.values()].map((g) => `<div class="grupo-ticket"><h3 class="chico">${esc(g[0].comercio || 'Ticket')} · ${fecha(g[0].fecha)} · ${mxn(r2(g.reduce((a, m) => a + m.monto, 0)))}</h3>
      <ul class="lista">${g.map((m) => {
        const sug = categorizar(m.articulo || m.nota || '', 'gasto', e.reglas);
        const pre = sug && sug !== 'otros' ? sug : CATEGORIA_PENDIENTE.id;
        return `<li style="flex-wrap:wrap"><div class="crece col"><strong>${esc(m.articulo || m.nota || 'Gasto')}</strong>${pre !== CATEGORIA_PENDIENTE.id ? '<span class="chico">Sugerida por tus reglas</span>' : ''}</div>
          <span class="monto neg">${mxn(m.monto)}</span>
          <div style="flex-basis:100%;display:flex;gap:.5rem;align-items:center"><label class="sr" for="pc-${esc(m.id)}">Categoría de ${esc(m.articulo || m.nota || 'gasto')}</label>
            <select id="pc-${esc(m.id)}" name="${esc(m.id)}" style="flex:1;min-height:44px">${opcionesCat(pre)}</select>
            <button type="button" class="btn sec2 chico2" data-dividir="${esc(m.id)}">Dividir</button></div></li>`;
      }).join('')}</ul></div>`).join('')}
      <div class="acciones"><button class="btn">Guardar clasificación</button></div>
    </form></section>`;
}

/** Diálogo para revisar lo leído del ticket y guardarlo como gastos (por clasificar por omisión). */
function revisarTicket(datos, { foto = null, textoLeido = '' } = {}) {
  const e = store.obtener();
  const cuentaDef = (e.cuentas.find((c) => c.tipo === 'debito') || e.cuentas[0])?.id;
  let filas = (datos.items.length ? datos.items : [{ nombre: 'Compra', monto: datos.total || 0 }]).slice(0, MAX_RENGLONES).map((x) => ({ ...x, cat: CATEGORIA_PENDIENTE.id, incluir: true }));
  if (datos.diferencia > 0.009 && datos.items.length) filas.push({ nombre: 'Resto del ticket', monto: datos.diferencia, cat: CATEGORIA_PENDIENTE.id, incluir: true });
  const urlFoto = foto ? URL.createObjectURL(foto) : null;
  const fila = (f, i) => `<li style="flex-wrap:wrap;gap:.4rem">
      <input type="checkbox" data-incl="${i}" ${f.incluir ? 'checked' : ''} aria-label="Incluir renglón ${i + 1}">
      <input data-nom="${i}" value="${esc(f.nombre)}" maxlength="40" aria-label="Artículo ${i + 1}" style="flex:1 1 9rem;min-width:0">
      <input data-mon="${i}" value="${f.monto > 0 ? f.monto : ''}" placeholder="0.00" inputmode="decimal" aria-label="Monto del artículo ${i + 1}" style="flex:0 0 6.5rem;text-align:right">
      <select data-cat="${i}" aria-label="Categoría del artículo ${i + 1}" style="flex:1 1 100%;min-height:44px">${opcionesCat(f.cat)}</select></li>`;
  abrirDialogo(`
    <h2>Revisa tu ticket</h2>
    ${urlFoto ? `<details><summary>Ver la foto</summary><img src="${urlFoto}" alt="Foto del ticket" style="max-width:100%;max-height:50vh;object-fit:contain;margin-top:.5rem"></details>` : ''}
    <form novalidate>
      <div class="rejilla">
        <div><label for="tk-com">Comercio</label><input id="tk-com" name="comercio" maxlength="40" value="${esc(datos.comercio || '')}" placeholder="Ej. Tienda"></div>
        <div><label for="tk-fec">Fecha</label><input id="tk-fec" name="fecha" type="date" value="${esc(datos.fecha || hoyISO())}"></div>
        <div><label for="tk-cta">Cuenta</label><select id="tk-cta" name="cuentaId">${e.cuentas.map((c) => `<option value="${esc(c.id)}" ${c.id === cuentaDef ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('')}</select></div>
        <div><label for="tk-tot">Total del ticket</label><input id="tk-tot" name="total" inputmode="decimal" value="${datos.total ?? ''}" placeholder="Ej. 245.50"></div>
      </div>
      <h3 style="margin-top:1rem">Artículos</h3>
      <p class="chico">Quedan «Por clasificar» salvo que elijas su categoría ahora. Quita la marca de lo que no quieras guardar.</p>
      <ul class="lista" id="tk-filas">${filas.map(fila).join('')}</ul>
      <div class="acciones"><button type="button" class="btn sec2 chico2" data-accion="agregar">+ Agregar renglón</button><button type="button" class="btn sec2 chico2" data-accion="resto" id="tk-resto" hidden>Agregar la diferencia</button></div>
      <p id="tk-res" class="aviso info" aria-live="polite"></p>
      ${textoLeido ? `<details class="detalle"><summary>Texto que leyó la app</summary><pre id="tk-txt" style="white-space:pre-wrap;font-size:.85rem"></pre></details>` : ''}
      <div class="acciones"><button class="btn" id="tk-ok">Guardar gastos</button><button type="button" class="btn sec2" data-cerrar>Cancelar</button></div>
    </form>`, {
    alCerrar: () => { if (urlFoto) URL.revokeObjectURL(urlFoto); },
    alAbrir: (dlg) => {
      if (textoLeido) dlg.querySelector('#tk-txt').textContent = textoLeido; // texto del OCR siempre como texto
      const ul = dlg.querySelector('#tk-filas'), res = dlg.querySelector('#tk-res'), ok = dlg.querySelector('#tk-ok'), resto = dlg.querySelector('#tk-resto');
      const revisar = () => {
        const total = parseMonto(dlg.querySelector('#tk-tot').value);
        const sel = filas.filter((f) => f.incluir);
        const malos = sel.some((f) => !(f.monto > 0));
        const suma = r2(sel.reduce((a, f) => a + (f.monto > 0 ? f.monto : 0), 0));
        const dif = r2((total || 0) - suma);
        resto.hidden = !(total > 0 && dif > 0.009);
        if (!(total > 0) && !suma) { res.className = 'aviso info'; res.textContent = 'Escribe el total del ticket y el monto de cada artículo.'; ok.disabled = true; return; }
        if (malos) { res.className = 'aviso rojo'; res.textContent = 'Algún renglón tiene un monto vacío o no válido.'; ok.disabled = true; return; }
        if (!sel.length) { res.className = 'aviso amarillo'; res.textContent = 'Marca al menos un renglón para guardar.'; ok.disabled = true; return; }
        if (!(total > 0)) { res.className = 'aviso amarillo'; res.textContent = `Los artículos suman ${mxn(suma)}. Escribe el total del ticket para revisar que cuadre.`; ok.disabled = true; return; }
        if (Math.abs(dif) <= 0.009) { res.className = 'aviso verde'; res.textContent = `Cuadra: ${sel.length} renglón(es) suman ${mxn(suma)}, igual al total.`; ok.disabled = false; return; }
        res.className = 'aviso amarillo';
        res.textContent = dif > 0 ? `Faltan ${mxn(dif)}: los artículos suman ${mxn(suma)} y el total es ${mxn(total)}. Corrige un monto o agrega la diferencia.` : `Sobran ${mxn(-dif)}: los artículos suman ${mxn(suma)} y el total es ${mxn(total)}. Corrige un monto o quita un renglón.`;
        ok.disabled = true;
      };
      dlg._filas = (accion) => {
        if (filas.length >= MAX_RENGLONES) return;
        const total = parseMonto(dlg.querySelector('#tk-tot').value) || 0;
        const suma = filas.filter((f) => f.incluir).reduce((a, f) => a + (f.monto > 0 ? f.monto : 0), 0);
        filas.push(accion === 'resto' ? { nombre: 'Resto del ticket', monto: r2(total - suma), cat: CATEGORIA_PENDIENTE.id, incluir: true } : { nombre: '', monto: '', cat: CATEGORIA_PENDIENTE.id, incluir: true });
        ul.insertAdjacentHTML('beforeend', fila(filas[filas.length - 1], filas.length - 1));
        ul.lastElementChild.querySelector(accion === 'resto' ? 'select' : '[data-nom]').focus();
        revisar();
      };
      dlg.addEventListener('input', (ev) => {
        const t = ev.target, d = t.dataset;
        if (d.nom !== undefined) filas[+d.nom].nombre = t.value;
        else if (d.mon !== undefined) filas[+d.mon].monto = parseMonto(t.value);
        revisar();
      });
      dlg.addEventListener('change', (ev) => {
        const t = ev.target, d = t.dataset;
        if (d.incl !== undefined) filas[+d.incl].incluir = t.checked;
        if (d.cat !== undefined) filas[+d.cat].cat = t.value;
        revisar();
      });
      revisar();
    },
    onAccion: (a, _el, dlg) => { if (a === 'agregar' || a === 'resto') dlg._filas(a); },
    onSubmit: (d, _f, dlg) => {
      if (dlg.querySelector('#tk-ok').disabled) return false;
      const fechaT = /^\d{4}-\d{2}-\d{2}$/.test(d.fecha) ? d.fecha : hoyISO();
      const comercio = (d.comercio || '').trim().slice(0, 40);
      const cats = new Set([CATEGORIA_PENDIENTE.id, ...CATEGORIAS.map((c) => c.id)]);
      const ticket = 'tk-' + uid();
      const sel = filas.filter((f) => f.incluir && f.monto > 0);
      store.cambiar((s) => {
        const cuentaId = s.cuentas.some((c) => c.id === d.cuentaId) ? d.cuentaId : s.cuentas[0]?.id;
        for (const f of sel) {
          const articulo = (f.nombre || 'Artículo').trim().slice(0, 40);
          s.movimientos.push({ id: uid(), tipo: 'gasto', monto: r2(f.monto), categoria: cats.has(f.cat) ? f.cat : CATEGORIA_PENDIENTE.id, fecha: fechaT, cuentaId, nota: comercio ? `${comercio}: ${articulo}` : articulo, articulo, comercio, ticket });
        }
      });
      const pend = sel.filter((f) => f.cat === CATEGORIA_PENDIENTE.id).length;
      toast(`Se guardaron ${sel.length} gasto(s)${pend ? `; ${pend} quedan por clasificar` : ''}.`, { accion: 'Deshacer', fn: () => store.cambiar((s) => { s.movimientos = s.movimientos.filter((m) => m.ticket !== ticket); }) });
    },
  });
}

/** Diálogo de avance mientras se lee la foto. */
async function procesarFoto(archivo) {
  let cancelado = false;
  const control = new AbortController();
  const dlg = abrirDialogo(`<h2>Leyendo tu ticket</h2>
    <p id="tk-etapa" aria-live="polite">Preparando la foto…</p>
    <progress id="tk-prog" max="100" value="0" style="width:100%"></progress>
    <p class="chico">La primera vez se descarga el lector (unos 6 MB). La foto no sale de tu dispositivo.</p>
    <div class="acciones"><button type="button" class="btn sec2" data-cerrar>Cancelar</button></div>`, { alCerrar: () => { cancelado = true; control.abort(); } });
  try {
    const { leerTextoDeFoto } = await import('../ocr.js');
    const texto = await leerTextoDeFoto(archivo, (p, etapa) => {
      const prog = dlg.querySelector('#tk-prog'); if (!prog) return;
      prog.value = Math.round(p * 100); dlg.querySelector('#tk-etapa').textContent = `${etapa}… ${Math.round(p * 100)} %`;
    }, control.signal);
    if (cancelado) return;
    dlg.close();
    const datos = leerTicket(texto);
    if (!datos.total && !datos.items.length) toast('No pudimos leer montos en la foto. Escríbelos a mano mientras ves la foto.');
    revisarTicket(datos, { foto: archivo, textoLeido: texto });
  } catch (err) {
    if (cancelado) return;
    if (dlg.open) dlg.close();
    toast(err?.message && err.message.length < 120 ? err.message : 'No se pudo leer la foto. Escribe los montos a mano.');
    revisarTicket({ comercio: '', fecha: hoyISO(), total: null, items: [], diferencia: null }, { foto: archivo });
  }
}

function dividir(id) {
  const m = store.obtener().movimientos.find((x) => x.id === id);
  if (!m) return;
  abrirDialogo(`<h2>Dividir gasto</h2>
    <p><strong>${esc(m.articulo || m.nota || 'Gasto')}</strong> · ${mxn(m.monto)}</p>
    <form novalidate>
      <label for="dv-m">¿Cuánto va en otra categoría?</label><input id="dv-m" name="monto" inputmode="decimal" autofocus placeholder="Ej. 50">
      <label for="dv-c">Categoría de esa parte</label><select id="dv-c" name="cat">${opcionesCat(CATEGORIA_PENDIENTE.id)}</select>
      <p class="chico" id="dv-res" aria-live="polite">El resto se queda en este gasto.</p>
      <div class="acciones"><button class="btn">Dividir</button><button type="button" class="btn sec2" data-cerrar>Cancelar</button></div>
    </form>`, {
    alAbrir: (dlg) => dlg.querySelector('#dv-m').addEventListener('input', (ev) => {
      const v = parseMonto(ev.target.value);
      dlg.querySelector('#dv-res').textContent = v > 0 && v < m.monto ? `Quedan ${mxn(r2(m.monto - v))} en este gasto y ${mxn(v)} en el nuevo.` : `Escribe un monto mayor a 0 y menor a ${mxn(m.monto)}.`;
    }),
    onSubmit: (d, form) => {
      const v = parseMonto(d.monto);
      if (!(v > 0 && v < m.monto)) { form.monto.setAttribute('aria-invalid', 'true'); form.monto.focus(); return false; }
      const cat = [CATEGORIA_PENDIENTE, ...CATEGORIAS].some((c) => c.id === d.cat) ? d.cat : CATEGORIA_PENDIENTE.id;
      store.cambiar((s) => {
        const x = s.movimientos.find((y) => y.id === id); if (!x) return;
        x.monto = r2(x.monto - v);
        s.movimientos.push({ ...x, id: uid(), monto: r2(v), categoria: cat });
      });
      toast('Gasto dividido. La suma sigue siendo la misma.');
    },
  });
}

/** Conecta los eventos de la tarjeta de ticket y de la lista de pendientes (llamar en montar). */
export function montarTickets(raiz) {
  for (const id of ['#tk-camara', '#tk-galeria']) {
    raiz.querySelector(id)?.addEventListener('change', (ev) => { const f = ev.target.files?.[0]; ev.target.value = ''; if (f) procesarFoto(f); });
  }
  raiz.querySelector('#tk-manual')?.addEventListener('click', () => revisarTicket({ comercio: '', fecha: hoyISO(), total: null, items: [], diferencia: null }));
  raiz.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-dividir], [data-tk]'); if (!b) return;
    if (b.dataset.tk) raiz.querySelector('#' + b.dataset.tk)?.click(); else dividir(b.dataset.dividir);
  });
  raiz.querySelector('#f-pend')?.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const d = Object.fromEntries(new FormData(ev.target));
    const validas = new Set(CATEGORIAS.map((c) => c.id));
    let n = 0;
    store.cambiar((s) => {
      for (const [id, cat] of Object.entries(d)) {
        if (!validas.has(cat)) continue;
        const m = s.movimientos.find((x) => x.id === id && x.categoria === CATEGORIA_PENDIENTE.id);
        if (!m) continue;
        m.categoria = cat; n++;
        if (m.articulo && !/^(resto del ticket|art[ií]culo|compra)$/i.test(m.articulo)) aprenderRegla(s.reglas, m.articulo, cat);
      }
    });
    toast(n ? `Clasificaste ${n} gasto(s). La app aprenderá para la próxima.` : 'Elige una categoría para al menos un gasto.');
  });
}
