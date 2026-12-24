// Direcciones viejas de la raíz → carpeta nueva de cada guía, conservando el #ancla.
(function () {
  var m = { 'Manual_SAT_Personas_Fisicas.html': 'manuales-sat/personas/', 'Manual_SAT_Pequenas_Empresas.html': 'manuales-sat/empresas/', 'Manual_Inversion.html': 'manual-inversion/' };
  var f = location.pathname.split('/').pop(); if (m[f]) location.replace(m[f] + location.hash);
})();
