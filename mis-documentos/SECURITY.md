# Seguridad · Mis Documentos

Para reportar una falla, usa **GitHub → pestaña Security → «Report a vulnerability»** de este repositorio (ver el [SECURITY.md](../SECURITY.md) de la raíz). No abras un issue público con los detalles.

## Qué datos maneja
- Los archivos que abres se leen en la memoria del navegador y desaparecen al cerrar la pestaña. No se suben, no se guardan y no se cachean (el service worker solo guarda los archivos de la app).
- Solo se guardan dos preferencias en `localStorage` con prefijo `mdoc-` (modo y apariencia). «Ajustes → Borrar todo» las elimina.
- Sin servidor, cuentas, analítica, anuncios ni peticiones a otros sitios.
- Las contraseñas de «Proteger con contraseña» y «Quitar contraseña» solo viven en memoria mientras se cifra o descifra; el campo se vacía al terminar.
- El OCR guarda su motor y el idioma español (unos 5 MB, archivos de la app, no del usuario) en una caché aparte del service worker la primera vez que se usa. No usa IndexedDB.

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

## Revisión de seguridad registrada (24/12/2026, versión 2: fase 2)

| Punto | Estado |
|---|---|
| Inyección (XSS) | Igual que la versión 1: nombres de campos de formularios, datos del XML de facturas y texto del OCR se pintan con `textContent`. La URL de verificación del SAT solo se escribe dentro del PDF (texto y QR), nunca como enlace en la app. |
| XML de facturas | Se lee con `DOMParser` en modo XML (no ejecuta nada ni descarga entidades). Se rechazan archivos con `<!DOCTYPE` o `<!ENTITY` (evita bombas de entidades), de más de 10 MB o cuya raíz no sea `Comprobante`. Máximo 1 500 conceptos por factura; cada atributo se corta a 3 000 caracteres. |
| Contraseña (cifrado) | AES-256 del estándar PDF 2.0 (manejador estándar V5 R6): llave de archivo al azar de 256 bits con `crypto.getRandomValues`, derivación con el algoritmo 2.B de ISO 32000-2 (SHA-256/384/512 + AES-128) y cifrado AES-256-CBC con vector inicial al azar por cada cadena y flujo, todo con WebCrypto. La contraseña de propietario es al azar y no se guarda. Probado: PDF.js abre el archivo solo con la contraseña correcta y respeta los permisos; el visor de Chrome lo reconoce como protegido. |
| Firma, escaneo, OCR | Las imágenes se validan por su firma (PNG/JPEG), máximo 15 MB para la firma; las fotos se reducen a 3 000 px antes de procesarse. El enderezado corre en el Web Worker. El OCR (Tesseract.js) corre en su propio Web Worker cargado desde `vendor/ocr/` (`workerBlobURL: false`, rutas locales para motor e idioma, sin CDN). |
| Formularios | Máximo 500 campos; no se tocan los de solo lectura; el texto se limita a la longitud máxima del campo. Los formularios XFA se convierten a formulario normal (se avisa). |
| Dependencias nuevas | tesseract.js 7.0.0, tesseract.js-core 6.1.2 y @tesseract.js-data/spa 1.0.0, descargadas del registro oficial de npm con `npm pack` (sin ejecutar scripts de instalación); huella sha512 igual a la del registro; `npm audit` del conjunto completo: 0 vulnerabilidades. Solo se copió el núcleo SIMD-LSTM y el idioma español «best_int». |
| QR | Generador propio (`js/qr.js`), comparado módulo por módulo contra la librería `qrcode` 1.5.4 en 36 casos (todas las máscaras y la automática): idénticos. |

## Revisión de seguridad registrada (25/12/2026, versión 3: fase 3)

| Punto | Estado |
|---|---|
| Quitar contraseña | Descifrador propio del manejador estándar de ISO 32000: RC4 40/128 (R2–R4), AES-128 (AESV2) y AES-256 (R5 y R6, algoritmo 2.B), con contraseña de apertura o de propietario. Solo funciona si se conoce la contraseña; si el PDF solo tiene restricciones (abre sin contraseña), se quitan. No hay fuerza bruta ni adivinanza. MD5 y RC4 se implementaron solo para leer archivos antiguos (no se usan para proteger nada); MD5 se comparó contra `node:crypto` y RC4 contra el vector de prueba conocido. Probado con 5 archivos cifrados de prueba (RC4 40, RC4 128, AES-128, AES-256 y AES-128 solo con restricciones, con flujos de objetos), validados antes con PDF.js como referencia independiente. PDF con certificado digital (Adobe.PubSec) se rechazan con un mensaje claro. |
| Tachar datos | Las hojas con tachados se vuelven imagen con los recuadros en negro (el texto, las imágenes y las anotaciones de esa hoja desaparecen). Las demás hojas se copian a un documento nuevo: sin marcadores, adjuntos, formularios del documento ni metadatos; a cada hoja se le quitan de sus recursos las imágenes que no dibuja, y antes de guardar se borran todos los objetos a los que ya no llega nada (probado: una imagen que solo se veía en la hoja tachada, compartida en los recursos de otra hoja, ya no queda en el archivo). La búsqueda (RFC, CURP, correo, teléfono, cuentas) corre en el navegador y no se guarda. |
| Comparar | Solo lee los dos PDF y crea un informe nuevo; el texto del informe pasa por el mismo filtro de caracteres que el resto de la app. |
| CSV de facturas | Cada celda de texto va entre comillas; las que empiezan con `= + - @`, tabulador o retorno se anteponen con `'` para evitar inyección de fórmulas en Excel. Probado con valores maliciosos. |
| Dependencias | Sin dependencias nuevas en la fase 3. |

### Riesgos que quedan (documentados)
- **Tachar en escaneos:** si el PDF es una foto, la búsqueda no encuentra texto; hay que dibujar los recuadros a mano o hacer OCR antes. La app lo avisa.
- **Tachar texto partido:** la búsqueda revisa cada renglón de texto del PDF; si un dato quedó partido en dos piezas (raro), puede no encontrarse. Por eso se pide revisar las hojas antes de guardar.
- **Quitar contraseña es para documentos propios:** la app lo indica en la herramienta. No permite abrir un PDF sin conocer su contraseña.
- **CSP de los Web Workers:** GitHub Pages no permite encabezados HTTP, así que la CSP de la página (en `<meta>`) no se hereda a los trabajadores. Los trabajadores solo cargan archivos de este mismo sitio; el código de Tesseract trae direcciones de CDN por defecto, pero la app siempre le pasa rutas locales, así que nunca se usan.
- **WebAssembly del OCR:** Tesseract necesita WebAssembly; corre solo dentro de su trabajador, no en la página (la página sigue sin `wasm-unsafe-eval`). Requiere un navegador con SIMD (Chrome 91+, Firefox 89+, Safari 16.4+); en uno más viejo el OCR muestra un error claro.
- **Firma en imagen:** no es una firma electrónica avanzada ni la e.firma del SAT; la app lo dice en la herramienta y en Ayuda.
- **Permisos del PDF (imprimir/copiar):** los respetan casi todos los lectores, pero no son una barrera criptográfica; la contraseña de apertura sí lo es. Se explica en el modo detallado.
- **El OCR puede equivocarse;** el resultado lo avisa.
- **pdf-lib no recibe actualizaciones desde 2021.** No tiene vulnerabilidades conocidas, y aquí solo procesa archivos que el propio usuario abre en su dispositivo, aislado en un Web Worker. Si aparece una falla, se cambia por su versión mantenida (`@cantoo/pdf-lib`).
- **Compresión media y fuerte:** convierten cada página en imagen. El texto deja de poder seleccionarse; la app lo avisa antes y después.
- **Marca de agua y números** usan la fuente estándar Helvetica: los emojis y símbolos fuera de Latin-1 se omiten.

### Huellas SHA-256 de `vendor/`
```
40be52f97b5d4eb7460073dc1f94cd546b27150333c0bf854ed7e7132db6bceb  ocr/spa.traineddata.gz         (@tesseract.js-data/spa 1.0.0, 4.0.0_best_int)
be3504705d7111d1d1f3f7f9dff326c26d334031ede36e31c4d3cf883027e982  ocr/tesseract-core-simd-lstm.js (tesseract.js-core 6.1.2)
187d76742dfc0d8929f0b49a619f145bb6370730776c7bd0d3e20c6b2098808d  ocr/tesseract-core-simd-lstm.wasm
bc422741067054cecf2e299a66b32f90b13591f1bdbd42a72d627d165240e8d4  ocr/tesseract.esm.min.js        (tesseract.js 7.0.0, sin comentario sourceMappingURL)
f113187fae220d9f895d7bd28d2b94d7640261ae91031b0d6005c2773fcb9861  ocr/worker.min.js               (ídem)
e58dd9b7973ff56484b2b0d1aea44eada7e213ac524036302e4a8f2fb7260c70  pdf-lib.min.js        (pdf-lib.esm.min.js 1.17.1, sin comentario sourceMappingURL)
3a88402882cfa3e7e72c2c9b5149f52f0f88baf1c5b62aa11a41abdbc2072440  pdf.min.js            (build/pdf.min.mjs 6.5.438, ídem)
1e64c8240e54735ec5913b37acd5134747799cb8c6bb3777c70adbc01232d2aa  pdf.worker.min.js     (build/pdf.worker.min.mjs 6.5.438, ídem)
70150223396487e1ccfef7eac61fc780074ad7fcc9e843b702a8a3bc23107494  wasm/jbig2_nowasm_fallback.js
2855f1590e7fd7abbbf204cd13a5c09d30c92fe2c9313fb72b64aa763fe8b4f3  wasm/openjpeg_nowasm_fallback.js
```

## Revisión de seguridad registrada (25/12/2026, versión 4: pestañas en el inicio)
- Pestañas accesibles para filtrar herramientas; todo el texto se pinta con `textContent` (sin `innerHTML`). La pestaña elegida se guarda en `localStorage` del propio dispositivo.
- Sin red, sin dependencias nuevas y la CSP no cambió.
