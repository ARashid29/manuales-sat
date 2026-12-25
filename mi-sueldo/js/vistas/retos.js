// Retos de ahorro: opcionales y desactivables.
import * as store from '../store.js';
import { mxn, esc, hoyISO, sumarDias, fecha } from '../format.js';
import { toast, confirmar, legal } from '../ui.js';
import { RETOS, semanaActual52, total52, ahorrado52, racha52, rachaDias, logros } from '../retos.js';

export default {
  titulo: 'Retos de ahorro',
  render(e) {
    const r = e.retos, hoy = hoyISO();
    const ls = logros(e, hoy);
    return `<h1>Retos de ahorro</h1>
      <div class="tarjeta">
        <label class="check"><input type="checkbox" id="retos-on" ${r.activos ? 'checked' : ''}> <strong>Activar retos</strong></label>
        <p class="chico">Son opcionales y puedes desactivarlos cuando quieras. Ahorrar poco pero seguido crea el hábito.</p>
      </div>
      ${!r.activos ? '' : `
      <section class="tarjeta">
        <h2>${RETOS.r52.ico} ${RETOS.r52.nombre}</h2><p class="chico">${RETOS.r52.desc}</p>
        ${r.r52 ? (() => {
          const s = semanaActual52(r.r52, hoy), base = r.r52.base || 10, hecho = (r.r52.marcadas || []).includes(s);
          return `<p>Semana <strong>${s}</strong> de 52 · esta semana toca apartar <strong>${mxn(s * base)}</strong>.</p>
            <p>Llevas ${mxn(ahorrado52(r.r52))} de ${mxn(total52(base))} · <svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#local_fire_department"></use></svg> racha: ${racha52(r.r52, hoy)} semana(s)</p>
            <div class="barra-prog"><span class="s-verde" style="width:${ahorrado52(r.r52) / total52(base) * 100}%"></span></div>
            <div class="acciones">${hecho ? '<span class="chip"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#check"></use></svg> Semana cumplida</span>' : `<button type="button" class="btn" data-r52="${s}">Ya aparté ${mxn(s * base)}</button>`}<button type="button" class="btn sec2" data-fin="r52">Terminar reto</button></div>`;
        })() : `<form id="f-r52" class="fila"><label for="r52b" class="sr">Monto base</label><select id="r52b" name="base">${[5, 10, 20, 50].map((b) => `<option value="${b}" ${b === 10 ? 'selected' : ''}>Base ${mxn(b)} (total ${mxn(total52(b))})</option>`).join('')}</select><button class="btn">Empezar</button></form>`}
      </section>
      <section class="tarjeta">
        <h2>${RETOS.sinAntojos.ico} ${RETOS.sinAntojos.nombre}</h2><p class="chico">${RETOS.sinAntojos.desc}</p>
        ${r.sinAntojos ? (() => {
          const dias = r.sinAntojos.dias || {}, racha = rachaDias(dias, hoy);
          const semana = Array.from({ length: 7 }, (_, i) => sumarDias(hoy, i - 6));
          return `<p><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#local_fire_department"></use></svg> Racha: <strong>${racha}</strong> día(s) ${r.sinAntojos.completadas ? `· semanas completadas: ${r.sinAntojos.completadas}` : ''}</p>
            <div class="rejilla" style="grid-template-columns:repeat(7,1fr);gap:.25rem">${semana.map((d) => `<button type="button" class="opcion" style="min-height:56px;padding:.25rem" data-dia="${d}" aria-pressed="${!!dias[d]}" aria-label="${fecha(d)}: ${dias[d] ? 'sin antojos' : 'sin marcar'}">${dias[d] ? '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#check_box"></use></svg>' : '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#check_box_outline_blank"></use></svg>'}<span class="chico">${d.slice(8)}</span></button>`).join('')}</div>
            <div class="acciones"><button type="button" class="btn sec2" data-fin="sinAntojos">Terminar reto</button></div>`;
        })() : '<button type="button" class="btn" data-iniciar="sinAntojos">Empezar</button>'}
      </section>
      <section class="tarjeta">
        <h2>${RETOS.redondeo.ico} ${RETOS.redondeo.nombre}</h2><p class="chico">${RETOS.redondeo.desc}</p>
        <label class="check"><input type="checkbox" id="red-on" ${r.redondeo?.activo ? 'checked' : ''}> Redondear mis gastos nuevos</label>
        <p>Acumulado para apartar: <strong>${mxn(r.redondeo?.acumulado || 0)}</strong></p>
        ${(r.redondeo?.acumulado || 0) > 0 ? '<button type="button" class="btn sec2" data-apartar>Ya lo aparté (reiniciar)</button>' : ''}
      </section>`}
      <section class="tarjeta"><h2>Logros</h2>
        <ul class="lista">${ls.map((x) => `<li style="${x.ok ? '' : 'opacity:.55'}"><span aria-hidden="true" style="font-size:1.5rem">${x.ok ? x.ico : '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#lock"></use></svg>'}</span><span class="crece">${esc(x.nombre)}</span><span class="sr">${x.ok ? 'logrado' : 'pendiente'}</span></li>`).join('')}</ul>
      </section>
      ${legal()}`;
  },
  montar(raiz) {
    raiz.querySelector('#retos-on').addEventListener('change', (ev) => store.cambiar((s) => { s.retos.activos = ev.target.checked; }));
    raiz.querySelector('#red-on')?.addEventListener('change', (ev) => store.cambiar((s) => { s.retos.redondeo = { ...(s.retos.redondeo || {}), activo: ev.target.checked, acumulado: s.retos.redondeo?.acumulado || 0 }; }));
    raiz.querySelector('#f-r52')?.addEventListener('submit', (ev) => { ev.preventDefault(); store.cambiar((s) => { s.retos.r52 = { inicio: hoyISO(), base: +ev.target.base.value, marcadas: [] }; }); toast('¡Reto iniciado! Semana 1.'); });
    raiz.addEventListener('click', async (ev) => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.r52) { store.cambiar((s) => { s.retos.r52.marcadas.push(+b.dataset.r52); }); toast('¡Muy bien! Una semana más.'); }
      else if (b.dataset.iniciar === 'sinAntojos') store.cambiar((s) => { s.retos.sinAntojos = { inicio: hoyISO(), dias: {}, completadas: 0 }; });
      else if (b.dataset.dia) store.cambiar((s) => {
        const sa = s.retos.sinAntojos, d = b.dataset.dia;
        if (sa.dias[d]) delete sa.dias[d]; else sa.dias[d] = true;
        if (!sa.dias[d]) return;
        if (rachaDias(sa.dias, hoyISO()) % 7 === 0) { sa.completadas = (sa.completadas || 0) + 1; toast('¡Completaste una semana sin antojos!'); }
      });
      else if (b.dataset.fin) { if (await confirmar('Se borrará el avance de este reto.', { ok: 'Terminar' })) store.cambiar((s) => { s.retos[b.dataset.fin] = null; }); }
      else if (b.hasAttribute('data-apartar')) store.cambiar((s) => { s.retos.redondeo.acumulado = 0; });
    });
  },
};
