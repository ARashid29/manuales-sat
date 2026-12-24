// Calculadora de crédito: compra a meses, préstamo y pago mínimo de tarjeta.
import { mxn, esc, parseMonto, pct } from '../format.js';
import { $, legal, porque } from '../ui.js';
import { pagoFijo, plazoConPagoFijo, pagoMinimoTarjeta } from '../finanzas.js';
import { subnavMetas } from './metas.js';

let modo = 'meses';

const tiempo = (m) => { const a = Math.floor(m / 12), r = m % 12; return [a ? `${a} año(s)` : '', r ? `${r} mes(es)` : ''].filter(Boolean).join(' y ') || '0 meses'; };

const FORMS = {
  meses: () => `
    <label for="cr-p">Precio de la compra a meses</label><input id="cr-p" name="precio" inputmode="decimal" placeholder="Ej. 12,000">
    <label for="cr-c">Precio de contado <span class="ayuda">Opcional. A veces es más barato pagar de contado.</span></label><input id="cr-c" name="contado" inputmode="decimal">
    <label for="cr-n">Número de meses</label><input id="cr-n" name="meses" type="number" min="1" max="72" value="12">
    <label for="cr-t">Tasa de interés anual (%) <span class="ayuda">Escribe 0 si es "meses sin intereses".</span></label><input id="cr-t" name="tasa" inputmode="decimal" value="0">
    <label class="check"><input type="checkbox" name="iva" checked> Sumar IVA (16 %) a los intereses</label>`,
  prestamo: () => `
    <label for="cr-p">Monto del préstamo</label><input id="cr-p" name="monto" inputmode="decimal" placeholder="Ej. 10,000">
    <label for="cr-n">Plazo en meses</label><input id="cr-n" name="meses" type="number" min="1" max="360" value="12">
    <label for="cr-t">Tasa de interés anual (%)</label><input id="cr-t" name="tasa" inputmode="decimal" placeholder="Ej. 36">
    <label for="cr-com">Comisión por apertura (%) <span class="ayuda">Opcional</span></label><input id="cr-com" name="comision" inputmode="decimal" value="0">
    <label for="cr-cat">CAT informado (%) <span class="ayuda">Opcional, solo para comparar. El CAT incluye intereses y comisiones.</span></label><input id="cr-cat" name="cat" inputmode="decimal">
    <label class="check"><input type="checkbox" name="iva"> Sumar IVA (16 %) a los intereses</label>`,
  tarjeta: () => `
    <label for="cr-s">Saldo de tu tarjeta</label><input id="cr-s" name="saldo" inputmode="decimal" placeholder="Ej. 15,000">
    <label for="cr-t">Tasa de interés anual (%)</label><input id="cr-t" name="tasa" inputmode="decimal" placeholder="Ej. 60">
    <label for="cr-l">Límite de crédito <span class="ayuda">Opcional, para estimar el pago mínimo.</span></label><input id="cr-l" name="limite" inputmode="decimal">
    <label for="cr-pm">¿Cuánto pagas al mes? <span class="ayuda">Déjalo vacío para usar el pago mínimo estimado.</span></label><input id="cr-pm" name="pago" inputmode="decimal">`,
};

function calcular(d) {
  if (modo === 'meses') {
    const precio = parseMonto(d.precio), n = +d.meses, t = parseMonto(d.tasa) || 0, contado = parseMonto(d.contado);
    if (!(precio > 0) || !(n >= 1)) return '<p class="vacio">Escribe el precio y los meses.</p>';
    const r = pagoFijo(precio, t, n, { iva: !!d.iva });
    const extra = contado > 0 ? r.total - contado : r.intereses;
    return `<div class="rejilla"><div><span class="sec">Pago mensual</span><div class="grande">${mxn(r.pago)}</div></div><div><span class="sec">Total a pagar</span><div class="grande">${mxn(r.total)}</div></div></div>
      <p>${t ? `Intereses: <strong>${mxn(r.intereses)}</strong>.` : 'Sin intereses.'} ${contado > 0 ? `Frente al precio de contado pagas <strong>${mxn(extra)}</strong> ${extra > 0 ? 'más' : 'menos'}.` : ''}</p>
      <p class="chico">Consejo: los meses sin intereses convienen solo si el precio es igual al de contado y el pago mensual cabe en tu presupuesto todos los meses.</p>`;
  }
  if (modo === 'prestamo') {
    const monto = parseMonto(d.monto), n = +d.meses, t = parseMonto(d.tasa), com = parseMonto(d.comision) || 0, cat = parseMonto(d.cat);
    if (!(monto > 0) || !(n >= 1) || !(t >= 0)) return '<p class="vacio">Escribe monto, plazo y tasa.</p>';
    const r = pagoFijo(monto, t, n, { iva: !!d.iva });
    const comision = monto * com / 100;
    return `<div class="rejilla"><div><span class="sec">Pago mensual</span><div class="grande">${mxn(r.pago)}</div></div><div><span class="sec">Intereses totales</span><div class="grande neg">${mxn(r.intereses)}</div></div></div>
      <p>Pagarás en total <strong>${mxn(r.total + comision)}</strong> por un préstamo de ${mxn(monto)}${comision ? ` (incluye ${mxn(comision)} de comisión)` : ''}. Es decir, cada $100 te cuestan ${mxn((r.total + comision) / monto * 100)}.</p>
      ${cat > 0 ? `<p class="chico">CAT informado: ${pct(cat, 1)}. Úsalo para comparar préstamos: entre menor, más barato.</p>` : ''}
      ${porque('Cómo se calcula el pago mensual', `<p>Es un pago fijo (amortización francesa): <code>pago = monto × i ÷ (1 − (1 + i)<sup>−n</sup>)</code>, donde <em>i</em> es la tasa mensual (${pct(t, 2)} ÷ 12${d.iva ? ', más 16 % de IVA sobre el interés' : ''}) y <em>n</em> = ${n} meses.</p><p>Al principio casi todo el pago es interés; al final casi todo es capital. Intereses totales = pago × meses − monto.</p>`)}`;
  }
  const saldo = parseMonto(d.saldo), t = parseMonto(d.tasa), lim = parseMonto(d.limite) || 0;
  if (!(saldo > 0) || !(t >= 0)) return '<p class="vacio">Escribe el saldo y la tasa.</p>';
  const minimo = pagoMinimoTarjeta(saldo, t, lim);
  const pago = parseMonto(d.pago) > 0 ? parseMonto(d.pago) : minimo;
  const r = plazoConPagoFijo(saldo, t, pago);
  const doble = plazoConPagoFijo(saldo, t, pago * 2);
  if (!r.factible) return `<p class="aviso rojo">${esc(r.motivo)} Los intereses del primer mes son de unos ${mxn(r.interesPrimerMes)}.</p>`;
  return `<p>Pago mínimo estimado: <strong>${mxn(minimo)}</strong>.</p>
    <div class="rejilla"><div><span class="sec">Pagando ${mxn(pago)} al mes tardas</span><div class="grande">${tiempo(r.meses)}</div></div><div><span class="sec">Y pagas de intereses</span><div class="grande neg">${mxn(r.intereses)}</div></div></div>
    ${doble.factible ? `<p class="aviso verde">Si pagas el doble (${mxn(pago * 2)}), terminas en ${tiempo(doble.meses)} y te ahorras ${mxn(r.intereses - doble.intereses)} de intereses.</p>` : ''}
    <p class="chico">Supone un pago fijo cada mes, sin nuevas compras, e incluye IVA de los intereses. El pago mínimo real lo define tu banco.</p>`;
}

export default {
  titulo: 'Calculadora de crédito',
  render() {
    return `${subnavMetas('credito')}
      <h1>Calculadora de crédito</h1>
      <p class="sec">Conoce el costo real antes de endeudarte.</p>
      <div class="segmentado" role="group" aria-label="Tipo de cálculo">
        ${[['meses', 'Compra a meses'], ['prestamo', 'Préstamo'], ['tarjeta', 'Pago mínimo']].map(([k, t]) => `<button type="button" data-modo="${k}" aria-pressed="${modo === k}">${t}</button>`).join('')}
      </div>
      <form class="tarjeta" id="f-cred" novalidate style="margin-top:1rem">${FORMS[modo]()}</form>
      <div class="tarjeta" id="cred-res" aria-live="polite"></div>
      ${legal()}`;
  },
  montar(raiz) {
    const form = $('#f-cred', raiz), res = $('#cred-res', raiz);
    const go = () => { res.innerHTML = calcular(Object.fromEntries(new FormData(form))); };
    form.addEventListener('input', go); form.addEventListener('submit', (e) => e.preventDefault());
    raiz.querySelectorAll('[data-modo]').forEach((b) => b.addEventListener('click', () => {
      modo = b.dataset.modo;
      raiz.querySelectorAll('[data-modo]').forEach((x) => x.setAttribute('aria-pressed', x === b));
      form.innerHTML = FORMS[modo](); go();
    }));
    go();
  },
};
