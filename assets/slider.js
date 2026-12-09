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
function vigentes(campanas) {
  const hoy = hoyAR();
  return (campanas || [])
    .filter(c => c.activo !== false && (!c.desde || c.desde <= hoy) && (!c.hasta || c.hasta >= hoy) && c.img && c.img.escritorio)
    .sort((a, b) => (a.orden || 0) - (b.orden || 0));
}

function init(host, conf, api) {
  const lista = vigentes(conf && conf.campanas);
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
  function ir(p) {
    if (!loop || animando) return;
    pos = p; animando = !!DUR; poner(pos, true); marcar();
    if (!DUR) corregir();
  }
  function corregir() {
    animando = false;
    if (pos === 0) { pos = n; poner(pos, false); }
    else if (pos === n + 1) { pos = 1; poner(pos, false); }
  }
  track.addEventListener("transitionend", e => { if (e.target === track) corregir(); });
  poner(pos, false); marcar();

  // reproducción automática con pausa
  let timer = null, pausaHasta = 0, encima = false;
  function tick() { if (!loop || reducir) return; if (encima || document.hidden || Date.now() < pausaHasta) return; ir(pos + 1); }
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
window.LunaSlider = { init, vigentes };
})();
