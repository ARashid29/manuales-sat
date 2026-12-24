// Aplica el tema guardado antes de pintar para evitar parpadeo (script clásico, sin módulos).
try {
  var t = localStorage.getItem('ms-tema') || 'auto';
  if (t === 'auto') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro';
  document.documentElement.dataset.tema = t;
} catch (e) {}
