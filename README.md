# Proyectos de ARashid29

Sitio publicado: https://arashid29.github.io/proyectos/

| Carpeta | Proyecto | Dirección |
|---|---|---|
| `manuales-sat/` | Manuales SAT 2026: personas físicas y pequeñas empresas (cada guía es una app instalable) | https://arashid29.github.io/proyectos/manuales-sat/ |
| `manual-inversion/` | «Invertir sin miedo»: guía para empezar a invertir (app instalable; la genera `manuales-sat/generador/`) | https://arashid29.github.io/proyectos/manual-inversion/ |
| `mi-sueldo/` | Mi Sueldo: app para manejar tu sueldo y tus finanzas personales | https://arashid29.github.io/proyectos/mi-sueldo/ |
| `mis-documentos/` | Mis Documentos: unir, dividir, comprimir, firmar, proteger, comparar y tachar PDF, escanear, OCR y facturas XML a PDF (app instalable, sin servidor) | https://arashid29.github.io/proyectos/mis-documentos/ |

Reglas del repositorio:
- Cada proyecto vive en su propia carpeta, con su propio `manifest.json` (`id`, `start_url` y `scope` = `./`) y, si tiene, su propio service worker y nombre de caché.
- La raíz es solo un portal (`index.html`): sin manifest ni service worker, con CSP y sin scripts en línea.
- Los `Manual_*.html` de la raíz solo redirigen a las direcciones nuevas de las guías.
- Seguridad: ver [SECURITY.md](SECURITY.md).
