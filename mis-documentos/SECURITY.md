# Seguridad · Mis Documentos

Para reportar una falla, usa **GitHub → pestaña Security → «Report a vulnerability»** de este repositorio (ver el [SECURITY.md](../SECURITY.md) de la raíz). No abras un issue público con los detalles.

## Qué datos maneja
- Los archivos que abres se leen en la memoria del navegador y desaparecen al cerrar la pestaña. No se suben, no se guardan y no se cachean (el service worker solo guarda los archivos de la app).
- Solo se guardan dos preferencias en `localStorage` con prefijo `mdoc-` (modo y apariencia). «Ajustes → Borrar todo» las elimina.
- Sin servidor, cuentas, analítica, anuncios ni peticiones a otros sitios.

## Revisión de seguridad registrada (24/12/2026, versión 1)

| Punto | Estado |
|---|---|
| Inyección (XSS) | La interfaz se arma con `createElement` y `textContent`; no hay `innerHTML`, `eval`, `new Function` ni atributos `on*`. Nombres de archivo y metadatos se pintan como texto. Los nombres de descarga se limpian de caracteres de ruta. |
| Archivos importados | Se valida el tipo por su contenido (firma `%PDF-`, JPEG, PNG, WebP), no por la extensión. Límites: aviso a 100 MB por archivo y 300 MB en total; no se aceptan más de 500 MB. Los PDF con contraseña se rechazan con un mensaje claro. |
| PDF maliciosos | PDF.js corre con `isEvalSupported: false`, sin scripts del PDF (`enableScripting` apagado, sin XFA) y sin WebAssembly (`useWasm: false`, usa los respaldos en JS). Las páginas se dibujan como imagen en un `<canvas>`. pdf-lib corre en un Web Worker aparte. |
| CSP | `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'`. Sin scripts ni estilos en línea, sin CDN. |
| Dependencias | pdf-lib 1.17.1 (MIT) y pdfjs-dist 6.5.438 (Apache-2.0), copiadas en `vendor/` con sus licencias. Descargadas del registro oficial de npm sin ejecutar scripts de instalación; huella sha512 verificada contra el registro; `npm audit`: 0 vulnerabilidades. Huellas SHA-256 abajo. |
| Secretos | Sin tokens, llaves ni datos personales. Los PDF de `herramientas/pruebas/` los genera un script con datos ficticios. |
| Privacidad | Al guardar, pdf-lib no agrega su nombre ni fechas (`updateMetadata: false`). La herramienta de metadatos borra el diccionario Info, el XMP y el ID del archivo. `referrer` desactivado. |
| Service worker | Solo responde peticiones GET del mismo origen dentro de `mis-documentos/`; borra cachés viejas `mis-documentos-*`. |

### Riesgos que quedan (documentados)
- **pdf-lib no recibe actualizaciones desde 2021.** No tiene vulnerabilidades conocidas, y aquí solo procesa archivos que el propio usuario abre en su dispositivo, aislado en un Web Worker. Si aparece una falla, se cambia por su versión mantenida (`@cantoo/pdf-lib`).
- **Compresión media y fuerte:** convierten cada página en imagen. El texto deja de poder seleccionarse; la app lo avisa antes y después.
- **Marca de agua y números** usan la fuente estándar Helvetica: los emojis y símbolos fuera de Latin-1 se omiten.

### Huellas SHA-256 de `vendor/`
```
e58dd9b7973ff56484b2b0d1aea44eada7e213ac524036302e4a8f2fb7260c70  pdf-lib.min.js        (pdf-lib.esm.min.js 1.17.1, sin comentario sourceMappingURL)
3a88402882cfa3e7e72c2c9b5149f52f0f88baf1c5b62aa11a41abdbc2072440  pdf.min.js            (build/pdf.min.mjs 6.5.438, ídem)
1e64c8240e54735ec5913b37acd5134747799cb8c6bb3777c70adbc01232d2aa  pdf.worker.min.js     (build/pdf.worker.min.mjs 6.5.438, ídem)
70150223396487e1ccfef7eac61fc780074ad7fcc9e843b702a8a3bc23107494  wasm/jbig2_nowasm_fallback.js
2855f1590e7fd7abbbf204cd13a5c09d30c92fe2c9313fb72b64aa763fe8b4f3  wasm/openjpeg_nowasm_fallback.js
```
