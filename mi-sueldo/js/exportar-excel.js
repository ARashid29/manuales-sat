// Exporta el presupuesto y las finanzas a un Excel por secciones, con los colores de la app (índigo y durazno).
import { crearXLSX, EST } from './xlsx.js';
import { hoyISO, mesClave, sumarMeses, nombreMes, redondear as r2, sumar } from './format.js';
import { CATEGORIAS, GRUPOS, categoria, montoPropio, totalesPorGrupo, conCategoria } from './presupuesto.js';
import { PERIODOS } from './fiscal.js';
import { nombrePeriodo } from './periodos.js';
import { resumenPeriodo } from './resumen.js';
import { ESTADOS_FACTURA, gastosConFactura, deducibleEnEfectivo } from './facturas.js';
import { obligacionTarjeta } from './ppngi.js';
import { TIPOS_CUENTA, SUBTIPOS_AHORRO, esDeuda, saldoCuenta, infoTarjeta, rendimientoEstimado, estadoCompraMeses, pagadoEnPeriodo, mesesEntre, mesDelPeriodo } from './finanzas.js';

const L = (i) => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
const $ = (v) => ({ v: r2(+v || 0), s: EST.moneda });
const T = (v, s = EST.normal) => ({ v: v ?? '', s });
const etiquetaMes = (clave) => { const [y, m] = clave.split('-').map(Number); return `${nombreMes(m - 1)} ${y}`; };
/** Aplica fondo alterno a una fila de datos (mejor lectura). */
const alterna = (fila, k) => (k % 2 ? fila.map((c) => (c && typeof c === 'object' && !c.f ? { ...c, s: c.s === EST.moneda ? EST.altMoneda : c.s === EST.normal || c.s === undefined ? EST.altTexto : c.s } : c)) : fila);

function encabezado(titulo, nota, columnas) {
  return [[T(titulo, EST.titulo)], [T(nota, EST.nota)], [], columnas.map((c) => T(c, EST.encabezado))];
}
function filaTotal(etiqueta, desde, hasta, colsMoneda, ancho) {
  const f = Array(ancho).fill(T('', EST.total));
  f[0] = T(etiqueta, EST.negrita);
  for (const c of colsMoneda) f[c] = { f: `SUM(${L(c)}${desde}:${L(c)}${hasta})`, s: EST.total };
  return f;
}

export function libroDeFinanzas(e, fiscal, hoy = hoyISO()) {
  const per = e.config.periodicidad, porMes = PERIODOS[per]?.porMes || 1;
  const r = resumenPeriodo(e, fiscal, hoy);
  const presMes = Object.fromEntries(Object.entries(r.presupuesto).map(([k, v]) => [k, r2(v * porMes)]));
  const nombreCuenta = (id) => e.cuentas.find((c) => c.id === id)?.nombre || '';
  const hojas = [];

  // ---------- 1. Resumen ----------
  const tienes = e.cuentas.filter((c) => !esDeuda(c)), debes = e.cuentas.filter(esDeuda);
  const totT = sumar(tienes, (c) => saldoCuenta(c, e.movimientos));
  const totD = sumar(debes, (c) => Math.max(0, -saldoCuenta(c, e.movimientos)));
  const tg = totalesPorGrupo(presMes);
  const mesAct = mesClave(hoy);
  const delMes = e.movimientos.filter((m) => mesClave(m.fecha) === mesAct);
  const ingMes = sumar(delMes.filter((m) => m.tipo === 'ingreso'));
  const gasMes = sumar(delMes.filter((m) => m.tipo === 'gasto'), montoPropio);
  hojas.push({
    nombre: 'Resumen', anchos: [38, 18, 60],
    filas: [
      [T('Mi Sueldo · Resumen de tus finanzas', EST.titulo)],
      [T(`Generado el ${hoy.split('-').reverse().join('/')}. Cada hoja es una sección: Mes a mes, Presupuesto vs. real, Ahorros, Deudas y Movimientos.`, EST.nota)],
      [],
      [T('Tu dinero hoy', EST.subtitulo)],
      [T('Concepto', EST.encabezado), T('Monto', EST.encabezado), T('Qué significa', EST.encabezado)],
      [T('Lo que tienes'), $(totT), T('Efectivo, débito/nómina y ahorros.', EST.nota)],
      [T('Lo que debes'), { v: r2(totD), s: EST.rojo }, T('Saldo de tus tarjetas de crédito.', EST.nota)],
      [T('Te queda (patrimonio neto)', EST.negrita), { f: 'B6-B7', s: EST.total }, T('Lo que tienes menos lo que debes.', EST.nota)],
      [],
      [T(`Este mes (${etiquetaMes(mesAct)})`, EST.subtitulo)],
      [T('Concepto', EST.encabezado), T('Monto', EST.encabezado), T('Qué significa', EST.encabezado)],
      [T('Ingresos registrados'), { v: r2(ingMes), s: EST.verde }, T('Sueldo y otros ingresos que registraste.', EST.nota)],
      [T('Gastos registrados'), { v: r2(gasMes), s: EST.rojo }, T('En gastos compartidos solo cuenta tu parte.', EST.nota)],
      [T('Diferencia', EST.negrita), { f: 'B12-B13', s: EST.total }, T('Si es negativa, gastaste más de lo que entró.', EST.nota)],
      [],
      [T('Tu presupuesto al mes', EST.subtitulo)],
      [T('Grupo', EST.encabezado), T('Monto', EST.encabezado), T('Para qué es', EST.encabezado)],
      ...Object.entries(GRUPOS).map(([g, v]) => [T(v.nombre), $(tg[g]), T(v.desc, EST.nota)]),
      [T('Total', EST.negrita), { f: 'SUM(B18:B20)', s: EST.total }, T(`Calculado con tu ingreso por ${nombrePeriodo(per)} × ${r2(porMes, 3)} (${nombrePeriodo(per)}s en un mes).`, EST.nota)],
    ],
    combinar: ['A1:C1', 'A2:C2'], altoFilas: { 1: 28, 2: 30 },
  });

  // ---------- 2. Mes a mes ----------
  const meses = [];
  for (let k = 11; k >= 0; k--) meses.push(mesClave(sumarMeses(`${mesAct}-01`, -k)));
  const primero = e.movimientos.reduce((a, m) => (m.fecha < a ? m.fecha : a), hoy);
  const mostrar = meses.filter((m) => m >= mesClave(primero));
  const cats = CATEGORIAS.filter((c) => c.grupo); // los gastos sin categoría se cuentan en «Otros»
  const cols = ['Mes', 'Ingresos', 'Gastos', 'Diferencia', ...cats.map((c) => c.nombre)];
  const fMes = encabezado('Mes a mes', 'Ingresos, gastos y gasto por categoría de los últimos 12 meses. La diferencia es lo que te quedó (o te faltó).', cols);
  const ini = fMes.length + 1;
  mostrar.forEach((mes, k) => {
    const ms = e.movimientos.filter((m) => mesClave(m.fecha) === mes);
    const row = fMes.length + 1;
    const porCat = {};
    for (const m of ms) if (m.tipo === 'gasto') { const id = conCategoria(m) ? m.categoria : 'otros'; porCat[id] = (porCat[id] || 0) + montoPropio(m); }
    fMes.push(alterna([T(etiquetaMes(mes)), $(sumar(ms.filter((m) => m.tipo === 'ingreso'))),
      $(sumar(ms.filter((m) => m.tipo === 'gasto'), montoPropio)), { f: `B${row}-C${row}`, s: EST.moneda },
      ...cats.map((c) => $(porCat[c.id] || 0))], k));
  });
  if (mostrar.length) fMes.push(filaTotal('Total', ini, fMes.length, [1, 2, 3, ...cats.map((_, i) => 4 + i)], cols.length));
  hojas.push({ nombre: 'Mes a mes', anchos: [16, 14, 14, 14, ...cats.map(() => 14)], filas: fMes, fijarFila: 4, combinar: ['A1:F1', 'A2:J2'], altoFilas: { 1: 28 } });

  // ---------- 3. Presupuesto vs. real ----------
  const porCatMes = {};
  for (const m of delMes) if (m.tipo === 'gasto') porCatMes[m.categoria] = (porCatMes[m.categoria] || 0) + montoPropio(m);
  const fPres = encabezado(`Presupuesto vs. real · ${etiquetaMes(mesAct)}`, 'Cuánto planeaste por categoría al mes contra lo que llevas gastado. «% usado» arriba de 100 % significa que te pasaste.', ['Categoría', 'Grupo', 'Presupuesto al mes', 'Gastado', 'Te queda', '% usado']);
  const iniP = fPres.length + 1;
  cats.forEach((c, k) => {
    const row = fPres.length + 1;
    fPres.push(alterna([T(c.nombre), T(GRUPOS[c.grupo]?.nombre || ''), $(presMes[c.id] || 0), $(porCatMes[c.id] || 0), { f: `C${row}-D${row}`, s: EST.moneda }, { f: `IF(C${row}=0,0,D${row}/C${row})`, s: EST.porcentaje }], k));
  });
  const finP = fPres.length;
  fPres.push([T('Total', EST.negrita), T('', EST.total), { f: `SUM(C${iniP}:C${finP})`, s: EST.total }, { f: `SUM(D${iniP}:D${finP})`, s: EST.total }, { f: `SUM(E${iniP}:E${finP})`, s: EST.total }, { f: `IF(C${finP + 1}=0,0,D${finP + 1}/C${finP + 1})`, s: EST.porcentaje }]);
  hojas.push({ nombre: 'Presupuesto vs real', anchos: [26, 18, 20, 16, 16, 12], filas: fPres, fijarFila: 4, combinar: ['A1:F1', 'A2:F2'], altoFilas: { 1: 28, 2: 30 } });

  // ---------- 4. Ahorros y rendimientos ----------
  const ret = +fiscal?.comparador?.retencionISRInteresesAnual || 0;
  const fAh = encabezado('Ahorros y rendimientos', 'Tus cuentas con dinero y lo que ganan. El rendimiento es una estimación con la tasa que capturaste, ya descontada la retención de ISR.', ['Cuenta', 'Tipo', 'Saldo', 'Rendimiento anual', 'Gana al mes (aprox.)', 'Gana al año (aprox.)', 'Disponibilidad']);
  const iniA = fAh.length + 1;
  tienes.forEach((c, k) => {
    const s = saldoCuenta(c, e.movimientos);
    const re = c.tipo === 'ahorro' && c.rendimiento ? rendimientoEstimado(s, c.rendimiento, { tope: +c.tope || 0, retencionAnual: ret }) : null;
    fAh.push(alterna([T(c.nombre), T(c.tipo === 'ahorro' ? SUBTIPOS_AHORRO[c.subtipo] || 'Ahorro' : TIPOS_CUENTA[c.tipo]?.nombre || ''), $(s),
      re ? { v: (+c.rendimiento || 0) / 100, s: EST.porcentaje } : T('—'), re ? $(re.netoMensual) : T('—'), re ? $(re.netoAnual) : T('—'),
      T(c.tipo === 'ahorro' ? (c.disponibilidad === 'plazo' ? `A plazo${c.vence ? `, vence ${c.vence.split('-').reverse().join('/')}` : ''}` : 'Cuando quieras') : 'Cuando quieras')], k));
  });
  if (tienes.length) fAh.push(filaTotal('Total', iniA, fAh.length, [2, 4, 5], 7));
  fAh.push([], [T('Metas de ahorro', EST.subtitulo)], ['Meta', 'Objetivo', 'Ahorrado', 'Falta', 'Fecha meta', '% logrado'].map((x) => T(x, EST.encabezado)));
  (e.metas || []).forEach((m, k) => {
    const row = fAh.length + 1;
    fAh.push(alterna([T(m.nombre), $(m.monto), $(m.ahorrado || 0), { f: `MAX(0,B${row}-C${row})`, s: EST.moneda }, m.fecha ? { v: m.fecha, s: EST.fecha } : T('—'), { f: `IF(B${row}=0,0,C${row}/B${row})`, s: EST.porcentaje }], k));
  });
  if (!(e.metas || []).length) fAh.push([T('Aún no tienes metas registradas.', EST.nota)]);
  hojas.push({ nombre: 'Ahorros', anchos: [28, 24, 16, 16, 18, 18, 24], filas: fAh, fijarFila: 4, combinar: ['A1:G1', 'A2:G2'], altoFilas: { 1: 28, 2: 30 } });

  // ---------- 5. Deudas y tarjetas ----------
  const fDe = encabezado('Deudas y tarjetas', 'Lo que debes en cada tarjeta, lo que va a meses y tu plan de pagos mes a mes. Revisa siempre tu estado de cuenta.', ['Tarjeta', 'Debes', 'A meses (futuro)', 'Pago para no generar intereses', 'Fecha límite', 'Tasa anual', 'Límite de crédito', 'Pagado del periodo', 'Falta']);
  const iniD = fDe.length + 1;
  debes.forEach((c, k) => {
    const i = infoTarjeta(c, e.movimientos, hoy), o = obligacionTarjeta(c, e.movimientos, hoy);
    // El PPNGI solo sale del estado de cuenta: si no está registrado se escribe «Pendiente de registrar».
    fDe.push(alterna([T(c.nombre), { v: i.deudaActual, s: EST.rojo }, $(i.diferido), o.pendiente ? T('Pendiente de registrar') : $(o.ppngi), { v: o.fechaLimite, s: EST.fecha }, { v: (+c.tasa || 0) / 100, s: EST.porcentaje }, $(c.limiteCredito || 0), $(o.pagado), o.pendiente ? T('—') : $(o.falta)], k));
  });
  if (debes.length) fDe.push(filaTotal('Total', iniD, fDe.length, [1, 2], 9));
  else fDe.push([T('Sin tarjetas de crédito registradas.', EST.nota)]);
  const conCompras = debes.filter((c) => (c.comprasMeses || []).length);
  if (conCompras.length) {
    fDe.push([], [T('Compras a meses', EST.subtitulo)], ['Tarjeta', 'Compra', 'Monto original', 'Plazo (meses)', 'Van', 'Mensualidad', 'Falta por pagar'].map((x) => T(x, EST.encabezado)));
    let k = 0;
    for (const c of conCompras) {
      const mc = mesClave(infoTarjeta(c, e.movimientos, hoy).ultimoCorte);
      for (const x of c.comprasMeses) {
        const s = estadoCompraMeses(x, mc);
        fDe.push(alterna([T(c.nombre), T(x.nombre), $(x.monto), { v: s.meses }, T(`${s.cobradas} de ${s.meses}`), $(s.mensualidad), $(s.pendienteDespues)], k++));
      }
    }
  }
  const conPlan = debes.filter((c) => c.plan);
  if (conPlan.length) {
    fDe.push([], [T('Plan de pagos', EST.subtitulo)], ['Tarjeta', 'Pago', 'Mes del periodo', 'Monto del plan', 'Pagado', 'Estado'].map((x) => T(x, EST.encabezado)));
    let k = 0;
    for (const c of conPlan) {
      c.plan.pagos.forEach((p, n) => {
        const mes = mesClave(sumarMeses(`${c.plan.desde}-01`, n));
        const pasado = mesesEntre(mesClave(infoTarjeta(c, e.movimientos, hoy).fechaLimite), mes) <= 0;
        const pagado = pasado ? pagadoEnPeriodo(c, e.movimientos, mes) : 0;
        fDe.push(alterna([T(c.nombre), T(`${n + 1} de ${c.plan.pagos.length}`), T(etiquetaMes(mesDelPeriodo(c, mes))), $(p), pasado ? $(pagado) : T('—'),
          T(!pasado ? 'Pendiente' : pagado + 0.005 >= p ? 'Pagado' : 'Falta pagar')], k++));
      });
    }
  }
  const prest = (e.deudas || []).filter((d) => d.saldo > 0);
  if (prest.length) {
    fDe.push([], [T('Otras deudas y préstamos', EST.subtitulo)], ['Deuda', 'Saldo', 'Tasa / CAT', 'Pago mínimo', 'Día de pago'].map((x) => T(x, EST.encabezado)));
    prest.forEach((d, k) => fDe.push(alterna([T(d.nombre), { v: d.saldo, s: EST.rojo }, { v: (+d.tasa || 0) / 100, s: EST.porcentaje }, $(d.pagoMinimo), T(d.diaPago || '—')], k)));
  }
  hojas.push({ nombre: 'Deudas y tarjetas', anchos: [24, 22, 18, 26, 16, 14, 18, 18, 14], filas: fDe, fijarFila: 4, combinar: ['A1:G1', 'A2:G2'], altoFilas: { 1: 28, 2: 30 } });

  // ---------- 6. Movimientos ----------
  const fMov = encabezado('Movimientos', 'Todos tus movimientos, del más reciente al más antiguo. Puedes filtrarlos con las herramientas de Excel.', ['Fecha', 'Tipo', 'Categoría', 'Cuenta', 'Monto', 'Nota']);
  const movs = [...e.movimientos].sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 50000);
  movs.forEach((m, k) => {
    const tipo = m.tipo === 'ingreso' ? 'Ingreso' : m.tipo === 'gasto' ? 'Gasto' : 'Transferencia';
    fMov.push(alterna([{ v: m.fecha, s: EST.fecha }, T(tipo), T(m.tipo === 'transferencia' ? `${nombreCuenta(m.cuentaId)} → ${nombreCuenta(m.cuentaDestinoId)}` : categoria(m.categoria).nombre),
      T(nombreCuenta(m.cuentaId)), { v: m.tipo === 'gasto' ? -montoPropio(m) : m.monto, s: m.tipo === 'gasto' ? EST.rojo : m.tipo === 'ingreso' ? EST.verde : EST.moneda }, T(`${m.nota || ''}${m.estimado ? ' (estimado)' : ''}`)], k));
  });
  hojas.push({ nombre: 'Movimientos', anchos: [13, 14, 24, 20, 15, 44], filas: fMov, fijarFila: 4, combinar: ['A1:F1', 'A2:F2'], altoFilas: { 1: 28, 2: 30 } });

  // ---------- 7. Facturas ----------
  const fac = gastosConFactura(e.movimientos);
  if (fac.length) {
    const fFa = encabezado('Facturas', 'Gastos con factura: tarjeta o cuenta, fecha y categoría de cada una. Filtra por estado con las herramientas de Excel.', ['Fecha', 'Concepto', 'Categoría', 'Tarjeta o cuenta', 'Monto', 'Estado', 'Negocio o RFC', 'Folio fiscal', 'Deducible']);
    fac.forEach((m, k) => fFa.push(alterna([{ v: m.fecha, s: EST.fecha }, T(m.nota || categoria(m.categoria).nombre), T(categoria(m.categoria).nombre), T(nombreCuenta(m.cuentaId)), $(m.monto),
      T(ESTADOS_FACTURA[m.factura.estado].nombre), T(m.factura.emisor || ''), T(m.factura.folio || ''), T(m.factura.deducible ? (deducibleEnEfectivo(m, e.cuentas) ? 'Sí (pagado en efectivo: no deducible)' : 'Sí') : 'No')], k)));
    hojas.push({ nombre: 'Facturas', anchos: [13, 28, 20, 20, 15, 12, 26, 40, 22], filas: fFa, fijarFila: 4, combinar: ['A1:I1', 'A2:I2'], altoFilas: { 1: 28, 2: 30 } });
  }

  return crearXLSX(hojas, { titulo: 'Mi Sueldo · Finanzas' });
}
