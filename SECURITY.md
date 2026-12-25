# Seguridad

## Alcance

- **Portal de la raíz** (`index.html`): sin scripts ni service worker; CSP `default-src 'none'`, con `media-src 'self'` solo para el video tutorial `video/instalar-apps.mp4`, que se sirve desde el mismo sitio (sin YouTube ni otros servicios que rastreen) y solo se descarga si el usuario lo abre. Las redirecciones `Manual_*.html` solo cargan `redirigir.js` (mismo origen) para conservar el `#ancla`.
- **`manuales-sat/`** (guías SAT: `personas/`, `empresas/`): lo descrito en este documento.
- **`manual-inversion/`** («Invertir sin miedo», PWA propia con id y scope `./`): mismo criterio que las guías SAT (misma CSP, sin scripts en línea, sin envío de datos, claves `isvm-` en `localStorage`); lo genera `manuales-sat/generador/`.
- **`mi-sueldo/`**: tiene su propia política en [mi-sueldo/SECURITY.md](mi-sueldo/SECURITY.md).
- **`mis-documentos/`**: tiene su propia política y revisión en [mis-documentos/SECURITY.md](mis-documentos/SECURITY.md).

## Cómo reportar una falla

Si encuentras una vulnerabilidad (por ejemplo, una forma de inyectar código en las páginas o de obtener datos de otra persona), repórtala en privado con **GitHub → pestaña Security → «Report a vulnerability»** de este repositorio. No abras un issue público con los detalles. Respuesta esperada: en 7 días.

## Qué datos maneja el sitio

- No hay servidor propio, cuentas, contraseñas, rastreo, analítica ni anuncios. No se envía ningún dato a ningún lado (`connect-src 'self'` y sin peticiones externas).
- Lo que escribes en las calculadoras, las casillas marcadas y las preferencias se guardan solo en tu navegador (`localStorage`), con prefijo por guía (`msat-pf`, `msat-pyme`, `isvm-`). Cada guía tiene el botón «Borrar mis datos».
- Los XML de nómina que abre la calculadora se leen en el propio navegador (no se suben), con límite de tamaño, y su contenido se pinta como texto (escapado).

## Revisión de seguridad registrada (24/12/2026, conversión a PWA)

| Punto | Estado |
|---|---|
| Inyección (XSS) | Todo dato del usuario o de archivos importados se pinta con `textContent` o escapado; sin `innerHTML` con datos externos; sin atributos `on*` (el generador falla si aparece uno). CSV exportado: celdas que empiezan con `= + - @` se neutralizan. |
| CSP | Por `<meta>` en cada página: `default-src 'none'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'`. Sin scripts en línea ni CDN. |
| Secretos | Sin tokens, llaves ni datos personales en el código. |
| Dependencias | Ninguna (Node solo para generar; los íconos se rasterizan sin librerías). |
| Service worker | Solo cachea archivos del mismo origen y de su propia carpeta; borra cachés viejas de su guía; no intercepta otros orígenes. |
| Privacidad | Sin rastreo; `referrer` desactivado en la portada. |

## Revisión registrada (25/12/2026, manuales SAT e Invertir sin miedo: pestañas y vista por sección)

- Pestañas, filas plegables y filtro del glosario se arman con APIs del DOM (`textContent`, `setAttribute`); el único `innerHTML` nuevo (navegación Anterior/Siguiente de Invertir) escapa los títulos.
- La pestaña elegida se guarda en `localStorage` del propio dispositivo. Sin red, sin dependencias nuevas y la CSP no cambió.
- Sin JavaScript o al imprimir se muestra todo el contenido.

## Riesgos conocidos que no se pueden eliminar

- **GitHub Pages no permite cabeceras HTTP propias**: la CSP va en `<meta>`, por lo que no se puede usar `frame-ancestors` (otra página podría mostrar la guía dentro de un marco). Como el sitio no tiene sesiones ni acciones sensibles, el impacto es bajo.
- **Mismo origen para todos los proyectos** (`arashid29.github.io`): comparten `localStorage` con los demás proyectos de esa cuenta de GitHub Pages. Se mitiga con prefijos de clave y sin guardar datos sensibles.
- `style-src-attr 'unsafe-inline'` permite atributos `style` (necesarios para colores y anchos calculados); no permite ejecutar código.
