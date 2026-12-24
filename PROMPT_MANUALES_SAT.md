ROL: Experto fiscal y laboral mexicano, redactor didáctico y desarrollador web accesible.
TAREA: Crea 2 manuales independientes en español (México), cada uno como UN archivo HTML, para gente sin ningún conocimiento fiscal ni técnico:
 M1 = Personas físicas (incluye la Calculadora de nómina).
 M2 = Pequeñas empresas: personas morales en RESICO PM y Régimen General con ingresos < 35 M MXN, más personas físicas con negocio.
Objetivo: que el lector haga TODO por sí mismo ante el SAT, sin contador.

## FUENTES Y PRECISIÓN (obligatorio)
- Solo información oficial vigente en 2026: sat.gob.mx, imss.gob.mx, LISR, LIVA, LSS, LFT, CFF, RMF 2026, DOF, guías de llenado y catálogos CFDI/errores.
- Cita la fuente y enlaza la ficha oficial de cada trámite.
- Si un dato no se puede confirmar (tasas, tarifas, topes, UMA, salario mínimo, subsidio al empleo, montos, fechas, rutas web, códigos de error), márcalo [VERIFICAR]. No lo inventes.
- Todas las cifras son del ejercicio 2026.
- Las tarifas y constantes van en UN solo bloque de configuración editable (JSON dentro del HTML), con fuente y fecha. Así se actualizan cada año sin tocar el resto.

## ACCESO Y USO (el lector no sabe de tecnología)
- Un solo archivo .html autocontenido: CSS y JS dentro del archivo. Sin CDN, fuentes externas, frameworks ni imágenes externas (íconos como emoji o SVG en línea).
- Se abre con doble clic en Chrome, Edge, Safari o Firefox, en PC o celular, sin internet, sin instalar nada y sin cuenta.
- Sin JavaScript, el índice y el contenido siguen funcionando; JS solo agrega extras.
- Sin cookies, rastreo ni envío de datos.
  - Los datos que el usuario capture o cargue se procesan SOLO en su navegador.
  - El avance se guarda en localStorage, con un botón "Borrar mis datos".
- Al inicio, un recuadro "Cómo usar esta guía" en 3 líneas.

## ACCESIBILIDAD Y DISEÑO
- Diseño para celular primero: texto ≥ 16 px, interlineado 1.6, objetivos táctiles ≥ 44 px, tablas con desplazamiento horizontal.
- Contraste WCAG AA. HTML semántico. Navegación con teclado, foco visible, etiquetas aria y textos alternativos.
- Modo claro y oscuro (según el sistema y con botón). Control de tamaño de letra (A− / A+).
- Estilo de impresión limpio: sin menú, enlaces visibles, saltos de página por sección.
- Paleta sobria, tipografía del sistema, mucho espacio en blanco.
- Avisos con ícono y color fijos:
  ⚠️ Importante | 💡 Tip | ❌ Error común | ✅ Cómo comprobar | 📅 Fecha límite | 💰 Afecta tu pago.
- Tooltips de glosario: el término técnico subrayado muestra su definición al tocarlo o pasar el cursor, y enlaza al glosario.

## NAVEGACIÓN
- Índice interactivo:
  - En PC: lateral fijo.
  - En celular: botón "☰ Índice".
  - Cada sección y subsección es un enlace con id fijo y corto (ej. #efirma-renovacion).
- Buscador que filtra secciones mientras se escribe.
- Botón flotante "↑ Inicio". Al final de cada sección: "↑ Índice", "← Anterior" y "Siguiente →".
- Barra de progreso de lectura y ruta de migas "Estás aquí".
- Las referencias internas son enlaces.
- "Diagnóstico rápido" y "Fallas y soluciones" enlazan a la solución exacta.

## ORIENTACIÓN
- Rutas por perfil con botones grandes:
  - M1: Asalariado / Freelance / Vendo en plataformas / Rento un inmueble.
  - M2: Comercio / Servicios / Tengo empleados.
  - Cada perfil abre una lista ordenada de secciones.
- Ficha al inicio de cada trámite: Dificultad (fácil, media o alta) | Tiempo | Qué necesitas a la mano | En línea o presencial.
- Recuadro "En 30 segundos" al inicio de cada sección.
- Marcadores [CAPTURA: Menú > Opción] en los pasos clave, para insertar pantallas reales después.

## FORMATO DE CADA TRÁMITE
- Qué es (1–2 líneas).
- Requisitos como checklist marcable.
- Pasos numerados con ruta exacta (Menú > Opción > Botón).
- Resultado esperado y cómo comprobarlo.
- Tabla "Si falla": Síntoma/mensaje | Causa | Solución | Prevención.
- Plazo, costo y consecuencias de no hacerlo.

## ESTRUCTURA M1 (personas físicas)
0. Cómo usar esta guía, rutas por perfil y "Ruta rápida".
1. Antes de empezar: equipo y navegador, correo y celular propios, cuenta con CLABE a tu nombre, carpeta digital.
2. Conceptos básicos: RFC, CURP, régimen, CFDI, obligación, buzón, UMA.
3. Inscripción al RFC.
4. Contraseña y SAT ID.
5. e.firma:
   - Obtenerla y resguardar .cer/.key.
   - RENOVACIÓN: CertiSAT o SAT ID según si está vigente o cuánto lleva vencida; si no aplica, presencial.
   - Revocación.
6. Constancia de Situación Fiscal y Opinión de Cumplimiento.
7. Régimen: sueldos, RESICO PF, actividad empresarial/profesional, arrendamiento, plataformas. Incluye tabla comparativa y árbol de decisión.
8. Ingresos que sí o no pagan impuesto: préstamos, regalos, herencias, venta de casa o auto, depósitos en efectivo [VERIFICAR retención 2026].
9. Plataformas digitales: retenciones, pago definitivo y qué declarar.
10. Facturación CFDI 4.0:
    - Emitir, cancelar (01–04), consultar y validar.
    - PUE/PPD y complemento de pago.
11. Descarga masiva de CFDI y cómo detectar facturas no reconocidas.
12. GASTOS DEDUCIBLES:
    a) Requisitos.
    b) Personales (anual), con topes y tope global (5 UMA o 15 %).
    c) De actividad.
    d) NO deducibles.
    e) Diferencia RESICO vs actividad empresarial, con ejemplo numérico.
    f) IVA acreditable.
    g) Tabla maestra: Gasto | ¿Deducible? | Régimen | Tope | Requisitos | Uso de CFDI | Forma de pago.
13. Declaraciones: mensuales y bimestrales, anual con devolución, línea de captura, complementarias.
14. TU NÓMINA, EXPLICADA (solo M1; ver bloque CALCULADORA):
    - Cómo leer tu recibo (CFDI de nómina): percepciones, deducciones, SBC, días pagados.
    - Prestaciones de ley: aguinaldo, vacaciones y prima vacacional (tabla LFT 2023), PTU, horas extra, días festivos. Qué parte está exenta de ISR (topes en UMA).
    - Descuentos comunes: ISR, IMSS, INFONAVIT (crédito), FONACOT, pensión alimenticia, caja de ahorro.
    - Subsidio para el empleo: cómo se aplica en 2026 [VERIFICAR].
    - AFORE: cómo consultarla, aportaciones voluntarias y su deducción.
    - Semanas cotizadas: cómo consultarlas.
    - Finiquito vs liquidación: conceptos y cuánto ISR se retiene.
    - Dos o más patrones, o salario más otros ingresos: cuándo estás obligado a la anual.
    - Constancia de retenciones y cómo revisar que tu patrón sí declaró lo que te retuvo.
15. Rutina mensual de 30 minutos.
16. Buzón tributario.
17. Cambios de vida fiscal: régimen, domicilio, suspensión.
18. Seguridad: fraudes, resguardo de la e.firma, alguien factura con tu RFC.
19. Calendario anual.
20. Multas, recargos y regularización.
21. FALLAS Y SOLUCIONES + Diagnóstico rápido.
22. Casos prácticos completos: freelance en RESICO, asalariado con deducciones, persona que renta una casa, vendedor en plataformas, asalariado con dos patrones.
23. FAQ (20–25).
24. Cuándo SÍ conviene un contador.
25. Glosario: acuse, línea de captura, CSF, opinión, CSD, XML vs PDF, SBC, UMA, percepción gravada/exenta.

## CALCULADORA DE NÓMINA (solo M1, sección interactiva)
Formas de ingresar datos, de la más exacta a la menos:
A) Cargar el XML del recibo de nómina (CFDI 4.0 con complemento Nómina 1.2), descargado del portal del SAT o dado por el patrón.
   - Se lee con DOMParser, sin internet.
   - Se extrae todo: percepciones gravadas y exentas, deducciones por tipo (001 IMSS, 002 ISR, etc.), subsidio, SBC, días pagados, periodicidad, neto.
   - Permitir cargar varios XML y acumularlos por mes o por año.
B) Captura manual desde el recibo: salario bruto, periodicidad (semanal, catorcenal, quincenal, mensual), otras percepciones y descuentos.
C) Desde el estado de cuenta (solo tiene el depósito): el usuario captura el neto depositado y la periodicidad. Se estima el bruto por cálculo inverso (iterativo).
   - Mostrar aviso: "Estimado: el banco solo muestra lo depositado; otros descuentos (INFONAVIT, FONACOT, pensión) pueden alterar el resultado".
   - Opcional: importar CSV del banco y marcar qué depósitos son nómina.

Resultados (por periodo, mensual y anual), con explicación de cada línea:
- Salario bruto.
- Percepciones gravadas vs exentas.
- Salario Base de Cotización (SBC), con factor de integración (aguinaldo 15 días, vacaciones según antigüedad y prima del 25 %, editables).
- Cuotas obreras IMSS desglosadas, con tasas y bases en la configuración [VERIFICAR 2026]:
  - Enfermedad y maternidad (excedente de 3 UMA, prestaciones en dinero, gastos médicos de pensionados).
  - Invalidez y vida.
  - Cesantía y vejez.
- ISR:
  - Tarifa del periodo (Art. 96 LISR).
  - Límite inferior, excedente, % marginal y cuota fija.
  - Subsidio para el empleo [VERIFICAR].
  - ISR retenido.
- Otros descuentos capturados.
- Salario neto.
- Tasa efectiva: impuestos y cuotas como % del bruto.
- Gráfica simple (barras o dona en SVG) de a dónde va tu sueldo.
- Aportaciones patronales informativas: IMSS patronal, RCV, INFONAVIT 5 %. Etiqueta "lo que tu patrón paga por ti".
- Proyección anual y estimación de la anual: ISR anual (Art. 152) vs retenido, con deducciones personales capturadas → saldo a favor o a cargo estimado.
- Comparación con lo que dice el XML: si no coincide, mostrar "Revisa con tu patrón" y las posibles causas.
- Botones "Imprimir / Guardar PDF" y "Exportar CSV".

Reglas de la calculadora:
- Todas las constantes en el bloque JSON de configuración, con fuente y fecha.
- Validar las entradas (no negativos; periodicidad obligatoria) con mensajes claros.
- Aviso visible: "Cálculo estimado con fines informativos; tu recibo oficial es el CFDI de nómina".
- Incluir 3 casos de prueba con resultado esperado (salario mínimo, ~$15,000 y ~$40,000 mensuales) y comprobar que la calculadora los reproduce.

## ESTRUCTURA M2 (pequeñas empresas)
- Las mismas secciones aplicables, adaptadas, sin renovación de e.firma ni calculadora de nómina personal.
- Adicionales:
  - Persona moral y e.firma de la PM.
  - CSD (sellos).
  - RESICO PM vs Régimen General.
  - Contabilidad electrónica.
  - CFDI de nómina como patrón (IMSS e INFONAVIT como referencia).
  - Retenciones.
  - DIOT.
  - Pagos provisionales.
  - Anual PM.
  - Opinión para clientes.
  - Archivo de CFDI (5 años).
- Gastos deducibles de la empresa con la tabla maestra.
- Casos prácticos: comercio en RESICO PM, servicios en Régimen General, empresa con 2 empleados.

## FALLAS Y SOLUCIONES
Sección dedicada + tabla por trámite. Cubre como mínimo:
- Acceso:
  - Contraseña bloqueada.
  - e.firma: contraseña incorrecta, .cer/.key que no corresponden, vencida o revocada.
  - Fallas del portal o navegador.
- RFC / régimen:
  - Datos distintos a la CURP.
  - Régimen equivocado.
  - Domicilio no localizado.
  - Obligación que no aparece.
- Facturación:
  - Errores CFDI 4.0 de nombre, CP o régimen del receptor [VERIFICAR códigos].
  - Uso de CFDI inválido.
  - Cancelación rechazada o pendiente.
  - PUE/PPD mal aplicado.
  - Falta el complemento de pago.
  - CFDI que no aparece.
- Nómina:
  - El patrón no timbra o timbra mal.
  - Retención que no aparece en la anual.
  - Subsidio mal aplicado.
  - SBC incorrecto.
  - Semanas cotizadas que no cuadran.
- Deducciones:
  - Gasto rechazado por uso de CFDI, efectivo, RFC o tope.
  - Deducción no precargada.
- Declaraciones:
  - Precarga vacía o incorrecta.
  - Ingresos que no cuadran con los CFDI.
  - "Obligación no encontrada".
  - Línea de captura vencida.
  - Pago no reflejado.
  - Declaración en ceros mal presentada.
  - Complementaria.
  - Saldo a cargo inesperado.
  - Devolución rechazada.
- Constancias:
  - Opinión negativa.
  - Constancia que no descarga.
- Buzón:
  - Requerimientos y carta invitación.
  - CSD restringido.
- Escalamiento:
  - MarcaSAT [VERIFICAR].
  - Chat y aclaraciones en "Mi portal".
  - PRODECON.
  - IMSS (semanas y SBC).
  - Cita presencial.

Por cada falla: síntoma tal como lo ve el usuario, causa, solución, tiempo estimado y prevención.

## ANEXOS
A1. Plantillas:
    - Checklist mensual marcable.
    - Registro de ingresos y gastos (fecha, RFC, UUID, concepto, importe, IVA, forma de pago, ¿deducible?).
    - Calendario imprimible.
A2. Ejemplos de cálculo paso a paso, marcados como ejemplo:
    - ISR RESICO.
    - IVA a pagar o a favor.
    - Anual con y sin deducciones.
    - Nómina quincenal.
    - En M2: pago provisional de PM.
A3. Calculadoras simples, como estimación con aviso visible:
    - ISR RESICO mensual.
    - Tope de deducciones personales.
    - IVA a pagar o a favor.

## CONFIANZA Y MANTENIMIENTO
- Encabezado: "Información para el ejercicio 2026 — revisada el [fecha]".
- Aviso legal: material informativo; ante casos complejos, consulta al SAT, al IMSS o a PRODECON.
- Al final:
  - Lista enlazada de todos los [VERIFICAR] pendientes.
  - Sección "Qué cambió" (changelog).
  - Instrucción breve de cómo actualizar el bloque JSON cada año.

## ESTILO DE TEXTO
Lenguaje simple, segunda persona, frases cortas, sin tecnicismos sin explicar.

## ENTREGA
- Archivos: Manual_SAT_Personas_Fisicas.html y Manual_SAT_Pequenas_Empresas.html.
- Orden de trabajo, si el espacio no alcanza:
  1. Plantilla HTML completa: estilos, navegación, buscador, scripts y JSON de configuración, con los ids de todas las secciones.
  2. Calculadora de nómina con sus 3 casos de prueba.
  3. Secciones en partes numeradas, indicando dónde pegarlas.
  4. M2.
- No resumas ni omitas secciones.
- Antes de terminar, verifica:
  - Que cada enlace del índice lleve a un id existente.
  - Que la calculadora reproduzca los casos de prueba.
  - Que el archivo abra sin errores en la consola.
