# Seguridad de Mi Sueldo

## Cómo reportar una falla

Si encuentras una vulnerabilidad, **no abras un issue público**. Repórtala en privado desde la pestaña
**Security → Report a vulnerability** de este repositorio (reporte privado de GitHub).

Incluye, si puedes: qué pasos la reproducen, en qué navegador y teléfono, y qué impacto tiene.
Respondemos lo antes posible y publicamos la corrección con una nueva versión de la app.

## Versiones con soporte

Solo la versión publicada en GitHub Pages (la última). El service worker avisa al usuario cuando hay una versión nueva.

## Qué hace la app para proteger tus datos

- **Sin servidor ni cuentas.** Tus datos se guardan solo en tu dispositivo (IndexedDB). La app no envía datos a ningún lado, no tiene analítica ni rastreo y no carga nada de otros dominios.
- **Sin dependencias.** Todo el código es propio (JavaScript sin librerías ni CDN), así que no hay paquetes de terceros con vulnerabilidades.
- **Política de seguridad de contenido (CSP) estricta:** solo se ejecutan scripts del propio sitio, sin scripts en línea, sin `eval`, sin iframes, sin objetos incrustados y sin envío de formularios a otros sitios.
- **Contra XSS:** todo texto que escribe el usuario o que viene de un archivo importado se escapa antes de mostrarse.
- **Importaciones validadas:** los respaldos y presupuestos compartidos se validan contra un esquema (tipos, fechas, ids, longitudes, límites por colección y claves peligrosas como `__proto__`) **antes** de reemplazar tus datos. Límites de tamaño revisados antes de leer: respaldos 20 MB; CSV, Excel y PDF 10 MB; fotos 15 MB. Un respaldo de una versión más nueva de la app se rechaza.
- **Bloqueo con PIN:** cierra cualquier ventana abierta, y la espera tras 5 intentos fallidos sigue aunque se recargue la página; crece hasta 1 hora.
- **Pruebas:** cada defensa se comprueba con pruebas de ataque automáticas antes de publicar. Por seguridad, esas pruebas no se publican.
- **CSV seguro:** al exportar, las celdas que empiezan con `=`, `+`, `-` o `@` se neutralizan para que Excel o Sheets no las ejecuten como fórmula.
- **Cifrado estándar:** los respaldos y presupuestos compartidos se cifran con AES-GCM de 256 bits; la llave se deriva de tu contraseña con PBKDF2-SHA256 (310,000 iteraciones). El PIN se guarda como hash PBKDF2 con sal y se compara en tiempo constante.

## Riesgos conocidos (y por qué)

- **Qué queda visible sin cifrar.** Quien copie la base de datos del navegador o use el equipo desbloqueado puede ver, sin descifrar nada:
  - en IndexedDB, el registro `meta`: los **nombres de los perfiles**, cuál está activo y **si hay PIN**;
  - las claves de los registros (cuántos perfiles hay) y el **tamaño** de cada registro cifrado, que da una idea aproximada de cuántos movimientos tienes;
  - el registro `modo-llave` (si la llave es del dispositivo o está protegida con PIN);
  - en `localStorage`: el **tema** elegido (`ms-tema`) y el **número de intentos de PIN fallidos** con su espera (`ms-pin-intentos`).
  - **No** se ven montos, conceptos, cuentas, metas, deudas ni el modo simple o detallado: todo eso va cifrado dentro de cada perfil. Si un nombre de perfil te parece sensible, usa uno genérico.

- **El PIN bloquea la pantalla, no cifra los datos guardados.** Alguien con acceso al teléfono desbloqueado y conocimientos técnicos podría leer la base de datos del navegador. Protege tu teléfono con bloqueo del sistema. Los respaldos exportados sí van cifrados si pones contraseña.
- **Si olvidas la contraseña de un respaldo cifrado, no se puede recuperar.** Es intencional: nadie más tiene la llave.
- **GitHub Pages no permite encabezados HTTP propios**, por eso la CSP va en una etiqueta `<meta>` y no se puede usar `frame-ancestors` contra que otro sitio muestre la app dentro de un marco. El impacto es bajo: no hay acciones de un solo clic que afecten algo fuera del navegador.
- **Origen compartido.** Si la app se publica en `usuario.github.io/mi-sueldo`, comparte origen con los demás sitios de GitHub Pages de esa cuenta. Un fallo de seguridad en uno de esos sitios podría leer los datos de Mi Sueldo guardados en ese navegador. La app solo usa su propia caché y solo borra sus propias llaves, pero el aislamiento completo requiere un origen propio (dominio o cuenta de GitHub dedicada).
- **Borrar los datos del navegador borra tus datos.** Haz respaldos; la app te recuerda cada 30 días.

## Revisión registrada (25/12/2026, v1.4.0: colores e íconos)
- Solo cambian colores, íconos y textos; no hay código nuevo que lea o envíe datos.
- Íconos: Material Symbols de Google (Apache 2.0) descargados del repositorio oficial y guardados en `icons/simbolos.svg`. Cada SVG se validó contra un patrón que solo admite `<svg>` y `<path d="…">` (sin scripts, enlaces ni estilos). Se sirven desde la misma app; la CSP no cambió.
- Sin dependencias nuevas, sin secretos ni datos personales. Pruebas: 61/61 y 16/16 ataques bloqueados.

## Revisión registrada (25/12/2026, v1.5.0: deslizar menos)
- Resumen fijo: se pinta con `textContent` (sin HTML) a partir de cifras ya calculadas en el dispositivo.
- Explicaciones plegables con `<details>`/`<summary>` nativos y botones flotantes que se esconden al bajar: solo CSS y un detector de desplazamiento pasivo.
- Sin red, sin dependencias nuevas y la CSP no cambió. Pruebas: 61/61 y 16/16 ataques bloqueados.

## Revisión registrada (25/12/2026, v1.6.0: pestañas y avisos)
- Pestañas ARIA y secciones plegables nativas; textos de aviso con `toast` (escapado). Sin red, sin dependencias y la CSP no cambió. Pruebas: 61/61 y 16/16 ataques bloqueados.

## Revisión registrada (25/12/2026, v1.8.0: cuentas con rendimiento, compras a meses, importar estados de cuenta y Excel)

- **Excel (.xlsx) de entrada:** se lee en el dispositivo con un lector propio (sin dependencias). Límite de 30 MB descomprimidos y 2,000 partes para evitar archivos «bomba»; el XML se interpreta con DOMParser (sin ejecutar nada ni resolver entidades externas) y todo se pinta escapado.
- **Texto del estado de cuenta (PDF copiado):** se analiza con expresiones regulares en el dispositivo, máximo 200,000 caracteres; no se guarda el texto, solo lo que el usuario marca.
- **Excel de salida:** los textos (notas, nombres) se escriben siempre como texto, nunca como fórmula, así que un valor como «=CMD|...» no se ejecuta. Verificado abriéndolo en Excel. El archivo no va cifrado: se avisa al descargarlo.
- **Datos nuevos validados al importar respaldos:** tipo de cuenta, rendimiento (0–99.99 %), compras a meses (máx. 100 por tarjeta, plazos 1–120) y plan de pagos (máx. 120 pagos).
- Sin red, sin dependencias nuevas, CSP sin cambios. 74/74 pruebas y 16/16 ataques bloqueados.

## Revisión registrada (25/12/2026, v1.9.0: estados de cuenta en PDF y «¿Qué pasa con mis archivos?»)
- **Lector de PDF:** pdf.js 6.5.438 de Mozilla (Apache-2.0), copiado sin cambios (solo sin `sourceMappingURL`) del paquete oficial, cuyo sha512 coincide con el registro de npm. Sin avisos de seguridad publicados para esa versión (25/12/2026). La falla conocida de ejecutar código desde un PDF (GHSA-wgrm-67xf-hhpq) solo afecta hasta la 4.1.392. Esta versión no usa `eval` ni `new Function`.
- **Cómo se abre:** solo se extrae texto. Sin fuentes del PDF en la página (`disableFontFace`), sin formularios XFA, sin WebAssembly (`useWasm: false`) y sin scripts del PDF (la app no usa el visor). El worker se carga desde la app (`worker-src 'self'`). No hay peticiones externas (comprobado).
- **Límites:** 10 MB, 50 páginas, 20 000 piezas de texto por página y 500 caracteres por pieza. Se comprueba la firma `%PDF-`. Los archivos dañados o escaneados reciben un mensaje claro.
- **Contraseña:** se pide en un campo de tipo contraseña, se usa solo para abrir el PDF y no se guarda ni se registra.
- **Datos extraídos:** pasan por el mismo asistente que el CSV (vista previa con `esc()`, revisión y confirmación). Se probó con conceptos como `<img onerror>` y `=HYPERLINK()`: se muestran como texto y el Excel o CSV exportado no los ejecuta.
- **«¿Qué pasa con mis archivos?»:** explica en lenguaje sencillo que los archivos se leen en el dispositivo, que no se guardan, que la contraseña no se guarda y qué se exporta sin cifrar.
- **Cifrado automático en reposo (v1.9.0; desde v1.11.0 con raíz HKDF, ver abajo):** cada perfil se guarda en IndexedDB cifrado con AES-GCM 256 (IV aleatorio de 12 bytes; la clave del registro va como dato adicional autenticado). La llave la genera WebCrypto al primer uso como **no extraíble** y se guarda en la misma base. Los datos de versiones anteriores se cifran solos al abrir la app. Se cifra primero y se escribe después, en un solo paso, para no perder datos si algo falla. Borrar todo o restaurar un respaldo crea una llave nueva.
  - **Qué protege:** el contenido ya no queda legible en los archivos del navegador ni en herramientas que lean el almacenamiento como texto. Otros sitios (otros orígenes) no pueden abrir la base, por la regla del mismo origen. La llave no se puede exportar desde código.
  - **Sin PIN, qué no protege:** código del mismo origen (`arashid29.github.io`, compartido con las demás apps del repositorio) o una extensión con permiso sobre el sitio podría *usar* la llave del navegador para descifrar, aunque no pueda copiarla.
- **Cifrado con PIN (v1.9.0):** al poner PIN, todos los perfiles se vuelven a cifrar con una llave nueva de 256 bits. Esa llave se guarda envuelta con AES-GCM, usando una llave derivada del PIN con PBKDF2-SHA-256 (600 000 iteraciones, sal aleatoria de 16 bytes y dato adicional fijo). Solo existe en memoria después de escribir el PIN; los bytes temporales se ponen en cero.
  - Ya no se guarda una huella del PIN: se comprueba al desenvolver la llave. Los PIN de versiones anteriores, que sí tenían huella, se migran solos al desbloquear la primera vez.
  - Antes de escribir el PIN, la app no lee ningún perfil.
  - Poner, cambiar o quitar el PIN y restaurar un respaldo se hacen en una sola transacción de IndexedDB: o se aplica todo o no cambia nada. Restaurar conserva la protección con PIN.
  - Siguen el límite de 5 intentos y la espera creciente. «Olvidé mi PIN» solo permite borrar todo y restaurar un respaldo.
  - **Riesgo aceptado y avisado en la app:** un PIN de 4 a 6 dígitos tiene a lo más un millón de combinaciones. Quien copie los archivos del navegador podría probarlas fuera de la app con equipo potente; las 600 000 iteraciones lo hacen lento, no imposible. Por eso se recomiendan 6 dígitos y el bloqueo del teléfono.
- **Bloqueo de sitios externos (revisado):** CSP sin orígenes externos (`connect-src 'self'`, `form-action 'none'`, `frame-src 'none'`, `object-src 'none'`, `base-uri 'none'`). Anti-clickjacking en `tema.js`, porque GitHub Pages no permite `frame-ancestors`. `referrer: no-referrer`. El service worker ignora peticiones de otros orígenes y solo acepta el mensaje «actualizar». La página no escucha `postMessage`. No hay enlaces que abran otra pestaña con acceso a la app.

| Archivo | sha256 |
|---|---|
| vendor/pdfjs/pdf.min.mjs | 3a88402882cfa3e7e72c2c9b5149f52f0f88baf1c5b62aa11a41abdbc2072440 |
| vendor/pdfjs/pdf.worker.min.mjs | 1e64c8240e54735ec5913b37acd5134747799cb8c6bb3777c70adbc01232d2aa |

## Revisión registrada (25/12/2026, v1.8.1: plan para salir de deudas)
- Solo cambia el diseño. Los nombres de las deudas se escapan con `esc()`, las cifras pasan por `mxn()` y el método elegido se valida contra una lista (`avalancha` o `bola`) tanto en la vista como al importar respaldos (sanear.js).
- El recálculo al escribir se hace en el dispositivo; no hay red, dependencias nuevas ni cambios de CSP.

## Revisión registrada (25/12/2026, v1.8.0: foto de ticket y gastos por clasificar)
Revisión estricta con un revisor independiente. Hallazgos y arreglos:
- **Inyección de HTML desde un respaldo manipulado (media).** `diaLimite`, `presupuesto.montos` y `presupuesto.porcentajes` podían llegar como texto y pintarse en un `value`. Ahora se fuerzan a número al importar (sanear.js) y las vistas vuelven a convertirlos a número al pintar.
- **Expresión regular lenta (ReDoS, media).** Un texto pegado de 200 000 dígitos congelaba la app 12 s. Se reescribió la expresión de montos y cada renglón se corta a 1 000 caracteres: ahora tarda 3 ms.
- **Claves como «constructor» (media-baja).** Un gasto con esa nota rompía Gastos hormiga. Los agrupadores usan objetos sin prototipo y los ids `__proto__`, `constructor`, `toString`… se rechazan.
- **Huecos menores (baja).** Meses inválidos (`0000-00`, mes 13) se rechazan; las compras a meses sin id reciben uno y su nombre siempre es texto; el Excel quita caracteres que lo corrompían; el service worker borra versiones viejas del lector; la app no se muestra dentro de marcos de otras páginas (anticlickjacking).
- **Lector de fotos.** Rechaza fotos de más de 15 MB o 60 megapíxeles antes de decodificarlas; «Cancelar» detiene el lector de inmediato; no usa IndexedDB (`cacheMethod: 'none'`).
- **CSP.** Se comprobó que la página no necesita `'wasm-unsafe-eval'` (el WebAssembly corre en el worker), así que no se agregó: `script-src 'self'`.

### Tesseract.js alojado en la app (vendor/tesseract)
Copiados sin cambios (solo se quitaron las líneas `sourceMappingURL`) de los paquetes oficiales, cuyo sha512 coincide con el del registro de npm: tesseract.js 7.0.0 (Apache-2.0), tesseract.js-core 7.0.0 (Apache-2.0), @tesseract.js-data/spa 1.0.0 (`4.0.0_best_int`). No hay `package.json` ni otras dependencias. No hay avisos de seguridad publicados para esas versiones (consulta de avisos de npm, 25/12/2026).

| Archivo | sha256 |
|---|---|
| tesseract.esm.min.js | d14933faf368fec22a7d32dd1b3ee9692f03961968d1e2a16f8087a65bc22873 |
| worker.min.js | f113187fae220d9f895d7bd28d2b94d7640261ae91031b0d6005c2773fcb9861 |
| core/tesseract-core-lstm.wasm.js | eef5f8b2f8e20e150680b20adaec4a60babafee3adbe8a94583c81fee46e8680 |
| core/tesseract-core-simd-lstm.wasm.js | c58b46a4c796c0b8afccf77591d5b875b6896b45d402bbce8caa6f5362447b38 |
| core/tesseract-core-relaxedsimd-lstm.wasm.js | 861a536cf9ef8e63cb644d57bab39c388f37f7d6b6f60024b741c5f6b39a59b3 |
| lang/spa.traineddata.gz | 40be52f97b5d4eb7460073dc1f94cd546b27150333c0bf854ed7e7132db6bceb |

Las rutas del worker, del motor y del idioma siempre se pasan explícitas a archivos de la app, así que nunca se usan los CDN que trae Tesseract por omisión (comprobado: cero peticiones externas). La foto no se guarda ni se envía.

### Riesgos que quedan (aceptados)
- **El worker del lector no tiene CSP propia** en GitHub Pages (no se pueden poner cabeceras y el worker no hereda la etiqueta `meta`). Su código es el de Tesseract verificado arriba y solo recibe la imagen.
- **Mismo origen que las otras apps de arashid29.github.io.** Todas comparten almacenamiento del navegador; por eso cada app del sitio pasa la misma revisión contra XSS y los datos de Mi Sueldo pueden cifrarse con PIN.
- **El OCR puede equivocarse.** Todo lo leído se muestra para revisar y no se guarda hasta que el total cuadra.


## Revisión registrada (25/12/2026, v1.7.0: más periodicidades y frecuencias)
- Nuevos valores de periodicidad y de frecuencia validados contra listas cerradas al importar un respaldo (los desconocidos se corrigen). Sin red, sin dependencias y la CSP no cambió. Pruebas: 66/66 y 16/16 ataques bloqueados.

## Revisión v1.10.0 (Mis facturas)

- Los datos de factura (negocio o RFC, folio) se escapan con `esc()` al pintarse y se limitan: negocio 80 caracteres sin caracteres de control; folio 40 caracteres, solo letras, números y guiones.
- Al importar un respaldo, una factura con estado desconocido o en un movimiento que no es gasto se descarta (`normalizarFactura` en `sanear.js`).
- En el Excel, los textos van como celdas de texto, nunca como fórmulas.
- No se envía nada fuera del dispositivo; las facturas quedan cifradas igual que el resto de los datos.

## Revisión registrada (25/12/2026, v1.10.1: correcciones de la auditoría y plan de tarjeta automático)
- **Guardado:** si IndexedDB falla (por ejemplo `QuotaExceededError`), aparece un aviso fijo en el encabezado que no se quita solo; desaparece al volver a guardar bien. Ya no quedan promesas rechazadas sin manejar. El respaldo se puede descargar aunque guardar falle (toma de memoria el perfil activo). El aviso se pinta con texto fijo y `textContent` (sin HTML del error).
- **Respaldos:** el tamaño (máx. 20 MB) se revisa **antes** de leer el archivo; un JSON incompleto o con `version` desconocida se rechaza antes de tocar los datos actuales.
- **Fechas de PDF:** una fecha sin año que queda más de 31 días después de la fecha completa más reciente del documento se toma del año anterior (estados que cruzan de diciembre a enero).
- **Montos:** las sumas de movimientos y saldos se hacen en centavos enteros (`sumar`, `aCentavos`); el esquema guardado no cambia.
- **Tarjetas:** un gasto con tarjeta de crédito puede marcarse «a meses sin intereses» (plazos de una lista fija); se guarda en sus compras a meses con `movimientoId` (id validado al importar) y, si hay plan, suma la mensualidad solo a los meses en que se cobra (`sumadoAlPlan`, solo `true` al importar). En el plan «Yo decido cada mes», cambiar un mes rellena solo los siguientes. Todo se calcula en el dispositivo; sin red.
- **Qué queda visible sin cifrar:** documentado arriba y en «¿Qué pasa con mis archivos?».
- Sin dependencias nuevas, sin red, CSP sin cambios, sin secretos ni datos personales (solo datos ficticios en pruebas). 93/93 pruebas y 16/16 ataques bloqueados.

## Revisión registrada (25/12/2026, v1.11.0: llaves por propósito, meta protegida y migración con copia)
- **Llave raíz HKDF (esquema 2):** la raíz son 32 bytes aleatorios importados como llave HKDF **no extraíble** (los bytes se ponen en cero al importarlos). De ella se derivan con HKDF-SHA-256 dos llaves AES-GCM 256: `mi-sueldo/datos/v2` para los perfiles y `mi-sueldo/meta/v2` para la copia cifrada de `meta`. Con PIN, lo que se envuelve con PBKDF2-SHA-256 (600 000 vueltas) son los bytes de la raíz, y solo existen en memoria al escribir el PIN.
- **`meta` protegida:** además de la copia visible (la pantalla del PIN la necesita antes de abrir nada), se guarda una copia cifrada y autenticada. Al abrir, la cifrada manda: si la visible se alteró (por ejemplo `pin: null` o nombres cambiados), se repara y se avisa. Si existe la llave envuelta con PIN, la app pide PIN aunque alguien cambie `meta` o `modo-llave`; el modo se repara al desbloquear.
- **Migración v1 → v2 en un solo paso:** se descifra todo con la llave anterior, se crea la raíz nueva, se vuelve a cifrar y se escriben el marcador `esquema: 2` y una **copia exacta de lo anterior** (`copia-v1`), todo en una transacción de IndexedDB: si algo falla, nada cambia. Las transacciones ahora se abortan si el código lanza un error a la mitad.
  - La copia tiene la misma protección que antes (llave del dispositivo o PIN anterior). Se borra a los 30 días, al cambiar o quitar el PIN y al restaurar un respaldo.
  - `deshacerMigracion()` deja la base idéntica byte por byte a la anterior (probado), para volver a una versión anterior de la app. Los cambios posteriores a migrar se pierden.
- **Llave borrada a mano:** ya no se crea una llave nueva en silencio; la app muestra un error claro y ofrece borrar y restaurar un respaldo (Respaldo se abre aunque la app no esté configurada).
- **Riesgo que sigue (avisado):** el PIN de 4 a 6 dígitos sigue siendo atacable fuera de la app si alguien copia los archivos del navegador (ver M4); la fase 6 agrega una contraseña opcional.
- Pruebas I2, I4, I5 e I7 y las de `meta`: en Node con un almacén en memoria y en el navegador con IndexedDB real (base aparte, se borra al terminar). 103/103 pruebas y 16/16 ataques bloqueados. Sin dependencias nuevas ni red; CSP sin cambios.

## Revisión registrada (25/12/2026, v1.12.0: montos en centavos enteros)
- **Esquema de datos 2:** los montos se guardan en IndexedDB y en los respaldos como **centavos enteros** (`montoCentavos`, `saldoInicialCentavos`, `pagosCentavos`…). En memoria la app usa pesos con 2 decimales exactos y suma en centavos (`sumar`). La conversión vive solo en `centavos.js`.
- **Validación:** al leer, un valor en centavos que no sea entero seguro (texto, decimales, más de 2^53) cuenta como 0 y el registro se descarta por las reglas de siempre (un movimiento necesita monto > 0).
- **Migración por perfil con copia previa:** al abrir un perfil del esquema 1 se guarda en el mismo paso el perfil convertido y una copia exacta del anterior (`perfil:copia-v1:<id>`, cifrada como cualquier perfil). `deshacerCentavos(id)` lo regresa idéntico. La copia se borra a los 30 días, al borrar el perfil o al restaurar un respaldo.
- **Respaldos:** los nuevos son `version: 2` (centavos). Los de `version: 1` (pesos) se convierten al importar. La v1.10.1 rechaza con mensaje claro un respaldo de versión más nueva, en vez de perder datos.
- **Plan de tarjeta:** cada pago se muestra con el mes de su periodo (corte) y la fecha en que se paga (p. ej. corte 27 y límite 7: «dic 2026 · se paga el 7 ene»). Solo cambia la etiqueta; los planes guardados no cambian.
- **Service worker:** en la primera visita ya no recarga la página al tomar el control (solo cuando reemplaza una versión anterior).
- Prueba de aceptación: los totales (resumen del periodo, saldos, plan, metas, deudas, presupuesto) de un conjunto ficticio con decimales difíciles son idénticos antes y después de migrar. 109/109 pruebas y 16/16 ataques bloqueados. Sin dependencias nuevas ni red; CSP sin cambios.

## Revisión registrada (25/12/2026, v1.13.0: importación revisable)
- **Origen de cada movimiento importado** (`origen`: archivo, página del PDF, renglón, texto original ≤ 200 caracteres y saldo impreso). Se sanea al leer: solo esos campos, con tipos y límites; el texto se pinta siempre escapado (`esc`) y dentro de un diálogo, nunca como HTML. El saldo se guarda en centavos enteros como los demás montos.
- **Cuadre de saldos antes de importar:** si el archivo trae columna «Saldo», cada fila debe ser la anterior ± su movimiento (prueba ambos órdenes y la convención de tarjeta). Las filas que no cuadran se marcan con el saldo esperado; no se descartan solas.
- **Duplicados:** dos compras idénticas el mismo día dentro del archivo se marcan para revisar pero quedan seleccionadas (pueden ser dos compras reales); lo que ya tienes registrado se sigue desmarcando.
- **El signo viene de la columna** (cargo = gasto, abono = ingreso), nunca del texto del concepto.
- Pruebas U4–U6 con estados de cuenta sintéticos (no hay estados reales anonimizados). 113/113 pruebas y 16/16 ataques. Sin dependencias nuevas ni red; CSP sin cambios.

## Revisión registrada (25/12/2026, v1.14.0: compras a meses editables y caja de ahorro)
- **Compras a meses editables:** nombre, monto, plazo, tasa y mensualidades pagadas. Si la compra creó un gasto, el gasto cambia con ella; si se sumó al plan, se restan sus mensualidades anteriores y se suman las nuevas. Las concluidas (sin mensualidades pendientes o con la tarjeta saldada) ya no aparecen en Cuentas; se ven al abrir las compras de esa tarjeta.
- **Ahorro de plazo indefinido (caja o fondo de ahorro):** aportación por pago editable, aportación opcional de la empresa y origen (descuento de nómina o una cuenta). Se registra sola en cada día de pago como transferencia: no cuenta como gasto ni como ingreso. Suma a «Lo que tienes» marcada como no disponible y no entra en el dinero disponible de Inicio. «Retirar y concluir» pasa el saldo a una cuenta y registra la diferencia (rendimiento o retención).
- Campos nuevos saneados (enumeración, montos en rango y en centavos enteros, ids y fechas válidos). Nombres y textos se pintan escapados. 115/115 pruebas y 16/16 ataques. Sin dependencias nuevas ni red; CSP sin cambios.

## Revisión registrada (25/12/2026, v1.15.0: rendimiento)
- Sin cambios de seguridad. La conversión a centavos ahora copia solo los objetos que cambian (sin `structuredClone` del perfil completo ni `delete`); la validación de números y fechas (`tipar`) usa `Object.keys`. Mismo resultado campo por campo: las pruebas de fases 1–4 siguen pasando.
- La lista de movimientos pinta de 300 en 300; evita que una búsqueda congele la pantalla con miles de filas.
- Con 20 000 movimientos ficticios: abrir en Chrome pasó de ~420 ms a ~155 ms; preparar el guardado, de 93 ms a 11 ms. Detalle y protocolo para medir en Android en `tests/RENDIMIENTO.md` (pendiente de medir en un teléfono real).
- 115/115 pruebas (Node), 114/114 (navegador) y 16/16 ataques. Sin dependencias nuevas ni red; CSP sin cambios.

## Revisión registrada (25/12/2026, v1.16.0: contraseña y huella o rostro)
- **Contraseña de bloqueo** (opcional, en lugar del PIN): de 8 a 128 caracteres, con al menos una letra y un número. Protege la llave raíz con el mismo PBKDF2-SHA-256 de 600 000 vueltas que el PIN, pero con muchas más combinaciones. El tipo (PIN o contraseña) solo decide qué teclado se muestra: cambiarlo a mano no abre nada, y la pantalla de bloqueo deja cambiar de teclado.
- **Huella o rostro (WebAuthn con extensión PRF, opcional):** al registrarla, el autenticador entrega 32 bytes secretos (la salida de la PRF) tras verificar tu huella. De ellos se deriva con HKDF-SHA-256 (sal aleatoria, info `mi-sueldo/llave-dispositivo/v2`) una llave AES-GCM 256 que envuelve **la misma raíz** que el PIN o la contraseña. Esos bytes nunca se guardan. Solo se guardan sin cifrar el id de la credencial y la entrada aleatoria de la PRF, que no sirven sin el autenticador.
- Requiere el PIN o la contraseña para registrarla; estos siguen sirviendo como respaldo. Al cambiar o quitar el PIN o la contraseña, la raíz cambia y la huella registrada se borra. Si hay una espera por intentos fallidos de PIN o contraseña, la huella también espera; los intentos fallidos de huella los limita el propio autenticador.
- **Sin servidor:** WebAuthn se usa solo como fuente local de la llave. No hay inicio de sesión remoto y nada sale del dispositivo.
- **Límites honestos:**
  - No todos los teléfonos y navegadores ofrecen PRF. Si no lo hay, la app lo dice y sigues con tu PIN o contraseña.
  - La credencial pertenece al dominio donde se publica la app. Otra página del mismo dominio podría pedirla, pero también podría leer la base de datos de la app (misma regla del navegador). Por eso en ese dominio solo se publican apps propias.
- Pruebas: reglas de contraseña, cifrado con contraseña, salida PRF correcta, incorrecta o alterada, y PRF borrada al cambiar el PIN. Prueba de punta a punta en Chrome con autenticador virtual (CDP WebAuthn, `hasPrf`): registrar, bloquear, abrir con huella, contraseña incorrecta, quitar, y autenticador sin PRF. No probado con un teléfono real.
- 117/117 pruebas (Node), 116/116 (navegador) y 16/16 ataques. Sin dependencias nuevas ni red; CSP sin cambios. Política de privacidad actualizada (permisos).

## Revisión registrada (25/12/2026, v1.17.0: compras desde el plan, presupuesto mes con mes e ingreso variable)
- Formularios nuevos (compra desde «Ver mi plan», tipo de ingreso): todo dato se valida (montos positivos, plazos de la lista, mensualidades restantes 1–120, nombre hasta 40 caracteres) y se pinta escapado. `config.ingreso` solo acepta `fijo` o `variable` al importar respaldos.
- Sin red, sin dependencias y sin cambios en la CSP o el cifrado. 120/120 pruebas (Node), 119/119 (navegador) y 16/16 ataques.

## Revisión registrada (25/12/2026, v1.18.0: pago para no generar intereses)
- Estados de cuenta por tarjeta (`cuentas[].estados`, máximo 24): fechas de corte y límite validadas (la límite después del corte) e importes opcionales de 0 a 10 000 millones; lo alterado en un respaldo se descarta. Los importes se guardan en centavos.
- El campo se llama `fechaLimite` y no `limite`, porque el sanitizador trata `limite` como número (límite de crédito); hay una prueba de regresión de guardar → leer.
- Pagos de tarjeta: transferencias con `obligacion` (fecha de corte validada) y `confirmado` (solo `true`). No son gasto: no cuentan en el presupuesto.
- El PPNGI nunca se estima: sin estado registrado se muestra «Pendiente de registrar». Se quitó la estimación anterior de `infoTarjeta`.
- Todo dato del estado de cuenta (también el leído del PDF) se pinta escapado o como cifra formateada. Sin red, sin dependencias y sin cambios en la CSP o el cifrado.
- 121/121 pruebas (Node), 120/120 (navegador) y 16/16 ataques.
