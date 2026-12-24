// Menú "Más": todas las herramientas y ajustes.
import { esc } from '../format.js';
import { legal } from '../ui.js';
import { alternarModo } from '../app.js';

// Herramientas que solo aparecen en modo detallado.
const AVANZADAS = new Set(['hormiga', 'simulador', 'prestaciones', 'comparador', 'credito', 'retos', 'familia']);

const SECCIONES = [
  ['Tu dinero', [
    ['cuentas', '🏦', 'Mis cuentas y tarjetas', 'Saldos, transferencias y fechas de corte'],
    ['recordatorios', '🔔', 'Próximos pagos', 'Lista de pagos y exportar a calendario'],
    ['calculadora', '🧮', 'Calculadora de sueldo', 'Bruto ↔ neto con ISR e IMSS'],
    ['importar', '📥', 'Importar estado de cuenta', 'CSV de cualquier banco'],
    ['hormiga', '🐜', 'Gastos hormiga', 'Lo pequeño que suma mucho al año'],
  ]],
  ['Planea', [
    ['simulador', '🔮', 'Simulador "¿y si…?"', 'Aumento, pago extra o nuevo gasto'],
    ['prestaciones', '🎁', 'Aguinaldo, PTU y prima vacacional', 'Cálculo estimado y plan para usarlos'],
    ['comparador', '📈', 'Comparador de ahorro', 'CETES, cuenta de ahorro y AFORE'],
    ['credito', '💳', 'Calculadora de crédito', 'Compras a meses, préstamos y pago mínimo'],
    ['retos', '🏆', 'Retos de ahorro', '52 semanas, semana sin antojos, redondeo'],
    ['familia', '👨‍👩‍👧', 'Pareja y familia', 'Perfiles, presupuesto compartido y quién debe a quién'],
  ]],
  ['Aprende y ajustes', [
    ['aprende', '📚', 'Aprende', 'Guías cortas de finanzas'],
    ['respaldo', '💾', 'Respaldo', 'Exportar, importar y borrar datos'],
    ['seguridad', '🔒', 'Bloqueo con PIN', 'Protege la app con un código'],
    ['ajustes', '⚙️', 'Ajustes', 'Sueldo, periodicidad, tema y perfil'],
    ['ayuda', '📲', 'Cómo instalar la app', 'Android, iPhone y atajos'],
  ]],
];

export default {
  titulo: 'Más',
  render(_e, _p, ctx) {
    const pi = ctx.marca?.prestacionesInternas;
    return `<h1>Más</h1>
      ${pi?.mostrar ? `<section class="tarjeta"><h2>🏢 ${esc(pi.titulo || 'Prestaciones internas')}</h2>${(pi.elementos || []).map((x) => `<details><summary style="min-height:44px;display:flex;align-items:center"><strong>${esc(x.titulo)}</strong></summary><p>${esc(x.descripcion)}</p></details>`).join('')}</section>` : ''}
      ${SECCIONES.map(([t, items]) => `<section class="tarjeta ${items.every(([r]) => AVANZADAS.has(r)) ? 'detalle' : ''}"><h2>${t}</h2><ul class="menu">${items.map(([r, ico, n, d]) => `<li class="${AVANZADAS.has(r) ? 'detalle' : ''}"><a href="#/${r}"><span class="ico" aria-hidden="true">${ico}</span><span class="col"><strong>${n}</strong><span class="chico">${d}</span></span><span class="flecha" aria-hidden="true">›</span></a></li>`).join('')}</ul></section>`).join('')}
      <section class="tarjeta solo-simple"><h2>¿Quieres más herramientas?</h2><p>En el modo detallado verás también el simulador "¿y si…?", aguinaldo y PTU, comparador de ahorro, calculadora de crédito, gastos hormiga, retos y pareja y familia, y el porqué de cada cálculo.</p><button type="button" class="btn" id="mas-modo">Cambiar a modo detallado</button></section>
      <section class="tarjeta"><h2>Privacidad</h2><p>Sin cuentas, sin servidores y sin rastreo. Todo lo que capturas se guarda solo en este dispositivo. La app no envía tus datos a ningún lado.</p></section>
      ${legal()}`;
  },
  montar(raiz) {
    raiz.querySelector('#mas-modo')?.addEventListener('click', alternarModo);
  },
};
