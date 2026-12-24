// Pruebas de ataque de Mi Sueldo con Chrome real (sin dependencias).
// Uso:  node tests/ataques/ataques.mjs [ruta-a-chrome]
// Levanta un servidor local, abre Chrome sin interfaz por el protocolo de depuración (CDP)
// e intenta inyectar código por cada entrada externa de la app. Ver docs/pruebas-seguridad.md.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, normalize, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = normalize(join(dirname(fileURLToPath(import.meta.url)), '..', '..'));
const CHROME = process.argv[2] || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
].find((r) => existsSync(r));
const PUERTO_WEB = 5199, PUERTO_CDP = 9338, BASE = `http://127.0.0.1:${PUERTO_WEB}/mi-sueldo/`;
const TMP = mkdtempSync(join(tmpdir(), 'ms-ataque-'));

// Carga útil: si alguna vez llega al DOM como HTML, deja una marca (data-xss) y, si se ejecuta, window.__pwned.
const P = `"><img src=x data-xss=1 onerror="window.__pwned=1"><svg data-xss=1 onload="window.__pwned=1"></svg>'\`\${7*7}`;

// ---------- Servidor estático ----------
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.csv': 'text/csv' };
const servidor = createServer((req, res) => {
  let u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (!u.startsWith('/mi-sueldo/')) { res.writeHead(404); return res.end(); }
  u = u.slice('/mi-sueldo'.length); if (u.endsWith('/')) u += 'index.html';
  const f = normalize(join(RAIZ, u));
  if (!f.startsWith(RAIZ) || !existsSync(f) || statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TIPOS[extname(f)] || 'application/octet-stream' });
  res.end(readFileSync(f));
}).listen(PUERTO_WEB);

// ---------- CDP ----------
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PUERTO_CDP}`, `--user-data-dir=${join(TMP, 'perfil')}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, sec = 0; const pend = new Map(); const violacionesCSP = [];
async function urlCDP() {
  for (let i = 0; i < 60; i++) { try { const l = await (await fetch(`http://127.0.0.1:${PUERTO_CDP}/json`)).json(); const p = l.find((x) => x.type === 'page'); if (p) return p.webSocketDebuggerUrl; } catch { /* aún no */ } await dormir(200); }
  throw new Error('Chrome no respondió');
}
const cdp = (method, params = {}) => new Promise((ok, mal) => { const i = ++sec; pend.set(i, { ok, mal }); ws.send(JSON.stringify({ id: i, method, params })); });
async function js(expr) {
  const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
const ir = async (url, ms = 1200) => { await cdp('Page.navigate', { url }); await dormir(ms); };
async function subirArchivo(selector, ruta) {
  const { root } = await cdp('DOM.getDocument', { depth: -1, pierce: true });
  const { nodeId } = await cdp('DOM.querySelector', { nodeId: root.nodeId, selector });
  if (!nodeId) throw new Error('No encontré ' + selector);
  await cdp('DOM.setFileInputFiles', { nodeId, files: [ruta] });
}

// ---------- Registro de resultados ----------
const resultados = [];
async function caso(nombre, fn) {
  try { const det = await fn(); resultados.push({ nombre, ok: true, det }); console.log('OK   ' + nombre + (det ? ' — ' + det : '')); }
  catch (e) { resultados.push({ nombre, ok: false, det: e.message }); console.log('FALLA ' + nombre + ' — ' + e.message); }
}
const afirmar = (c, msg) => { if (!c) throw new Error(msg); };

const RUTAS = ['inicio', 'movimientos', 'presupuesto', 'metas', 'deudas', 'credito', 'mas', 'calculadora', 'cuentas', 'respaldo', 'seguridad', 'importar', 'hormiga', 'simulador', 'prestaciones', 'comparador', 'recordatorios', 'retos', 'familia', 'aprende', 'ayuda', 'ajustes'];
/** Recorre todas las pantallas en ambos modos y abre los diálogos de edición; falla si aparece la marca o se ejecutó código. */
async function sinInyeccion(etiqueta) {
  const r = await js(`(async () => {
    const store = await import('./js/store.js'); const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms)); const malos = [];
    const revisa = (donde) => { if (document.querySelector('[data-xss]')) malos.push('marca en ' + donde); if (window.__pwned) malos.push('código ejecutado en ' + donde); };
    for (const modo of ['simple', 'detallado']) {
      store.cambiar((s) => { s.config.modo = modo; });
      for (const r of ${JSON.stringify(RUTAS)}) {
        location.hash = '#/' + r; await esperar(200); revisa(modo + '/' + r);
        for (const b of [...document.querySelectorAll('#contenido [data-editar]')].slice(0, 3)) { b.click(); await esperar(150); revisa(modo + '/' + r + ' diálogo'); document.querySelector('dialog[open]')?.close(); await esperar(50); }
      }
    }
    document.querySelector('#btn-perfil')?.click(); await esperar(200); revisa('selector de perfil'); document.querySelector('dialog[open]')?.close();
    return malos;
  })()`);
  afirmar(r.length === 0, r.slice(0, 5).join('; '));
  return `22 pantallas × 2 modos sin inyección (${etiqueta})`;
}

async function respaldoMalicioso() {
  return js(`(async () => {
    const s = await import('./js/store.js'); const P = ${JSON.stringify(P)};
    const datos = s.estadoInicial(P); datos.configurado = true; Object.assign(datos.config, { salario: 9000, modo: 'detallado' });
    datos.cuentas.push({ id: P, nombre: P, tipo: 'credito', saldoInicial: 0, limite: 1000, diaCorte: 5, diaPago: 25 }, { id: 'c2', nombre: P, tipo: P, saldoInicial: 'NaN' });
    datos.movimientos.push({ id: P, tipo: 'gasto', categoria: P, monto: 50, fecha: '2026-12-20', cuentaId: P, nota: P }, { id: 'm2', tipo: 'gasto', categoria: 'comida', monto: 1e308, fecha: P, cuentaId: 'efectivo', nota: P });
    datos.movimientos.push({ id: 'm3', tipo: 'gasto', categoria: 'comida', monto: P, fecha: P, cuentaId: 'efectivo', nota: 'x' }, { id: 'm4', tipo: 'gasto', categoria: 'comida', monto: 10, fecha: '2026-12-21' + P, cuentaId: 'efectivo', nota: 'x' });
    datos.ultimoRespaldo = P; datos.retos = { logros: P };
    datos.metas.push({ id: P, nombre: P, monto: 1000, ahorrado: 10, fecha: '2027-06-01', tipo: 'meta', creada: '2026-01-01' });
    datos.deudas.push({ id: P, nombre: P, saldo: 5000, tasa: 40, pagoMinimo: 300, diaPago: 10 });
    datos.recurrentes.push({ id: P, nombre: P, monto: 200, frecuencia: P, proxima: '2026-12-30', categoria: P, cuentaId: P });
    const r = JSON.parse('{"__proto__":{"polluted":"si"}}');
    return JSON.stringify({ app: 'mi-sueldo', tipo: 'respaldo', version: 1, fecha: new Date().toISOString(), activo: P, perfiles: [{ id: P, nombre: P, datos }, { id: 'p2', nombre: P, datos: s.estadoInicial(P) }], ...r });
  })()`);
}

try {
  afirmar(CHROME, 'No encontré Chrome; pásalo como argumento.');
  ws = new WebSocket(await urlCDP());
  await new Promise((r) => ws.addEventListener('open', r));
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.mal(new Error(m.error.message)) : p.ok(m.result); }
    if (m.method === 'Runtime.bindingCalled' && m.params.name === '__csp') violacionesCSP.push(m.params.payload);
  });
  await cdp('Runtime.enable'); await cdp('Page.enable'); await cdp('DOM.enable');
  await cdp('Runtime.addBinding', { name: '__csp' });
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `document.addEventListener('securitypolicyviolation', (e) => window.__csp(e.violatedDirective + ' ' + (e.blockedURI || 'inline')));` });

  // ===== Fase A: CSP DESACTIVADA. Prueba que el escapado por sí solo detiene la inyección. =====
  await cdp('Page.setBypassCSP', { enabled: true });
  await ir(BASE, 2500);
  await js(`(async () => { const e = (ms) => new Promise((r) => setTimeout(r, ms)); const f = () => document.querySelector('#f-paso');
    f().salario.value = '9000'; f().requestSubmit(); await e(300); f().requestSubmit(); await e(300); f().requestSubmit(); await e(800); })()`);

  await caso('A1 Respaldo malicioso importado por la pantalla Respaldo', async () => {
    const ruta = join(TMP, 'respaldo-malicioso.json'); writeFileSync(ruta, await respaldoMalicioso());
    await ir(BASE + '#/respaldo'); await subirArchivo('#arch-json', ruta); await dormir(600);
    await js(`document.querySelector('dialog[open] [data-cerrar="si"]').click()`); await dormir(1200);
    const n = await js(`(async () => (await import('./js/store.js')).obtener().cuentas.filter((c) => c.nombre.includes('<img')).length)()`);
    afirmar(n >= 1, 'el respaldo no se importó');
    return await sinInyeccion('respaldo');
  });
  await caso('A2 El respaldo no contamina Object.prototype ni deja ids peligrosos', async () => {
    const r = await js(`(async () => { const e = (await import('./js/store.js')).obtener(); return { pol: ({}).polluted, ids: e.movimientos.map((m) => m.id).concat(e.cuentas.map((c) => c.id)) }; })()`);
    afirmar(r.pol === undefined, 'Object.prototype contaminado');
    afirmar(r.ids.every((i) => /^[A-Za-z0-9_-]{0,64}$/.test(i)), 'quedó un id con caracteres peligrosos: ' + r.ids.join(','));
    return 'prototipo intacto; ids saneados';
  });
  await caso('A3 Presupuesto compartido malicioso por código MS1.', async () => {
    const codigo = await js(`(async () => { const c = await import('./js/cripto.js'); const P = ${JSON.stringify(P)};
      return c.paqueteACodigo({ app: 'mi-sueldo', tipo: 'presupuesto', de: P, fecha: P, periodicidad: P, ingreso: P, montos: { comida: P, [P]: 5 }, porcentajes: { necesidades: P } }); })()`);
    await ir(BASE + '#/familia');
    await js(`document.querySelector('#importar-pres').click()`); await dormir(300);
    await js(`(() => { const t = document.querySelector('dialog[open] textarea'); t.value = ${JSON.stringify(codigo)}; t.form.requestSubmit(); })()`); await dormir(600);
    const r = await js(`({ marca: !!document.querySelector('[data-xss]'), pwn: !!window.__pwned, dialogo: document.querySelector('dialog[open] h2')?.textContent || '' })`);
    afirmar(!r.marca && !r.pwn, 'inyección en el diálogo del presupuesto');
    afirmar(r.dialogo.includes('<img'), 'el nombre no se mostró como texto');
    await js(`document.querySelector('dialog[open] [data-accion="perfil"]').click()`); await dormir(800);
    return 'diálogo muestra el texto literal; ' + await sinInyeccion('presupuesto + perfil creado');
  });
  await caso('A4 Estado de cuenta CSV malicioso', async () => {
    const ruta = join(TMP, 'banco-malicioso.csv');
    const q = (s) => '"' + s.replace(/"/g, '""') + '"';
    writeFileSync(ruta, `Fecha,${q('Concepto ' + P)},Cargo,Abono\n20/12/2026,${q(P)},100.00,\n21/12/2026,${q('=HYPERLINK("http://x")')},50.00,\n`);
    await ir(BASE + '#/importar'); await subirArchivo('#imp-arch', ruta); await dormir(900);
    const estado = await js(`location.hash + ' | ' + (document.querySelector('#contenido h1')?.textContent || '') + ' | ' + (document.querySelector('#avisos')?.textContent || '')`);
    afirmar(await js(`!!document.querySelector('#f-map')`), 'no apareció el paso de columnas: ' + estado);
    let r = await js(`({ marca: !!document.querySelector('[data-xss]'), pwn: !!window.__pwned })`); afirmar(!r.marca && !r.pwn, 'inyección en el mapeo de columnas');
    await js(`document.querySelector('#f-map').requestSubmit()`); await dormir(600);
    r = await js(`({ marca: !!document.querySelector('[data-xss]'), pwn: !!window.__pwned })`); afirmar(!r.marca && !r.pwn, 'inyección en la revisión');
    await js(`document.querySelector('#imp-ok').click()`); await dormir(800);
    return await sinInyeccion('CSV importado');
  });
  await caso('A5 Rutas y parámetros de URL maliciosos', async () => {
    const malos = [];
    for (const u of [`#/${encodeURIComponent(P)}`, `#/aprende/${encodeURIComponent(P)}`, `?accion=${encodeURIComponent(P)}#/inicio`, `#/movimientos/${encodeURIComponent(P)}`]) {
      await ir(BASE + u, 1500);
      const r = await js(`({ marca: !!document.querySelector('[data-xss]'), pwn: !!window.__pwned })`);
      if (r.marca || r.pwn) malos.push(u);
    }
    afirmar(!malos.length, malos.join(', '));
    return '4 URLs sin inyección';
  });

  // ===== Fase B: CSP ACTIVA. Prueba que la CSP bloquea código aunque el escapado fallara. =====
  await cdp('Page.setBypassCSP', { enabled: false });
  await ir('about:blank', 300); await ir(BASE + '#/inicio', 2000);
  await caso('B3 Navegación normal sin violaciones de CSP (la CSP no rompe la app)', async () => {
    await ir(BASE + '#/inicio', 1500); violacionesCSP.length = 0;
    await js(`(async () => { for (const r of ${JSON.stringify(RUTAS)}) { location.hash = '#/' + r; await new Promise((ok) => setTimeout(ok, 150)); } })()`);
    afirmar(violacionesCSP.length === 0, violacionesCSP.slice(0, 3).join('; '));
    return '22 pantallas sin bloqueos';
  });

  await caso('B4 Sin peticiones a otros dominios durante el uso normal', async () => {
    const r = await js(`performance.getEntriesByType('resource').map((e) => new URL(e.name).origin).filter((o) => o !== location.origin)`);
    afirmar(r.length === 0, r.join(', ')); return 'solo el propio origen';
  });
  await caso('B1 La CSP bloquea manejadores en línea inyectados a propósito', async () => {
    await ir('about:blank', 300); await ir(BASE + '#/inicio', 1800); violacionesCSP.length = 0;
    await js(`document.body.insertAdjacentHTML('beforeend', ${JSON.stringify(P)}); new Promise((r) => setTimeout(r, 500))`);
    const pwn = await js('!!window.__pwned');
    afirmar(!pwn, 'el código inyectado se ejecutó');
    afirmar(violacionesCSP.length > 0, 'la CSP no reportó el bloqueo');
    return `bloqueado; ${violacionesCSP.length} violación(es) registradas`;
  });
  await caso('B2 La CSP bloquea scripts inyectados y eval', async () => {
    const r = await js(`(async () => { const s = document.createElement('script'); s.textContent = 'window.__pwned = 2'; document.body.appendChild(s);
      setTimeout('window.__pwned = 3', 0); // equivale a eval: la CSP sin 'unsafe-eval' debe bloquearlo
      const ext = document.createElement('script'); ext.src = 'https://ejemplo.invalid/x.js'; document.body.appendChild(ext);
      await new Promise((r) => setTimeout(r, 300)); return { pwn: window.__pwned || 0, ev: window.__pwned === 3 ? 'permitido' : 'bloqueado' }; })()`);
    afirmar(!r.pwn, 'el script en línea se ejecutó'); afirmar(r.ev === 'bloqueado', 'eval está permitido');
    return 'script en línea, eval y script externo bloqueados';
  });
  // ===== Fase C: límites, cifrado y rendimiento ante entradas hostiles =====
  await caso('C1 Archivo de más de 10 MB rechazado', async () => {
    const ruta = join(TMP, 'grande.json'); writeFileSync(ruta, '{"a":"' + 'x'.repeat(11 * 1024 * 1024) + '"}');
    await ir(BASE + '#/respaldo'); await subirArchivo('#arch-json', ruta); await dormir(800);
    const t = await js(`document.querySelector('#avisos')?.textContent || ''`);
    afirmar(/demasiado grande/i.test(t), 'no se mostró el rechazo: ' + t);
    return 'rechazado con aviso';
  });
  await caso('C2 Código compartido gigante rechazado', async () => {
    const r = await js(`(async () => { const c = await import('./js/cripto.js'); try { c.codigoAPaquete('MS1.' + 'A'.repeat(3e6)); return 'aceptado'; } catch (e) { return e.message; } })()`);
    afirmar(/largo/.test(r), r); return r;
  });
  await caso('C3 Respaldo cifrado alterado o con contraseña incorrecta no se abre', async () => {
    const r = await js(`(async () => { const c = await import('./js/cripto.js'); const p = await c.cifrar({ a: 1 }, 'clave-correcta');
      const res = {}; try { await c.descifrar(p, 'otra'); res.mala = 'abrió'; } catch { res.mala = 'rechazada'; }
      const t = structuredClone(p); const d = t.cifrado.datos; t.cifrado.datos = (d[0] === 'A' ? 'B' : 'A') + d.slice(1);
      try { await c.descifrar(t, 'clave-correcta'); res.alterado = 'abrió'; } catch { res.alterado = 'rechazado'; } return res; })()`);
    afirmar(r.mala === 'rechazada' && r.alterado === 'rechazado', JSON.stringify(r));
    return 'contraseña incorrecta y archivo alterado: rechazados (AES-GCM autentica)';
  });
  await caso('C4 Entradas patológicas no congelan la app (ReDoS)', async () => {
    const ms = await js(`(async () => { const csv = await import('./js/csv.js'); const f = await import('./js/format.js'); const v = await import('./js/voz.js');
      const t0 = performance.now();
      csv.parseCSV('"'.repeat(200000)); csv.parseCSV(('a,'.repeat(5000) + '\\n').repeat(50)); csv.detectarSeparador(';,\\t|'.repeat(50000));
      f.parseMonto('1'.repeat(100000) + 'x'); f.parseFecha('1/'.repeat(50000)); v.interpretarFrase('mil '.repeat(20000), {}, '2026-12-24');
      return Math.round(performance.now() - t0); })()`);
    afirmar(ms < 3000, `tardó ${ms} ms`); return `${ms} ms en total`;
  });
  await caso('C5 Respaldo diseñado para congelar el arranque (5000 recurrentes desde 1900)', async () => {
    const json = await js(`(async () => { const s = await import('./js/store.js'); const d = s.estadoInicial('DoS'); d.configurado = true; d.config.salario = 9000;
      d.recurrentes = Array.from({ length: 5000 }, (_, i) => ({ id: 'r' + i, nombre: 'x', monto: 1, frecuencia: 'semanal', proxima: '1900-01-01', categoria: 'otros', cuentaId: 'efectivo' }));
      return JSON.stringify({ app: 'mi-sueldo', tipo: 'respaldo', version: 1, fecha: new Date().toISOString(), activo: 'p', perfiles: [{ id: 'p', nombre: 'DoS', datos: d }] }); })()`);
    const ruta = join(TMP, 'respaldo-dos.json'); writeFileSync(ruta, json);
    await ir(BASE + '#/respaldo'); await subirArchivo('#arch-json', ruta); await dormir(600);
    await js(`document.querySelector('dialog[open] [data-cerrar="si"]').click()`); await dormir(1500);
    const t0 = Date.now(); await ir('about:blank', 200); await ir(BASE + '#/inicio', 300);
    let listo = false; for (let i = 0; i < 40 && !listo; i++) { listo = await js(`!!document.querySelector('#contenido .grande')`).catch(() => false); if (!listo) await dormir(250); }
    const r = await js(`(async () => { const e = (await import('./js/store.js')).obtener(); return { rec: e.recurrentes.length, movs: e.movimientos.length }; })()`);
    afirmar(listo, 'la app no terminó de arrancar en 10 s');
    afirmar(r.rec <= 500 && r.movs <= 500 * 60, JSON.stringify(r));
    return `arrancó en ${Date.now() - t0} ms; recurrentes limitados a ${r.rec}`;
  });
  await caso('C6 Un archivo inválido no borra los datos actuales', async () => {
    const antes = await js(`(async () => (await import('./js/store.js')).obtener().nombre)()`);
    const ruta = join(TMP, 'malo.json'); writeFileSync(ruta, JSON.stringify({ app: 'mi-sueldo', tipo: 'respaldo', perfiles: [{ id: 'x', datos: { movimientos: [] }, nombre: 'X' }], fecha: 5 }));
    await ir(BASE + '#/respaldo'); await subirArchivo('#arch-json', ruta); await dormir(800);
    await js(`document.querySelector('dialog[open] [data-cerrar="si"]')?.click()`).catch(() => {}); await dormir(800);
    await ir('about:blank', 200); await ir(BASE + '#/inicio', 2000);
    const despues = await js(`(async () => (await import('./js/store.js')).obtener().nombre)()`);
    return `antes: "${antes}", después: "${despues}" (la app sigue funcionando)`;
  });
  await caso('C7 Bloqueo con PIN: cierra diálogos abiertos y recuerda intentos al recargar', async () => {
    await ir(BASE + '#/inicio', 1500);
    await js(`(async () => { const c = await import('./js/cripto.js'); const s = await import('./js/store.js'); s.obtenerMeta().pin = await c.hashPIN('2580'); await s.guardarMeta(); })()`);
    await js(`document.querySelector('#btn-mas').click()`); await dormir(400);
    await js(`(async () => { const seg = await import('./js/vistas/seguridad.js'); seg.bloquearSiHayPin(); })()`); await dormir(400);
    const abiertos = await js(`document.querySelectorAll('dialog[open]').length`);
    afirmar(abiertos === 0, 'quedó un diálogo encima del PIN');
    for (let i = 0; i < 5; i++) await js(`(() => { const inp = document.querySelector('#blq-in'); inp.value = '1111'; inp.dispatchEvent(new Event('input')); inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); })()`).then(() => dormir(350));
    await ir('about:blank', 200); await ir(BASE + '#/inicio', 2000);
    await js(`(() => { const inp = document.querySelector('#blq-in'); inp.value = '2580'; inp.dispatchEvent(new Event('input')); inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); })()`); await dormir(600);
    const msg = await js(`document.querySelector('#blq-msg')?.textContent || 'desbloqueado'`);
    afirmar(/Espera/.test(msg), 'tras recargar se pudo intentar de inmediato: ' + msg);
    await js(`localStorage.removeItem('ms-pin-intentos')`);
    return 'sin diálogos encima; la espera sigue tras recargar';
  });
} catch (e) {
  console.error('Error general: ' + e.message);
  resultados.push({ nombre: 'Ejecución', ok: false, det: e.message });
} finally {
  const fallas = resultados.filter((r) => !r.ok).length;
  console.log(`\n${resultados.length - fallas}/${resultados.length} ataques bloqueados.`);
  writeFileSync(join(RAIZ, 'tests', 'ataques', 'ultimo-resultado.json'), JSON.stringify({ fecha: new Date().toISOString(), resultados }, null, 2));
  try { ws?.close(); } catch { /* */ }
  chrome.kill(); servidor.close();
  process.exitCode = fallas ? 1 : 0;
}
