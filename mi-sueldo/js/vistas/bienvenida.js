// Bienvenida en 3 pasos: sueldo y periodicidad, bruto o neto, objetivo.
import { PERIODOS, brutoANeto, netoABruto, datoDePago } from '../fiscal.js';
import { mxn, esc, parseMonto, hoyISO } from '../format.js';
import { $, errorCampo, legal } from '../ui.js';
import * as store from '../store.js';

let paso = 1;
const borrador = {};

const OBJETIVOS = [
  { id: 'ahorrar', ico: '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#savings"></use></svg>', nombre: 'Ahorrar', desc: 'Juntar dinero para una meta o emergencias' },
  { id: 'deudas', ico: '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#link"></use></svg>', nombre: 'Salir de deudas', desc: 'Pagar tarjetas y préstamos más rápido' },
  { id: 'controlar', ico: '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#explore"></use></svg>', nombre: 'Controlar mis gastos', desc: 'Saber en qué se va mi dinero' },
];

function puntos() { return `<div class="pasos" aria-label="Paso ${paso} de 3">${[1, 2, 3].map((i) => `<span class="${i <= paso ? 'activo' : ''}"></span>`).join('')}</div>`; }

export default {
  titulo: 'Bienvenida',
  render(e, _p, ctx) {
    Object.keys(borrador).length || Object.assign(borrador, { ...e.config, salario: e.config.salario || '' });
    const marca = ctx.marca || {};
    if (paso === 1) return `
      ${puntos()}
      <div class="tarjeta">
        <h1>¡Hola!</h1>
        <p>${esc(marca.mensajeBienvenida || 'Te ayudamos a que tu sueldo te rinda más.')} Son 3 pasos y tus datos se quedan solo en este teléfono.</p>
        <form id="f-paso" novalidate>
          <fieldset><legend>¿Tienes sueldo fijo?</legend>
            <div class="opciones"><label class="opcion"><input type="radio" name="ingreso" value="fijo" ${borrador.ingreso !== 'variable' ? 'checked' : ''}>Sí, tengo sueldo</label>
              <label class="opcion"><input type="radio" name="ingreso" value="variable" ${borrador.ingreso === 'variable' ? 'checked' : ''}>No, mi ingreso varía</label></div>
          </fieldset>
          <label for="b-salario" id="b-sal-lbl">${borrador.ingreso === 'variable' ? '¿Cuánto te entra en un periodo normal, aproximado? <span class="ayuda">Solo para tu primer presupuesto; después usamos lo que registres.</span>' : '¿Cuánto te pagan cada vez? <span class="ayuda">Escribe el monto de un pago, sin centavos si quieres.</span>'}</label>
          <input id="b-salario" name="salario" inputmode="decimal" autocomplete="off" placeholder="Ej. 7,500" value="${esc(borrador.salario)}" required autofocus>
          <fieldset><legend style="margin-top:1rem" id="b-per-lbl">${borrador.ingreso === 'variable' ? '¿Cada cuánto quieres hacer tus cuentas?' : '¿Cada cuándo te pagan?'}</legend>
            <div class="opciones">${Object.entries(PERIODOS).filter(([, v]) => v.comun).map(([k, v]) => `<label class="opcion"><input type="radio" name="periodicidad" value="${k}" ${borrador.periodicidad === k ? 'checked' : ''}>${esc(v.nombre)}</label>`).join('')}
              <label class="opcion"><input type="radio" name="periodicidad" value="otra" ${PERIODOS[borrador.periodicidad] && !PERIODOS[borrador.periodicidad].comun ? 'checked' : ''}>Otra</label></div>
            <div id="b-otra" hidden><label for="b-per-otra">¿Cuál?</label><select id="b-per-otra" name="perOtra">${Object.entries(PERIODOS).filter(([, v]) => !v.comun).map(([k, v]) => `<option value="${k}" ${borrador.periodicidad === k ? 'selected' : ''}>${esc(v.nombre)}</option>`).join('')}</select></div>
          </fieldset>
          <div id="b-extra"></div>
          <div class="acciones"><button class="btn bloque">Siguiente</button></div>
        </form>
      </div>${legal()}`;
    if (paso === 2) {
      const cfg = ctx.fiscal, m = parseMonto(borrador.salario);
      const comoBruto = brutoANeto(m, borrador.periodicidad, cfg), comoNeto = netoABruto(m, borrador.periodicidad, cfg);
      return `
      ${puntos()}
      <div class="tarjeta">
        <h1>¿Ese monto es bruto o neto?</h1>
        <p class="sec"><strong>Neto</strong> es lo que te llega a la cuenta. <strong>Bruto</strong> es antes de impuestos (ISR e IMSS). Si no sabes, elige neto.</p>
        <form id="f-paso">
          <div class="opciones" role="radiogroup">
            <label class="opcion"><input type="radio" name="tipo" value="neto" ${borrador.tipo !== 'bruto' ? 'checked' : ''}><span class="ico" aria-hidden="true"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#account_balance_wallet"></use></svg></span><strong>Neto</strong><span class="chico">Es lo que me depositan</span></label>
            <label class="opcion"><input type="radio" name="tipo" value="bruto" ${borrador.tipo === 'bruto' ? 'checked' : ''}><span class="ico" aria-hidden="true"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#description"></use></svg></span><strong>Bruto</strong><span class="chico">Recibiría aprox. ${mxn(comoBruto.neto)} netos</span></label>
          </div>
          <p class="chico">Si es neto, tu sueldo bruto sería de aprox. ${mxn(comoNeto.bruto)}. <span class="estimacion">Estimación</span></p>
          <div class="acciones"><button class="btn">Siguiente</button><button type="button" class="btn sec2" data-atras>Atrás</button></div>
        </form>
      </div>`;
    }
    return `
      ${puntos()}
      <div class="tarjeta">
        <h1>¿Qué quieres lograr primero?</h1>
        <form id="f-paso">
          <div class="opciones">${OBJETIVOS.map((o) => `<label class="opcion"><input type="radio" name="objetivo" value="${esc(o.id)}" ${borrador.objetivo === o.id ? 'checked' : ''}><span class="ico" aria-hidden="true">${o.ico}</span><strong>${esc(o.nombre)}</strong><span class="chico">${o.desc}</span></label>`).join('')}</div>
          <fieldset><legend style="margin-top:1rem"><strong>¿Cómo prefieres usar la app?</strong></legend>
            <div class="opciones">
              <label class="opcion"><input type="radio" name="modo" value="simple" ${borrador.modo !== 'detallado' ? 'checked' : ''}><span class="ico" aria-hidden="true"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#bolt"></use></svg></span><strong>Simple</strong><span class="chico">Solo lo necesario: cuánto me queda y registrar gastos.</span></label>
              <label class="opcion"><input type="radio" name="modo" value="detallado" ${borrador.modo === 'detallado' ? 'checked' : ''}><span class="ico" aria-hidden="true"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#info"></use></svg></span><strong>Detallado</strong><span class="chico">Todas las herramientas y el porqué de cada cálculo.</span></label>
            </div>
          </fieldset>
          <p class="chico">Puedes cambiar ambas cosas cuando quieras: el modo con el botón de arriba y el objetivo en Más › Ajustes.</p>
          <div class="acciones"><button class="btn">¡Empezar!</button><button type="button" class="btn sec2" data-atras>Atrás</button></div>
        </form>
      </div>`;
  },
  montar(raiz, e) {
    const form = $('#f-paso', raiz);
    const extra = $('#b-extra', raiz);
    const pintarExtra = () => {
      if (!extra) return;
      const otra = form.periodicidad.value === 'otra', bo = $('#b-otra', raiz);
      if (bo) bo.hidden = !otra;
      const per = otra ? form.perOtra.value : form.periodicidad.value;
      if (datoDePago(per) === 'ninguno') {
        extra.innerHTML = '<p class="chico" style="margin-top:.75rem">Te pagan todos los días.</p>';
      } else if (datoDePago(per) === 'ancla') {
        extra.innerHTML = `<label for="b-ancla">¿Qué día fue tu último pago? <span class="ayuda">Lo usamos para saber cuándo te vuelven a pagar.</span></label><input type="date" id="b-ancla" name="fechaAncla" value="${esc(borrador.fechaAncla || hoyISO())}" max="${hoyISO()}">`;
      } else if (per === 'mensual') {
        extra.innerHTML = `<label for="b-dia">¿Qué día del mes te pagan?</label><select id="b-dia" name="diaPagoMensual">${Array.from({ length: 30 }, (_, i) => i + 1).map((d) => `<option value="${d}" ${+borrador.diaPagoMensual === d ? 'selected' : ''}>${d === 30 ? 'Último día del mes' : 'Día ' + d}</option>`).join('')}</select>`;
      } else extra.innerHTML = '<p class="chico" style="margin-top:.75rem">Tomamos como días de pago el 15 y el último día de cada mes.</p>';
    };
    form.addEventListener('change', pintarExtra);
    form.addEventListener('change', (ev) => {
      if (ev.target.name !== 'ingreso') return;
      const v = ev.target.value === 'variable';
      $('#b-sal-lbl', raiz).innerHTML = v ? '¿Cuánto te entra en un periodo normal, aproximado? <span class="ayuda">Solo para tu primer presupuesto; después usamos lo que registres.</span>' : '¿Cuánto te pagan cada vez? <span class="ayuda">Escribe el monto de un pago, sin centavos si quieres.</span>';
      $('#b-per-lbl', raiz).textContent = v ? '¿Cada cuánto quieres hacer tus cuentas?' : '¿Cada cuándo te pagan?';
    });
    pintarExtra();
    raiz.querySelector('[data-atras]')?.addEventListener('click', () => { paso -= paso === 3 && borrador.ingreso === 'variable' ? 2 : 1; store.refrescar(); });
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const d = Object.fromEntries(new FormData(form));
      if (d.periodicidad === 'otra') d.periodicidad = d.perOtra;
      delete d.perOtra;
      if (paso === 1) {
        const m = parseMonto(d.salario);
        if (!(m > 0)) return errorCampo(form.salario, 'Escribe tu sueldo con números, por ejemplo 7500.');
        if (m > 5000000) return errorCampo(form.salario, 'Ese monto parece muy alto. Revisa que esté bien escrito.');
        Object.assign(borrador, d, { salario: m });
      } else Object.assign(borrador, d);
      if (paso < 3) { paso += paso === 1 && borrador.ingreso === 'variable' ? 2 : 1; store.refrescar(); return; } // sin sueldo fijo no hay bruto/neto
      store.cambiar((s) => {
        Object.assign(s.config, {
          ingreso: borrador.ingreso === 'variable' ? 'variable' : 'fijo',
          salario: +borrador.salario, periodicidad: borrador.periodicidad, tipo: borrador.ingreso === 'variable' ? 'neto' : borrador.tipo || 'neto', objetivo: borrador.objetivo || 'controlar', modo: borrador.modo === 'detallado' ? 'detallado' : 'simple',
          fechaAncla: borrador.fechaAncla || s.config.fechaAncla, diaPagoMensual: +borrador.diaPagoMensual || 30,
        });
        s.configurado = true;
      });
      paso = 1;
      location.hash = '#/inicio';
    });
  },
};
