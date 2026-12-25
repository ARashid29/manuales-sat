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
// La llave la crea el navegador al primer uso y es «no extraíble»: ningún código puede leer sus bytes.
// Otros sitios web no pueden abrir esta base de datos (regla del mismo origen del navegador).
const SE_CIFRA = (k) => typeof k === 'string' && k.startsWith('perfil:');
const LLAVE = 'llave-datos';
let llavePromesa = null;
function llave() {
  if (llavePromesa) return llavePromesa;
  llavePromesa = (async () => {
    const k = await tx('readonly', (s) => s.get(LLAVE));
    if (k && typeof CryptoKey !== 'undefined' && k instanceof CryptoKey) return k;
    const nueva = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    await tx('readwrite', (s) => s.put(nueva, LLAVE));
    return nueva;
  })();
  llavePromesa.catch(() => { llavePromesa = null; });
  return llavePromesa;
}
const esSobre = (v) => v && v.cifrado === 1 && v.datos instanceof ArrayBuffer && v.iv instanceof Uint8Array;
async function cerrar(clave, valor) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  // La clave del registro va como dato adicional: un perfil cifrado no se puede pegar en otro registro.
  const datos = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(clave) }, await llave(), new TextEncoder().encode(JSON.stringify(valor)));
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
  del: (k) => tx('readwrite', (s) => s.delete(k)),
  claves: () => tx('readonly', (s) => s.getAllKeys()),
  // Borra también la llave: la siguiente escritura crea una nueva.
  borrarTodo: async () => { await tx('readwrite', (s) => s.clear()); llavePromesa = null; },
};

/** Pide al navegador que no borre los datos por falta de espacio (si lo permite). */
export async function pedirPersistencia() {
  try { if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist(); } catch { /* opcional */ }
}
