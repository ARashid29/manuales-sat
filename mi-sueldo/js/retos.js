// Retos de ahorro con rachas y logros sencillos. Funciones puras.
import { difDias, sumarDias, redondear as r2 } from './format.js';

export const RETOS = {
  r52: { nombre: 'Reto de 52 semanas', ico: '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#calendar_month"></use></svg>', desc: 'La semana 1 ahorras $10, la semana 2 $20… y así hasta la 52. Al final juntas $13,780 (con base de $10).' },
  sinAntojos: { nombre: 'Semana sin antojos', ico: '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#bakery_dining"></use></svg>', desc: 'Siete días seguidos sin compras por impulso. Marca cada día que lo logres.' },
  redondeo: { nombre: 'Reto de redondeo', ico: '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#toll"></use></svg>', desc: 'Cada gasto se redondea a la siguiente decena y la diferencia va a tu ahorro. Ej.: gastas $47, apartas $3.' },
};

export function semanaActual52(r, hoy) { return Math.min(52, Math.max(1, Math.floor(difDias(r.inicio, hoy) / 7) + 1)); }
export function total52(base = 10) { return base * 52 * 53 / 2; }
export function ahorrado52(r) { return r2((r.marcadas || []).reduce((a, n) => a + n * (r.base || 10), 0)); }
/** Racha: semanas seguidas marcadas terminando en la semana actual (o la anterior si la actual aún no). */
export function racha52(r, hoy) {
  const set = new Set(r.marcadas || []);
  let s = semanaActual52(r, hoy);
  if (!set.has(s)) s--;
  let n = 0;
  while (s >= 1 && set.has(s)) { n++; s--; }
  return n;
}

export function rachaDias(dias, hoy) {
  let d = dias[hoy] ? hoy : sumarDias(hoy, -1), n = 0;
  while (dias[d]) { n++; d = sumarDias(d, -1); }
  return n;
}

/** Logros calculados a partir del estado (no se guardan, así nunca se desincronizan). */
export function logros(e, hoy) {
  const l = [];
  const add = (id, ico, nombre, ok) => l.push({ id, ico, nombre, ok: !!ok });
  add('primer-mov', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#edit_note"></use></svg>', 'Registraste tu primer movimiento', e.movimientos.length > 0);
  add('cien-mov', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#menu_book"></use></svg>', '100 movimientos registrados', e.movimientos.length >= 100);
  add('primera-meta', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#flag"></use></svg>', 'Creaste tu primera meta', e.metas.length > 0);
  add('meta-cumplida', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#military_tech"></use></svg>', 'Cumpliste una meta', e.metas.some((m) => (m.ahorrado || 0) >= m.monto && m.monto > 0));
  add('deuda-liquidada', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#link_off"></use></svg>', 'Liquidaste una deuda', e.deudas.some((d) => d.saldo === 0));
  add('respaldo', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#save"></use></svg>', 'Hiciste tu primer respaldo', e.ultimoRespaldo);
  const r = e.retos;
  add('racha4', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#local_fire_department"></use></svg>', '4 semanas seguidas en el reto de 52 semanas', r.r52 && racha52(r.r52, hoy) >= 4);
  add('sin-antojos', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#nutrition"></use></svg>', 'Completaste una semana sin antojos', r.sinAntojos && (r.sinAntojos.completadas || 0) > 0);
  add('redondeo500', '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#toll"></use></svg>', 'Juntaste $500 con el redondeo', (r.redondeo?.acumulado || 0) >= 500);
  return l;
}
