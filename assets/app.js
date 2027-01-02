/* Despensa Luna · tienda
   Todo el contenido sale de data.json. Este archivo no tiene precios ni productos escritos a mano. */
(() => {
"use strict";

/* ---------- utilidades ---------- */
const $ = id => document.getElementById(id);
const fmt = n => "$" + Math.round(n).toLocaleString("es-AR");
const norm = s => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
function el(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
function icon(name) { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); const u = document.createElementNS("http://www.w3.org/2000/svg", "use"); u.setAttribute("href", "#i-" + name); s.append(u); s.setAttribute("aria-hidden", "true"); return s; }
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem("dl_" + k)); return v == null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem("dl_" + k, JSON.stringify(v)); } catch (e) {} }
};

/* ---------- analítica (sin datos personales) ---------- */
const Analytics = {
  seen: new Set(),
  init(cfg) {
    window.dataLayer = window.dataLayer || [];
    const id = cfg && cfg.analytics && cfg.analytics.ga4;
    if (id && /^G-[A-Z0-9]+$/.test(id)) {
      const s = document.createElement("script"); s.async = true; s.src = "https://www.googletagmanager.com/gtag/js?id=" + id; document.head.append(s);
      window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag("js", new Date()); window.gtag("config", id, { anonymize_ip: true });
    }
  },
  // nombres de evento: visita, ver_producto, agregar_carrito, busqueda, clic_promocion, clic_whatsapp_pedido
  track(name, params) {
    const p = Object.assign({}, params || {});
    window.dataLayer = window.dataLayer || [];
    if (window.gtag) window.gtag("event", name, p); else window.dataLayer.push(Object.assign({ event: name }, p));
  }
};

/* ---------- estado ---------- */
let D, P = {}, cfg;
let cart = store.get("cart", {});          // { idProducto: cantidad }
let view = { tipo: "home", id: null };     // home | cat | need | filtro | busqueda
let q = "";
let comboFab = null, combosActivos = [];
let borrador = { nota: "" };

/* ---------- horario ---------- */
function horaLocal() {
  const z = (cfg.horario && cfg.horario.zona) || "America/Argentina/Buenos_Aires";
  try { const h = new Intl.DateTimeFormat("es-AR", { hour: "numeric", hour12: false, timeZone: z }).format(new Date()); return parseInt(h, 10) % 24; }
  catch (e) { return new Date().getHours(); }
}
const enPausa = () => !!(cfg.pausa && cfg.pausa.activa);
// horario extendido: noches (fecha en que empieza la noche) que cierran más tarde, ej. {"noches": ["2026-12-11"], "cierra": "01:30"}
function minutosAR(d) { const f = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Argentina/Buenos_Aires" }).formatToParts(d); const g = t => parseInt(f.find(x => x.type === t).value, 10); return (g("hour") % 24) * 60 + g("minute"); }
function fechaAR(d) { return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(d); }
function extendidoHoy() {
  const x = cfg.extendido; if (!x || !x.activa || !x.noches || !x.cierra) return null;
  try {
    const ahora = new Date(), m = minutosAR(ahora); const [hh, mm] = x.cierra.split(":").map(Number); const fin = hh * 60 + mm;
    const hoy = fechaAR(ahora), ayer = fechaAR(new Date(ahora.getTime() - 864e5));
    if (m < fin && x.noches.includes(ayer)) return { abierto: true, quedan: true };   // después de medianoche
    if (x.noches.includes(hoy)) return { abierto: false, quedan: true };               // hoy cierra tarde
    if (x.noches.some(n => n > hoy)) return { abierto: false, quedan: true };          // falta alguna noche
    return null;
  } catch (e) { return null; }
}
// días especiales: {"2027-01-01": {"abre": 13}}
function abreHoy() { const e = (cfg.especiales || {})[fechaAR(new Date())]; return e && typeof e.abre === "number" ? e.abre : cfg.horario.abre; }
function extTextos() { const x = cfg.extendido, ex = extendidoHoy(); let f = fechaAR(new Date()); if (ex && ex.abierto) f = fechaAR(new Date(Date.now() - 864e5)); const o = (x.textos || {})[f] || {}; return { titulo: o.titulo || x.titulo, texto: o.texto || x.texto || "" }; }
function abierto() { if (enPausa()) return false; const ex = extendidoHoy(); if (ex && ex.abierto) return true; const h = horaLocal(), a = abreHoy(), c = cfg.horario.cierra; return c > a ? (h >= a && h < c) : (h >= a || h < c); }
function franjaActual() {
  const ph = cfg.personalizacionHoraria; if (!ph || !ph.activa) return null;
  const h = horaLocal(); return (ph.franjas || []).find(f => h >= f.desde && h < f.hasta) || null;
}
function pausa() {
  const W = $("pausa"); if (!W) return;
  W.classList.remove("ext");
  if (!enPausa()) {
    const x = cfg.extendido;
    if (extendidoHoy() && x.titulo) { const tx = extTextos(); W.classList.add("ext"); $("pausaT").textContent = tx.titulo; $("pausaS").textContent = tx.texto; W.hidden = false; return; }
    W.hidden = true; return;
  }
  const p = cfg.pausa; $("pausaT").textContent = p.titulo || "Ya volvemos"; $("pausaS").textContent = p.texto || "";
  W.hidden = false;
}
function pintarEstado() {
  pausa();
  const e = $("estado"); const ab = abierto();
  e.className = "estado" + (ab ? "" : " cerrado");
  e.textContent = ab ? "Abierto" : "Cerrado";
  if (enPausa()) { e.append(el("span", "largo", " · ya volvemos")); return; }
  const x = cfg.extendido, hoyExt = x && x.activa && x.noches && (x.noches.includes(fechaAR(new Date())) || (extendidoHoy() || {}).abierto);
  const cierre = hoyExt ? x.cierra + " h" : String(cfg.horario.cierra % 24).padStart(2, "0") + " h";
  e.append(el("span", "largo", ab ? " · hasta las " + cierre : " · abrimos " + abreHoy() + " h"));
}

/* ---------- precios ---------- */
function promoActiva(p) {
  if (!p.promo || typeof p.promo.precio !== "number") return false;
  const soloPack = p.promo.pack && p.promo.pack.cant > 1 && p.promo.pack.precio < p.precio * p.promo.pack.cant;
  if (p.promo.precio > p.precio || (p.promo.precio === p.precio && !soloPack && !p.promo.ingreso)) return false;
  if (p.promo.hasta) { const fin = new Date(p.promo.hasta + "T23:59:59-03:00"); if (fin < new Date()) return false; }
  return true;
}
const precioDe = p => promoActiva(p) ? p.promo.precio : p.precio;
// promo por cantidad: {"pack": {"cant": 2, "precio": 8000}} dentro de promo
const packDe = p => promoActiva(p) && p.promo.pack && p.promo.pack.cant > 1 && p.promo.pack.precio < precioDe(p) * p.promo.pack.cant ? p.promo.pack : null;
function comboPrecio(c) {
  const suma = c.items.reduce((a, it) => a + (P[it.id] ? precioDe(P[it.id]) * it.q : 0), 0);
  let fin = suma; const d = c.descuento;
  if (d && d.valor > 0) fin = d.tipo === "pct" ? suma * (1 - d.valor / 100) : suma - d.valor;
  return { suma, fin: Math.max(0, Math.round(fin)) };
}
function precioNodo(p) {
  const w = el("div", "price" + (promoActiva(p) ? " oferta" : ""));
  if (promoActiva(p) && p.promo.precio < p.precio) w.append(el("s", null, fmt(p.precio)));
  w.append(el("small", null, "$"), document.createTextNode(Math.round(precioDe(p)).toLocaleString("es-AR")));
  if (esPeso(p)) w.append(el("span", "x-peso", " / " + gramos(uPeso(p))));
  const pk = packDe(p); if (pk) w.append(el("span", "x-pack", pk.cant + " por " + fmt(pk.precio)));
  return w;
}

/* ---------- venta por peso ---------- */
const esPeso = p => !!(p && p.peso);
const uPeso = p => (p.peso && p.peso.unidad) || 100;
const pasoPeso = p => (p.peso && p.peso.paso) || 50;
const minPeso = p => (p.peso && p.peso.minimo) || pasoPeso(p);
const gramos = g => g >= 1000 ? (g / 1000).toLocaleString("es-AR", { maximumFractionDigits: 2 }) + " kg" : g + " g";
const subtotal = (p, n) => { if (esPeso(p)) return precioDe(p) * n / uPeso(p); const pk = packDe(p); return pk ? Math.floor(n / pk.cant) * pk.precio + (n % pk.cant) * precioDe(p) : precioDe(p) * n; };
const cantTexto = (p, n) => esPeso(p) ? gramos(n) : String(n);
const precioTexto = p => fmt(precioDe(p)) + (esPeso(p) ? " / " + gramos(uPeso(p)) : "");
const cantCombo = (p, q) => esPeso(p) ? q * uPeso(p) : q;   // en combos, q = cantidad de unidades de precio (ej. 2 × 100 g)

/* ---------- carrito ---------- */
function setQ(id, n, origen) {
  const antes = cart[id] || 0;
  if (P[id] && P[id].soloCombo && n > 1) { n = 1; toast("Queda 1 solo"); }
  if (n <= 0) delete cart[id]; else cart[id] = n;
  store.set("cart", cart);
  if (n > antes) { const p = P[id]; Analytics.track("agregar_carrito", { item_id: id, categoria: p.c, cantidad: n - antes, origen: origen || "tarjeta" }); }
  refrescarControles(id); actualizarBarra(n > antes);
  if (!$("sheet").hidden && !$("sheet").dataset.done) pintarCarrito();
}
function lineas() { return Object.entries(cart).filter(([id]) => P[id]).map(([id, n]) => ({ p: P[id], n })); }
function total() { return lineas().reduce((a, x) => a + subtotal(x.p, x.n), 0); }
function unidades() { return lineas().reduce((a, x) => a + (esPeso(x.p) ? 1 : x.n), 0); }
function control(p, origen) {
  const n = cart[p.id] || 0;
  if (p.agotado) {
    const a = el("a", "add avisame"); a.href = waLink("¡Hola Despensa Luna! Avisame cuando vuelva a entrar: " + p.n + (p.p ? " (" + p.p + ")" : "") + ". ¡Gracias!");
    a.target = "_blank"; a.rel = "noopener"; a.append(icon("wa"), document.createTextNode("Avisame"));
    a.setAttribute("aria-label", "Sin stock. Avisame por WhatsApp cuando vuelva " + p.n);
    a.onclick = () => Analytics.track("avisame_stock", { item_id: p.id });
    return a;
  }
  if (!n) {
    const b = el("button", "add"); b.append(icon("plus"), document.createTextNode(esPeso(p) ? "Agregar " + gramos(minPeso(p)) : "Agregar"));
    b.setAttribute("aria-label", "Agregar " + p.n); b.onclick = () => { setQ(p.id, esPeso(p) ? minPeso(p) : 1, origen); toast(p.n + " agregado" + (esPeso(p) ? " (" + gramos(minPeso(p)) + ")" : "")); };
    return b;
  }
  if (esPeso(p)) {
    const w = el("div", "qty peso"), st = pasoPeso(p), mn = minPeso(p);
    const m = el("button"); m.append(icon("minus")); m.setAttribute("aria-label", n <= mn ? "Quitar " + p.n : "Restar " + st + " g de " + p.n); m.onclick = () => setQ(p.id, n - st < mn ? 0 : n - st, origen);
    const c = el("span", null, gramos(n)); c.setAttribute("aria-label", gramos(n) + " en el pedido");
    const pl = el("button"); pl.append(icon("plus")); pl.setAttribute("aria-label", "Sumar " + st + " g de " + p.n); pl.onclick = () => setQ(p.id, n + st, origen);
    w.append(m, c, pl); return w;
  }
  const w = el("div", "qty");
  const m = el("button"); m.append(icon("minus")); m.setAttribute("aria-label", "Quitar uno de " + p.n); m.onclick = () => setQ(p.id, n - 1, origen);
  const c = el("span", null, String(n)); c.setAttribute("aria-label", n + " en el pedido");
  const pl = el("button"); pl.append(icon("plus")); pl.setAttribute("aria-label", "Agregar otro " + p.n); pl.onclick = () => setQ(p.id, n + 1, origen);
  w.append(m, c, pl); return w;
}
function refrescarControles(id) {
  document.querySelectorAll('[data-pid="' + id + '"]').forEach(card => {
    const slot = card.querySelector(".ctl"); slot.textContent = ""; slot.append(control(P[id], card.dataset.origen));
  });
}
function actualizarBarra(pop) {
  const u = unidades(); $("cartbar").hidden = !u; $("cnt").textContent = u; $("ctot").textContent = fmt(total());
  const b = $("badge"); b.hidden = !u; b.textContent = u;
  if (pop) { const cb = $("cartbar"); cb.classList.remove("salta"); void cb.offsetWidth; cb.classList.add("salta"); }
}
let tT;
function toast(msg) {
  const t = $("toast"); t.textContent = ""; t.append(icon("check"), document.createTextNode(msg)); t.hidden = false;
  clearTimeout(tT); tT = setTimeout(() => t.hidden = true, 1600);
}

/* ---------- tarjeta de producto ---------- */
const visto = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) { const id = e.target.dataset.pid; visto.unobserve(e.target); if (!Analytics.seen.has(id)) { Analytics.seen.add(id); Analytics.track("ver_producto", { item_id: id }); } }
}), { threshold: .6 }) : null;
const hoyAR = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const terminaHoy = x => !!(x && x.hasta && x.hasta === hoyAR());
const ultimoDia = () => D.productos.some(p => promoActiva(p) && !p.agotado && p.promo.finde && terminaHoy(p.promo)) || (D.combos || []).some(c => c.activo !== false && terminaHoy(c));
function ultimoBanner() {
  const W = $("ultW"); if (!W) return; W.hidden = !ultimoDia();
  W.onclick = () => { Analytics.track("clic_promocion", { promo_id: "ultimo_dia", tipo: "banner" }); irA("promosW"); };
}
function etiqueta(p) {
  if (p.agotado) { // "ingresa": "AAAA-MM-DD" avisa cuándo vuelve; pasada la fecha queda SIN STOCK
    const man = new Date(Date.now() + 21 * 3600e3).toISOString().slice(0, 10);
    return p.ingresa === man ? ["dest", "INGRESA MAÑANA"] : p.ingresa === hoyAR() ? ["dest", "INGRESA HOY"] : ["sin", "SIN STOCK"];
  }
  if (promoActiva(p) && p.promo.ingreso) return ["oferta", "OFERTA INGRESO"];
  if (promoActiva(p)) return terminaHoy(p.promo) ? ["oferta ultimo", "ÚLTIMO DÍA"] : ["oferta", "OFERTA"];
  if (p.nuevo) return ["nuevo", "NUEVO"];
  if (p.destacado) return ["dest", "DESTACADO"];
  return null;
}
function imgNodo(src, alt, eager) {
  const i = el("img"); i.src = src; i.alt = alt; i.loading = eager ? "eager" : "lazy"; i.decoding = "async"; i.width = 300; i.height = 300; return i;
}
// producto sin precio cargado ("consultar": true): se pregunta por WhatsApp, no entra al carrito
function botonConsulta(p) {
  const a = el("a", "btn btn-green consulta"); a.target = "_blank"; a.rel = "noopener";
  a.href = "https://wa.me/" + cfg.whatsapp + "?text=" + encodeURIComponent("Hola! Quería consultar el precio de: " + p.n);
  a.append(icon("wa"), document.createTextNode("Consultar")); return a;
}
function tarjeta(p, origen) {
  const c = el("article", "card" + (p.agotado ? " agotado" : "")); c.dataset.pid = p.id; c.dataset.origen = origen || "catalogo";
  const t = etiqueta(p); if (t) c.append(el("span", "tag " + t[0], t[1]));
  const ph = el("div", "ph");
  if (p.img) ph.append(imgNodo(p.img, p.n + (p.p ? " " + p.p : ""))); else { const s = icon("bag"); s.classList.add("none"); ph.append(s); }
  const ctl = el("div", "ctl"); ctl.style.marginTop = "auto"; ctl.append(p.consultar && !p.agotado ? botonConsulta(p) : control(p, origen));
  c.append(ph, el("h3", "nm", p.n), el("div", "pr", p.p || " "), p.consultar ? el("div", "price consultar", "Consultá el precio") : precioNodo(p), ctl);
  c.querySelector("h3").style.font = "inherit"; c.querySelector("h3").className = "nm";
  if (visto) visto.observe(c);
  return c;
}

/* ---------- inicio ---------- */
const fotoDe = id => P[id] && P[id].img;
const seccionOn = k => (cfg.secciones || {})[k] !== false; // config.secciones prende o apaga secciones
function slider() {
  if (!window.LunaSlider) return;
  window.LunaSlider.init($("slider"), D.slider, {
    ir: dest => {
      if (dest === "buscar") { irA("buscar"); setTimeout(() => $("q").focus({ preventScroll: true }), 450); return; }
      if (dest && dest[0] === "#") { irA(dest.slice(1)); return; }
      ir(dest || "home");
    },
    precio: id => { const p = P[id]; return p && !p.agotado ? { nombre: p.n, texto: fmt(precioDe(p)) } : null; },
    track: (c, i) => Analytics.track("clic_promocion", { promo_id: "banner_" + c.id, tipo: "banner", posicion: i + 1 })
  });
}
function campanas() {
  const C = $("camps"); C.textContent = "";
  const lista = [];
  const f = franjaActual();
  if (f) { const nd = D.necesidades.find(n => n.id === f.necesidad); if (nd) lista.push({ k: "Ahora", t: f.titulo, go: "n:" + nd.id, tema: "amarillo", fotos: productosNecesidad(nd).filter(p => p.img).sort((a, b) => b.recorte - a.recorte).slice(0, 3), id: "horario_" + nd.id }); }
  const nuevos = D.productos.filter(p => p.nuevo && p.img).sort((a, b) => b.recorte - a.recorte);
  if (nuevos.length) lista.push({ k: "Recién llegados", t: "Nuevos ingresos", go: "f:nuevo", tema: "rojo", fotos: nuevos.slice(0, 3), id: "nuevos" });
  const calor = D.necesidades.find(n => n.id === "calor");
  if (calor) lista.push({ k: "Para este calor", t: "Bebidas y helados", go: "n:calor", tema: "oscuro", fotos: ["coca-cola-225", "heineken-lata-710", "palito-naranja-grido"].map(id => P[id]).filter(p => p && p.img), id: "calor" });
  (D.campanas || []).forEach(x => lista.push(x));
  lista.forEach(x => {
    const b = el("button", "camp t-" + (x.tema || "crema"));
    const tx = el("div"); tx.append(el("div", "k", x.k), el("h3", null, x.t)); const g = el("span", "go", "Ver productos"); g.append(icon("arrow")); tx.append(g);
    const ph = el("div", "ph"); (x.fotos || []).forEach(f => { const src = typeof f === "string" ? f : f.img; const i = imgNodo(src, ""); i.removeAttribute("width"); i.removeAttribute("height"); if (typeof f !== "string" && !f.recorte) i.className = "boxed"; ph.append(i); });
    b.append(tx, ph); b.onclick = () => { Analytics.track("clic_promocion", { promo_id: x.id, tipo: "campana" }); ir(x.go); };
    C.append(b);
  });
}
function relampagoActivo() { return (D.combos || []).find(c => c.relampago && c.activo !== false && (!c.hasta || new Date(c.hasta + "T23:59:59-03:00") >= new Date()) && c.items.every(it => P[it.id] && !P[it.id].agotado)); }
function relampago() {
  const W = $("relW"); if (!W) return; const c = relampagoActivo(); W.hidden = !c; if (!c) return;
  const B = $("rel"); B.textContent = "";
  const fotos = el("div", "rel-f"); c.items.forEach(it => { const im = el("img"); im.src = P[it.id].img; im.alt = P[it.id].n; im.loading = "eager"; fotos.append(im); });
  const tx = el("div", "rel-t");
  tx.append(el("span", "rel-k", "Oferta relámpago"), el("h2", null, c.n), el("p", "rel-s", c.sub || ""));
  const pr = el("div", "rel-p"); pr.append(el("b", null, fmt(comboPrecio(c).fin)));
  const btn = el("button", "btn rel-b"); btn.type = "button";
  const enCarro = () => c.items.every(it => (cart[it.id] || 0) >= it.q);
  const pintarB = () => { btn.textContent = enCarro() ? "✓ En tu pedido" : "Lo quiero"; };
  btn.onclick = () => { if (enCarro()) { abrirCarrito(); return; } c.items.forEach(it => setQ(it.id, Math.max(cart[it.id] || 0, it.q), "relampago")); Analytics.track("clic_promocion", { promo_id: c.id, tipo: "relampago" }); toast("Agregado a tu pedido"); pintarB(); };
  pintarB(); pr.append(btn); tx.append(pr);
  B.append(fotos, tx);
}
function promos() {
  const ps = D.productos.filter(p => promoActiva(p) && !p.agotado).sort((a, b) => (terminaHoy(b.promo) - terminaHoy(a.promo)) || (!!b.promo.finde - !!a.promo.finde));
  const finde = ps.some(p => p.promo.finde), ult = ultimoDia(); $("promosT").textContent = ult ? "Último día: ofertas del finde" : finde ? "Ofertas del finde" : "Ofertas";
  const sub = $("promosS"); if (sub) { sub.hidden = !finde; sub.textContent = ult ? "Terminan hoy a la medianoche" : "Solo hasta el domingo"; }
  $("promosW").hidden = !ps.length; const R = $("promos"); R.textContent = ""; R.className = "rail prods";
  ps.forEach(p => R.append(tarjeta(p, "promo")));
}
function combos() {
  const cs = (!seccionOn("combos") ? [] : D.combos || []).filter(c => c.activo !== false && (!c.hasta || new Date(c.hasta + "T23:59:59-03:00") >= new Date()) && !c.relampago && c.items.every(it => P[it.id])).sort((a, b) => !!b.hasta - !!a.hasta);
  $("combosW").hidden = !cs.length; const R = $("combos"); R.textContent = "";
  const temas = ["rojo", "amarillo", "vino", "crema"];
  const crear = (c, n) => () => {
    const pr = comboPrecio(c), agot = c.items.some(it => P[it.id].agotado);
    const a = el("article", "cmb t-" + (c.tema || temas[n % temas.length]));
    // cabecera
    const top = el("div", "cmb-top");
    const hd = el("div", "cmb-hd"); hd.append(el("span", "cmb-k", terminaHoy(c) ? "Último día · Combo Luna" : "Combo Luna"), el("h3", null, c.n));
    const sh = el("button", "cmb-share"); sh.type = "button"; sh.setAttribute("aria-label", "Compartir combo " + c.n); sh.append(icon("share"));
    sh.onclick = () => { const url = (D.config.url || location.href.split("#")[0]); const t = "Combo " + c.n + " a " + fmt(pr.fin) + " en Despensa Luna, con envío sin cargo en Cardales Chico.";
      Analytics.track("compartir", { tipo: "combo", promo_id: c.id });
      if (navigator.share) navigator.share({ title: "Despensa Luna", text: t, url }).catch(() => {}); else window.open("https://wa.me/?text=" + encodeURIComponent(t + "\n" + url), "_blank", "noopener"); };
    top.append(hd, sh);
    // góndola con fotos recortadas
    const g = el("div", "cmb-g"); g.setAttribute("aria-hidden", "true");
    c.items.slice(0, 4).forEach((it, k) => { const src = "img/recorte/" + it.id + ".webp"; const im = imgNodo(src, ""); im.removeAttribute("width"); im.removeAttribute("height");
      im.onerror = () => { const f = P[it.id].img; if (f && !im.src.endsWith(f)) im.src = f; else (im.closest(".cmb-ph") || im).hidden = true; }; if (it.q > 1 || esPeso(P[it.id])) { const w = el("span", "cmb-ph"); w.append(im, el("b", "cmb-q", esPeso(P[it.id]) ? gramos(cantCombo(P[it.id], it.q)) : "×" + it.q)); g.append(w); } else g.append(im); });
    if (pr.fin < pr.suma) { const sl = el("span", "cmb-sello"); sl.append(el("small", null, "Ahorrás"), document.createTextNode(fmt(pr.suma - pr.fin))); g.append(sl); }
    // cuerpo
    const body = el("div", "cmb-body");
    const ul = el("ul"); c.items.forEach(it => { const p = P[it.id]; const li = el("li"); li.append(el("b", null, esPeso(p) ? gramos(cantCombo(p, it.q)) : it.q + "×"), el("span", null, p.n + (p.p && !esPeso(p) && p.p.length <= 16 ? " " + p.p : ""))); ul.append(li); });
    const pw = el("div", "price" + (pr.fin < pr.suma ? " oferta" : ""));
    if (pr.fin < pr.suma) pw.append(el("s", null, fmt(pr.suma)));
    pw.append(el("small", null, "$"), document.createTextNode(pr.fin.toLocaleString("es-AR")));
    const b = el("button", "btn btn-red cmb-add"); b.type = "button"; b.append(icon(agot ? "x" : "bag"), document.createTextNode(agot ? "Sin stock" : "Agregar combo")); b.disabled = agot;
    b.onclick = () => { c.items.forEach(it => { cart[it.id] = (cart[it.id] || 0) + cantCombo(P[it.id], it.q); }); store.set("cart", cart);
      c.items.forEach(it => refrescarControles(it.id)); actualizarBarra(true); toast("Combo " + c.n + " agregado");
      b.classList.add("ok"); setTimeout(() => b.classList.remove("ok"), 900);
      Analytics.track("clic_promocion", { promo_id: c.id, tipo: "combo" }); Analytics.track("agregar_carrito", { item_id: "combo_" + c.id, cantidad: 1, origen: "combo" }); };
    const ft = el("div", "cmb-ft"); ft.append(pw, b);
    body.append(ul, ft); a.append(top, g, body);
    return a;
  };
  comboFab = crear; combosActivos = cs;
  if (window.LunaSlider && LunaSlider.tarjetas) LunaSlider.tarjetas(R, cs.map((c, n) => crear(c, n)), { etiqueta: "Combos Luna", clase: "crs-cmb", autoplayMs: (D.slider || {}).autoplayMs, transicionMs: (D.slider || {}).transicionMs });
  else cs.forEach((c, n) => R.append(crear(c, n)()));
}
function productosNecesidad(nd) {
  if (nd.cats) return D.productos.filter(p => nd.cats.includes(p.c));
  return (nd.ids || []).map(id => P[id]).filter(Boolean);
}
function necesidades() {
  const N = $("needs"); N.textContent = ""; N.closest("section").hidden = !seccionOn("necesidades"); if (!seccionOn("necesidades")) return; const f = franjaActual();
  D.necesidades.filter(n => n.enMenu !== false).forEach(n => {
    const b = el("button", "need" + (f && f.necesidad === n.id ? " ahora" : ""));
    if (fotoDe(n.foto)) { const i = imgNodo(fotoDe(n.foto), ""); i.width = 64; i.height = 64; b.append(i); }
    const t = el("span"); t.append(el("b", null, n.n), el("small", null, n.sub || "")); b.append(t);
    b.onclick = () => { Analytics.track("clic_promocion", { promo_id: "necesidad_" + n.id, tipo: "necesidad" }); ir("n:" + n.id); };
    N.append(b);
  });
}
function navidadActiva() { const n = cfg.navidad; return !!(n && n.activa && (!n.hasta || hoyAR() <= n.hasta)); }
function navidad() {
  const W = $("navW"), on = navidadActiva();
  document.documentElement.classList.toggle("navidad", on);
  const CW = $("combosW"), CT = $("combosT"), CP = CW && CW.querySelector(".sec-h p");
  if (CT && !CT.dataset.base) { CT.dataset.base = CT.firstChild.textContent; if (CP) CP.dataset.base = CP.textContent; }
  if (on && CW) { W.after(CW); CT.firstChild.textContent = "Ofertas navideñas"; if (CP) CP.textContent = "Combos para las fiestas, con ahorro de verdad"; }
  else if (CT && CT.dataset.base) { CT.firstChild.textContent = CT.dataset.base; if (CP) CP.textContent = CP.dataset.base; }
  if (!on) { W.hidden = true; return; }
  const n = cfg.navidad, ps = (n.ids || []).map(id => P[id]).filter(p => p && !p.agotado && !p.soloCombo);
  if (n.titulo) $("navT").textContent = n.titulo; if (n.k) $("navK").textContent = n.k;
  W.hidden = !ps.length; const R = $("navR"); R.textContent = ""; ps.forEach(p => R.append(tarjeta(p, "navidad"))); flechas("navR");
}
function premium() {
  const W = $("premW"); if (!W) return;
  const ps = !seccionOn("premium") ? [] : D.productos.filter(p => p.c === "premium" && !p.agotado && !p.soloCombo);
  const CW = $("combosW"); if (CW && CW.parentNode) CW.after(W);
  W.hidden = !ps.length; const R = $("premR"); R.textContent = ""; ps.forEach(p => R.append(tarjeta(p, "premium"))); flechas("premR");
}
function parrilla() {
  const W = $("parrW"); if (!W) return; const nd = D.necesidades.find(n => n.id === "parrilla");
  const ps = nd && seccionOn("parrilla") ? productosNecesidad(nd).filter(p => !p.agotado) : [];
  W.hidden = !ps.length; const R = $("parrR"); R.textContent = ""; if (!ps.length) return;
  if (window.LunaSlider && LunaSlider.tarjetas) LunaSlider.tarjetas(R, ps.map(p => () => tarjeta(p, "parrilla")), { etiqueta: "Para la parrilla", clase: "crs-prods", paso: 5, autoplayMs: (D.slider || {}).autoplayMs, transicionMs: (D.slider || {}).transicionMs });
  else { R.className = "rail prods"; ps.forEach(p => R.append(tarjeta(p, "parrilla"))); }
}
function rieles() {
  navidad(); premium(); parrilla();
  const f = franjaActual();
  let dest = D.productos.filter(p => p.destacado && !p.agotado).sort((a, b) => (!!b.destacadoPrimero - !!a.destacadoPrimero) || (!!b.img - !!a.img));
  if (f) { const nd = D.necesidades.find(n => n.id === f.necesidad); if (nd) { const ids = new Set(productosNecesidad(nd).map(p => p.id)); dest = dest.sort((a, b) => ids.has(b.id) - ids.has(a.id)); } }
  $("destW").hidden = !dest.length; const R1 = $("dest"); R1.textContent = ""; dest.forEach(p => R1.append(tarjeta(p, "destacados")));
  const nue = D.productos.filter(p => p.nuevo && !p.agotado).sort((a, b) => (b.ingreso || "").localeCompare(a.ingreso || "") || (!!b.img - !!a.img));
  $("nuevosW").hidden = !nue.length; const R2 = $("nuevos"); R2.textContent = "";
  if (window.LunaSlider && LunaSlider.tarjetas) LunaSlider.tarjetas(R2, nue.map(p => () => tarjeta(p, "nuevos")), { etiqueta: "Nuevos ingresos", clase: "crs-prods", paso: 5, autoplayMs: (D.slider || {}).autoplayMs, transicionMs: (D.slider || {}).transicionMs });
  else { R2.className = "rail prods"; nue.forEach(p => R2.append(tarjeta(p, "nuevos"))); }
}
function repetir() {
  const W = $("repetirW"); if (!cfg.repetirPedido) { W.hidden = true; return; } // apagado a pedido de Fran
  const u = store.get("ultimo", null);
  if (!u || !u.items || !u.items.length || unidades()) { W.hidden = true; return; }
  const items = u.items.filter(it => P[it.id] && !P[it.id].agotado); if (!items.length) { W.hidden = true; return; }
  W.hidden = false; const R = $("repetir"); R.textContent = "";
  const tx = el("div"); tx.append(el("b", null, "¿Repetimos tu último pedido?"), el("small", null, items.map(it => it.q + " " + P[it.id].n).join(", ")));
  const b = el("button", "btn btn-red", "Repetir");
  b.onclick = () => { items.forEach(it => cart[it.id] = it.q); store.set("cart", cart); items.forEach(it => refrescarControles(it.id)); actualizarBarra(true); W.hidden = true; toast("Agregamos tu último pedido"); Analytics.track("clic_promocion", { promo_id: "repetir_pedido", tipo: "repetir" }); };
  R.append(icon("repeat"), tx, b);
}

/* ---------- categorías y catálogo ---------- */
function chips() {
  const C = $("cats"); C.textContent = "";
  const opts = [{ k: "home", n: "Todo" }, ...(seccionOn("combos") ? [{ k: "f:combos", n: "Combos", ic: "bag", cls: "esp combos" }] : []), { k: "f:ofertas", n: "Ofertas", ic: "tag", cls: "esp ofertas" }];
  D.categorias.forEach(c => { const first = D.productos.find(p => p.c === c.id && p.img); opts.push({ k: "c:" + c.id, n: c.n.split(",")[0].split(" y ")[0], img: first && first.img }); });
  opts.forEach(o => {
    const b = el("button", "cat" + (o.img ? "" : o.ic ? " " + o.cls : " txt"));
    if (o.img) { const i = imgNodo(o.img, ""); i.width = 28; i.height = 28; b.append(i); }
    if (o.ic) { const s = el("span", "cat-ic"); s.append(icon(o.ic)); b.append(s); }
    b.append(document.createTextNode(o.n)); b.dataset.k = o.k;
    b.setAttribute("aria-pressed", String(claveVista() === o.k));
    b.onclick = () => ir(o.k);
    C.append(b);
  });
}
function claveVista() { return view.tipo === "home" ? "home" : view.tipo === "cat" ? "c:" + view.id : view.tipo === "need" ? "n:" + view.id : view.tipo === "filtro" ? "f:" + view.id : "q"; }
/* ---------- historial: que funcione el "atrás" del celular ---------- */
let pasos = 0; // vistas abiertas desde el inicio
const claveAHash = k => k === "home" ? "" : "#" + k.replace(":", "-");
function hashAClave(h) {
  h = (h || "").replace(/^#/, ""); const i = h.indexOf("-"); if (i < 1) return null;
  const t = h.slice(0, i), id = h.slice(i + 1);
  if (t === "c" && D.categorias.some(c => c.id === id)) return "c:" + id;
  if (t === "n" && (D.necesidades || []).some(n => n.id === id)) return "n:" + id;
  if (t === "f" && ["nuevo", "dest", "combos", "ofertas"].includes(id) && (id !== "combos" || seccionOn("combos"))) return "f:" + id;
  return null;
}
function claveActual() { return view.tipo === "home" ? "home" : (view.tipo === "cat" ? "c:" : view.tipo === "need" ? "n:" : "f:") + view.id; }
function ir(k, sinScroll, desdeHistorial) {
  if (!desdeHistorial && history.pushState) {
    if (k === "home") { if (pasos > 0) { history.go(-pasos); return; } }
    else if (k !== claveActual()) { pasos++; history.pushState({ k, n: pasos }, "", location.pathname + location.search + claveAHash(k)); }
  }
  q = ""; $("q").value = ""; $("qClear").hidden = true;
  if (k === "home") view = { tipo: "home" };
  else { const [t, id] = k.split(":"); view = { tipo: t === "c" ? "cat" : t === "n" ? "need" : "filtro", id }; }
  pintar(); if (!sinScroll) irA(view.tipo === "home" ? "top" : "catalogo");
}
function irA(id) { const e = $(id); if (!e) return; if (id === "top") window.scrollTo({ top: 0, behavior: "smooth" }); else e.scrollIntoView({ behavior: "smooth", block: "start" }); }
function seccionGrid(titulo, ps, origen, cat) {
  const s = el("div", "cat-sec" + (titulo ? " con-h" : ""));
  if (cat) s.dataset.cat = cat;
  if (titulo) {
    const h = el("div", "cs-h");
    const f = ps.find(p => p.img);
    if (f) { const ph = el("span", "cs-f"); const i = imgNodo(f.img, ""); ph.append(i); h.append(ph); }
    const t = el("div", "cs-t"); t.append(el("h3", null, titulo), el("span", "cs-n", ps.length + (ps.length === 1 ? " producto" : " productos"))); h.append(t);
    if (cat) { const b = el("button", "cs-v"); b.type = "button"; b.append(document.createTextNode("Ver todo"), icon("arrow")); b.setAttribute("aria-label", "Ver solo " + titulo); b.onclick = () => ir("c:" + cat); h.append(b); }
    s.append(h);
  }
  const g = el("div", "grid"); ps.slice().sort((a, b) => !!a.agotado - !!b.agotado).forEach(p => g.append(tarjeta(p, origen))); s.append(g); return s;
}
function vacio(msg) {
  const e = el("div", "empty"); e.append(el("p", null, msg));
  const b = el("a", "btn btn-green"); b.append(icon("wa"), document.createTextNode("Preguntanos por WhatsApp"));
  b.href = waLink("¡Hola Despensa Luna! ¿Tienen " + (q || "este producto") + "?"); b.target = "_blank"; b.rel = "noopener";
  e.append(b); return e;
}
function pintar() {
  const L = $("lista"); L.textContent = "";
  const enHome = view.tipo === "home" && !q;
  $("home").hidden = !enHome; $("hero").hidden = !enHome; $("volver").hidden = enHome;
  document.querySelectorAll("#cats .cat").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.k === claveVista())));
  const T = $("catT");
  if (q) {
    const nq = norm(q).trim(); const palabras = nq.split(/\s+/);
    const txt = p => norm(p.n + " " + p.p + " " + (D.categorias.find(c => c.id === p.c) || {}).n);
    let res = D.productos.filter(p => palabras.every(w => txt(p).includes(w)));
    if (!res.length) { const utiles = palabras.filter(w => w.length > 2); res = D.productos.map(p => ({ p, s: utiles.filter(w => txt(p).includes(w)).length })).filter(x => x.s).sort((a, b) => b.s - a.s).map(x => x.p); }
    T.textContent = "Resultados para «" + q.trim() + "»";
    if (!res.length) { L.append(vacio("No encontramos «" + q.trim() + "» en la tienda. Capaz lo tenemos igual: preguntanos.")); return; }
    L.append(el("p", "res-count", res.length + (res.length === 1 ? " producto" : " productos")), seccionGrid(null, res, "busqueda")); return;
  }
  if (view.tipo === "cat") { const c = D.categorias.find(x => x.id === view.id); T.textContent = c ? c.n : "Productos"; L.append(seccionGrid(null, D.productos.filter(p => p.c === view.id), "categoria")); return; }
  if (view.tipo === "need") { const n = D.necesidades.find(x => x.id === view.id); T.textContent = n ? n.n : "Productos"; const ps = n ? productosNecesidad(n) : [];
    if (n && n.cats) n.cats.forEach(cid => { const c = D.categorias.find(x => x.id === cid); const g = ps.filter(p => p.c === cid); if (g.length) L.append(seccionGrid(c ? c.n : "", g, "necesidad", c && c.id)); });
    else L.append(seccionGrid(null, ps, "necesidad")); return; }
  if (view.tipo === "filtro" && view.id === "combos") {
    T.textContent = "Combos Luna";
    const g = el("div", "cmb-grid"); combosActivos.forEach((c, n) => g.append(comboFab(c, n)())); L.append(g); return;
  }
  if (view.tipo === "filtro" && view.id === "ofertas") {
    T.textContent = "Ofertas"; const ps = D.productos.filter(p => promoActiva(p) && !p.agotado);
    if (ps.length) { L.append(el("p", "res-count", ps.length + (ps.length === 1 ? " producto en oferta" : " productos en oferta")), seccionGrid(null, ps, "ofertas")); return; }
    const e = el("div", "empty"); e.append(el("p", null, seccionOn("combos") ? "Esta semana todavía no hay ofertas cargadas. Mientras tanto, mirá los combos: todo junto, con un solo toque." : "Esta semana todavía no hay ofertas cargadas."));
    const b = el("button", "btn btn-red", "Ver combos"); b.type = "button"; b.onclick = () => ir("f:combos"); if (seccionOn("combos")) e.append(b); L.append(e); return;
  }
  if (view.tipo === "filtro") { const nuevo = view.id === "nuevo"; T.textContent = nuevo ? "Nuevos ingresos" : "Destacados"; L.append(seccionGrid(null, D.productos.filter(p => nuevo ? p.nuevo : p.destacado), view.id)); return; }
  T.textContent = "Todos los productos";
  D.categorias.forEach(c => { const ps = D.productos.filter(p => p.c === c.id); if (ps.length) L.append(seccionGrid(c.n, ps, "catalogo", c.id)); });
}

/* ---------- recomendaciones ---------- */
function sugerencias() {
  const enCarro = new Set(Object.keys(cart)); const out = [];
  (D.recomendaciones || []).forEach(r => {
    const dispara = lineas().some(x => (r.si && r.si.includes(x.p.id)) || (r.siCat && r.siCat.includes(x.p.c)));
    if (dispara) r.sugerir.forEach(id => { if (P[id] && !P[id].agotado && !enCarro.has(id) && !out.includes(id)) out.push(id); });
  });
  return out.slice(0, 3).map(id => P[id]);
}

/* ---------- pedido ---------- */
function waLink(texto) { return "https://wa.me/" + cfg.whatsapp + "?text=" + encodeURIComponent(texto); }
// envío según el barrio elegido (0 = sin cargo)
function barrioElegido() { const sel = $("fBar"); const id = sel ? sel.value : (store.get("datos", {}).barrio || ""); return (cfg.barrios || []).find(b => b.id === id) || null; }
// primer pedido bonificado en barrios con "primerGratis" (hasta "primerGratisHasta" si existe)
function primerBonificado(b) { b = b || barrioElegido(); return !!(b && b.envio && b.primerGratis && (!b.primerGratisHasta || hoyAR() <= b.primerGratisHasta) && !store.get("yaPidio_" + b.id, false)); }
function costoEnvio() { const b = barrioElegido(); return b && b.envio && !primerBonificado(b) ? b.envio : 0; }
function pintarEnvio() {
  const e = costoEnvio(), b = barrioElegido(), ev = $("envioTxt"), tb = $("totB");
  if (ev) ev.textContent = e ? "Envío a " + b.n + ": " + fmt(e) + " · sin mínimo de compra" : primerBonificado(b) ? "¡Primer pedido en " + b.n + ": envío bonificado! (después " + fmt(b.envio) + ") · sin mínimo" : b ? "Envío sin cargo · sin mínimo de compra" : "Envío sin cargo en Cardales Chico · " + fmt(((cfg.barrios || []).find(x => x.envio) || {}).envio || 0) + " a otros barrios";
  if (tb) tb.textContent = fmt(total() + e);
}
function mensaje(datos) {
  const L = lineas();
  let m = "¡Hola Despensa Luna! Quiero hacer este pedido:\n\n" + L.map(({ p, n }) => esPeso(p) ? "• " + gramos(n) + " de " + p.n + (p.p ? " (" + p.p + ")" : "") + " — " + fmt(subtotal(p, n)) + " (peso aprox.)" : "• " + n + " × " + p.n + (p.p ? " (" + p.p + ")" : "") + " — " + fmt(subtotal(p, n))).join("\n");
  const env = datos.envio || 0;
  if (env) m += "\n\nSubtotal: " + fmt(total()) + "\nEnvío: " + fmt(env) + "\nTotal estimado: " + fmt(total() + env);
  else m += "\n\nTotal estimado: " + fmt(total()) + (datos.bonif ? "\nEnvío: bonificado (primer pedido en " + datos.bonif + ")" : "\nEnvío: sin cargo");
  m += "\nNombre: " + datos.nom + (datos.barrio ? "\nBarrio: " + datos.barrio : "") + "\nDirección: " + datos.dir;
  if (datos.pago) m += "\nPago: " + datos.pago;
  if (datos.nota) m += "\nNota: " + datos.nota;
  if (datos.codigo) m += "\nPedido: #" + datos.codigo;
  if (enPausa()) m += "\n(Lo hice con el local cerrado: queda pendiente hasta que vuelvan.)";
  m += "\n\nQuedo a la espera de la confirmación. ¡Gracias!";
  return m;
}
function abrirCarrito() { const s = $("sheet"); delete s.dataset.done; pintarCarrito(); s.hidden = false; document.body.classList.add("carro-abierto"); document.body.style.overflow = "hidden"; setTimeout(() => $("closeSheet").focus(), 30); }
function cerrarCarrito() { $("sheet").hidden = true; document.body.classList.remove("carro-abierto"); document.body.style.overflow = ""; if ($("sheet").dataset.done) { delete $("sheet").dataset.done; repetir(); } }
function campo(label, id, tipo, val, attrs) {
  const w = el("div"); const l = el("label", null, label); l.htmlFor = id;
  const i = el(tipo === "textarea" ? "textarea" : "input"); i.id = id; if (tipo !== "textarea") i.type = tipo; i.value = val || "";
  Object.entries(attrs || {}).forEach(([k, v]) => i.setAttribute(k, v));
  const e = el("div", "err"); e.id = id + "Err"; e.hidden = true; w.append(l, i, e); return w;
}
function pintarCarrito() {
  const B = $("sheetBody"); B.textContent = ""; $("sheetT").textContent = "Tu pedido";
  const L = lineas();
  if (!L.length) { const e = el("div", "empty"); e.append(el("p", null, "Todavía no agregaste productos.")); const b = el("button", "btn btn-red", "Ver productos"); b.onclick = () => { cerrarCarrito(); irA("buscar"); }; e.append(b); B.append(e); return; }
  L.forEach(({ p, n }) => {
    const li = el("div", "li"); li.dataset.pid = p.id; li.dataset.origen = "carrito";
    if (p.img) { const i = imgNodo(p.img, ""); i.width = 46; i.height = 46; li.append(i); } else li.append(el("div", "noimg"));
    const t = el("div", "t"); t.append(el("b", null, p.n), el("span", null, [p.p, esPeso(p) ? precioTexto(p) : fmt(precioDe(p)) + " c/u"].filter(Boolean).join(" · ")));
    const ctl = el("div", "ctl"); ctl.append(control(p, "carrito"));
    const lr = el("div", "lrow"); lr.append(ctl, el("div", "sub", fmt(subtotal(p, n))));
    li.append(t, lr); B.append(li);
  });
  const sg = sugerencias();
  if (sg.length) {
    const w = el("div", "sugg"); w.append(el("h3", null, "Suele ir bien con tu pedido"));
    const r = el("div", "sugg-row");
    sg.forEach(p => { const c = el("div", "sg"); if (p.img) { const i = imgNodo(p.img, ""); i.width = 60; i.height = 60; c.append(i); }
      c.append(el("b", null, p.n), el("span", "p", precioTexto(p)));
      const b = el("button"); b.append(icon("plus"), document.createTextNode("Sumar")); b.setAttribute("aria-label", "Sumar " + p.n);
      b.onclick = () => { setQ(p.id, esPeso(p) ? minPeso(p) : 1, "sugerencia"); toast(p.n + " agregado"); }; c.append(b); r.append(c); });
    w.append(r); B.append(w);
  }
  const tt = el("div", "tot"); const tb = el("b", null, fmt(total())); tb.id = "totB"; tt.append(el("span", null, "Total estimado"), tb); B.append(tt);
  const ev = el("div", "envio"); const et = el("span"); et.id = "envioTxt"; ev.append(icon("truck"), et); B.append(ev);
  const datos = Object.assign({}, store.get("datos", {}), borrador);
  const f = el("form", "form"); f.noValidate = true;
  f.append(campo("Tu nombre", "fNom", "text", datos.nom, { autocomplete: "name", maxlength: "60" }));
  const BS = cfg.barrios || [];
  if (BS.length) {
    const w = el("div"); const l = el("label", null, "¿En qué barrio estás?"); l.htmlFor = "fBar";
    const sel = el("select"); sel.id = "fBar";
    const o0 = el("option", null, "Elegí tu barrio"); o0.value = ""; sel.append(o0);
    BS.forEach(b => { const o = el("option", null, b.n); o.value = b.id; sel.append(o); });
    sel.value = BS.some(b => b.id === datos.barrio) ? datos.barrio : "";
    const e = el("div", "err"); e.id = "fBarErr"; e.hidden = true;
    const otro = campo("Nombre del barrio", "fBarO", "text", datos.barrioOtro, { maxlength: "60", placeholder: "Ej.: el barrio de enfrente" });
    const av = el("div", "bar-aviso");
    const pintarB = () => { const b = BS.find(x => x.id === sel.value); otro.hidden = !(b && b.otro); av.textContent = b && b.aviso || ""; av.hidden = !av.textContent; };
    sel.onchange = () => { pintarB(); pintarEnvio(); e.hidden = true; sel.removeAttribute("aria-invalid"); };
    pintarB(); w.append(l, sel, e, av); f.append(w, otro);
    otro.querySelector("input").addEventListener("input", ev => { $("fBarOErr").hidden = true; ev.target.removeAttribute("aria-invalid"); });
  }
  f.append(campo("Dirección o lote", "fDir", "text", datos.dir, { autocomplete: "street-address", maxlength: "120", placeholder: "Ej.: Lote 45, calle Los Álamos" }));
  if (cfg.pagos && cfg.pagos.length) {
    const w = el("div"); w.append(el("label", null, "¿Cómo vas a pagar?")); const g = el("div", "pagos"); g.setAttribute("role", "radiogroup");
    cfg.pagos.forEach((pg, i) => { const l = el("label"); const r = el("input"); r.type = "radio"; r.name = "pago"; r.value = pg; r.checked = datos.pago ? datos.pago === pg : i === 0; l.append(r, document.createTextNode(pg)); g.append(l); });
    w.append(g); f.append(w);
  }
  f.append(campo("¿Algo más? (opcional)", "fNota", "textarea", datos.nota, { maxlength: "300", placeholder: "Ej.: la gaseosa bien fría, tocar timbre" }));
  const leerBarrio = () => ({ barrio: $("fBar") ? $("fBar").value : "", barrioOtro: $("fBarO") ? $("fBarO").value : "" });
  f.addEventListener("change", () => Object.assign(borrador, leerBarrio()));
  f.addEventListener("input", () => { borrador = Object.assign({ nom: $("fNom").value, dir: $("fDir").value, nota: $("fNota").value }, leerBarrio()); const pg = document.querySelector('input[name="pago"]:checked'); if (pg) borrador.pago = pg.value; });
  B.append(f); pintarEnvio();
  if (enPausa()) B.append(el("div", "aviso", "Ahora estamos cerrados, ya volvemos. Podés mandar el pedido igual: queda pendiente y te lo confirmamos apenas volvamos."));
  else if (!abierto()) B.append(el("div", "aviso", "Ahora estamos cerrados. Podés mandar el pedido igual: te respondemos cuando abrimos, a las " + cfg.horario.abre + " h."));
  const send = el("button", "btn btn-green send"); send.type = "button"; send.append(icon("wa"), document.createTextNode("Enviar pedido por WhatsApp"));
  send.onclick = () => enviar();
  B.append(send, el("div", "fine", "Tu pedido no queda confirmado hasta que te respondamos por WhatsApp con la disponibilidad y el total."));
  const vz = el("button", "vaciar", "Vaciar pedido"); vz.onclick = () => { if (vz.dataset.ok) { Object.keys(cart).forEach(id => delete cart[id]); store.set("cart", cart); D.productos.forEach(p => refrescarControles(p.id)); actualizarBarra(); pintarCarrito(); } else { vz.dataset.ok = "1"; vz.textContent = "Tocá de nuevo para vaciar"; } };
  B.append(vz);
}
function enviar() {
  const nom = $("fNom").value.trim(), dir = $("fDir").value.trim(), nota = $("fNota").value.trim();
  const pagoEl = document.querySelector('input[name="pago"]:checked'); const pago = pagoEl ? pagoEl.value : "";
  let ok = true;
  [["fNom", nom, "Poné tu nombre para saber de quién es el pedido."], ["fDir", dir, "Necesitamos la dirección o el lote para llevarte el pedido."]].forEach(([id, v, msg]) => {
    const e = $(id + "Err"); const i = $(id);
    if (!v) { e.textContent = msg; e.hidden = false; i.setAttribute("aria-invalid", "true"); if (ok) i.focus(); ok = false; } else { e.hidden = true; i.removeAttribute("aria-invalid"); }
  });
  // barrio
  let barrio = "", barrioId = "", barrioOtro = "";
  const sel = $("fBar");
  if (sel) {
    const b = (cfg.barrios || []).find(x => x.id === sel.value); barrioId = sel.value; barrioOtro = $("fBarO") ? $("fBarO").value.trim() : "";
    const e = $("fBarErr"), eo = $("fBarOErr");
    if (!b) { e.textContent = "Elegí tu barrio para saber a dónde llevarte el pedido."; e.hidden = false; sel.setAttribute("aria-invalid", "true"); if (ok) sel.focus(); ok = false; }
    else if (b.otro && !barrioOtro) { eo.textContent = "Escribí el nombre de tu barrio."; eo.hidden = false; $("fBarO").setAttribute("aria-invalid", "true"); if (ok) $("fBarO").focus(); ok = false; }
    else { e.hidden = true; if (eo) eo.hidden = true; barrio = b.otro ? barrioOtro : b.n; }
  }
  if (!ok || !lineas().length) return;
  store.set("datos", { nom, dir, pago, barrio: barrioId, barrioOtro }); borrador = { nota: "" };
  const codigo = "P" + Date.now().toString(36).slice(-5).toUpperCase();
  const bB = barrioElegido(), bonif = primerBonificado(bB) ? bB.n : "";
  const url = waLink(mensaje({ nom, dir, pago, nota, barrio, envio: costoEnvio(), codigo, bonif }));
  if (bB && bB.primerGratis) store.set("yaPidio_" + bB.id, true);
  guardarPedido({ codigo, nom, dir, pago, barrio });
  store.set("ultimo", { fecha: Date.now(), items: lineas().map(x => ({ id: x.p.id, q: x.n })) });
  Analytics.track("clic_whatsapp_pedido", { valor_estimado: Math.round(total()), unidades: unidades(), productos: lineas().length, barrio: barrioId === "otro" ? "otro: " + barrioOtro : barrioId });
  // el pedido ya quedó anotado: vaciamos el carrito para que no reaparezca al volver a la página
  Object.keys(cart).forEach(id => delete cart[id]); store.set("cart", cart);
  D.productos.forEach(p => refrescarControles(p.id)); actualizarBarra();
  pintarEnviado(url);
  // con "noopener" window.open siempre devuelve null y la página se iba a WhatsApp en la misma pestaña
  const w = window.open(url, "_blank");
  if (w) { try { w.opener = null; } catch (e) {} } else location.href = url;
}
// Anota el pedido en la planilla para descontarlo del stock automáticamente
function guardarPedido(d) {
  const url = D.pedidosUrl || D.resenasUrl; if (!url) return;
  try {
    const L = lineas();
    const detalle = L.map(({ p, n }) => ({ id: p.id, n, sub: Math.round(subtotal(p, n)), peso: esPeso(p) }));
    const productos = L.map(({ p, n }) => (esPeso(p) ? gramos(n) + " " : n + " × ") + p.n).join(" · ");
    const body = new URLSearchParams({ tipo: "pedido", codigo: d.codigo, nombre: d.nom, barrio: d.barrio, dir: d.dir, pago: d.pago, productos, total: Math.round(total() + costoEnvio()), envio: costoEnvio(), detalle: JSON.stringify(detalle) });
    fetch(url, { method: "POST", mode: "no-cors", keepalive: true, body }).catch(() => {});
  } catch (e) {}
}
function pintarEnviado(url) {
  const s = $("sheet"); s.dataset.done = "1"; const B = $("sheetBody"); B.textContent = ""; $("sheetT").textContent = "Falta un paso";
  const d = el("div", "done"); const ok = el("div", "ok"); ok.append(icon("wa"));
  d.append(ok, el("h3", null, "Tocá «Enviar» en WhatsApp"),
    el("p", null, "Se abrió WhatsApp con tu pedido escrito. Cuando lo envíes, te respondemos para confirmar disponibilidad y total. Todavía no está confirmado."));
  const a = el("a", "btn btn-green"); a.href = url; a.target = "_blank"; a.rel = "noopener"; a.append(icon("wa"), document.createTextNode("Abrir WhatsApp de nuevo"));
  const nuevo = el("button", "btn btn-ghost", "Volver a la tienda"); nuevo.style.background = "#fff"; nuevo.style.color = "var(--ink)";
  nuevo.onclick = () => { cerrarCarrito(); irA("top"); };
  d.append(a, nuevo, el("p", "fine", "Si te olvidaste algo, armá otro pedido y mandalo aparte.")); B.append(d);
}

/* ---------- flechas para deslizar los rieles ---------- */
function flechas(id) {
  const R = $(id); if (!R) return; const head = R.parentElement.querySelector(".sec-h"); if (!head || head.querySelector(".rnav")) return;
  const nav = el("div", "rnav");
  const mk = (dir, txt) => { const b = el("button", "rnav-b"); b.type = "button"; b.setAttribute("aria-label", txt); const s = icon("arrow"); if (dir < 0) s.style.transform = "rotate(180deg)"; b.append(s);
    b.onclick = () => R.scrollBy({ left: dir * R.clientWidth * 0.85, behavior: "smooth" }); return b; };
  const prev = mk(-1, "Anterior"), next = mk(1, "Siguiente"); nav.append(prev, next); head.append(nav);
  const upd = () => { const max = R.scrollWidth - R.clientWidth - 4; nav.hidden = max <= 0; prev.disabled = R.scrollLeft <= 4; next.disabled = R.scrollLeft >= max; };
  R.addEventListener("scroll", upd, { passive: true }); window.addEventListener("resize", upd); setTimeout(upd, 300); upd();
  // arrastrar con el mouse en compu
  let x0 = null, s0 = 0, movio = false;
  R.addEventListener("pointerdown", e => { if (e.pointerType !== "mouse" || e.target.closest("button,a,input")) return; x0 = e.clientX; s0 = R.scrollLeft; movio = false; R.classList.add("arrastre"); });
  window.addEventListener("pointermove", e => { if (x0 === null) return; const dx = e.clientX - x0; if (Math.abs(dx) > 5) movio = true; R.scrollLeft = s0 - dx; });
  window.addEventListener("pointerup", () => { if (x0 === null) return; x0 = null; R.classList.remove("arrastre"); });
  R.addEventListener("click", e => { if (movio) { e.preventDefault(); e.stopPropagation(); movio = false; } }, true);
}


/* ---------- barra de categorías deslizable ---------- */
/* ---------- ¿te quedaste sin algo? ---------- */
function popupOfertas() {
  const c = cfg.popup; if (!c || !c.activa) return;
  if (c.hasta && new Date(c.hasta + "T23:59:59-03:00") < new Date()) return;
  const ult = terminaHoy(c), clave = "dl_popup_" + (ult ? "ultimo_" : "") + (c.hasta || "");
  try { if (sessionStorage.getItem(clave)) return; } catch (e) {}
  const ps = D.productos.filter(p => promoActiva(p) && !p.agotado && p.promo.finde);
  const rl = relampagoActivo(); const cs = (rl ? [rl] : []).concat(combosActivos.filter(x => x.hasta));
  if (!ps.length && !cs.length) return;
  const fondo = el("div", "pop"); fondo.setAttribute("role", "dialog"); fondo.setAttribute("aria-modal", "true"); fondo.setAttribute("aria-labelledby", "popT");
  const box = el("div", "pop-in");
  const x = el("button", "pop-x"); x.type = "button"; x.setAttribute("aria-label", "Cerrar"); x.textContent = "×";
  const cerrar = () => { fondo.remove(); document.body.style.overflow = ""; try { sessionStorage.setItem(clave, "1"); } catch (e) {} };
  x.onclick = cerrar; fondo.onclick = e => { if (e.target === fondo) cerrar(); };
  document.addEventListener("keydown", function k(e) { if (e.key === "Escape") { cerrar(); document.removeEventListener("keydown", k); } });
  const h = el("h2", "pop-t", ult ? "Último día de las ofertas del finde" : (c.titulo || "Ofertas")); h.id = "popT";
  const ul = el("ul", "pop-l");
  cs.forEach(cb => { const li = el("li"); const f0 = (cb.items.map(it => P[it.id]).find(q => q && q.img) || {}).img; let ph; if (f0) { ph = el("img"); ph.src = f0; ph.alt = ""; } else ph = el("span", "pop-ph"); li.append(ph, el("span", "pop-n", cb.n + (cb.relampago ? " · ¡Relámpago!" : " (" + cb.sub + ")")), el("b", null, fmt(comboPrecio(cb).fin))); ul.append(li); });
  ps.forEach(p => { const pk = packDe(p); const li = el("li"); if (p.img) { const im = el("img"); im.src = p.img; im.alt = ""; im.loading = "lazy"; li.append(im); } else li.append(el("span", "pop-ph"));
    const t = el("span", "pop-n", p.n); const v = el("b", null, pk ? pk.cant + " por " + fmt(pk.precio) : fmt(precioDe(p))); li.append(t, v); ul.append(li); });
  const b = el("button", "btn btn-red pop-b", "Ver las ofertas"); b.type = "button"; b.onclick = () => { cerrar(); ir("f:ofertas"); Analytics.track("clic_promocion", { promo_id: "popup_finde", tipo: "popup" }); };
  box.append(x, el("p", "pop-k", ult ? "🔥 Terminan hoy" : "Solo este finde"), h, el("p", "pop-s", ult ? "Terminan hoy a la medianoche. Pedí desde la página y te lo llevamos." : (c.texto || "")), ul, b);
  fondo.append(box); document.body.append(fondo); document.body.style.overflow = "hidden"; setTimeout(() => b.focus(), 50);
}
function urgente() {
  const u = cfg.urgente, W = $("urgW"); if (!u || !u.activa) { W.hidden = true; return; }
  const ps = (u.ids || []).map(id => P[id]).filter(p => p && !p.agotado); if (ps.length < 3) { W.hidden = true; return; }
  if (u.minutos) { const S = $("urgS"); S.textContent = "Tocá + y sumalo. "; S.append(el("b", null, "Te lo llevamos en menos de " + u.minutos + " minutos"), document.createTextNode(", sin cargo y aunque sea una sola cosa.")); }
  const L = $("urgL"); L.textContent = "";
  ps.forEach(p => {
    const c = el("div", "urg-i"); c.dataset.pid = p.id; c.dataset.origen = "urgente";
    if (p.img) { const i = imgNodo(p.img, p.n); i.removeAttribute("width"); i.removeAttribute("height"); c.append(i); }
    c.append(el("b", null, p.n + (p.p ? " " + p.p : "")), precioNodo(p));
    const ctl = el("div", "ctl"); ctl.append(control(p, "urgente")); c.append(ctl);
    L.append(c);
  });
  W.hidden = false; flechas("urgL");
}

/* ---------- reseñas: el cliente las deja en la página; se publican cuando Fran pone "sí" en la planilla ---------- */
function resenas() {
  const L = $("resL"), url = D.resenasUrl || "";
  const estrellas = n => { const w = el("span", "res-e"); w.setAttribute("aria-label", n + " de 5 estrellas"); w.textContent = "★★★★★".slice(0, n) + "☆☆☆☆☆".slice(0, 5 - n); return w; };
  const mostrar = R => {
    R = (R || []).filter(r => r && r.texto && r.nombre); L.textContent = ""; const P = $("resProm");
    if (R.length) {
      const prom = R.reduce((a, r) => a + (+r.estrellas || 5), 0) / R.length;
      P.textContent = ""; P.append(estrellas(Math.round(prom)), document.createTextNode(" " + prom.toFixed(1).replace(".", ",") + " · " + R.length + (R.length === 1 ? " reseña" : " reseñas"))); P.hidden = false;
      R.slice(0, 12).forEach(r => {
        const c = el("figure", "res-c"); const t = el("blockquote"); t.textContent = "“" + r.texto + "”";
        const f = el("figcaption"); f.append(estrellas(Math.max(1, Math.min(5, +r.estrellas || 5))), el("b", null, r.nombre), el("span", null, r.barrio ? " · " + r.barrio : ""));
        c.append(f, t); L.append(c);
      });
    } else P.hidden = true;
    L.hidden = !R.length;
  };
  mostrar(D.resenas);
  if (url) fetch(url, { cache: "no-cache" }).then(r => r.json()).then(R => { if (Array.isArray(R)) mostrar((D.resenas || []).concat(R)); }).catch(() => {});

  // formulario
  const B = $("resBar"); B.textContent = ""; const o0 = el("option", null, "Elegí tu barrio"); o0.value = ""; B.append(o0);
  (cfg.barrios || []).filter(b => !b.otro).forEach(b => { const o = el("option", null, b.n); o.value = b.n; B.append(o); });
  const oo = el("option", null, "Otro barrio"); oo.value = "Otro barrio"; B.append(oo);
  const guardado = store.get("datos", {}); if (guardado.nom) $("resNom").value = guardado.nom.split(" ")[0];
  const bg = (cfg.barrios || []).find(b => b.id === guardado.barrio); if (bg && !bg.otro) B.value = bg.n;
  let nota = 0; const S = $("resStars"); S.textContent = "";
  const btns = [1, 2, 3, 4, 5].map(i => {
    const b = el("button", "res-s", "★"); b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", "false"); b.setAttribute("aria-label", i + (i === 1 ? " estrella" : " estrellas"));
    b.onclick = () => { nota = i; btns.forEach((x, j) => { x.classList.toggle("on", j < i); x.setAttribute("aria-checked", String(j === i - 1)); }); $("resErr").hidden = true; };
    S.append(b); return b;
  });
  ["resNom", "resTxt", "resBar"].forEach(id => $(id).addEventListener("input", () => { $("resErr").hidden = true; }));
  $("resF").onsubmit = e => {
    e.preventDefault(); const er = $("resErr");
    const nom = $("resNom").value.trim(), txt = $("resTxt").value.trim(), bar = B.value;
    const falta = !nota ? "Elegí de 1 a 5 estrellas." : !nom ? "Escribí tu nombre." : !txt ? "Contanos algo en el comentario." : "";
    if (falta) { er.textContent = falta; er.hidden = false; return; }
    er.hidden = true; Analytics.track("resena_enviada", { estrellas: nota });
    if (!url) { // todavía sin planilla conectada: va por WhatsApp
      const m = "¡Hola Despensa Luna! Les dejo mi reseña:\n\n" + "★".repeat(nota) + "☆".repeat(5 - nota) + " (" + nota + "/5)\n" + txt + "\n\n" + nom + (bar ? " · " + bar : "");
      window.open(waLink(m), "_blank", "noopener"); return;
    }
    const btn = $("resBtn"); btn.disabled = true; btn.textContent = "Enviando…";
    const cuerpo = new URLSearchParams({ nombre: nom, barrio: bar, estrellas: String(nota), texto: txt, web: $("resWeb").value });
    fetch(url, { method: "POST", mode: "no-cors", body: cuerpo }).then(() => {
      $("resF").querySelectorAll(".res-stars,.res-fila,label[for=resTxt],textarea,#resBtn,#resNota").forEach(x => x.hidden = true);
      const ok = $("resOk"); ok.textContent = "¡Gracias, " + nom + "! 🐱 Recibimos tu reseña. Va a aparecer acá en cuanto la revisemos."; ok.hidden = false;
    }).catch(() => { btn.disabled = false; btn.textContent = "Publicar reseña"; er.textContent = "No se pudo enviar. Revisá tu conexión y probá de nuevo."; er.hidden = false; });
  };
}

/* ---------- tira en movimiento ---------- */
function tira() {
  let t = cfg.tira; if (!t || !t.activa || !(t.mensajes || []).length) return;
  if (ultimoDia()) t = Object.assign({}, t, { mensajes: [{ t: "Último día: ofertas del finde hasta las 00", ic: "🔥" }].concat(t.mensajes) });
  const T = $("tira"), I = $("tiraIn"); I.textContent = "";
  const grupo = (oculto) => {
    const g = el("div", "tira-g"); if (oculto) g.setAttribute("aria-hidden", "true");
    // repetir los mensajes hasta llenar pantallas anchas
    const veces = Math.max(1, Math.ceil(2400 / (t.mensajes.length * 260)));
    for (let r = 0; r < veces; r++) t.mensajes.forEach(m => {
      const s = el("span", "tira-m"); if (m.ic) s.append(el("span", "tira-ic", m.ic)); s.append(el("b", null, m.t));
      g.append(s, el("span", "tira-sep"));
    });
    return g;
  };
  I.append(grupo(false), grupo(true));
  I.style.setProperty("--tira-s", ((t.segundos || 40) * Math.max(1, Math.ceil(2400 / (t.mensajes.length * 260)))) + "s");
  T.setAttribute("role", "marquee"); T.setAttribute("aria-label", "Novedades de Despensa Luna");
  T.hidden = false;
}

/* ---------- panel deslizante de categorías ---------- */
let menuCerrando = 0;
function armarMenu() {
  const L = $("menuL"); L.textContent = ""; let d = 0;
  const k = claveVista();
  const item = (o) => {
    const b = el("button", "menu-i" + (o.esp ? " esp" : "")); b.type = "button"; b.style.setProperty("--d", d++);
    const f = el("span", "mi-f");
    if (o.img) { const i = imgNodo(o.img, ""); f.append(i); } else f.append(icon(o.ic || "bag"));
    const n = el("span", "mi-n", o.n);
    b.append(f, n);
    if (o.c != null) b.append(el("span", "mi-c", String(o.c)));
    b.append(icon("arrow"));
    if (o.k === k) b.setAttribute("aria-current", "true");
    b.onclick = () => { cerrarMenu(true); ir(o.k); };
    L.append(b);
  };
  const g = t => L.append(el("div", "menu-g", t));
  g("Para empezar");
  item({ k: "home", n: "Ver todo", ic: "bag", esp: true });
  if (seccionOn("combos")) item({ k: "f:combos", n: "Combos", ic: "bag", esp: true });
  item({ k: "f:ofertas", n: "Ofertas", ic: "tag", esp: true });
  g("Categorías");
  D.categorias.forEach(c => {
    const ps = D.productos.filter(p => p.c === c.id); if (!ps.length) return;
    const f = ps.find(p => p.img);
    item({ k: "c:" + c.id, n: c.n, img: f && f.img, c: ps.length });
  });
  const ns = (D.necesidades || []).filter(n => n.enMenu !== false);
  if (ns.length) {
    g("Según el momento");
    ns.forEach(n => { const p = D.productos.find(x => x.id === n.foto); item({ k: "n:" + n.id, n: n.n, img: p && p.img }); });
  }
}
function abrirMenu() {
  const M = $("menu"); clearTimeout(menuCerrando);
  armarMenu(); M.hidden = false; document.body.style.overflow = "hidden";
  $("menuBtn").setAttribute("aria-expanded", "true");
  M.offsetWidth; M.classList.add("open");
  setTimeout(() => { const a = M.querySelector('.menu-i[aria-current="true"]') || $("menuX"); a.focus({ preventScroll: true }); if (a.scrollIntoView && a !== $("menuX")) a.scrollIntoView({ block: "nearest" }); }, 60);
  Analytics.track("abrir_categorias", {});
}
function cerrarMenu(sinFoco) {
  const M = $("menu"); if (M.hidden) return;
  M.classList.remove("open"); $("menuBtn").setAttribute("aria-expanded", "false");
  document.body.style.overflow = "";
  const ms = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 380;
  menuCerrando = setTimeout(() => { M.hidden = true; }, ms);
  if (!sinFoco) $("menuBtn").focus({ preventScroll: true });
}
function menuCategorias() {
  const tb = $("temaBtn");
  if (tb) {
    const pintarTema = () => { const o = document.documentElement.dataset.tema === "oscuro"; tb.textContent = o ? "☀️ Modo claro" : "🌙 Modo oscuro"; tb.setAttribute("aria-pressed", o); const m = document.querySelector('meta[name="theme-color"]'); };
    const lb = $("lunaBtn");
    const pintar2 = () => { pintarTema(); if (lb) { const o = document.documentElement.dataset.tema === "oscuro"; lb.firstChild.textContent = o ? "☀️" : "🌙"; lb.setAttribute("aria-label", o ? "Activar modo claro" : "Activar modo oscuro"); lb.setAttribute("aria-pressed", o); } };
    const cambiar = () => { const o = document.documentElement.dataset.tema !== "oscuro"; if (o) document.documentElement.dataset.tema = "oscuro"; else delete document.documentElement.dataset.tema; try { localStorage.setItem("dl_tema", o ? "oscuro" : "claro"); } catch (e) {} pintar2(); };
    tb.onclick = cambiar; if (lb) lb.onclick = cambiar;
    pintar2();
  }
  $("menuBtn").onclick = abrirMenu; $("menuX").onclick = () => cerrarMenu();
  $("menu").querySelector("[data-cerrar]").onclick = () => cerrarMenu();
  document.addEventListener("keydown", e => {
    const M = $("menu"); if (M.hidden) return;
    if (e.key === "Escape") { cerrarMenu(); return; }
    if (e.key === "Tab") {
      const f = [...M.querySelectorAll("button")]; const a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    }
  });
  // deslizar hacia la izquierda para cerrar
  const P = $("menu").querySelector(".menu-p"); let x0 = null, dx = 0;
  P.addEventListener("touchstart", e => { x0 = e.touches[0].clientX; dx = 0; }, { passive: true });
  P.addEventListener("touchmove", e => { if (x0 == null) return; dx = Math.min(0, e.touches[0].clientX - x0); if (dx < -8) { P.style.transition = "none"; P.style.transform = "translateX(" + dx + "px)"; } }, { passive: true });
  P.addEventListener("touchend", () => { P.style.transition = ""; P.style.transform = ""; if (dx < -70) cerrarMenu(true); x0 = null; });
}
function barraCategorias() {
  const C = $("cats"), W = $("catsW"), prev = $("catsPrev"), next = $("catsNext");
  if (!C || W.dataset.ok) return; W.dataset.ok = "1";
  const upd = () => { const max = C.scrollWidth - C.clientWidth - 2; prev.hidden = C.scrollLeft <= 2; next.hidden = C.scrollLeft >= max; W.classList.toggle("ini", C.scrollLeft <= 2); W.classList.toggle("fin", C.scrollLeft >= max); };
  const mover = d => C.scrollBy({ left: d * Math.max(160, C.clientWidth * 0.7), behavior: "smooth" });
  prev.onclick = () => mover(-1); next.onclick = () => mover(1);
  C.addEventListener("scroll", upd, { passive: true }); window.addEventListener("resize", upd);
  // rueda del mouse: mover de costado
  C.addEventListener("wheel", e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && C.scrollWidth > C.clientWidth) { e.preventDefault(); C.scrollLeft += e.deltaY; } }, { passive: false });
  // arrastrar con el mouse
  let x0 = null, s0 = 0, movio = false;
  C.addEventListener("pointerdown", e => { if (e.pointerType !== "mouse" || e.button > 0) return; x0 = e.clientX; s0 = C.scrollLeft; movio = false; });
  window.addEventListener("pointermove", e => { if (x0 === null) return; const dx = e.clientX - x0; if (Math.abs(dx) > 5) { movio = true; C.classList.add("drag"); } if (movio) C.scrollLeft = s0 - dx; });
  window.addEventListener("pointerup", () => { if (x0 === null) return; x0 = null; C.classList.remove("drag"); setTimeout(() => movio = false, 50); });
  C.addEventListener("click", e => { if (movio) { e.preventDefault(); e.stopPropagation(); } }, true);
  setTimeout(upd, 50); upd();
}

/* ---------- arranque ---------- */
function enlacesFijos() {
  const saludo = waLink("¡Hola Despensa Luna! Quería hacer una consulta.");
  $("footWA").href = saludo; $("footWA").textContent = cfg.whatsappVisible;
  $("faqPago").textContent = cfg.pagos && cfg.pagos.length ? "Aceptamos " + cfg.pagos.join(" y ").toLowerCase() + ". Lo coordinamos por WhatsApp al confirmar el pedido." : "Lo coordinamos por WhatsApp al confirmar el pedido.";
  document.querySelectorAll("[data-go]").forEach(b => b.onclick = () => ir(b.dataset.go));
  document.querySelector("[data-home]").onclick = e => { e.preventDefault(); ir("home"); };
  $("volver").onclick = () => ir("home");
  $("cartBtn").onclick = abrirCarrito; $("openCart").onclick = abrirCarrito; $("closeSheet").onclick = cerrarCarrito;
  $("sheet").addEventListener("click", e => { if (e.target.id === "sheet") cerrarCarrito(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("sheet").hidden) cerrarCarrito(); });
  let tq, tqa;
  $("q").addEventListener("input", e => {
    clearTimeout(tq); clearTimeout(tqa); const v = e.target.value; $("qClear").hidden = !v;
    tq = setTimeout(() => { q = v; if (!q.trim()) { q = ""; view = { tipo: "home" }; } pintar(); }, 150);
    tqa = setTimeout(() => { if (v.trim().length >= 2) Analytics.track("busqueda", { termino: v.trim().toLowerCase().slice(0, 40) }); }, 1200);
  });
  $("q").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); e.target.blur(); irA("catalogo"); } });
  $("qClear").onclick = () => { $("q").value = ""; $("qClear").hidden = true; q = ""; view = { tipo: "home" }; pintar(); $("q").focus(); };
}
function fallo() {
  const L = $("lista"); L.textContent = "";
  const e = el("div", "empty"); e.append(el("p", null, "No pudimos cargar los productos. Revisá tu conexión y recargá la página, o hacé tu pedido directo por WhatsApp."));
  const r = el("button", "btn btn-red", "Recargar"); r.onclick = () => location.reload();
  const w = el("a", "btn btn-green"); w.href = "https://wa.me/5491157455582"; w.target = "_blank"; w.rel = "noopener"; w.append(icon("wa"), document.createTextNode("WhatsApp"));
  e.append(r, document.createTextNode(" "), w); L.append(e);
}
fetch("data.json", { cache: "no-cache" }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(j => {
  D = j; cfg = j.config; D.productos.forEach(p => P[p.id] = p); D.productos = D.productos.filter(p => !p.soloCombo);
  Object.keys(cart).forEach(id => { if (!P[id] || P[id].agotado) delete cart[id]; else if (esPeso(P[id]) && cart[id] < minPeso(P[id])) cart[id] = cart[id] * uPeso(P[id]); }); store.set("cart", cart);
  Analytics.init(cfg); Analytics.track("visita", { franja: (franjaActual() || {}).necesidad || "ninguna" });
  enlacesFijos(); pintarEstado(); setInterval(pintarEstado, 60000);
  window.addEventListener("popstate", e => { const k = (e.state && e.state.k) || hashAClave(location.hash) || "home"; pasos = (e.state && e.state.n) || 0; if (!$("sheet").hidden) cerrarCarrito(); cerrarMenu(true); ir(k, false, true); });
  slider(); campanas(); relampago(); ultimoBanner(); promos(); combos(); necesidades(); rieles(); repetir(); chips(); barraCategorias(); menuCategorias(); tira(); urgente(); resenas(); pintar(); actualizarBarra(); setTimeout(popupOfertas, 1200);
  { const k0 = hashAClave(location.hash); try { history.replaceState({ k: k0 || "home", n: 0 }, "", location.href); } catch (e) {} if (k0) ir(k0, false, true); }
  ["dest", "promos"].forEach(flechas);
}).catch(fallo);
})();
