// Microguías de una pantalla, en lenguaje sencillo.
export const GUIAS = [
  {
    id: 'cat', ico: '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#credit_card"></use></svg>', titulo: '¿Qué es el CAT?', resumen: 'El número para comparar qué tan caro es un crédito.',
    html: `<p>El <strong>CAT (Costo Anual Total)</strong> junta en un solo porcentaje todo lo que te cuesta un crédito en un año: intereses, comisiones y seguros.</p>
      <ul><li><strong>Sirve para comparar.</strong> Entre dos créditos parecidos, el de menor CAT es el más barato.</li>
      <li><strong>No es lo mismo que la tasa de interés.</strong> La tasa solo cuenta intereses; el CAT incluye además comisiones, por eso suele ser mayor.</li>
      <li><strong>Viene por ley</strong> en la publicidad y en tu contrato. Si no lo ves, pregúntalo.</li></ul>
      <p class="aviso info">Ejemplo: un CAT de 70 % significa que, en un año, por cada $1,000 que debes podrías pagar alrededor de $700 de costo si no abonas a capital.</p>
      <p>Pruébalo en la <a href="#/credito">Calculadora de crédito</a>.</p>`,
  },
  {
    id: 'deudas', ico: '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#link"></use></svg>', titulo: 'Cómo salir de deudas', resumen: 'Un plan en 5 pasos, sin culpas.',
    html: `<ol><li><strong>Haz la lista.</strong> Anota cada deuda con su saldo, tasa y pago mínimo en <a href="#/deudas">Deudas</a>.</li>
      <li><strong>Deja de sumar.</strong> Mientras pagas, evita compras nuevas a crédito o a meses.</li>
      <li><strong>Paga siempre los mínimos</strong> de todas para no generar recargos ni afectar tu historial.</li>
      <li><strong>Elige una estrategia para el dinero extra:</strong><br><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#ac_unit"></use></svg> <em>Bola de nieve</em>: primero la más pequeña (motiva ver deudas terminadas).<br><svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#landscape"></use></svg> <em>Avalancha</em>: primero la de mayor tasa (pagas menos intereses).</li>
      <li><strong>Cuando liquides una, pasa ese pago a la siguiente.</strong> Así el plan acelera solo.</li></ol>
      <p class="aviso info">Si tus pagos superan 30 % de tu ingreso, considera hablar con tu banco para reestructurar. La CONDUSEF orienta gratis.</p>`,
  },
  {
    id: 'ahorro', ico: '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#trending_up"></use></svg>', titulo: 'Ahorro vs inversión', resumen: 'CETES, cuentas de ahorro y AFORE voluntaria.',
    html: `<p><strong>Ahorrar</strong> es guardar dinero para usarlo pronto o en emergencias: debe estar seguro y disponible. <strong>Invertir</strong> es poner dinero a trabajar para que crezca a mediano o largo plazo.</p>
      <ul><li><strong>Primero el fondo de emergencia</strong> (3 a 6 meses de gastos) en algo seguro y fácil de retirar.</li>
      <li><strong>CETES:</strong> le prestas al gobierno de México a plazos cortos (28 días o más). Se compran desde $100 en la plataforma oficial. Bajo riesgo.</li>
      <li><strong>Cuentas de ahorro con rendimiento:</strong> prácticas y disponibles; revisa que estén protegidas por el IPAB y lee las condiciones.</li>
      <li><strong>AFORE (aportaciones voluntarias):</strong> para tu retiro. Las aportaciones de largo plazo pueden tener beneficios fiscales. Pregunta en tu AFORE los plazos para retirar.</li></ul>
      <p class="aviso amarillo">Desconfía de promesas de rendimientos muy altos y "garantizados". Si suena demasiado bueno, probablemente no lo es.</p>
      <p>Compara escenarios en el <a href="#/comparador">Comparador de ahorro</a>.</p>`,
  },
  {
    id: 'recibo', ico: '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#receipt"></use></svg>', titulo: 'Cómo leer tu recibo de nómina', resumen: 'Percepciones, deducciones y neto.',
    html: `<p>Tu recibo (CFDI de nómina) tiene tres partes:</p>
      <ul><li><strong>Percepciones:</strong> lo que ganas. Sueldo, horas extra, bonos, vales, prima vacacional, aguinaldo.</li>
      <li><strong>Deducciones:</strong> lo que te descuentan. <em>ISR</em> (impuesto), <em>IMSS</em> (tu seguridad social), y si aplica INFONAVIT, FONACOT, pensión alimenticia o caja de ahorro.</li>
      <li><strong>Neto a pagar:</strong> percepciones menos deducciones. Es lo que te depositan.</li></ul>
      <p>Otros datos útiles: tu <strong>salario diario</strong>, el <strong>SDI</strong> (salario diario integrado, con el que cotizas al IMSS), tu RFC, CURP, NSS y los días pagados.</p>
      <p class="aviso info">Revisa que tu NSS y RFC sean correctos y que el SDI no sea menor a tu salario real: de él dependen tus incapacidades, tu crédito INFONAVIT y tu pensión.</p>
      <p>Compara tu recibo con la <a href="#/calculadora">Calculadora de sueldo</a>.</p>`,
  },
  {
    id: 'prestaciones', ico: '<svg class="mi" aria-hidden="true" focusable="false"><use href="icons/simbolos.svg#redeem"></use></svg>', titulo: 'Aguinaldo y PTU', resumen: 'Cuánto te toca y cuándo.',
    html: `<ul><li><strong>Aguinaldo:</strong> al menos 15 días de salario, pagado antes del 20 de diciembre. Si no trabajaste el año completo, te toca la parte proporcional.</li>
      <li><strong>PTU (reparto de utilidades):</strong> las empresas reparten 10 % de sus ganancias entre los trabajadores. Se paga a más tardar en mayo (empresas) o junio (personas físicas). Tiene un tope de 3 meses de salario o el promedio de los últimos 3 años, lo que te convenga más.</li>
      <li><strong>Prima vacacional:</strong> al menos 25 % del salario de tus días de vacaciones. Desde 2023 son 12 días el primer año y aumentan con la antigüedad.</li></ul>
      <p>Una parte de cada prestación está exenta de ISR (30 UMA el aguinaldo; 15 UMA la PTU y la prima vacacional).</p>
      <p class="aviso verde">Idea: usa una parte para pagar deudas caras, otra para tu fondo de emergencia y date un gusto con lo demás. Calcula el tuyo en <a href="#/prestaciones">Prestaciones</a>.</p>`,
  },
];
