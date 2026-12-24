# Publicar Mi Sueldo en tiendas (fase final)

La misma PWA se puede empaquetar para Google Play y App Store. Esta guía es para cuando decidas hacerlo; no es necesario para usar la app.

> Los costos y reglas de las tiendas cambian. Lo marcado [VERIFICAR] hay que confirmarlo en el sitio oficial antes de pagar.

## Antes de empezar (para ambas tiendas)

- La app publicada en HTTPS y funcionando sin internet (por ejemplo en GitHub Pages).
- Una política de privacidad pública: usa `privacidad.html` (queda en `https://TU-USUARIO.github.io/mi-sueldo/privacidad.html`).
- Un correo de contacto para la ficha de la tienda.
- Capturas de pantalla del celular (al menos 2), ícono de 512 × 512 (ya está en `icons/icon-512.png`) y una descripción corta y una larga.
- Decidir un identificador de paquete, por ejemplo `io.github.arashid29.misueldo`.

## Google Play con Bubblewrap (Trusted Web Activity)

Una TWA abre tu PWA a pantalla completa dentro de una app de Android. Las actualizaciones de la web llegan solas, sin volver a publicar.

### Requisitos

- Cuenta de desarrollador de Google Play: pago único de **25 USD** [VERIFICAR].
- Las cuentas personales nuevas deben hacer una **prueba cerrada con al menos 12 personas durante 14 días** antes de publicar en producción [VERIFICAR].
- Node.js 18 o superior. Bubblewrap descarga el JDK y el SDK de Android la primera vez.
- **Digital Asset Links:** el archivo `/.well-known/assetlinks.json` debe estar en la **raíz del dominio**. En GitHub Pages con un repo de proyecto (`usuario.github.io/mi-sueldo/`) no se puede poner en la raíz. Opciones:
  - Usar un dominio propio (por ejemplo `misueldo.mx`) apuntado a GitHub Pages o Netlify.
  - Publicar desde un repo llamado `ARashid29.github.io` (sitio de usuario, cuya raíz sí controlas).
  - Sin esto la app funciona, pero muestra la barra del navegador arriba.

### Pasos

1. Instala Bubblewrap:
   ```powershell
   npm install -g @bubblewrap/cli
   ```
2. En una carpeta nueva (fuera de este repo):
   ```powershell
   bubblewrap init --manifest https://TU-DOMINIO/manifest.json
   ```
   Responde: nombre, identificador de paquete, colores. Crea una **llave de firma** y guarda el archivo `.keystore` y sus contraseñas en un lugar seguro; sin ellos no podrás actualizar la app.
3. Compila:
   ```powershell
   bubblewrap build
   ```
   Genera `app-release-bundle.aab` (para Play) y un `.apk` para probar en tu teléfono.
4. Obtén la huella SHA-256:
   ```powershell
   bubblewrap fingerprint
   ```
   Crea `/.well-known/assetlinks.json` en la raíz de tu dominio con esa huella (Bubblewrap te da el contenido) y publícalo.
5. En Play Console: crea la app, llena la ficha, la clasificación de contenido, el formulario de **Seguridad de los datos** ("No se recopilan datos") y la política de privacidad. Sube el `.aab` a una prueba cerrada y luego a producción.
6. Para actualizar el contenido basta con publicar la web. Solo vuelves a compilar si cambias el ícono, el nombre o el identificador.

## App Store con Capacitor

Capacitor empaqueta la web dentro de una app nativa de iOS.

### Requisitos

- Una **Mac** con Xcode actualizado.
- **Apple Developer Program: 99 USD al año** [VERIFICAR].
- Apple revisa que la app aporte más que un sitio web (guía 4.2, "funcionalidad mínima"). Mi Sueldo funciona sin conexión y tiene muchas funciones locales, lo cual ayuda, pero la aprobación no está garantizada.

### Pasos

1. En una carpeta nueva:
   ```powershell
   npm init -y
   npm install @capacitor/core @capacitor/cli @capacitor/ios
   npx cap init "Mi Sueldo" io.github.arashid29.misueldo --web-dir www
   ```
2. Copia los archivos de la app (index.html, manifest.json, sw.js, css, js, config, icons) a `www/`.
3. Agrega iOS y abre Xcode:
   ```powershell
   npx cap add ios
   npx cap open ios
   ```
4. En Xcode: elige tu equipo de firma, el ícono (App Icon de 1024 × 1024 sin transparencia) y prueba en un iPhone.
5. Notas técnicas:
   - Dentro de Capacitor el service worker no es necesario (los archivos ya van en la app). Puedes dejarlo; si da problemas, evita registrarlo cuando `window.Capacitor` exista.
   - IndexedDB funciona dentro de la app y los datos no se borran como en Safari.
   - El dictado por voz puede no estar disponible en el WebView de iOS; la app oculta el botón si no hay soporte.
   - Cada vez que cambies la web, copia de nuevo a `www/`, corre `npx cap sync` y publica una nueva versión.
6. Product › Archive › Distribute App › App Store Connect.
7. En App Store Connect: llena la ficha, las capturas, la **etiqueta de privacidad** ("Datos no recopilados"), el enlace a la política de privacidad y envía a revisión.

## Política de privacidad lista para publicar

Está en `privacidad.html` (página publicable). Texto base:

---

**Política de privacidad de Mi Sueldo**

Última actualización: 24 de diciembre de 2026.

Mi Sueldo es una herramienta para organizar tus finanzas personales. Funciona por completo en tu dispositivo.

1. **Datos que capturas.** Sueldo, movimientos, cuentas, metas, deudas y ajustes se guardan solo en el almacenamiento local de tu dispositivo (IndexedDB). No tenemos servidores que los reciban.
2. **No recopilamos datos.** La app no crea cuentas, no usa cookies de rastreo, no tiene analítica, publicidad ni SDK de terceros, y no envía información a internet.
3. **Respaldos y archivos compartidos.** Cuando exportas un respaldo o compartes tu presupuesto, se genera un archivo en tu dispositivo, cifrado con la contraseña que tú eliges (AES-GCM). Tú decides dónde guardarlo o a quién enviarlo.
4. **Micrófono.** Si usas el registro por voz, el navegador o el sistema operativo convierten tu voz en texto. Ese servicio puede procesarse según las políticas de Google o Apple. La app solo recibe el texto y no guarda audio.
5. **Permisos.** La app solo pide micrófono (opcional) y acceso a archivos cuando eliges importar o exportar.
6. **Borrar tus datos.** Puedes borrar todo en Más › Respaldo › "Borrar todos mis datos", o desinstalando la app.
7. **Menores de edad.** La app no está dirigida a menores de 13 años y no recopila datos de nadie.
8. **Cambios.** Si esta política cambia, se publicará en esta misma página con su fecha.
9. **Contacto.** [Escribe aquí tu correo de contacto]

Herramienta informativa; no es asesoría financiera ni fiscal.
