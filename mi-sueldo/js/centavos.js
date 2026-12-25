// Esquema de datos 2: los montos se guardan en centavos enteros (IndexedDB y respaldos).
// En memoria la app trabaja en pesos con 2 decimales exactos; la conversión pasa solo aquí, al guardar y al leer.
// Ejemplo: { monto: 420.5 } se guarda como { montoCentavos: 42050 }.
import { aCentavos } from './format.js';

export const VERSION_CENTAVOS = 2;
const SUFIJO = 'Centavos';

// Campos de dinero por colección. Lo que no está aquí (tasas, días, porcentajes) no cambia.
const EN_LISTAS = {
  movimientos: ['monto', 'miParte'],
  recurrentes: ['monto'],
  metas: ['monto', 'ahorrado'],
  deudas: ['saldo', 'pagoMinimo'],
  cuentas: ['saldoInicial', 'limite', 'limiteCredito', 'tope', 'aportacion', 'aportacionEmpresa'],
};
const EN_OBJETOS = [
  [(e) => e.config, ['salario', 'otrosIngresosFijos']],
  [(e) => e.retos?.redondeo, ['acumulado']],
  [(e) => e.prestaciones, ['ptuEstimada']],
];
const obj = (x) => x && typeof x === 'object' && !Array.isArray(x);

function aEnteros(o, campos) {
  if (!obj(o)) return;
  for (const c of campos) {
    if (!(c in o)) continue;
    const v = o[c];
    if (v === null || v === undefined || v === '') continue; // vacío opcional (p. ej. sin tope)
    o[c + SUFIJO] = aCentavos(v);
    delete o[c];
  }
}
function aPesos(o, campos) {
  if (!obj(o)) return;
  for (const c of campos) {
    const k = c + SUFIJO;
    if (!(k in o)) continue;
    const v = o[k];
    // Solo enteros seguros: un valor alterado o con decimales se descarta (queda en 0 y la validación decide).
    o[c] = Number.isSafeInteger(v) ? v / 100 : 0;
    delete o[k];
  }
}
function recorrer(e, f, alArreglo) {
  for (const [lista, campos] of Object.entries(EN_LISTAS)) if (Array.isArray(e[lista])) for (const x of e[lista]) f(x, campos);
  for (const [donde, campos] of EN_OBJETOS) f(donde(e), campos);
  if (Array.isArray(e.movimientos)) for (const m of e.movimientos) if (obj(m)) f(m.origen, ['saldo']);
  if (obj(e.presupuesto)) alArreglo(e.presupuesto, 'montos', true);
  for (const c of Array.isArray(e.cuentas) ? e.cuentas : []) {
    if (!obj(c)) continue;
    if (Array.isArray(c.comprasMeses)) for (const x of c.comprasMeses) f(x, ['monto']);
    if (obj(c.plan)) { f(c.plan, ['total', 'monto']); alArreglo(c.plan, 'pagos', false); }
  }
}

/** Copia del estado lista para guardar: montos en centavos enteros y version 2. No cambia el original. */
export function estadoACentavos(estado) {
  const e = structuredClone(estado);
  recorrer(e, aEnteros, (o, campo, esMapa) => {
    const v = o[campo];
    if (esMapa && obj(v)) { const r = {}; for (const [k, x] of Object.entries(v)) r[k] = aCentavos(x); o[campo + SUFIJO] = r; delete o[campo]; }
    if (!esMapa && Array.isArray(v)) { o[campo + SUFIJO] = v.map(aCentavos); delete o[campo]; }
  });
  e.version = VERSION_CENTAVOS;
  return e;
}

/** Estado guardado en centavos (version 2) → pesos en memoria. Los datos de version 1 se devuelven tal cual. */
export function estadoAPesos(guardado) {
  if (!obj(guardado) || !(guardado.version >= VERSION_CENTAVOS)) return guardado;
  const e = structuredClone(guardado);
  recorrer(e, aPesos, (o, campo, esMapa) => {
    const k = campo + SUFIJO, v = o[k];
    if (!(k in o)) return;
    const p = (x) => (Number.isSafeInteger(x) ? x / 100 : 0);
    if (esMapa && obj(v)) { const r = {}; for (const [id, x] of Object.entries(v)) r[id] = p(x); o[campo] = r; }
    if (!esMapa && Array.isArray(v)) o[campo] = v.map(p);
    delete o[k];
  });
  return e;
}
