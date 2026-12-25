// Gastos hormiga y suscripciones con "esto te cuesta $X al año" y "lo quiero reducir".
import * as store from '../store.js';
import { mxn, esc, hoyISO, fecha } from '../format.js';
import { toast, vacio, legal } from '../ui.js';
import { detectarHormiga, detectarSuscripciones } from '../hormiga.js';
import { tarjetaTicket, seccionPendientes, montarTickets } from './tickets.js';

let umbral = 150;

function item(x, tipo, reducidos) {
  const ya = reducidos.has(x.clave);
  return `<li style="flex-wrap:wrap"><div class="crece col"><strong>${esc(x.nombre)}</strong>
    <span class="chico">${tipo === 'h' ? `${x.veces} veces en 30 días · ${mxn(x.promedio)} en promedio` : `${mxn(x.monto)} ${x.origen === 'recurrente' ? '(recurrente)' : '(se repite cada mes)'}`}</span></div>
    <div class="col" style="text-align:right"><span class="monto neg">${mxn(x.anual)}</span><span class="chico">al año</span></div>
    <div style="flex-basis:100%">
      <p class="chico" style="margin:.25rem 0">Esto te cuesta <strong>${mxn(x.anual)} al año</strong>. Si lo reduces a la mitad, ahorras ${mxn(x.anual / 2)}.</p>
      ${ya ? '<span class="chip"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#check"></use></svg> Lo quieres reducir</span> <button type="button" class="btn chico2 sec2" data-quitar="' + esc(x.clave) + '">Ya no</button>'
        : `<button type="button" class="btn chico2" data-reducir="${esc(x.clave)}" data-nombre="${esc(x.nombre)}" data-anual="${x.anual}">Lo quiero reducir</button>`}
    </div></li>`;
}

export default {
  titulo: 'Gastos hormiga',
  render(e) {
    const hoy = hoyISO();
    const h = detectarHormiga(e.movimientos, hoy, { umbral });
    const s = detectarSuscripciones(e.movimientos, e.recurrentes, hoy);
    const red = new Set(e.reducir.map((r) => r.clave));
    const totalRed = e.reducir.reduce((a, r) => a + r.anual / 2, 0);
    return `<h1>Gastos hormiga</h1>
      <p class="sec">Son gastos pequeños y frecuentes (un café, un antojo, una recarga) que casi no se notan pero suman mucho. No se trata de dejarlos, sino de decidir.</p>
      ${seccionPendientes(e)}
      ${tarjetaTicket()}
      <form class="tarjeta" id="f-umbral"><label for="umb">Considerar como "pequeño" hasta</label>
        <select id="umb" name="u">${[50, 100, 150, 200, 300].map((v) => `<option value="${v}" ${v === umbral ? 'selected' : ''}>${mxn(v)}</option>`).join('')}</select></form>
      ${e.reducir.length ? `<div class="aviso verde">Marcaste ${e.reducir.length} gasto(s) para reducir. Si los bajas a la mitad, ahorras unos <strong>${mxn(totalRed)} al año</strong>. ¡Puedes crear una meta con ese dinero!</div>` : ''}
      <section class="tarjeta"><h2>Gastos pequeños frecuentes</h2>
        ${h.length ? `<ul class="lista">${h.map((x) => item(x, 'h', red)).join('')}</ul>` : vacio('<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#search"></use></svg>', 'No encontramos gastos hormiga', 'Aparecen cuando un gasto pequeño se repite 4 veces o más en un mes. Sigue registrando y revisa aquí en unos días.')}
      </section>
      <section class="tarjeta"><h2>Suscripciones y cargos que se repiten</h2>
        ${s.length ? `<ul class="lista">${s.map((x) => item(x, 's', red)).join('')}</ul>` : vacio('<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#subscriptions"></use></svg>', 'Sin suscripciones detectadas', 'Agrega tus suscripciones como gasto recurrente o importa tu estado de cuenta para detectarlas.')}
      </section>
      ${e.reducir.length ? `<section class="tarjeta"><h2>Lo que quieres reducir</h2><ul class="lista">${e.reducir.map((r) => `<li><span class="crece">${esc(r.nombre)}<br><span class="chico">desde ${fecha(r.fecha)}</span></span><span class="monto">${mxn(r.anual)}/año</span></li>`).join('')}</ul></section>` : ''}
      ${legal()}`;
  },
  montar(raiz) {
    montarTickets(raiz);
    raiz.querySelector('#umb').addEventListener('change', (ev) => { umbral = +ev.target.value; store.refrescar(); });
    raiz.addEventListener('click', (ev) => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.reducir) { store.cambiar((s) => { s.reducir.push({ clave: b.dataset.reducir, nombre: b.dataset.nombre, anual: +b.dataset.anual, fecha: hoyISO() }); }); toast('¡Buena decisión! Cada peso cuenta.'); }
      else if (b.dataset.quitar) store.cambiar((s) => { s.reducir = s.reducir.filter((r) => r.clave !== b.dataset.quitar); });
    });
  },
};
