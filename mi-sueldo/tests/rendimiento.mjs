// Mide en Node las funciones más pesadas con un perfil ficticio grande (no toca datos reales).
// Uso (desde la carpeta del repo): node mi-sueldo/tests/rendimiento.mjs [movimientos=20000]
import { estadoInicial, migrar, paraGuardar } from '../js/store.js';
import { estadoAPesos } from '../js/centavos.js';
import { resumenPeriodo } from '../js/resumen.js';
import { saldoCuenta, infoTarjeta, proximosPagos } from '../js/finanzas.js';
import { calcularAlertas } from '../js/alertas.js';
import { readFileSync } from 'node:fs';

const N = +process.argv[2] || 20000;
const fiscal = JSON.parse(readFileSync(new URL('../config/2026.json', import.meta.url)));
const e = estadoInicial('Prueba'); e.configurado = true; Object.assign(e.config, { salario: 15000, fechaAncla: '2026-12-15' });
for (let k = 0; k < 8; k++) e.cuentas.push({ id: 'c' + k, nombre: 'Cuenta ' + k, tipo: k < 3 ? 'credito' : 'debito', saldoInicial: 1000, diaCorte: 5, diaLimite: 25 });
const cats = ['comida', 'transporte', 'servicios', 'ocio', 'salud', 'vivienda'];
for (let i = 0; i < N; i++) {
  const d = new Date(2022, 0, 1 + Math.floor(i * 1800 / N));
  e.movimientos.push({ id: 'm' + i, tipo: i % 9 ? 'gasto' : 'ingreso', monto: Math.round(Math.random() * 100000) / 100, fecha: d.toISOString().slice(0, 10), cuentaId: 'c' + (i % 8), categoria: i % 9 ? cats[i % 6] : 'sueldo', nota: 'Movimiento ficticio ' + i });
}
const medir = (nombre, fn, veces = 5) => { fn(); const t = performance.now(); for (let k = 0; k < veces; k++) fn(); const ms = (performance.now() - t) / veces; console.log(`${nombre.padEnd(44)} ${ms.toFixed(1).padStart(8)} ms`); return ms; };
const hoy = '2026-12-25';
console.log(`Perfil ficticio: ${N} movimientos, ${e.cuentas.length} cuentas`);
medir('resumenPeriodo', () => resumenPeriodo(e, fiscal, hoy));
medir('saldoCuenta (todas las cuentas)', () => e.cuentas.forEach((c) => saldoCuenta(c, e.movimientos)));
medir('infoTarjeta (3 tarjetas)', () => e.cuentas.filter((c) => c.tipo === 'credito').forEach((c) => infoTarjeta(c, e.movimientos, hoy)));
medir('proximosPagos', () => proximosPagos(e, hoy));
medir('calcularAlertas', () => calcularAlertas(e, fiscal, hoy));
let g; medir('paraGuardar (a centavos)', () => { g = paraGuardar(e); });
let txt; medir('JSON.stringify del perfil', () => { txt = JSON.stringify(g); });
console.log(`${'Tamaño del perfil guardado'.padEnd(44)} ${(txt.length / 1024 / 1024).toFixed(2).padStart(8)} MB`);
medir('estadoAPesos + migrar (al abrir)', () => migrar(estadoAPesos(JSON.parse(txt))), 3);

// Con --respaldo <archivo.json> guarda el perfil ficticio como respaldo para probar en un teléfono (Más › Respaldo).
const iR = process.argv.indexOf('--respaldo');
if (iR > 0 && process.argv[iR + 1]) {
  const { writeFileSync } = await import('node:fs');
  writeFileSync(process.argv[iR + 1], JSON.stringify({ app: 'mi-sueldo', tipo: 'respaldo', version: 2, fecha: new Date().toISOString(), activo: 'prueba', perfiles: [{ id: 'prueba', nombre: 'Prueba', datos: paraGuardar(e) }] }));
  console.log('Respaldo ficticio guardado en', process.argv[iR + 1]);
}
