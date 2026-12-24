
/* Aplica la vista antes de pintar para evitar parpadeo */
(function(){var h=document.documentElement;h.className=h.className.replace("no-js","js");var v="auto",t=null,f=null;try{v=localStorage.getItem("isvm-vista")||"auto";t=localStorage.getItem("isvm-tema");f=localStorage.getItem("isvm-letra")}catch(e){}var w=window.innerWidth,c=v==="auto"?(w<768?"m":(w<1024?"t":"d")):v;h.classList.add("lay-"+c);if(v!=="auto")h.classList.add("forzado");if(t)h.setAttribute("data-theme",t);if(f)h.style.setProperty("--fs",f+"px")})();
