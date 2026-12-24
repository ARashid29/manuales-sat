// Ejecuta las pruebas con Node 20+ (opcional): node tests/correr-node.mjs
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const { correr } = await import('./pruebas.js');
const res = await correr((ruta) => readFile(join(raiz, ruta), 'utf8'), (r) => console.log(`${r.ok ? 'OK ' : 'MAL'} [${r.grupo}] ${r.nombre}${r.error ? '\n     ' + r.error : ''}`));
const mal = res.filter((r) => !r.ok).length;
console.log(`\n${res.length - mal}/${res.length} pruebas pasaron.`);
process.exit(mal ? 1 : 0);
