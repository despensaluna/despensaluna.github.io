/* Decoración navideña de Despensa Luna.
   Solo agrega adornos (todos con la clase "xm" y aria-hidden). No toca carrito, precios ni enlaces.
   Se ven únicamente cuando <html> tiene la clase "navidad", que app.js pone según config.navidad
   (activa: true y hasta: AAAA-MM-DD en data.json). Para quitarla: activa:false, o borrar este
   archivo, assets/navidad.css y sus dos líneas en index.html. */
(function () {
  var D = "img/navidad/";
  function mk(tag, cls, html) { var e = document.createElement(tag); e.className = "xm " + cls; e.setAttribute("aria-hidden", "true"); if (html) e.innerHTML = html; return e; }
  function guirnalda(cls) { return mk("div", "xm-guir " + (cls || ""), '<i class="xm-la"></i><i class="xm-lb"></i>'); }
  function destellos(n) { var s = ""; for (var i = 1; i <= n; i++) s += '<img class="xm-d xm-d' + i + '" src="' + D + 'destello.svg" alt="">'; return s; }
  function poner() {
    var q = function (s) { return document.querySelector(s); };
    // 1. Guirnalda del encabezado
    var top = q("#top"); if (top && !top.querySelector(".xm-guir")) top.append(guirnalda("xm-guir-top"));
    // 2. Gorrito y acebo en el logo (encabezado y pie)
    var NS = "http://www.w3.org/2000/svg";
    document.querySelectorAll(".top .brand svg, .foot .brand svg").forEach(function (svg) {
      if (svg.querySelector(".xm-gorro")) return;
      var g = document.createElementNS(NS, "g"); g.setAttribute("class", "xm-gorro");
      g.innerHTML = '<g transform="rotate(-14 60 18)"><path d="M48 23C50 10 60 3 70 5C77 7 81 13 82 19C78 15 73 14 70 16C68 18 67 21 67 23Z" fill="#D93427" stroke="#7E1A13" stroke-width="1.2" stroke-linejoin="round"/><path d="M55 11C60 7 66 6 71 8" fill="none" stroke="#FF8A7C" stroke-width="1.1" opacity=".7"/><rect x="45.5" y="20.5" width="25" height="6" rx="3" fill="#FFF8EE" stroke="#D9CFC2" stroke-width=".8"/><circle cx="82" cy="20" r="4" fill="#FFF8EE" stroke="#D9CFC2" stroke-width=".8"/></g>' +
        '<path d="M76 44C78 41 80 42 81 39C82 41 84 41 86 40C86 42 87 44 89 45C87 46 86 47 86 49C84 48 82 49 81 50C80 48 78 48 76 44Z" fill="#1A6B3A" stroke="#0B3D20" stroke-width=".7"/><path d="M76 44C74 41 72 42 70 40C70 42 68 43 66 43C67 45 67 47 66 49C68 49 70 49 71 51C72 49 74 48 76 44Z" fill="#21803F" stroke="#0B3D20" stroke-width=".7"/><circle cx="75" cy="45" r="2.6" fill="#D22A1E"/><circle cx="78.5" cy="46.5" r="2.4" fill="#C42318"/><circle cx="76" cy="48.5" r="2.3" fill="#D22A1E"/>';
      svg.append(g);
    });
    // 3. Hero: marco dorado, ramitas y destellos sobre el carrusel
    var hero = q("#hero"), sl = q("#slider");
    if (hero && sl && !hero.querySelector(".xm-ram")) {
      sl.append(mk("div", "xm-marco"));
      hero.append(mk("img", "xm-ram xm-ram-r"), mk("img", "xm-ram xm-ram-l"), mk("div", "xm-hero-d", destellos(3)));
      hero.querySelectorAll(".xm-ram").forEach(function (i) { i.src = D + "ramita.svg"; i.alt = ""; });
    }
    // 4. Ofertas: moño y cartel "Especial Navidad"
    var ph = q("#promosW .sec-h h2");
    if (ph && !q("#promosW .xm-pill")) {
      var w = mk("span", "xm-pill", '<img src="' + D + 'mono.svg" alt="">Especial Navidad');
      ph.after(w);
    }
    // 5. Sección Navidad: guirnalda arriba y destellos
    var nav = q(".nav-in"); if (nav && !nav.querySelector(".xm-guir")) nav.prepend(guirnalda("xm-guir-sec"), mk("div", "xm-sec-d", destellos(4)));
    // 6. Destacados: guirnalda con luces
    var dest = q(".dest-in"); if (dest && !dest.querySelector(".xm-guir")) dest.prepend(guirnalda("xm-guir-sec"));
    // 7. Nuevos ingresos: bolitas colgando
    var nue = q(".nue-in"); if (nue && !nue.querySelector(".xm-bolas")) nue.prepend(mk("div", "xm-bolas", '<img class="xm-b1" src="' + D + 'bola-roja.svg" alt=""><img class="xm-b2" src="' + D + 'bola-dorada.svg" alt=""><img class="xm-b3" src="' + D + 'bola-roja.svg" alt="">'));
    // 8. Combos: estrella junto al título
    var ch = q("#combosT"); if (ch && !q("#combosW .xm-est")) ch.append(mk("img", "xm-est"));
    var ce = q("#combosW .xm-est"); if (ce) { ce.src = D + "estrella.svg"; ce.alt = ""; }
    // 9. Botón del pedido: moñito
    var cb = q("#openCart"); if (cb && !cb.querySelector(".xm-mono")) { var m = mk("img", "xm-mono"); m.src = D + "mono.svg"; m.alt = ""; cb.append(m); }
    // 10. Pie: guirnalda, saludo y ramitas
    var foot = q(".foot");
    if (foot && !foot.querySelector(".xm-guir")) {
      foot.prepend(guirnalda("xm-guir-foot"), mk("div", "xm-foot-msg",
        '<img class="xm-corona" src="' + D + 'corona.svg" alt=""><div><b>¡Felices fiestas, vecinos!</b><span>Gracias por elegir tu almacén del barrio. Que tengan una linda Navidad en familia.</span></div>' + destellos(3)));
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", poner); else poner();
})();
