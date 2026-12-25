// Pruebas de Mi Sueldo sin dependencias. Se ejecutan en el navegador (tests/index.html) o con Node (tests/correr-node.mjs).
// `cargar(ruta)` devuelve el texto de un archivo relativo a la raíz de la app.
import { brutoANeto, netoABruto } from '../js/fiscal.js';
import { propuesta, totalesPorGrupo, semaforo, validarPorcentajes, gastoPorCategoria, sinCategoria } from '../js/presupuesto.js';
import { periodoDe } from '../js/periodos.js';
import { simularDeudas, compararEstrategias, pagoFijo, plazoConPagoFijo, saldoCuenta, infoTarjeta, aplicarRecurrentes, aportacionSugerida, costoMensualRecurrente, avanzarFecha } from '../js/finanzas.js';
import { cifrar, descifrar, hashPIN, verificarPIN, paqueteACodigo, codigoAPaquete } from '../js/cripto.js';
import { parseCSV, filaEncabezado, sugerirMapeo, convertirFilas, detectarOrdenFecha, categorizar, aprenderRegla, marcarDuplicados, movimientosACSV, conciliarSaldos } from '../js/csv.js';
import { detectarHormiga, detectarSuscripciones } from '../js/hormiga.js';
import { balances, quienDebe } from '../js/familia.js';
import { interpretarFrase } from '../js/voz.js';
import { generarICS } from '../js/ics.js';
import { aguinaldo, valorFuturo } from '../js/prestaciones.js';
import { estadoInicial, validarRespaldo, migrar, leerRespaldo, interpretarRespaldo, importarTodo, obtener, MAX_RESPALDO, cargar as cargarStore, guardarYa, alCambiarGuardado, cambiar } from '../js/store.js';
import { db, usarBase, VERSION_ESQUEMA } from '../js/db.js';
import { claveValida } from '../js/cripto.js';
import { deshacerCentavos, exportarTodo, obtenerMeta, paraGuardar } from '../js/store.js';
import { resumenPeriodo as resumenP } from '../js/resumen.js';
import { obligacionTarjeta, registrarEstado, normalizarEstado as normalizarEstadoTC, compromisosTarjetas } from '../js/ppngi.js';
import { estadoACentavos, estadoAPesos } from '../js/centavos.js';
import { sumar, aCentavos, sumarMeses as sumarMesesF } from '../js/format.js';
import { proximosPagos, mesDelPeriodo, rellenarPlan, sumarCompraAlPlan, corteDeCompra, compraEnTarjeta, mesesDeCompra, editarCompraMeses, agregarCompraEnPlan, desgloseDelPlan, aplicarCajasAhorro, noDisponible, revisarPlanManual as revisarPlan } from '../js/finanzas.js';
import { parseMonto, parseFecha, mxn, fecha, esc } from '../js/format.js';
import { sanear, normalizarEstado } from '../js/sanear.js';
import { montoPropio } from '../js/presupuesto.js';
import { gastoMensualPromedio } from '../js/finanzas.js';
import { validarPaquetePresupuesto } from '../js/familia.js';
import { rendimientoEstimado, aplicarRendimientos, estadoCompraMeses, mensualidadesFuturas, planAutomatico, revisarPlanManual, simularTarjeta, pagoDelPlan, esDeuda } from '../js/finanzas.js';
import { leerEstadoCuenta, primeraFecha } from '../js/estado-cuenta.js';
import { leerTicket, montoFinal } from '../js/ticket.js';
import { normalizarFactura, gastosConFactura, filtrarFacturas, resumenFacturas, deducibleEnEfectivo } from '../js/facturas.js';
import { movimientosDePDF, fechaInicial, textoDeRenglones, fechaMasRecienteDelDocumento } from '../js/pdf-movimientos.js';
import { CATEGORIA_PENDIENTE, categoria } from '../js/presupuesto.js';

export async function correr(cargar, informar = () => {}) {
  const resultados = [];
  let grupo = '';
  const prueba = async (nombre, fn) => {
    try { await fn(); resultados.push({ grupo, nombre, ok: true }); }
    catch (e) { resultados.push({ grupo, nombre, ok: false, error: e.message }); }
    informar(resultados[resultados.length - 1]);
  };
  const igual = (a, b, msg = '') => { if (a !== b) throw new Error(`${msg} esperado ${JSON.stringify(b)}, obtenido ${JSON.stringify(a)}`); };
  const cerca = (a, b, tol = 0.01, msg = '') => { if (Math.abs(a - b) > tol) throw new Error(`${msg} esperado ${b}, obtenido ${a}`); };
  const verdad = (v, msg = 'condición falsa') => { if (!v) throw new Error(msg); };

  const cfg = JSON.parse(await cargar('config/2026.json'));

  // ------------------------------------------------------------------
  grupo = 'Calculadora de sueldo 2026';
  // Caso 1: salario mínimo general 2026 = $315.04 diarios × 30.4 = $9,577.22 al mes.
  // Quien gana el mínimo no paga ISR (Art. 96 LISR) y el patrón cubre su cuota IMSS (Art. 36 LSS): neto = bruto.
  await prueba('Salario mínimo mensual ($9,577.22): neto $9,577.22, ISR $0, IMSS $0', () => {
    const r = brutoANeto(9577.22, 'mensual', cfg);
    verdad(r.esMinimo, 'debe detectarse como salario mínimo');
    igual(r.isrRetenido, 0, 'ISR'); igual(r.imss, 0, 'IMSS'); cerca(r.neto, 9577.22, 0.01, 'neto');
  });
  // Caso 2: $15,000 brutos mensuales.
  // ISR: renglón 14,644.65 → 1,339.14 + 17.92 % × (15,000 − 14,644.65) = 1,402.82. Sin subsidio (> $11,492.66).
  // IMSS: SBC = 15,000 × 1.0493 = 15,739.50; 2.375 % × SBC = 373.81; 0.40 % × (SBC − 3 UMA×30.4 = 10,698.67) = 20.16 → 393.97.
  // Neto = 15,000 − 1,402.82 − 393.97 = 13,203.21.
  await prueba('$15,000 brutos mensuales: ISR $1,402.82, IMSS $393.97, neto $13,203.21', () => {
    const r = brutoANeto(15000, 'mensual', cfg);
    cerca(r.isrRetenido, 1402.82, 0.01, 'ISR'); cerca(r.imss, 393.97, 0.02, 'IMSS'); cerca(r.neto, 13203.21, 0.02, 'neto');
  });
  // Caso 3: $40,000 brutos mensuales.
  // ISR: renglón 35,362.84 → 5,665.16 + 23.52 % × 4,637.16 = 6,755.82.
  // IMSS: SBC = 41,972; 2.375 % = 996.84; 0.40 % × 31,273.33 = 125.09 → 1,121.93 (±0.02 por redondeo).
  // Neto ≈ 32,122.24.
  await prueba('$40,000 brutos mensuales: ISR $6,755.82, IMSS ≈ $1,121.94, neto ≈ $32,122.24', () => {
    const r = brutoANeto(40000, 'mensual', cfg);
    cerca(r.isrRetenido, 6755.82, 0.01, 'ISR'); cerca(r.imss, 1121.94, 0.02, 'IMSS'); cerca(r.neto, 32122.24, 0.02, 'neto');
  });
  await prueba('Subsidio para el empleo aplica bajo $11,492.66 (ej. $10,000 → subsidio $535.65)', () => {
    const r = brutoANeto(10000, 'mensual', cfg);
    cerca(r.mensual.subsidio, 535.65, 0.01, 'subsidio');
  });
  await prueba('Neto → bruto es inverso de bruto → neto', () => {
    const r = netoABruto(13203.21, 'mensual', cfg);
    cerca(r.bruto, 15000, 0.05, 'bruto');
  });
  await prueba('Quincenal equivale a la mitad del mensual', () => {
    cerca(brutoANeto(7500, 'quincenal', cfg).neto, 13203.21 / 2, 0.02);
  });

  // ------------------------------------------------------------------
  grupo = 'Presupuesto y modo quincena';
  await prueba('Propuesta 50/30/20 de $10,000 reparte 5,000 / 3,000 / 2,000', () => {
    const t = totalesPorGrupo(propuesta(10000));
    cerca(t.necesidades, 5000, 2); cerca(t.gustos, 3000, 2); cerca(t.ahorro, 2000, 2);
  });
  await prueba('Sin deudas, el 20 % va completo a ahorro', () => { const p = propuesta(10000); igual(p.deudas, 0); cerca(p.ahorro, 2000, 1); });
  await prueba('Semáforo: 79 % verde, 80 % amarillo, 101 % rojo', () => {
    igual(semaforo(79, 100), 'verde'); igual(semaforo(80, 100), 'amarillo'); igual(semaforo(101, 100), 'rojo');
  });
  await prueba('Porcentajes que no suman 100 dan error claro', () => { verdad(validarPorcentajes({ necesidades: 50, gustos: 30, ahorro: 10 })); igual(validarPorcentajes({ necesidades: 60, gustos: 20, ahorro: 20 }), null); });
  await prueba('Gasto por categoría usa solo tu parte en gastos compartidos', () => {
    const g = gastoPorCategoria([{ tipo: 'gasto', categoria: 'comida', monto: 300, fecha: '2026-12-20', compartido: { pagoPor: 'Yo', entre: ['Yo', 'Ana'] }, miParte: 150 }], '2026-12-15', '2026-12-30');
    igual(g.comida, 150);
  });
  await prueba('Quincenal: 24/12/2026 está en el periodo 15/12–30/12 y el próximo pago es el 31/12', () => {
    const p = periodoDe({ periodicidad: 'quincenal' }, '2026-12-24');
    igual(p.inicio, '2026-12-15'); igual(p.fin, '2026-12-30'); igual(p.proximoPago, '2026-12-31'); igual(p.diasRestantes, 7);
  });
  await prueba('Mensual (último día): 10/02/2026 → periodo 31/01–27/02, pago 28/02', () => {
    const p = periodoDe({ periodicidad: 'mensual', diaPagoMensual: 30 }, '2026-02-10');
    igual(p.inicio, '2026-01-31'); igual(p.proximoPago, '2026-02-28');
  });
  await prueba('Semanal con ancla 04/12/2026: el 24/12 pertenece al periodo 18/12–24/12', () => {
    const p = periodoDe({ periodicidad: 'semanal', fechaAncla: '2026-12-04' }, '2026-12-24');
    igual(p.inicio, '2026-12-18'); igual(p.proximoPago, '2026-12-25');
  });
  await prueba('Bimestral con último pago 30/11/2026: el 24/12 cae en 30/11–29/01 y el próximo pago es el 30/01/2027', () => {
    const p = periodoDe({ periodicidad: 'bimestral', fechaAncla: '2026-11-30' }, '2026-12-24');
    igual(p.inicio, '2026-11-30'); igual(p.proximoPago, '2027-01-30');
  });
  await prueba('Trimestral con ancla 31/03/2026: junio paga el 30 (mes corto); el 15/06 sigue en el periodo de marzo', () => {
    const p = periodoDe({ periodicidad: 'trimestral', fechaAncla: '2026-03-31' }, '2026-06-15');
    igual(p.inicio, '2026-03-31'); igual(p.proximoPago, '2026-06-30');
  });
  await prueba('Decenal con ancla 04/12/2026: el 24/12 es día de pago y el siguiente es el 03/01/2027', () => {
    const p = periodoDe({ periodicidad: 'decenal', fechaAncla: '2026-12-04' }, '2026-12-24');
    igual(p.inicio, '2026-12-24'); igual(p.proximoPago, '2027-01-03');
  });
  await prueba('Sueldo bimestral: el neto es el doble del mensual equivalente', () => {
    verdad(Math.abs(brutoANeto(30000, 'bimestral', cfg).neto - 2 * brutoANeto(15000, 'mensual', cfg).neto) < 0.03);
    verdad(Math.abs(brutoANeto(90000, 'semestral', cfg).neto - 6 * brutoANeto(15000, 'mensual', cfg).neto) < 0.05);
  });
  await prueba('Recurrentes: costo mensual de bimestral, catorcenal y semestral; fecha trimestral', () => {
    igual(costoMensualRecurrente({ monto: 1200, frecuencia: 'bimestral' }), 600);
    igual(costoMensualRecurrente({ monto: 1200, frecuencia: 'catorcenal' }), 2600);
    igual(costoMensualRecurrente({ monto: 6000, frecuencia: 'semestral' }), 1000);
    igual(avanzarFecha('2026-01-15', 'trimestral'), '2026-04-15');
    verdad(generarICS([{ uid: 'b', fecha: '2027-01-05', titulo: 'Luz', frecuencia: 'bimestral' }]).includes('RRULE:FREQ=MONTHLY;INTERVAL=2'));
  });

  // ------------------------------------------------------------------
  grupo = 'Cuentas, recurrentes y metas';
  await prueba('Saldo de cuenta con ingresos, gastos y transferencias', () => {
    const movs = [{ tipo: 'ingreso', cuentaId: 'a', monto: 1000 }, { tipo: 'gasto', cuentaId: 'a', monto: 200 }, { tipo: 'transferencia', cuentaId: 'a', cuentaDestinoId: 'b', monto: 300 }];
    igual(saldoCuenta({ id: 'a', saldoInicial: 100 }, movs), 600); igual(saldoCuenta({ id: 'b', saldoInicial: 0 }, movs), 300);
  });
  await prueba('Tarjeta: pago para no generar intereses = deuda al corte − pagos posteriores', () => {
    const c = { id: 't', tipo: 'credito', saldoInicial: 0, diaCorte: 5, diaLimite: 25 };
    const movs = [{ tipo: 'gasto', cuentaId: 't', monto: 1000, fecha: '2026-12-01' }, { tipo: 'gasto', cuentaId: 't', monto: 500, fecha: '2026-12-10' }, { tipo: 'transferencia', cuentaId: 'x', cuentaDestinoId: 't', monto: 400, fecha: '2026-12-12' }];
    const i = infoTarjeta(c, movs, '2026-12-15');
    igual(i.ultimoCorte, '2026-12-05'); igual(i.fechaLimite, '2026-12-25'); igual(i.deudaActual, 1100);
  });
  await prueba('Recurrentes vencidos se registran solos y avanzan su fecha', () => {
    const e = { recurrentes: [{ id: 'r', nombre: 'Renta', monto: 5000, categoria: 'vivienda', frecuencia: 'mensual', proxima: '2026-10-01' }], movimientos: [] };
    igual(aplicarRecurrentes(e, '2026-12-24'), 3); igual(e.recurrentes[0].proxima, '2027-01-01');
  });
  await prueba('Meta: $6,000 en ~3 meses quincenales ≈ $1,000 por quincena', () => {
    cerca(aportacionSugerida({ monto: 6000, ahorrado: 0, fecha: '2027-03-24' }, 'quincenal', '2026-12-24'), 1000, 1);
  });

  // ------------------------------------------------------------------
  grupo = 'Deudas: bola de nieve y avalancha';
  const deudas = [
    { id: 'a', nombre: 'Tienda', saldo: 2000, tasa: 60, pagoMinimo: 100 },
    { id: 'b', nombre: 'Préstamo', saldo: 10000, tasa: 30, pagoMinimo: 300 },
    { id: 'c', nombre: 'Tarjeta', saldo: 5000, tasa: 90, pagoMinimo: 200 },
  ];
  await prueba('Bola de nieve liquida primero la deuda más pequeña', () => { const r = simularDeudas(deudas, 1000, 'bola', '2026-12-24'); verdad(r.factible); igual(r.orden[0].id, 'a'); });
  await prueba('Avalancha liquida primero la de mayor tasa', () => { const r = simularDeudas(deudas, 1000, 'avalancha', '2026-12-24'); verdad(r.factible); igual(r.orden[0].id, 'c'); });
  await prueba('Avalancha paga igual o menos intereses que bola de nieve', () => { const c = compararEstrategias(deudas, 1000, '2026-12-24'); verdad(c.avalancha.intereses <= c.bola.intereses, `${c.avalancha.intereses} > ${c.bola.intereses}`); });
  await prueba('Pago menor a los mínimos se reporta como no factible', () => { verdad(!simularDeudas(deudas, 500, 'bola').factible); });
  await prueba('Una deuda sin interés de $1,000 con $100 al mes tarda 10 meses', () => { const r = simularDeudas([{ id: 'x', nombre: 'x', saldo: 1000, tasa: 0, pagoMinimo: 100 }], 100, 'avalancha', '2026-01-15'); igual(r.meses, 10); igual(r.intereses, 0); igual(r.fecha, '2026-11-15'); });

  // ------------------------------------------------------------------
  grupo = 'Calculadora de crédito';
  // Caso documentado: préstamo de $10,000 a 12 meses con 36 % anual (3 % mensual), sin IVA.
  // Pago = 10,000 × 0.03 / (1 − 1.03^−12) = $1,004.62; total $12,055.45; intereses $2,055.45.
  await prueba('Préstamo $10,000, 12 meses, 36 % anual: pago $1,004.62, intereses $2,055.45', () => {
    const r = pagoFijo(10000, 36, 12);
    cerca(r.pago, 1004.62, 0.01); cerca(r.intereses, 2055.45, 0.05);
  });
  await prueba('Meses sin intereses: $12,000 a 12 meses = $1,000', () => { igual(pagoFijo(12000, 0, 12).pago, 1000); });
  await prueba('Pago menor que el interés del mes: nunca se liquida', () => { verdad(!plazoConPagoFijo(10000, 60, 400).factible); });

  // ------------------------------------------------------------------
  grupo = 'Respaldo: exportar, importar y cifrado';
  await prueba('Cifrar y descifrar un respaldo devuelve los mismos datos', async () => {
    const datos = { app: 'mi-sueldo', tipo: 'respaldo', perfiles: [{ id: 'p', nombre: 'Yo', datos: estadoInicial() }], fecha: '2026-12-24T00:00:00Z', activo: 'p' };
    const c = await cifrar(datos, 'contraseña segura 123');
    verdad(!JSON.stringify(c).includes('Efectivo'), 'el texto cifrado no debe contener datos legibles');
    const d = await descifrar(c, 'contraseña segura 123');
    igual(JSON.stringify(d), JSON.stringify(datos));
  });
  await prueba('Contraseña incorrecta no descifra', async () => {
    const c = await cifrar({ x: 1 }, 'correcta1');
    let fallo = false; try { await descifrar(c, 'incorrecta'); } catch { fallo = true; }
    verdad(fallo, 'debía fallar');
  });
  await prueba('Archivo cifrado alterado no se acepta (AES-GCM autentica)', async () => {
    const c = await cifrar({ x: 1 }, 'clave1234');
    const b = c.cifrado.datos; c.cifrado.datos = (b[0] === 'A' ? 'B' : 'A') + b.slice(1);
    let fallo = false; try { await descifrar(c, 'clave1234'); } catch { fallo = true; }
    verdad(fallo);
  });
  await prueba('Código de texto MS1 ida y vuelta', async () => { const c = await cifrar({ y: 2 }, 'abcdef'); igual(JSON.stringify(codigoAPaquete(paqueteACodigo(c))), JSON.stringify(c)); });
  await prueba('Validar respaldo acepta uno correcto y rechaza otro archivo', () => {
    verdad(validarRespaldo({ app: 'mi-sueldo', tipo: 'respaldo', perfiles: [{ datos: estadoInicial() }] }));
    let fallo = false; try { validarRespaldo({ hola: 1 }); } catch { fallo = true; } verdad(fallo);
  });
  await prueba('Migrar completa campos faltantes de versiones anteriores', () => { const e = migrar({ nombre: 'X', config: { salario: 1 }, movimientos: [] }); verdad(Array.isArray(e.metas)); igual(e.config.periodicidad, 'quincenal'); });
  await prueba('PIN: hash con salt verifica el correcto y rechaza otro', async () => {
    const h = await hashPIN('4821'); verdad(await verificarPIN('4821', h)); verdad(!(await verificarPIN('1234', h))); verdad(!JSON.stringify(h).includes('4821'));
  });
  await prueba('Exportar CSV de movimientos y volver a leerlo', () => {
    const movs = [{ tipo: 'gasto', categoria: 'comida', monto: 150.5, fecha: '2026-12-20', nota: 'Tacos, "El Güero"', cuentaId: 'e' }, { tipo: 'ingreso', categoria: 'sueldo', monto: 7500, fecha: '2026-12-15', nota: 'Nómina', cuentaId: 'e' }];
    const csv = movimientosACSV(movs, [{ id: 'e', nombre: 'Efectivo' }]);
    const filas = parseCSV(csv), h = filaEncabezado(filas);
    const conv = convertirFilas(filas.slice(h + 1), sugerirMapeo(filas[h]));
    igual(conv.length, 2); igual(conv[0].fecha, '2026-12-15'); igual(conv[0].tipo, 'ingreso'); igual(conv[1].monto, 150.5); igual(conv[1].concepto, 'Tacos, "El Güero"');
  });

  // ------------------------------------------------------------------
  grupo = 'Importar CSV de bancos';
  const leerBanco = async (archivo) => {
    const filas = parseCSV(await cargar('tests/fixtures/' + archivo));
    const h = filaEncabezado(filas), m = sugerirMapeo(filas[h]);
    return convertirFilas(filas.slice(h + 1), m, { orden: detectarOrdenFecha(filas.slice(h + 1).map((f) => f[m.fecha])) });
  };
  await prueba('Banco A (comas, Cargo/Abono, dd/mm/aaaa, líneas de encabezado extra)', async () => {
    const r = await leerBanco('banco-a.csv');
    igual(r.length, 8); igual(r[0].tipo, 'ingreso'); igual(r[0].monto, 7500); igual(r[1].fecha, '2026-12-02'); igual(r[1].monto, 45.5);
  });
  await prueba('Banco B (punto y coma, Importe con signo y $, fechas "02-dic-2026")', async () => {
    const r = await leerBanco('banco-b.csv');
    igual(r.length, 6); igual(r[0].monto, 1234.5); igual(r[0].tipo, 'gasto'); igual(r[0].fecha, '2026-12-02'); igual(r[4].tipo, 'ingreso');
  });
  await prueba('Categorización automática por palabras clave', () => {
    igual(categorizar('OXXO SUC 1234'), 'comida'); igual(categorizar('CFE SUMINISTRADOR'), 'servicios'); igual(categorizar('UBER *TRIP'), 'transporte'); igual(categorizar('PAGO DE NOMINA', 'ingreso'), 'sueldo');
  });
  await prueba('La app aprende la corrección del usuario', () => {
    const reglas = {}; aprenderRegla(reglas, 'COMPRA TIENDA LUPITA 0042', 'comida');
    igual(categorizar('TIENDA LUPITA 0099', 'gasto', reglas), 'comida');
  });
  await prueba('Duplicados: repetido en el archivo y ya registrado', async () => {
    const r = marcarDuplicados(await leerBanco('banco-b.csv'), [{ tipo: 'gasto', monto: 129, fecha: '2026-12-10', nota: 'SPOTIFY P1234' }]);
    igual(r[2].duplicado, 'archivo'); igual(r[3].duplicado, 'exacto'); igual(r[0].duplicado, null);
  });
  await prueba('Duplicado posible: misma fecha y monto con otro concepto', () => {
    const r = marcarDuplicados([{ tipo: 'gasto', monto: 95, fecha: '2026-12-16', concepto: 'TAQ EL PASTOR' }], [{ tipo: 'gasto', monto: 95, fecha: '2026-12-16', nota: 'Tacos' }]);
    igual(r[0].duplicado, 'posible');
  });
  await prueba('Lectura de montos y fechas en formatos comunes', () => {
    igual(parseMonto('$1,234.56'), 1234.56); igual(parseMonto('-1.234,56'), -1234.56); igual(parseMonto('(500)'), -500); igual(parseMonto('12,5'), 12.5);
    igual(parseFecha('31/12/2026'), '2026-12-31'); igual(parseFecha('2026-01-05'), '2026-01-05'); igual(parseFecha('5 ene 2026'), '2026-01-05'); igual(parseFecha('31/02/2026'), null);
  });

  // ------------------------------------------------------------------
  grupo = 'Otras funciones';
  await prueba('Gastos hormiga: 6 cafés de $60 en 30 días ≈ $4,320 al año', () => {
    const movs = Array.from({ length: 6 }, (_, i) => ({ tipo: 'gasto', categoria: 'comida', monto: 60, fecha: `2026-12-${String(10 + i * 2).padStart(2, '0')}`, nota: 'Cafe Esquina' }));
    const h = detectarHormiga(movs, '2026-12-24'); igual(h.length, 1); cerca(h[0].anual, 4320, 0.5);
  });
  await prueba('Quién le debe a quién', () => {
    const movs = [{ monto: 300, compartido: { pagoPor: 'Yo', entre: ['Yo', 'Ana', 'Luis'] } }, { monto: 90, compartido: { pagoPor: 'Ana', entre: ['Ana', 'Luis'] } }];
    const p = quienDebe(balances(['Yo', 'Ana', 'Luis'], movs));
    const total = p.filter((x) => x.a === 'Yo').reduce((a, x) => a + x.monto, 0);
    cerca(total, 200, 0.01); verdad(p.some((x) => x.de === 'Luis'));
  });
  await prueba('Voz: "gasté 150 en comida" → gasto, $150, comida', () => { const r = interpretarFrase('gasté 150 en comida', {}, '2026-12-24'); igual(r.tipo, 'gasto'); igual(r.monto, 150); igual(r.categoria, 'comida'); igual(r.fecha, '2026-12-24'); });
  await prueba('Voz: "ayer gasté mil quinientos en el súper"', () => { const r = interpretarFrase('ayer gasté mil quinientos en el súper', {}, '2026-12-24'); igual(r.monto, 1500); igual(r.categoria, 'comida'); igual(r.fecha, '2026-12-23'); });
  await prueba('Calendario .ics con repetición mensual y aviso', () => { const t = generarICS([{ uid: 'x', fecha: '2027-01-05', titulo: 'Renta, depto', frecuencia: 'mensual' }]); verdad(t.includes('RRULE:FREQ=MONTHLY')); verdad(t.includes('DTSTART;VALUE=DATE:20270105')); verdad(t.includes('Renta\\, depto')); verdad(t.includes('TRIGGER:-P1D')); });
  await prueba('Aguinaldo de 15 días con $15,000 mensuales: $7,401.32 bruto, exento 30 UMA', () => { const a = aguinaldo(15000, cfg); cerca(a.bruto, 7401.32, 0.01); cerca(a.exento, 3519.3, 0.01); verdad(a.isr > 0); });
  await prueba('Valor futuro sin tasa = suma de aportaciones', () => { igual(valorFuturo(1000, 500, 12, 0).final, 7000); });
  await prueba('Formato MXN y fecha dd/mm/aaaa', () => { igual(mxn(1234.5), '$1,234.50'); igual(fecha('2026-12-24'), '24/12/2026'); });

  // ---------- Seguridad ----------
  await prueba('Seguridad: esc() neutraliza HTML', () => { igual(esc('<img src=x onerror=alert(1)>"\''), '&lt;img src=x onerror=alert(1)&gt;&quot;&#39;'); });
  await prueba('Seguridad: sanear() limpia ids, claves peligrosas y números inválidos', () => {
    const r = sanear(JSON.parse('{"__proto__":{"x":1},"perfiles":[{"id":"\\"><script>","nombre":"Ana\\u0000","saldo":"NaN"}],"n":1e999}'));
    igual(r.perfiles[0].id, ''); igual(r.perfiles[0].nombre, 'Ana'); verdad(!Object.prototype.x); igual(({}).x, undefined); igual(r.n === Infinity, false);
  });
  await prueba('Seguridad: presupuesto importado solo acepta montos válidos', () => {
    const p = { app: 'mi-sueldo', tipo: 'presupuesto', de: 'X', montos: { comida: '-5', ocio: 'abc', renta: 100 }, porcentajes: { necesidades: 500 } };
    validarPaquetePresupuesto(p); igual(p.montos.comida, 0); igual(p.montos.ocio, 0); igual(p.montos.renta, 100); igual(p.porcentajes.necesidades, 100);
  });
  await prueba('Seguridad: CSV exportado no ejecuta fórmulas', () => {
    const t = movimientosACSV([{ fecha: '2026-12-01', tipo: 'gasto', categoria: 'otros', nota: '=HYPERLINK("x")', monto: 10 }]);
    verdad(t.includes("\"'=HYPERLINK(\"\"x\"\")\"")); verdad(t.includes(',10.00,'));
  });

  await prueba('Seguridad: respaldo con tipos equivocados no rompe el estado', () => {
    const e = migrar({ nombre: 5, config: 'x', cuentas: 'x', movimientos: [{ id: 'a', tipo: 'gasto', monto: '"><b>', fecha: '<x>' }, { id: 'b', tipo: 'gasto', monto: '25', fecha: '2026-12-01', categoria: 'comida' }], recurrentes: {}, ultimoRespaldo: 12, presupuesto: [] });
    igual(e.movimientos.length, 1); igual(e.movimientos[0].monto, 25); verdad(Array.isArray(e.recurrentes)); verdad(Array.isArray(e.cuentas) && e.cuentas.length > 0);
    igual(e.config.periodicidad, 'quincenal'); igual(e.ultimoRespaldo, null); igual(typeof e.nombre, 'string'); verdad(!Array.isArray(e.presupuesto));
  });
  await prueba('Seguridad: límite de recurrentes evita congelar el arranque', () => {
    const recurrentes = Array.from({ length: 5000 }, (_, i) => ({ id: 'r' + i, nombre: 'x', monto: 1, frecuencia: 'semanal', proxima: '1900-01-01' }));
    const e = normalizarEstado({ recurrentes }, estadoInicial('X')); igual(e.recurrentes.length, 500);
  });
  await prueba('Seguridad: fecha() solo pinta fechas ISO', () => { igual(fecha('<img>x'), ''); igual(fecha('2026-12-24'), '24/12/2026'); igual(fecha(5), ''); });
  await prueba('Seguridad: CSV exportado sin saltos de línea que inyecten filas', () => {
    const t = movimientosACSV([{ fecha: '2026-12-01', tipo: 'gasto', categoria: 'otros', nota: 'Tacos\r=1+1\n@x', monto: 5 }]);
    igual(t.split('\r\n').length, 2); verdad(!/\r=1/.test(t));
  });
  await prueba('Seguridad: .ics sin retornos de carro que agreguen propiedades', () => {
    const t = generarICS([{ uid: 'x', fecha: '2027-01-05', titulo: 'Renta\rATTACH:https://x.example', frecuencia: 'mensual' }]);
    verdad(!/\r\nATTACH/.test(t)); verdad(t.includes('Renta\\nATTACH'));
  });
  await prueba('Seguridad: archivo cifrado con iteraciones fuera de rango se rechaza', async () => {
    const p = await cifrar({ a: 1 }, 'clave-larga'); p.kdf.iter = 4e9;
    let msg = ''; try { await descifrar(p, 'clave-larga'); } catch (e) { msg = e.message; } verdad(/no es válido/.test(msg));
  });
  await prueba('Gastos compartidos: todas las sumas usan solo tu parte', () => {
    const m = { tipo: 'gasto', monto: 300, miParte: 100, compartido: { pagoPor: 'Yo', entre: ['Yo', 'Ana', 'Luis'] }, fecha: '2026-10-05', categoria: 'comida' };
    igual(montoPropio(m), 100); igual(gastoMensualPromedio([m], '2026-12-24'), 100);
  });

  grupo = 'Cuentas v1.8';
  await prueba('Rendimiento: 10 % anual sobre 100 mil con tope y retención', () => {
    const r = rendimientoEstimado(100000, 10, { retencionAnual: 0.9 });
    cerca(r.mensual, 833.33); cerca(r.anual, 10471.31); cerca(r.netoAnual, 9571.31);
    cerca(rendimientoEstimado(100000, 10, { tope: 25000 }).mensual, 208.33);
  });
  await prueba('Rendimiento automático: un ingreso estimado por mes cerrado, sin duplicar', () => {
    const e = estadoInicial('X');
    e.cuentas.push({ id: 'a', nombre: 'Cajita', tipo: 'ahorro', saldoInicial: 12000, rendimiento: 12, interesAuto: true, ultimoInteres: '2026-09' });
    igual(aplicarRendimientos(e, '2026-12-25'), 2); igual(aplicarRendimientos(e, '2026-12-28'), 0);
    cerca(e.movimientos[0].monto, 120); verdad(e.movimientos.every((m) => m.estimado && m.tipo === 'ingreso'));
    verdad(esDeuda({ tipo: 'credito' }) && !esDeuda({ tipo: 'ahorro' }));
  });
  await prueba('Compra a meses ya iniciada (4 de 12): avanza con cada corte y termina', () => {
    const c = { monto: 12000, meses: 12, pagadas: 4, mesInicio: '2027-01' };
    igual(estadoCompraMeses(c, '2026-12').restantes, 8); igual(estadoCompraMeses(c, '2027-01').cobradas, 5);
    igual(estadoCompraMeses(c, '2027-08').terminada, true); cerca(estadoCompraMeses(c, '2026-12').pendienteDespues, 8000);
  });
  await prueba('Tarjeta: el pago para no generar intereses descuenta las mensualidades futuras', () => {
    const c = { id: 't', tipo: 'credito', saldoInicial: -23000, diaCorte: 5, diaLimite: 25, comprasMeses: [{ monto: 12000, meses: 12, pagadas: 4, mesInicio: '2027-01', incluida: true }, { monto: 6000, meses: 6, pagadas: 0, mesInicio: '2027-01', incluida: true }] };
    const i = infoTarjeta(c, [], '2026-12-20'); cerca(i.diferido, 14000);
    const nueva = { ...c, comprasMeses: [{ monto: 6000, meses: 6, pagadas: 0, mesInicio: '2027-01', incluida: false, fecha: '2026-12-10' }] };
  });
  await prueba('Plan automático: los tres modos dejan la deuda exactamente en cero', () => {
    const obl = mensualidadesFuturas([{ monto: 12000, meses: 12, pagadas: 4, mesInicio: '2027-01' }, { monto: 6000, meses: 6, mesInicio: '2027-01' }], '2026-12');
    igual(obl.length, 9); cerca(obl[1], 2000); cerca(obl[8], 1000);
    for (const [modo, extra] of [['iguales', { meses: 6 }], ['mensualidades', { meses: 6 }], ['intereses', { montoMensual: 3000 }]]) {
      const p = planAutomatico({ revolvente: 5000, tasa: 60, obligatorias: obl, modo, ...extra });
      const s = simularTarjeta(5000, 60, obl, p.pagos); cerca(s.falta, 0, 0.01, modo); cerca(s.sobra, 0, 0.01, modo);
    }
    verdad(planAutomatico({ revolvente: 5000, tasa: 60, obligatorias: [0], modo: 'intereses', montoMensual: 100 }).error);
    cerca(simularTarjeta(5000, 60, [0], [5000]).intereses, 0);
  });
  await prueba('Plan manual: la suma debe cuadrar con la deuda (avisa cuánto falta o sobra)', () => {
    const ok = revisarPlanManual({ revolvente: 5000, pagos: [2000, 2000, 1000] }); verdad(ok.ok); cerca(ok.suma, 5000);
    const falta = revisarPlanManual({ revolvente: 5000, pagos: [2000, 2000] }); verdad(!falta.ok); cerca(falta.falta, 1000);
    const sobra = revisarPlanManual({ revolvente: 5000, pagos: [3000, 3000] }); verdad(!sobra.ok); cerca(sobra.sobra, 1000);
    const conMeses = revisarPlanManual({ revolvente: 0, obligatorias: [0, 1000, 1000], pagos: [0, 500, 1500] }); verdad(conMeses.ok); igual(conMeses.mesesBajos.join(), '2');
    igual(pagoDelPlan({ desde: '2026-12', pagos: [1, 2, 3] }, '2027-02').n, 3); igual(pagoDelPlan({ desde: '2026-12', pagos: [1] }, '2027-02'), null);
  });
  await prueba('Estado de cuenta: lee fechas, pagos y compras a meses sin confundir fechas cortas', () => {
    const r = leerEstadoCuenta('Fecha de corte: 05/12/2026\nFecha límite de pago: 25 de diciembre de 2026\nPago para no generar intereses: $9,000.00\nSaldo deudor total $23,000.00\nMESES SIN INTERESES\nREFRI 12/08/2026 $12,000.00 $8,000.00 $1,000.00 4 de 12\nTELE $6,000.00 $5,000.00 $1,000.00 1/6\nOXXO 03/12 $450.00');
    igual(r.datos.fechaCorte, '2026-12-05'); igual(r.datos.fechaLimite, '2026-12-25'); igual(r.datos.pagoNoIntereses, 9000); igual(r.datos.saldoTotal, 23000);
    igual(r.compras.length, 2); igual(r.compras[0].pagadas, 4); igual(r.compras[0].meses, 12); igual(r.compras[1].mensualidad, 1000);
  });
  await prueba('Seguridad: cuentas importadas con tipo, plan o compras inválidos se corrigen', () => {
    const e = normalizarEstado({ cuentas: [{ id: 'x', tipo: '<script>', rendimiento: 1e9 }, null, { id: 't', tipo: 'credito', plan: { desde: 'x', pagos: [1] }, comprasMeses: [{ monto: -5, meses: 3, mesInicio: '2027-01' }, { monto: 100, meses: 999, pagadas: 5000, mesInicio: '2027-01' }] }] }, estadoInicial('X'));
    igual(e.cuentas.length, 2); igual(e.cuentas[0].tipo, 'efectivo'); igual(e.cuentas[0].rendimiento, 0);
    igual(e.cuentas[1].plan, undefined); igual(e.cuentas[1].comprasMeses.length, 1); igual(e.cuentas[1].comprasMeses[0].meses, 1); igual(e.cuentas[1].comprasMeses[0].pagadas, 0);
  });

  await prueba('Ticket: lee comercio, fecha, total y artículos; ignora subtotal, IVA, efectivo y cambio', () => {
    const r = leerTicket('OXXO TIENDA 12\nRFC: XAXX010101000\nCALLE 100\n24/12/2026 18:32\nCOCA COLA 600ML 18.50\n2 X SABRITAS 38.00\nCAFE 25.0O\nDESCUENTO -5.00\nSUBTOTAL 76.50\nIVA 10.55\nTOTAL $76.50\nEFECTIVO 100.00\nCAMBIO 23.50');
    igual(r.comercio, 'OXXO TIENDA 12'); igual(r.fecha, '2026-12-24'); igual(r.total, 76.5); igual(r.items.length, 3);
    igual(r.items[1].nombre, 'SABRITAS'); cerca(r.items[2].monto, 20); igual(r.diferencia, 0);
    igual(montoFinal('LECHE 1.234,50').valor, 1234.5); igual(montoFinal('sin monto'), null); igual(primeraFecha('100\n24/12/2026'), '2026-12-24');
  });
  await prueba('Ticket: texto hostil no rompe y se limita', () => {
    const r = leerTicket('<img src=x onerror=alert(1)> 10.00\n'.repeat(5000) + 'TOTAL 99.00');
    verdad(r.items.length <= 80); verdad(r.items.every((x) => !/[<>]/.test(x.nombre)));
    igual(leerTicket('').total, null);
  });
  await prueba('Por clasificar: se cuenta en «Otros» del presupuesto hasta que se clasifique', () => {
    igual(categoria('pendiente').nombre, 'Por clasificar'); igual(CATEGORIA_PENDIENTE.grupo, null);
    const g = gastoPorCategoria([{ tipo: 'gasto', monto: 50, categoria: 'pendiente', fecha: '2026-12-10' }, { tipo: 'gasto', monto: 20, categoria: 'comida', fecha: '2026-12-10' }], '2026-12-01', '2026-12-31');
    igual(g.otros, 50); igual(g.pendiente, undefined); igual(totalesPorGrupo(g).necesidades, 20);
  });

  await prueba('Seguridad v1.8: respaldo hostil no inyecta HTML ni rompe vistas', () => {
    const base = estadoInicial('Yo');
    const e = normalizarEstado(sanear({ ...structuredClone(base), presupuesto: { personalizado: true, porcentajes: { necesidades: '<meta http-equiv=refresh>', gustos: 30 }, montos: { comida: '\"><a href=x>', __proto__x: 1, constructor: 5 } },
      cuentas: [{ id: 'c1', nombre: 'T', tipo: 'credito', diaLimite: '\"><b>', ultimoInteres: '0000-00', comprasMeses: [{ nombre: { x: 1 }, monto: 100, meses: 3, mesInicio: '2026-13' }, { nombre: 'Ok', monto: 100, meses: 3, mesInicio: '2026-12' }] }] }), base);
    igual(e.presupuesto.porcentajes.necesidades, 0); igual(e.presupuesto.montos.comida, 0); verdad(!Object.keys(e.presupuesto.montos).includes('constructor'));
    const c = e.cuentas[0]; igual(c.diaLimite, undefined); igual(c.ultimoInteres, undefined);
    igual(c.comprasMeses.length, 1); verdad(typeof c.comprasMeses[0].id === 'string' && c.comprasMeses[0].id.length > 2);
    igual(sanear({ id: '__proto__' }).id, ''); igual(sanear({ categoria: 'constructor' }).categoria, '');
  });
  await prueba('Seguridad v1.8: conceptos como «constructor» no rompen gastos hormiga', () => {
    const ms = [{ tipo: 'gasto', monto: 50, nota: 'Constructor', fecha: '2026-10-05', categoria: 'ocio' }, { tipo: 'gasto', monto: 50, nota: 'Constructor', fecha: '2026-11-05', categoria: 'ocio' }, { tipo: 'gasto', monto: 20, nota: 'toString', fecha: '2026-11-06', categoria: 'ocio' }];
    detectarSuscripciones(ms, [], '2026-11-30'); detectarHormiga(ms, '2026-11-30'); verdad(Object.veces === undefined);
  });
  await prueba('Seguridad v1.8: textos enormes de estado de cuenta se procesan rápido', () => {
    const t0 = Date.now(); leerEstadoCuenta('saldo total ' + '1'.repeat(199000)); leerEstadoCuenta('compra 1 de 12 ' + '1'.repeat(199000)); verdad(Date.now() - t0 < 1000);
  });

  await prueba('PDF: movimientos con columnas por encabezado (cargo, abono, saldo) y fechas sin año', () => {
    const R = (...p) => ({ piezas: p.map(([s, x, x2]) => ({ s, x, x2 })) });
    const ren = [R(['Periodo: 01/11/2026 al 30/11/2026', 40, 300]), R(['Fecha', 40, 67], ['Descripcion', 100, 160], ['Cargos', 370, 400], ['Abonos', 450, 480], ['Saldo', 530, 560]),
      R(['03/11', 40, 67], ['OXXO', 100, 122], ['45.00', 373, 400], ['955.00', 528, 560]),
      R(['05 NOV', 40, 72], ['NOMINA', 100, 140], ['15,000.00', 431, 480], ['15,955.00', 511, 560]),
      R(['Total de cargos', 100, 180], ['45.00', 373, 400])];
    const f = movimientosDePDF(ren);
    igual(f[0].join('|'), 'Fecha|Concepto|Cargo|Abono|Saldo'); igual(f.length, 3);
    igual(f[1].join('|'), '03/11/2026|OXXO|45.00||955.00'); igual(f[2].join('|'), '05/11/2026|NOMINA||15000.00|15955.00');
    igual(fechaInicial('12:30 hola', 2026), null); igual(fechaInicial('31-DIC-26', null).iso, '2026-12-31');
    verdad(textoDeRenglones(ren).includes('Total de cargos'));
  });
  await prueba('PDF: sin tabla de movimientos devuelve vacío y no se cuelga con texto enorme', () => {
    const R = (s) => ({ piezas: [{ s, x: 0, x2: 10 }] });
    igual(movimientosDePDF([R('Hola'), R('Sin montos 01/01/2026')]).length, 0);
    const t0 = Date.now(); movimientosDePDF(Array.from({ length: 6000 }, (_, i) => R('01/01/2026 ' + '9'.repeat(400) + ' 1.00'))); verdad(Date.now() - t0 < 2000);
  });

  await prueba('Facturas: normaliza, filtra por estado/cuenta/mes/categoría y resume', () => {
    igual(normalizarFactura({ estado: 'otro' }), null); igual(normalizarFactura(null), null);
    const f = normalizarFactura({ estado: 'pedida', emisor: '  Farmacia\u0007 X ', folio: 'abc-123<script>', deducible: 'sí' });
    igual(JSON.stringify(f), JSON.stringify({ estado: 'pedida', emisor: 'Farmacia X', folio: 'ABC-123SCRIPT' }));
    const movs = [
      { id: 'a', tipo: 'gasto', monto: 100, fecha: '2026-11-03', cuentaId: 'tdc', categoria: 'salud', factura: { estado: 'pedir', deducible: true } },
      { id: 'b', tipo: 'gasto', monto: 50.5, fecha: '2026-12-01', cuentaId: 'efe', categoria: 'salud', factura: { estado: 'recibida', deducible: true } },
      { id: 'c', tipo: 'gasto', monto: 10, fecha: '2026-12-02', cuentaId: 'tdc', categoria: 'super' },
      { id: 'd', tipo: 'ingreso', monto: 999, fecha: '2026-12-02', cuentaId: 'tdc', categoria: 'sueldo', factura: { estado: 'pedir' } }];
    const l = gastosConFactura(movs);
    igual(l.map((m) => m.id).join(','), 'b,a');
    igual(filtrarFacturas(l, { cuenta: 'tdc' }).length, 1); igual(filtrarFacturas(l, { mes: '2026-12' })[0].id, 'b');
    igual(filtrarFacturas(l, { estado: 'pedir', categoria: 'salud' })[0].id, 'a'); igual(filtrarFacturas(l, { estado: 'pedida' }).length, 0);
    const r = resumenFacturas(l); igual(r.total, 150.5); igual(r.pedir.n, 1); igual(r.recibida.monto, 50.5); igual(r.deducible, 150.5);
    const cuentas = [{ id: 'efe', tipo: 'efectivo' }, { id: 'tdc', tipo: 'credito' }];
    verdad(deducibleEnEfectivo(movs[1], cuentas)); verdad(!deducibleEnEfectivo(movs[0], cuentas));
  });
  await prueba('Facturas: un respaldo con factura inválida o en un ingreso se limpia', () => {
    const e = normalizarEstado({ movimientos: [
      { id: 'x1', tipo: 'gasto', monto: 5, fecha: '2026-12-01', factura: { estado: 'recibida', emisor: 'A'.repeat(500), folio: '=HYPERLINK(1)' } },
      { id: 'x2', tipo: 'gasto', monto: 5, fecha: '2026-12-01', factura: { estado: 'hackeado' } },
      { id: 'x3', tipo: 'ingreso', monto: 5, fecha: '2026-12-01', factura: { estado: 'pedir' } }] }, estadoInicial());
    igual(e.movimientos[0].factura.emisor.length, 80); igual(e.movimientos[0].factura.folio, 'HYPERLINK1');
    verdad(!('factura' in e.movimientos[1])); verdad(!('factura' in e.movimientos[2]));
  });

  // ------------------------------------------------------------------
  grupo = 'Fase 1: correcciones de la auditoría';
  const Rp = (...p) => ({ piezas: p.map(([s, x, x2]) => ({ s, x, x2 })) });
  await prueba('U1: estado del 15/12/2025 al 14/01/2026: «20 dic» es 2025 y «05 ene» es 2026', () => {
    const ren = [Rp(['Periodo del 15/12/2025 al 14/01/2026', 40, 300]), Rp(['Fecha', 40, 67], ['Descripcion', 100, 160], ['Cargos', 370, 400], ['Abonos', 450, 480]),
      Rp(['20 DIC', 40, 72], ['OXXO', 100, 122], ['45.00', 373, 400]),
      Rp(['05 ENE', 40, 72], ['PAGO', 100, 122], ['500.00', 451, 480])];
    igual(fechaMasRecienteDelDocumento(ren), '2026-01-14');
    igual(fechaInicial('20 dic', 2026, '2026-01-14').iso, '2025-12-20');
    igual(fechaInicial('05 ene', 2026, '2026-01-14').iso, '2026-01-05');
    igual(fechaInicial('20/12/2026', 2026, '2026-01-14').iso, '2026-12-20', 'una fecha CON año no se cambia');
    const f = movimientosDePDF(ren);
    igual(f[1][0], '20/12/2025'); igual(f[2][0], '05/01/2026');
  });
  await prueba('U2: periodo dentro de un solo año (marzo) no cambia', () => {
    const ren = [Rp(['Periodo 01/03/2026 al 31/03/2026', 40, 300]), Rp(['Fecha', 40, 67], ['Descripcion', 100, 160], ['Cargos', 370, 400], ['Abonos', 450, 480]),
      Rp(['02 MAR', 40, 72], ['OXXO', 100, 122], ['45.00', 373, 400]), Rp(['30/03', 40, 72], ['CINE', 100, 122], ['90.00', 373, 400])];
    const f = movimientosDePDF(ren);
    igual(f[1][0], '02/03/2026'); igual(f[2][0], '30/03/2026');
    igual(fechaInicial('15 abr', 2026, '2026-03-31').iso, '2026-04-15', '15 días después del tope sigue en el mismo año');
  });
  await prueba('U3: sumar en centavos: 0.1 + 0.2 = 0.3 exacto y 1 000 × $19.99 = $19,990', () => {
    igual(sumar([0.1, 0.2]), 0.3); igual(sumar(Array(1000).fill({ monto: 19.99 })), 19990);
    igual(sumar([{ monto: 10, miParte: 2.5 }], (m) => m.miParte), 2.5); igual(sumar([{ monto: 'x' }, { monto: 1.005 }]), 1.01);
    igual(aCentavos(420.5), 42050); igual(sumar([]), 0);
  });
  await prueba('U7: respaldo de más de 20 MB se rechaza sin leerlo', async () => {
    let leido = false;
    const lector = async () => { leido = true; return '{}'; };
    let fallo = ''; try { await leerRespaldo({ size: MAX_RESPALDO + 1 }, lector); } catch (e) { fallo = e.message; }
    verdad(/20 MB/.test(fallo), 'debía rechazarse'); verdad(!leido, 'no debía leerse');
    igual(await leerRespaldo({ size: 1024 }, lector), '{}'); verdad(leido);
    fallo = ''; try { await leerRespaldo({}, lector); } catch (e) { fallo = e.message; } verdad(fallo, 'sin tamaño se rechaza');
  });
  await prueba('U8: respaldo sin movimientos, JSON truncado o versión 99 se rechaza y los datos no cambian', async () => {
    const antes = obtener();
    const base = (extra) => ({ app: 'mi-sueldo', tipo: 'respaldo', version: 1, activo: 'p', perfiles: [{ id: 'p', nombre: 'Yo', datos: estadoInicial() }], ...extra });
    const sinMovs = base(); delete sinMovs.perfiles[0].datos.movimientos;
    for (const malo of [sinMovs, base({ version: 99 }), base({ version: '1' })]) {
      let fallo = ''; try { await importarTodo(malo); } catch (e) { fallo = e.message; }
      verdad(/respaldo/i.test(fallo), 'debía rechazarse: ' + fallo);
    }
    let fallo = ''; try { interpretarRespaldo(JSON.stringify(base()).slice(0, 80)); } catch (e) { fallo = e.message; } verdad(/incompleto/.test(fallo));
    igual(obtener(), antes, 'el estado actual no debía cambiar');
    verdad(validarRespaldo(base()), 'uno correcto sí pasa');
  });
  await prueba('I1 (simulado): si guardar falla por cuota llena hay aviso fijo; al guardar bien se quita', async () => {
    const orig = { set: db.set, get: db.get, cifrarPendientes: db.cifrarPendientes, metaVerificada: db.metaVerificada, limpiarCopiaVieja: db.limpiarCopiaVieja };
    try {
      db.cifrarPendientes = async () => {}; db.get = async () => null; db.set = async () => {};
      db.metaVerificada = async () => ({ meta: null, alterada: false }); db.limpiarCopiaVieja = async () => {};
      await cargarStore();
      const avisos = []; const quitar = alCambiarGuardado((e) => avisos.push(e ? e.name : null));
      db.set = async () => { const e = new Error('lleno'); e.name = 'QuotaExceededError'; throw e; };
      let fallo = false; try { await guardarYa(); } catch { fallo = true; }
      verdad(fallo); igual(avisos.join(','), 'QuotaExceededError');
      cambiar(() => {}, { silencioso: true }); // guardado programado: no deja una promesa rechazada sin manejar
      await new Promise((r) => setTimeout(r, 200));
      igual(avisos.length, 2, 'el reintento automático también avisa');
      db.set = async () => {};
      await guardarYa(); igual(avisos[avisos.length - 1], null, 'al guardar bien se quita el aviso');
      await guardarYa(); igual(avisos.length, 3, 'sin avisos repetidos cuando todo va bien');
      quitar();
    } finally { Object.assign(db, orig); }
  });

  grupo = 'Tarjetas: plan que se ajusta solo';
  await prueba('Plan manual: al cambiar un mes, solo los siguientes se rellenan para cubrir la deuda', () => {
    const p = rellenarPlan({ revolvente: 12000, tasa: 0, obligatorias: [0], pagos: [3000, 1000, 1000, 1000, 1000], desde: 0 });
    igual(p.join(','), '3000,2250,2250,2250,2250');
    const p2 = rellenarPlan({ revolvente: 12000, tasa: 0, obligatorias: [0], pagos: [3000, 5000, 0, 0, 0], desde: 1 });
    igual(p2.slice(0, 2).join(','), '3000,5000', 'los meses anteriores y el cambiado no se tocan'); igual(sumar(p2), 12000);
    igual(rellenarPlan({ revolvente: 1000, tasa: 0, obligatorias: [0], pagos: [1500, 7, 7], desde: 0 }).join(','), '1500,0,0', 'si ya se cubrió, los siguientes quedan en 0');
    const conMeses = rellenarPlan({ revolvente: 1000, tasa: 0, obligatorias: [0, 500, 500], pagos: [0, 0, 0], desde: 0 });
    verdad(conMeses[1] >= 500 && conMeses[2] >= 500, 'nunca menos que las mensualidades'); igual(sumar(conMeses), 2000);
    const ci = rellenarPlan({ revolvente: 10000, tasa: 60, obligatorias: [0], pagos: [2000, 0, 0, 0, 0, 0], desde: 0 });
    verdad(revisarPlan({ revolvente: 10000, tasa: 60, obligatorias: [0], pagos: ci }).ok, 'con intereses también termina en 0');
  });
  await prueba('Editar una compra a meses: cambia el gasto y solo los meses en que se cobra', () => {
    const st = { cuentas: [{ id: 'tdc', tipo: 'credito', diaCorte: 5, diaLimite: 25, plan: { desde: '2027-01', pagos: [500, 500] } }], movimientos: [] };
    const m = { id: 'g1', tipo: 'gasto', monto: 600, fecha: '2026-12-10', cuentaId: 'tdc', nota: 'Compra a 6 meses: Tele' };
    st.movimientos.push(m); compraEnTarjeta(st, m, 1, 6);
    const t = st.cuentas[0], id = t.comprasMeses[0].id;
    igual(t.plan.pagos.join(','), '600,600,100,100,100,100');
    editarCompraMeses(st, 'tdc', id, { nombre: 'Pantalla', monto: 900, meses: 3, tasa: 0, pagadas: 0 });
    igual(t.plan.pagos.join(','), '800,800,300', 'quita las 6 de 100 y suma 3 de 300'); igual(m.monto, 900); igual(m.nota, 'Compra a 3 meses: Pantalla');
    igual(t.comprasMeses[0].nombre, 'Pantalla'); igual(t.comprasMeses[0].meses, 3);
    const inc = { cuentas: [{ id: 'tdc', tipo: 'credito', plan: { desde: '2027-01', pagos: [500] }, comprasMeses: [{ id: 'c1', nombre: 'A', monto: 1200, meses: 12, tasa: 0, pagadas: 2, mesInicio: '2026-10', incluida: true }] }], movimientos: [] };
    editarCompraMeses(inc, 'tdc', 'c1', { nombre: 'A', monto: 1200, meses: 12, tasa: 0, pagadas: 11 });
    igual(inc.cuentas[0].plan.pagos.join(','), '500', 'sin gasto ligado, el plan no cambia'); verdad(estadoCompraMeses(inc.cuentas[0].comprasMeses[0], '2026-12').terminada, 'ya concluida');
    editarCompraMeses(inc, 'tdc', 'no-existe', { monto: 1 }); igual(inc.cuentas[0].comprasMeses.length, 1);
  });
  await prueba('Caja de ahorro de plazo indefinido: aporta sola cada pago, sin tocar el presupuesto ni lo disponible', () => {
    const e = estadoInicial('Yo'); Object.assign(e.config, { periodicidad: 'quincenal', salario: 10000, fechaAncla: '2026-12-15' });
    e.cuentas.push({ id: 'caja', nombre: 'Caja de ahorro', tipo: 'ahorro', subtipo: 'caja', disponibilidad: 'indefinido', saldoInicial: 5000, aportacion: 500, aportacionEmpresa: 250, descuentoNomina: true });
    igual(aplicarCajasAhorro(e, '2026-12-20'), 0, 'primera vez: solo marca el inicio, no registra hacia atrás');
    igual(e.cuentas[1].ultimaAportacion, '2026-12-15');
    igual(aplicarCajasAhorro(e, '2027-01-16'), 2, 'pagos del 31/12 y 15/01');
    igual(e.movimientos.length, 4); verdad(e.movimientos.every((m) => m.tipo === 'transferencia' && m.cuentaDestinoId === 'caja' && !m.cuentaId));
    igual(saldoCuenta(e.cuentas[1], e.movimientos), 6500); igual(saldoCuenta(e.cuentas[0], e.movimientos), 0, 'descuento de nómina: no sale de efectivo');
    const r = resumenP(e, cfg, '2027-01-16'); igual(r.gastos, 0, 'no cuenta como gasto'); igual(r.extras, 0, 'ni como ingreso');
    igual(aplicarCajasAhorro(e, '2027-01-16'), 0, 'no duplica');
    e.cuentas[1].descuentoNomina = false; e.cuentas[1].cuentaOrigenId = 'efectivo'; e.cuentas[1].aportacionEmpresa = 0;
    aplicarCajasAhorro(e, '2027-01-31'); igual(saldoCuenta(e.cuentas[0], e.movimientos), -500, 'si no es de nómina, sale de la cuenta elegida');
    verdad(noDisponible(e.cuentas[1])); verdad(!noDisponible({ tipo: 'ahorro', disponibilidad: 'plazo' }));
    const g = migrar(JSON.parse(JSON.stringify(paraGuardar(migrar(e)))));
    igual(g.cuentas[1].aportacion, 500); igual(g.cuentas[1].disponibilidad, 'indefinido');
    igual(paraGuardar(e).cuentas[1].aportacionCentavos, 50000);
    const mal = migrar({ ...estadoInicial('Yo'), cuentas: [{ id: 'x', nombre: 'x', tipo: 'ahorro', disponibilidad: '<b>', aportacion: -5, ultimaAportacion: 'ayer' }] });
    const cx = mal.cuentas.find((c) => c.id === 'x'); igual(cx.disponibilidad, 'libre'); igual(cx.aportacion, 0); igual(cx.ultimaAportacion, undefined);
  });
  await prueba('Presupuesto: gastos de todas las cuentas por periodo; sin categoría, «Por clasificar» o desconocida → Otros', () => {
    const movs = [
      { tipo: 'gasto', monto: 100, categoria: 'comida', fecha: '2026-12-03', cuentaId: 'efectivo' },
      { tipo: 'gasto', monto: 50, categoria: 'comida', fecha: '2026-12-04', cuentaId: 'nu' },
      { tipo: 'gasto', monto: 30, fecha: '2026-12-05', cuentaId: 'nu' },
      { tipo: 'gasto', monto: 20, categoria: 'pendiente', fecha: '2026-12-06' },
      { tipo: 'gasto', monto: 10, categoria: 'inventada', fecha: '2026-12-07' },
      { tipo: 'gasto', monto: 5, categoria: 'otros', fecha: '2026-12-08' },
      { tipo: 'gasto', monto: 999, categoria: 'comida', fecha: '2026-11-30' },
      { tipo: 'ingreso', monto: 500, fecha: '2026-12-02' },
      { tipo: 'transferencia', monto: 700, fecha: '2026-12-02' },
    ];
    const r = gastoPorCategoria(movs, '2026-12-01', '2026-12-15');
    igual(r.comida, 150, 'efectivo y tarjeta'); igual(r.otros, 65, '30 + 20 + 10 sin categoría válida + 5 de Otros');
    igual(Object.keys(r).sort().join(), 'comida,otros', 'no quedan categorías fuera del presupuesto');
    igual(sinCategoria(movs, '2026-12-01', '2026-12-15'), 60);
    igual(gastoPorCategoria(movs, '2026-11-16', '2026-11-30').comida, 999, 'cada periodo con sus gastos');
  });
  await prueba('Ingreso variable: cuenta solo lo percibido y el presupuesto usa el promedio de 3 periodos', () => {
    const e = estadoInicial('Yo');
    Object.assign(e.config, { ingreso: 'variable', salario: 8000, tipo: 'neto', periodicidad: 'mensual', diaPagoMensual: 1 });
    e.creado = '2026-01-01';
    let r = resumenP(e, cfg, '2026-12-20');
    igual(r.variable, true); igual(r.ingreso, 0, 'sin ingresos registrados no se supone un sueldo'); igual(r.base, 8000, 'sin historial usa la estimación'); igual(r.promedio, null);
    e.movimientos.push({ tipo: 'ingreso', monto: 6000, fecha: '2026-11-10', categoria: 'otros' }, { tipo: 'ingreso', monto: 12000, fecha: '2026-10-05', categoria: 'otros' },
      { tipo: 'ingreso', monto: 2500, fecha: '2026-12-03', categoria: 'otros' }, { tipo: 'gasto', monto: 1000, fecha: '2026-12-04', categoria: 'comida' });
    r = resumenP(e, cfg, '2026-12-20');
    igual(r.ingreso, 2500); igual(r.percibido, 2500); igual(r.queda, 1500);
    igual(r.promedio.periodos, 2, 'septiembre sin ingresos no cuenta'); igual(r.base, 9000, '(6000 + 12000) / 2');
    e.config.ingreso = 'fijo'; r = resumenP(e, cfg, '2026-12-20');
    igual(r.ingreso, 10500, 'con sueldo fijo se supone el sueldo más lo extra'); igual(r.base, 8000);
  });
  await prueba('PPNGI: solo del estado de cuenta; pendiente si no está; abonos parciales, cubierto y confirmado', () => {
    const hoy = '2026-12-30';
    const c = { id: 'nu', nombre: 'Nu', tipo: 'credito', saldoInicial: -19000, diaCorte: 27, diaLimite: 7 };
    const movs = [];
    let o = obligacionTarjeta(c, movs, hoy);
    verdad(o.pendiente, 'sin estado registrado'); igual(o.ppngi, null); igual(o.falta, null); igual(o.saldoActual, 19000, 'el saldo se muestra aparte');
    igual(o.fechaLimite, '2027-01-07'); verdad(!o.cubierto);
    registrarEstado(c, { corte: '2026-12-27', fechaLimite: '2027-01-07', ppngi: 4250, minimo: 600, minimoMsi: 1350, saldoCorte: 19000 }, hoy);
    o = obligacionTarjeta(c, movs, hoy);
    verdad(!o.pendiente); igual(o.ppngi, 4250, 'PPNGI ≠ saldo al corte ≠ saldo actual'); igual(o.saldoCorte, 19000); igual(o.minimo, 600); igual(o.minimoMsi, 1350);
    movs.push({ id: 'p1', tipo: 'transferencia', monto: 1000, fecha: '2026-12-29', cuentaId: 'deb', cuentaDestinoId: 'nu', obligacion: '2026-12-27', confirmado: true });
    movs.push({ id: 'p2', tipo: 'transferencia', monto: 500, fecha: '2026-12-29', cuentaId: 'deb', cuentaDestinoId: 'nu', obligacion: '2026-11-27' });
    o = obligacionTarjeta(c, movs, hoy);
    igual(o.pagado, 1000, 'un pago ligado a otro corte no cuenta'); igual(o.falta, 3250); igual(o.confirmado, 1000); verdad(!o.cubierto);
    movs.push({ id: 'p3', tipo: 'transferencia', monto: 3250, fecha: '2026-12-30', cuentaId: null, cuentaDestinoId: 'nu' });
    o = obligacionTarjeta(c, movs, hoy);
    verdad(o.cubierto, 'cubierto al completar el importe'); igual(o.falta, 0); igual(o.pagado, 4250); igual(o.confirmado, 1000, 'registrado ≠ confirmado');
    verdad(obligacionTarjeta(c, movs, '2027-01-28').pendiente, 'nuevo corte sin estado registrado: pendiente otra vez');
    // el estado se reemplaza si es del mismo corte, y se descarta si las fechas no cuadran
    registrarEstado(c, { corte: '2026-12-27', fechaLimite: '2027-01-07', ppngi: 4300 }, hoy); igual(c.estados.length, 1); igual(c.estados[0].ppngi, 4300);
    igual(normalizarEstadoTC({ corte: '2027-01-07', fechaLimite: '2026-12-27', ppngi: 1 }), null); igual(normalizarEstadoTC({ corte: '2026-12-27', fechaLimite: '2027-01-07', ppngi: -5 }).ppngi, null);
    // calendario y presupuesto: una sola obligación por tarjeta
    const e = { cuentas: [c, { ...c, id: 'cero', nombre: 'Cero', saldoInicial: 0, estados: [] }], movimientos: movs.slice(0, 2), recurrentes: [{ id: 'r', nombre: 'Pago Nu', categoria: 'deudas', monto: 900, frecuencia: 'mensual', proxima: '2027-01-05' }], deudas: [] };
    const l = compromisosTarjetas(e, hoy, '2026-12-30', '2027-01-14'); igual(l.length, 1, 'la tarjeta en ceros sin estado no aparece'); igual(l[0].falta, 3300);
    const pp = proximosPagos(e, hoy, 30); igual(pp.filter((x) => x.tipo === 'tarjeta').length, 1); igual(pp.find((x) => x.tipo === 'tarjeta').monto, 3300);
    verdad(!pp.some((x) => x.tipo === 'recurrente'), 'el recurrente «Pago Nu» no se duplica');
    // centavos ida y vuelta
    const g = estadoACentavos({ version: 1, cuentas: [c], movimientos: [] }); igual(g.cuentas[0].estados[0].ppngiCentavos, 430000);
    igual(estadoAPesos(g).cuentas[0].estados[0].ppngi, 4300); igual(estadoAPesos(g).cuentas[0].estados[0].minimo, null);
    const ec = leerEstadoCuenta('Fecha de corte: 27/12/2026\nFecha límite de pago: 07/01/2027\nPago para no generar intereses: $4,250.00\nPago mínimo: $600.00\nPago mínimo más compras a meses: $1,350.00\nSaldo al corte: $19,000.00').datos;
    igual(ec.pagoNoIntereses, 4250); igual(ec.pagoMinimo, 600, 'el mínimo no se confunde con mínimo + meses'); igual(ec.pagoMinimoMsi, 1350); igual(ec.saldoCorte, 19000);
    const n2 = normalizarEstado(sanear(structuredClone(estadoAPesos(estadoACentavos({ ...estadoInicial('X'), cuentas: [c] })))), estadoInicial('X'));
    igual(n2.cuentas[0].estados[0].fechaLimite, '2027-01-07', 'el estado sobrevive al guardar y leer'); igual(n2.cuentas[0].estados[0].ppngi, 4300);
    // el pago de tarjeta no es gasto
    igual(gastoPorCategoria(movs, '2026-12-01', '2026-12-31').otros, undefined);
  });
  await prueba('Plan de Nu: compra a meses ya incluida (750, faltan 5) y compra nueva de 50 → ese mes paga 800 de compras', () => {
    const hoy = '2026-12-25';
    const st = { config: {}, movimientos: [], cuentas: [{ id: 'nu', nombre: 'Nu', tipo: 'credito', saldoInicial: -19000, diaCorte: 27, diaLimite: 7,
      plan: { desde: '2027-01', pagos: [3200, 3200, 3200, 3200, 3200, 3000], modo: 'iguales', tasa: 0 } }] };
    const t0 = st.cuentas[0];
    const r1 = agregarCompraEnPlan(st, 'nu', { tipo: 'incluida', nombre: 'Celular', mensualidad: 750, restantes: 5 }, hoy);
    igual(r1.mes, '2027-01', 'las que faltan empiezan en el corte del 27 de diciembre y se pagan el 7 de enero');
    igual(t0.comprasMeses.length, 1); igual(t0.comprasMeses[0].monto, 3750); igual(sumar(t0.plan.pagos), 19000, 'ya incluida: la deuda no cambia');
    igual(t0.plan.modo, 'manual');
    const r2 = agregarCompraEnPlan(st, 'nu', { tipo: 'contado', nombre: 'Súper', monto: 50, fecha: '2026-12-20' }, hoy);
    igual(r2.mes, '2027-01', 'antes del corte del 27: se paga el 7 de enero');
    igual(agregarCompraEnPlan({ ...st, cuentas: [structuredClone(t0)], movimientos: [] }, 'nu', { tipo: 'contado', nombre: 'Otra', monto: 10, fecha: '2026-12-28' }, hoy).mes, '2027-02', 'después del corte: febrero'); igual(st.movimientos.length, 1); verdad(st.movimientos[0].sumadoAlPlan);
    igual(t0.plan.pagos[0], 3250, 'se suma al mes en que se paga'); igual(t0.plan.pagos[1], 3200, 'los otros meses no cambian');
    const d = desgloseDelPlan(t0, st.movimientos);
    igual(d['2027-01'].totalMeses, 750); igual(d['2027-01'].totalCompras, 50); igual(d['2027-01'].totalMeses + d['2027-01'].totalCompras, 800, 'enero: 750 de meses + 50 de compras = 800');
    igual(Object.keys(d).filter((m) => d[m].totalMeses === 750).length, 5, 'cinco meses con la mensualidad');
    verdad(!d['2027-06'], 'termina en mayo');
    agregarCompraEnPlan(st, 'nu', { tipo: 'meses', nombre: 'Tenis', monto: 1200, fecha: '2026-12-20', meses: 3 }, hoy);
    const d2 = desgloseDelPlan(t0, st.movimientos);
    igual(d2['2027-01'].totalMeses, 1150, 'la nueva a meses suma su mensualidad'); igual(d2['2027-01'].totalCompras, 50, 'y no se cuenta dos veces como compra');
    igual(agregarCompraEnPlan(st, 'nu', { tipo: 'incluida', nombre: 'x', mensualidad: 0, restantes: 5 }, hoy), null);
    igual(agregarCompraEnPlan({ cuentas: [{ id: 'z', tipo: 'credito' }], movimientos: [] }, 'z', { tipo: 'contado', monto: 5, fecha: hoy }, hoy), null, 'sin plan no hace nada');
  });
  await prueba('Plan: el pago del 7 de enero (corte 27, límite 7) se muestra como el periodo de diciembre', () => {
    const mp = { diaCorte: 27, diaLimite: 7 };
    igual(mesDelPeriodo(mp, '2027-01'), '2026-12'); igual(mesDelPeriodo(mp, '2026-03'), '2026-02');
    igual(mesDelPeriodo({ diaCorte: 5, diaLimite: 25 }, '2027-01'), '2027-01', 'corte y límite en el mismo mes: no cambia');
    const i = infoTarjeta({ id: 't', tipo: 'credito', saldoInicial: -1000, ...mp }, [], '2026-12-25');
    const primerPago = (i.fechaLimite >= '2026-12-25' ? i.fechaLimite : sumarMesesF(i.fechaLimite, 1)).slice(0, 7); // misma regla que el diálogo del plan
    igual(primerPago, '2027-01'); igual(mesDelPeriodo(mp, primerPago), '2026-12', 'el 25 de diciembre, el primer mes del plan es diciembre');
  });
  await prueba('Compra nueva a 3 MSI suma la mensualidad solo a los meses en que se cobra', () => {
    const t = { id: 'tdc', tipo: 'credito', diaCorte: 5, diaLimite: 25 };
    igual(corteDeCompra(t, '2026-12-10').mesPago, '2027-01'); igual(corteDeCompra(t, '2026-12-05').mesPago, '2026-12');
    igual(corteDeCompra({ diaCorte: 25, diaLimite: 15 }, '2026-12-26').mesPago, '2027-02');
    const plan = { desde: '2026-12', pagos: [1000, 1000, 1000], total: 3000 };
    const p = sumarCompraAlPlan(plan, t, { monto: 1000, meses: 3, fecha: '2026-12-10' });
    igual(p.pagos.join(','), '1000,1333.33,1333.33,333.34', 'diciembre no cambia; se alarga un mes'); igual(p.total, 4000);
    igual(plan.pagos.join(','), '1000,1000,1000', 'no modifica el plan original');
    igual(sumarCompraAlPlan(p, t, { monto: 1000, meses: 3, fecha: '2026-12-10' }, -1).pagos.join(','), '1000,1000,1000', 'quitarla lo deja igual');
    igual(sumarCompraAlPlan(plan, t, { monto: 250.5, meses: 1, fecha: '2027-01-02' }).pagos.join(','), '1000,1250.5,1000', 'de contado: todo en su mes');
  });
  await prueba('Gasto con tarjeta a MSI: se agrega a la tarjeta y al plan; borrarlo lo deshace', () => {
    const st = { cuentas: [{ id: 'tdc', tipo: 'credito', diaCorte: 5, diaLimite: 25, plan: { desde: '2027-01', pagos: [500, 500] } }, { id: 'efe', tipo: 'efectivo' }], movimientos: [] };
    const m = { id: 'g1', tipo: 'gasto', monto: 600, fecha: '2026-12-10', cuentaId: 'tdc', nota: 'Tele' };
    st.movimientos.push(m); compraEnTarjeta(st, m, 1, 6);
    const t = st.cuentas[0];
    igual(t.comprasMeses.length, 1); igual(t.comprasMeses[0].mesInicio, '2027-01'); igual(t.comprasMeses[0].movimientoId, 'g1'); verdad(m.sumadoAlPlan);
    igual(t.plan.pagos.join(','), '600,600,100,100,100,100'); igual(mesesDeCompra(st, m), 6);
    compraEnTarjeta(st, m, -1);
    igual(t.comprasMeses.length, 0); igual(t.plan.pagos.join(','), '500,500'); verdad(!m.sumadoAlPlan);
    const e = { id: 'g2', tipo: 'gasto', monto: 50, fecha: '2026-12-10', cuentaId: 'efe' }; compraEnTarjeta(st, e, 1, 6);
    igual(t.plan.pagos.join(','), '500,500', 'en efectivo no toca la tarjeta');
    const sinPlan = { cuentas: [{ id: 'tdc', tipo: 'credito' }] }; const m2 = { id: 'g3', tipo: 'gasto', monto: 300, fecha: '2026-12-10', cuentaId: 'tdc' };
    compraEnTarjeta(sinPlan, m2, 1, 3); igual(sinPlan.cuentas[0].comprasMeses.length, 1); verdad(!m2.sumadoAlPlan);
    const n = normalizarEstado({ movimientos: [{ id: 'z', tipo: 'gasto', monto: 1, fecha: '2026-12-01', sumadoAlPlan: 'si' }], cuentas: [{ id: 'tdc', tipo: 'credito', comprasMeses: [{ monto: 10, meses: 3, mesInicio: '2026-12', movimientoId: '<x>' }] }] }, estadoInicial());
    verdad(!('sumadoAlPlan' in n.movimientos[0])); verdad(!('movimientoId' in n.cuentas.find((c) => c.id === 'tdc').comprasMeses[0]));
  });

  // ------------------------------------------------------------------
  grupo = 'Fase 2: llaves por propósito, meta protegida y migración';
  /** Almacén en memoria con transacciones de todo o nada (Node no tiene IndexedDB). fallarTras(n) simula cerrar la pestaña. */
  const almacenMemoria = () => {
    let datos = new Map(); let fallar = null;
    return {
      fallarTras(n) { fallar = n; },
      tx: async (modo, fn) => {
        const copia = new Map(datos); let puts = 0;
        const req = (v) => ({ result: v });
        const st = {
          get: (k) => req(copia.get(k)), getAllKeys: () => req([...copia.keys()]),
          put: (v, k) => { if (fallar !== null && ++puts > fallar) { fallar = null; throw new Error('Pestaña cerrada (simulado)'); } copia.set(k, v); return req(k); },
          delete: (k) => { copia.delete(k); return req(undefined); }, clear: () => { copia.clear(); return req(undefined); },
        };
        const r = fn(st);
        if (modo === 'readwrite') datos = copia;
        return r && 'result' in r ? r.result : undefined;
      },
    };
  };
  const enNavegador = typeof indexedDB !== 'undefined';
  const basesCreadas = [];
  const nuevaBase = () => {
    if (!enNavegador) { const m = almacenMemoria(); usarBase('memoria', m); return m; }
    const n = 'mi-sueldo-pruebas-' + Date.now() + '-' + basesCreadas.length; basesCreadas.push(n); usarBase(n); return null;
  };
  const sub = globalThis.crypto.subtle, te = new TextEncoder();
  /** Datos como los guardaba la v1.10 (esquema 1): llave AES directa y perfiles con cifrado: 1. */
  const armarV1 = async ({ pin = null, danado = false } = {}) => {
    const bytes = globalThis.crypto.getRandomValues(new Uint8Array(32));
    const llave = await sub.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
    const perfil = { nombre: 'Yo', movimientos: [{ id: 'm1', tipo: 'gasto', monto: 123.45, fecha: '2026-12-01' }] };
    const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
    let ct = await sub.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode('perfil:p1') }, llave, te.encode(JSON.stringify(perfil)));
    if (danado) { const b = new Uint8Array(ct); b[0] ^= 1; ct = b.buffer; }
    await db.crudo.poner('perfil:p1', { cifrado: 1, iv, datos: ct });
    await db.crudo.poner('meta', { perfiles: [{ id: 'p1', nombre: 'Yo' }], activo: 'p1', pin: pin ? { v: 2, cifrado: true } : null });
    if (pin) {
      const salt = globalThis.crypto.getRandomValues(new Uint8Array(16)), iv2 = globalThis.crypto.getRandomValues(new Uint8Array(12));
      const base = await sub.importKey('raw', te.encode(pin), 'PBKDF2', false, ['deriveKey']);
      const kp = await sub.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
      await db.crudo.poner('llave-pin', { salt, iv: iv2, iter: 100000, datos: await sub.encrypt({ name: 'AES-GCM', iv: iv2, additionalData: te.encode('mi-sueldo/llave-pin') }, kp, bytes) });
      await db.crudo.poner('modo-llave', 'pin');
    } else { await db.crudo.poner('llave-datos', llave); await db.crudo.poner('modo-llave', 'dispositivo'); }
    db.olvidarLlaves();
    return { llave, perfil, ct };
  };
  const bytesIguales = (a, b) => { const x = new Uint8Array(a), y = new Uint8Array(b); return x.length === y.length && x.every((v, i) => v === y[i]); };

  try {
    await prueba('M3: base nueva usa raíz HKDF no extraíble y llaves derivadas; perfil con cifrado: 2', async () => {
      nuevaBase();
      await db.set('perfil:a', { hola: 'mundo' });
      igual(JSON.stringify(await db.get('perfil:a')), '{"hola":"mundo"}');
      const raiz = await db.crudo.leer('raiz');
      igual(raiz.algorithm.name, 'HKDF'); igual(raiz.extractable, false);
      igual((await db.crudo.leer('perfil:a')).cifrado, 2); igual(await db.crudo.leer('esquema'), VERSION_ESQUEMA);
      igual(await db.copiaPrevia(), null, 'una base nueva no necesita copia');
    });
    await prueba('I4: migración v1 → v2 con copia previa; los datos se leen igual', async () => {
      nuevaBase(); const { perfil } = await armarV1();
      igual(JSON.stringify(await db.get('perfil:p1')), JSON.stringify(perfil));
      igual(await db.crudo.leer('esquema'), 2); igual(await db.crudo.leer('llave-datos'), undefined);
      igual((await db.crudo.leer('perfil:p1')).cifrado, 2); verdad(await db.copiaPrevia(), 'debe quedar copia previa');
      verdad(await db.crudo.leer('meta-cifrada'), 'meta queda también cifrada');
    });
    await prueba('I4: si la migración falla a la mitad, los datos quedan como antes', async () => {
      nuevaBase(); await armarV1({ danado: true });
      let fallo = false; try { await db.get('perfil:p1'); } catch { fallo = true; }
      verdad(fallo); igual(await db.crudo.leer('esquema'), undefined); verdad(await db.crudo.leer('llave-datos'), 'la llave v1 sigue ahí');
      igual((await db.crudo.leer('perfil:p1')).cifrado, 1);
    });
    await prueba('I5: deshacer la migración deja los datos v1 idénticos byte por byte', async () => {
      nuevaBase(); const { llave, perfil, ct } = await armarV1();
      await db.get('perfil:p1'); await db.set('perfil:p1', { ...perfil, nombre: 'Cambio después de migrar' });
      await db.deshacerMigracion();
      const v = await db.crudo.leer('perfil:p1');
      igual(v.cifrado, 1); verdad(bytesIguales(v.datos, ct), 'mismos bytes cifrados');
      const pt = await sub.decrypt({ name: 'AES-GCM', iv: v.iv, additionalData: te.encode('perfil:p1') }, llave, v.datos);
      igual(new TextDecoder().decode(pt), JSON.stringify(perfil));
      igual(await db.crudo.leer('esquema'), undefined); igual(await db.crudo.leer('raiz'), undefined);
    });
    await prueba('Migración con PIN: sin PIN no se lee; con el PIN correcto migra y sigue pidiendo PIN', async () => {
      nuevaBase(); const { perfil } = await armarV1({ pin: '482193' });
      verdad(!(await db.abierta())); verdad(!(await db.abrirConPIN('000000')));
      verdad(await db.abrirConPIN('482193')); igual(JSON.stringify(await db.get('perfil:p1')), JSON.stringify(perfil));
      const env = await db.crudo.leer('llave-pin'); igual(env.v, 2); igual(env.iter, 600000); igual(await db.crudo.leer('raiz'), undefined);
      db.olvidarLlaves(); verdad(!(await db.abierta()), 'tras recargar vuelve a pedir PIN');
      verdad(await db.abrirConPIN('482193')); igual(JSON.stringify(await db.get('perfil:p1')), JSON.stringify(perfil));
    });
    await prueba('I2: poner PIN interrumpido a la mitad: o todo con PIN o todo sin PIN, nunca a medias', async () => {
      const m = nuevaBase();
      await db.set('perfil:a', { n: 1 }); await db.set('perfil:b', { n: 2 }); await db.set('meta', { perfiles: [], pin: null });
      if (m) {
        m.fallarTras(2);
        let fallo = false; try { await db.recifrar('135790', { meta: { perfiles: [], pin: { v: 2 } } }); } catch { fallo = true; }
        verdad(fallo, 'debía interrumpirse'); verdad(!(await db.conPIN()), 'sigue sin PIN');
        db.olvidarLlaves(); igual((await db.get('perfil:b')).n, 2, 'los datos se leen con la llave anterior');
      }
      await db.recifrar('135790', { meta: { perfiles: [], pin: { v: 2 } } });
      verdad(await db.conPIN()); db.olvidarLlaves(); verdad(!(await db.abierta()));
      verdad(await db.abrirConPIN('135790')); igual((await db.get('perfil:a')).n, 1);
    });
    await prueba('I7: si alguien borra la llave a mano, error claro (no se inventa otra)', async () => {
      nuevaBase(); await db.set('perfil:a', { n: 1 });
      await db.del('raiz'); db.olvidarLlaves();
      let msg = ''; try { await db.get('perfil:a'); } catch (e) { msg = e.message; }
      verdad(/No se encontró la llave/.test(msg), msg); igual(await db.crudo.leer('raiz'), undefined, 'no se creó otra raíz');
    });
    await prueba('M2: meta alterada (sin PIN, nombres cambiados) se detecta y se repara con la copia cifrada', async () => {
      nuevaBase();
      const meta = { perfiles: [{ id: 'p', nombre: 'Yo' }], activo: 'p', pin: { v: 2, cifrado: true } };
      await db.set('meta', meta);
      await db.crudo.poner('meta', { ...meta, pin: null, perfiles: [{ id: 'p', nombre: 'Otro' }] });
      const v = await db.metaVerificada();
      verdad(v.alterada); igual(JSON.stringify(v.meta), JSON.stringify(meta)); igual(JSON.stringify(await db.crudo.leer('meta')), JSON.stringify(meta));
      igual((await db.metaVerificada()).alterada, false);
    });
    await prueba('M2: con PIN, cambiar «modo-llave» a mano no quita el PIN', async () => {
      nuevaBase(); await db.set('perfil:a', { n: 1 }); await db.recifrar('246810');
      await db.crudo.poner('modo-llave', 'dispositivo'); db.olvidarLlaves();
      verdad(await db.conPIN()); verdad(!(await db.abierta()));
      verdad(await db.abrirConPIN('246810')); igual(await db.crudo.leer('modo-llave'), 'pin', 'al desbloquear se repara el modo');
    });
    await prueba('Restaurar un respaldo v1 en el esquema 2 conserva el modo y se lee', async () => {
      nuevaBase(); await db.set('perfil:a', { n: 1 });
      await db.reemplazar({ meta: { perfiles: [{ id: 'z', nombre: 'Yo' }], activo: 'z', pin: null }, 'perfil:z': estadoInicial() });
      igual(await db.crudo.leer('perfil:a'), undefined); igual(typeof (await db.get('perfil:z')).version, 'number');
      igual((await db.metaVerificada()).meta.activo, 'z');
    });
    // ------------------------------------------------------------------
    // ------------------------------------------------------------------
    grupo = 'Fase 4: importación revisable (origen y cuadre de saldos)';
    const MAPA = { fecha: 0, concepto: 1, cargo: 2, abono: 3, monto: -1, saldo: 4 };
    await prueba('U4: el signo sale de la columna, no del texto («ABONO SPEI» en cargos es gasto)', () => {
      const r = convertirFilas([['02/12/2026', 'ABONO SPEI A TERCERO', '500.00', '', '1500.00'], ['03/12/2026', 'CARGO DEVUELTO', '', '80.00', '1580.00']], MAPA);
      igual(r[0].tipo, 'gasto'); igual(r[0].monto, 500); igual(r[1].tipo, 'ingreso');
      igual(categorizar(r[0].concepto, r[0].tipo) === 'otros_ingresos', false, 'no se categoriza como ingreso');
      igual(sugerirMapeo(['Fecha', 'Concepto', 'Cargo', 'Abono', 'Saldo']).saldo, 4);
    });
    await prueba('U5: dos compras idénticas el mismo día en el archivo se marcan «posible», no se descartan', () => {
      const r = marcarDuplicados(convertirFilas([['05/12/2026', 'OXXO', '45.00', '', '955.00'], ['05/12/2026', 'OXXO', '45.00', '', '910.00']], MAPA), []);
      igual(r[0].duplicado, null); igual(r[1].duplicado, 'archivo');
      igual(conciliarSaldos(r).fallas, 0, 'el saldo confirma que son dos compras');
    });
    await prueba('U6: un saldo que no cuadra se marca con el esperado (en cualquier orden y en tarjeta)', () => {
      const filas = [['01/12/2026', 'NOMINA', '', '10000.00', '11000.00'], ['02/12/2026', 'RENTA', '6000.00', '', '5000.00'], ['03/12/2026', 'OXXO', '45.00', '', '4900.00'], ['04/12/2026', 'CINE', '100.00', '', '4800.00']];
      const r = conciliarSaldos(convertirFilas(filas, MAPA));
      igual(r.revisadas, 3); igual(r.fallas, 1); igual(r.filas[2].cuadra, false); igual(r.filas[2].esperado, 4955);
      igual(r.filas[3].cuadra, undefined, 'la siguiente cuadra contra el saldo impreso');
      const inv = conciliarSaldos(convertirFilas([...filas].reverse(), MAPA)); igual(inv.fallas, 1, 'más reciente arriba');
      const tdc = conciliarSaldos(convertirFilas([['01/12/2026', 'AMAZON', '300.00', '', '1300.00'], ['02/12/2026', 'PAGO', '', '1000.00', '300.00'], ['03/12/2026', 'UBER', '50.00', '', '350.00']], MAPA));
      igual(tdc.fallas, 0, 'tarjeta: el gasto suma a lo que debes');
      igual(conciliarSaldos(convertirFilas([['01/12/2026', 'X', '5.00', '', '']], MAPA)).revisadas, 0, 'sin saldo no se revisa');
    });
    await prueba('Origen: renglón del archivo, texto original ≤ 200 y página del PDF; se guarda y se sanea', async () => {
      const r = convertirFilas([['05/12/2026', 'OXXO ' + 'x'.repeat(300), '45.00', '', '955.00']], MAPA, { primerRenglon: 3 });
      igual(r[0].origen.renglon, 3); igual(r[0].origen.saldo, 955); verdad(r[0].origen.textoOriginal.length <= 200);
      const R = (pag, ...p) => ({ pagina: pag, piezas: p.map(([s0, x, x2]) => ({ s: s0, x, x2 })) });
      const pdf = movimientosDePDF([R(1, ['Fecha', 40, 67], ['Descripcion', 100, 160], ['Cargos', 370, 400], ['Saldo', 530, 560]), R(1, ['03/11/2026', 40, 67], ['OXXO', 100, 122], ['45.00', 373, 400], ['955.00', 528, 560]), R(2, ['04/11/2026', 40, 67], ['CINE', 100, 122], ['100.00', 373, 400], ['855.00', 528, 560])]);
      igual(pdf.origenes[1].pagina, 2); igual(pdf.origenes[1].renglon, 3); verdad(pdf.origenes[0].texto.includes('OXXO'));
      const c = convertirFilas(pdf.slice(1), sugerirMapeo(pdf[0]), { origenes: pdf.origenes });
      igual(c[1].origen.pagina, 2); igual(conciliarSaldos(c).fallas, 0);
      const e = estadoInicial('Yo'); e.movimientos.push({ id: 'i1', tipo: 'gasto', monto: 45, fecha: '2026-11-03', cuentaId: 'efectivo', categoria: 'comida', importado: 'imp-x',
        origen: { archivo: 'estado.pdf', pagina: 1, renglon: 2, textoOriginal: '<img src=x onerror=alert(1)>' + 'y'.repeat(400), saldo: 955.1, extra: { a: 1 } } });
      const m = migrar(JSON.parse(JSON.stringify(paraGuardar(migrar(e))))).movimientos[0];
      igual(m.origen.saldo, 955.1); igual(m.origen.textoOriginal.length, 200); igual(m.origen.extra, undefined);
      const mal = estadoInicial('Yo'); mal.movimientos.push({ ...e.movimientos[0], origen: 'texto' }); igual(migrar(mal).movimientos[0].origen, undefined);
    });

    // ------------------------------------------------------------------
    grupo = 'Fase 6: contraseña y huella o rostro (WebAuthn PRF)';
    await prueba('Contraseña: reglas (8–128, letra y número) y cifra igual que el PIN', async () => {
      verdad(claveValida('MiPerro3x')); verdad(claveValida('ñandú2026')); verdad(!claveValida('corta1')); verdad(!claveValida('sinnumeros')); verdad(!claveValida('12345678')); verdad(!claveValida('a1'.repeat(65)));
      nuevaBase(); await db.set('perfil:a', { n: 1 }); await db.set('meta', { perfiles: [{ id: 'a', nombre: 'Yo' }], activo: 'a', pin: null });
      await db.recifrar('Frase Larga 2026', { meta: { perfiles: [{ id: 'a', nombre: 'Yo' }], activo: 'a', pin: { v: 2, cifrado: true, tipo: 'clave' } } });
      db.olvidarLlaves(); verdad(!(await db.abierta())); verdad(!(await db.abrirConPIN('frase larga 2026')), 'distingue mayúsculas');
      verdad(await db.abrirConPIN('Frase Larga 2026')); igual((await db.get('perfil:a')).n, 1);
      igual((await db.metaVerificada()).meta.pin.tipo, 'clave');
    });
    await prueba('Huella o rostro: la salida PRF abre la misma raíz; otra salida no; cambiar el PIN la invalida', async () => {
      nuevaBase(); await db.set('perfil:a', { n: 7 }); await db.recifrar('482193', { meta: { perfiles: [], pin: { v: 2, cifrado: true } } });
      const rnd = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));
      const credId = rnd(32), entrada = rnd(32), salida = rnd(32);
      verdad(!(await db.agregarPRF('000000', { credId, entrada, salida })), 'con PIN incorrecto no se registra');
      verdad(!(await db.agregarPRF('482193', { credId, entrada: rnd(8), salida })), 'entrada inválida');
      verdad(await db.agregarPRF('482193', { credId, entrada, salida }));
      const p = await db.datosPRF(); verdad(bytesIguales(p.credId, credId) && bytesIguales(p.entrada, entrada));
      db.olvidarLlaves(); verdad(!(await db.abierta()));
      verdad(!(await db.abrirConPRF(rnd(32))), 'otra huella no abre'); verdad(!(await db.abierta()));
      verdad(await db.abrirConPRF(salida)); igual((await db.get('perfil:a')).n, 7);
      const r = await db.crudo.leer('llave-prf'); const mal = { ...r, datos: (() => { const x = new Uint8Array(r.datos.slice(0)); x[0] ^= 1; return x.buffer; })() };
      await db.crudo.poner('llave-prf', mal); db.olvidarLlaves(); verdad(!(await db.abrirConPRF(salida)), 'registro alterado no abre');
      await db.crudo.poner('llave-prf', r); verdad(await db.abrirConPIN('482193'), 'el PIN sigue sirviendo');
      await db.recifrar('135790', { meta: { perfiles: [], pin: { v: 2, cifrado: true } } });
      igual(await db.datosPRF(), null, 'al cambiar el PIN se borra la huella registrada');
      await db.recifrar('135790', {}); verdad(await db.agregarPRF('135790', { credId, entrada, salida })); await db.quitarPRF(); igual(await db.datosPRF(), null);
    });

    grupo = 'Fase 3: montos guardados en centavos enteros';
    /** Conjunto de prueba ficticio con decimales «difíciles» (0.1, 0.2, 19.99, 1,234.56). */
    const conjunto = () => {
      const e = estadoInicial('Yo'); e.version = 1; e.configurado = true;
      Object.assign(e.config, { salario: 15432.1, otrosIngresosFijos: 250.55, fechaAncla: '2026-12-01' });
      e.cuentas.push({ id: 'tdc', nombre: 'Tarjeta', tipo: 'credito', saldoInicial: -1234.56, limite: 20000, diaCorte: 5, diaLimite: 25,
        comprasMeses: [{ id: 'cm1', nombre: 'Tele', monto: 5999.99, meses: 6, tasa: 0, pagadas: 1, mesInicio: '2026-12', incluida: true }],
        plan: { desde: '2027-01', pagos: [1000.1, 2000.2, 500.05], total: 3500.35 } });
      const ms = [0.1, 0.2, 19.99, 1234.56, 45, 3.33, 3.33, 3.34];
      ms.forEach((m, i) => e.movimientos.push({ id: 'm' + i, tipo: i % 3 ? 'gasto' : 'ingreso', monto: m, fecha: '2026-12-1' + (i % 9), cuentaId: i % 2 ? 'tdc' : 'efectivo', categoria: i % 3 ? 'comida' : 'sueldo', ...(i === 4 ? { compartido: { pagoPor: 'Yo', entre: ['Yo', 'Ana'] }, miParte: 22.5 } : {}) }));
      e.recurrentes.push({ id: 'r1', nombre: 'Renta', monto: 6500.5, categoria: 'vivienda', frecuencia: 'mensual', proxima: '2027-01-01', cuentaId: 'efectivo', tipo: 'gasto' });
      e.metas.push({ id: 'g1', nombre: 'Viaje', monto: 10000.01, ahorrado: 2500.99, creada: '2026-12-01' });
      e.deudas.push({ id: 'd1', nombre: 'Préstamo', saldo: 8000.8, pagoMinimo: 400.4, tasa: 30 });
      e.presupuesto.montos = { comida: 3000.3 };
      return e;
    };
    const totales = (e) => {
      const r = resumenP(e, cfg, '2026-12-20');
      return JSON.stringify([r.gastos, r.extras, r.sueldoRegistrado, ...e.cuentas.map((c) => saldoCuenta(c, e.movimientos)), sumar(e.movimientos), e.cuentas[1].plan.pagos, e.metas[0].ahorrado, e.deudas[0].saldo, e.config.salario, e.presupuesto.montos.comida]);
    };
    await prueba('Conversión: se guarda en centavos enteros y vuelve a pesos sin perder nada', () => {
      const e = migrar(conjunto());
      const g = estadoACentavos(e);
      igual(g.version, 2); igual(g.movimientos[0].montoCentavos, 10); verdad(!('monto' in g.movimientos[0]));
      igual(g.movimientos[4].miParteCentavos, 2250); igual(g.cuentas[1].saldoInicialCentavos, -123456);
      igual(g.cuentas[1].comprasMeses[0].montoCentavos, 599999); igual(g.cuentas[1].plan.pagosCentavos.join(','), '100010,200020,50005');
      igual(g.config.salarioCentavos, 1543210); igual(g.presupuesto.montosCentavos.comida, 300030); igual(g.deudas[0].pagoMinimoCentavos, 40040);
      verdad(JSON.stringify(g).match(/Centavos":-?\d+(?=[,}\]])/g).length > 10);
      const canon = (x) => JSON.stringify(x, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([p], [q]) => (p < q ? -1 : 1))) : v));
      igual(canon(estadoAPesos(g)), canon(e), 'ida y vuelta idéntica (mismos campos y valores)');
      igual(e.movimientos[0].monto, 0.1, 'no cambia el original');
    });
    await prueba('Totales de la versión anterior y la nueva son iguales en el conjunto de prueba', () => {
      const viejo = migrar(conjunto());
      const nuevo = migrar(JSON.parse(JSON.stringify(paraGuardar(migrar(conjunto())))));
      igual(totales(nuevo), totales(viejo));
    });
    await prueba('Migración de un perfil a centavos con copia previa; deshacer lo deja idéntico', async () => {
      nuevaBase();
      const v1 = conjunto();
      await db.set('perfil:p1', v1); await db.set('meta', { perfiles: [{ id: 'p1', nombre: 'Yo' }], activo: 'p1', pin: null });
      const e = await cargarStore();
      igual(totales(e), totales(migrar(conjunto())));
      const guardado = await db.get('perfil:p1');
      igual(guardado.version, 2); igual(guardado.movimientos[3].montoCentavos, 123456);
      const copia = await db.get('perfil:copia-v1:p1');
      igual(JSON.stringify(copia.datos), JSON.stringify(v1), 'copia exacta de lo anterior');
      const r = await exportarTodo(); igual(r.version, 2); igual(r.perfiles[0].datos.movimientos[1].montoCentavos, 20);
      await deshacerCentavos('p1');
      igual(JSON.stringify(await db.get('perfil:p1')), JSON.stringify(v1)); igual(await db.get('perfil:copia-v1:p1'), undefined);
    });
    await prueba('Un respaldo viejo (pesos, versión 1) se convierte al importar; uno nuevo (centavos) también se lee', async () => {
      nuevaBase(); await cargarStore();
      const viejo = { app: 'mi-sueldo', tipo: 'respaldo', version: 1, activo: 'p', perfiles: [{ id: 'p', nombre: 'Yo', datos: conjunto() }] };
      await importarTodo(viejo);
      igual(totales(obtener()), totales(migrar(conjunto())));
      igual((await db.get('perfil:p')).movimientos[2].montoCentavos, 1999);
      const nuevo = await exportarTodo();
      await importarTodo(JSON.parse(JSON.stringify(nuevo)));
      igual(totales(obtener()), totales(migrar(conjunto())));
      igual(obtenerMeta().activo, 'p');
    });
    await prueba('Centavos alterados (texto, decimales o enormes) no entran como montos', () => {
      const g = estadoACentavos(migrar(conjunto()));
      g.movimientos[0].montoCentavos = '999'; g.movimientos[1].montoCentavos = 12.5; g.movimientos[2].montoCentavos = 2 ** 60;
      const e = migrar(g);
      verdad(!e.movimientos.some((m) => ['m0', 'm1', 'm2'].includes(m.id)), 'se descartan'); igual(e.movimientos.length, 5);
    });
  } finally {
    usarBase('mi-sueldo');
    if (enNavegador) for (const n of basesCreadas) indexedDB.deleteDatabase(n);
  }

  return resultados;
}
