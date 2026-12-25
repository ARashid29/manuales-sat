// Estado de la app por perfil, guardado en IndexedDB.
import { db } from './db.js';
import { uid, hoyISO } from './format.js';
import { sanear, normalizarEstado } from './sanear.js';
import { estadoACentavos, estadoAPesos, VERSION_CENTAVOS } from './centavos.js';

// 1: montos en pesos con decimales. 2: montos guardados en centavos enteros (ver centavos.js).
export const VERSION_DATOS = VERSION_CENTAVOS;
const COPIA_PERFIL = (id) => 'perfil:copia-v1:' + id;
const DIAS_COPIA = 30;
/** Forma en que se guarda un perfil (IndexedDB y respaldos): montos en centavos enteros. */
export const paraGuardar = (e) => estadoACentavos(e);

export function estadoInicial(nombre = 'Yo') {
  return {
    version: VERSION_DATOS,
    nombre,
    configurado: false,
    config: {
      salario: 0, periodicidad: 'quincenal', tipo: 'neto', objetivo: 'controlar',
      ingreso: 'fijo', // 'fijo' (sueldo) o 'variable' (sin sueldo fijo: cuenta lo que de verdad entra)
      diaPagoMensual: 30, fechaAncla: hoyISO(), zona: 'general', otrosIngresosFijos: 0,
      estrategiaDeudas: 'avalancha', // plan para salir de deudas: 'avalancha' o 'bola'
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
let fallaGuardado = null;        // último error al guardar (null = lo último se guardó bien)
const oyentesGuardado = new Set();

/** Lee meta. Si los datos están cifrados con PIN y aún no se escribe, devuelve null (hay que llamar cargar() después). */
export async function iniciar() {
  meta = (await db.get('meta')) || null;
  if (await db.conPIN() && !(await db.abierta())) return null;
  return cargar();
}
let metaAlterada = false;
/** ¿Se detectó (y reparó) un «meta» alterado al abrir? Se avisa una vez. */
export const fueAlteradaMeta = () => { const x = metaAlterada; metaAlterada = false; return x; };
export async function cargar() {
  await db.cifrarPendientes(); // datos de versiones anteriores quedan cifrados (y migrados al esquema 2) al abrir
  const v = await db.metaVerificada(); // la copia cifrada manda sobre la visible
  meta = v.meta || null; metaAlterada = v.alterada;
  await db.limpiarCopiaVieja(30);
  if (!meta) {
    const id = uid();
    meta = { perfiles: [{ id, nombre: 'Yo' }], activo: id, pin: null };
    estado = estadoInicial('Yo');
    await db.set('perfil:' + id, paraGuardar(estado));
    await db.set('meta', meta);
  } else {
    estado = await leerPerfil(meta.activo);
    await limpiarCopias();
  }
  return estado;
}

/**
 * Lee un perfil. Si está en el esquema anterior (pesos con decimales), lo migra a centavos y guarda una copia
 * exacta de lo anterior en el MISMO paso: si algo falla, el perfil queda como estaba.
 */
async function leerPerfil(id) {
  const crudo = await db.get('perfil:' + id);
  if (!crudo) return estadoInicial();
  const esV1 = !(crudo.version >= VERSION_CENTAVOS);
  const original = esV1 ? structuredClone(crudo) : null; // copia exacta solo si hay que migrar
  const e = migrar(crudo);
  if (esV1) {
    await db.setVarios({ ['perfil:' + id]: paraGuardar(e), [COPIA_PERFIL(id)]: { fecha: new Date().toISOString(), datos: original } });
  }
  return e;
}
/** Borra las copias previas a la migración que tengan más de 30 días. */
async function limpiarCopias() {
  for (const p of meta?.perfiles || []) {
    const c = await db.get(COPIA_PERFIL(p.id)).catch(() => null);
    if (c && !(Date.now() - Date.parse(c.fecha) < DIAS_COPIA * 86400000)) await db.del(COPIA_PERFIL(p.id));
  }
}
/**
 * Deshace la migración a centavos de un perfil: lo deja exactamente como estaba (pesos, version 1).
 * Los cambios hechos después de migrar se pierden. Sirve para volver a una versión anterior de la app.
 */
export async function deshacerCentavos(id) {
  const c = await db.get(COPIA_PERFIL(id));
  if (!c?.datos) throw new Error('No hay copia previa de este perfil.');
  clearTimeout(temporizador);
  await db.setVarios({ ['perfil:' + id]: c.datos }, [COPIA_PERFIL(id)]);
  return c.datos;
}

/** Completa campos que falten en datos guardados por versiones anteriores. */
export function migrar(e) {
  e = estadoAPesos(e); // un perfil guardado en centavos vuelve a pesos para la app
  const base = estadoInicial(typeof e?.nombre === 'string' ? e.nombre : 'Yo');
  e = normalizarEstado(e, base);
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

/**
 * Avisa cuando guardar falla (fn(error)) y cuando vuelve a funcionar (fn(null)).
 * Sin esto, un cambio podía verse en pantalla y perderse al recargar (almacenamiento lleno, base cerrada…).
 */
export function alCambiarGuardado(fn) { oyentesGuardado.add(fn); return () => oyentesGuardado.delete(fn); }
export const ultimaFallaGuardado = () => fallaGuardado;
function avisarGuardado(err) { oyentesGuardado.forEach((o) => { try { o(err); } catch { /* un aviso roto no detiene el guardado */ } }); }

function programarGuardado() {
  clearTimeout(temporizador);
  // El error ya se avisa en guardarYa; aquí solo se evita una promesa rechazada sin manejar.
  temporizador = setTimeout(() => { guardarYa().catch(() => {}); }, 150);
}
/** Guarda el perfil activo ya. Si falla, avisa y lanza el error; el siguiente cambio lo vuelve a intentar. */
export async function guardarYa() {
  clearTimeout(temporizador);
  try {
    await db.set('perfil:' + meta.activo, paraGuardar(estado));
  } catch (err) {
    fallaGuardado = err || new Error('No se pudo guardar.');
    avisarGuardado(fallaGuardado);
    throw err;
  }
  if (fallaGuardado) { fallaGuardado = null; avisarGuardado(null); }
}
export async function guardarMeta() { await db.set('meta', meta); }

export async function crearPerfil(nombre, datos = null) {
  await guardarYa();
  const id = uid();
  const nuevo = datos ? migrar({ ...datos, nombre }) : estadoInicial(nombre);
  meta.perfiles.push({ id, nombre });
  await db.set('perfil:' + id, paraGuardar(nuevo));
  await guardarMeta();
  return id;
}

export async function cambiarPerfil(id) {
  await guardarYa();
  meta.activo = id;
  estado = await leerPerfil(id);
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
  await db.setVarios({}, ['perfil:' + id, COPIA_PERFIL(id)]);
  if (meta.activo === id) await cambiarPerfil(meta.perfiles[0].id);
  else await guardarMeta();
}

/** Respaldo completo: todos los perfiles (sin el PIN). */
export async function exportarTodo() {
  // Si guardar falla (almacenamiento lleno), el respaldo igual sale con lo que está en pantalla: es la salida del usuario.
  try { await guardarYa(); } catch { /* se avisa con el aviso fijo; el perfil activo se toma de memoria */ }
  const perfiles = [];
  for (const p of meta.perfiles) perfiles.push({ id: p.id, nombre: p.nombre, datos: paraGuardar(p.id === meta.activo ? estado : migrar((await db.get('perfil:' + p.id)) || estadoInicial(p.nombre))) });
  return { app: 'mi-sueldo', tipo: 'respaldo', version: VERSION_DATOS, fecha: new Date().toISOString(), activo: meta.activo, perfiles };
}

export const MAX_RESPALDO = 20 * 1024 * 1024; // 20 MB
/**
 * Revisa el tamaño ANTES de leer el archivo (un archivo enorme podría congelar o cerrar la app).
 * leer(file) devuelve el texto; solo se llama si el tamaño es válido.
 */
export async function leerRespaldo(file, leer) {
  const tam = Number(file?.size);
  if (!Number.isFinite(tam) || tam < 0) throw new Error('No se pudo leer el archivo.');
  if (tam > MAX_RESPALDO) throw new Error('El respaldo es muy grande (más de 20 MB). Revisa que sea el archivo correcto.');
  return leer(file);
}
/** Convierte el texto de un archivo en objeto. Un JSON incompleto o dañado se rechaza con un mensaje claro. */
export function interpretarRespaldo(texto) {
  try { return JSON.parse(texto); } catch { throw new Error('El archivo no es un respaldo válido o está incompleto.'); }
}

/** Valida y restaura un respaldo. Reemplaza los datos actuales. */
export function validarRespaldo(obj) {
  if (!obj || obj.app !== 'mi-sueldo' || obj.tipo !== 'respaldo' || !Array.isArray(obj.perfiles) || !obj.perfiles.length) {
    throw new Error('El archivo no es un respaldo de Mi Sueldo.');
  }
  // Un respaldo de una versión más nueva podría traer datos que esta versión no entiende: no se mezcla.
  if (obj.version != null && !(Number.isInteger(obj.version) && obj.version >= 1 && obj.version <= VERSION_DATOS)) {
    throw new Error('El respaldo es de una versión de Mi Sueldo que esta app no reconoce. Actualiza la app e inténtalo de nuevo.');
  }
  for (const p of obj.perfiles) if (!p.datos || !Array.isArray(p.datos.movimientos)) throw new Error('El respaldo está incompleto o dañado.');
  return true;
}
export async function importarTodo(entrada) {
  validarRespaldo(entrada);
  const obj = sanear(entrada);
  validarRespaldo(obj);
  // Todo se valida y normaliza ANTES de borrar los datos actuales: un archivo malo no deja la app vacía.
  const perfiles = obj.perfiles.slice(0, 20).map((p) => ({ id: p.id || uid(), nombre: typeof p.nombre === 'string' && p.nombre ? p.nombre : 'Perfil', datos: migrar(p.datos) }));
  const pin = meta?.pin || null;
  const nuevoMeta = { perfiles: perfiles.map((p) => ({ id: p.id, nombre: p.nombre })), activo: obj.activo, pin };
  if (!nuevoMeta.perfiles.some((p) => p.id === nuevoMeta.activo)) nuevoMeta.activo = nuevoMeta.perfiles[0].id;
  // Un solo paso: o se restaura todo o no cambia nada. Se conserva la protección actual (PIN o dispositivo).
  const registros = { meta: nuevoMeta };
  for (const p of perfiles) registros['perfil:' + p.id] = paraGuardar(p.datos);
  await db.reemplazar(registros);
  meta = nuevoMeta;
  estado = perfiles.find((p) => p.id === meta.activo).datos;
  oyentes.forEach((o) => o(estado));
}

export async function borrarTodo() {
  clearTimeout(temporizador);
  await db.borrarTodo();
  // Solo las llaves de esta app: el origen puede ser compartido con otros sitios.
  try { Object.keys(localStorage).filter((k) => k.startsWith('ms-')).forEach((k) => localStorage.removeItem(k)); } catch { /* */ }
  meta = null; estado = null;
}

/** Vuelve a pintar sin guardar (cambios solo de interfaz). */
export function refrescar() { oyentes.forEach((o) => o(estado)); }
