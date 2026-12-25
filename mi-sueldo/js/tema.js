// Evita que otra página incruste la app en un marco (clickjacking): no se muestra dentro de iframes.
if (window.top !== window.self) { document.documentElement.style.display = 'none'; try { window.top.location.replace(window.self.location.href); } catch (e) {} }
// Aplica el tema guardado antes de pintar para evitar parpadeo (script clásico, sin módulos).
try {
  var t = localStorage.getItem('ms-tema') || 'auto';
  if (t === 'auto') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro';
  document.documentElement.dataset.tema = t;
} catch (e) {}
