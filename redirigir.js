// Direcciones viejas de la raíz → manuales-sat/<guía>/, conservando el #ancla.
(function () {
  var m = { 'Manual_SAT_Personas_Fisicas.html': 'personas/', 'Manual_SAT_Pequenas_Empresas.html': 'empresas/', 'Manual_Inversion.html': 'invertir/' };
  var f = location.pathname.split('/').pop(); if (m[f]) location.replace('manuales-sat/' + m[f] + location.hash);
})();
