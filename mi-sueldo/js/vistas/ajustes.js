// Ajustes: sueldo, periodicidad, objetivo, tema y perfil.
import * as store from '../store.js';
import { esc, parseMonto, hoyISO, mxn } from '../format.js';
import { toast, errorCampo, legal } from '../ui.js';
import { PERIODOS, netoDelUsuario, datoDePago } from '../fiscal.js';
import { aplicarTema } from '../app.js';

export default {
  titulo: 'Ajustes',
  render(e, _p, ctx) {
    const c = e.config, tema = localStorage.getItem('ms-tema') || 'auto';
    return `<h1>Ajustes</h1>
      <form class="tarjeta" id="f-aj" novalidate>
        <h2>Tu sueldo o ingreso</h2>
        <label for="aj-ing">Tipo de ingreso</label>
        <select id="aj-ing" name="ingreso"><option value="fijo" ${c.ingreso !== 'variable' ? 'selected' : ''}>Fijo: tengo sueldo</option><option value="variable" ${c.ingreso === 'variable' ? 'selected' : ''}>Variable: no tengo sueldo fijo (negocio, comisiones, propinas, por proyecto)</option></select>
        <p class="chico" id="aj-ing-ayuda"></p>
        <label for="aj-s" id="aj-s-lbl">Monto por pago</label><input id="aj-s" name="salario" inputmode="decimal" value="${c.salario || ''}">
        <label for="aj-t">Ese monto es</label>
        <select id="aj-t" name="tipo"><option value="neto" ${c.tipo === 'neto' ? 'selected' : ''}>Neto (lo que me depositan)</option><option value="bruto" ${c.tipo === 'bruto' ? 'selected' : ''}>Bruto (antes de impuestos)</option></select>
        <label for="aj-p">Cada cuándo te pagan</label>
        <select id="aj-p" name="periodicidad">${Object.entries(PERIODOS).map(([k, v]) => `<option value="${k}" ${k === c.periodicidad ? 'selected' : ''}>${esc(v.nombre)}</option>`).join('')}</select>
        <div id="aj-extra"></div>
        <label for="aj-o">Otros ingresos fijos por pago <span class="ayuda">Opcional: vales de despensa en efectivo, una renta que cobras, etc.</span></label><input id="aj-o" name="otrosIngresosFijos" inputmode="decimal" value="${c.otrosIngresosFijos || 0}">
        <label for="aj-z">Zona del salario mínimo</label>
        <select id="aj-z" name="zona"><option value="general">Resto del país</option><option value="zlfn" ${c.zona === 'zlfn' ? 'selected' : ''}>Zona Libre de la Frontera Norte</option></select>
        <label for="aj-obj">Tu objetivo principal</label>
        <select id="aj-obj" name="objetivo">${[['ahorrar', 'Ahorrar'], ['deudas', 'Salir de deudas'], ['controlar', 'Controlar mis gastos']].map(([k, t]) => `<option value="${k}" ${c.objetivo === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <p class="chico" style="margin-top:.75rem">Neto estimado por pago: <strong>${mxn(netoDelUsuario(c, ctx.fiscal))}</strong></p>
        <div class="acciones"><button class="btn">Guardar</button></div>
      </form>
      <section class="tarjeta"><h2>Modo de uso</h2>
        <div class="segmentado" role="group" aria-label="Modo de uso">${[['simple', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#bolt"></use></svg> Simple'], ['detallado', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#info"></use></svg> Detallado']].map(([k, t]) => `<button type="button" data-modo="${k}" aria-pressed="${(c.modo || 'simple') === k}">${t}</button>`).join('')}</div>
        <p class="chico" style="margin-top:.5rem"><strong>Simple:</strong> solo lo esencial. <strong>Detallado:</strong> todas las herramientas y explicaciones de cada cálculo. También puedes cambiarlo con el botón de arriba o con la tecla <kbd>M</kbd> en computadora.</p>
      </section>
      <section class="tarjeta"><h2>Apariencia</h2>
        <div class="segmentado" role="group" aria-label="Tema">${[['claro', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#light_mode"></use></svg> Claro'], ['oscuro', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#dark_mode"></use></svg> Oscuro'], ['auto', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#brightness_auto"></use></svg> Automático']].map(([k, t]) => `<button type="button" data-tema="${k}" aria-pressed="${tema === k}">${t}</button>`).join('')}</div>
        <p class="chico" style="margin-top:.5rem">Automático usa el modo de tu teléfono.</p>
      </section>
      <section class="tarjeta"><h2>Perfil</h2><p>Nombre: <strong>${esc(e.nombre)}</strong></p><a class="btn sec2" href="#/familia">Perfiles y familia</a></section>
      <section class="tarjeta"><h2>Acerca de</h2>
        <p>${esc(ctx.marca?.nombre || 'Mi Sueldo')} · tarifas fiscales ${ctx.fiscal.anio}. Sin cuentas, sin servidores y sin rastreo.</p>
        <p class="chico">Para una versión de empresa, se personaliza en <code>config/marca.json</code> (nombre, logo, colores y prestaciones internas).</p></section>
      ${legal()}`;
  },
  montar(raiz, e) {
    raiz.querySelectorAll('[data-modo]').forEach((b) => b.addEventListener('click', () => {
      store.cambiar((s) => { s.config.modo = b.dataset.modo; });
      toast(b.dataset.modo === 'detallado' ? 'Modo detallado activado.' : 'Modo simple activado.');
    }));
    const f = raiz.querySelector('#f-aj'), extra = raiz.querySelector('#aj-extra');
    const pintarExtra = () => {
      const per = f.periodicidad.value, c = e.config;
      const dato = datoDePago(per);
      extra.innerHTML = dato === 'ancla'
        ? `<label for="aj-a">Fecha de un día de pago reciente</label><input id="aj-a" type="date" name="fechaAncla" value="${esc(c.fechaAncla || hoyISO())}" max="${hoyISO()}">`
        : dato === 'ninguno'
          ? '<p class="chico" style="margin-top:.5rem">Te pagan todos los días.</p>'
        : per === 'mensual'
          ? `<label for="aj-d">Día de pago</label><select id="aj-d" name="diaPagoMensual">${Array.from({ length: 30 }, (_, i) => i + 1).map((d) => `<option value="${d}" ${+c.diaPagoMensual === d ? 'selected' : ''}>${d === 30 ? 'Último día del mes' : 'Día ' + d}</option>`).join('')}</select>`
          : '<p class="chico" style="margin-top:.5rem">Días de pago: 15 y último día de cada mes.</p>';
    };
    f.periodicidad.addEventListener('change', pintarExtra); pintarExtra();
    const pintarIngreso = () => {
      const v = f.ingreso.value === 'variable';
      raiz.querySelector('#aj-s-lbl').textContent = v ? 'Ingreso estimado por periodo (para tu primer presupuesto)' : 'Monto por pago';
      raiz.querySelector('#aj-ing-ayuda').textContent = v ? 'Contamos lo que de verdad te entra: registra cada ingreso. El presupuesto usa el promedio de tus últimos 3 periodos; mientras no haya historial, usa esta estimación.' : '';
      f.tipo.closest('select').disabled = v;
    };
    f.ingreso.addEventListener('change', pintarIngreso); pintarIngreso();
    f.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const d = Object.fromEntries(new FormData(f));
      const s = parseMonto(d.salario), o = d.otrosIngresosFijos === '' ? 0 : parseMonto(d.otrosIngresosFijos);
      if (!(s > 0)) return errorCampo(f.salario, 'Escribe tu sueldo con números, por ejemplo 7500.');
      if (!(o >= 0)) return errorCampo(f.otrosIngresosFijos, 'Escribe un monto válido o deja 0.');
      store.cambiar((st) => {
        Object.assign(st.config, { ingreso: d.ingreso === 'variable' ? 'variable' : 'fijo', salario: s, tipo: d.ingreso === 'variable' ? 'neto' : d.tipo, periodicidad: d.periodicidad, otrosIngresosFijos: o, zona: d.zona, objetivo: d.objetivo });
        if (d.fechaAncla) st.config.fechaAncla = d.fechaAncla;
        if (d.diaPagoMensual) st.config.diaPagoMensual = +d.diaPagoMensual;
      });
      toast('Ajustes guardados.');
    });
    raiz.querySelectorAll('[data-tema]').forEach((b) => b.addEventListener('click', () => { aplicarTema(b.dataset.tema); store.refrescar(); }));
  },
};
