/* Despensa Luna · carrusel principal
   Se configura desde data.json → "slider". No hace falta tocar este archivo para
   agregar, quitar, activar, desactivar, reordenar o programar campañas. */
(() => {
"use strict";
function el(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
function icon(name) { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), u = document.createElementNS("http://www.w3.org/2000/svg", "use"); u.setAttribute("href", "#i-" + name); s.append(u); s.setAttribute("aria-hidden", "true"); return s; }

function hoyAR() {
  try { return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date()); }
  catch (e) { return new Date().toISOString().slice(0, 10); }
}
// hora y día de la semana en Argentina (0 = domingo)
function ahoraAR() {
  try {
    const f = new Intl.DateTimeFormat("en-US", { timeZone: "America/Argentina/Buenos_Aires", hour: "numeric", hourCycle: "h23", weekday: "short" }).formatToParts(new Date());
    const h = +f.find(x => x.type === "hour").value % 24, d = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(f.find(x => x.type === "weekday").value);
    return { h, d };
  } catch (e) { const n = new Date(); return { h: n.getHours(), d: n.getDay() }; }
}
// franjas: [{dias?:[0-6], desde:h, hasta:h, primero:"id"}] · la primera que coincide manda
function vigentes(campanas, conf) {
  const hoy = hoyAR();
  const lista = (campanas || [])
    .filter(c => c.activo !== false && (!c.desde || c.desde <= hoy) && (!c.hasta || c.hasta >= hoy) && c.img && c.img.escritorio)
    .sort((a, b) => (a.orden || 0) - (b.orden || 0));
  const fijo = conf && conf.fijo && lista.find(c => c.id === conf.fijo);
  const fr = conf && conf.franjas; if (!fr || !fr.length) return fijo ? [fijo].concat(lista.filter(c => c !== fijo)) : lista;
  const { h, d } = ahoraAR();
  const f = fr.find(x => (!x.dias || x.dias.includes(d)) && h >= x.desde && h < x.hasta);
  const delante = [conf.fijo, f && f.primero, conf.segundo].filter(Boolean);
  const arriba = delante.map(id => lista.find(c => c.id === id)).filter(Boolean);
  return arriba.concat(lista.filter(c => !arriba.includes(c)));
}

function init(host, conf, api) {
  const lista = vigentes(conf && conf.campanas, conf);
  if (!lista.length) { host.hidden = true; return; }
  const reducir = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const DUR = reducir ? 0 : (conf.transicionMs || 500), AUTO = conf.autoplayMs || 6000;
  const n = lista.length, loop = n > 1;

  host.textContent = "";
  host.setAttribute("role", "region"); host.setAttribute("aria-roledescription", "carrusel"); host.setAttribute("aria-label", "Campañas de Despensa Luna");
  const vp = el("div", "sl-vp"); vp.tabIndex = 0; vp.setAttribute("aria-label", "Campañas. Usá las flechas del teclado para cambiar.");
  const track = el("div", "sl-track"); vp.append(track); host.append(vp);

  function slide(c, i, clon) {
    const a = el("a", "sl-slide t-" + (c.tema || "oscuro")); a.href = "#"; a.draggable = false;
    a.setAttribute("role", "group"); a.setAttribute("aria-roledescription", "campaña"); a.setAttribute("aria-label", (i + 1) + " de " + n + ": " + c.titulo);
    if (clon) { a.setAttribute("aria-hidden", "true"); a.tabIndex = -1; }
    const pic = el("picture");
    if (c.img.celular) { const s = el("source"); s.media = "(max-width: 640px)"; s.srcset = c.img.celular; s.type = "image/webp"; pic.append(s); }
    const im = el("img"); im.src = c.img.escritorio; im.alt = c.alt || ""; im.draggable = false; im.decoding = "async";
    im.width = 2280; im.height = 506;
    if (i === 0 && !clon) { im.loading = "eager"; im.setAttribute("fetchpriority", "high"); } else im.loading = "eager";
    pic.append(im); a.append(pic);
    const tx = el("div", "sl-tx");
    if (c.kicker) tx.append(el("span", "sl-k", c.kicker));
    const h = el(i === 0 && !clon ? "h1" : "h2", "sl-t", c.titulo); tx.append(h);
    if (c.subtitulo) tx.append(el("p", "sl-s", c.subtitulo));
    const pr = c.precio && api.precio(c.precio.producto);
    if (pr) { const ch = el("span", "sl-p"); ch.append(el("small", null, c.precio.texto || pr.nombre), el("b", null, pr.texto)); tx.append(ch); }
    if (c.boton) { const b = el("span", "sl-btn"); b.append(document.createTextNode(c.boton), icon("arrow")); tx.append(b); }
    a.append(tx);
    a.addEventListener("click", e => { e.preventDefault(); if (movido) return; api.track(c, i); api.ir(c.destino || "home"); });
    return a;
  }
  const reales = lista.map((c, i) => slide(c, i, false));
  if (loop) track.append(slide(lista[n - 1], n - 1, true));
  reales.forEach(s => track.append(s));
  if (loop) track.append(slide(lista[0], 0, true));

  // controles
  let prev, next, dots = [];
  if (loop) {
    prev = el("button", "sl-arr sl-prev"); prev.type = "button"; prev.setAttribute("aria-label", "Campaña anterior"); prev.append(icon("arrow"));
    next = el("button", "sl-arr sl-next"); next.type = "button"; next.setAttribute("aria-label", "Campaña siguiente"); next.append(icon("arrow"));
    const nav = el("div", "sl-dots");
    lista.forEach((c, i) => { const d = el("button"); d.type = "button"; d.setAttribute("aria-label", "Ver campaña " + (i + 1) + ": " + c.titulo); d.onclick = () => { usuario(); ir(i + 1); }; dots.push(d); nav.append(d); });
    host.append(prev, next, nav);
    prev.onclick = () => { usuario(); ir(pos - 1); }; next.onclick = () => { usuario(); ir(pos + 1); };
  }

  // movimiento
  let pos = loop ? 1 : 0, animando = false;
  function poner(p, anim) {
    track.style.transition = anim && DUR ? "transform " + DUR + "ms cubic-bezier(.22,.61,.36,1)" : "none";
    track.style.transform = "translate3d(" + (-p * 100) + "%,0,0)";
  }
  function real() { return loop ? (pos - 1 + n) % n : 0; }
  function marcar() {
    const r = real();
    dots.forEach((d, i) => d.setAttribute("aria-current", i === r ? "true" : "false"));
    reales.forEach((s, i) => { const act = i === r; s.setAttribute("aria-hidden", act ? "false" : "true"); s.tabIndex = act ? 0 : -1; });
  }
  const seVe = () => host.getClientRects().length > 0;
  let seguro = 0;
  function ir(p) {
    if (!loop) return;
    if (animando) corregir();                       // un toque rápido no se pierde
    const anim = !!DUR && seVe();                   // si está oculto, sin animación (no llega transitionend)
    pos = p; animando = anim; poner(pos, anim); marcar();
    clearTimeout(seguro);
    if (!anim) corregir(); else seguro = setTimeout(() => { if (animando) corregir(); }, DUR + 120);
  }
  function corregir() {
    animando = false; clearTimeout(seguro);
    if (pos === 0) { pos = n; poner(pos, false); }
    else if (pos === n + 1) { pos = 1; poner(pos, false); }
  }
  track.addEventListener("transitionend", e => { if (e.target === track) corregir(); });
  poner(pos, false); marcar();

  // reproducción automática con pausa
  let timer = null, pausaHasta = 0, encima = false;
  function tick() { if (!loop || reducir) return; if (encima || document.hidden || x0 !== null || !seVe() || Date.now() < pausaHasta) return; ir(pos + 1); }
  function arrancar() { if (!loop || reducir) return; clearInterval(timer); timer = setInterval(tick, AUTO); }
  function usuario() { pausaHasta = Date.now() + Math.max(AUTO * 2, 12000); arrancar(); }
  host.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") encima = true; });
  host.addEventListener("pointerleave", () => { encima = false; });
  host.addEventListener("focusin", () => { encima = true; });
  host.addEventListener("focusout", () => { encima = false; });
  arrancar();

  // teclado
  vp.addEventListener("keydown", e => {
    if (e.key === "ArrowRight") { e.preventDefault(); usuario(); ir(pos + 1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); usuario(); ir(pos - 1); }
  });

  // arrastre con dedo o mouse
  let x0 = null, y0 = 0, dx = 0, t0 = 0, movido = false, horizontal = null;
  vp.addEventListener("pointerdown", e => {
    if (!loop || e.button > 0) return;
    if (animando) corregir();
    x0 = e.clientX; y0 = e.clientY; dx = 0; t0 = Date.now(); movido = false; horizontal = null;
  });
  window.addEventListener("pointermove", e => {
    if (x0 === null) return;
    const mx = e.clientX - x0, my = e.clientY - y0;
    if (horizontal === null && (Math.abs(mx) > 6 || Math.abs(my) > 6)) horizontal = Math.abs(mx) > Math.abs(my);
    if (!horizontal) return;
    dx = mx; movido = true; vp.classList.add("drag");
    track.style.transition = "none";
    track.style.transform = "translate3d(calc(" + (-pos * 100) + "% + " + dx + "px),0,0)";
  }, { passive: true });
  function soltar() {
    if (x0 === null) return;
    x0 = null; vp.classList.remove("drag");
    if (!horizontal) { setTimeout(() => movido = false, 0); return; }
    const w = vp.clientWidth, v = Math.abs(dx) / Math.max(1, Date.now() - t0);
    usuario();
    if (Math.abs(dx) > w * .18 || v > .45) ir(pos + (dx < 0 ? 1 : -1)); else poner(pos, true);
    setTimeout(() => movido = false, 50);
  }
  window.addEventListener("pointerup", soltar); window.addEventListener("pointercancel", soltar);
  vp.addEventListener("touchmove", e => { if (horizontal) e.preventDefault(); }, { passive: false });

  // precarga de las imágenes siguientes según el tamaño de pantalla
  window.addEventListener("load", () => {
    const cel = matchMedia("(max-width: 640px)").matches;
    lista.slice(1).forEach(c => { const i = new Image(); i.decoding = "async"; i.src = cel && c.img.celular ? c.img.celular : c.img.escritorio; });
  });
}
/* ---------- carrusel de tarjetas (combos) ----------
   Mismo funcionamiento que el principal: infinito, 500 ms, autoplay 6 s con pausa,
   flechas, puntos, arrastre, teclado y movimiento reducido. */
function tarjetas(host, fabricas, conf) {
  conf = conf || {};
  const n = fabricas.length; host.textContent = ""; host.className = "crs" + (conf.clase ? " " + conf.clase : ""); if (!n) return;
  const reducir = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const DUR = reducir ? 0 : (conf.transicionMs || 500), AUTO = conf.autoplayMs || 6000, PASO_MAX = Math.max(1, conf.paso || 1), K = Math.min(n, Math.max(5, PASO_MAX + 7));
  host.setAttribute("role", "region"); host.setAttribute("aria-roledescription", "carrusel"); host.setAttribute("aria-label", conf.etiqueta || "Carrusel");
  const vp = el("div", "crs-vp"); vp.tabIndex = 0; const track = el("div", "crs-track"); vp.append(track); host.append(vp);
  const reales = fabricas.map(f => f());
  const clon = i => { const c = fabricas[(i + n) % n](); c.setAttribute("aria-hidden", "true"); c.setAttribute("inert", ""); c.classList.add("crs-clon"); return c; };
  for (let i = n - K; i < n; i++) track.append(clon(i));
  reales.forEach(r => track.append(r));
  for (let i = 0; i < K; i++) track.append(clon(i));
  const prev = el("button", "crs-arr crs-prev"); prev.type = "button"; prev.setAttribute("aria-label", "Anterior"); prev.append(icon("arrow"));
  const next = el("button", "crs-arr crs-next"); next.type = "button"; next.setAttribute("aria-label", "Siguiente"); next.append(icon("arrow"));
  const nav = el("div", "crs-dots"); let dots = [];
  function armarPuntos() { nav.textContent = ""; const pag = Math.ceil(n / paso()); dots = Array.from({ length: pag }, (x, i) => { const d = el("button"); d.type = "button"; d.setAttribute("aria-label", "Ir a la parte " + (i + 1) + " de " + pag); d.onclick = () => { usuario(); ir(K + i * paso()); }; nav.append(d); return d; }); marcar(); }
  host.append(prev, next, nav);
  let idx = K, ancho = 0, animando = false;
  const seVe = () => host.getClientRects().length > 0 && vp.clientWidth > 0;
  function medir() { const c = track.children[K]; const w = c.getBoundingClientRect().width; if (!w) return false; const gap = parseFloat(getComputedStyle(track).columnGap || getComputedStyle(track).gap) || 0; ancho = w + gap; paso0 = ancho; return true; }
  function poner(anim, extra) {
    track.style.transition = anim && DUR ? "transform " + DUR + "ms cubic-bezier(.22,.61,.36,1)" : "none";
    track.style.transform = "translate3d(" + (-idx * ancho + (extra || 0)) + "px,0,0)";
  }
  function visibles() { return paso0 ? Math.max(1, Math.floor((vp.clientWidth + 1) / paso0)) : 1; }
  let paso0 = 0;
  function paso() { return Math.min(PASO_MAX, visibles()); }
  function marcar() { const r = ((idx - K) % n + n) % n, a = Math.floor(r / paso()); dots.forEach((d, i) => d.setAttribute("aria-current", i === a ? "true" : "false")); }
  let seguro = 0;
  function corregir() { animando = false; clearTimeout(seguro); while (idx >= n + K) idx -= n; while (idx < K) idx += n; poner(false); }
  function ir(i) {
    if (animando) corregir();                       // un toque rápido no se pierde
    if (!ancho && !medir()) return;
    const anim = !!DUR && seVe();
    idx = i; animando = anim; poner(anim); marcar(); clearTimeout(seguro);
    if (!anim) corregir(); else seguro = setTimeout(() => { if (animando) corregir(); }, DUR + 120);
  }
  track.addEventListener("transitionend", e => { if (e.target === track) corregir(); });
  prev.onclick = () => { usuario(); ir(idx - paso()); }; next.onclick = () => { usuario(); ir(idx + paso()); };
  vp.addEventListener("keydown", e => { if (e.key === "ArrowRight") { e.preventDefault(); usuario(); ir(idx + paso()); } if (e.key === "ArrowLeft") { e.preventDefault(); usuario(); ir(idx - paso()); } });
  // autoplay con pausa
  let timer, pausa = 0, encima = false;
  const tick = () => { if (reducir || encima || document.hidden || x0 !== null || !seVe() || Date.now() < pausa) return; ir(idx + paso()); };
  const arrancar = () => { if (reducir || n < 2) return; clearInterval(timer); timer = setInterval(tick, AUTO); };
  function usuario() { pausa = Date.now() + Math.max(AUTO * 2, 12000); arrancar(); }
  host.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") encima = true; });
  host.addEventListener("pointerleave", () => encima = false);
  host.addEventListener("focusin", () => encima = true); host.addEventListener("focusout", () => encima = false);
  // arrastre
  let x0 = null, y0 = 0, dx = 0, t0 = 0, horiz = null, movido = false;
  vp.addEventListener("pointerdown", e => { if (e.button > 0) return; if (animando) corregir(); x0 = e.clientX; y0 = e.clientY; dx = 0; t0 = Date.now(); horiz = null; movido = false; });
  window.addEventListener("pointermove", e => {
    if (x0 === null) return; const mx = e.clientX - x0, my = e.clientY - y0;
    if (horiz === null && (Math.abs(mx) > 6 || Math.abs(my) > 6)) horiz = Math.abs(mx) > Math.abs(my);
    if (!horiz) return; dx = mx; movido = true; vp.classList.add("drag"); poner(false, dx);
  }, { passive: true });
  const soltar = () => {
    if (x0 === null) return; x0 = null; vp.classList.remove("drag"); if (!horiz) return;
    usuario(); const v = Math.abs(dx) / Math.max(1, Date.now() - t0);
    const pasos = Math.max(paso(), Math.round(Math.abs(dx) / ancho));
    if (Math.abs(dx) > ancho * .2 || v > .45) ir(idx + (dx < 0 ? pasos : -pasos)); else poner(true);
    setTimeout(() => movido = false, 60);
  };
  window.addEventListener("pointerup", soltar); window.addEventListener("pointercancel", soltar);
  vp.addEventListener("click", e => { if (movido) { e.preventDefault(); e.stopPropagation(); } }, true);
  vp.addEventListener("touchmove", e => { if (horiz) e.preventDefault(); }, { passive: false });
  vp.addEventListener("dragstart", e => e.preventDefault());
  const ajustar = () => { if (!medir()) return; if (animando) corregir(); else poner(false); armarPuntos(); };
  window.addEventListener("resize", ajustar);
  if (window.ResizeObserver) new ResizeObserver(() => ajustar()).observe(vp);   // vuelve a medir al reaparecer
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(ajustar);
  ajustar(); arrancar();
}
window.LunaSlider = { init, vigentes, tarjetas };
})();
