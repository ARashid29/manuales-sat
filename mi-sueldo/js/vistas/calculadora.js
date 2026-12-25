// Calculadora de sueldo bruto <-> neto con desglose explicado.
import { brutoANeto, netoABruto, PERIODOS } from '../fiscal.js';
import { mxn, esc, parseMonto, fecha } from '../format.js';
import { $, toast, legal, porque } from '../ui.js';
import * as store from '../store.js';

export function bannerEstimacion(cfg) {
  return `<p class="aviso amarillo"><span class="estimacion">Revisa</span> Es una <strong>estimación</strong> con tarifas ${cfg.anio} (actualizadas al ${fecha(cfg.actualizado)}). Tu recibo puede variar por otras deducciones o prestaciones.</p>`;
}

export function tablaDesglose(r) {
  return `<table class="tabla"><caption class="sr">Desglose del cálculo</caption>
    <thead><tr><th>Concepto</th><th class="n">Monto</th></tr></thead><tbody>
    ${r.lineas.map((l, i) => `<tr${i === r.lineas.length - 1 ? ' style="font-weight:800"' : ''}><td>${esc(l.concepto)}<br><span class="chico">${esc(l.explicacion)}</span></td><td class="n ${l.monto < 0 ? 'neg' : ''}">${mxn(l.monto)}</td></tr>`).join('')}
    </tbody></table>`;
}

export default {
  titulo: 'Calculadora de sueldo',
  render(e, _p, ctx) {
    const c = e.config;
    return `
      <h1>Calculadora de sueldo</h1>
      <p class="sec">Convierte tu sueldo bruto a neto (o al revés) con ISR, subsidio y cuotas del IMSS ${ctx.fiscal.anio}.</p>
      <form class="tarjeta" id="f-calc" novalidate>
        <div class="segmentado" role="group" aria-label="Qué quieres calcular">
          <button type="button" data-sentido="bruto" aria-pressed="true">Tengo el bruto</button>
          <button type="button" data-sentido="neto" aria-pressed="false">Tengo el neto</button>
        </div>
        <label for="calc-monto">Monto <span class="ayuda" id="calc-ayuda">Sueldo bruto por periodo</span></label>
        <input id="calc-monto" name="monto" inputmode="decimal" autocomplete="off" placeholder="Ej. 7,500" value="${c.salario || ''}" aria-describedby="calc-ayuda">
        <div class="rejilla">
          <div><label for="calc-per">Cada cuándo te pagan</label>
          <select id="calc-per" name="periodicidad">${Object.entries(PERIODOS).map(([k, v]) => `<option value="${k}" ${k === c.periodicidad ? 'selected' : ''}>${esc(v.nombre)}</option>`).join('')}</select></div>
          <div><label for="calc-zona">Zona del salario mínimo</label>
          <select id="calc-zona" name="zona"><option value="general">Resto del país</option><option value="zlfn" ${c.zona === 'zlfn' ? 'selected' : ''}>Frontera Norte (zona libre)</option></select></div>
        </div>
      </form>
      <div id="calc-res" aria-live="polite"></div>
      ${legal()}`;
  },
  montar(raiz, e, _p, ctx) {
    const cfg = ctx.fiscal;
    let sentido = e.config.tipo === 'neto' ? 'neto' : 'bruto';
    const form = $('#f-calc', raiz), res = $('#calc-res', raiz);
    const marcar = () => {
      raiz.querySelectorAll('[data-sentido]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.sentido === sentido));
      $('#calc-ayuda', raiz).textContent = sentido === 'bruto' ? 'Sueldo bruto por periodo (antes de impuestos)' : 'Sueldo neto por periodo (lo que te depositan)';
    };
    const calcular = () => {
      const monto = parseMonto(form.monto.value), per = form.periodicidad.value, zona = form.zona.value;
      if (!(monto > 0)) { res.innerHTML = '<p class="vacio">Escribe un monto para ver el cálculo.</p>'; return; }
      const r = sentido === 'bruto' ? brutoANeto(monto, per, cfg, { zona }) : netoABruto(monto, per, cfg, { zona });
      res.innerHTML = `
        <div class="tarjeta">
          <div class="rejilla">
            <div><div class="sec">Bruto ${PERIODOS[per].nombre.toLowerCase()}</div><div class="grande">${mxn(r.bruto)}</div></div>
            <div><div class="sec">Neto ${PERIODOS[per].nombre.toLowerCase()}</div><div class="grande pos">${mxn(r.neto)}</div></div>
          </div>
          <p class="chico">Equivale a ${mxn(r.mensual.neto)} netos al mes. Descuentos: ${r.tasaEfectiva} % de tu sueldo bruto.</p>
          <div class="acciones" style="margin-top:0"><button type="button" class="btn" id="calc-usar">Usar como mi sueldo</button></div>
          ${r.estimacion ? bannerEstimacion(cfg) : ''}
          <details class="plegable detalle"><summary><span class="crece">Desglose línea por línea</span><svg class="mi flecha" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#chevron_right"></use></svg></summary>
          ${tablaDesglose(r)}</details>
          <p class="chico solo-simple">¿Quieres ver de dónde sale cada descuento? Cambia a <strong>modo detallado</strong> con el botón de arriba.</p>
          ${porque('Cómo se calcula tu neto', `<ol>
            <li><strong>Convertimos tu sueldo a mensual</strong> (${per === 'mensual' ? 'ya es mensual' : 'la ley calcula el ISR por mes; usamos 30.4 días por mes'}).</li>
            <li><strong>ISR (artículo 96 de la Ley del ISR):</strong> a tu sueldo mensual se le resta el límite inferior de su renglón en la tabla, ese excedente se multiplica por la tasa del renglón y se suma la cuota fija.</li>
            <li><strong>Subsidio al empleo:</strong> si ganas hasta ${mxn(cfg.subsidioEmpleo?.ingresoMaximoMensual || 0)} al mes, se resta un apoyo fijo del ISR.</li>
            <li><strong>IMSS:</strong> cuotas del trabajador (enfermedad y maternidad, invalidez y vida, cesantía y vejez) sobre tu salario diario integrado (sueldo × factor de integración).</li>
            <li><strong>Neto = bruto − ISR − IMSS.</strong> Si ganas el salario mínimo, la ley no te descuenta ISR.</li>
          </ol>
          <p>${sentido === 'neto' ? 'Como diste el neto, buscamos el bruto que, después de descuentos, deja ese neto.' : ''} Tablas ${cfg.anio}. Es un estimado: tu recibo puede variar por otras prestaciones o deducciones.</p>`)}
        </div>`;
      $('#calc-usar', res).onclick = () => {
        store.cambiar((s) => { Object.assign(s.config, { salario: sentido === 'bruto' ? r.bruto : r.neto, tipo: sentido, periodicidad: per, zona }); });
        toast('Listo, actualizamos tu sueldo.');
      };
    };
    raiz.querySelectorAll('[data-sentido]').forEach((b) => b.addEventListener('click', () => { sentido = b.dataset.sentido; marcar(); calcular(); }));
    form.addEventListener('input', calcular);
    form.addEventListener('submit', (ev) => ev.preventDefault());
    marcar(); calcular();
  },
};
