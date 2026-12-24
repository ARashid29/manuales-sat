# Manuales SAT 2026

Dos guías autocontenidas (un archivo HTML cada una) para hacer trámites ante el SAT sin contador. Se abren con doble clic, funcionan sin internet y no envían datos.

**Versión sencilla:** los manuales abren mostrando solo lo necesario (resumen, ficha, requisitos, pasos y avisos importantes). El resto queda en desplegables «Ver más…» y el botón «📖 Ver todo» los abre todos. Lo decide `generador/simple.js` a partir de la estructura de cada sección; las secciones que siempre se ven completas están en `COMPLETAS`.

**Celular, tableta y escritorio:** el diseño cambia solo según el ancho de pantalla. En celular (< 768 px) se ve una sección por pantalla, con barra inferior (Anterior · Índice · Buscar · Ajustes · Siguiente), tablas convertidas en tarjetas y memoria de la última sección. En tableta es una página continua con índice desplegable. En escritorio el índice queda fijo a la izquierda y, desde 1280 px, se agrega a la derecha el panel «En esta sección».

**Consulta en línea:** https://arashid29.github.io/manuales-sat/ (portada con los dos manuales).

| Archivo | Para quién |
|---|---|
| `Manual_SAT_Personas_Fisicas.html` | Personas físicas. Incluye la calculadora de nómina y prestaciones (lee XML de nómina, captura manual o depósito del banco). |
| `Manual_SAT_Pequenas_Empresas.html` | Personas morales en RESICO PM y Régimen General (< $35 M) y personas físicas con negocio. |

La especificación original está en `PROMPT_MANUALES_SAT.md`.

## Cómo se generan

Los HTML se arman desde `generador/` con Node.js (sin dependencias):

```
cd generador
node build.js .. all
```

- `m1/` y `m2/`: contenido de cada manual (una sección por archivo, en orden de nombre) y su `config.json` (tarifas y constantes 2026, con fuente).
- `common.css`, `common.js`, `template.html`: diseño, navegación, buscador y almacenamiento local.
- `nomina.js`: motor y pantalla de la calculadora de nómina; `mini.js`: calculadoras simples.
- `glos.json`: glosario compartido (`m2/glos.json` agrega términos de empresa).

El generador crea el índice, la navegación entre secciones y la lista de pendientes `[VERIFICAR]`, y avisa si hay enlaces internos rotos o ids duplicados.

## Actualizar cada año

Edita `m1/config.json` y `m2/config.json` (o el bloque `<script id="config">` dentro de cada HTML), actualiza los casos de prueba de la calculadora (`CASOS_PRUEBA` en `nomina.js` y la tabla de `m1/41-calculadora.html`) y vuelve a generar.
