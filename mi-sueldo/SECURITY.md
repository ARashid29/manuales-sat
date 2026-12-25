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
- **Importaciones validadas:** los respaldos y presupuestos compartidos se validan contra un esquema (tipos, fechas, ids, longitudes, límites por colección y claves peligrosas como `__proto__`) **antes** de reemplazar tus datos. Los archivos tienen un límite de 10 MB.
- **Bloqueo con PIN:** cierra cualquier ventana abierta, y la espera tras 5 intentos fallidos sigue aunque se recargue la página; crece hasta 1 hora.
- **Pruebas:** cada defensa se comprueba con pruebas de ataque automáticas antes de publicar. Por seguridad, esas pruebas no se publican.
- **CSV seguro:** al exportar, las celdas que empiezan con `=`, `+`, `-` o `@` se neutralizan para que Excel o Sheets no las ejecuten como fórmula.
- **Cifrado estándar:** los respaldos y presupuestos compartidos se cifran con AES-GCM de 256 bits; la llave se deriva de tu contraseña con PBKDF2-SHA256 (310,000 iteraciones). El PIN se guarda como hash PBKDF2 con sal y se compara en tiempo constante.

## Riesgos conocidos (y por qué)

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

## Revisión registrada (25/12/2026, v1.7.0: más periodicidades y frecuencias)
- Nuevos valores de periodicidad y de frecuencia validados contra listas cerradas al importar un respaldo (los desconocidos se corrigen). Sin red, sin dependencias y la CSP no cambió. Pruebas: 66/66 y 16/16 ataques bloqueados.
