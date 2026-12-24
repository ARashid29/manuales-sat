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
- **Importaciones validadas:** los respaldos y presupuestos compartidos se validan y se limpian (ids, tipos, longitudes, claves peligrosas como `__proto__`). Los archivos tienen un límite de 10 MB.
- **CSV seguro:** al exportar, las celdas que empiezan con `=`, `+`, `-` o `@` se neutralizan para que Excel o Sheets no las ejecuten como fórmula.
- **Cifrado estándar:** los respaldos y presupuestos compartidos se cifran con AES-GCM de 256 bits; la llave se deriva de tu contraseña con PBKDF2-SHA256 (310,000 iteraciones). El PIN se guarda como hash PBKDF2 con sal y se compara en tiempo constante.

## Riesgos conocidos (y por qué)

- **El PIN bloquea la pantalla, no cifra los datos guardados.** Alguien con acceso al teléfono desbloqueado y conocimientos técnicos podría leer la base de datos del navegador. Protege tu teléfono con bloqueo del sistema. Los respaldos exportados sí van cifrados si pones contraseña.
- **Si olvidas la contraseña de un respaldo cifrado, no se puede recuperar.** Es intencional: nadie más tiene la llave.
- **GitHub Pages no permite encabezados HTTP propios**, por eso la CSP va en una etiqueta `<meta>` y no se puede usar `frame-ancestors` contra que otro sitio muestre la app dentro de un marco. El impacto es bajo: un sitio ajeno no puede leer tus datos, porque quedan aislados en el origen de la app.
- **Borrar los datos del navegador borra tus datos.** Haz respaldos; la app te recuerda cada 30 días.
