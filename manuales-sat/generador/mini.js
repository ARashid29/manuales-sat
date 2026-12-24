/* Calculadoras simples (estimaciones). Funcionan sin internet. */
(function () {
  'use strict';
  var d = document, C = window.CFG, $ = function (id) { return d.getElementById(id); };
  function val(id) { var el = $(id); if (!el) return 0; var v = String(el.value).replace(/[$,\s]/g, ''); if (v === '') return 0; var n = Number(v); if (isNaN(n) || n < 0) { el.setAttribute('aria-invalid', 'true'); throw new Error('Revisa el campo «' + (d.querySelector('label[for=' + id + ']') || {}).textContent + '»: debe ser un número sin signo negativo.'); } el.removeAttribute('aria-invalid'); return n; }
  function enlaza(btn, outId, fn) {
    var b = $(btn); if (!b) return;
    b.addEventListener('click', function () { var o = $(outId); try { o.innerHTML = fn(); o.className = 'res'; } catch (e) { o.innerHTML = '<p class="msg e">' + e.message + '</p>'; } });
  }
  // ISR RESICO personas físicas (mensual)
  enlaza('m-resico-b', 'm-resico-o', function () {
    var ing = val('m-resico-ing'), ret = val('m-resico-ret'), t = C.resicoPF.mensual, p = t[t.length - 1][1];
    for (var i = 0; i < t.length; i++) if (ing <= t[i][0]) { p = t[i][1]; break; }
    var isr = r2(ing * p / 100), pagar = r2(Math.max(0, isr - ret));
    return '<table><tbody><tr><td>Ingresos cobrados del mes (sin IVA)</td><td class="n">' + fmt(ing) + '</td></tr><tr><td>Tasa que te toca</td><td class="n">' + pct(p) + '</td></tr><tr><td>ISR del mes</td><td class="n">' + fmt(isr) + '</td></tr><tr><td>Menos ISR que te retuvieron personas morales (' + C.resicoPF.retencionPersonaMoral + ' %)</td><td class="n">− ' + fmt(ret) + '</td></tr><tr class="tot"><td>ISR a pagar estimado</td><td class="n">' + fmt(pagar) + '</td></tr></tbody></table>' + (ing * 12 > C.resicoPF.limiteAnual ? '<p class="bad-t">⚠️ A este ritmo pasarías de ' + fmt(C.resicoPF.limiteAnual) + ' al año: saldrías de RESICO.</p>' : '');
  });
  // Tope de deducciones personales
  enlaza('m-tope-b', 'm-tope-o', function () {
    var ing = val('m-tope-ing'), ded = val('m-tope-ded'), u = C.uma.anual * C.deduccionesPersonales.topeGlobalUMAanual, p = ing * C.deduccionesPersonales.topeGlobalPctIngresos / 100, tope = Math.min(u, p);
    return '<table><tbody><tr><td>5 UMA anuales</td><td class="n">' + fmt(u) + '</td></tr><tr><td>15 % de tus ingresos totales</td><td class="n">' + fmt(p) + '</td></tr><tr class="tot"><td>Tu tope (el menor)</td><td class="n">' + fmt(tope) + '</td></tr><tr><td>Deducciones que tienes</td><td class="n">' + fmt(ded) + '</td></tr><tr class="tot"><td>Puedes deducir</td><td class="n">' + fmt(Math.min(ded, tope)) + '</td></tr></tbody></table>' + (ded > tope ? '<p>Te sobran ' + fmt(ded - tope) + ' que no podrás deducir (salvo colegiaturas y aportaciones voluntarias al retiro, que tienen su propio límite).</p>' : '');
  });
  // IVA a pagar o a favor
  enlaza('m-iva-b', 'm-iva-o', function () {
    var cob = val('m-iva-cob'), pag = val('m-iva-pag'), ret = val('m-iva-ret'), fav = val('m-iva-fav'), tasa = ($('m-iva-tasa') || {}).value === '8' ? 8 : 16;
    var trasl = r2(cob * tasa / 100), acr = r2(pag), res = r2(trasl - ret - acr - fav);
    return '<table><tbody><tr><td>IVA que cobraste (' + tasa + ' % de ' + fmt(cob) + ')</td><td class="n">' + fmt(trasl) + '</td></tr><tr><td>Menos IVA que te retuvieron</td><td class="n">− ' + fmt(ret) + '</td></tr><tr><td>Menos IVA acreditable de tus gastos</td><td class="n">− ' + fmt(acr) + '</td></tr><tr><td>Menos saldo a favor de meses anteriores</td><td class="n">− ' + fmt(fav) + '</td></tr><tr class="tot"><td>' + (res >= 0 ? 'IVA a pagar estimado' : 'IVA a favor estimado') + '</td><td class="n">' + fmt(Math.abs(res)) + '</td></tr></tbody></table>';
  });
  // Pago provisional persona moral, régimen general
  enlaza('m-pm-b', 'm-pm-o', function () {
    var ing = val('m-pm-ing'), cu = val('m-pm-cu'), per = val('m-pm-per'), prev = val('m-pm-prev'), ret = val('m-pm-ret');
    if (cu >= 1) throw new Error('El coeficiente de utilidad es un número menor que 1, por ejemplo 0.1250.');
    var ut = r2(ing * cu), base = Math.max(0, r2(ut - per)), isr = r2(base * 0.30), pagar = r2(Math.max(0, isr - prev - ret));
    return '<table><tbody><tr><td>Ingresos acumulados del 1 de enero al mes</td><td class="n">' + fmt(ing) + '</td></tr><tr><td>× Coeficiente de utilidad</td><td class="n">' + cu + '</td></tr><tr><td>= Utilidad fiscal estimada</td><td class="n">' + fmt(ut) + '</td></tr><tr><td>− Pérdidas fiscales pendientes</td><td class="n">− ' + fmt(per) + '</td></tr><tr><td>= Base</td><td class="n">' + fmt(base) + '</td></tr><tr><td>ISR al 30 %</td><td class="n">' + fmt(isr) + '</td></tr><tr><td>− Pagos provisionales anteriores del año</td><td class="n">− ' + fmt(prev) + '</td></tr><tr><td>− Retenciones de ISR</td><td class="n">− ' + fmt(ret) + '</td></tr><tr class="tot"><td>Pago provisional estimado</td><td class="n">' + fmt(pagar) + '</td></tr></tbody></table>';
  });
  // Pago provisional RESICO persona moral (flujo)
  enlaza('m-rpm-b', 'm-rpm-o', function () {
    var ing = val('m-rpm-ing'), ded = val('m-rpm-ded'), prev = val('m-rpm-prev'), ret = val('m-rpm-ret');
    var base = Math.max(0, r2(ing - ded)), isr = r2(base * 0.30), pagar = r2(Math.max(0, isr - prev - ret));
    return '<table><tbody><tr><td>Ingresos cobrados del 1 de enero al mes</td><td class="n">' + fmt(ing) + '</td></tr><tr><td>− Deducciones pagadas en el mismo periodo</td><td class="n">− ' + fmt(ded) + '</td></tr><tr><td>= Utilidad</td><td class="n">' + fmt(base) + '</td></tr><tr><td>ISR al 30 %</td><td class="n">' + fmt(isr) + '</td></tr><tr><td>− Pagos provisionales anteriores</td><td class="n">− ' + fmt(prev) + '</td></tr><tr><td>− Retenciones</td><td class="n">− ' + fmt(ret) + '</td></tr><tr class="tot"><td>Pago provisional estimado</td><td class="n">' + fmt(pagar) + '</td></tr></tbody></table>';
  });
  // Costo de un empleado (M2)
  enlaza('m-emp-b', 'm-emp-o', function () {
    if (!window.Nomina) return '';
    var s = val('m-emp-sal'); if (!(s > 0)) throw new Error('Escribe el sueldo mensual bruto.');
    var r = Nomina.calcular(C, { periodicidad: 'mensual', mes: 'feb', zona: ($('m-emp-zona') || {}).value || 'general', antiguedad: val('m-emp-ant') || 1, bruto: s, rt: val('m-emp-rt') });
    var agu = r.prest[0] ? r.prest[0].monto : 0, pv = r.prest[1] ? r.prest[1].monto : 0, isn = r2(s * val('m-emp-isn') / 100);
    var prop = r2((agu + pv) / 12), mes = r2(s + r.patron.total + isn + prop);
    return '<table><tbody><tr><td>Sueldo bruto mensual</td><td class="n">' + fmt(s) + '</td></tr><tr><td>Cuotas IMSS, SAR e INFONAVIT a cargo de la empresa</td><td class="n">' + fmt(r.patron.total) + '</td></tr><tr><td>Impuesto estatal sobre nómina (tasa capturada)</td><td class="n">' + fmt(isn) + '</td></tr><tr><td>Aguinaldo y prima vacacional (parte del mes)</td><td class="n">' + fmt(prop) + '</td></tr><tr class="tot"><td>Costo mensual aproximado</td><td class="n">' + fmt(mes) + '</td></tr><tr><td>Neto que recibe el trabajador</td><td class="n">' + fmt(r.neto) + '</td></tr><tr><td>ISR que retienes y enteras</td><td class="n">' + fmt(r.isrRet) + '</td></tr><tr><td>IMSS que retienes al trabajador</td><td class="n">' + fmt(r.imssRet) + '</td></tr></tbody></table>';
  });
})();
