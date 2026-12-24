# Manuales SAT 2026

Tres guías gratuitas (dos del SAT y una de inversión). Cada una es una **app web instalable (PWA) independiente** en su propia carpeta (la de inversión vive en `../manual-inversion/`, en la raíz del repo): se instala por separado, funciona sin internet y no envía datos.

**Versión sencilla:** los manuales abren mostrando solo lo necesario (resumen, ficha, requisitos, pasos y avisos importantes). El resto queda en desplegables «Ver más…» y el botón «Ver todo» los abre todos. Lo decide `generador/simple.js` a partir de la estructura de cada sección; las secciones que siempre se ven completas están en `COMPLETAS`.

**Celular, tableta y escritorio:** el diseño cambia solo según el ancho de pantalla. En celular (< 768 px) se ve una sección por pantalla, con barra inferior (Anterior · Índice · Buscar · Ajustes · Siguiente), tablas convertidas en tarjetas y memoria de la última sección. En tableta es una página continua con índice desplegable. En escritorio el índice queda fijo a la izquierda y, desde 1280 px, se agrega a la derecha el panel «En esta sección».

**Consulta en línea:** https://arashid29.github.io/proyectos/manuales-sat/ (portada con las 3 guías).

**Instalar como app:** en Chrome o Edge (Android o computadora) abre la guía y toca «Instalar app»; en iPhone o iPad, Safari → Compartir → «Agregar a pantalla de inicio». Cada guía tiene su propio `manifest.json`, `sw.js` (caché sin conexión, versión = hash del contenido) e íconos. Diseño minimalista con íconos de Material Icons (Google, Apache 2.0), sin emojis en la interfaz.

| Carpeta (app) | Para quién |
|---|---|
| `personas/` | Personas físicas. Incluye la calculadora de nómina y prestaciones (lee XML de nómina, captura manual o depósito del banco). |
| `empresas/` | Personas morales en RESICO PM y Régimen General (< $35 M) y personas físicas con negocio. |
| `../manual-inversion/` | «Invertir sin miedo»: guía educativa de inversión para principiantes (CETES, SOFIPOs, ETFs, AFORE/PPR, FIBRAs, cripto, impuestos y simuladores). |

Las direcciones viejas (`Manual_SAT_Personas_Fisicas.html`, `Manual_SAT_Pequenas_Empresas.html`) son páginas que redirigen a la carpeta nueva conservando el `#ancla`. Todo el sitio (portada, carpetas y redirecciones) lo genera `generador/`: no edites a mano lo generado.

La especificación original está en `PROMPT_MANUALES_SAT.md`.

## Cómo se generan

El sitio se arma desde `generador/` con Node.js (sin dependencias):

```
cd generador
node build.js .. all
```

- `m1/` y `m2/`: contenido de cada manual (una sección por archivo, en orden de nombre) y su `config.json` (tarifas y constantes 2026, con fuente).
- `common.css`, `common.js`, `template.html`: diseño, navegación, buscador y almacenamiento local.
- `nomina.js`: motor y pantalla de la calculadora de nómina; `mini.js`: calculadoras simples.
- `glos.json`: glosario compartido (`m2/glos.json` agrega términos de empresa).
- `inv/Manual_Inversion.html`: fuente de «Invertir sin miedo» (un solo archivo que se puede abrir con doble clic para editar); el generador separa su CSS y JS y lo publica en `../manual-inversion/`.
- `pwa/`: empaquetado como app (`empaquetar.js`: manifest, service worker, CSP y emojis → íconos; `iconos.js`: íconos PNG y CSS a partir de `material-icons.json`, sin dependencias; `registro.js`: aviso «Hay una versión nueva» y botón «Instalar app»; capas de estilo minimalista).
- Objetivos sueltos: `node build.js .. m1`, `m2`, `inv` o `portada`.

El generador crea el índice, la navegación entre secciones y la lista de pendientes `[VERIFICAR]`, y avisa si hay enlaces internos rotos o ids duplicados.

## Actualizar cada año

Edita `m1/config.json` y `m2/config.json` (o el bloque `<script id="config">` dentro de cada HTML), actualiza los casos de prueba de la calculadora (`CASOS_PRUEBA` en `nomina.js` y la tabla de `m1/41-calculadora.html`) y vuelve a generar. Al regenerar cambia la versión del service worker y quien tenga la app instalada verá «Hay una versión nueva · Actualizar».

Seguridad: ver `SECURITY.md`.
