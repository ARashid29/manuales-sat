// Metas de ahorro y fondo de emergencia.
import * as store from '../store.js';
import { mxn, esc, fecha, hoyISO, parseMonto, uid, redondear, sumarMeses } from '../format.js';
import { abrirDialogo, toast, confirmar, errorCampo, vacio, legal, porque } from '../ui.js';
import { aportacionSugerida, metaAtrasada, gastoMensualPromedio, fondoEmergencia } from '../finanzas.js';
import { nombrePeriodo } from '../periodos.js';
import { totalesPorGrupo } from '../presupuesto.js';
import { resumenPeriodo } from '../resumen.js';
import { PERIODOS } from '../fiscal.js';

export function subnavMetas(activa) {
  return `<nav class="segmentado" aria-label="Secciones de metas" style="margin-bottom:1rem">
    ${[['metas', 'Metas'], ['deudas', 'Deudas'], ['credito', 'Crédito']].map(([r, t]) => `<a href="#/${r}" ${activa === r ? 'aria-current="page"' : ''}>${t}</a>`).join('')}
  </nav>`;
}

export default {
  titulo: 'Metas de ahorro',
  render(e, _p, ctx) {
    const hoy = hoyISO(), per = nombrePeriodo(e.config.periodicidad);
    const r = resumenPeriodo(e, ctx.fiscal, hoy);
    const promedio = gastoMensualPromedio(e.movimientos, hoy);
    const baseMes = promedio ?? (totalesPorGrupo(r.presupuesto).necesidades * PERIODOS[e.config.periodicidad].porMes);
    const fe = fondoEmergencia(baseMes);
    const tieneFE = e.metas.some((m) => m.tipo === 'emergencia');
    return `
      ${subnavMetas('metas')}
      <div class="fila"><h1>Metas de ahorro</h1><button type="button" class="btn chico2" id="nueva-meta">+ Nueva meta</button></div>
      ${e.metas.length ? e.metas.map((m) => {
        const p = m.monto ? Math.min(100, (m.ahorrado || 0) / m.monto * 100) : 0;
        const sug = aportacionSugerida(m, e.config.periodicidad, hoy);
        const lista = (m.ahorrado || 0) >= m.monto;
        return `<article class="tarjeta">
          <div class="fila"><h2 style="margin:0">${m.tipo === 'emergencia' ? '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#shield"></use></svg>' : '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#flag"></use></svg>'} ${esc(m.nombre)}</h2><button class="icono-btn" type="button" data-editar="${esc(m.id)}" aria-label="Editar ${esc(m.nombre)}"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#edit"></use></svg></button></div>
          <p class="monto" style="font-size:1.25rem;margin:.5rem 0">${mxn(m.ahorrado || 0)} <span class="chico">de ${mxn(m.monto)}</span></p>
          <div class="barra-prog" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(p)}" aria-label="Avance de ${esc(m.nombre)}"><span class="s-verde" style="width:${p}%"></span></div>
          <p class="chico" style="margin-top:.5rem">${lista ? '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#celebration"></use></svg> ¡Meta cumplida! Felicidades.' : `${m.fecha ? `Para el ${fecha(m.fecha)}: aparta <strong>${mxn(sug)}</strong> por ${per}.` : 'Sin fecha límite.'}`}</p>
          ${!lista && m.fecha ? porque('Por qué esta aportación', `<p>Te faltan ${mxn(Math.max(0, m.monto - (m.ahorrado || 0)))}. Lo dividimos entre los pagos (${per}s) que quedan hasta el ${fecha(m.fecha)}: así llegas justo a tiempo sin apartar de más.</p>`) : ''}
          ${metaAtrasada(m, hoy) ? '<p class="aviso amarillo">Va un poco atrasada. Puedes aumentar tu aportación o mover la fecha; lo importante es seguir.</p>' : ''}
          ${!lista ? `<div class="acciones"><button type="button" class="btn chico2" data-abonar="${esc(m.id)}" data-sug="${sug}">+ Abonar</button><button type="button" class="btn chico2 sec2" data-retirar="${esc(m.id)}">Retirar</button></div>` : ''}
        </article>`;
      }).join('') : `<div class="tarjeta">${vacio('<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#flag"></use></svg>', 'Aún no tienes metas', 'Una meta con fecha te dice cuánto apartar cada pago. Empieza por tu fondo de emergencia.')}</div>`}
      <section class="tarjeta">
        <h2><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#shield"></use></svg> Fondo de emergencia recomendado</h2>
        <p>Es dinero para imprevistos (enfermedad, perder el empleo, una reparación). Se recomienda tener de 3 a 6 meses de tus gastos.</p>
        ${porque('Por qué de 3 a 6 meses', `<p>Es el tiempo que suele tomar resolver una emergencia grande, como encontrar un nuevo empleo. Multiplicamos tu gasto mensual ${promedio !== null ? `promedio de los últimos meses completos (${mxn(promedio)})` : 'estimado con tu presupuesto de necesidades'} por 3 (mínimo) y por 6 (ideal). Guárdalo donde puedas sacarlo rápido y sin penalización.</p>`)}
        <div class="rejilla"><div><span class="sec">Mínimo (3 meses)</span><div class="monto">${mxn(fe.minimo)}</div></div><div><span class="sec">Ideal (6 meses)</span><div class="monto">${mxn(fe.ideal)}</div></div></div>
        <p class="chico">${promedio !== null ? `Calculado con tu gasto promedio mensual: ${mxn(promedio)}.` : 'Calculado con tu presupuesto de necesidades (aún no hay meses completos de gastos).'}</p>
        ${!tieneFE && fe.minimo > 0 ? `<button type="button" class="btn" id="crear-fe" data-monto="${fe.minimo}">Crear meta de fondo de emergencia</button>` : ''}
      </section>
      ${legal()}`;
  },
  montar(raiz) {
    raiz.addEventListener('click', (ev) => {
      const b = ev.target.closest('button'); if (!b) return;
      const e = store.obtener();
      if (b.id === 'nueva-meta') editarMeta();
      else if (b.id === 'crear-fe') editarMeta({ nombre: 'Fondo de emergencia', monto: +b.dataset.monto, tipo: 'emergencia', fecha: sumarMeses(hoyISO(), 12) }, true);
      else if (b.dataset.editar) editarMeta(e.metas.find((m) => m.id === b.dataset.editar));
      else if (b.dataset.abonar) movimientoMeta(e.metas.find((m) => m.id === b.dataset.abonar), +1, +b.dataset.sug);
      else if (b.dataset.retirar) movimientoMeta(e.metas.find((m) => m.id === b.dataset.retirar), -1);
    });
  },
};

function editarMeta(m = null, nueva = false) {
  const existe = m && !nueva;
  abrirDialogo(`
    <h2>${existe ? 'Editar meta' : 'Nueva meta'}</h2>
    <form novalidate>
      <label for="mt-n">¿Para qué ahorras?</label><input id="mt-n" name="nombre" value="${esc(m?.nombre || '')}" placeholder="Ej. Vacaciones, enganche, laptop" maxlength="50" autofocus>
      <label for="mt-m">Monto de la meta</label><input id="mt-m" name="monto" inputmode="decimal" value="${m?.monto || ''}" placeholder="Ej. 20,000">
      <label for="mt-f">¿Para cuándo? <span class="ayuda">Opcional. Con fecha te decimos cuánto apartar cada pago.</span></label><input id="mt-f" name="fecha" type="date" min="${hoyISO()}" value="${m?.fecha || ''}">
      ${!existe ? '<label for="mt-a">¿Ya tienes algo ahorrado? <span class="ayuda">Opcional</span></label><input id="mt-a" name="ahorrado" inputmode="decimal" placeholder="0">' : ''}
      <div class="acciones"><button class="btn">Guardar</button><button type="button" class="btn sec2" data-cerrar>Cancelar</button>${existe ? '<button type="button" class="btn borrar" data-accion="borrar"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#delete"></use></svg> Borrar meta</button>' : ''}</div>
    </form>`, {
    onSubmit: (d, form) => {
      const monto = parseMonto(d.monto);
      if (!d.nombre.trim()) return errorCampo(form.nombre, 'Escribe para qué es la meta.');
      if (!(monto > 0)) return errorCampo(form.monto, 'Escribe un monto mayor a cero.');
      if (d.fecha && d.fecha <= hoyISO()) return errorCampo(form.fecha, 'Elige una fecha futura.');
      store.cambiar((s) => {
        if (existe) Object.assign(s.metas.find((x) => x.id === m.id), { nombre: d.nombre.trim(), monto, fecha: d.fecha || null });
        else s.metas.push({ id: uid(), nombre: d.nombre.trim(), monto, fecha: d.fecha || null, ahorrado: parseMonto(d.ahorrado) || 0, creada: hoyISO(), tipo: m?.tipo || 'meta' });
      });
      toast(existe ? 'Meta actualizada.' : '¡Meta creada! Vas por buen camino.');
    },
    onAccion: async (a, _el, dlg) => {
      if (a === 'borrar' && await confirmar('Se borrará la meta. Tus movimientos se conservan.', { ok: 'Borrar', peligro: true })) {
        store.cambiar((s) => { s.metas = s.metas.filter((x) => x.id !== m.id); }); dlg.close();
      }
    },
  });
}

function movimientoMeta(m, signo, sugerido = 0) {
  const e = store.obtener();
  abrirDialogo(`
    <h2>${signo > 0 ? 'Abonar a' : 'Retirar de'} "${esc(m.nombre)}"</h2>
    <form novalidate>
      <label for="ab-m">Monto</label><input id="ab-m" name="monto" class="input-monto" inputmode="decimal" value="${sugerido || ''}" autofocus>
      <label class="check"><input type="checkbox" name="registrar" checked> Registrarlo también en mis movimientos</label>
      <label for="ab-c">Cuenta</label><select id="ab-c" name="cuentaId">${e.cuentas.filter((c) => c.tipo !== 'credito').map((c) => `<option value="${esc(c.id)}">${esc(c.nombre)}</option>`).join('')}</select>
      <div class="acciones"><button class="btn">${signo > 0 ? 'Abonar' : 'Retirar'}</button><button type="button" class="btn sec2" data-cerrar>Cancelar</button></div>
    </form>`, {
    onSubmit: (d, form) => {
      const monto = parseMonto(d.monto);
      if (!(monto > 0)) return errorCampo(form.monto, 'Escribe un monto mayor a cero.');
      if (signo < 0 && monto > (m.ahorrado || 0)) return errorCampo(form.monto, `Solo tienes ${mxn(m.ahorrado || 0)} en esta meta.`);
      store.cambiar((s) => {
        const meta = s.metas.find((x) => x.id === m.id);
        meta.ahorrado = redondear((meta.ahorrado || 0) + signo * monto);
        if (d.registrar) s.movimientos.push({ id: uid(), tipo: signo > 0 ? 'gasto' : 'ingreso', categoria: signo > 0 ? 'ahorro' : 'otros_ingresos', monto, fecha: hoyISO(), cuentaId: d.cuentaId, nota: `${signo > 0 ? 'Ahorro para' : 'Retiro de'} ${meta.nombre}` });
      });
      toast(signo > 0 ? `¡Bien! Abonaste ${mxn(monto)}.` : 'Retiro registrado.');
    },
  });
}
