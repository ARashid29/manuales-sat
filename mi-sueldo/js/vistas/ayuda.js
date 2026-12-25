// Cómo instalar la app (detecta el dispositivo) y cómo usar los atajos.
import { esc } from '../format.js';
import { toast } from '../ui.js';

export function detectarDispositivo(ua = navigator.userAgent, maxTouch = navigator.maxTouchPoints || 0) {
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && maxTouch > 1)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'escritorio';
}
const instalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

export default {
  titulo: 'Cómo instalar',
  render() {
    const d = detectarDispositivo();
    const base = location.href.split('#')[0].split('?')[0];
    const android = `<section class="tarjeta" id="android"><h2><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#android"></use></svg> Android (Chrome)</h2>
      ${window.__promptInstalar ? '<button type="button" class="btn bloque" id="instalar">Instalar app</button><p class="chico" style="margin-top:.5rem">O sigue los pasos:</p>' : ''}
      <ol><li>Abre esta página en <strong>Chrome</strong>.</li><li>Toca el menú <strong>⋮</strong> (arriba a la derecha).</li><li>Elige <strong>"Instalar app"</strong> o <strong>"Agregar a la pantalla principal"</strong>.</li><li>Confirma. El ícono aparecerá con tus apps.</li></ol></section>`;
    const ios = `<section class="tarjeta" id="iphone"><h2><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#phone_iphone"></use></svg> iPhone (Safari)</h2>
      <ol><li>Abre esta página en <strong>Safari</strong>.</li><li>Toca el botón <strong>Compartir</strong> (el cuadro con una flecha hacia arriba <svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#ios_share"></use></svg>).</li><li>Desliza y elige <strong>"Agregar a inicio"</strong>.</li><li>Toca <strong>"Agregar"</strong>. Abre la app desde el ícono nuevo.</li></ol>
      <p class="aviso info">Importante en iPhone: abre siempre la app desde el ícono. Safari puede borrar los datos de sitios que no usas en semanas; la app instalada está más protegida, pero haz respaldos de todas formas.</p></section>`;
    return `<h1>Cómo instalar la app</h1>
      ${instalada() ? '<p class="aviso verde"><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#check_circle"></use></svg> Ya estás usando la app instalada.</p>' : `<p class="sec">Instálala para abrirla como cualquier app y usarla sin internet. ${d === 'escritorio' ? 'Estás en una computadora: abre esta misma dirección en tu celular.' : ''}</p>`}
      ${d === 'ios' ? ios + android : android + ios}
      ${d === 'escritorio' ? '<section class="tarjeta"><h2><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#computer"></use></svg> Computadora</h2><p>En Chrome o Edge, busca el ícono de instalar (un monitor con flecha) en la barra de direcciones, o el menú › "Instalar Mi Sueldo".</p></section>' : ''}
      <section class="tarjeta"><h2><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#keyboard"></use></svg> Atajos</h2>
        <h3>Android</h3><p>Mantén presionado el ícono de la app y elige <strong>"Registrar gasto"</strong> o <strong>"Ver saldo"</strong>. Puedes arrastrar el atajo a tu pantalla.</p>
        <h3>iPhone (app Atajos)</h3>
        <ol><li>Abre la app <strong>Atajos</strong> y toca <strong>+</strong>.</li><li>Agrega la acción <strong>"Abrir URL"</strong>.</li><li>Pega esta dirección:<br><code style="word-break:break-all">${esc(base)}?accion=gasto</code> <button type="button" class="btn chico2 sec2" data-copiar="${esc(base)}?accion=gasto">Copiar</button></li><li>Nómbralo "Registrar gasto". Puedes agregarlo a tu inicio o decir "Oye Siri, registrar gasto".</li></ol>
        <p class="chico">Limitación de iPhone: el atajo abre la app en Safari, no en la app instalada; los datos de Safari y de la app instalada pueden estar separados. Úsalo solo si usas la app desde Safari.</p>
      </section>
      <section class="tarjeta"><h2><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#notifications"></use></svg> Sobre los recordatorios</h2>
        <p>Esta app no usa servidores, así que no envía notificaciones push. Los avisos aparecen dentro de la app y puedes exportar tus pagos a tu calendario (archivo .ics) para que tu teléfono te avise.</p>
        <p class="chico">En iPhone las notificaciones de apps web requieren un servidor y iOS 16.4 o superior; por eso usamos el calendario.</p></section>
      <section class="tarjeta"><h2><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#wifi_off"></use></svg> Sin internet</h2><p>Después de abrirla una vez con internet, la app funciona completa sin conexión. Cuando haya una versión nueva verás un aviso para recargar.</p></section>`;
  },
  montar(raiz) {
    raiz.querySelector('#instalar')?.addEventListener('click', async () => {
      const p = window.__promptInstalar; if (!p) return;
      p.prompt(); const r = await p.userChoice; window.__promptInstalar = null;
      toast(r.outcome === 'accepted' ? 'Instalando…' : 'Puedes instalarla después desde esta pantalla.');
    });
    raiz.querySelectorAll('[data-copiar]').forEach((b) => b.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(b.dataset.copiar); toast('Dirección copiada.'); } catch { toast('No se pudo copiar; mantén presionada la dirección para copiarla.'); }
    }));
  },
};
