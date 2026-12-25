// Cifrado con Web Crypto: AES-GCM 256 con clave derivada por PBKDF2-SHA-256. Y hash de PIN con salt.
// Funciona en navegador y en Node 20+ (globalThis.crypto).
const subtle = globalThis.crypto.subtle;
const ITER_RESPALDO = 310000;
const ITER_PIN = 150000;

export function aB64(bytes) {
  let s = '';
  const b = new Uint8Array(bytes);
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
export function deB64(txt) { return Uint8Array.from(atob(txt), (c) => c.charCodeAt(0)); }
const aleatorio = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));

async function derivarClave(contrasena, salt, iter) {
  const base = await subtle.importKey('raw', new TextEncoder().encode(contrasena), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Cifra cualquier objeto JSON con una contraseña. Devuelve un objeto JSON listo para guardar. */
export async function cifrar(objeto, contrasena, contenido = 'respaldo') {
  if (!contrasena) throw new Error('Falta la contraseña.');
  const salt = aleatorio(16), iv = aleatorio(12);
  const clave = await derivarClave(contrasena, salt, ITER_RESPALDO);
  const datos = new TextEncoder().encode(JSON.stringify(objeto));
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, clave, datos);
  return {
    app: 'mi-sueldo', tipo: 'cifrado', contenido, v: 1,
    kdf: { alg: 'PBKDF2', hash: 'SHA-256', iter: ITER_RESPALDO, salt: aB64(salt) },
    cifrado: { alg: 'AES-GCM', iv: aB64(iv), datos: aB64(ct) },
  };
}

export function esCifrado(obj) { return obj && obj.app === 'mi-sueldo' && obj.tipo === 'cifrado' && obj.cifrado?.datos; }

export async function descifrar(paquete, contrasena) {
  if (!esCifrado(paquete)) throw new Error('El archivo no es un respaldo cifrado de Mi Sueldo.');
  const iter = Number(paquete.kdf?.iter);
  if (!Number.isInteger(iter) || iter < 100000 || iter > 2000000) throw new Error('El archivo cifrado no es válido.');
  try {
    const clave = await derivarClave(contrasena, deB64(paquete.kdf.salt), paquete.kdf.iter);
    const pt = await subtle.decrypt({ name: 'AES-GCM', iv: deB64(paquete.cifrado.iv) }, clave, deB64(paquete.cifrado.datos));
    return JSON.parse(new TextDecoder().decode(pt));
  } catch {
    throw new Error('La contraseña no es correcta o el archivo está dañado.');
  }
}

/** Código de texto compacto (para copiar y pegar) a partir de un paquete cifrado. */
export function paqueteACodigo(p) { return 'MS1.' + btoa(unescape(encodeURIComponent(JSON.stringify(p)))); }
export function codigoAPaquete(c) {
  const t = String(c).trim();
  if (t.length > 2_000_000) throw new Error('El código es demasiado largo.');
  if (!t.startsWith('MS1.')) throw new Error('El código no es de Mi Sueldo.');
  return JSON.parse(decodeURIComponent(escape(atob(t.slice(4)))));
}

// ---------- PIN ----------
async function pbkdf2Bits(texto, salt, iter) {
  const base = await subtle.importKey('raw', new TextEncoder().encode(texto), 'PBKDF2', false, ['deriveBits']);
  return aB64(await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, 256));
}
export async function hashPIN(pin) {
  const salt = aleatorio(16);
  return { salt: aB64(salt), iter: ITER_PIN, hash: await pbkdf2Bits(pin, salt, ITER_PIN) };
}
export async function verificarPIN(pin, reg) {
  if (!reg) return true;
  const h = await pbkdf2Bits(pin, deB64(reg.salt), reg.iter);
  // Comparación en tiempo constante
  let dif = h.length ^ reg.hash.length;
  for (let i = 0; i < Math.min(h.length, reg.hash.length); i++) dif |= h.charCodeAt(i) ^ reg.hash.charCodeAt(i);
  return dif === 0;
}
export function pinValido(pin) { return /^\d{4,6}$/.test(String(pin)); }
/** Contraseña de bloqueo: 8 a 128 caracteres, con al menos una letra y un número. */
export const claveValida = (c) => typeof c === 'string' && c.length >= 8 && c.length <= 128 && /\p{L}/u.test(c) && /\d/.test(c);
