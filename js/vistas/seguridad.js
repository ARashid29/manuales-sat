// Bloqueo opcional con PIN de 4 a 6 dígitos (hash con salt en el dispositivo).
import * as store from '../store.js';
import { $, abrirDialogo, toast, confirmar, errorCampo } from '../ui.js';
import { hashPIN, verificarPIN, pinValido } from '../cripto.js';

const MINUTOS_BLOQUEO = 5;
let bloqueada = false;

/** Muestra la pantalla de PIN si hay uno. Resuelve cuando se desbloquea. */
export function bloquearSiHayPin() {
  const pin = store.obtenerMeta()?.pin;
  if (!pin || bloqueada) return Promise.resolve();
  bloqueada = true;
  return new Promise((resolve) => {
    let valor = '', fallos = 0, esperaHasta = 0;
    const capa = document.createElement('div');
    capa.className = 'bloqueo'; capa.setAttribute('role', 'dialog'); capa.setAttribute('aria-modal', 'true'); capa.setAttribute('aria-labelledby', 'blq-t');
    capa.innerHTML = `
      <img src="icons/icon-192.png" width="72" height="72" alt="">
      <h1 id="blq-t" style="margin-top:1rem">Escribe tu PIN</h1>
      <div class="puntos" aria-hidden="true">${'<span></span>'.repeat(6)}</div>
      <p id="blq-msg" class="sec" role="status" aria-live="assertive"></p>
      <label for="blq-in" class="sr">PIN</label>
      <input id="blq-in" type="password" inputmode="numeric" autocomplete="off" maxlength="6" style="max-width:220px;text-align:center;font-size:1.5rem;letter-spacing:.5rem">
      <div class="teclado">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-n="${n}">${n}</button>`).join('')}<button type="button" data-borrar aria-label="Borrar">⌫</button><button type="button" data-n="0">0</button><button type="button" data-ok aria-label="Entrar">✓</button></div>
      <button type="button" class="btn sec2" style="margin-top:1.5rem" data-olvide>Olvidé mi PIN</button>`;
    document.body.appendChild(capa);
    const fondo = document.querySelectorAll('body > header, body > main, body > nav, body > .fab');
    fondo.forEach((el) => { el.inert = true; });
    const input = $('#blq-in', capa), msg = $('#blq-msg', capa);
    const pintar = () => capa.querySelectorAll('.puntos span').forEach((s, i) => s.classList.toggle('lleno', i < valor.length));
    const intentar = async () => {
      if (Date.now() < esperaHasta) { msg.textContent = `Espera ${Math.ceil((esperaHasta - Date.now()) / 1000)} segundos para intentar de nuevo.`; return; }
      if (valor.length < 4) { msg.textContent = 'El PIN tiene de 4 a 6 dígitos.'; return; }
      if (await verificarPIN(valor, pin)) { capa.remove(); fondo.forEach((el) => { el.inert = false; }); bloqueada = false; resolve(); return; }
      fallos++; valor = ''; input.value = ''; pintar();
      if (fallos >= 5) { esperaHasta = Date.now() + 30000; fallos = 0; msg.textContent = 'Demasiados intentos. Espera 30 segundos.'; }
      else msg.textContent = 'PIN incorrecto. Intenta de nuevo.';
    };
    input.addEventListener('input', () => { valor = input.value.replace(/\D/g, '').slice(0, 6); input.value = valor; pintar(); if (valor.length === 6) intentar(); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') intentar(); });
    capa.addEventListener('click', async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.n !== undefined && valor.length < 6) { valor += b.dataset.n; input.value = valor; pintar(); if (valor.length === 6) intentar(); }
      else if (b.hasAttribute('data-borrar')) { valor = valor.slice(0, -1); input.value = valor; pintar(); }
      else if (b.hasAttribute('data-ok')) intentar();
      else if (b.hasAttribute('data-olvide')) {
        msg.textContent = 'Por seguridad, el PIN no se puede recuperar. Puedes borrar los datos de la app y restaurar un respaldo (el respaldo tiene su propia contraseña).';
        if (await confirmar('Se borrarán TODOS los datos de este teléfono. Después podrás restaurar un respaldo si tienes uno.', { titulo: '¿Borrar todo y empezar de nuevo?', ok: 'Borrar todo', peligro: true })) {
          await store.borrarTodo(); location.reload();
        }
      }
    });
    pintar(); input.focus();
  });
}

export function vigilarInactividad() {
  let oculto = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') oculto = Date.now();
    else if (oculto && Date.now() - oculto > MINUTOS_BLOQUEO * 60000) bloquearSiHayPin();
  });
}

export default {
  titulo: 'Bloqueo con PIN',
  render() {
    const tiene = !!store.obtenerMeta().pin;
    return `<h1>Bloqueo con PIN</h1>
      <div class="tarjeta">
        <p>Estado: <strong>${tiene ? '🔒 Activado' : '🔓 Desactivado'}</strong></p>
        <p>Con PIN, la app pide un código de 4 a 6 dígitos al abrirla y si la dejas de usar más de ${MINUTOS_BLOQUEO} minutos.</p>
        <div class="acciones">${tiene ? '<button class="btn" id="cambiar-pin">Cambiar PIN</button><button class="btn sec2" id="quitar-pin">Quitar PIN</button>' : '<button class="btn" id="poner-pin">Activar PIN</button>'}</div>
      </div>
      <div class="aviso info">
        <h2>Para que sepas (con honestidad)</h2>
        <ul>
          <li>El PIN evita que alguien con tu teléfono en la mano vea tus finanzas de un vistazo.</li>
          <li>Tu PIN no se guarda: se guarda una "huella" (hash con sal, PBKDF2) que no permite saber cuál es.</li>
          <li><strong>No es cifrado bancario.</strong> Los datos de la app no se cifran con el PIN; alguien con conocimientos técnicos y acceso al teléfono desbloqueado podría leerlos.</li>
          <li>Lo más importante es el bloqueo de tu teléfono (huella, rostro o contraseña).</li>
          <li>Si olvidas el PIN no se puede recuperar. Haz respaldos: esos sí van cifrados con contraseña.</li>
        </ul>
      </div>`;
  },
  montar(raiz) {
    raiz.addEventListener('click', async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.id === 'poner-pin' || b.id === 'cambiar-pin') {
        if (b.id === 'cambiar-pin' && !(await pedirPinActual())) return;
        definirPin();
      } else if (b.id === 'quitar-pin') {
        if (!(await pedirPinActual())) return;
        store.obtenerMeta().pin = null; await store.guardarMeta(); store.refrescar(); toast('PIN desactivado.');
      }
    });
  },
};

function pedirPinActual() {
  return new Promise((resolve) => {
    let ok = false;
    abrirDialogo(`<h2>Escribe tu PIN actual</h2><form novalidate><label for="pa">PIN actual</label><input id="pa" name="pin" type="password" inputmode="numeric" maxlength="6" autocomplete="off" autofocus>
      <div class="acciones"><button class="btn">Continuar</button><button type="button" class="btn sec2" data-cerrar>Cancelar</button></div></form>`, {
      centro: true,
      onSubmit: async (d, form) => {
        if (!(await verificarPIN(d.pin, store.obtenerMeta().pin))) return errorCampo(form.pin, 'PIN incorrecto.');
        ok = true;
      },
      alCerrar: () => resolve(ok),
    });
  });
}

function definirPin() {
  abrirDialogo(`<h2>Nuevo PIN</h2><form novalidate>
      <label for="p1">PIN de 4 a 6 dígitos</label><input id="p1" name="p1" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password" autofocus>
      <label for="p2">Repite el PIN</label><input id="p2" name="p2" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password">
      <p class="chico">Evita fechas de cumpleaños o 1234.</p>
      <div class="acciones"><button class="btn">Guardar PIN</button><button type="button" class="btn sec2" data-cerrar>Cancelar</button></div></form>`, {
    centro: true,
    onSubmit: async (d, form) => {
      if (!pinValido(d.p1)) return errorCampo(form.p1, 'Usa solo números, de 4 a 6 dígitos.');
      if (d.p1 !== d.p2) return errorCampo(form.p2, 'Los PIN no coinciden.');
      store.obtenerMeta().pin = await hashPIN(d.p1);
      await store.guardarMeta(); store.refrescar(); toast('PIN activado. 🔒');
    },
  });
}
