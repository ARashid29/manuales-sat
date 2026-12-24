# Mis Documentos

App instalable (PWA) para arreglar PDF e imágenes sin subirlos a ningún lado: unir, imágenes a PDF, dividir, organizar páginas, extraer, PDF a imágenes, comprimir, numerar, marca de agua y borrar metadatos.

- Diseño: guía de estilo común de los proyectos; sus colores y medidas están en `css/tokens.css` (no inventar otros).
- `js/app.js` interfaz · `js/trabajador.js` edición con pdf-lib (Web Worker) · `js/vista.js` dibujo con PDF.js · `js/zip.js` ZIP sin compresión.
- Después de cambiar cualquier archivo: `node mis-documentos/herramientas/empaquetar.js` (regenera `sw.js` con la lista y la versión).
- Íconos: `node mis-documentos/herramientas/iconos.js`.
- PDF de prueba (datos ficticios): `herramientas/pruebas/`.
- Seguridad: [SECURITY.md](SECURITY.md).
