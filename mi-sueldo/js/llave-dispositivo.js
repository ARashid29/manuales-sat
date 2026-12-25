// Huella o rostro como llave (WebAuthn con la extensión PRF). Opcional: el PIN o la contraseña siguen sirviendo.
// No hay servidor: la credencial solo se usa para obtener 32 bytes secretos (PRF) que el autenticador entrega
// después de verificar tu huella o rostro. Esos bytes nunca se guardan; envuelven la llave raíz (ver db.js).
const aleatorio = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));
const TIEMPO = 60000;

/** ¿El navegador puede intentarlo? (La PRF se confirma al registrar: no todos los autenticadores la ofrecen.) */
export async function puedeUsarse() {
  if (!globalThis.isSecureContext || !globalThis.PublicKeyCredential || !navigator.credentials?.create) return false;
  try {
    const cap = await PublicKeyCredential.getClientCapabilities?.();
    if (cap && cap['extension:prf'] === false) return false;
  } catch { /* sin getClientCapabilities: se intenta al registrar */ }
  return true;
}

function salidaPRF(cred) {
  const r = cred?.getClientExtensionResults?.().prf;
  const s = r?.results?.first;
  return s ? new Uint8Array(s instanceof ArrayBuffer ? s : s.buffer.slice(s.byteOffset, s.byteOffset + s.byteLength)) : null;
}

/** Pide la huella o rostro y devuelve la salida de la PRF (32 bytes) o lanza un error claro. */
export async function obtenerSalida(credId, entrada) {
  let cred;
  try {
    cred = await navigator.credentials.get({ publicKey: {
      challenge: aleatorio(32), timeout: TIEMPO, userVerification: 'required',
      allowCredentials: [{ type: 'public-key', id: credId }],
      extensions: { prf: { eval: { first: entrada } } },
    } });
  } catch (err) { throw new Error(err?.name === 'NotAllowedError' ? 'Se canceló o no se reconoció la huella.' : 'No se pudo usar la huella o rostro en este dispositivo.'); }
  const s = salidaPRF(cred);
  if (!s) throw new Error('Este dispositivo no entregó la llave. Usa tu PIN o contraseña.');
  return s;
}

/** Registra una credencial nueva en este dispositivo y devuelve { credId, entrada, salida }. */
export async function registrar() {
  const entrada = aleatorio(32);
  let cred;
  try {
    cred = await navigator.credentials.create({ publicKey: {
      rp: { name: 'Mi Sueldo' },
      user: { id: aleatorio(16), name: 'mi-sueldo', displayName: 'Mi Sueldo' },
      challenge: aleatorio(32), timeout: TIEMPO,
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { userVerification: 'required', residentKey: 'discouraged' },
      extensions: { prf: { eval: { first: entrada } } },
    } });
  } catch (err) { throw new Error(err?.name === 'NotAllowedError' ? 'Se canceló el registro.' : 'Este dispositivo no permite registrar la huella o rostro.'); }
  const ext = cred?.getClientExtensionResults?.().prf;
  if (!ext?.enabled && !ext?.results) throw new Error('Tu dispositivo o navegador no ofrece esta función (WebAuthn PRF). Sigue usando tu PIN o contraseña.');
  const credId = new Uint8Array(cred.rawId);
  // Algunos autenticadores dan la salida al registrar; otros solo al usarla: entonces se pide la huella una vez más.
  const salida = salidaPRF(cred) || (await obtenerSalida(credId, entrada));
  return { credId, entrada, salida };
}
