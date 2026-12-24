# Pruebas de seguridad de Mi Sueldo

Registro de cómo se revisó la seguridad antes de publicar, qué se encontró, qué se corrigió y cómo repetir las pruebas.
Fecha de la revisión: 24 de diciembre de 2026 (versión del service worker `v1.2.0`).

## 1. Método

La revisión se hizo en cuatro capas, de la más barata a la más estricta:

| Capa | Qué se hizo | Herramienta |
|---|---|---|
| 1. Revisión propia | Búsqueda dirigida de patrones peligrosos: interpolaciones sin `esc()`, `innerHTML`, scripts en línea, secretos en el historial de git, llamadas de red. | `grep`, `git log -p` |
| 2. Auditoría independiente | Un agente revisor distinto, sin ver las conclusiones de la capa 1, leyó **todo** el código y el historial buscando vulnerabilidades, y comprobó en Node los hallazgos dudosos. | Lectura completa + Node |
| 3. Pruebas unitarias de seguridad | Casos automáticos para cada defensa: escapado, saneo, tipos, límites, CSV, `.ics`, cifrado. | `tests/pruebas.js` (Node y navegador) |
| 4. Pruebas de ataque con navegador real | Chrome sin interfaz, controlado por el protocolo de depuración (CDP), recibe archivos y URLs maliciosos por las mismas pantallas que usaría una persona. | `tests/ataques/ataques.mjs` |

### Cómo funciona la prueba de ataque (capa 4)

- **Carga útil.** Cada campo de texto recibe `"><img src=x data-xss=1 onerror="window.__pwned=1"><svg data-xss=1 onload=…>'` más comillas y `${7*7}`.
  - Si el texto llegara al DOM como HTML, aparecería un elemento con `data-xss`.
  - Si además se ejecutara, quedaría `window.__pwned`.
- **Dos fases para probar cada defensa por separado:**
  - **Fase A, con la CSP desactivada** (`Page.setBypassCSP`). Demuestra que el **escapado por sí solo** detiene la inyección. Si alguna vez la CSP fallara, la app seguiría protegida.
  - **Fase B, con la CSP activa.** Se inyecta HTML y scripts **a propósito** y se comprueba que el navegador los bloquea. Así se demuestra que, si algún día faltara un escapado, la CSP impediría ejecutar código. Las violaciones se cuentan con el evento `securitypolicyviolation`.
- **Recorrido completo.** Después de cada ataque se recorren **22 pantallas en modo simple y en modo detallado**. Se abren hasta 3 diálogos de edición por pantalla y también el selector de perfil.
- **Entrada por la interfaz real.** Los archivos se cargan con `DOM.setFileInputFiles` en los mismos `<input type="file">` que usa una persona; no se llaman funciones internas.

## 2. Resultados

### Pruebas de ataque (`node tests/ataques/ataques.mjs`): 16 de 16 bloqueados

| # | Ataque | Resultado |
|---|---|---|
| A1 | Respaldo malicioso (nombres, ids, categorías, montos y fechas con carga útil; `__proto__`) importado por la pantalla Respaldo | Sin inyección en 22 pantallas × 2 modos ni en diálogos |
| A2 | Contaminación de prototipo e ids peligrosos desde el respaldo | `Object.prototype` intacto; ids saneados |
| A3 | Presupuesto compartido malicioso por código `MS1.` y creación de perfil con él | El diálogo muestra el texto literal; sin inyección |
| A4 | Estado de cuenta CSV con carga útil en encabezados y conceptos, y fórmula `=HYPERLINK` | Sin inyección en el mapeo, la revisión ni después de importar |
| A5 | Rutas y parámetros de URL maliciosos (`#/…`, `?accion=…`) | Sin inyección |
| B1 | Manejador `onerror` inyectado a propósito con la CSP activa | Bloqueado y reportado por la CSP |
| B2 | `<script>` en línea, `setTimeout` con texto (equivale a `eval`) y script de otro dominio | Los tres bloqueados |
| B3 | Uso normal de las 22 pantallas con la CSP activa | Ninguna violación (la CSP no rompe la app) |
| B4 | Peticiones a otros dominios durante el uso | Ninguna, solo el propio origen |
| C1 | Archivo de 11 MB | Rechazado con aviso (límite 10 MB) |
| C2 | Código compartido de 3 MB | Rechazado |
| C3 | Respaldo cifrado con contraseña incorrecta o con un byte alterado | Rechazado (AES-GCM autentica el contenido) |
| C4 | Entradas patológicas para expresiones regulares (ReDoS) | Unos 1.2 s en total para 200,000 caracteres; sin congelarse |
| C5 | Respaldo diseñado para congelar el arranque (5,000 recurrentes desde 1900) | Arranca en menos de 1 s; recurrentes limitados a 500 |
| C6 | Respaldo inválido | Los datos actuales no se borran |
| C7 | Bloqueo con PIN con un diálogo abierto y 5 intentos fallidos, luego recarga | Se cierran los diálogos; la espera sigue después de recargar |

El detalle de la última ejecución queda en `tests/ataques/ultimo-resultado.json`. No se sube a git.

### Pruebas unitarias (`node tests/correr-node.mjs`): 61 de 61

Incluyen 11 de seguridad: escapado, saneo, tipos equivocados, límite de recurrentes, `fecha()` segura, CSV y `.ics` sin saltos de línea inyectables, iteraciones de cifrado fuera de rango, montos de presupuesto compartido. Una prueba más comprueba que **todo archivo de la app está en la lista sin conexión del service worker**.

## 3. Hallazgos y su estado

| # | Hallazgo (capa que lo encontró) | Severidad | Estado |
|---|---|---|---|
| 1 | Nombres de cuentas, metas y perfiles se pintaban sin escapar (1) | Alta | Corregido: escapado en todas las vistas |
| 2 | Scripts en línea, sin CSP (1) | Media | Corregido: CSP estricta en las 3 páginas |
| 3 | CSV exportado podía ejecutar fórmulas (1) | Baja | Corregido |
| 4 | Respaldo con tipos equivocados (texto en montos o fechas) permitía inyectar HTML en atributos (2) | Media | Corregido: esquema que fuerza tipos, fechas ISO y enumeraciones (`normalizarEstado`), y `fecha()` solo pinta fechas válidas |
| 5 | Respaldo podía dejar la app sin arrancar o vacía (DoS persistente) (2) | Media | Corregido: límites por colección, validación completa **antes** de borrar y botón de emergencia «Borrar datos y empezar de nuevo» si el arranque falla |
| 6 | Retorno de carro (`\r`) inyectaba filas en el CSV y propiedades en el `.ics` (2) | Baja | Corregido |
| 7 | Fecha del presupuesto compartido sin validar (2) | Baja | Corregido |
| 8 | Un diálogo abierto quedaba encima de la pantalla de PIN (2) | Baja | Corregido |
| 9 | Los intentos fallidos del PIN se reiniciaban al recargar (2) | Baja | Corregido: se guardan y la espera crece (30 s, 1 min, 2 min… hasta 1 h) |
| 10 | Iteraciones de cifrado tomadas del archivo sin límite (2) | Baja | Corregido: se aceptan solo de 100,000 a 2,000,000 |
| 11 | Ruta con codificación inválida dejaba «Cargando…» (2) | Baja | Corregido |
| 12 | Contraseña de presupuesto compartido de 6 caracteres (2) | Baja | Corregido: mínimo 8 |
| 13 | El service worker podía leer cachés de otras apps del mismo origen, y «Borrar todo» vaciaba el `localStorage` de otras apps (2) | Media | Corregido: solo usa su propia caché y solo borra sus llaves `ms-*` |
| 14 | **Origen compartido**: en `arashid29.github.io` la app comparte origen con los demás sitios de la cuenta (2) | Media | **Aceptado por el dueño** (24/12/2026): se publica en `arashid29.github.io/proyectos/mi-sueldo/`. Ver la sección 4 |
| 15 | Gastos compartidos sumados distinto según la pantalla (revisión de clean code) | Error de cálculo | Corregido: una sola función `montoPropio()` |

## 4. Riesgo pendiente: origen compartido

Los navegadores aíslan los datos por **origen**: protocolo, dominio y puerto. Todos los sitios de GitHub Pages de una cuenta (`arashid29.github.io/proyectos/mi-sueldo/`, los manuales en `arashid29.github.io/proyectos/`, etc.) son **el mismo origen**. Si algún día otro de esos sitios tuviera un XSS, podría leer los datos de Mi Sueldo guardados en ese navegador.

- Hoy el riesgo es bajo: el otro sitio publicado (`manuales-sat`) pasó su propia auditoría sin vulnerabilidades explotables.
- La solución completa es publicar Mi Sueldo en un **origen propio**, por ejemplo una organización gratuita de GitHub (`mi-sueldo-app.github.io`) o un dominio propio.
- **Decisión:** el dueño eligió publicar en el repo general `ARashid29/proyectos`, junto con sus otros proyectos, y aceptó este riesgo. La verificación sobre la URL real (24/12/2026) dio: instalable sin errores, funciona sin conexión, 60 de 60 pruebas en el navegador, HTTPS con HSTS y archivos idénticos byte a byte a los probados.

## 5. Cómo repetir las pruebas

Requisitos: Node 20 o superior y Google Chrome. No hay dependencias que instalar.

```bash
node tests/correr-node.mjs           # pruebas unitarias (también en /tests/ desde el navegador)
node tests/ataques/ataques.mjs       # ataques con Chrome real; pasa la ruta de Chrome si no la encuentra
```

Repítelas antes de cada publicación. Si una prueba de ataque falla, no se publica.

## 6. Lo que no cubren estas pruebas

- No se usaron escáneres comerciales ni una prueba de penetración hecha por una persona.
- Solo se probó en Chrome. Firefox y Safari no se probaron con estos ataques; la CSP y el escapado son estándar en ellos.
- El PIN bloquea la pantalla, pero no cifra los datos guardados en el dispositivo. Está documentado en `SECURITY.md`.
