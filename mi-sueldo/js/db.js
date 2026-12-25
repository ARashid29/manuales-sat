// Almacenamiento local en IndexedDB (clave-valor). Nada sale del dispositivo.
const NOMBRE = 'mi-sueldo';
const TIENDA = 'kv';
let dbPromesa = null;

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

function tx(modo, fn) {
  return abrir().then((db) => new Promise((resolve, reject) => {
    const t = db.transaction(TIENDA, modo);
    const r = fn(t.objectStore(TIENDA));
    t.oncomplete = () => resolve(r && 'result' in r ? r.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  }));
}

// ---------- Cifrado automático en reposo ----------
// Cada perfil (tus movimientos, cuentas y metas) se guarda cifrado con AES-GCM 256.
// Sin PIN: la llave la crea el navegador al primer uso y es «no extraíble» (ningún código puede leer sus bytes).
// Con PIN: la llave se guarda envuelta (cifrada) con otra derivada del PIN y solo existe en memoria tras escribirlo.
// Otros sitios web no pueden abrir esta base de datos (regla del mismo origen del navegador).
const SE_CIFRA = (k) => typeof k === 'string' && k.startsWith('perfil:');
const LLAVE = 'llave-datos', MODO = 'modo-llave', ENVUELTA = 'llave-pin';
export const ITER_PIN_LLAVE = 600000;
const AD_LLAVE = new TextEncoder().encode('mi-sueldo/llave-pin');
const USOS = ['encrypt', 'decrypt'];
let llavePromesa = null;
const esLlave = (k) => k && typeof CryptoKey !== 'undefined' && k instanceof CryptoKey;
function llave() {
  if (llavePromesa) return llavePromesa;
  llavePromesa = (async () => {
    const k = await tx('readonly', (s) => s.get(LLAVE));
    if (esLlave(k)) return k;
    // Con PIN no se inventa una llave nueva: hay que escribir el PIN primero.
    if ((await tx('readonly', (s) => s.get(MODO))) === 'pin') throw new Error('Tus datos están protegidos con PIN. Escríbelo para abrirlos.');
    const nueva = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    await tx('readwrite', (s) => s.put(nueva, LLAVE));
    return nueva;
  })();
  llavePromesa.catch(() => { llavePromesa = null; });
  return llavePromesa;
}
const esSobre = (v) => v && v.cifrado === 1 && v.datos instanceof ArrayBuffer && v.iv instanceof Uint8Array;
async function derivarDePIN(pin, salt, iter) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(pin)), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, USOS);
}
/** Desenvuelve la llave de datos con el PIN. Devuelve la CryptoKey o null si el PIN no es correcto. */
async function llaveConPIN(pin) {
  const r = await tx('readonly', (s) => s.get(ENVUELTA));
  if (!r || !(r.salt instanceof Uint8Array) || !Number.isInteger(r.iter) || r.iter < 100000 || r.iter > 5000000) return null;
  let crudo = null;
  try {
    crudo = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: r.iv, additionalData: AD_LLAVE }, await derivarDePIN(pin, r.salt, r.iter), r.datos));
    return await crypto.subtle.importKey('raw', crudo, 'AES-GCM', false, USOS);
  } catch { return null; } finally { crudo?.fill(0); }
}
async function cerrar(clave, valor, k = null) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  // La clave del registro va como dato adicional: un perfil cifrado no se puede pegar en otro registro.
  const datos = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(clave) }, k || await llave(), new TextEncoder().encode(JSON.stringify(valor)));
  return { cifrado: 1, iv, datos };
}
async function abrirSobre(clave, sobre) {
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: sobre.iv, additionalData: new TextEncoder().encode(clave) }, await llave(), sobre.datos);
    return JSON.parse(new TextDecoder().decode(pt));
  } catch { throw new Error('No se pudieron leer tus datos cifrados (la llave de este navegador no coincide o los datos están dañados). Restaura un respaldo.'); }
}

export const db = {
  get: async (k) => {
    const v = await tx('readonly', (s) => s.get(k));
    return SE_CIFRA(k) && esSobre(v) ? abrirSobre(k, v) : v; // los datos viejos sin cifrar se leen tal cual y se cifran al migrar
  },
  // Primero cifra y luego escribe en un solo paso: si el cifrado falla, el dato anterior sigue intacto.
  set: async (k, v) => { const valor = SE_CIFRA(k) ? await cerrar(k, v) : v; await tx('readwrite', (s) => s.put(valor, k)); },
  /** Cifra los perfiles que aún estén guardados sin cifrar (datos de versiones anteriores). */
  cifrarPendientes: async () => {
    for (const k of await tx('readonly', (s) => s.getAllKeys())) {
      if (!SE_CIFRA(k)) continue;
      const v = await tx('readonly', (s) => s.get(k));
      if (v !== undefined && v !== null && !esSobre(v)) await db.set(k, v);
    }
  },
  /** ¿Los datos están cifrados con PIN? */
  conPIN: async () => (await tx('readonly', (s) => s.get(MODO))) === 'pin',
  /** ¿Ya se puede leer (llave disponible)? */
  abierta: async () => { try { await llave(); return true; } catch { return false; } },
  /** Comprueba el PIN sin abrir nada. */
  probarPIN: async (pin) => !!(await llaveConPIN(pin)),
  /** Abre los datos con el PIN. La llave queda solo en memoria. */
  abrirConPIN: async (pin) => { const k = await llaveConPIN(pin); if (!k) return false; llavePromesa = Promise.resolve(k); return true; },
  /**
   * Vuelve a cifrar todos los perfiles con una llave nueva: protegida con PIN (pin) o del dispositivo (pin = null).
   * extras: registros sin cifrar que se escriben en el mismo paso (p. ej. meta). Todo o nada: una sola transacción.
   */
  recifrar: async (pin, extras = {}) => {
    const claves = (await tx('readonly', (s) => s.getAllKeys())).filter(SE_CIFRA);
    const datos = {};
    for (const k of claves) datos[k] = await db.get(k);
    let nueva, escribir = { ...extras }, borrar;
    if (pin) {
      const crudo = crypto.getRandomValues(new Uint8Array(32));
      nueva = await crypto.subtle.importKey('raw', crudo, 'AES-GCM', false, USOS);
      const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
      const env = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: AD_LLAVE }, await derivarDePIN(pin, salt, ITER_PIN_LLAVE), crudo);
      crudo.fill(0);
      escribir[MODO] = 'pin'; escribir[ENVUELTA] = { salt, iv, iter: ITER_PIN_LLAVE, datos: env }; borrar = [LLAVE];
    } else {
      nueva = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, USOS);
      escribir[MODO] = 'dispositivo'; escribir[LLAVE] = nueva; borrar = [ENVUELTA];
    }
    for (const k of claves) escribir[k] = await cerrar(k, datos[k], nueva);
    await tx('readwrite', (s) => { borrar.forEach((k) => s.delete(k)); for (const [k, v] of Object.entries(escribir)) s.put(v, k); });
    llavePromesa = Promise.resolve(nueva);
  },
  /** Reemplaza todos los perfiles y meta en un solo paso (restaurar respaldo). Conserva el modo de llave actual. */
  reemplazar: async (registros) => {
    const escribir = {};
    for (const [k, v] of Object.entries(registros)) escribir[k] = SE_CIFRA(k) ? await cerrar(k, v) : v;
    const viejas = (await tx('readonly', (s) => s.getAllKeys())).filter((k) => SE_CIFRA(k) || k === 'meta');
    await tx('readwrite', (s) => { viejas.forEach((k) => s.delete(k)); for (const [k, v] of Object.entries(escribir)) s.put(v, k); });
  },
  del: (k) => tx('readwrite', (s) => s.delete(k)),
  claves: () => tx('readonly', (s) => s.getAllKeys()),
  // Borra también la llave: la siguiente escritura crea una nueva.
  borrarTodo: async () => { await tx('readwrite', (s) => s.clear()); llavePromesa = null; },
};

/** Pide al navegador que no borre los datos por falta de espacio (si lo permite). */
export async function pedirPersistencia() {
  try { if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist(); } catch { /* opcional */ }
}
