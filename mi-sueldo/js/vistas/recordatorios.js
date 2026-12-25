// Recordatorios de pago: lista de próximos pagos y exportación a calendario (.ics). Sin notificaciones push.
import * as store from '../store.js';
import { mxn, esc, fecha, hoyISO, difDias } from '../format.js';
import { toast, compartirArchivo, vacio, legal } from '../ui.js';
import { montoProximo } from '../ppngi.js';
import { proximosPagos, infoTarjeta, FRECUENCIAS } from '../finanzas.js';
import { generarICS } from '../ics.js';
import { abrirRecurrentes } from './movimientos.js';

function eventosCalendario(e, hoy) {
  const ev = [];
  for (const r of e.recurrentes) if (!r.pausado && (r.tipo || 'gasto') === 'gasto') ev.push({ uid: 'rec-' + r.id, fecha: r.proxima, titulo: `Pagar ${r.nombre} (${mxn(r.monto)})`, descripcion: `${FRECUENCIAS[r.frecuencia]}. Recordatorio de Mi Sueldo.`, frecuencia: r.frecuencia });
  for (const c of e.cuentas.filter((x) => x.tipo === 'credito')) {
    const t = infoTarjeta(c, e.movimientos, hoy);
    ev.push({ uid: 'tc-' + c.id, fecha: t.fechaLimite, titulo: `Fecha límite de pago: ${c.nombre}`, descripcion: 'Paga el pago para no generar intereses (PPNGI) de tu estado de cuenta.', frecuencia: 'mensual' });
  }
  for (const d of proximosPagos(e, hoy, 31).filter((x) => x.tipo === 'deuda')) ev.push({ uid: 'deuda-' + d.id, fecha: d.fecha, titulo: `${d.nombre} (mínimo ${mxn(d.monto)})`, frecuencia: 'mensual' });
  return ev;
}

export default {
  titulo: 'Próximos pagos',
  render(e) {
    const hoy = hoyISO();
    const lista = proximosPagos(e, hoy, 60);
    return `<h1>Próximos pagos</h1>
      <p class="sec">Los siguientes 60 días, con tus gastos recurrentes, tarjetas y deudas.</p>
      <div class="tarjeta">${lista.length ? `<ul class="lista">${lista.map((p) => {
        const dias = difDias(hoy, p.fecha);
        return `<li><span aria-hidden="true">${p.tipo === 'tarjeta' ? '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#credit_card"></use></svg>' : p.tipo === 'deuda' ? '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#link"></use></svg>' : '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#repeat"></use></svg>'}</span><div class="crece col"><strong>${esc(p.nombre)}</strong><span class="chico">${fecha(p.fecha)} · ${dias === 0 ? 'hoy' : dias === 1 ? 'mañana' : `en ${dias} días`}</span></div><span class="monto">${montoProximo(p, mxn)}</span></li>`;
      }).join('')}</ul>` : vacio('<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#calendar_month"></use></svg>', 'Sin pagos próximos', 'Agrega gastos recurrentes (renta, luz, suscripciones), tus tarjetas o tus deudas con día de pago.')}
        <div class="acciones"><button type="button" class="btn sec2" id="rec-gestionar"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#repeat"></use></svg> Gastos recurrentes</button><a class="btn sec2" href="#/cuentas"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#credit_card"></use></svg> Tarjetas</a><a class="btn sec2" href="#/deudas"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#link"></use></svg> Deudas</a></div>
      </div>
      <section class="tarjeta"><h2><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#event"></use></svg> Agregar a tu calendario</h2>
        <p>Descarga un archivo de calendario (.ics) con tus pagos que se repiten. Tu teléfono te avisará un día antes, aunque no abras la app.</p>
        <button type="button" class="btn" id="exp-ics">Exportar a calendario</button>
        <p class="chico" style="margin-top:.75rem">En iPhone, abre el archivo y toca "Agregar todo". En Android, ábrelo con Google Calendar. Si cambias un pago, vuelve a exportar.</p>
      </section>
      <p class="aviso info">Mi Sueldo funciona sin servidor, por eso no envía notificaciones push. En iPhone, las notificaciones de apps web necesitan un servidor; el calendario es la alternativa confiable.</p>
      ${legal()}`;
  },
  montar(raiz) {
    raiz.querySelector('#rec-gestionar').addEventListener('click', () => abrirRecurrentes());
    raiz.querySelector('#exp-ics').addEventListener('click', async () => {
      const e = store.obtener();
      const ev = eventosCalendario(e, hoyISO());
      if (!ev.length) { toast('Aún no hay pagos que se repitan para exportar.'); return; }
      await compartirArchivo('mi-sueldo-pagos.ics', generarICS(ev), 'text/calendar', 'Pagos de Mi Sueldo');
      toast(`Se exportaron ${ev.length} recordatorio(s).`);
    });
  },
};
