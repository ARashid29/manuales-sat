// Ejecuta las pruebas con Node 20+ (opcional): node tests/correr-node.mjs
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const { correr } = await import('./pruebas.js');
const res = await correr((ruta) => readFile(join(raiz, ruta), 'utf8'), (r) => console.log(`${r.ok ? 'OK ' : 'MAL'} [${r.grupo}] ${r.nombre}${r.error ? '\n     ' + r.error : ''}`));
// Lista del service worker: todo archivo de la app debe estar precacheado o la app falla sin conexión.
const sw = await readFile(join(raiz, 'sw.js'), 'utf8');
const enSW = new Set([...sw.matchAll(/'\.\/([^']+)'/g)].map((m) => m[1]));
const enDisco = [...(await readdir(join(raiz, 'js'))).filter((f) => f.endsWith('.js')).map((f) => 'js/' + f),
  ...(await readdir(join(raiz, 'js', 'vistas'))).map((f) => 'js/vistas/' + f), 'css/app.css', 'config/2026.json', 'config/marca.json'];
const faltan = enDisco.filter((f) => !enSW.has(f));
res.push({ grupo: 'Service worker', nombre: 'Todos los archivos de la app están en la lista sin conexión', ok: !faltan.length, error: faltan.length ? 'Faltan: ' + faltan.join(', ') : '' });
console.log(`${faltan.length ? 'MAL' : 'OK '} [Service worker] Todos los archivos de la app están en la lista sin conexión${faltan.length ? '\n     Faltan: ' + faltan.join(', ') : ''}`);
const mal = res.filter((r) => !r.ok).length;
console.log(`\n${res.length - mal}/${res.length} pruebas pasaron.`);
process.exit(mal ? 1 : 0);
