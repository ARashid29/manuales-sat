// Registro por voz (Web Speech API, es-MX): "gasté 150 en comida" -> monto, categoría y fecha para confirmar.
import { CATEGORIAS, CATEGORIAS_INGRESO } from './presupuesto.js';
import { categorizar } from './csv.js';
import { normalizar, hoyISO, sumarDias } from './format.js';

export function soportaVoz() {
  return typeof window !== 'undefined' && !!(window.SpeechRecognition || window.webkitSpeechRecognition);
}

const UNIDADES = { cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiuno: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400, quinientos: 500, seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900 };

/** Convierte números escritos en palabras ("mil quinientos") a número. Devuelve null si no hay. */
export function palabrasANumero(txt) {
  const ps = normalizar(txt).split(/\s+/);
  let total = 0, actual = 0, hay = false;
  for (const p of ps) {
    if (p === 'y') continue;
    if (p in UNIDADES) { actual += UNIDADES[p]; hay = true; }
    else if (p === 'mil') { total += (actual || 1) * 1000; actual = 0; hay = true; }
    else if (p === 'millon' || p === 'millones') { total += (actual || 1) * 1000000; actual = 0; hay = true; }
    else if (hay) break;
  }
  return hay ? total + actual : null;
}

const SINONIMOS = {
  comida: ['comida', 'super', 'despensa', 'mandado', 'tacos', 'restaurante', 'cafe', 'almuerzo', 'desayuno', 'cena', 'antojo'],
  transporte: ['transporte', 'gasolina', 'uber', 'taxi', 'camion', 'metro', 'pasaje', 'didi'],
  vivienda: ['renta', 'casa', 'vivienda', 'hipoteca'],
  servicios: ['luz', 'agua', 'internet', 'telefono', 'celular', 'gas', 'servicios', 'recarga'],
  salud: ['salud', 'medicina', 'doctor', 'farmacia', 'dentista', 'consulta'],
  educacion: ['escuela', 'colegiatura', 'libros', 'curso', 'educacion', 'utiles'],
  ocio: ['ocio', 'cine', 'fiesta', 'salida', 'diversion', 'netflix', 'spotify', 'bar', 'cerveza'],
  deudas: ['deuda', 'tarjeta', 'prestamo', 'abono'],
  ahorro: ['ahorro', 'ahorre', 'guarde'],
  otros: ['otros', 'otro', 'ropa', 'regalo'],
};

/** Interpreta una frase dictada. Función pura (se prueba sin micrófono). */
export function interpretarFrase(frase, reglas = {}, hoy = hoyISO()) {
  const n = normalizar(frase);
  const tipo = /\b(gane|recibi|me pagaron|me depositaron|ingreso|cobre|me dieron)\b/.test(n) ? 'ingreso' : 'gasto';
  let monto = null;
  const dig = n.replace(/(\d),(\d{3})/g, '$1$2').match(/(\d+(?:[.,]\d{1,2})?)/);
  if (dig) monto = parseFloat(dig[1].replace(',', '.'));
  else monto = palabrasANumero(n.replace(/^.*?\b(gaste|pague|gane|recibi|me pagaron|compre)\b/, ''));
  if (dig && /\d\s*mil\b/.test(n)) monto *= 1000;
  let categoria = null;
  const lista = tipo === 'gasto' ? CATEGORIAS : CATEGORIAS_INGRESO;
  for (const c of lista) if (n.includes(normalizar(c.nombre))) { categoria = c.id; break; }
  if (!categoria && tipo === 'gasto') for (const [cat, ps] of Object.entries(SINONIMOS)) if (ps.some((p) => new RegExp(`\\b${p}\\b`).test(n))) { categoria = cat; break; }
  if (!categoria) categoria = categorizar(frase, tipo, reglas);
  if (tipo === 'ingreso' && /\b(sueldo|nomina|quincena|salario)\b/.test(n)) categoria = 'sueldo';
  const fecha = /\bantier|anteayer\b/.test(n) ? sumarDias(hoy, -2) : /\bayer\b/.test(n) ? sumarDias(hoy, -1) : hoy;
  const nota = (frase.match(/\b(?:en|de|para)\s+(.+)$/i)?.[1] || '').replace(/\b(ayer|hoy|antier)\b/gi, '').trim().slice(0, 60);
  return { tipo, monto: monto && monto > 0 ? Math.round(monto * 100) / 100 : null, categoria, fecha, nota };
}

export async function registrarPorVoz() {
  const { abrirDialogo, toast } = await import('./ui.js');
  const store = await import('./store.js');
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { toast('Tu navegador no permite dictar por voz.'); return; }
  const rec = new SR();
  rec.lang = 'es-MX'; rec.interimResults = false; rec.maxAlternatives = 1;
  let resultado = null;
  const dlg = abrirDialogo(`<h2><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#mic"></use></svg> Te escucho…</h2><p>Di algo como: <em>"gasté 150 en comida"</em> o <em>"me pagaron 7500 de sueldo"</em>.</p><p id="voz-estado" class="sec" role="status" aria-live="polite">Habla ahora.</p><div class="acciones"><button type="button" class="btn sec2" data-cerrar>Cancelar</button></div>`, {
    centro: true, alCerrar: () => { try { rec.abort(); } catch { /* */ } },
  });
  rec.onresult = (ev) => { resultado = ev.results[0][0].transcript; };
  rec.onerror = (ev) => {
    const msg = ev.error === 'not-allowed' ? 'Permite el uso del micrófono para dictar.' : ev.error === 'no-speech' ? 'No escuché nada. Intenta de nuevo.' : 'No se pudo usar el micrófono (puede requerir internet en algunos teléfonos).';
    const el = dlg.querySelector('#voz-estado'); if (el) el.textContent = msg;
  };
  rec.onend = async () => {
    if (!resultado) return;
    dlg.close();
    const r = interpretarFrase(resultado, store.obtener().reglas);
    const { abrirRegistro } = await import('./vistas/movimientos.js');
    abrirRegistro({ ...r, monto: r.monto || '', confirmar: true, abrirOpciones: true });
    toast(`Escuché: "${resultado}". Revisa y confirma.`);
  };
  try { rec.start(); } catch { toast('No se pudo iniciar el dictado.'); dlg.close(); }
}
