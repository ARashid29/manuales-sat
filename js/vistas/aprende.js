// Aprende: microguías de una pantalla.
import { GUIAS } from '../aprende.js';
import { legal } from '../ui.js';

export default {
  titulo: (_e, p) => GUIAS.find((g) => g.id === p[0])?.titulo || 'Aprende',
  render(_e, params) {
    const g = GUIAS.find((x) => x.id === params[0]);
    if (g) return `<a href="#/aprende" class="btn sec2 chico2">‹ Todas las guías</a>
      <article class="tarjeta guia" style="margin-top:1rem"><h1>${g.ico} ${g.titulo}</h1>${g.html}</article>${legal()}`;
    return `<h1>Aprende 📚</h1><p class="sec">Guías cortas, de una pantalla, para entender tu dinero.</p>
      <ul class="menu tarjeta">${GUIAS.map((x) => `<li><a href="#/aprende/${x.id}"><span class="ico" aria-hidden="true">${x.ico}</span><span class="col"><strong>${x.titulo}</strong><span class="chico">${x.resumen}</span></span><span class="flecha" aria-hidden="true">›</span></a></li>`).join('')}</ul>${legal()}`;
  },
};
