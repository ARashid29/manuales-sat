// Presupuesto 50/30/20 por periodo de pago y categorías. Funciones puras.
import { redondear } from './format.js';

export const CATEGORIAS = [
  { id: 'vivienda', nombre: 'Vivienda', ico: '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#home"></use></svg>', grupo: 'necesidades', peso: 40, color: '#2563eb' },
  { id: 'comida', nombre: 'Comida', ico: '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#shopping_cart"></use></svg>', grupo: 'necesidades', peso: 30, color: '#16a34a' },
  { id: 'transporte', nombre: 'Transporte', ico: '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#directions_bus"></use></svg>', grupo: 'necesidades', peso: 12, color: '#9333ea' },
  { id: 'servicios', nombre: 'Servicios', ico: '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#lightbulb"></use></svg>', grupo: 'necesidades', peso: 10, color: '#0891b2' },
  { id: 'salud', nombre: 'Salud', ico: '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#medical_services"></use></svg>', grupo: 'necesidades', peso: 5, color: '#dc2626' },
  { id: 'educacion', nombre: 'Educación', ico: '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#school"></use></svg>', grupo: 'necesidades', peso: 3, color: '#ca8a04' },
  { id: 'ocio', nombre: 'Ocio', ico: '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#celebration"></use></svg>', grupo: 'gustos', peso: 60, color: '#db2777' },
  { id: 'otros', nombre: 'Otros', ico: '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#inventory_2"></use></svg>', grupo: 'gustos', peso: 40, color: '#64748b' },
  { id: 'deudas', nombre: 'Deudas', ico: '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#credit_card"></use></svg>', grupo: 'ahorro', peso: 50, color: '#ea580c' },
  { id: 'ahorro', nombre: 'Ahorro', ico: '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#savings"></use></svg>', grupo: 'ahorro', peso: 50, color: '#0d9488' },
];
export const CATEGORIAS_INGRESO = [
  { id: 'sueldo', nombre: 'Sueldo', ico: '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#work"></use></svg>' },
  { id: 'extra', nombre: 'Ingreso extra', ico: '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#auto_awesome"></use></svg>' },
  { id: 'prestacion', nombre: 'Aguinaldo/PTU', ico: '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#redeem"></use></svg>' },
  { id: 'otros_ingresos', nombre: 'Otros ingresos', ico: '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#add_circle"></use></svg>' },
];
export const GRUPOS = {
  necesidades: { nombre: 'Necesidades', desc: 'Lo indispensable: casa, comida, transporte, servicios, salud y escuela.' },
  gustos: { nombre: 'Gustos', desc: 'Salidas, antojos, entretenimiento y otros.' },
  ahorro: { nombre: 'Ahorro y deudas', desc: 'Tu yo del futuro: metas, fondo de emergencia y pagar deudas.' },
};

/** Gastos de tickets que el usuario aún no asigna: cuentan en lo gastado pero en ningún grupo del presupuesto. */
export const CATEGORIA_PENDIENTE = { id: 'pendiente', nombre: 'Por clasificar', ico: '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#help"></use></svg>', grupo: null, color: '#9ca3af' };

export const categoria = (id) => CATEGORIAS.find((c) => c.id === id) || CATEGORIAS_INGRESO.find((c) => c.id === id) || (id === CATEGORIA_PENDIENTE.id ? CATEGORIA_PENDIENTE : null) || { id, nombre: id || 'Sin categoría', ico: '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#help"></use></svg>', color: '#64748b' };

/**
 * Propuesta automática 50/30/20 para un ingreso por periodo.
 * Dentro de "ahorro y deudas" se reparte según el objetivo y si hay deudas.
 */
export function propuesta(ingreso, porcentajes = { necesidades: 50, gustos: 30, ahorro: 20 }, { objetivo = 'controlar', tieneDeudas = false } = {}) {
  const montos = {};
  const pesoAhorro = !tieneDeudas ? { deudas: 0, ahorro: 100 } : objetivo === 'deudas' ? { deudas: 70, ahorro: 30 } : { deudas: 50, ahorro: 50 };
  for (const g of Object.keys(GRUPOS)) {
    const total = ingreso * (porcentajes[g] || 0) / 100;
    const cats = CATEGORIAS.filter((c) => c.grupo === g);
    const pesos = cats.map((c) => (g === 'ahorro' ? pesoAhorro[c.id] : c.peso));
    const suma = pesos.reduce((a, b) => a + b, 0) || 1;
    cats.forEach((c, i) => { montos[c.id] = redondear(total * pesos[i] / suma, 0); });
  }
  return montos;
}

/** Presupuesto vigente: el personalizado del usuario o la propuesta automática. */
export function presupuestoVigente(e, ingreso) {
  const p = e.presupuesto;
  if (p.personalizado && p.montos && Object.keys(p.montos).length) return { ...p.montos };
  return propuesta(ingreso, p.porcentajes, { objetivo: e.config.objetivo, tieneDeudas: (e.deudas || []).length > 0 });
}

export function totalesPorGrupo(montos) {
  const t = { necesidades: 0, gustos: 0, ahorro: 0 };
  for (const c of CATEGORIAS) t[c.grupo] += +montos[c.id] || 0;
  return t;
}

/** Lo que el gasto le cuesta al usuario: en gastos compartidos solo su parte. */
export function montoPropio(m) { return m.compartido ? (m.miParte ?? m.monto) : m.monto; }

/** Suma de gastos por categoría dentro de un rango de fechas. */
/** ¿El gasto tiene una categoría del presupuesto? Sin categoría, «Por clasificar» o una que ya no existe → no. */
export const conCategoria = (m) => CATEGORIAS.some((c) => c.id === m.categoria);
/**
 * Gasto por categoría entre dos fechas, de todos los movimientos de gasto de cualquier cuenta (efectivo, débito o
 * tarjeta). Todo gasto sin categoría válida se cuenta en «Otros», para que ningún gasto quede fuera del presupuesto.
 */
export function gastoPorCategoria(movimientos, inicio, fin) {
  const r = {};
  for (const m of movimientos) {
    if (m.tipo !== 'gasto' || m.fecha < inicio || m.fecha > fin) continue;
    const id = conCategoria(m) ? m.categoria : 'otros';
    r[id] = (r[id] || 0) + montoPropio(m);
  }
  return r;
}
/** Parte de «Otros» que viene de gastos sin categoría (para invitar a clasificarlos). */
export function sinCategoria(movimientos, inicio, fin) {
  let s = 0;
  for (const m of movimientos) if (m.tipo === 'gasto' && m.fecha >= inicio && m.fecha <= fin && !conCategoria(m)) s += montoPropio(m);
  return Math.round(s * 100) / 100;
}

/** verde < 80 %, amarillo 80–100 %, rojo > 100 % */
export function semaforo(gastado, presupuesto) {
  if (!presupuesto) return gastado > 0 ? 'rojo' : 'verde';
  const p = gastado / presupuesto;
  return p > 1 ? 'rojo' : p >= 0.8 ? 'amarillo' : 'verde';
}

export function validarPorcentajes(p) {
  const suma = (+p.necesidades || 0) + (+p.gustos || 0) + (+p.ahorro || 0);
  return Math.abs(suma - 100) < 0.01 ? null : `Los porcentajes deben sumar 100 % (ahora suman ${suma} %).`;
}
