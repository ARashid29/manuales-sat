// Tablero: lo que queda hasta el próximo pago, gasto diario, semáforo por categoría, tendencia y alertas.
import * as store from '../store.js';
import { mxn, esc, fecha, hoyISO, sumarDias, sumarMeses, mesClave, nombreMes, fechaLarga, sumar } from '../format.js';
import { legal, porque } from '../ui.js';
import { CATEGORIAS, semaforo, montoPropio } from '../presupuesto.js';
import { nombrePeriodo } from '../periodos.js';
import { resumenPeriodo } from '../resumen.js';
import { calcularAlertas } from '../alertas.js';
import { barras } from '../graficas.js';
import { saldoCuenta, proximosPagos, noDisponible } from '../finanzas.js';
import { PERIODOS, netoDelUsuario } from '../fiscal.js';
import { barraSemaforo } from './presupuesto.js';
import { abrirRegistro } from './movimientos.js';
import { montoProximo, compromisosTarjetas, listaCompromisos, totalCompromisos } from '../ppngi.js';

function tendencia(e, cfg) {
  const hoy = hoyISO(), datos = [];
  const netoMes = netoDelUsuario(e.config, cfg) * PERIODOS[e.config.periodicidad].porMes;
  for (let i = 5; i >= 0; i--) {
    const k = mesClave(sumarMeses(hoy.slice(0, 7) + '-01', -i));
    const gastos = sumar(e.movimientos.filter((m) => m.tipo === 'gasto' && mesClave(m.fecha) === k), montoPropio);
    const ingReg = sumar(e.movimientos.filter((m) => m.tipo === 'ingreso' && mesClave(m.fecha) === k));
    const sueldoReg = e.movimientos.some((m) => m.tipo === 'ingreso' && m.categoria === 'sueldo' && mesClave(m.fecha) === k);
    const ingresos = ingReg + (e.config.ingreso !== 'variable' && !sueldoReg && k >= mesClave(e.creado) ? netoMes : 0);
    datos.push({ etiqueta: nombreMes(+k.slice(5) - 1, true), valores: [Math.round(ingresos), Math.round(gastos)] });
  }
  return datos;
}

export default {
  titulo: 'Inicio',
  render(e, _p, ctx) {
    const hoy = hoyISO();
    const r = resumenPeriodo(e, ctx.fiscal, hoy);
    const per = nombrePeriodo(e.config.periodicidad);
    const alertas = calcularAlertas(e, ctx.fiscal, hoy).slice(0, 5);
    const cats = CATEGORIAS.map((c) => ({ c, g: r.porCategoria[c.id] || 0, p: r.presupuesto[c.id] || 0 }))
      .filter((x) => x.g > 0 || x.p > 0).sort((a, b) => (b.p ? b.g / b.p : b.g ? 9 : 0) - (a.p ? a.g / a.p : a.g ? 9 : 0)).slice(0, 6);
    const saldo = sumar(e.cuentas.filter((c) => c.tipo !== 'credito' && !noDisponible(c)), (c) => saldoCuenta(c, e.movimientos));
    const tarjetas = e.cuentas.filter((c) => c.tipo === 'credito');
    const deudaTarjetas = sumar(tarjetas, (c) => Math.max(0, -saldoCuenta(c, e.movimientos)));
    const noDisp = sumar(e.cuentas.filter(noDisponible), (c) => saldoCuenta(c, e.movimientos));
    const comp = compromisosTarjetas(e, hoy, hoy, sumarDias(hoy, 35)), tc = totalCompromisos(comp);
    const prox = proximosPagos(e, hoy, 15).filter((x) => x.tipo !== 'tarjeta').slice(0, 3); // las tarjetas ya van arriba con su PPNGI
    const hayMovs = e.movimientos.length > 0;
    return `
      <h1 class="sr">Inicio: resumen de tu ${per}</h1>
      ${alertas.length ? `<section aria-label="Alertas">${alertas.map((a) => `
        <div class="aviso ${a.nivel} fila">
          <span>${esc(a.texto)} ${a.enlace ? `<a href="${a.enlace}">Ver</a>` : ''}</span>
          <button type="button" class="icono-btn" data-ocultar="${esc(a.id)}" aria-label="Ocultar aviso"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#close"></use></svg></button>
        </div>`).join('')}</section>` : ''}

      ${!hayMovs ? `<section class="tarjeta"><h2>Empieza en 3 toques</h2><ol><li>Toca <strong>+</strong> abajo a la derecha.</li><li>Escribe cuánto gastaste.</li><li>Toca la categoría. ¡Listo!</li></ol><p class="chico">También puedes <a href="#/importar">importar tu estado de cuenta</a> o <a href="#/cuentas">agregar tus cuentas y tarjetas</a>.</p></section>` : ''}

      <section class="tarjeta" aria-labelledby="t-cuentas">
        <div class="fila"><h2 id="t-cuentas">Mis cuentas</h2><a href="#/cuentas">Ver</a></div>
        ${e.cuentas.length ? `<div class="rejilla" style="gap:.5rem">
          <div><span class="chico">Efectivo y débito</span><br><strong class="monto ${saldo < 0 ? 'neg' : ''}">${mxn(saldo)}</strong></div>
          ${tarjetas.length ? `<div><span class="chico">Debes en tarjetas</span><br><strong class="monto ${deudaTarjetas > 0 ? 'neg' : ''}">${mxn(deudaTarjetas)}</strong></div>` : ''}
          ${noDisp ? `<div><span class="chico">Caja de ahorro (no disponible)</span><br><strong class="monto">${mxn(noDisp)}</strong></div>` : ''}
        </div>
        <ul class="lista detalle">${e.cuentas.slice(0, 6).map((c) => { const s = saldoCuenta(c, e.movimientos); return `<li><span class="crece">${esc(c.nombre)}${c.tipo === 'credito' ? ' <span class="chico">(tarjeta)</span>' : noDisponible(c) ? ' <span class="chico">(no disponible)</span>' : ''}</span><span class="monto ${s < 0 ? 'neg' : ''}">${mxn(c.tipo === 'credito' ? -Math.max(0, -s) : s)}</span></li>`; }).join('')}</ul>
        ${comp.length ? `<h3>Pagos para no generar intereses</h3>${listaCompromisos(comp, { esc, mxn, fecha })}
          <p class="chico">${tc.falta > 0 ? `Si pagas lo que falta (${mxn(tc.falta)}), en efectivo y débito te quedarían <strong class="${saldo - tc.falta < 0 ? 'neg' : ''}">${mxn(saldo - tc.falta)}</strong>.` : ''}${tc.pendientes ? ` ${tc.pendientes} tarjeta(s) con el importe pendiente de registrar.` : ''}</p>` : ''}
        <p class="chico">Lo que gastes con cualquiera de tus cuentas, tarjetas incluidas, se suma solo a tu gasto y presupuesto del periodo.</p>`
        : '<p class="vacio">Agrega tu efectivo, tu cuenta de débito y tus tarjetas para ver aquí cuánto tienes y cuánto debes. <a href="#/cuentas">Agregar cuentas</a></p>'}
        ${prox.length ? `<h3>Próximos pagos</h3><ul class="lista">${prox.map((p) => `<li><span class="crece">${esc(p.nombre)}<br><span class="chico">${fecha(p.fecha)}</span></span><span class="monto">${montoProximo(p, mxn)}</span></li>`).join('')}</ul><a href="#/recordatorios">Ver todos</a>` : ''}
      </section>

      <section class="tarjeta" aria-labelledby="t-cats">
        <div class="fila"><h2 id="t-cats">Gasto vs presupuesto</h2><a href="#/presupuesto">Editar</a></div>
        ${cats.length ? cats.map(({ c, g, p }, i) => `
          <div style="margin-bottom:.875rem" class="${i >= 3 ? 'detalle' : ''}">
            <div class="fila"><span><span aria-hidden="true">${c.ico}</span> ${esc(c.nombre)} <span class="sr">${{ verde: 'en verde', amarillo: 'en amarillo', rojo: 'en rojo' }[semaforo(g, p)]}</span></span><span class="monto">${mxn(g)} <span class="chico">/ ${mxn(p)}</span></span></div>
            ${barraSemaforo(g, p)}
          </div>`).join('') : '<p class="vacio">Cuando registres gastos verás aquí cómo vas en cada categoría.</p>'}
        <p class="chico detalle"><i class="punto s-verde"></i> menos de 80 % · <i class="punto s-amarillo"></i> 80–100 % · <i class="punto s-rojo"></i> más de 100 %</p>
        ${cats.length > 3 ? '<p class="chico solo-simple">Te mostramos las 3 categorías que más atención necesitan. <a href="#/presupuesto">Ver todas</a></p>' : ''}
        ${porque('Por qué este orden y estos colores', `<p>Cada barra compara lo que llevas gastado contra el monto de esa categoría en tu presupuesto ${e.presupuesto.personalizado ? 'personalizado' : 'automático (regla 50/30/20 sobre tu ingreso)'}. Arriba aparecen las que van más cerca de su límite.</p>
          <ul><li>Verde: llevas menos del 80 %.</li><li>Amarillo: entre 80 % y 100 %; ve con cuidado.</li><li>Rojo: ya pasaste el monto; ese exceso sale de otra categoría o de tu ahorro.</li></ul>`)}
      </section>

${r.variable ? `      <section class="tarjeta" aria-labelledby="t-queda" id="saldo">
        <h2 id="t-queda">Ingreso percibido</h2>
        <p class="sec">Lo que te ha entrado esta ${per} (${r.periodo.etiqueta})</p>
        <div class="grande">${mxn(r.percibido)}</div>
        <p>Gastaste <strong>${mxn(r.gastos)}</strong> · ${r.queda < 0 ? 'Te faltan' : 'Te quedan'} <strong class="${r.queda < 0 ? 'neg' : ''}">${mxn(Math.abs(r.queda))}</strong></p>
        <div class="aviso ${r.queda <= 0 ? 'amarillo' : 'verde'}" style="margin:0">
          ${r.percibido <= 0 ? 'Aún no registras ingresos en este periodo. Cuando te paguen, regístralo para ver cuánto puedes gastar.'
            : r.queda > 0 ? `Para que te alcance hasta el ${fechaLarga(r.periodo.fin)}, gasta hasta <strong>${mxn(r.porDia)} al día</strong>.` : 'Ya gastaste más de lo que te entró este periodo. Prioriza lo indispensable.'}
        </div>
        <div class="acciones"><button type="button" class="btn sec2" data-ingreso>Registrar un ingreso</button></div>
        ${porque('Cómo lo calculamos si no tienes sueldo fijo', `
          <ol>
            <li><strong>Ingreso percibido: ${mxn(r.percibido)}.</strong> Solo cuenta lo que registraste como ingreso en este periodo; no suponemos ningún sueldo.</li>
            <li><strong>Menos tus gastos: ${mxn(r.gastos)}</strong> de todas tus cuentas, tarjetas incluidas.</li>
            <li><strong>= ${mxn(r.queda)}.</strong> Por día: ${mxn(Math.max(0, r.queda))} ÷ ${r.periodo.diasRestantes} ${r.periodo.diasRestantes === 1 ? 'día' : 'días'} que faltan = ${mxn(r.porDia || 0)}.</li>
            <li><strong>Tu presupuesto</strong> se calcula sobre ${r.promedio ? `el promedio de lo que te entró en ${r.promedio.periodos === 1 ? 'el periodo anterior' : `los ${r.promedio.periodos} periodos anteriores`}: ${mxn(r.promedio.promedio)}` : `tu ingreso estimado de ${mxn(r.estimado)}, hasta que tengas ingresos registrados de periodos anteriores`}.</li>
          </ol>
          <p>Consejo: en los meses buenos aparta una parte para los meses flojos. Un colchón de 3 a 6 meses de gastos te da tranquilidad.</p>`)}
      </section>
` : `      <section class="tarjeta" aria-labelledby="t-queda" id="saldo">
        <h2>Tu sueldo</h2>
        <p class="sec" id="t-queda">Te queda hasta tu próximo pago</p>
        <div class="grande ${r.queda < 0 ? 'neg' : ''}">${mxn(r.queda)}</div>
        <p>Próximo pago: <strong>${fechaLarga(r.periodo.proximoPago)}</strong> (en ${r.periodo.diasRestantes} ${r.periodo.diasRestantes === 1 ? 'día' : 'días'}).</p>
        <div class="aviso ${r.queda <= 0 ? 'amarillo' : 'verde'}" style="margin:0">
          ${r.queda > 0 ? `Puedes gastar <strong>${mxn(r.porDia)} al día</strong> para llegar bien a tu pago.` : 'Por ahora no queda margen este periodo. Prioriza lo indispensable hasta tu pago.'}
        </div>
        <p class="chico" style="margin-top:.75rem">Esta ${per}: entró ${mxn(r.ingreso)} · gastaste ${mxn(r.gastos)} · ${r.periodo.etiqueta}</p>
        ${porque('Cómo calculamos lo que te queda', `
          <ol>
            <li><strong>Ingreso del periodo: ${mxn(r.ingreso)}.</strong> ${r.ingreso - r.extras > 0 && e.movimientos.some((m) => m.tipo === 'ingreso' && m.categoria === 'sueldo' && m.fecha >= r.periodo.inicio && m.fecha <= r.periodo.fin)
              ? 'Usamos el sueldo que registraste en este periodo.'
              : `Como aún no registras tu sueldo de este periodo, usamos tu sueldo neto estimado de ${mxn(r.base)} (${e.config.tipo === 'bruto' ? 'calculado desde tu bruto restando ISR e IMSS' : 'el neto que capturaste'}).`}
              ${r.extras > 0 ? ` Más ${mxn(r.extras)} de otros ingresos registrados.` : ''}</li>
            <li><strong>Menos tus gastos del periodo: ${mxn(r.gastos)}.</strong> Solo cuentan los gastos (las transferencias entre tus cuentas no). En gastos compartidos cuenta solo tu parte.</li>
            <li><strong>= Te queda ${mxn(r.queda)}.</strong></li>
            <li><strong>Por día:</strong> ${mxn(Math.max(0, r.queda))} ÷ ${r.periodo.diasRestantes} ${r.periodo.diasRestantes === 1 ? 'día' : 'días'} que faltan para tu pago = ${mxn(r.porDia || 0)}.</li>
          </ol>
          <p>El periodo va de tu día de pago al día anterior al siguiente pago (${r.periodo.etiqueta}).</p>`)}
      </section>`}

      <section class="tarjeta detalle" aria-labelledby="t-tend">
        <h2 id="t-tend">Tendencia de 6 meses</h2>
        ${barras(tendencia(e, ctx.fiscal), [{ nombre: 'Ingresos', color: 'var(--verde)' }, { nombre: 'Gastos', color: 'var(--rojo)' }], { titulo: 'Ingresos y gastos de los últimos 6 meses' })}
        <p class="chico">${e.config.ingreso === 'variable' ? 'Ingresos: lo que registraste cada mes.' : 'Si no registras tu sueldo, se usa el sueldo que capturaste como ingreso estimado.'}</p>
      </section>

      ${legal()}`;
  },
  montar(raiz) {
    raiz.addEventListener('click', (ev) => {
      if (ev.target.closest('[data-ingreso]')) { abrirRegistro({ tipo: 'ingreso' }); return; }
      const b = ev.target.closest('[data-ocultar]'); if (!b) return;
      store.cambiar((s) => { s.alertasOcultas[b.dataset.ocultar] = true; });
    });
  },
};
