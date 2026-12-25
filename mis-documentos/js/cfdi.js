// Lee el XML de un CFDI (3.3 o 4.0) y lo convierte en datos simples para dibujar el PDF.
// Seguridad: DOMParser en modo XML no ejecuta nada ni descarga entidades externas; además se rechazan DOCTYPE y ENTITY.

const CAT = {
  tipo: { I: 'Ingreso', E: 'Egreso', T: 'Traslado', N: 'Nómina', P: 'Pago' },
  forma: { '01': 'Efectivo', '02': 'Cheque nominativo', '03': 'Transferencia electrónica de fondos', '04': 'Tarjeta de crédito', '05': 'Monedero electrónico', '06': 'Dinero electrónico',
    '08': 'Vales de despensa', '12': 'Dación en pago', '13': 'Pago por subrogación', '14': 'Pago por consignación', '15': 'Condonación', '17': 'Compensación', '23': 'Novación', '24': 'Confusión',
    '25': 'Remisión de deuda', '26': 'Prescripción o caducidad', '27': 'A satisfacción del acreedor', '28': 'Tarjeta de débito', '29': 'Tarjeta de servicios', '30': 'Aplicación de anticipos',
    '31': 'Intermediario pagos', '99': 'Por definir' },
  metodo: { PUE: 'Pago en una sola exhibición', PPD: 'Pago en parcialidades o diferido' },
  uso: { G01: 'Adquisición de mercancías', G02: 'Devoluciones, descuentos o bonificaciones', G03: 'Gastos en general', I01: 'Construcciones', I02: 'Mobiliario y equipo de oficina por inversiones',
    I03: 'Equipo de transporte', I04: 'Equipo de cómputo y accesorios', I05: 'Dados, troqueles, moldes, matrices y herramental', I06: 'Comunicaciones telefónicas', I07: 'Comunicaciones satelitales',
    I08: 'Otra maquinaria y equipo', D01: 'Honorarios médicos, dentales y gastos hospitalarios', D02: 'Gastos médicos por incapacidad o discapacidad', D03: 'Gastos funerales', D04: 'Donativos',
    D05: 'Intereses reales por créditos hipotecarios (casa habitación)', D06: 'Aportaciones voluntarias al SAR', D07: 'Primas por seguros de gastos médicos', D08: 'Gastos de transportación escolar obligatoria',
    D09: 'Depósitos en cuentas para el ahorro y planes de pensiones', D10: 'Pagos por servicios educativos (colegiaturas)', S01: 'Sin efectos fiscales', CP01: 'Pagos', CN01: 'Nómina', P01: 'Por definir' },
  regimen: { 601: 'General de Ley Personas Morales', 603: 'Personas Morales con Fines no Lucrativos', 605: 'Sueldos y Salarios e Ingresos Asimilados a Salarios', 606: 'Arrendamiento',
    607: 'Enajenación o Adquisición de Bienes', 608: 'Demás ingresos', 610: 'Residentes en el Extranjero sin Establecimiento Permanente en México', 611: 'Ingresos por Dividendos (socios y accionistas)',
    612: 'Personas Físicas con Actividades Empresariales y Profesionales', 614: 'Ingresos por intereses', 615: 'Ingresos por obtención de premios', 616: 'Sin obligaciones fiscales',
    620: 'Sociedades Cooperativas de Producción que optan por diferir sus ingresos', 621: 'Incorporación Fiscal', 622: 'Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras',
    623: 'Opcional para Grupos de Sociedades', 624: 'Coordinados', 625: 'Actividades Empresariales con ingresos a través de Plataformas Tecnológicas', 626: 'Régimen Simplificado de Confianza' },
  impuesto: { '001': 'ISR', '002': 'IVA', '003': 'IEPS', ISR: 'ISR', IVA: 'IVA', IEPS: 'IEPS' },
  relacion: { '01': 'Nota de crédito', '02': 'Nota de débito', '03': 'Devolución de mercancía', '04': 'Sustitución de CFDI previos', '05': 'Traslados de mercancías facturados previamente',
    '06': 'Factura generada por traslados previos', '07': 'CFDI por aplicación de anticipo' },
  exportacion: { '01': 'No aplica', '02': 'Definitiva', '03': 'Temporal', '04': 'Definitiva con clave distinta a A1' },
};
const con = (cat, k) => k ? (CAT[cat][k] ? `${k} - ${CAT[cat][k]}` : k) : '';

const MAX_CONCEPTOS = 1500;

export function esXml(bytes) {
  let t = new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(0, 4096)).replace(/^\uFEFF/, '').trimStart();
  return t.startsWith('<') && /Comprobante/.test(t);
}

const dinero = v => v === '' || v == null || isNaN(+v) ? '' : '$' + (+v).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dineroLargo = v => v === '' || v == null || isNaN(+v) ? '' : '$' + (+v).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 6 });
const cantidad = v => v === '' || isNaN(+v) ? v : (+v).toLocaleString('es-MX', { maximumFractionDigits: 6 });
const fecha = v => { const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2}:\d{2})/.exec(v || ''); return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}` : (v || ''); };

export function leerCfdi(bytes, nombre) {
  const txt = new TextDecoder('utf-8').decode(bytes);
  if (/<!DOCTYPE|<!ENTITY/i.test(txt)) throw new Error(`«${nombre}» trae declaraciones que no se permiten en un CFDI.`);
  const doc = new DOMParser().parseFromString(txt, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error(`«${nombre}» no es un XML válido o está incompleto.`);
  const r = doc.documentElement;
  if (r.localName !== 'Comprobante') throw new Error(`«${nombre}» no es una factura CFDI.`);
  const hijo = (el, n) => el ? [...el.children].find(c => c.localName === n) : null;
  const hijos = (el, n) => el ? [...el.children].filter(c => c.localName === n) : [];
  const at = (el, k) => (el?.getAttribute(k) ?? '').slice(0, 3000);
  const A = k => at(r, k) || at(r, k.toLowerCase());

  const version = A('Version');
  const emisor = hijo(r, 'Emisor'), receptor = hijo(r, 'Receptor');
  const tipo = A('TipoDeComprobante');
  const tipoTexto = { I: 'Factura', E: 'Nota de crédito', T: 'Traslado', N: 'Recibo de nómina', P: 'Recibo de pago' }[tipo] || 'Comprobante fiscal';

  const conceptosEl = hijos(hijo(r, 'Conceptos'), 'Concepto');
  const conceptos = conceptosEl.slice(0, MAX_CONCEPTOS).map(c => {
    const extra = [at(c, 'NoIdentificacion') && `No. ident. ${at(c, 'NoIdentificacion')}`, at(c, 'Descuento') && +at(c, 'Descuento') && `desc. ${dinero(at(c, 'Descuento'))}`].filter(Boolean).join(' · ');
    return { cantidad: cantidad(at(c, 'Cantidad')), unidad: at(c, 'ClaveUnidad') || at(c, 'Unidad'), clave: at(c, 'ClaveProdServ'), descripcion: at(c, 'Descripcion'),
      valorUnitario: dineroLargo(at(c, 'ValorUnitario')), importe: dinero(at(c, 'Importe')), extra };
  });

  const imp = hijo(r, 'Impuestos');
  const resumen = (lista, esRet) => lista.map(t => {
    const nom = CAT.impuesto[at(t, 'Impuesto')] || at(t, 'Impuesto');
    const tasa = at(t, 'TasaOCuota'), factor = at(t, 'TipoFactor');
    const tasaTxt = factor === 'Exento' ? 'exento' : tasa ? (factor === 'Cuota' ? `cuota ${tasa}` : `${+(+tasa * 100).toFixed(4)} %`) : '';
    return { etiqueta: `${esRet ? 'Retención' : ''} ${nom} ${tasaTxt}`.trim(), importe: factor === 'Exento' ? '$0.00' : dinero(at(t, 'Importe')) };
  });
  const traslados = resumen(hijos(hijo(imp, 'Traslados'), 'Traslado'), false);
  const retenciones = resumen(hijos(hijo(imp, 'Retenciones'), 'Retencion'), true);

  const comp = hijo(r, 'Complemento');
  const tfd = comp ? [...comp.children].find(c => c.localName === 'TimbreFiscalDigital') : null;
  const timbre = tfd ? {
    uuid: at(tfd, 'UUID').toUpperCase(), fecha: fecha(at(tfd, 'FechaTimbrado')), rfcPac: at(tfd, 'RfcProvCertif'), noCertificadoSAT: at(tfd, 'NoCertificadoSAT'), selloSAT: at(tfd, 'SelloSAT'),
    cadena: `||${[at(tfd, 'Version'), at(tfd, 'UUID'), at(tfd, 'FechaTimbrado'), at(tfd, 'RfcProvCertif'), at(tfd, 'Leyenda'), at(tfd, 'SelloCFD'), at(tfd, 'NoCertificadoSAT')].filter(Boolean).join('|')}||`,
  } : { uuid: '', fecha: '', rfcPac: '', noCertificadoSAT: '', selloSAT: '', cadena: '' };
  const complementos = comp ? [...comp.children].map(c => c.localName).filter(n => n !== 'TimbreFiscalDigital') : [];

  const relacionados = hijos(r, 'CfdiRelacionados').map(g => ({ tipo: 'Relación ' + con('relacion', at(g, 'TipoRelacion')), uuids: hijos(g, 'CfdiRelacionado').map(x => at(x, 'UUID')).slice(0, 50) }));

  const rfcE = at(emisor, 'Rfc'), rfcR = at(receptor, 'Rfc'), total = A('Total'), sello = A('Sello');
  const url = timbre.uuid ? `https://verificacfdi.facturaelectronica.sat.gob.mx/default.aspx?id=${encodeURIComponent(timbre.uuid)}&re=${encodeURIComponent(rfcE)}&rr=${encodeURIComponent(rfcR)}&tt=${encodeURIComponent(total)}&fe=${encodeURIComponent(sello.slice(-8))}` : '';
  const serieFolio = [A('Serie'), A('Folio')].filter(Boolean).join('-');
  const limpio = s => s.replace(/[^A-Za-z0-9ÑñÁÉÍÓÚáéíóú&_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  const moneda = A('Moneda') || 'MXN';

  return {
    version, tipoTexto, tipoClave: con('tipo', tipo), serieFolio, fecha: fecha(A('Fecha')), lugar: A('LugarExpedicion'),
    emisor: { rfc: rfcE, nombre: at(emisor, 'Nombre'), regimen: con('regimen', at(emisor, 'RegimenFiscal')) },
    receptor: { rfc: rfcR, nombre: at(receptor, 'Nombre'), cp: at(receptor, 'DomicilioFiscalReceptor'), regimen: con('regimen', at(receptor, 'RegimenFiscalReceptor')), uso: con('uso', at(receptor, 'UsoCFDI')) },
    formaPago: con('forma', A('FormaPago')), metodoPago: con('metodo', A('MetodoPago')), moneda, tipoCambio: A('TipoCambio') && A('TipoCambio') !== '1' ? A('TipoCambio') : '',
    condiciones: A('CondicionesDePago'), exportacion: con('exportacion', A('Exportacion')), noCertificado: A('NoCertificado'),
    conceptos, conceptosOmitidos: Math.max(0, conceptosEl.length - MAX_CONCEPTOS),
    subtotal: dinero(A('SubTotal')), descuento: +A('Descuento') ? dinero(A('Descuento')) : '', traslados, retenciones, total: dinero(total),
    totalLetra: isNaN(+total) || total === '' ? '' : enLetra(+total, moneda),
    sello, timbre, complementos, relacionados, urlVerificacion: url,
    num: { subtotal: +A('SubTotal') || 0, descuento: +A('Descuento') || 0, trasladados: +at(imp, 'TotalImpuestosTrasladados') || 0, retenidos: +at(imp, 'TotalImpuestosRetenidos') || 0, total: +total || 0 },
    archivoSalida: `${limpio(rfcE) || 'factura'}-${limpio(serieFolio) || limpio(timbre.uuid.slice(0, 8)) || 'cfdi'}.pdf`,
  };
}

/* ---------- Importe con letra ---------- */
const U = ['', 'UNO', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE', 'DIEZ', 'ONCE', 'DOCE', 'TRECE', 'CATORCE', 'QUINCE', 'DIECISÉIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE',
  'VEINTE', 'VEINTIUNO', 'VEINTIDÓS', 'VEINTITRÉS', 'VEINTICUATRO', 'VEINTICINCO', 'VEINTISÉIS', 'VEINTISIETE', 'VEINTIOCHO', 'VEINTINUEVE'];
const D = ['', '', '', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'];
const C = ['', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS'];
function cientos(n) {
  if (n === 100) return 'CIEN';
  const c = Math.floor(n / 100), r = n % 100;
  const resto = r < 30 ? U[r] : D[Math.floor(r / 10)] + (r % 10 ? ' Y ' + U[r % 10] : '');
  return [C[c], resto].filter(Boolean).join(' ');
}
const apocope = s => s.replace(/VEINTIUNO$/, 'VEINTIÚN').replace(/UNO$/, 'UN');
export function numeroALetras(n) {
  if (n === 0) return 'CERO';
  const millones = Math.floor(n / 1e6), miles = Math.floor((n % 1e6) / 1000), resto = n % 1000;
  const partes = [];
  if (millones) partes.push(millones === 1 ? 'UN MILLÓN' : apocope(numeroALetras(millones)) + ' MILLONES');
  if (miles) partes.push(miles === 1 ? 'MIL' : apocope(cientos(miles)) + ' MIL');
  if (resto) partes.push(cientos(resto));
  return partes.join(' ');
}
export function enLetra(total, moneda) {
  const entero = Math.floor(Math.round(total * 100) / 100), cent = Math.round((total - entero) * 100);
  const nombre = { MXN: entero === 1 ? 'PESO' : 'PESOS', USD: entero === 1 ? 'DÓLAR' : 'DÓLARES', EUR: 'EUROS' }[moneda] || moneda;
  const sufijo = { MXN: 'M.N.', USD: 'USD', EUR: 'EUR' }[moneda] || '';
  let letras = numeroALetras(entero);
  if (entero % 10 === 1 && entero % 100 !== 11) letras = apocope(letras);
  return `(${letras}${/MILL(ÓN|ONES)$/.test(letras) ? ' DE' : ''} ${nombre} ${String(cent).padStart(2, '0')}/100 ${sufijo})`.replace(/\s+\)/, ')');
}

/* ---------- Resumen CSV (una fila por factura) ---------- */
// Protegido contra inyección de fórmulas: un texto que empieza con = + - @ o tabulador se antepone con «'».
const celda = v => {
  if (typeof v === 'number') return Number.isFinite(v) ? v.toFixed(2) : '';
  let s = String(v ?? '').replace(/[\r\n]+/g, ' ');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
};
export function resumenCsv(facturas) {
  const cab = ['Archivo PDF', 'UUID', 'Fecha', 'Tipo', 'Serie y folio', 'RFC emisor', 'Emisor', 'RFC receptor', 'Receptor', 'Uso CFDI', 'Método de pago', 'Forma de pago', 'Moneda', 'Subtotal', 'Descuento', 'Impuestos trasladados', 'Impuestos retenidos', 'Total'];
  const filas = facturas.map(f => [f.archivoSalida, f.timbre.uuid, f.fecha, f.tipoTexto, f.serieFolio, f.emisor.rfc, f.emisor.nombre, f.receptor.rfc, f.receptor.nombre, f.receptor.uso, f.metodoPago, f.formaPago, f.moneda,
    f.num.subtotal, f.num.descuento, f.num.trasladados, f.num.retenidos, f.num.total]);
  const txt = [cab, ...filas].map(r => r.map(celda).join(',')).join('\r\n') + '\r\n';
  return new TextEncoder().encode('\uFEFF' + txt);   // BOM para que Excel lea bien los acentos
}
