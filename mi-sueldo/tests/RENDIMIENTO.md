# Rendimiento de Mi Sueldo

## Medición automática (escritorio)
```
node mi-sueldo/tests/rendimiento.mjs 20000
```
Con `--respaldo archivo.json` además guarda ese perfil como respaldo para probarlo en un teléfono.
Crea un perfil ficticio (20 000 movimientos, 9 cuentas) y mide las funciones más pesadas. No toca datos reales.

Resultados v1.15.0 en una laptop con Node 22 (antes → después de la fase 5):

| Operación | Antes | Después |
|---|---|---|
| Preparar el perfil para guardar (a centavos) | 93 ms | 11 ms |
| Abrir el perfil (convertir y validar) | 356 ms | 52 ms |
| Abrir en Chrome con IndexedDB y descifrado | 420 ms | 155 ms |
| Guardar en Chrome (cifrar y escribir) | 80–120 ms | 70–100 ms |
| Resumen del periodo, saldos, alertas | < 11 ms cada uno | igual |

Qué se cambió:
- La conversión a centavos ya no clona todo el perfil (`structuredClone`) ni borra campos con `delete`; copia solo los objetos que cambian.
- Al abrir un perfil ya migrado no se hace la copia de respaldo (solo hace falta al migrar del esquema 1).
- `tipar` (validación de números y fechas) usa `Object.keys` y recorre arreglos por índice: en Chrome `for…in` era ~12 veces más lento.
- La lista de movimientos pinta de 300 en 300 (botón «Ver más»); antes una búsqueda podía pintar miles de filas.

## Protocolo manual en Android (no se puede automatizar aquí)
Usa un teléfono de gama media y datos ficticios, nunca un perfil real.
1. Genera un respaldo ficticio: `node mi-sueldo/tests/rendimiento.mjs 20000 --respaldo prueba-20000.json`. Pásalo al teléfono y, en un perfil nuevo de la app (Más › Perfiles), restáuralo en Más › Respaldo.
2. Conecta el teléfono por USB y abre `chrome://inspect` en la computadora; elige la pestaña de la app.
3. En la pestaña Performance graba: recarga la app (apertura), registra un gasto (guardado) y busca un texto común (lista larga).
4. Anota: tiempo hasta ver Inicio, duración de la tarea larga al guardar y al buscar. Meta: apertura < 1.5 s, guardar < 300 ms, sin tareas de más de 200 ms al escribir en la búsqueda.
5. Repite con 5 000 movimientos (uso típico de varios años) y guarda los números en esta tabla.

| Teléfono | Movimientos | Apertura | Guardar | Búsqueda | Fecha |
|---|---|---|---|---|---|
| (pendiente) | | | | | |
