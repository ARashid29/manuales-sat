# Mi Sueldo

App web progresiva (PWA) en español de México para gestionar tu sueldo y tus finanzas personales.

- Se instala en Android (Chrome › "Instalar app") y en iPhone (Safari › Compartir › "Agregar a inicio").
- Funciona 100 % sin internet después de la primera carga.
- Sin servidor, sin cuentas y sin rastreo: los datos viven solo en el dispositivo (IndexedDB).
- HTML, CSS y JavaScript sin compilar (módulos ES), sin frameworks ni CDN. Gráficas en SVG propio.

> Herramienta informativa; no es asesoría financiera ni fiscal.

## Funciones

| # | Función | Dónde |
|---|---|---|
| 1 | Bienvenida en 3 pasos (sueldo y periodicidad, bruto/neto, objetivo) | `js/vistas/bienvenida.js` |
| 2 | Calculadora bruto ↔ neto 2026 (ISR Art. 96, subsidio para el empleo, IMSS) con desglose | `js/fiscal.js`, `config/2026.json` |
| 3, 12 | Presupuesto 50/30/20 editable, por categoría y por periodo de pago (modo quincena) | `js/presupuesto.js`, `js/periodos.js` |
| 4 | Movimientos en ≤ 3 toques, recurrentes, editar, borrar y buscar | `js/vistas/movimientos.js` |
| 5, 17 | Tablero: lo que queda hasta el pago, gasto por día, semáforo, tendencia de 6 meses y alertas suaves | `js/vistas/inicio.js`, `js/alertas.js` |
| 6 | Metas con aportación sugerida por periodo y fondo de emergencia | `js/vistas/metas.js` |
| 7 | Deudas: bola de nieve vs avalancha, aviso de más de 30 % del ingreso | `js/vistas/deudas.js` |
| 8 | Próximos pagos y exportación a calendario (.ics) | `js/vistas/recordatorios.js`, `js/ics.js` |
| 9, 25 | Respaldo JSON cifrado (AES-GCM + PBKDF2), CSV, recordatorio mensual y "Borrar todos mis datos" | `js/vistas/respaldo.js`, `js/cripto.js` |
| 10 | Bloqueo con PIN (hash PBKDF2 con salt) | `js/vistas/seguridad.js` |
| 11 | Aprende: 5 microguías | `js/aprende.js` |
| 13 | Cuentas: efectivo, débito y crédito (corte, límite y pago para no generar intereses) | `js/vistas/cuentas.js` |
| 14 | Registro por voz (Web Speech API, es-MX) | `js/voz.js` |
| 15 | Atajos del manifest y guía para Atajos de iPhone (`?accion=gasto`) | `manifest.json`, `js/vistas/ayuda.js` |
| 16 | Gastos hormiga y suscripciones ("te cuesta $X al año") | `js/hormiga.js` |
| 18 | Simulador "¿y si…?" | `js/vistas/simulador.js` |
| 19 | Importar estado de cuenta CSV (mapeo, categorías que aprenden, duplicados) | `js/csv.js`, `js/vistas/importar.js` |
| 20 | Retos de ahorro con rachas y logros | `js/retos.js` |
| 21 | Aguinaldo, PTU y prima vacacional con plan sugerido | `js/prestaciones.js` |
| 22 | Comparador de ahorro (CETES, cuenta de ahorro, AFORE) | `js/vistas/comparador.js` |
| 23 | Calculadora de crédito | `js/vistas/credito.js` |
| 24 | Pareja y familia: perfiles, presupuesto compartido cifrado, quién le debe a quién | `js/familia.js` |
| 26 | Marca personalizable | `config/marca.json` |
| 27 | Guía para publicar en tiendas | `docs/tiendas.md` |

## Diseño y modos de uso

- **Móvil** (menos de 600 px): una columna, barra de navegación inferior y botón **+** al alcance del pulgar.
- **Tablet** (600 a 1023 px): tarjetas en dos columnas.
- **Escritorio** (1024 px o más): barra lateral con accesos rápidos (Cuentas, Próximos pagos, Calculadora, Respaldo, Ajustes), contenido en 2 o 3 columnas, diálogos centrados, estados hover y atajos de teclado: **N** registrar, **1 a 5** secciones, **M** cambiar de modo.
- **Modo simple**: solo lo esencial (cuánto te queda, las 3 categorías que necesitan atención, registrar). Las herramientas avanzadas se ocultan.
- **Modo detallado**: todas las herramientas y recuadros **«Por qué»** que explican cada cifra: cómo se calcula lo que te queda, el ISR y el IMSS, la regla 50/30/20, la simulación de deudas, la aportación a metas, el fondo de emergencia y el pago de un crédito.
- El modo se elige en la bienvenida y se cambia con el botón de la barra superior, en Ajustes o con la tecla M.

Se revisó sin desbordes horizontales en 320, 375, 768, 1024 y 1440 px, en ambos modos.

### Íconos
La interfaz usa [Material Symbols](https://github.com/google/material-design-icons) de Google (estilo Outlined, grosor 300), con licencia Apache 2.0 (`icons/LICENCIA-material-symbols.txt`). Se guardaron dentro de la app en un solo archivo, `icons/simbolos.svg`, sin CDN ni fuentes externas; cada SVG se revisó para que solo tenga trazos. Para usar uno: `<svg class="mi" aria-hidden="true"><use href="icons/simbolos.svg#nombre"></use></svg>`.

## Dónde está publicada

- **App:** https://arashid29.github.io/proyectos/mi-sueldo/
- **Código:** https://github.com/ARashid29/proyectos (carpeta `mi-sueldo/`, junto con los demás proyectos personales).
- Este repo local se integra allá con `git subtree`, desde un clon de `ARashid29/proyectos` con la cuenta ARashid29:
  `git subtree pull --prefix=mi-sueldo <ruta-a-este-repo> main -m "Actualiza Mi Sueldo"` y luego `git push`.
- Antes de cada publicación: sube `VERSION` en `sw.js` y corre `node tests/correr-node.mjs` y `node tests/ataques/ataques.mjs`.

## Seguridad

Revisión hecha antes de publicar; detalles y cómo reportar fallas en [SECURITY.md](SECURITY.md). Método, resultados y cómo repetir las pruebas de ataque: [docs/pruebas-seguridad.md](docs/pruebas-seguridad.md) (`node tests/ataques/ataques.mjs`). Resumen: CSP estricta sin scripts en línea, cero dependencias, escapado de todo dato al pintarlo, saneo de archivos importados (límite de 10 MB), CSV sin fórmulas ejecutables, cifrado AES-GCM + PBKDF2 y sin rastreo.

## Estructura

```
index.html          Página única de la app
manifest.json       Manifest de la PWA (íconos, atajos)
sw.js               Service worker (caché offline y aviso de versión nueva)
privacidad.html     Política de privacidad publicable
css/app.css         Estilos (claro/oscuro, accesibles)
js/                 Módulos por función (lógica pura) y js/vistas/ (pantallas)
config/2026.json    Tarifas fiscales y tasas con fuente, fecha y marca [VERIFICAR]
config/marca.json   Nombre, logo, colores y prestaciones internas
icons/              192, 512, maskable y apple-touch-icon
tests/              Pruebas sin dependencias (index.html) y CSV de ejemplo
tools/              Generador de íconos (Node, opcional)
docs/tiendas.md     Google Play (Bubblewrap/TWA) y App Store (Capacitor)
```

## Probar en tu computadora

La instalación y el service worker necesitan HTTPS o `localhost`. Desde esta carpeta:

```powershell
npx serve .
```

Abre la dirección que muestra (por ejemplo `http://localhost:3000`). Para probar sin internet: en Chrome abre DevTools › Application › Service Workers › marca "Offline" y recarga.

Pruebas:

- En el navegador: abre `/tests/` (por ejemplo `http://localhost:3000/tests/`).
- Con Node 20 o superior: `node tests/correr-node.mjs`

## Publicar gratis

### GitHub Pages

1. Crea un repositorio y sube esta carpeta (la raíz del repo debe tener `index.html`).
2. En GitHub: Settings › Pages › Build and deployment › Source: "Deploy from a branch", rama `main`, carpeta `/ (root)`.
3. En unos minutos queda en `https://TU-USUARIO.github.io/NOMBRE-DEL-REPO/`.

En cuentas gratuitas, GitHub Pages requiere que el repositorio sea público. Todas las rutas son relativas, así que funciona dentro de una subcarpeta. El archivo `.nojekyll` evita que GitHub procese los archivos.

### Netlify

1. Entra a app.netlify.com › "Add new site" › "Deploy manually".
2. Arrastra esta carpeta. Netlify da una dirección HTTPS al instante.

### Publicar una versión nueva

1. Haz tus cambios.
2. Sube el número de `VERSION` en `sw.js` (por ejemplo `v1.0.1`). Si agregas archivos, añádelos a la lista `ARCHIVOS`.
3. Publica. Quien tenga la app abierta verá "Hay una versión nueva" con el botón Recargar.

## Versión para una empresa (marca)

Edita `config/marca.json`:

- `nombre`, `nombreCorto`: aparecen en el encabezado y el título.
- `logo`: ruta a una imagen (por ejemplo `icons/logo-empresa.png`) o `null`.
- `colores.primario` (modo claro) y `colores.primarioOscuro` (modo oscuro). Revisa que el contraste sea AA.
- `prestacionesInternas`: pon `"mostrar": true` y llena los elementos. Aparecen en la pestaña Más.

Cambia también `name`, `short_name` y `theme_color` en `manifest.json`, y los íconos de `icons/` (puedes adaptar `tools/generar-iconos.mjs`). Sube `VERSION` en `sw.js`.

## Actualizar las tarifas cada año

Todo está en `config/2026.json`: UMA, salario mínimo, tarifa ISR mensual, subsidio para el empleo, cuotas IMSS, prestaciones y tasas del comparador. Para otro año, copia el archivo, actualiza valores y fuentes, cambia la ruta en `js/app.js` y en `sw.js`, y ajusta las pruebas de `tests/pruebas.js`.

## Datos marcados [VERIFICAR]

Se muestran al usuario como estimación.

- Tarifa ISR mensual 2026 (Anexo 8 RMF 2026): se confirmaron los renglones 1 y 2. Los demás se calcularon con los límites publicados.
- Subsidio para el empleo 2026: 15.02 % de la UMA mensual y tope de $11,492.66. En enero se aplicó 15.59 % de la UMA 2025.
- Salario mínimo 2026: $315.04 general y $440.87 en la frontera norte.
- Tasas del comparador (CETES 7 %, cuenta de ahorro 4 %, AFORE 8 %) y retención de ISR sobre intereses (0.9 % anual).
- Costos de cuentas de desarrollador en tiendas (Google Play $25 USD una vez, Apple $99 USD al año).

Confirmado: UMA 2026 de $117.31 diarios (INEGI, DOF 09/01/2026) y cuotas obreras del IMSS (LSS).

## Simplificaciones del cálculo

- El ISR se calcula con la tarifa mensual. Los pagos semanales, catorcenales o quincenales se convierten a su equivalente mensual (30.4 días) y luego de regreso.
- IMSS: el salario base de cotización usa el factor de integración mínimo de ley (1.0493). Si tu empresa da más prestaciones, tu SBC será mayor.
- No incluye INFONAVIT, FONACOT, pensión alimenticia, caja de ahorro ni otras deducciones.
- Aguinaldo, PTU y prima vacacional: el ISR se estima con el método del Art. 96 (se suma el gravado al ingreso del mes).

## Limitaciones conocidas

- **Notificaciones:** no hay notificaciones push porque no hay servidor. Los avisos aparecen dentro de la app, y los pagos se pueden exportar al calendario (.ics). En iPhone, las notificaciones web requieren servidor y iOS 16.4 o superior.
- **Almacenamiento en iPhone:** Safari puede borrar datos de sitios que no se usan en semanas. La app instalada en inicio está más protegida, pero conviene respaldar (la app recuerda hacerlo cada mes).
- **Voz:** depende del navegador. En Chrome para Android funciona y puede requerir internet para el reconocimiento. Si no hay soporte, el botón se oculta.
- **Atajo de iPhone:** abre la dirección en Safari, no dentro de la app instalada.
- **Compartir presupuesto:** se hace con un archivo cifrado o un código de texto cifrado (no QR, porque el presupuesto no cabe bien en un QR).
- **PIN:** no cifra los datos; evita miradas casuales. El respaldo sí va cifrado.

## Privacidad

Ver `privacidad.html`. La app no recopila, no envía y no comparte datos.
