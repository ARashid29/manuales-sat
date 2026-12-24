// Tablero: lo que queda hasta el próximo pago, gasto diario, semáforo por categoría, tendencia y alertas.
import * as store from '../store.js';
import { mxn, esc, fecha, hoyISO, sumarMeses, mesClave, nombreMes, fechaLarga } from '../format.js';
import { legal } from '../ui.js';
import { CATEGORIAS, semaforo } from '../presupuesto.js';
import { nombrePeriodo } from '../periodos.js';
import { resumenPeriodo } from '../resumen.js';
import { calcularAlertas } from '../alertas.js';
import { barras } from '../graficas.js';
import { saldoCuenta, proximosPagos } from '../finanzas.js';
import { PERIODOS, netoDelUsuario } from '../fiscal.js';
import { barraSemaforo } from './presupuesto.js';

function tendencia(e, cfg) {
  const hoy = hoyISO(), datos = [];
  const netoMes = netoDelUsuario(e.config, cfg) * PERIODOS[e.config.periodicidad].porMes;
  for (let i = 5; i >= 0; i--) {
    const k = mesClave(sumarMeses(hoy.slice(0, 7) + '-01', -i));
    const gastos = e.movimientos.filter((m) => m.tipo === 'gasto' && mesClave(m.fecha) === k).reduce((a, m) => a + (m.compartido ? m.miParte ?? m.monto : m.monto), 0);
    const ingReg = e.movimientos.filter((m) => m.tipo === 'ingreso' && mesClave(m.fecha) === k).reduce((a, m) => a + m.monto, 0);
    const sueldoReg = e.movimientos.some((m) => m.tipo === 'ingreso' && m.categoria === 'sueldo' && mesClave(m.fecha) === k);
    const ingresos = ingReg + (!sueldoReg && k >= mesClave(e.creado) ? netoMes : 0);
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
    const saldo = e.cuentas.filter((c) => c.tipo !== 'credito').reduce((a, c) => a + saldoCuenta(c, e.movimientos), 0);
    const prox = proximosPagos(e, hoy, 15).slice(0, 3);
    const hayMovs = e.movimientos.length > 0;
    return `
      <h1 class="sr">Inicio: resumen de tu ${per}</h1>
      <section class="tarjeta" aria-labelledby="t-queda" id="saldo">
        <p class="sec" id="t-queda">Te queda hasta tu próximo pago</p>
        <div class="grande ${r.queda < 0 ? 'neg' : ''}">${mxn(r.queda)}</div>
        <p>Próximo pago: <strong>${fechaLarga(r.periodo.proximoPago)}</strong> (en ${r.periodo.diasRestantes} ${r.periodo.diasRestantes === 1 ? 'día' : 'días'}).</p>
        <div class="aviso ${r.queda <= 0 ? 'amarillo' : 'verde'}" style="margin:0">
          ${r.queda > 0 ? `Puedes gastar <strong>${mxn(r.porDia)} al día</strong> para llegar bien a tu pago.` : 'Por ahora no queda margen este periodo. Prioriza lo indispensable hasta tu pago.'}
        </div>
        <p class="chico" style="margin-top:.75rem">Esta ${per}: entró ${mxn(r.ingreso)} · gastaste ${mxn(r.gastos)} · ${r.periodo.etiqueta}</p>
      </section>

      ${alertas.length ? `<section aria-label="Alertas">${alertas.map((a) => `
        <div class="aviso ${a.nivel} fila">
          <span>${esc(a.texto)} ${a.enlace ? `<a href="${a.enlace}">Ver</a>` : ''}</span>
          <button type="button" class="icono-btn" data-ocultar="${esc(a.id)}" aria-label="Ocultar aviso">✕</button>
        </div>`).join('')}</section>` : ''}

      ${!hayMovs ? `<section class="tarjeta"><h2>Empieza en 3 toques</h2><ol><li>Toca <strong>+</strong> abajo a la derecha.</li><li>Escribe cuánto gastaste.</li><li>Toca la categoría. ¡Listo!</li></ol><p class="chico">También puedes <a href="#/importar">importar tu estado de cuenta</a> o <a href="#/cuentas">agregar tus cuentas y tarjetas</a>.</p></section>` : ''}

      <section class="tarjeta" aria-labelledby="t-cats">
        <div class="fila"><h2 id="t-cats">Gasto vs presupuesto</h2><a href="#/presupuesto">Editar</a></div>
        ${cats.length ? cats.map(({ c, g, p }) => `
          <div style="margin-bottom:.875rem">
            <div class="fila"><span><span aria-hidden="true">${c.ico}</span> ${esc(c.nombre)} <span class="sr">${{ verde: 'en verde', amarillo: 'en amarillo', rojo: 'en rojo' }[semaforo(g, p)]}</span></span><span class="monto">${mxn(g)} <span class="chico">/ ${mxn(p)}</span></span></div>
            ${barraSemaforo(g, p)}
          </div>`).join('') : '<p class="vacio">Cuando registres gastos verás aquí cómo vas en cada categoría.</p>'}
        <p class="chico"><i class="punto s-verde"></i> menos de 80 % · <i class="punto s-amarillo"></i> 80–100 % · <i class="punto s-rojo"></i> más de 100 %</p>
      </section>

      <section class="tarjeta" aria-labelledby="t-tend">
        <h2 id="t-tend">Tendencia de 6 meses</h2>
        ${barras(tendencia(e, ctx.fiscal), [{ nombre: 'Ingresos', color: 'var(--verde)' }, { nombre: 'Gastos', color: 'var(--rojo)' }], { titulo: 'Ingresos y gastos de los últimos 6 meses' })}
        <p class="chico">Si no registras tu sueldo, se usa el sueldo que capturaste como ingreso estimado.</p>
      </section>

      <section class="tarjeta">
        <div class="fila"><h2>Mis cuentas</h2><a href="#/cuentas">Ver</a></div>
        <p>Dinero en efectivo y débito: <strong class="monto">${mxn(saldo)}</strong></p>
        ${prox.length ? `<h3>Próximos pagos</h3><ul class="lista">${prox.map((p) => `<li><span class="crece">${esc(p.nombre)}<br><span class="chico">${fecha(p.fecha)}</span></span><span class="monto">${mxn(p.monto)}</span></li>`).join('')}</ul><a href="#/recordatorios">Ver todos</a>` : ''}
      </section>
      ${legal()}`;
  },
  montar(raiz) {
    raiz.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-ocultar]'); if (!b) return;
      store.cambiar((s) => { s.alertasOcultas[b.dataset.ocultar] = true; });
    });
  },
};
