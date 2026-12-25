// Bloqueo opcional con PIN de 4 a 6 dígitos o contraseña (letras y números); opcionalmente, huella o rostro (WebAuthn PRF).
import * as store from '../store.js';
import { $, abrirDialogo, toast, confirmar, errorCampo } from '../ui.js';
import { verificarPIN, pinValido, claveValida } from '../cripto.js';
import { db } from '../db.js';
import * as llaveDispositivo from '../llave-dispositivo.js';

const MARCA_PIN = { v: 2, cifrado: true }; // con PIN cifrado ya no se guarda ninguna huella del PIN
/** ¿El bloqueo usa contraseña en vez de PIN? (Solo cambia el teclado que se muestra; el cifrado es el mismo.) */
const usaClave = () => store.obtenerMeta()?.pin?.tipo === 'clave';
const nombreSecreto = (clave = usaClave()) => (clave ? 'contraseña' : 'PIN');

/** ¿El PIN es correcto? Con datos cifrados lo comprueba abriendo la llave; con un PIN viejo, con su huella. */
async function comprobarPIN(pin) {
  if (await db.conPIN()) return db.probarPIN(pin);
  return verificarPIN(pin, store.obtenerMeta().pin);
}
/** Cifra todos los datos con el PIN (o con la llave del dispositivo si pin es null) y actualiza meta en el mismo paso. */
async function protegerCon(pin, tipo = 'pin') {
  const m = { ...store.obtenerMeta(), pin: pin ? { ...MARCA_PIN, tipo: tipo === 'clave' ? 'clave' : 'pin' } : null };
  await db.recifrar(pin, { meta: m });
  store.obtenerMeta().pin = m.pin;
}

const MINUTOS_BLOQUEO = 5;
let bloqueada = false;

/** Muestra la pantalla de PIN si hay uno. Resuelve cuando se desbloquea. */
export async function bloquearSiHayPin() {
  // Aunque alguien borre el PIN de «meta» a mano, si la llave está envuelta con PIN se pide igual.
  const pin = store.obtenerMeta()?.pin || ((await db.conPIN()) ? { ...MARCA_PIN } : null);
  if (!pin || bloqueada) return;
  bloqueada = true;
  return new Promise((resolve) => {
    // Los intentos fallidos y la espera sobreviven a recargar la página; la espera crece en cada bloqueo.
    const INTENTOS = 'ms-pin-intentos';
    const leerIntentos = () => { try { const x = JSON.parse(localStorage.getItem(INTENTOS)); return { fallos: +x?.fallos || 0, esperaHasta: +x?.esperaHasta || 0, bloqueos: +x?.bloqueos || 0 }; } catch { return { fallos: 0, esperaHasta: 0, bloqueos: 0 }; } };
    const guardarIntentos = (x) => { try { localStorage.setItem(INTENTOS, JSON.stringify(x)); } catch { /* sin almacenamiento */ } };
    let valor = '', modoClave = usaClave();
    // Un <dialog> modal queda por encima de cualquier capa: se cierran todos antes de bloquear.
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    const capa = document.createElement('div');
    capa.className = 'bloqueo'; capa.setAttribute('role', 'dialog'); capa.setAttribute('aria-modal', 'true'); capa.setAttribute('aria-labelledby', 'blq-t');
    capa.innerHTML = `
      <img src="icons/icon-192.png" width="72" height="72" alt="">
      <h1 id="blq-t" style="margin-top:1rem">Escribe tu PIN</h1>
      <div class="puntos" aria-hidden="true">${'<span></span>'.repeat(6)}</div>
      <p id="blq-msg" class="sec" role="status" aria-live="assertive"></p>
      <label for="blq-in" class="sr" id="blq-lbl">PIN</label>
      <input id="blq-in" type="password" inputmode="numeric" autocomplete="off" maxlength="6" style="max-width:260px;text-align:center;font-size:1.5rem;letter-spacing:.5rem">
      <button type="button" class="btn" data-ok-clave hidden style="margin-top:.75rem">Entrar</button>
      <button type="button" class="btn sec2" data-huella hidden style="margin-top:1rem"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#shield"></use></svg> Usar huella o rostro</button>
      <div class="teclado">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-n="${n}">${n}</button>`).join('')}<button type="button" data-borrar aria-label="Borrar">⌫</button><button type="button" data-n="0">0</button><button type="button" data-ok aria-label="Entrar">✓</button></div>
      <button type="button" class="btn sec2 chico2" style="margin-top:1rem" data-cambiar-tipo>Mi código tiene letras</button>
      <button type="button" class="btn sec2" style="margin-top:1rem" data-olvide>Olvidé mi PIN</button>`;
    document.body.appendChild(capa);
    const fondo = document.querySelectorAll('body > header, body > main, body > nav, body > .fab, body > #avisos');
    fondo.forEach((el) => { el.inert = true; });
    const input = $('#blq-in', capa), msg = $('#blq-msg', capa);
    const pintar = () => capa.querySelectorAll('.puntos span').forEach((s, i) => s.classList.toggle('lleno', i < valor.length));
    // PIN: teclado numérico y puntos. Contraseña: campo de texto normal (el teclado del sistema).
    const aplicarModo = () => {
      const n = nombreSecreto(modoClave);
      $('#blq-t', capa).textContent = `Escribe tu ${n}`; $('#blq-lbl', capa).textContent = n;
      capa.querySelector('.puntos').hidden = capa.querySelector('.teclado').hidden = modoClave;
      $('[data-ok-clave]', capa).hidden = !modoClave;
      $('[data-cambiar-tipo]', capa).textContent = modoClave ? 'Mi código es un PIN de números' : 'Mi código tiene letras';
      $('[data-olvide]', capa).textContent = `Olvidé mi ${n}`;
      Object.assign(input, modoClave ? { inputMode: 'text', maxLength: 128, autocomplete: 'current-password' } : { inputMode: 'numeric', maxLength: 6, autocomplete: 'off' });
      input.style.letterSpacing = modoClave ? 'normal' : '.5rem'; input.style.fontSize = modoClave ? '1.1rem' : '1.5rem';
      valor = ''; input.value = ''; pintar();
    };
    const desbloquear = () => { guardarIntentos({ fallos: 0, esperaHasta: 0, bloqueos: 0 }); capa.remove(); fondo.forEach((el) => { el.inert = false; }); bloqueada = false; resolve(); };
    const usarHuella = async () => {
      const it = leerIntentos();
      if (Date.now() < it.esperaHasta) { msg.textContent = `Espera ${Math.ceil((it.esperaHasta - Date.now()) / 1000)} segundos para intentar de nuevo.`; return; }
      try {
        const p = await db.datosPRF(); if (!p) return;
        msg.textContent = 'Esperando tu huella o rostro…';
        if (await db.abrirConPRF(await llaveDispositivo.obtenerSalida(p.credId, p.entrada))) desbloquear();
        else msg.textContent = `No se pudo abrir con esa huella. Usa tu ${nombreSecreto(modoClave)}.`;
      } catch (err) { msg.textContent = err.message; }
    };
    (async () => { if ((await db.datosPRF()) && (await llaveDispositivo.puedeUsarse())) $('[data-huella]', capa).hidden = false; })();
    const intentar = async () => {
      const it = leerIntentos();
      if (Date.now() < it.esperaHasta) { msg.textContent = `Espera ${Math.ceil((it.esperaHasta - Date.now()) / 1000)} segundos para intentar de nuevo.`; return; }
      if (!modoClave && valor.length < 4) { msg.textContent = 'El PIN tiene de 4 a 6 dígitos.'; return; }
      if (modoClave && !valor) { msg.textContent = 'Escribe tu contraseña.'; return; }
      msg.textContent = 'Comprobando…';
      let correcto = false;
      if (await db.conPIN()) correcto = await db.abrirConPIN(valor);
      else if (await verificarPIN(valor, pin)) {
        correcto = true;
        // PIN de una versión anterior: desde ahora también cifra tus datos con él.
        try { await protegerCon(valor); } catch (err) { console.error(err); }
      }
      if (correcto) { desbloquear(); return; }
      it.fallos++; valor = ''; input.value = ''; pintar();
      if (it.fallos >= 5) { const seg = Math.min(30 * 2 ** it.bloqueos, 3600); it.esperaHasta = Date.now() + seg * 1000; it.fallos = 0; it.bloqueos++; guardarIntentos(it); msg.textContent = `Demasiados intentos. Espera ${seg >= 60 ? Math.round(seg / 60) + ' minutos' : seg + ' segundos'}.`; return; }
      guardarIntentos(it);
      msg.textContent = `${modoClave ? 'Contraseña incorrecta' : 'PIN incorrecto'}. Intenta de nuevo.`;
    };
    input.addEventListener('input', () => {
      if (modoClave) { valor = input.value.slice(0, 128); return; }
      valor = input.value.replace(/\D/g, '').slice(0, 6); input.value = valor; pintar(); if (valor.length === 6) intentar();
    });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') intentar(); });
    capa.addEventListener('click', async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-cambiar-tipo')) { modoClave = !modoClave; aplicarModo(); input.focus(); return; }
      if (b.hasAttribute('data-huella')) { usarHuella(); return; }
      if (b.hasAttribute('data-ok-clave')) { intentar(); return; }
      if (b.dataset.n !== undefined && valor.length < 6) { valor += b.dataset.n; input.value = valor; pintar(); if (valor.length === 6) intentar(); }
      else if (b.hasAttribute('data-borrar')) { valor = valor.slice(0, -1); input.value = valor; pintar(); }
      else if (b.hasAttribute('data-ok')) intentar();
      else if (b.hasAttribute('data-olvide')) {
        msg.textContent = `Por seguridad, ${modoClave ? 'la contraseña' : 'el PIN'} no se puede recuperar. Puedes borrar los datos de la app y restaurar un respaldo (el respaldo tiene su propia contraseña).`;
        if (await confirmar('Se borrarán TODOS los datos de este teléfono. Después podrás restaurar un respaldo si tienes uno.', { titulo: '¿Borrar todo y empezar de nuevo?', ok: 'Borrar todo', peligro: true })) {
          await store.borrarTodo(); location.reload();
        }
      }
    });
    aplicarModo(); input.focus();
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
  titulo: 'Bloqueo con PIN o contraseña',
  render() {
    const tiene = !!store.obtenerMeta().pin, n = nombreSecreto();
    return `<h1>Bloqueo con PIN o contraseña</h1>
      <div class="tarjeta">
        <p>Estado: <strong>${tiene ? `<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#lock"></use></svg> Activado con ${n}` : '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#lock_open"></use></svg> Desactivado'}</strong></p>
        <p>La app pide tu PIN (4 a 6 dígitos) o tu contraseña al abrirla y si la dejas de usar más de ${MINUTOS_BLOQUEO} minutos.</p>
        <div class="acciones">${tiene ? `<button class="btn" id="cambiar-pin">Cambiar ${n}</button><button type="button" class="btn borrar" id="quitar-pin"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#lock_open"></use></svg> Quitar bloqueo</button>` : '<button class="btn" id="poner-pin">Activar bloqueo</button>'}</div>
      </div>
      ${tiene ? `<div class="tarjeta" id="caja-huella" hidden>
        <h2><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#shield"></use></svg> Huella o rostro <span class="sec chico">(opcional)</span></h2>
        <p id="huella-estado" class="chico"></p>
        <div class="acciones" id="huella-acciones"></div>
        <p class="chico detalle">Usa la llave de acceso de tu teléfono (WebAuthn con la extensión PRF): tu huella o rostro libera 32 bytes secretos que nunca se guardan y, con HKDF, abren la misma llave que tu ${n}. No hay servidor: nada sale del teléfono. Si cambias o quitas tu ${n}, tendrás que volver a registrarla.</p>
      </div>` : ''}
      <div class="aviso info">
        <h2>Para que sepas (con honestidad)</h2>
        <ul>
          <li>El bloqueo evita que alguien con tu teléfono en la mano vea tus finanzas de un vistazo.</li>
          <li><strong>Con PIN o contraseña, tus datos se cifran con él</strong> (AES-GCM 256; la llave se protege mediante PBKDF2 de ${(600000).toLocaleString('es-MX')} vueltas). Sin escribirlo nadie puede leerlos, ni otra app ni otro sitio. No se guarda en ningún lado.</li>
          <li>Sin bloqueo, tus datos igual se guardan cifrados, pero con una llave del navegador: protege contra otros sitios, no contra alguien que use tu teléfono.</li>
          <li><strong>Límite honesto:</strong> un PIN de 4 a 6 dígitos tiene pocas combinaciones. Si alguien copiara los archivos del navegador, podría probarlas todas con equipo potente. <strong>Una contraseña de 10 o más caracteres con letras y números es mucho más difícil de adivinar.</strong></li>
          <li>Lo más importante es el bloqueo de tu teléfono (huella, rostro o contraseña).</li>
          <li><strong>Si olvidas tu PIN o contraseña, tus datos no se pueden recuperar</strong>: solo quedará borrarlos y restaurar un respaldo. Haz respaldos (van cifrados con su propia contraseña).</li>
        </ul>
      </div>`;
  },
  montar(raiz) {
    pintarHuella(raiz);
    raiz.addEventListener('click', async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.id === 'poner-pin' || b.id === 'cambiar-pin') {
        if (b.id === 'cambiar-pin' && !(await pedirPinActual())) return;
        definirPin();
      } else if (b.id === 'quitar-pin') {
        if (!(await pedirPinActual())) return;
        await protegerCon(null); store.refrescar(); toast('Bloqueo desactivado. Tus datos siguen cifrados con la llave de este navegador.');
      } else if (b.id === 'huella-activar') {
        const secreto = await pedirPinActual({ devolver: true }); if (!secreto) return;
        try {
          const r = await llaveDispositivo.registrar();
          if (!(await db.agregarPRF(secreto, r))) throw new Error('No se pudo guardar la llave. Intenta de nuevo.');
          toast('Listo: ya puedes abrir la app con tu huella o rostro.');
        } catch (err) { toast(err.message); }
        pintarHuella(raiz);
      } else if (b.id === 'huella-quitar') {
        await db.quitarPRF(); toast(`Huella o rostro desactivados. Sigues entrando con tu ${nombreSecreto()}.`); pintarHuella(raiz);
      }
    });
  },
};

/** Muestra la tarjeta de huella solo si hay bloqueo y el navegador puede usar llaves de acceso. */
async function pintarHuella(raiz) {
  const caja = raiz.querySelector('#caja-huella'); if (!caja) return;
  if (!(await llaveDispositivo.puedeUsarse())) { caja.hidden = true; return; }
  const activa = !!(await db.datosPRF());
  caja.hidden = false;
  caja.querySelector('#huella-estado').textContent = activa ? 'Activada en este teléfono. Tu PIN o contraseña siguen sirviendo.' : 'Entra con tu huella o rostro en lugar de escribir tu código.';
  caja.querySelector('#huella-acciones').innerHTML = activa ? '<button type="button" class="btn sec2" id="huella-quitar">Quitar huella o rostro</button>' : '<button type="button" class="btn" id="huella-activar">Activar huella o rostro</button>';
}

function pedirPinActual({ devolver = false } = {}) {
  const clave = usaClave(), n = nombreSecreto(clave);
  return new Promise((resolve) => {
    let ok = false;
    abrirDialogo(`<h2>Escribe tu ${n} actual</h2><form novalidate><label for="pa">${clave ? 'Contraseña' : 'PIN'} actual</label><input id="pa" name="pin" type="password" ${clave ? 'maxlength="128" autocomplete="current-password"' : 'inputmode="numeric" maxlength="6" autocomplete="off"'} autofocus>
      <div class="acciones"><button class="btn">Continuar</button><button type="button" class="btn sec2" data-cerrar>Cancelar</button></div></form>`, {
      centro: true,
      onSubmit: async (d, form) => {
        if (!(await comprobarPIN(d.pin))) return errorCampo(form.pin, `${clave ? 'Contraseña incorrecta' : 'PIN incorrecto'}.`);
        ok = devolver ? d.pin : true;
      },
      alCerrar: () => resolve(ok),
    });
  });
}

function definirPin() {
  abrirDialogo(`<h2>Nuevo bloqueo</h2><form novalidate>
      <fieldset><legend>¿Qué quieres usar?</legend>
        <div class="opciones"><label class="opcion"><input type="radio" name="tipo" value="pin" checked>PIN de 4 a 6 dígitos</label><label class="opcion"><input type="radio" name="tipo" value="clave">Contraseña (más segura)</label></div>
      </fieldset>
      <label for="p1" id="p1-lbl">PIN de 4 a 6 dígitos</label><input id="p1" name="p1" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password" autofocus>
      <label for="p2" id="p2-lbl">Repite el PIN</label><input id="p2" name="p2" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password">
      <p class="chico" id="p-ayuda">Usa 6 dígitos y evita fechas o 1234.</p>
      <p class="chico">Tus datos se cifrarán con esto: <strong>si lo olvidas, solo podrás recuperarlos con un respaldo.</strong></p>
      <div class="acciones"><button class="btn">Guardar</button><button type="button" class="btn sec2" data-cerrar>Cancelar</button></div></form>`, {
    centro: true,
    alAbrir: (dlg) => {
      const ajustar = () => {
        const clave = dlg.querySelector('input[name=tipo]:checked')?.value === 'clave';
        for (const id of ['p1', 'p2']) Object.assign(dlg.querySelector('#' + id), clave ? { inputMode: 'text', maxLength: 128 } : { inputMode: 'numeric', maxLength: 6 });
        dlg.querySelector('#p1-lbl').textContent = clave ? 'Contraseña (8 caracteres o más, con letras y números)' : 'PIN de 4 a 6 dígitos';
        dlg.querySelector('#p2-lbl').textContent = clave ? 'Repite la contraseña' : 'Repite el PIN';
        dlg.querySelector('#p-ayuda').textContent = clave ? 'Mejor 10 caracteres o más. Puedes usar una frase, por ejemplo «MiPerroCome3Veces».' : 'Usa 6 dígitos y evita fechas o 1234.';
      };
      dlg.querySelectorAll('input[name=tipo]').forEach((r) => r.addEventListener('change', ajustar));
    },
    onSubmit: async (d, form) => {
      const clave = d.tipo === 'clave';
      if (clave ? !claveValida(d.p1) : !pinValido(d.p1)) return errorCampo(form.p1, clave ? 'Usa de 8 a 128 caracteres, con al menos una letra y un número.' : 'Usa solo números, de 4 a 6 dígitos.');
      if (d.p1 !== d.p2) return errorCampo(form.p2, clave ? 'Las contraseñas no coinciden.' : 'Los PIN no coinciden.');
      await protegerCon(d.p1, clave ? 'clave' : 'pin'); store.refrescar();
      toast(`${clave ? 'Contraseña' : 'PIN'} activado: tus datos quedan cifrados con ${clave ? 'ella' : 'él'}.`);
    },
  });
}
