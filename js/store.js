// Estado de la app por perfil, guardado en IndexedDB.
import { db } from './db.js';
import { uid, hoyISO } from './format.js';
import { sanear } from './sanear.js';

export const VERSION_DATOS = 1;

export function estadoInicial(nombre = 'Yo') {
  return {
    version: VERSION_DATOS,
    nombre,
    configurado: false,
    config: {
      salario: 0, periodicidad: 'quincenal', tipo: 'neto', objetivo: 'controlar',
      diaPagoMensual: 30, fechaAncla: hoyISO(), zona: 'general', otrosIngresosFijos: 0,
      modo: 'simple', // 'simple' (lo mínimo) o 'detallado' (explica el porqué)
    },
    cuentas: [{ id: 'efectivo', nombre: 'Efectivo', tipo: 'efectivo', saldoInicial: 0 }],
    movimientos: [],
    recurrentes: [],
    presupuesto: { personalizado: false, porcentajes: { necesidades: 50, gustos: 30, ahorro: 20 }, montos: {} },
    metas: [],
    deudas: [],
    reglas: {},           // palabra clave -> categoría (aprendidas al corregir)
    reducir: [],          // gastos hormiga marcados "lo quiero reducir"
    retos: { activos: false, r52: null, sinAntojos: null, redondeo: { activo: false }, logros: [] },
    familia: { personas: ['Yo'], compartidos: [], presupuestoCompartido: null },
    prestaciones: { antiguedadAnios: 1, diasAguinaldo: 15, primaVacacionalPct: 25, ptuEstimada: 0 },
    alertasOcultas: {},
    ultimoRespaldo: null,
    creado: hoyISO(),
  };
}

let meta = null;      // { perfiles:[{id,nombre}], activo, pin, tema }
let estado = null;
const oyentes = new Set();
let temporizador = null;

export async function iniciar() {
  meta = (await db.get('meta')) || null;
  if (!meta) {
    const id = uid();
    meta = { perfiles: [{ id, nombre: 'Yo' }], activo: id, pin: null };
    estado = estadoInicial('Yo');
    await db.set('perfil:' + id, estado);
    await db.set('meta', meta);
  } else {
    estado = (await db.get('perfil:' + meta.activo)) || estadoInicial();
    migrar(estado);
  }
  return estado;
}

/** Completa campos que falten en datos guardados por versiones anteriores. */
export function migrar(e) {
  const base = estadoInicial(e.nombre);
  for (const k of Object.keys(base)) if (e[k] === undefined) e[k] = base[k];
  for (const k of Object.keys(base.config)) if (e.config[k] === undefined) e.config[k] = base.config[k];
  e.version = VERSION_DATOS;
  return e;
}

export const obtener = () => estado;
export const obtenerMeta = () => meta;

export function suscribir(fn) { oyentes.add(fn); return () => oyentes.delete(fn); }

/** Modifica el estado y lo guarda. */
export function cambiar(fn, { silencioso = false } = {}) {
  fn(estado);
  programarGuardado();
  if (!silencioso) oyentes.forEach((o) => o(estado));
}

function programarGuardado() {
  clearTimeout(temporizador);
  temporizador = setTimeout(guardarYa, 150);
}
export async function guardarYa() {
  clearTimeout(temporizador);
  await db.set('perfil:' + meta.activo, estado);
}
export async function guardarMeta() { await db.set('meta', meta); }

export async function crearPerfil(nombre, datos = null) {
  await guardarYa();
  const id = uid();
  const nuevo = datos ? migrar({ ...datos, nombre }) : estadoInicial(nombre);
  meta.perfiles.push({ id, nombre });
  await db.set('perfil:' + id, nuevo);
  await guardarMeta();
  return id;
}

export async function cambiarPerfil(id) {
  await guardarYa();
  meta.activo = id;
  estado = migrar((await db.get('perfil:' + id)) || estadoInicial());
  await guardarMeta();
  oyentes.forEach((o) => o(estado));
}

export async function renombrarPerfil(id, nombre) {
  const p = meta.perfiles.find((x) => x.id === id);
  if (p) p.nombre = nombre;
  if (id === meta.activo) estado.nombre = nombre;
  await guardarMeta(); await guardarYa();
}

export async function borrarPerfil(id) {
  if (meta.perfiles.length < 2) throw new Error('Debe quedar al menos un perfil.');
  meta.perfiles = meta.perfiles.filter((p) => p.id !== id);
  await db.del('perfil:' + id);
  if (meta.activo === id) await cambiarPerfil(meta.perfiles[0].id);
  else await guardarMeta();
}

/** Respaldo completo: todos los perfiles (sin el PIN). */
export async function exportarTodo() {
  await guardarYa();
  const perfiles = [];
  for (const p of meta.perfiles) perfiles.push({ id: p.id, nombre: p.nombre, datos: await db.get('perfil:' + p.id) });
  return { app: 'mi-sueldo', tipo: 'respaldo', version: VERSION_DATOS, fecha: new Date().toISOString(), activo: meta.activo, perfiles };
}

/** Valida y restaura un respaldo. Reemplaza los datos actuales. */
export function validarRespaldo(obj) {
  if (!obj || obj.app !== 'mi-sueldo' || obj.tipo !== 'respaldo' || !Array.isArray(obj.perfiles) || !obj.perfiles.length) {
    throw new Error('El archivo no es un respaldo de Mi Sueldo.');
  }
  for (const p of obj.perfiles) if (!p.datos || !Array.isArray(p.datos.movimientos)) throw new Error('El respaldo está incompleto o dañado.');
  return true;
}
export async function importarTodo(entrada) {
  validarRespaldo(entrada);
  const obj = sanear(entrada);
  validarRespaldo(obj);
  for (const p of obj.perfiles) { if (!p.id) p.id = uid(); p.nombre = p.nombre || 'Perfil'; }
  const pin = meta?.pin || null;
  await db.borrarTodo();
  meta = { perfiles: obj.perfiles.map((p) => ({ id: p.id, nombre: p.nombre })), activo: obj.activo, pin };
  if (!meta.perfiles.some((p) => p.id === meta.activo)) meta.activo = meta.perfiles[0].id;
  for (const p of obj.perfiles) await db.set('perfil:' + p.id, migrar(p.datos));
  await guardarMeta();
  estado = migrar(await db.get('perfil:' + meta.activo));
  oyentes.forEach((o) => o(estado));
}

export async function borrarTodo() {
  clearTimeout(temporizador);
  await db.borrarTodo();
  try { localStorage.clear(); } catch { /* */ }
  meta = null; estado = null;
}

/** Vuelve a pintar sin guardar (cambios solo de interfaz). */
export function refrescar() { oyentes.forEach((o) => o(estado)); }
