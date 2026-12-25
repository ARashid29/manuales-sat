// Almacenamiento local en IndexedDB (clave-valor). Nada sale del dispositivo.
let NOMBRE = 'mi-sueldo';
const TIENDA = 'kv';
let dbPromesa = null;
let almacenAlterno = null; // solo pruebas: almacén en memoria con la misma interfaz (Node no tiene IndexedDB)

/** Solo pruebas: usa otra base (para no tocar los datos reales) o un almacén en memoria. */
export function usarBase(nombre, alterno = null) {
  dbPromesa?.then((d) => d.close()).catch(() => {});
  NOMBRE = nombre; almacenAlterno = alterno; dbPromesa = null; llavesPromesa = null;
}

function abrir() {
  if (dbPromesa) return dbPromesa;
  dbPromesa = new Promise((resolve, reject) => {
    const req = indexedDB.open(NOMBRE, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(TIENDA);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromesa;
}

/** Una transacción: todo lo que haga fn se aplica junto o nada (si fn lanza un error, se aborta). */
function tx(modo, fn) {
  if (almacenAlterno) return almacenAlterno.tx(modo, fn);
  return abrir().then((db) => new Promise((resolve, reject) => {
    const t = db.transaction(TIENDA, modo);
    let r;
    try { r = fn(t.objectStore(TIENDA)); } catch (err) { try { t.abort(); } catch { /* ya abortada */ } reject(err); return; }
    t.oncomplete = () => resolve(r && 'result' in r ? r.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('La escritura se canceló.'));
  }));
}
/** Lee varios registros crudos (tal como están guardados) en una sola transacción. */
function leerCrudos(claves) {
  return tx('readonly', (s) => { const r = {}; claves.forEach((k) => { r[k] = s.get(k); }); return { get result() { const o = {}; for (const k of claves) o[k] = r[k].result; return o; } }; });
}

// ---------- Cifrado automático en reposo (esquema 2) ----------
// Cada perfil (tus movimientos, cuentas y metas) se guarda cifrado con AES-GCM 256.
// Hay una llave raíz (HKDF) y de ella se derivan llaves por propósito: una para los datos y otra para «meta».
// Sin PIN: la raíz la guarda el navegador como «no extraíble» (ningún código puede leer sus bytes).
// Con PIN: los bytes de la raíz se guardan envueltos (cifrados) con una llave derivada del PIN y solo existen en memoria.
// Otros sitios web no pueden abrir esta base de datos (regla del mismo origen del navegador).
const SE_CIFRA = (k) => typeof k === 'string' && k.startsWith('perfil:');
const LLAVE_V1 = 'llave-datos', RAIZ = 'raiz', MODO = 'modo-llave', ENVUELTA = 'llave-pin', PRF = 'llave-prf';
const ESQUEMA = 'esquema', COPIA = 'copia-v1', META = 'meta', META_CIFRADA = 'meta-cifrada';
export const VERSION_ESQUEMA = 2;
export const ITER_PIN_LLAVE = 600000;
const AD_LLAVE = new TextEncoder().encode('mi-sueldo/llave-pin');
const AD_PRF = new TextEncoder().encode('mi-sueldo/llave-prf');
const INFO_PRF = new TextEncoder().encode('mi-sueldo/llave-dispositivo/v2');
const INFO_DATOS = new TextEncoder().encode('mi-sueldo/datos/v2');
const INFO_META = new TextEncoder().encode('mi-sueldo/meta/v2');
const SAL_HKDF = new TextEncoder().encode('mi-sueldo/hkdf/v2');
const USOS = ['encrypt', 'decrypt'];
const subtle = () => globalThis.crypto.subtle;
const aleatorio = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));
const esLlave = (k) => k && typeof CryptoKey !== 'undefined' && k instanceof CryptoKey;
const esSobre = (v, version) => v && v.cifrado === version && v.datos instanceof ArrayBuffer && v.iv instanceof Uint8Array;
const errorPIN = () => new Error('Tus datos están protegidos con PIN. Escríbelo para abrirlos.');

let llavesPromesa = null; // { datos, meta } derivadas de la raíz; solo en memoria

/** Importa 32 bytes como raíz HKDF no extraíble y los borra de memoria. */
async function raizDeBytes(bytes) {
  try { return await subtle().importKey('raw', bytes, 'HKDF', false, ['deriveKey']); } finally { bytes.fill(0); }
}
async function derivar(raiz) {
  const d = (info) => subtle().deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: SAL_HKDF, info }, raiz, { name: 'AES-GCM', length: 256 }, false, USOS);
  return { datos: await d(INFO_DATOS), meta: await d(INFO_META) };
}
async function derivarDePIN(pin, salt, iter) {
  const base = await subtle().importKey('raw', new TextEncoder().encode(String(pin)), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, USOS);
}
const envolturaValida = (r) => r && r.salt instanceof Uint8Array && r.iv instanceof Uint8Array && r.datos instanceof ArrayBuffer && Number.isInteger(r.iter) && r.iter >= 100000 && r.iter <= 5000000;
/** Desenvuelve los bytes guardados con el PIN. Devuelve los bytes o null si el PIN no es correcto. */
async function bytesConPIN(pin, r) {
  if (!envolturaValida(r)) return null;
  try { return new Uint8Array(await subtle().decrypt({ name: 'AES-GCM', iv: r.iv, additionalData: AD_LLAVE }, await derivarDePIN(pin, r.salt, r.iter), r.datos)); } catch { return null; }
}
async function envolverConPIN(pin, bytes) {
  const salt = aleatorio(16), iv = aleatorio(12);
  const datos = await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: AD_LLAVE }, await derivarDePIN(pin, salt, ITER_PIN_LLAVE), bytes);
  return { v: VERSION_ESQUEMA, salt, iv, iter: ITER_PIN_LLAVE, datos };
}

// Huella o rostro (WebAuthn PRF, opcional): el autenticador da 32 bytes secretos que nunca salen de él sin tu huella.
// De esos bytes (HKDF) sale una llave que envuelve la MISMA raíz que el PIN; el PIN o la contraseña siguen sirviendo.
async function llaveDePRF(salida, hsal) {
  const base = await subtle().importKey('raw', salida, 'HKDF', false, ['deriveKey']);
  return subtle().deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: hsal, info: INFO_PRF }, base, { name: 'AES-GCM', length: 256 }, false, USOS);
}
const prfValido = (r) => r && r.credId instanceof Uint8Array && r.credId.length >= 16 && r.credId.length <= 1023 && r.entrada instanceof Uint8Array && r.entrada.length === 32
  && r.hsal instanceof Uint8Array && r.iv instanceof Uint8Array && r.datos instanceof ArrayBuffer;
const bytesSalida = (x) => (x instanceof ArrayBuffer || ArrayBuffer.isView(x)) && x.byteLength >= 32;

async function cerrar(clave, valor, k) {
  const iv = aleatorio(12);
  // La clave del registro va como dato adicional: un perfil cifrado no se puede pegar en otro registro.
  const datos = await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(clave) }, k, new TextEncoder().encode(JSON.stringify(valor)));
  return { cifrado: VERSION_ESQUEMA, iv, datos };
}
async function abrirCon(clave, sobre, k) {
  const pt = await subtle().decrypt({ name: 'AES-GCM', iv: sobre.iv, additionalData: new TextEncoder().encode(clave) }, k, sobre.datos);
  return JSON.parse(new TextDecoder().decode(pt));
}
const ERROR_LEER = 'No se pudieron leer tus datos cifrados (la llave de este navegador no coincide o los datos están dañados). Restaura un respaldo.';

/** ¿Hay PIN? Basta con que exista la llave envuelta, aunque alguien haya cambiado el modo a mano. */
async function hayPIN() {
  const r = await leerCrudos([MODO, ENVUELTA]);
  return r[MODO] === 'pin' || !!r[ENVUELTA];
}

/**
 * Datos del esquema 1 (v1.9–v1.10): la llave AES se usaba directo y no había copia de «meta».
 * Se migran en UNA transacción: se guarda una copia exacta de lo anterior (para poder deshacer),
 * se crea la raíz nueva, se vuelve a cifrar todo y se pone el marcador. Si algo falla, nada cambia.
 */
async function migrarDesdeV1(llaveV1, pin = null) {
  const claves = await tx('readonly', (s) => s.getAllKeys());
  const crudos = await leerCrudos(claves);
  const perfiles = {};
  for (const k of claves.filter(SE_CIFRA)) {
    const v = crudos[k];
    if (v === undefined || v === null) continue;
    if (esSobre(v, 1)) {
      if (!llaveV1) throw new Error(ERROR_LEER);
      try { perfiles[k] = await abrirCon(k, v, llaveV1); } catch { throw new Error(ERROR_LEER); }
    } else perfiles[k] = v; // datos de antes de v1.9, sin cifrar
  }
  const bytes = aleatorio(32);
  const escribir = {};
  if (pin) { escribir[ENVUELTA] = await envolverConPIN(pin, bytes); escribir[MODO] = 'pin'; }
  const raiz = await raizDeBytes(bytes);
  if (!pin) { escribir[RAIZ] = raiz; escribir[MODO] = 'dispositivo'; }
  const llaves = await derivar(raiz);
  for (const [k, v] of Object.entries(perfiles)) escribir[k] = await cerrar(k, v, llaves.datos);
  if (crudos[META] && typeof crudos[META] === 'object') escribir[META_CIFRADA] = await cerrar(META, crudos[META], llaves.meta);
  escribir[ESQUEMA] = VERSION_ESQUEMA;
  const hayDatos = Object.keys(perfiles).length > 0 || crudos[META];
  if (hayDatos) escribir[COPIA] = { fecha: new Date().toISOString(), registros: crudos };
  await tx('readwrite', (s) => {
    s.delete(LLAVE_V1);
    if (!pin) s.delete(ENVUELTA);
    for (const [k, v] of Object.entries(escribir)) s.put(v, k);
  });
  return llaves;
}

function llaves() {
  if (llavesPromesa) return llavesPromesa;
  llavesPromesa = (async () => {
    const r = await leerCrudos([ESQUEMA, RAIZ, LLAVE_V1, MODO, ENVUELTA]);
    const conPIN = r[MODO] === 'pin' || !!r[ENVUELTA];
    if (r[ESQUEMA] === VERSION_ESQUEMA) {
      if (conPIN) throw errorPIN();
      if (esLlave(r[RAIZ])) return derivar(r[RAIZ]);
      // La raíz desapareció: no se inventa otra si hay datos, porque quedarían ilegibles sin avisar.
      const claves = await tx('readonly', (s) => s.getAllKeys());
      if (claves.some(SE_CIFRA)) throw new Error('No se encontró la llave de tus datos en este navegador. Puedes restaurar un respaldo para recuperarlos.');
    } else if (conPIN) throw errorPIN(); // esquema 1 con PIN: se migra al escribir el PIN
    else return migrarDesdeV1(esLlave(r[LLAVE_V1]) ? r[LLAVE_V1] : null);
    // Base nueva (o vacía): raíz nueva directamente en el esquema 2.
    const raiz = await raizDeBytes(aleatorio(32));
    await tx('readwrite', (s) => { s.put(raiz, RAIZ); s.put('dispositivo', MODO); s.put(VERSION_ESQUEMA, ESQUEMA); });
    return derivar(raiz);
  })();
  llavesPromesa.catch(() => { llavesPromesa = null; });
  return llavesPromesa;
}

/** Abre con el PIN. Esquema 1: migra en el mismo paso. Devuelve las llaves o null si el PIN no es correcto. */
async function llavesConPIN(pin) {
  const r = await leerCrudos([ESQUEMA, ENVUELTA, MODO]);
  const bytes = await bytesConPIN(pin, r[ENVUELTA]);
  if (!bytes) return null;
  if (r[ESQUEMA] === VERSION_ESQUEMA) {
    if (r[MODO] !== 'pin') await tx('readwrite', (s) => s.put('pin', MODO)); // repara un modo alterado a mano
    return derivar(await raizDeBytes(bytes));
  }
  let v1;
  try { v1 = await subtle().importKey('raw', bytes, 'AES-GCM', false, USOS); } finally { bytes.fill(0); }
  return migrarDesdeV1(v1, pin);
}

export const db = {
  get: async (k) => {
    const v = await tx('readonly', (s) => s.get(k));
    if (!SE_CIFRA(k)) return v;
    if (esSobre(v, VERSION_ESQUEMA)) { try { return await abrirCon(k, v, (await llaves()).datos); } catch (err) { if (/PIN|llave/.test(err.message)) throw err; throw new Error(ERROR_LEER); } }
    if (esSobre(v, 1)) { await llaves(); return db.get(k); } // llaves() migra al esquema 2
    return v; // datos viejos sin cifrar: se cifran al migrar
  },
  // Primero cifra y luego escribe en un solo paso: si el cifrado falla, el dato anterior sigue intacto.
  // «meta» se escribe dos veces en el mismo paso: visible (para la pantalla del PIN) y cifrada (la que vale).
  set: async (k, v) => {
    if (SE_CIFRA(k)) { const sobre = await cerrar(k, v, (await llaves()).datos); await tx('readwrite', (s) => s.put(sobre, k)); return; }
    if (k === META) {
      let cifrada = null;
      try { cifrada = await cerrar(META, v, (await llaves()).meta); } catch { /* sin llave aún (PIN): solo la copia visible */ }
      await tx('readwrite', (s) => { s.put(v, META); if (cifrada) s.put(cifrada, META_CIFRADA); });
      return;
    }
    await tx('readwrite', (s) => s.put(v, k));
  },
  /**
   * «meta» comprobada contra su copia cifrada. Si la visible fue alterada (por ejemplo, alguien quitó el PIN
   * o cambió nombres), se repara con la cifrada y se avisa con alterada: true.
   */
  metaVerificada: async () => {
    const r = await leerCrudos([META, META_CIFRADA]);
    const k = (await llaves()).meta;
    if (!esSobre(r[META_CIFRADA], VERSION_ESQUEMA)) {
      if (r[META]) await db.set(META, r[META]); // primera vez: se crea la copia cifrada
      return { meta: r[META] || null, alterada: false };
    }
    let buena;
    try { buena = await abrirCon(META, r[META_CIFRADA], k); } catch { throw new Error(ERROR_LEER); }
    const alterada = JSON.stringify(buena) !== JSON.stringify(r[META]);
    if (alterada) await tx('readwrite', (s) => s.put(buena, META));
    return { meta: buena, alterada };
  },
  /** Cifra los perfiles que aún estén guardados sin cifrar o en el esquema anterior. */
  cifrarPendientes: async () => {
    await llaves();
    for (const k of await tx('readonly', (s) => s.getAllKeys())) {
      if (!SE_CIFRA(k)) continue;
      const v = await tx('readonly', (s) => s.get(k));
      if (v !== undefined && v !== null && !esSobre(v, VERSION_ESQUEMA)) await db.set(k, await db.get(k));
    }
  },
  /** ¿Los datos están cifrados con PIN? */
  conPIN: hayPIN,
  /** ¿Ya se puede leer (llave disponible)? */
  abierta: async () => { try { await llaves(); return true; } catch { return false; } },
  /** Comprueba el PIN sin abrir nada. */
  probarPIN: async (pin) => { const b = await bytesConPIN(pin, (await leerCrudos([ENVUELTA]))[ENVUELTA]); b?.fill(0); return !!b; },
  /** Abre los datos con el PIN. Las llaves quedan solo en memoria. */
  abrirConPIN: async (pin) => { const k = await llavesConPIN(pin); if (!k) return false; llavesPromesa = Promise.resolve(k); return true; },
  /**
   * Vuelve a cifrar todos los perfiles con una raíz nueva: protegida con PIN (pin) o del dispositivo (pin = null).
   * extras: registros que se escriben en el mismo paso (p. ej. meta). Todo o nada: una sola transacción.
   * Se borra la copia previa a la migración: estaba protegida con el PIN o la llave anteriores.
   */
  recifrar: async (pin, extras = {}) => {
    const claves = (await tx('readonly', (s) => s.getAllKeys())).filter(SE_CIFRA);
    const datos = {};
    for (const k of claves) datos[k] = await db.get(k);
    const bytes = aleatorio(32);
    const escribir = {}, borrar = [LLAVE_V1, COPIA];
    borrar.push(PRF); // la raíz cambia: la huella registrada ya no la abre
    if (pin) { escribir[ENVUELTA] = await envolverConPIN(pin, bytes); escribir[MODO] = 'pin'; borrar.push(RAIZ); }
    const raiz = await raizDeBytes(bytes);
    if (!pin) { escribir[RAIZ] = raiz; escribir[MODO] = 'dispositivo'; borrar.push(ENVUELTA); }
    const nuevas = await derivar(raiz);
    for (const k of claves) escribir[k] = await cerrar(k, datos[k], nuevas.datos);
    for (const [k, v] of Object.entries(extras)) { escribir[k] = v; if (k === META) escribir[META_CIFRADA] = await cerrar(META, v, nuevas.meta); }
    escribir[ESQUEMA] = VERSION_ESQUEMA;
    await tx('readwrite', (s) => { borrar.forEach((k) => s.delete(k)); for (const [k, v] of Object.entries(escribir)) s.put(v, k); });
    llavesPromesa = Promise.resolve(nuevas);
  },
  /**
   * Registra la huella o rostro: con el PIN (o contraseña) correcto, envuelve la raíz con la llave que sale de la PRF.
   * credId y entrada (32 bytes al azar) se guardan sin cifrar: sin el autenticador y tu huella no sirven de nada.
   */
  agregarPRF: async (pin, { credId, entrada, salida }) => {
    if (!(credId instanceof Uint8Array) || !(entrada instanceof Uint8Array) || entrada.length !== 32 || !bytesSalida(salida)) return false;
    const r = await leerCrudos([ENVUELTA, ESQUEMA]);
    if (r[ESQUEMA] !== VERSION_ESQUEMA) return false;
    const bytes = await bytesConPIN(pin, r[ENVUELTA]);
    if (!bytes) return false;
    try {
      const hsal = aleatorio(16), iv = aleatorio(12);
      const datos = await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: AD_PRF }, await llaveDePRF(salida, hsal), bytes);
      await tx('readwrite', (s) => s.put({ v: VERSION_ESQUEMA, credId, entrada, hsal, iv, datos }, PRF));
      return true;
    } finally { bytes.fill(0); }
  },
  /** Datos públicos para pedir la huella (id de la credencial y entrada de la PRF), o null si no hay. */
  datosPRF: async () => { const r = (await leerCrudos([PRF]))[PRF]; return prfValido(r) ? { credId: r.credId, entrada: r.entrada } : null; },
  /** Abre con la salida de la PRF. Devuelve false si no corresponde (otra huella, registro alterado o raíz cambiada). */
  abrirConPRF: async (salida) => {
    const r = await leerCrudos([PRF, ESQUEMA]);
    if (r[ESQUEMA] !== VERSION_ESQUEMA || !prfValido(r[PRF]) || !bytesSalida(salida)) return false;
    let bytes;
    try { bytes = new Uint8Array(await subtle().decrypt({ name: 'AES-GCM', iv: r[PRF].iv, additionalData: AD_PRF }, await llaveDePRF(salida, r[PRF].hsal), r[PRF].datos)); } catch { return false; }
    llavesPromesa = Promise.resolve(await derivar(await raizDeBytes(bytes)));
    return true;
  },
  quitarPRF: () => tx('readwrite', (s) => s.delete(PRF)),
  /** Reemplaza todos los perfiles y meta en un solo paso (restaurar respaldo). Conserva el modo de llave actual. */
  reemplazar: async (registros) => {
    const k = await llaves();
    const escribir = {};
    for (const [c, v] of Object.entries(registros)) {
      escribir[c] = SE_CIFRA(c) ? await cerrar(c, v, k.datos) : v;
      if (c === META) escribir[META_CIFRADA] = await cerrar(META, v, k.meta);
    }
    const viejas = (await tx('readonly', (s) => s.getAllKeys())).filter((c) => SE_CIFRA(c) || c === META || c === META_CIFRADA || c === COPIA);
    await tx('readwrite', (s) => { viejas.forEach((c) => s.delete(c)); for (const [c, v] of Object.entries(escribir)) s.put(v, c); });
  },
  /** Escribe (y borra) varios registros en un solo paso; los perfiles se cifran. Todo o nada. */
  setVarios: async (registros, borrar = []) => {
    const k = await llaves();
    const escribir = {};
    for (const [c, v] of Object.entries(registros)) escribir[c] = SE_CIFRA(c) ? await cerrar(c, v, k.datos) : v;
    await tx('readwrite', (s) => { borrar.forEach((c) => s.delete(c)); for (const [c, v] of Object.entries(escribir)) s.put(v, c); });
  },
  /** ¿Hay copia previa a la migración y de cuándo es? */
  copiaPrevia: async () => { const c = await tx('readonly', (s) => s.get(COPIA)); return c?.fecha ? { fecha: c.fecha } : null; },
  /**
   * Deshace la migración: deja la base EXACTAMENTE como estaba antes (esquema 1), en un solo paso.
   * Los cambios hechos después de migrar se pierden. Sirve para volver a una versión anterior de la app.
   */
  deshacerMigracion: async () => {
    const c = await tx('readonly', (s) => s.get(COPIA));
    if (!c || !c.registros || typeof c.registros !== 'object') throw new Error('No hay copia previa para deshacer.');
    await tx('readwrite', (s) => { s.clear(); for (const [k, v] of Object.entries(c.registros)) s.put(v, k); });
    llavesPromesa = null;
  },
  /** Borra la copia previa si tiene más de «dias» días (ocupa espacio y se vuelve vieja). */
  limpiarCopiaVieja: async (dias = 30) => {
    const c = await tx('readonly', (s) => s.get(COPIA));
    if (c && !(Date.now() - Date.parse(c.fecha) < dias * 86400000)) await tx('readwrite', (s) => s.delete(COPIA));
  },
  del: (k) => tx('readwrite', (s) => s.delete(k)),
  /** Solo pruebas: lee y escribe registros tal como están guardados (sin cifrar ni descifrar). */
  crudo: { leer: (k) => tx('readonly', (s) => s.get(k)), poner: (k, v) => tx('readwrite', (s) => s.put(v, k)) },
  /** Solo pruebas: olvida las llaves en memoria, como al recargar la página. */
  olvidarLlaves: () => { llavesPromesa = null; },
  claves: () => tx('readonly', (s) => s.getAllKeys()),
  // Borra también la llave: la siguiente escritura crea una nueva.
  borrarTodo: async () => { await tx('readwrite', (s) => s.clear()); llavesPromesa = null; },
};

/** Pide al navegador que no borre los datos por falta de espacio (si lo permite). */
export async function pedirPersistencia() {
  try { if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist(); } catch { /* opcional */ }
}
