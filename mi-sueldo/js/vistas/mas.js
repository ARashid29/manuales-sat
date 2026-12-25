// Menú "Más": todas las herramientas y ajustes.
import { esc } from '../format.js';
import { legal } from '../ui.js';
import { alternarModo } from '../app.js';

// Herramientas que solo aparecen en modo detallado.
// Gastos hormiga se ve siempre: ahí está la foto de tickets, que es una forma básica de registrar gastos.
const AVANZADAS = new Set(['simulador', 'prestaciones', 'comparador', 'credito', 'retos', 'familia']);

const SECCIONES = [
  ['Cuentas y próximos pagos', [
    ['cuentas', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#account_balance"></use></svg>', 'Mis cuentas y tarjetas', 'Ahorros, deudas, transferencias y fechas de corte'],
    ['recordatorios', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#notifications"></use></svg>', 'Próximos pagos', 'Lista de pagos y exportar a calendario'],
    ['facturas', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#receipt_long"></use></svg>', 'Mis facturas', 'Las que pediste o te faltan, por tarjeta y fecha'],
    ['importar', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#upload_file"></use></svg>', 'Importar estado de cuenta', 'PDF, Excel o CSV de tu banco'],
  ]],
  ['Presupuesto', [
    ['presupuesto', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#pie_chart"></use></svg>', 'Mi presupuesto', 'Cuánto toca a cada categoría'],
    ['hormiga', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#coffee"></use></svg>', 'Gastos hormiga y tickets', 'Foto de tickets y lo pequeño que suma al año'],
    ['calculadora', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#calculate"></use></svg>', 'Calculadora de sueldo', 'Bruto ↔ neto con ISR e IMSS'],
  ]],
  ['Planea', [
    ['simulador', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#alt_route"></use></svg>', 'Simulador "¿y si…?"', 'Aumento, pago extra o nuevo gasto'],
    ['prestaciones', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#redeem"></use></svg>', 'Aguinaldo, PTU y prima vacacional', 'Cálculo estimado y plan para usarlos'],
    ['comparador', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#trending_up"></use></svg>', 'Comparador de ahorro', 'CETES, cuenta de ahorro y AFORE'],
    ['credito', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#credit_card"></use></svg>', 'Calculadora de crédito', 'Compras a meses, préstamos y pago mínimo'],
    ['retos', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#emoji_events"></use></svg>', 'Retos de ahorro', '52 semanas, semana sin antojos, redondeo'],
    ['familia', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#group"></use></svg>', 'Pareja y familia', 'Perfiles, presupuesto compartido y quién debe a quién'],
  ]],
  ['Aprende y ajustes', [
    ['aprende', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#menu_book"></use></svg>', 'Aprende', 'Guías cortas de finanzas'],
    ['respaldo', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#save"></use></svg>', 'Respaldo', 'Exportar, importar y borrar datos'],
    ['seguridad', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#lock"></use></svg>', 'Bloqueo con PIN o contraseña', 'Protege la app con un código'],
    ['ajustes', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#settings"></use></svg>', 'Ajustes', 'Sueldo, periodicidad, tema y perfil'],
    ['ayuda', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#install_mobile"></use></svg>', 'Cómo instalar la app', 'Android, iPhone y atajos'],
  ]],
];

export default {
  titulo: 'Más',
  render(_e, _p, ctx) {
    const pi = ctx.marca?.prestacionesInternas;
    return `<h1>Más</h1>
      ${pi?.mostrar ? `<section class="tarjeta"><h2><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#apartment"></use></svg> ${esc(pi.titulo || 'Prestaciones internas')}</h2>${(pi.elementos || []).map((x) => `<details><summary style="min-height:44px;display:flex;align-items:center"><strong>${esc(x.titulo)}</strong></summary><p>${esc(x.descripcion)}</p></details>`).join('')}</section>` : ''}
      ${SECCIONES.map(([t, items]) => `<section class="tarjeta ${items.every(([r]) => AVANZADAS.has(r)) ? 'detalle' : ''}"><h2>${t}</h2><ul class="menu">${items.map(([r, ico, n, d]) => `<li class="${AVANZADAS.has(r) ? 'detalle' : ''}"><a href="#/${r}"><span class="ico" aria-hidden="true">${ico}</span><span class="col"><strong>${n}</strong><span class="chico">${d}</span></span><span class="flecha" aria-hidden="true">›</span></a></li>`).join('')}</ul></section>`).join('')}
      <section class="tarjeta solo-simple"><h2>¿Quieres más herramientas?</h2><p>En el modo detallado verás también el simulador "¿y si…?", aguinaldo y PTU, comparador de ahorro, calculadora de crédito, retos y pareja y familia, y el porqué de cada cálculo.</p><button type="button" class="btn" id="mas-modo">Cambiar a modo detallado</button></section>
      <section class="tarjeta"><h2>Privacidad</h2><p>Sin cuentas, sin servidores y sin rastreo. Todo lo que capturas se guarda solo en este dispositivo. La app no envía tus datos a ningún lado.</p></section>
      ${legal()}`;
  },
  montar(raiz) {
    raiz.querySelector('#mas-modo')?.addEventListener('click', alternarModo);
  },
};
