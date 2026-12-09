/* Despensa Luna · tienda
   Todo el contenido (productos, precios, combos, promos, horarios) sale de data.json.
   Este archivo no tiene precios ni productos escritos a mano. */
(() => {
"use strict";

/* ================= utilidades ================= */
const $ = id => document.getElementById(id);
const fmt = n => "$" + Math.round(n).toLocaleString("es-AR");
const norm = s => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
function el(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
function icon(name, cls) {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), u = document.createElementNS("http://www.w3.org/2000/svg", "use");
  u.setAttribute("href", "#i-" + name); s.append(u); s.setAttribute("aria-hidden", "true"); if (cls) s.setAttribute("class", cls); return s;
}
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem("dl_" + k)); return v == null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem("dl_" + k, JSON.stringify(v)); } catch (e) {} }
};

/* ================= analítica =================
   Preparada para Google Analytics 4 (config.analytics.ga4 = "G-XXXX").
   Nunca se envían nombre, dirección, nota ni teléfono. Las búsquedas que parecen datos personales se omiten. */
window.dataLayer = window.dataLayer || [];
function gtag() { window.dataLayer.push(arguments); }
const Analytics = {
  vistos: new Set(), activo: false,
  init(cfg) {
    gtag("js", new Date());
    const id = cfg.analytics && cfg.analytics.ga4;
    if (id && /^G-[A-Z0-9]{4,}$/.test(id)) {
      const s = document.createElement("script"); s.async = true; s.src = "https://www.googletagmanager.com/gtag/js?id=" + id; document.head.append(s);
      gtag("config", id, { send_page_view: true, allow_google_signals: false, allow_ad_personalization_signals: false });
      this.activo = true;
    }
  },
  ev(name, params) { gtag("event", name, Object.assign({ currency: "ARS" }, params || {})); },
  item(p, q) { return { item_id: p.id, item_name: p.n, item_category: p.c, price: precioDe(p), quantity: q || 1 }; },
  terminoSeguro(t) {
    t = norm(t).trim().replace(/\s+/g, " ");
    if (!t || t.length < 2) return null;
    if (/\d{3,}|@|https?:|\b(calle|lote|casa|manzana|mz|dni|tel|telefono|celu|cel|barrio|av|avenida|piso|depto)\b/.test(t)) return "(omitido)";
    if (t.split(" ").length > 4 || t.length > 40) return "(omitido)";
    return t;
  }
};

/* ================= estado ================= */
let D, cfg, P = {}, K = {};
let cart = cargarCarrito();               // { p: {idProducto: cant}, k: {idCombo: cant} }
let q = "", borrador = {};
function cargarCarrito() {
  const c = store.get("cart", null);
  if (!c) return { p: {}, k: {} };
  if (!c.p && !c.k) return { p: c, k: {} };   // formato anterior { id: cant }
  return { p: c.p || {}, k: c.k || {} };
}
const guardar = () => store.set("cart", cart);

/* ================= horario y cierres ================= */
function ahoraAR() {
  const z = cfg.horario.zona || "America/Argentina/Buenos_Aires";
  try {
    const f = new Intl.DateTimeFormat("en-CA", { timeZone: z, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hour12: false }).formatToParts(new Date());
    const g = t => (f.find(x => x.type === t) || {}).value;
    return { fecha: g("year") + "-" + g("month") + "-" + g("day"), hora: parseInt(g("hour"), 10) % 24 };
  } catch (e) { const d = new Date(); return { fecha: d.toISOString().slice(0, 10), hora: d.getHours() }; }
}
function estadoNegocio() {
  const a = ahoraAR();
  if (cfg.cierre && cfg.cierre.activo) return { abierto: false, excepcional: true, msg: cfg.cierre.mensaje || "Hoy estamos cerrados." };
  const cp = (cfg.cierresProgramados || []).find(c => c.fecha === a.fecha);
  if (cp) return { abierto: false, excepcional: true, msg: cp.mensaje || "Hoy estamos cerrados." };
  const ab = cfg.horario.abre, ci = cfg.horario.cierra;
  const abierto = ci > ab ? (a.hora >= ab && a.hora < ci) : (a.hora >= ab || a.hora < ci);
  return { abierto, excepcional: false, msg: abierto ? "" : "Ahora estamos cerrados. Abrimos a las " + ab + " h: podés dejar tu pedido y te respondemos apenas abramos." };
}
function franjaActual() {
  const ph = cfg.personalizacionHoraria; if (!ph || !ph.activa) return null;
  const h = ahoraAR().hora; return (ph.franjas || []).find(f => h >= f.desde && h < f.hasta) || null;
}
function pintarEstado() {
  const st = estadoNegocio(), e = $("estado");
  e.className = "estado" + (st.abierto ? "" : " cerrado"); e.textContent = st.abierto ? "Abierto" : "Cerrado"; e.title = st.abierto ? "Abierto ahora" : "Cerrado ahora";
  if (st.abierto) e.append(el("span", "largo", " · hasta las " + String(cfg.horario.cierra % 24).padStart(2, "0") + " h"));
  const av = $("avisoCierre"); av.hidden = !st.excepcional; if (st.excepcional) av.querySelector("span").textContent = st.msg;
}

/* ================= precios ================= */
function promoActiva(p) {
  if (!p || !p.promo || typeof p.promo.precio !== "number" || p.promo.precio <= 0 || p.promo.precio >= p.precio) return false;
  if (p.promo.hasta) { const fin = p.promo.hasta; if (ahoraAR().fecha > fin) return false; }
  return true;
}
const precioDe = p => promoActiva(p) ? p.promo.precio : p.precio;
const ahorroDe = p => promoActiva(p) ? p.precio - p.promo.precio : 0;
function comboPrecio(c) {
  const lista = c.items.reduce((a, it) => a + (P[it.id] ? P[it.id].precio * it.q : 0), 0);   // precio de lista
  const suma = c.items.reduce((a, it) => a + (P[it.id] ? precioDe(P[it.id]) * it.q : 0), 0);  // con promos individuales
  let fin = suma; const d = c.descuento;
  if (d && d.valor > 0) fin = d.tipo === "pct" ? suma * (1 - d.valor / 100) : suma - d.valor;
  fin = Math.max(0, Math.round(fin));
  return { lista, fin, ahorro: lista - fin };
}
const comboDisponible = c => c.activo !== false && c.items.length && c.items.every(it => P[it.id] && !P[it.id].agotado);
function precioNodo(precio, antes, cls) {
  const w = el("div", "price" + (antes > precio ? " oferta" : "") + (cls ? " " + cls : ""));
  if (antes > precio) w.append(el("s", null, fmt(antes)));
  const v = el("span", "v"); v.append(el("small", null, "$"), document.createTextNode(Math.round(precio).toLocaleString("es-AR")));
  w.append(v); return w;
}

/* ================= carrito ================= */
function cant(kind, id) { return (cart[kind] && cart[kind][id]) || 0; }
function setCant(kind, id, n, origen) {
  const antes = cant(kind, id);
  if (n <= 0) delete cart[kind][id]; else cart[kind][id] = n;
  guardar();
  if (n > antes) {
    if (kind === "p") Analytics.ev("add_to_cart", { value: precioDe(P[id]) * (n - antes), items: [Analytics.item(P[id], n - antes)], origen: origen || "tarjeta" });
    else { const c = K[id]; Analytics.ev("add_to_cart", { value: comboPrecio(c).fin * (n - antes), items: [{ item_id: "combo_" + id, item_name: "Combo " + c.n, item_category: "combo", price: comboPrecio(c).fin, quantity: n - antes }], origen: origen || "combo" }); }
  }
  refrescar(kind, id); actualizarBarra(n > antes);
  if (!$("sheet").hidden && !$("sheet").dataset.done) pintarCarrito();
}
function lineas() {
  const out = [];
  Object.entries(cart.p).forEach(([id, n]) => { const p = P[id]; if (p) out.push({ kind: "p", id, n, ref: p, unit: precioDe(p), lista: p.precio }); });
  Object.entries(cart.k).forEach(([id, n]) => { const c = K[id]; if (c) { const pr = comboPrecio(c); out.push({ kind: "k", id, n, ref: c, unit: pr.fin, lista: pr.lista }); } });
  return out;
}
const total = () => lineas().reduce((a, l) => a + l.unit * l.n, 0);
const ahorroTotal = () => lineas().reduce((a, l) => a + (l.lista - l.unit) * l.n, 0);
const unidades = () => lineas().reduce((a, l) => a + l.n, 0);
function limpiarCarrito() {
  Object.keys(cart.p).forEach(id => { if (!P[id] || P[id].agotado) delete cart.p[id]; });
  Object.keys(cart.k).forEach(id => { if (!K[id] || !comboDisponible(K[id])) delete cart.k[id]; });
  guardar();
}
function control(kind, id, origen, compacto) {
  const ref = kind === "p" ? P[id] : K[id], n = cant(kind, id);
  const nombre = kind === "p" ? ref.n : "combo " + ref.n;
  const agot = kind === "p" ? ref.agotado : !comboDisponible(ref);
  if (agot) { const b = el("button", "add"); b.disabled = true; b.textContent = "Sin stock"; return b; }
  if (!n) {
    const b = el("button", "add" + (kind === "k" ? " add-combo" : "")); b.type = "button";
    b.append(icon(kind === "k" ? "bag" : "plus")); if (!compacto) b.append(document.createTextNode(kind === "k" ? "Agregar combo" : "Agregar"));
    b.setAttribute("aria-label", "Agregar " + nombre);
    b.onclick = e => { e.stopPropagation(); setCant(kind, id, 1, origen); toast((kind === "k" ? "Combo " : "") + ref.n + " agregado"); };
    return b;
  }
  const w = el("div", "qty");
  const m = el("button"); m.type = "button"; m.append(icon(n === 1 ? "trash" : "minus")); m.setAttribute("aria-label", (n === 1 ? "Quitar " : "Restar uno de ") + nombre); m.onclick = e => { e.stopPropagation(); setCant(kind, id, n - 1, origen); };
  const c = el("span", null, String(n)); c.setAttribute("aria-live", "polite");
  const pl = el("button"); pl.type = "button"; pl.append(icon("plus")); pl.setAttribute("aria-label", "Sumar otro " + nombre); pl.onclick = e => { e.stopPropagation(); setCant(kind, id, n + 1, origen); };
  w.append(m, c, pl); return w;
}
function refrescar(kind, id) {
  document.querySelectorAll('[data-kind="' + kind + '"][data-id="' + CSS.escape(id) + '"] .ctl').forEach(slot => {
    const host = slot.closest("[data-kind]"); slot.textContent = ""; slot.append(control(kind, id, host.dataset.origen, host.dataset.compacto === "1"));
  });
}
function refrescarTodo() { Object.keys(P).forEach(id => refrescar("p", id)); Object.keys(K).forEach(id => refrescar("k", id)); }
function actualizarBarra(pop) {
  const u = unidades(); $("cartbar").hidden = !u; $("cnt").textContent = u; $("ctot").textContent = fmt(total());
  const b = $("badge"); b.hidden = !u; b.textContent = u;
  if (pop) { const cb = $("cartbar"); cb.classList.remove("pop"); void cb.offsetWidth; cb.classList.add("pop"); }
}
let tT;
function toast(msg) {
  const t = $("toast"); t.textContent = ""; t.append(icon("check"), document.createTextNode(msg)); t.hidden = false;
  clearTimeout(tT); tT = setTimeout(() => t.hidden = true, 1700);
}

/* ================= imágenes ================= */
function imgNodo(src, alt, opts) {
  const i = el("img"); i.src = src; i.alt = alt || ""; i.decoding = "async"; i.loading = opts && opts.eager ? "eager" : "lazy";
  if (opts && opts.w) { i.width = opts.w; i.height = opts.h || opts.w; }
  i.addEventListener("error", () => {
    const ph = el("span", "noimg"); ph.append(icon("bag")); i.replaceWith(ph);
    Analytics.ev("image_error", { archivo: src }); errorImgs.add(src);
  }, { once: true });
  return i;
}
const errorImgs = new Set();
function fotoProducto(p, opts) { if (p && p.img) return imgNodo(p.img, opts && opts.alt === false ? "" : p.n + (p.p ? " " + p.p : ""), opts); const s = el("span", "noimg"); s.append(icon("bag")); return s; }

/* ================= tarjetas ================= */
const visto = "IntersectionObserver" in window ? new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return; const id = e.target.dataset.id; visto.unobserve(e.target);
  if (!Analytics.vistos.has(id) && P[id]) { Analytics.vistos.add(id); Analytics.ev("view_item", { value: precioDe(P[id]), items: [Analytics.item(P[id])], modo: "impresion" }); }
}), { threshold: .6 }) : null;
function etiqueta(p) {
  if (p.agotado) return ["sin", "Sin stock"];
  if (promoActiva(p)) return ["oferta", "Ahorrás " + fmt(ahorroDe(p))];
  if (p.nuevo) return ["nuevo", "Nuevo"];
  return null;
}
function tarjeta(p, origen) {
  const c = el("article", "card" + (p.agotado ? " agotado" : "")); c.dataset.kind = "p"; c.dataset.id = p.id; c.dataset.origen = origen || "catalogo";
  const t = etiqueta(p); if (t) c.append(el("span", "tag " + t[0], t[1]));
  const ver = el("a", "card-link"); ver.href = "#p-" + p.id; ver.setAttribute("aria-label", "Ver " + p.n);
  const ph = el("div", "ph"); ph.append(fotoProducto(p, { w: 300 })); ver.append(ph);
  const nm = el("h3", "nm", p.n); ver.append(nm);
  c.append(ver, el("div", "pr", p.p || ""), precioNodo(precioDe(p), promoActiva(p) ? p.precio : 0));
  const ctl = el("div", "ctl"); ctl.append(control("p", p.id, origen)); c.append(ctl);
  if (visto) visto.observe(c);
  return c;
}
function miniTarjeta(p, origen) {
  const c = el("article", "mini" + (p.agotado ? " agotado" : "")); c.dataset.kind = "p"; c.dataset.id = p.id; c.dataset.origen = origen; c.dataset.compacto = "1";
  const a = el("a", "mini-ph"); a.href = "#p-" + p.id; a.setAttribute("aria-label", "Ver " + p.n); a.append(fotoProducto(p, { w: 96, alt: false }));
  const tx = el("div", "mini-tx"); const nm = el("a", "mini-nm", p.n); nm.href = "#p-" + p.id; tx.append(nm);
  if (p.p) tx.append(el("span", "mini-pr", p.p));
  tx.append(precioNodo(precioDe(p), promoActiva(p) ? p.precio : 0, "sm"));
  const ctl = el("div", "ctl"); ctl.append(control("p", p.id, origen, true));
  c.append(a, tx, ctl); return c;
}
function gondola(ids, max) {
  const g = el("div", "gondola"); g.setAttribute("aria-hidden", "true");
  ids.map(id => P[id]).filter(p => p && p.img).slice(0, max || 3).forEach((p, i) => {
    const im = imgNodo(p.img, "", { eager: i === 0 }); if (!p.recorte) im.className = "caja"; g.append(im);
  });
  return g;
}
function situacionTarjeta(n, ahora) {
  const b = el("a", "sit t-" + (n.tema || "rojo")); b.href = "#n-" + n.id;
  const tx = el("div", "sit-tx");
  tx.append(el("span", "k", ahora ? "Ahora" : n.n), el("h3", null, ahora ? ahora : n.titulo || n.n), el("p", null, n.sub || ""));
  const go = el("span", "go", "Ver productos"); go.append(icon("arrow")); tx.append(go);
  b.append(tx, gondola(n.fotos || productosNecesidad(n).map(p => p.id)));
  b.addEventListener("click", () => Analytics.ev("select_promotion", { promotion_id: "situacion_" + n.id, promotion_name: n.titulo || n.n, creative_slot: ahora ? "horario" : "situaciones" }));
  return b;
}
function comboTarjeta(c, i) {
  const pr = comboPrecio(c);
  const a = el("article", "combo t-" + (c.tema || ["rojo", "amarillo", "vino", "crema"][i % 4])); a.id = "combo-" + c.id;
  a.dataset.kind = "k"; a.dataset.id = c.id; a.dataset.origen = "combo";
  const top = el("div", "combo-top");
  const hd = el("div", "combo-hd"); hd.append(el("span", "k", "Combo Luna"), el("h3", null, c.n));
  const sh = el("button", "share-mini"); sh.type = "button"; sh.append(icon("share")); sh.setAttribute("aria-label", "Compartir combo " + c.n); sh.onclick = () => compartir("combo", c.id);
  top.append(hd, sh);
  const g = gondola(c.items.map(it => it.id), 4); g.classList.add("g-combo");
  if (pr.ahorro > 0) { const s = el("span", "sello"); s.append(el("small", null, "Ahorrás"), document.createTextNode(fmt(pr.ahorro))); g.append(s); }
  a.append(top, g);
  const body = el("div", "combo-body");
  const ul = el("ul"); c.items.forEach(it => { const p = P[it.id]; const li = el("li"); li.append(el("b", null, it.q + "×"), document.createTextNode(" " + p.n + (p.p ? " " + p.p : ""))); ul.append(li); });
  const ft = el("div", "combo-ft"); ft.append(precioNodo(pr.fin, pr.ahorro > 0 ? pr.lista : 0, "lg"));
  const ctl = el("div", "ctl"); ctl.append(control("k", c.id, "combo")); ft.append(ctl);
  body.append(ul, ft); a.append(body);
  return a;
}

/* ================= inicio ================= */
const lista = ids => (ids || []).map(id => P[id]).filter(Boolean);
function productosNecesidad(nd) { if (nd.cats) return D.productos.filter(p => nd.cats.includes(p.c)); return lista(nd.ids); }
function rail(id, items) { const R = $(id); R.textContent = ""; items.forEach(x => R.append(x)); }
function pintarInicio() {
  // héroe
  const H = $("heroGondola"); H.textContent = ""; H.append(gondola(["coca-cola-225", "good-show-cheddar", "yogur-milkaut-bebible-frutilla"], 3));
  // promos reales
  const promos = D.productos.filter(p => promoActiva(p) && !p.agotado);
  $("promosW").hidden = !promos.length;
  if (promos.length) { const max = Math.max(...promos.map(ahorroDe)); $("promosSub").textContent = "Ahorrás hasta " + fmt(max) + " por producto"; rail("promos", promos.map(p => tarjeta(p, "promos"))); }
  // precios destacados
  const pd = D.preciosDestacados || {}; const dest = lista(pd.ids).filter(p => !p.agotado);
  $("destW").hidden = !dest.length; $("destT").textContent = pd.titulo || "Precios destacados"; $("destSub").textContent = pd.sub || "";
  rail("dest", dest.map(p => tarjeta(p, "precios_destacados")));
  // situaciones (primero la del horario)
  const f = franjaActual(), sits = []; const usados = new Set();
  if (f) { const n = D.necesidades.find(x => x.id === f.necesidad); if (n) { sits.push(situacionTarjeta(n, f.titulo)); usados.add(n.id); } }
  D.necesidades.filter(n => n.enInicio && !usados.has(n.id)).sort((a, b) => a.orden - b.orden).forEach(n => sits.push(situacionTarjeta(n)));
  rail("sits", sits);
  // combos
  const cs = (D.combos || []).filter(c => c.activo !== false && c.items.every(it => P[it.id]));
  $("combosW").hidden = !cs.length; rail("combos", cs.map(comboTarjeta));
  // esenciales
  const es = D.esenciales || {}; const ess = lista(es.ids);
  $("escW").hidden = !ess.length; $("escT").textContent = es.titulo || "Lo esencial"; $("escSub").textContent = es.sub || "";
  rail("esenciales", ess.map(p => miniTarjeta(p, "esenciales")));
  // nuevos
  const nue = D.productos.filter(p => p.nuevo && !p.agotado).sort((a, b) => !!b.img - !!a.img);
  $("nuevosW").hidden = !nue.length; rail("nuevos", nue.map(p => tarjeta(p, "nuevos")));
  pintarRepetir();
}
function pintarRepetir() {
  const u = store.get("ultimo", null), W = $("repetirW");
  const items = u ? (u.p || []).filter(x => P[x.id] && !P[x.id].agotado) : [], combos = u ? (u.k || []).filter(x => K[x.id] && comboDisponible(K[x.id])) : [];
  if ((!items.length && !combos.length) || unidades()) { W.hidden = true; return; }
  W.hidden = false; const R = $("repetir"); R.textContent = "";
  const desc = combos.map(x => x.q + " combo " + K[x.id].n).concat(items.map(x => x.q + " " + P[x.id].n)).join(", ");
  const tx = el("div"); tx.append(el("b", null, "¿Repetimos tu último pedido?"), el("small", null, desc));
  const b = el("button", "btn btn-red", "Repetir"); b.type = "button";
  b.onclick = () => { items.forEach(x => cart.p[x.id] = x.q); combos.forEach(x => cart.k[x.id] = x.q); guardar(); refrescarTodo(); actualizarBarra(true); W.hidden = true; toast("Agregamos tu último pedido"); Analytics.ev("select_promotion", { promotion_id: "repetir_pedido", promotion_name: "Repetir pedido", creative_slot: "inicio" }); };
  R.append(icon("repeat"), tx, b);
}

/* ================= categorías, rutas y catálogo ================= */
function chips() {
  const C = $("cats"); C.textContent = "";
  const opts = [{ h: "", n: "Inicio" }];
  if (D.productos.some(promoActiva)) opts.push({ h: "#promos", n: "Ofertas" });
  D.categorias.forEach(c => { const first = D.productos.find(p => p.c === c.id && p.img); opts.push({ h: "#c-" + c.id, n: c.n.split(",")[0].split(" y ")[0], img: first && first.img }); });
  opts.forEach(o => {
    const a = el("a", "cat" + (o.img ? "" : " txt")); a.href = o.h || "#"; a.dataset.h = o.h;
    if (o.img) a.append(imgNodo(o.img, "", { w: 28 }));
    a.append(document.createTextNode(o.n)); C.append(a);
  });
}
function marcarChip() {
  const h = location.hash; let act = null;
  document.querySelectorAll("#cats .cat").forEach(a => { const on = q ? false : (a.dataset.h === h || (!h && !a.dataset.h)); a.setAttribute("aria-current", on ? "page" : "false"); if (on) act = a; });
  if (act) { const C = $("cats"); C.scrollTo({ left: Math.max(0, act.offsetLeft - (C.clientWidth - act.offsetWidth) / 2), behavior: "smooth" }); }
}
function vista() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (!h) return { tipo: "home" };
  if (h === "promos") return { tipo: "promos" };
  if (h === "buscar") return { tipo: "home", foco: "buscar" };
  const m = h.match(/^(p|c|n|combo)-(.+)$/); if (!m) return { tipo: "home" };
  return { tipo: { p: "prod", c: "cat", n: "need", combo: "combo" }[m[1]], id: m[2] };
}
function seccionGrid(titulo, ps, origen) {
  const s = el("div", "cat-sec"); if (titulo) s.append(el("h3", null, titulo));
  const g = el("div", "grid"); ps.forEach(p => g.append(tarjeta(p, origen))); s.append(g); return s;
}
function vacio(msg, termino) {
  const e = el("div", "empty"); e.append(gato(64), el("p", null, msg));
  const b = el("a", "btn btn-green"); b.append(icon("wa"), document.createTextNode("Preguntanos por WhatsApp"));
  b.href = waLink("¡Hola Despensa Luna! ¿Tienen " + (termino || "este producto") + "?"); b.target = "_blank"; b.rel = "noopener";
  e.append(b); return e;
}
function cabeceraResultado(titulo, sub, share) {
  $("catT").textContent = titulo; $("catT").closest(".sec-h").hidden = !titulo; $("catSub").textContent = sub || ""; $("catSub").hidden = !sub;
  const s = $("shareVista"); s.hidden = !share; if (share) s.onclick = () => compartir(share[0], share[1]);
}
function pintar() {
  const v = vista(), L = $("lista"); L.textContent = "";
  const enHome = v.tipo === "home" && !q;
  $("home").hidden = !enHome; $("hero").hidden = !enHome; $("volver").hidden = enHome; $("info").hidden = !enHome;
  marcarChip();
  if (q) {
    const palabras = norm(q).trim().split(/\s+/);
    const txt = p => norm(p.n + " " + p.p + " " + ((D.categorias.find(c => c.id === p.c) || {}).n || ""));
    let res = D.productos.filter(p => palabras.every(w => txt(p).includes(w)));
    if (!res.length) { const ut = palabras.filter(w => w.length > 2); res = D.productos.map(p => ({ p, s: ut.filter(w => txt(p).includes(w)).length })).filter(x => x.s).sort((a, b) => b.s - a.s).map(x => x.p); }
    cabeceraResultado("Resultados para «" + q.trim() + "»", res.length ? res.length + (res.length === 1 ? " producto" : " productos") : "");
    if (!res.length) L.append(vacio("No encontramos «" + q.trim() + "». Capaz lo tenemos igual: preguntanos.", q.trim()));
    else L.append(seccionGrid(null, res, "busqueda"));
    return;
  }
  if (enHome) { cabeceraResultado("Todos los productos"); D.categorias.forEach(c => { const ps = D.productos.filter(p => p.c === c.id); if (ps.length) L.append(seccionGrid(c.n, ps, "catalogo")); }); return; }
  if (v.tipo === "cat") {
    const c = D.categorias.find(x => x.id === v.id); if (!c) return noEncontrado();
    cabeceraResultado(c.n, null, ["cat", c.id]); L.append(seccionGrid(null, D.productos.filter(p => p.c === c.id), "categoria")); return;
  }
  if (v.tipo === "need") {
    const n = D.necesidades.find(x => x.id === v.id); if (!n) return noEncontrado();
    cabeceraResultado(n.titulo || n.n, n.sub, ["need", n.id]); const ps = productosNecesidad(n);
    if (n.cats) n.cats.forEach(cid => { const c = D.categorias.find(x => x.id === cid); const g = ps.filter(p => p.c === cid); if (g.length) L.append(seccionGrid(c ? c.n : "", g, "situacion")); });
    else L.append(seccionGrid(null, ps, "situacion"));
    return;
  }
  if (v.tipo === "promos") {
    const ps = D.productos.filter(promoActiva); cabeceraResultado("Ofertas", ps.length ? "Precios rebajados de verdad, con el ahorro a la vista" : "", ps.length ? ["promos", ""] : null);
    if (ps.length) L.append(seccionGrid(null, ps, "promos")); else L.append(vacio("Ahora no tenemos ofertas cargadas. Mirá los precios destacados o preguntanos."));
    return;
  }
  if (v.tipo === "combo") {
    const c = K[v.id]; if (!c) return noEncontrado();
    cabeceraResultado("Combo " + c.n, c.sub, ["combo", c.id]); const w = el("div", "combo-solo"); w.append(comboTarjeta(c, 0)); L.append(w);
    L.append(seccionGrid("Productos del combo", c.items.map(it => P[it.id]), "combo_detalle")); return;
  }
  if (v.tipo === "prod") {
    const p = P[v.id]; if (!p) return noEncontrado();
    cabeceraResultado("", null, null); L.append(fichaProducto(p));
    Analytics.ev("view_item", { value: precioDe(p), items: [Analytics.item(p)], modo: "ficha" });
    return;
  }
}
function noEncontrado() { cabeceraResultado("No lo encontramos"); $("lista").append(vacio("Este enlace ya no existe o el producto cambió. Buscalo arriba o preguntanos.")); }
function fichaProducto(p) {
  const w = el("div");
  const f = el("article", "ficha" + (p.agotado ? " agotado" : "")); f.dataset.kind = "p"; f.dataset.id = p.id; f.dataset.origen = "ficha";
  const ph = el("div", "ficha-ph"); ph.append(fotoProducto(p, { w: 300, eager: true }));
  const t = etiqueta(p); if (t) ph.append(el("span", "tag " + t[0], t[1]));
  const tx = el("div", "ficha-tx");
  const cat = D.categorias.find(c => c.id === p.c);
  const ca = el("a", "ficha-cat", cat ? cat.n : ""); ca.href = "#c-" + p.c;
  tx.append(ca, el("h2", null, p.n));
  if (p.p) tx.append(el("p", "ficha-pr", p.p));
  tx.append(precioNodo(precioDe(p), promoActiva(p) ? p.precio : 0, "xl"));
  if (promoActiva(p) && p.promo.hasta) tx.append(el("p", "ficha-hasta", "Promo válida hasta el " + p.promo.hasta.split("-").reverse().join("/")));
  const ctl = el("div", "ctl"); ctl.append(control("p", p.id, "ficha"));
  const sh = el("button", "btn btn-line"); sh.type = "button"; sh.append(icon("share"), document.createTextNode("Compartir"));
  sh.onclick = () => compartir("prod", p.id);
  const acc = el("div", "ficha-acc"); acc.append(ctl, sh); tx.append(acc);
  const env = el("p", "ficha-env"); env.append(icon("truck"), document.createTextNode("Envío sin cargo en " + cfg.ubicacion + " · sin mínimo")); tx.append(env);
  f.append(ph, tx); w.append(f);
  const comp = recomendadosPara([p.id]).slice(0, 4);
  if (comp.length) w.append(seccionGrid("Va bien con", comp, "ficha_complementos"));
  const mas = D.productos.filter(x => x.c === p.c && x.id !== p.id && !x.agotado).sort((a, b) => !!b.img - !!a.img).slice(0, 8);
  if (mas.length) w.append(seccionGrid("Más de " + (cat ? cat.n : "esta categoría"), mas, "ficha_categoria"));
  return w;
}

/* ================= recomendaciones ================= */
function recomendadosPara(ids, excluir) {
  const ex = new Set(excluir || ids), out = [];
  (D.recomendaciones || []).forEach(r => {
    const dispara = ids.some(id => (r.si && r.si.includes(id)) || (r.siCat && P[id] && r.siCat.includes(P[id].c)));
    if (dispara) r.sugerir.forEach(id => { if (P[id] && !P[id].agotado && !ex.has(id) && !out.includes(P[id])) out.push(P[id]); });
  });
  return out;
}
function sugerenciasCarrito() {
  const ids = Object.keys(cart.p); Object.keys(cart.k).forEach(k => K[k] && K[k].items.forEach(it => ids.push(it.id)));
  return recomendadosPara(ids, ids).slice(0, 3);
}

/* ================= compartir ================= */
function datosCompartir(tipo, id) {
  const base = cfg.url || (location.origin + location.pathname);
  if (tipo === "prod") { const p = P[id]; return { url: base + "#p-" + id, texto: p.n + (p.p ? " " + p.p : "") + " a " + fmt(precioDe(p)) + (promoActiva(p) ? " (ahorrás " + fmt(ahorroDe(p)) + ")" : "") + " en Despensa Luna. Envío sin cargo." }; }
  if (tipo === "combo") { const c = K[id], pr = comboPrecio(c); return { url: base + "#combo-" + id, texto: "Combo " + c.n + " a " + fmt(pr.fin) + (pr.ahorro > 0 ? " (ahorrás " + fmt(pr.ahorro) + ")" : "") + " en Despensa Luna. Envío sin cargo." }; }
  if (tipo === "cat") { const c = D.categorias.find(x => x.id === id); return { url: base + "#c-" + id, texto: c.n + " en Despensa Luna, con envío sin cargo." }; }
  if (tipo === "need") { const n = D.necesidades.find(x => x.id === id); return { url: base + "#n-" + id, texto: (n.titulo || n.n) + ": resolvelo en Despensa Luna, con envío sin cargo." }; }
  if (tipo === "promos") return { url: base + "#promos", texto: "Ofertas de Despensa Luna, con envío sin cargo." };
  return { url: base, texto: "Despensa Luna: tu almacén del barrio, con envío sin cargo." };
}
function compartir(tipo, id) {
  const d = datosCompartir(tipo, id);
  Analytics.ev("share", { method: navigator.share ? "nativo" : "whatsapp", content_type: tipo, item_id: id || "" });
  if (navigator.share) { navigator.share({ title: "Despensa Luna", text: d.texto, url: d.url }).catch(() => {}); return; }
  window.open("https://wa.me/?text=" + encodeURIComponent(d.texto + "\n" + d.url), "_blank", "noopener");
}

/* ================= pedido ================= */
const waLink = texto => "https://wa.me/" + cfg.whatsapp + "?text=" + encodeURIComponent(texto);
function mensaje(datos) {
  const L = lineas();
  let m = "¡Hola Despensa Luna! Quiero hacer este pedido:\n";
  L.forEach(l => {
    if (l.kind === "p") m += "\n• " + l.n + " × " + l.ref.n + (l.ref.p ? " (" + l.ref.p + ")" : "") + " — " + fmt(l.unit * l.n);
    else m += "\n• " + l.n + " × Combo " + l.ref.n + " — " + fmt(l.unit * l.n) + "\n   (" + l.ref.items.map(it => it.q + " " + P[it.id].n).join(", ") + (l.n > 1 ? ", cada uno" : "") + ")";
  });
  const ah = ahorroTotal();
  m += "\n\nTotal estimado: " + fmt(total()) + (ah > 0 ? " (ahorro " + fmt(ah) + ")" : "");
  m += "\nNombre: " + datos.nom + "\nDirección: " + datos.dir;
  if (datos.pago) m += "\nPago: " + datos.pago;
  if (datos.nota) m += "\nNota: " + datos.nota;
  m += "\n\nQuedo a la espera de la confirmación. ¡Gracias!";
  return m;
}
function abrirCarrito() { const s = $("sheet"); delete s.dataset.done; pintarCarrito(); s.hidden = false; document.body.classList.add("lock"); setTimeout(() => $("closeSheet").focus(), 30); Analytics.ev("view_cart", { value: total() }); }
function cerrarCarrito() { $("sheet").hidden = true; document.body.classList.remove("lock"); if ($("sheet").dataset.done) { delete $("sheet").dataset.done; pintarRepetir(); } }
function campo(label, id, tipo, val, attrs) {
  const w = el("div"); const l = el("label", null, label); l.htmlFor = id;
  const i = el(tipo === "textarea" ? "textarea" : "input"); i.id = id; if (tipo !== "textarea") i.type = tipo; i.value = val || "";
  Object.entries(attrs || {}).forEach(([k, v]) => i.setAttribute(k, v));
  const e = el("div", "err"); e.id = id + "Err"; e.hidden = true; w.append(l, i, e); return w;
}
function lineaCarrito(l) {
  const li = el("div", "li"); li.dataset.kind = l.kind; li.dataset.id = l.id; li.dataset.origen = "carrito";
  const ph = el("div", "li-ph");
  if (l.kind === "p") ph.append(fotoProducto(l.ref, { w: 48, alt: false }));
  else { ph.classList.add("li-combo"); l.ref.items.slice(0, 2).forEach(it => ph.append(fotoProducto(P[it.id], { w: 32, alt: false }))); }
  const t = el("div", "t");
  t.append(el("b", null, (l.kind === "k" ? "Combo " : "") + l.ref.n));
  const det = l.kind === "p" ? [l.ref.p, fmt(l.unit) + " c/u"].filter(Boolean).join(" · ") : l.ref.items.map(it => it.q + " " + P[it.id].n).join(", ");
  t.append(el("span", null, det));
  if (l.lista > l.unit) t.append(el("em", "li-ah", "Ahorrás " + fmt((l.lista - l.unit) * l.n)));
  const lr = el("div", "lrow"); const ctl = el("div", "ctl"); ctl.append(control(l.kind, l.id, "carrito"));
  lr.append(ctl, el("div", "sub", fmt(l.unit * l.n)));
  li.append(ph, t, lr); return li;
}
function pintarCarrito() {
  const B = $("sheetBody"); B.textContent = ""; $("sheetT").textContent = "Tu pedido";
  const L = lineas();
  if (!L.length) {
    const e = el("div", "empty"); e.append(gato(72), el("p", null, "Tu pedido está vacío. ¿Qué te falta?"));
    const b = el("button", "btn btn-red", "Ver productos"); b.type = "button"; b.onclick = () => { cerrarCarrito(); location.hash = ""; irA("buscar"); }; e.append(b); B.append(e); return;
  }
  const est = estadoNegocio();
  if (!est.abierto) B.append(el("div", "aviso", est.msg));
  L.forEach(l => B.append(lineaCarrito(l)));
  const sg = sugerenciasCarrito();
  if (sg.length) {
    const w = el("div", "sugg"); w.append(el("h3", null, "¿Le sumás algo?"));
    const r = el("div", "sugg-row"); sg.forEach(p => r.append(miniTarjeta(p, "sugerencia_carrito"))); w.append(r); B.append(w);
  }
  const tt = el("div", "tot"); const ah = ahorroTotal();
  const tl = el("div"); tl.append(el("span", null, "Total estimado")); if (ah > 0) tl.append(el("em", "tot-ah", "Ahorrás " + fmt(ah)));
  tt.append(tl, el("b", null, fmt(total()))); B.append(tt);
  const ev = el("div", "envio"); ev.append(icon("truck"), document.createTextNode("Envío sin cargo · sin mínimo de compra")); B.append(ev);
  const datos = Object.assign({}, store.get("datos", {}), borrador);
  const f = el("form", "form"); f.noValidate = true; f.onsubmit = e => { e.preventDefault(); enviar(); };
  f.append(campo("Tu nombre", "fNom", "text", datos.nom, { autocomplete: "name", maxlength: "60" }),
           campo("Dirección o lote", "fDir", "text", datos.dir, { autocomplete: "street-address", maxlength: "120", placeholder: "Ej.: Lote 45, calle Los Álamos" }));
  if (cfg.pagos && cfg.pagos.length) {
    const w = el("fieldset", "pagos-f"); w.append(el("legend", null, "¿Cómo vas a pagar?")); const g = el("div", "pagos");
    cfg.pagos.forEach((pg, i) => { const l = el("label"); const r = el("input"); r.type = "radio"; r.name = "pago"; r.value = pg; r.checked = datos.pago ? datos.pago === pg : i === 0; l.append(r, document.createTextNode(pg)); g.append(l); });
    w.append(g); f.append(w);
  }
  f.append(campo("¿Algo más? (opcional)", "fNota", "textarea", datos.nota, { maxlength: "300", placeholder: "Ej.: tocar timbre, sin bolsa" }));
  f.addEventListener("input", () => { borrador = { nom: $("fNom").value, dir: $("fDir").value, nota: $("fNota").value }; const pg = f.querySelector('input[name="pago"]:checked'); if (pg) borrador.pago = pg.value; });
  const send = el("button", "btn btn-green send"); send.type = "submit"; send.append(icon("wa"), document.createTextNode("Enviar pedido por WhatsApp"));
  f.append(send); B.append(f);
  B.append(el("div", "fine", "El pedido no queda confirmado hasta que te respondamos por WhatsApp con la disponibilidad y el total."));
  const vz = el("button", "vaciar", "Vaciar pedido"); vz.type = "button";
  vz.onclick = () => { if (vz.dataset.ok) { cart = { p: {}, k: {} }; guardar(); refrescarTodo(); actualizarBarra(); pintarCarrito(); } else { vz.dataset.ok = "1"; vz.textContent = "Tocá de nuevo para vaciar el pedido"; } };
  B.append(vz);
}
function enviar() {
  const nom = $("fNom").value.trim(), dir = $("fDir").value.trim(), nota = $("fNota").value.trim();
  const pgEl = document.querySelector('input[name="pago"]:checked'), pago = pgEl ? pgEl.value : "";
  let ok = true;
  [["fNom", nom, "Poné tu nombre para saber de quién es el pedido."], ["fDir", dir, "Necesitamos la dirección o el lote para llevarte el pedido."]].forEach(([id, v, msg]) => {
    const e = $(id + "Err"), i = $(id);
    if (!v) { e.textContent = msg; e.hidden = false; i.setAttribute("aria-invalid", "true"); if (ok) i.focus(); ok = false; } else { e.hidden = true; i.removeAttribute("aria-invalid"); }
  });
  if (!ok || !lineas().length) return;
  store.set("datos", { nom, dir, pago }); borrador = {};
  const url = waLink(mensaje({ nom, dir, pago, nota }));
  store.set("ultimo", { fecha: Date.now(), p: Object.entries(cart.p).map(([id, q]) => ({ id, q })), k: Object.entries(cart.k).map(([id, q]) => ({ id, q })) });
  // evento propio: es un clic hacia WhatsApp, NO una venta confirmada
  Analytics.ev("whatsapp_order_click", { value: Math.round(total()), unidades: unidades(), lineas: lineas().length, combos: Object.keys(cart.k).length });
  const w = window.open(url, "_blank", "noopener");
  if (!w) location.href = url;
  pintarEnviado(url);
}
function pintarEnviado(url) {
  const s = $("sheet"); s.dataset.done = "1"; const B = $("sheetBody"); B.textContent = ""; $("sheetT").textContent = "Falta un paso";
  const d = el("div", "done"); d.append(gato(80), el("h3", null, "Tocá «Enviar» en WhatsApp"),
    el("p", null, "Se abrió WhatsApp con tu pedido escrito. Cuando lo envíes, te respondemos para confirmar disponibilidad y total. Todavía no está confirmado."));
  const a = el("a", "btn btn-green"); a.href = url; a.target = "_blank"; a.rel = "noopener"; a.append(icon("wa"), document.createTextNode("Abrir WhatsApp de nuevo"));
  const nuevo = el("button", "btn btn-line", "Empezar un pedido nuevo"); nuevo.type = "button";
  nuevo.onclick = () => { cart = { p: {}, k: {} }; guardar(); refrescarTodo(); actualizarBarra(); cerrarCarrito(); location.hash = ""; irA("top"); };
  const seguir = el("button", "vaciar", "Volver a la tienda (mantener el pedido)"); seguir.type = "button"; seguir.onclick = cerrarCarrito;
  d.append(a, nuevo, seguir); B.append(d);
}

/* ================= gatito (identidad) ================= */
function gato(size) {
  const w = el("span", "gato"); w.style.width = w.style.height = size + "px";
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("aria-hidden", "true");
  const u = document.createElementNS("http://www.w3.org/2000/svg", "use"); u.setAttribute("href", "#logo"); s.append(u); w.append(s); return w;
}

/* ================= modo revisión (?revision) ================= */
function revision() {
  if (!/[?&]revision\b/.test(location.search)) return;
  const sinFoto = D.productos.filter(p => !p.img), sinPres = D.productos.filter(p => !(p.p || "").trim());
  const box = el("div", "revision");
  box.append(el("b", null, "Revisión del catálogo"));
  const add = (t, arr) => { const d = el("details"); d.append(el("summary", null, t + " (" + arr.length + ")")); const ul = el("ul"); arr.forEach(x => ul.append(el("li", null, x))); d.append(ul); box.append(d); };
  add("Sin foto", sinFoto.map(p => p.n));
  add("Sin presentación", sinPres.map(p => p.n));
  setTimeout(() => add("Fotos que no cargaron", [...errorImgs]), 4000);
  document.body.append(box);
}

/* ================= arranque ================= */
function irA(id) { const e = $(id); if (!e) return; if (id === "top") window.scrollTo({ top: 0, behavior: "smooth" }); else e.scrollIntoView({ behavior: "smooth", block: "start" }); }
function enlaces() {
  const saludo = waLink("¡Hola Despensa Luna! Quería hacer una consulta.");
  $("ctaWA").href = saludo; $("footWA").href = saludo; $("footWA").textContent = cfg.whatsappVisible;
  $("ctaComprar").onclick = e => { e.preventDefault(); Analytics.ev("select_promotion", { promotion_id: "hero_comprar", promotion_name: "Comprar ahora", creative_slot: "hero" }); irA("dest"); };
  $("faqPago").textContent = cfg.pagos && cfg.pagos.length ? "Aceptamos " + cfg.pagos.join(" y ").toLowerCase() + ". Lo coordinamos por WhatsApp al confirmar el pedido." : "Lo coordinamos por WhatsApp al confirmar el pedido.";
  $("volver").onclick = () => { location.hash = ""; };
  $("cartBtn").onclick = abrirCarrito; $("openCart").onclick = abrirCarrito; $("closeSheet").onclick = cerrarCarrito;
  $("sheet").addEventListener("click", e => { if (e.target.id === "sheet") cerrarCarrito(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("sheet").hidden) cerrarCarrito(); });
  document.querySelectorAll("[data-share]").forEach(b => b.onclick = () => compartir(b.dataset.share, ""));
  let tq, tqa;
  $("q").addEventListener("input", e => {
    clearTimeout(tq); clearTimeout(tqa); const v = e.target.value; $("qClear").hidden = !v;
    tq = setTimeout(() => { q = v.trim() ? v : ""; if (q && location.hash) history.replaceState(null, "", location.pathname + location.search); pintar(); }, 160);
    tqa = setTimeout(() => { const t = Analytics.terminoSeguro(v); if (t) Analytics.ev("search", { search_term: t }); }, 1300);
  });
  $("q").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); e.target.blur(); irA("catalogo"); } });
  $("qClear").onclick = () => { $("q").value = ""; $("qClear").hidden = true; q = ""; pintar(); $("q").focus(); };
  window.addEventListener("hashchange", () => { q = ""; $("q").value = ""; $("qClear").hidden = true; pintar(); const v = vista(); irA(v.tipo === "home" ? "top" : "catalogo"); });
}
function fallo() {
  const L = $("lista"); L.textContent = "";
  const e = el("div", "empty"); e.append(el("p", null, "No pudimos cargar los productos. Revisá tu conexión y recargá la página, o hacé tu pedido directo por WhatsApp."));
  const r = el("button", "btn btn-red", "Recargar"); r.onclick = () => location.reload();
  const w = el("a", "btn btn-green"); w.href = "https://wa.me/5491157455582"; w.target = "_blank"; w.rel = "noopener"; w.append(icon("wa"), document.createTextNode("WhatsApp"));
  e.append(r, w); L.append(e);
}
fetch("data.json", { cache: "no-cache" }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(j => {
  D = j; cfg = j.config; D.productos.forEach(p => P[p.id] = p); (D.combos || []).forEach(c => K[c.id] = c);
  limpiarCarrito();
  Analytics.init(cfg); Analytics.ev("visita", { franja: (franjaActual() || {}).necesidad || "ninguna", entrada: location.hash ? location.hash.split("-")[0] : "inicio" });
  enlaces(); pintarEstado(); setInterval(pintarEstado, 60000);
  pintarInicio(); chips(); pintar(); actualizarBarra(); revision();
  const v = vista(); if (v.tipo !== "home") setTimeout(() => irA("catalogo"), 60);
}).catch(err => { console.error(err); fallo(); });
})();
