# Pruebas de seguridad de `ARashid29/proyectos`

Guía para repetir y aprender cada prueba de seguridad del repositorio: Mi Sueldo, las guías SAT, el manual de inversión y Mis Documentos.
Revisión del 25 de diciembre de 2026 sobre el commit `c0b152d`. Se siguió `PROMPT_PRUEBAS_SEGURIDAD.md`, secciones A a E.

## Cómo correrlas

Requisitos: Node 20 o superior y Google Chrome. No hay nada que instalar.

```bash
node seguridad/auditoria.mjs              # las 41 pruebas de todo el repo (estáticas y con Chrome)
node mi-sueldo/tests/ataques/ataques.mjs  # 16 ataques específicos de Mi Sueldo
node mi-sueldo/tests/correr-node.mjs      # 61 pruebas unitarias de Mi Sueldo
```

- Opcional: `PATRONES_PRIVADOS="tu-correo,tu-empresa" node seguridad/auditoria.mjs` busca además esas palabras en todo el historial, sin guardarlas en el código.
- Cada línea del resultado empieza con `OK`, `AVISO` (mejora recomendada) o `FALLA` (vulnerabilidad), seguido del número de prueba de esta guía.
- El detalle queda en `seguridad/ultimo-resultado.json`, que no se sube a git.

### Las dos ideas que usa todo el script

1. **Carga útil marcadora.** En cada entrada se mete este texto:
   `"><img src=x data-xss=1 onerror="window.__pwned=1"><svg data-xss=1 onload=…>`
   - Si aparece un elemento con `data-xss`, el texto se pintó como HTML: hay inyección.
   - Si existe `window.__pwned`, además se ejecutó código.
2. **Probar cada defensa por separado.** Chrome se controla por su protocolo de depuración (CDP), sin librerías.
   - **Fase A:** con `Page.setBypassCSP` se apaga la CSP para comprobar que **el escapado solo** aguanta.
   - **Fase B:** con la CSP encendida, se inyecta código **a propósito** para comprobar que **la CSP sola** lo bloquea.
   - Si una defensa falla algún día, la otra sigue protegiendo. Esto se llama defensa en profundidad.

---

## Resultados

**Totales:** 37 pruebas superadas, 3 avisos y 1 falla en la auditoría del repo. Mi Sueldo: 16 de 16 ataques bloqueados y 61 de 61 pruebas unitarias.

| # | Hallazgo | Severidad | Estado |
|---|---|---|---|
| H1 | Simuladores del manual de inversión: con años enormes (`1e308`) la pestaña se congela o se queda sin memoria (prueba 6) | Baja (solo afecta a quien lo escribe) | **Pendiente**: limitar años con `Math.min(100, …)` |
| H2 | Manual de inversión: un `#hash` mal codificado lanza `URIError` (prueba 1) | Baja (sin inyección) | **Pendiente**: envolver `decodeURIComponent` en `try/catch` |
| H3 | El repo no tiene `LICENSE` (prueba 18) | Baja (legal, no técnica) | **Pendiente de decisión** del dueño |
| H4 | Faltaba `.gitignore` en la raíz (prueba 18) | Baja | **Corregido** en este cambio |
| H5 | `SECURITY.md` no dice la URL oficial y nada advierte de copias falsas (prueba 19) | Baja | **Pendiente** |
| H6 | Configuración del repo: aviso privado de vulnerabilidades apagado, `main` sin protección y alertas de Dependabot apagadas (prueba 17) | Media | **Pendiente**: lo activa el dueño en GitHub |
| — | Origen compartido `arashid29.github.io` (prueba 9) | Media | **Aceptado** por el dueño el 24/12/2026 |
| — | Sin `frame-ancestors` en GitHub Pages (prueba 12) | Baja | **Aceptado**: la plataforma no lo permite |

---

## A. El código

### 1. XSS (inyección de HTML y scripts)
- **Riesgo:** un texto que llega del usuario, de un archivo o de la URL se pinta como HTML y ejecuta código ajeno con acceso a todos los datos del sitio.
- **Cómo se prueba:**
  1. Se mete la carga útil en el `#hash` y en `?parámetros` de cada página.
  2. Se mete en todos los campos y buscadores, se disparan los eventos `input`, `change` y `submit`, y se pulsan los botones.
  3. Se cargan archivos maliciosos por la propia entrada de archivos con `DOM.setFileInputFiles`: recibos XML con la carga en atributos y en el nombre del archivo, y un CSV de banco.
  4. Al final se buscan `[data-xss]` y `window.__pwned`.
- **Esperado / obtenido:** sin inyección en ninguna página. **Obtenido:** sin inyección. Aviso H2.
- **Cómo se corrige:**
  ```js
  el.innerHTML = '<b>' + nombre + '</b>';           // ✗ inseguro
  el.textContent = nombre;                          // ✓ seguro: nunca se interpreta
  el.innerHTML = '<b>' + esc(nombre) + '</b>';      // ✓ si necesitas HTML, escapa & < > " '
  ```
- **Para aprender:** escapa al **pintar**, no al guardar, porque el mismo dato puede ir a HTML, a un atributo, a un CSV o a una URL, y cada destino se escapa distinto. Referencia: OWASP *Cross Site Scripting Prevention Cheat Sheet*.

### 2. Política de seguridad de contenido (CSP)
- **Riesgo:** sin CSP, cualquier HTML que se cuele puede ejecutar scripts en línea o cargarlos de otro dominio.
- **Cómo se prueba:**
  - **Estática:** se lee la `<meta http-equiv="Content-Security-Policy">` de las 14 páginas y se exige:
    - `script-src` sin `unsafe-inline`, `unsafe-eval`, `*` ni otros dominios;
    - `base-uri 'none'`, `form-action 'none'` y `object-src` cerrado;
    - ningún `<script>` con código dentro (los de tipo JSON son datos), ningún `on*=` en el HTML y ningún script de CDN.
  - **Dinámica:**
    - se recorren las páginas con la CSP activa y se cuentan las violaciones del evento `securitypolicyviolation`, que deben ser 0 para comprobar que la CSP no rompe la app;
    - luego se inyecta a propósito `<img onerror>`, un `<script>` en línea, `setTimeout('código')` y un script de otro dominio.
- **Esperado / obtenido:** todo bloqueado y 0 violaciones en el uso normal. **Obtenido:** igual.
- **Cómo se corrige:** saca todo el JavaScript a archivos `.js` y cambia `onclick="…"` por `addEventListener`. Política de partida:
  `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; object-src 'none'`.
- **Para aprender:** la CSP es tu segunda red de seguridad, no la primera. Referencia: MDN *Content Security Policy* y web.dev *Strict CSP*.

### 3. Inyección en exportaciones (CSV y `.ics`)
- **Riesgo:** al exportar, una celda que empieza con `=` se ejecuta como fórmula en Excel; un salto de línea en un `.ics` agrega propiedades falsas al evento.
- **Cómo se prueba:** son pruebas unitarias de Mi Sueldo (`celda()` y `escapar()`) con `=HYPERLINK(…)`, `+`, `-`, `@`, tabulador, `\r` y `\n`.
- **Obtenido:** se neutralizan. Las guías y el manual no exportan CSV.
- **Cómo se corrige:** antepón `'` a las celdas que empiezan con `= + - @ \t \r`, pon toda celda entre comillas y cambia los saltos de línea por espacios.
- **Para aprender:** OWASP *CSV Injection*.

### 4. Redirecciones abiertas
- **Riesgo:** una página del sitio que redirige a un destino tomado de la URL sirve para *phishing*, con enlaces que parecen del sitio pero llevan a otro.
- **Cómo se prueba:**
  - **Estática:** se buscan `location = …`, `location.replace(…)` o `meta refresh` con datos de `search` o `hash`.
  - **Dinámica:** se abren las páginas viejas con `#//evil.example`, `#javascript:` y la carga útil, y se comprueba que el destino siga en `/proyectos/`.
- **Obtenido:** las redirecciones usan una tabla fija; el `#ancla` se agrega solo como fragmento, que nunca cambia de dominio.
- **Cómo se corrige:**
  ```js
  location.replace(params.get('url'));                 // ✗
  location.replace(TABLA[nombre] + location.hash);     // ✓ destino fijo
  ```
- **Para aprender:** OWASP *Unvalidated Redirects and Forwards*.

### 5. Contaminación de prototipo
- **Riesgo:** un JSON con `"__proto__": {…}` copiado a ciegas cambia el comportamiento de **todos** los objetos de la app.
- **Cómo se prueba:**
  - **Estática:** se buscan copias con `for…in` sin filtrar `__proto__`.
  - **Dinámica:** se altera el `localStorage` de cada app con `__proto__` y la carga útil, se recarga y se comprueba `({}).x === undefined` y que no haya inyección. Mi Sueldo además importa un respaldo con `__proto__`.
- **Obtenido:** sin contaminación.
- **Cómo se corrige:** valida contra un esquema y copia solo las claves conocidas, o usa `Object.create(null)` o `Map`, y descarta `__proto__`, `constructor` y `prototype`.
- **Para aprender:** PortSwigger *Prototype pollution*.

### 6. Negación de servicio en el navegador
- **Riesgo:** un archivo o una cifra extrema congela o tumba la pestaña.
- **Cómo se prueba:**
  - XML «billion laughs» (entidades anidadas) y XML de 2.1 MB en el lector de recibos.
  - Funciones de los simuladores ejecutadas con `anios: 1e308` en un **proceso aparte con 4 s de límite**, para que un congelamiento no cuelgue la prueba.
  - En Mi Sueldo: un respaldo con 5,000 recurrentes desde 1900, un archivo de 11 MB y entradas de ReDoS.
- **Obtenido:** la bomba XML responde en 1.1 s y el archivo grande se rechaza. **H1:** los 4 simuladores del manual de inversión se congelan o se quedan sin memoria.
- **Cómo se corrige:**
  ```js
  n = Math.max(0, Math.round(num(p.anios)));                       // ✗ sin tope
  n = Math.min(100, Math.max(0, Math.round(num(p.anios))));        // ✓ tope razonable
  ```
  El `max="60"` del HTML no basta: el código recalcula con cada tecla, antes de cualquier validación del formulario.
- **Para aprender:** todo lo que controle un bucle o el tamaño de un arreglo necesita un tope en el código. Referencia: OWASP *Denial of Service Cheat Sheet*.

### 7. Validación de esquema
- **Riesgo:** un archivo con tipos equivocados, como texto donde va un monto, rompe la app o abre una inyección en atributos; un archivo inválido borra los datos buenos.
- **Cómo se prueba:** pruebas unitarias de `normalizarEstado()` en Mi Sueldo, y el ataque C6 (archivo inválido) comprueba que los datos no se borran.
- **Obtenido:** tipos forzados, fechas ISO, enumeraciones y límites; se valida **antes** de borrar.
- **Para aprender:** valida al entrar, con una lista de lo permitido y no de lo prohibido.

### 8. Cifrado estándar
- **Riesgo:** cifrado casero, sal predecible o algoritmos rotos (MD5, SHA-1, DES, RC4) protegen solo en apariencia.
- **Cómo se prueba:**
  - **Estática:** se busca `Math.random()` usado para sal, IV o llaves, y algoritmos rotos.
  - **Prueba C3 de Mi Sueldo:** una contraseña incorrecta o un byte alterado deben rechazarse.
  - **Prueba unitaria:** iteraciones de PBKDF2 fuera de rango se rechazan.
- **Obtenido:**
  - Mi Sueldo usa AES-GCM 256 y PBKDF2-SHA256 con 310,000 iteraciones.
  - Mis Documentos usa AES-256 del estándar PDF 2.0, todo con WebCrypto.
- **Para aprender:** usa `crypto.subtle` y `crypto.getRandomValues`, nunca `Math.random()`. Referencia: OWASP *Cryptographic Storage Cheat Sheet*.

## B. El navegador y la PWA

### 9. Origen compartido
- **Riesgo:** todo `usuario.github.io` es **un solo origen**: las apps comparten `localStorage`, IndexedDB y cachés. Una app descuidada borra o lee lo de las otras.
- **Cómo se prueba:** se buscan `localStorage.clear()`, `indexedDB.databases()` y `caches.keys()` sin filtro por prefijo.
- **Obtenido:** cada app usa su prefijo (`ms-`, `msat-pf`, `msat-pyme`, `isvm-`, `mdoc-`) y borra solo lo suyo. El riesgo de fondo (un XSS en una app expone a las demás) fue **aceptado**.
- **Para aprender:** si guardas datos sensibles, lo ideal es un origen propio, como un subdominio o un dominio aparte. Referencia: MDN *Same-origin policy*.

### 10. Service workers
- **Riesgo:** un service worker que guarda respuestas de otros sitios o lee cachés ajenas puede servir contenido envenenado.
- **Cómo se prueba:** en cada `sw.js` se exige el filtro `origin === self.location.origin`, que no use el `caches.match()` global (que busca en **todas** las cachés del origen) y que los nombres de caché sean distintos.
- **Obtenido:** los 5 cumplen.
- **Cómo se corrige:**
  ```js
  caches.match(req);                                 // ✗ busca en todas las cachés
  (await caches.open(MI_CACHE)).match(req);          // ✓ solo en la propia
  ```

### 11. Un manifest por proyecto
- **Riesgo:** dos apps con el mismo `id` o `scope` se pisan al instalarse.
- **Cómo se prueba:** cada proyecto debe tener manifest con `id`, `scope: "./"` y `start_url`, los `id` deben ser distintos y la raíz no debe tener manifest.
- **Obtenido:** 5 manifests independientes; la raíz es solo un portal.

### 12. Referrer y marcos
- **Riesgo:** el *referrer* le dice al sitio destino de qué página vienes; un sitio ajeno puede meter la app en un `<iframe>` para engañar clics (*clickjacking*).
- **Cómo se prueba:** se busca `<meta name="referrer" content="no-referrer">` en cada página.
- **Obtenido:** está en todas. `frame-ancestors` no funciona en `<meta>` y GitHub Pages no permite encabezados, así que es un riesgo aceptado. Ninguna app tiene acciones de un solo clic que afecten algo fuera del navegador.

### 13. Privacidad: cero peticiones a otros dominios
- **Riesgo:** analítica, fuentes o CDN de terceros revelan quién usa la app.
- **Cómo se prueba:** con `Network.enable` se registran todas las peticiones mientras se recorren las 10 páginas, y cualquier URL fuera del propio servidor cuenta como falla.
- **Obtenido:** cero.

## C. La cadena de suministro y el repo

### 14. Secretos y datos personales en el historial
- **Riesgo:** algo borrado en un commit posterior **sigue en el historial** y cualquiera puede verlo.
- **Cómo se prueba:**
  - Se recorre `git log --all -p` buscando patrones de tokens (`ghp_`, `gho_`, `github_pat_`, `AKIA…`, llaves privadas, `xoxb-`, `sk-`, `AIza…`).
  - Se exige que todos los autores usen correo `@users.noreply.github.com`.
  - `PATRONES_PRIVADOS` permite buscar tus propios datos sin escribirlos en el código.
  - Además se revisaron los metadatos del video tutorial.
- **Obtenido:** 33 commits, 0 secretos y solo correos noreply. El video no trae nombre, correo ni ubicación en sus metadatos.
- **Cómo se corrige:** si aparece un secreto, **revócalo primero** y después limpia el historial con `git filter-repo`.
- **Para aprender:** GitHub Docs *Removing sensitive data from a repository*.

### 15. Dependencias
- **Riesgo:** una librería con vulnerabilidad conocida contamina toda la app.
- **Cómo se prueba:** se exige que no haya `package.json` (o que se corra `npm audit`) y se lee la versión de pdf.js incluida.
- **Obtenido:**
  - No hay npm.
  - pdf.js 6.5.438 es posterior a la falla CVE-2024-4367 y usa `isEvalSupported: false`.
  - Mis Documentos registra en su `SECURITY.md` las huellas SHA-256 y el `npm audit` con 0 vulnerabilidades de sus librerías.
- **Para aprender:** copia librerías solo del registro oficial, verifica su huella y anota la versión para saber cuándo actualizar.

### 16. GitHub Actions
- **Riesgo:** `pull_request_target` ejecuta código de un fork con permisos del repo; una acción `@v1` puede cambiar sin aviso.
- **Obtenido:** no hay flujos, así que no hay nada que atacar. Si se agregan, fija cada acción por SHA y usa `permissions:` mínimos.

### 17. Configuración del repo (prueba manual)
- **Cómo se prueba,** con la cuenta dueña:
  ```bash
  gh api repos/ARashid29/proyectos --jq .security_and_analysis
  gh api repos/ARashid29/proyectos/private-vulnerability-reporting
  gh api repos/ARashid29/proyectos/branches/main/protection
  gh api repos/ARashid29/proyectos/vulnerability-alerts
  ```
- **Obtenido:**
  - Activos: secret scanning y push protection.
  - Apagados (**H6**): el aviso privado de vulnerabilidades, al que remiten los `SECURITY.md`; la protección de `main`, sin la cual un push forzado podría reescribir el historial; y las alertas de Dependabot.
  - No se pudo leer el estado de la verificación en dos pasos (2FA) con el token actual.
- **Cómo se corrige:** en GitHub, **Settings → Code security**: activa *Private vulnerability reporting* y *Dependabot alerts*. En **Settings → Branches**: crea una regla para `main` que bloquee *force push* y borrado.

### 18. Archivos de comunidad
- **Obtenido:** hay `SECURITY.md` en la raíz, en Mi Sueldo y en Mis Documentos. **H3:** falta `LICENSE`; sin ella, legalmente nadie puede reutilizar el código aunque sea público. **H4:** faltaba `.gitignore`; se agregó en este cambio.

## D. El uso seguro por parte de los usuarios

### 19. URL oficial
- **Riesgo:** alguien copia la app, la publica en otro sitio y pide datos.
- **Obtenido (H5):** los `SECURITY.md` no dicen cuál es la dirección oficial ni advierten de copias.
- **Cómo se corrige:** agrega una línea como «La única dirección oficial es https://arashid29.github.io/proyectos/. Una copia en otro sitio podría pedirte datos: no la uses».

### 20. Respaldos
- **Obtenido:** Mi Sueldo cifra con AES-GCM y PBKDF2, recuerda respaldar a los 30 días y avisa que una contraseña olvidada no se puede recuperar.

### 21. Bloqueo con PIN
- **Obtenido:** el `SECURITY.md` aclara que el PIN bloquea la pantalla pero no cifra; los intentos fallidos sobreviven a una recarga (ataque C7).

### 22. Archivos de otras personas
- **Obtenido:** Mi Sueldo muestra un resumen y pide confirmar antes de reemplazar. Las guías y Mis Documentos solo leen en memoria y no reemplazan nada.

### 23. Errores claros
- **Cómo se prueba:** se registran las excepciones (`Runtime.exceptionThrown`) mientras cargan las 10 páginas.
- **Obtenido:** ninguna al cargar.

## E. Mis Documentos

Se probó el commit `c0b152d` mientras la sesión que construye la app seguía trabajando. Repite esta sección al terminar la fase en curso.

### 24. Archivos disfrazados y nombres con HTML
- **Cómo se prueba:** se cargan, por la entrada real de archivos:
  - un SVG con script renombrado `.png`;
  - un HTML renombrado `.pdf`;
  - un políglota HTML con `%PDF-` dentro;
  - un PDF cuyo nombre lleva la carga útil;
  - XML de factura con `<!DOCTYPE>` y `<!ENTITY>` (internas, externas `SYSTEM`, en minúsculas y en UTF-16) y con la carga útil en sus atributos.
- **Obtenido:**
  - El SVG y el HTML se rechazan porque el tipo se valida por los primeros bytes.
  - El políglota se acepta como PDF, pero solo se dibuja en un `<canvas>` y nunca se pinta como HTML.
  - Todas las variantes de `DOCTYPE` y `ENTITY` se rechazan.
  - Los nombres y atributos se pintan con `textContent`.

### 25. Vista previa aislada
- **Cómo se prueba:** un PDF con `/OpenAction` JavaScript, árbol `/Names/JavaScript`, formulario XFA con `<script>`, enlace `javascript:` y metadatos con HTML.
- **Obtenido:** no se ejecuta nada, no quedan enlaces ni marcos activos, y los metadatos aparecen como texto. pdf.js corre sin eval, sin scripts del PDF y sin XFA.

### 26 a 31. Blob, reposo, EXIF, límites, compartir y origen
- **26:** 4 creaciones de URL `blob:` y 3 liberaciones; la cuarta se libera al quitar el archivo. `blob:` solo se permite en `img-src`.
- **27:** después de usar la app no queda nada en `localStorage` (salvo las preferencias `mdoc-`), IndexedDB ni caché. Los documentos viven solo en memoria.
- **28:** cada foto pasa por un `<canvas>` antes de entrar al PDF, así que se pierden el EXIF y el GPS.
- **29:** límites de 500 MB en total, aviso a 100 MB, XML de 10 MB y firma de 15 MB.
- **30:** sin red ni Web Share; solo descargas que el usuario pide.
- **31:** como no guarda documentos, un XSS en otra app del mismo origen no podría leerlos.

## Lo que no cubren estas pruebas

- **Navegadores:** solo Chrome de escritorio. Firefox, Safari y los celulares no se probaron con ataques.
- **Revisión externa:** no hubo prueba de penetración hecha por una persona ni escáner comercial.
- **Fallas de pdf.js:** no se probaron fallas recientes con PDF diseñados para un error concreto; se confía en la versión al día y en sus opciones seguras.
- **Video tutorial:** no se revisó cuadro por cuadro, solo sus metadatos.
- **Verificación en dos pasos:** no se pudo confirmar el estado de la 2FA de la cuenta.
