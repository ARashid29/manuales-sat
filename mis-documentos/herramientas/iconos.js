// Genera los íconos PNG de «Mis Documentos» sin dependencias (reutiliza el rasterizador de las guías SAT).
// Uso: node mis-documentos/herramientas/iconos.js
const fs = require('fs');
const path = require('path');
const ic = require('../../manuales-sat/generador/pwa/iconos.js');

// Glifo propio 24×24: hoja trasera (borde en L) y hoja delantera con esquina doblada.
ic.ICONOS.mis_documentos =
  'M5 2H15V4H7V17H5Z' +
  'M9 6H15.5V11.5H21V22H9Z' +
  'M17 6.6L20.4 10H17Z';

const COLOR = '#13344C';
const destino = path.join(__dirname, '..');
for (const [ruta, png] of Object.entries(ic.juego('mis_documentos', COLOR))) {
  fs.writeFileSync(path.join(destino, ruta), png);
  console.log('ok', ruta, png.length, 'bytes');
}
