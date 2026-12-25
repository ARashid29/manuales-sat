// Exportar recordatorios de pago a calendario (.ics, RFC 5545). Función pura.
const FREQ = { semanal: 'WEEKLY', catorcenal: 'WEEKLY;INTERVAL=2', mensual: 'MONTHLY', bimestral: 'MONTHLY;INTERVAL=2', trimestral: 'MONTHLY;INTERVAL=3', cuatrimestral: 'MONTHLY;INTERVAL=4', semestral: 'MONTHLY;INTERVAL=6', anual: 'YEARLY' };

const escapar = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');
const plegar = (l) => { const out = []; while (l.length > 74) { out.push(l.slice(0, 74)); l = ' ' + l.slice(74); } out.push(l); return out.join('\r\n'); };
const sello = (d = new Date()) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

/** eventos: [{ uid, fecha:'aaaa-mm-dd', titulo, descripcion, frecuencia? }] */
export function generarICS(eventos, { nombre = 'Mi Sueldo', avisoDias = 1 } = {}) {
  const l = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mi Sueldo//Recordatorios//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${escapar(nombre)}`];
  for (const ev of eventos) {
    const f = ev.fecha.replace(/-/g, '');
    const fin = new Date(+ev.fecha.slice(0, 4), +ev.fecha.slice(5, 7) - 1, +ev.fecha.slice(8, 10) + 1);
    const ff = `${fin.getFullYear()}${String(fin.getMonth() + 1).padStart(2, '0')}${String(fin.getDate()).padStart(2, '0')}`;
    l.push('BEGIN:VEVENT', `UID:${ev.uid}@mi-sueldo`, `DTSTAMP:${sello()}`, `DTSTART;VALUE=DATE:${f}`, `DTEND;VALUE=DATE:${ff}`, plegar(`SUMMARY:${escapar(ev.titulo)}`));
    if (ev.descripcion) l.push(plegar(`DESCRIPTION:${escapar(ev.descripcion)}`));
    if (ev.frecuencia === 'quincenal') l.push('RRULE:FREQ=DAILY;INTERVAL=15');
    else if (FREQ[ev.frecuencia]) l.push(`RRULE:FREQ=${FREQ[ev.frecuencia]}`);
    l.push('BEGIN:VALARM', 'ACTION:DISPLAY', plegar(`DESCRIPTION:${escapar(ev.titulo)}`), `TRIGGER:-P${avisoDias}D`, 'END:VALARM', 'END:VEVENT');
  }
  l.push('END:VCALENDAR');
  return l.join('\r\n') + '\r\n';
}
