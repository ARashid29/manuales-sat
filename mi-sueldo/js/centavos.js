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
const obj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const aPesosValor = (v) => (Number.isSafeInteger(v) ? v / 100 : 0); // un valor alterado o con decimales queda en 0

/**
 * Copia de un objeto con sus campos de dinero renombrados y convertidos (monto ↔ montoCentavos). Copia solo este nivel
 * (lo demás se comparte) y no usa delete: es mucho más rápido que clonar todo el perfil en cada guardado.
 */
function renombrar(o, campos, aCent) {
  if (!obj(o)) return o;
  const r = {};
  for (const k in o) {
    if (!Object.prototype.hasOwnProperty.call(o, k)) continue;
    const v = o[k];
    if (aCent && campos.includes(k)) {
      if (v === null || v === undefined || v === '') r[k] = v; // vacío opcional (p. ej. sin tope)
      else r[k + SUFIJO] = aCentavos(v);
    } else if (!aCent && k.endsWith(SUFIJO) && campos.includes(k.slice(0, -SUFIJO.length))) {
      r[k.slice(0, -SUFIJO.length)] = aPesosValor(v);
    } else r[k] = v;
  }
  return r;
}
function convertir(e, aCent) {
  const r = { ...e };
  const fix = (o, campos) => renombrar(o, campos, aCent);
  const lista = (v, f2) => (Array.isArray(v) ? v.map(f2) : v);
  // Arreglos y mapas de montos: pagos del plan ↔ pagosCentavos, montos del presupuesto ↔ montosCentavos
  const arreglo = (o, campo) => {
    if (!obj(o)) return o;
    const [de, a] = aCent ? [campo, campo + SUFIJO] : [campo + SUFIJO, campo];
    if (!(de in o)) return o;
    const { [de]: v, ...resto } = o;
    if (Array.isArray(v)) resto[a] = v.map(aCent ? aCentavos : aPesosValor);
    else if (obj(v)) { const m = {}; for (const [k, x] of Object.entries(v)) m[k] = aCent ? aCentavos(x) : aPesosValor(x); resto[a] = m; }
    return resto;
  };
  for (const [nombre, campos] of Object.entries(EN_LISTAS)) r[nombre] = lista(e[nombre], (x) => fix(x, campos));
  r.movimientos = lista(r.movimientos, (m) => (obj(m) && obj(m.origen) ? { ...m, origen: fix(m.origen, ['saldo']) } : m));
  r.cuentas = lista(r.cuentas, (c) => {
    if (!obj(c)) return c;
    const n = { ...c };
    if (Array.isArray(c.comprasMeses)) n.comprasMeses = c.comprasMeses.map((x) => fix(x, ['monto']));
    if (obj(c.plan)) n.plan = arreglo(fix(c.plan, ['total', 'monto']), 'pagos');
    if (Array.isArray(c.estados)) n.estados = c.estados.map((x) => fix(x, ['ppngi', 'minimo', 'minimoMsi', 'saldoCorte'])); // estados de cuenta (v1.18.0)
    return n;
  });
  if (obj(e.config)) r.config = fix(e.config, ['salario', 'otrosIngresosFijos']);
  if (obj(e.prestaciones)) r.prestaciones = fix(e.prestaciones, ['ptuEstimada']);
  if (obj(e.retos) && obj(e.retos.redondeo)) r.retos = { ...e.retos, redondeo: fix(e.retos.redondeo, ['acumulado']) };
  if (obj(e.presupuesto)) r.presupuesto = arreglo(e.presupuesto, 'montos');
  return r;
}

/** Copia del estado lista para guardar: montos en centavos enteros y version 2. No cambia el original. */
export function estadoACentavos(estado) {
  const e = convertir(estado, true);
  e.version = VERSION_CENTAVOS;
  return e;
}

/** Estado guardado en centavos (version 2) → pesos en memoria. No cambia el original. Los de version 1 se devuelven tal cual. */
export function estadoAPesos(guardado) {
  if (!obj(guardado) || !(guardado.version >= VERSION_CENTAVOS)) return guardado;
  return convertir(guardado, false);
}
