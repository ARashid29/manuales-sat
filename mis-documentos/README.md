# Mis Documentos

App instalable (PWA) para arreglar PDF e imágenes sin subirlos a ningún lado.

- **Fase 1:** unir, imágenes a PDF, dividir, organizar páginas, extraer, PDF a imágenes, comprimir, numerar, marca de agua y borrar metadatos.
- **Fase 2:** firmar, llenar formularios, escanear con cámara (recorte y enderezado), OCR en español, proteger con contraseña (AES-256), ajustar a un tamaño máximo y factura XML (CFDI) a PDF.
- **Fase 3:** quitar contraseña o restricciones (sabiendo la contraseña), comparar dos versiones de un PDF, tachar datos de forma definitiva (con búsqueda de RFC, CURP, correos, teléfonos y cuentas) y resumen CSV de varias facturas.

- Diseño: guía de estilo común de los proyectos; sus colores y medidas están en `css/tokens.css` (no inventar otros).
- `js/app.js` interfaz · `js/comun.js` utilidades · `js/fase2.js` y `js/fase3.js` herramientas de las fases 2 y 3 · `js/trabajador.js` + `js/ops2.js` + `js/ops3.js` edición con pdf-lib (Web Worker) · `js/vista.js` dibujo con PDF.js · `js/ocr.js` Tesseract · `js/cfdi.js` lectura de CFDI · `js/qr.js` códigos QR · `js/zip.js` ZIP sin compresión.
- `vendor/ocr/` (~5 MB) no se descarga al instalar: el service worker lo guarda la primera vez que se usa el OCR.
- Después de cambiar cualquier archivo: `node mis-documentos/herramientas/empaquetar.js` (regenera `sw.js` con la lista y la versión).
- Íconos: `node mis-documentos/herramientas/iconos.js`.
- Archivos de prueba (datos ficticios, incluida una factura CFDI 4.0 inventada, un formulario y dos versiones de un contrato): `herramientas/pruebas/`.
- Seguridad: [SECURITY.md](SECURITY.md).
