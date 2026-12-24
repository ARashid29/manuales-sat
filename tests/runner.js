import { correr } from './pruebas.js';
const lista = document.getElementById('lista');
let grupoActual = '', ul = null;
const cargar = async (ruta) => { const r = await fetch('../' + ruta); if (!r.ok) throw new Error('No se pudo leer ' + ruta); return r.text(); };
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const res = await correr(cargar, (r) => {
  if (r.grupo !== grupoActual) { grupoActual = r.grupo; lista.insertAdjacentHTML('beforeend', `<section class="tarjeta"><h2>${esc(r.grupo)}</h2><ul></ul></section>`); ul = lista.lastElementChild.querySelector('ul'); }
  ul.insertAdjacentHTML('beforeend', `<li class="${r.ok ? 'ok' : 'mal'}">${r.ok ? '✅' : '❌'} ${esc(r.nombre)}${r.error ? `<br><small>${esc(r.error)}</small>` : ''}</li>`);
});
const mal = res.filter((r) => !r.ok).length;
document.getElementById('resumen').innerHTML = mal ? `<strong class="mal">${mal} de ${res.length} pruebas fallaron.</strong>` : `<strong class="ok">Las ${res.length} pruebas pasaron.</strong>`;
window.__resultados = res;
