/* Utilidades de interfaz, carrito y animaciones compartidas por todas las páginas. */
(function () {
  "use strict";

  var UI = {};

  UI.$ = function (sel, raiz) { return (raiz || document).querySelector(sel); };
  UI.$$ = function (sel, raiz) { return Array.prototype.slice.call((raiz || document).querySelectorAll(sel)); };

  UI.esc = function (t) {
    return String(t == null ? "" : t)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  };

  UI.soles = function (n) { return "S/\u00a0" + (Math.round(Number(n) * 100) / 100).toFixed(2); };

  UI.fecha = function (iso) {
    try {
      return new Date(iso).toLocaleString("es-PE", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
    } catch (e) { return iso; }
  };
  UI.fechaCorta = function (ymd) {
    if (!ymd) return "";
    var p = String(ymd).split("-");
    var meses = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"];
    return Number(p[2]) + " " + meses[Number(p[1]) - 1] + " " + p[0];
  };

  UI.toast = function (msg, tipo) {
    var cont = UI.$("#toasts");
    if (!cont) {
      cont = document.createElement("div");
      cont.id = "toasts";
      cont.setAttribute("aria-live", "polite");
      document.body.appendChild(cont);
    }
    var t = document.createElement("div");
    t.className = "toast " + (tipo || "ok");
    t.textContent = msg;
    cont.appendChild(t);
    while (cont.children.length > 3) cont.removeChild(cont.firstChild);
    setTimeout(function () { t.classList.add("sale"); }, 3200);
    setTimeout(function () { t.remove(); }, 3700);
  };

  UI.copiar = function (texto) {
    function respaldo() {
      var a = document.createElement("textarea");
      a.value = texto; a.setAttribute("readonly", ""); a.style.position = "fixed"; a.style.opacity = "0";
      document.body.appendChild(a); a.select();
      try { document.execCommand("copy"); } catch (e) { /* nada */ }
      a.remove();
    }
    try {
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(texto).catch(respaldo);
      else respaldo();
    } catch (e) { respaldo(); }
    UI.toast("Código " + texto + " copiado.");
  };

  var NOMBRES_OCTO = { azucar: ["ALTO EN", "AZÚCAR"], grasas: ["ALTO EN", "GRASAS", "SATURADAS"], sodio: ["ALTO EN", "SODIO"] };
  UI.octogonos = function (lista) {
    if (!lista || !lista.length) return "";
    return '<div class="octos" aria-label="Advertencias: ' + lista.map(function (o) { return (NOMBRES_OCTO[o] || [o]).join(" "); }).join(", ") + '">' +
      lista.map(function (o) {
        var l = NOMBRES_OCTO[o] || [o];
        return '<span class="octo"><span class="octo-b"><span class="octo-t' + (l.length > 2 ? " t3" : "") + '">' +
          l.map(UI.esc).join("<br>") + "<small>Evitar su consumo excesivo</small></span></span></span>";
      }).join("") + "</div>";
  };

  UI.estrellas = function (n, max) {
    max = max || 5;
    var s = "";
    for (var i = 1; i <= max; i++) s += '<span class="estrella' + (i <= n ? " llena" : "") + '" aria-hidden="true">★</span>';
    return '<span class="estrellas" role="img" aria-label="' + n + " de " + max + ' estrellas">' + s + "</span>";
  };

  var ETIQ_ESTADO = { pendiente: "Pendiente", confirmado: "Confirmado", entregado: "Entregado", cancelado: "Cancelado" };
  UI.estado = function (e) { return '<span class="estado e-' + UI.esc(e) + '">' + UI.esc(ETIQ_ESTADO[e] || e) + "</span>"; };
  UI.nombreEstado = function (e) { return ETIQ_ESTADO[e] || e; };

  // Línea de tiempo del pedido
  UI.lineaTiempo = function (estado, grande) {
    var pasos = [["Recibido", "Tu pedido llegó"], ["Confirmado", "Lo estamos preparando"], ["Entregado", "¡Que lo disfrutes!"]];
    if (estado === "cancelado") {
      return '<div class="tiempo cancelado' + (grande ? " grande" : "") + '"><span class="t-icono">✕</span><div><strong>Pedido cancelado</strong>' +
        (grande ? "<span>Si tienes dudas, escríbenos por WhatsApp.</span>" : "") + "</div></div>";
    }
    var nivel = { pendiente: 0, confirmado: 1, entregado: 2 }[estado] || 0;
    return '<ol class="tiempo' + (grande ? " grande" : "") + '" style="--avance:' + (nivel / 2) + '">' +
      pasos.map(function (p, i) {
        return '<li class="' + (i < nivel ? "hecho" : i === nivel ? "actual" : "") + '"><span class="t-punto">' + (i < nivel || (i === nivel && nivel === 2) ? "✓" : i + 1) +
          "</span><strong>" + p[0] + "</strong>" + (grande ? "<span>" + p[1] + "</span>" : "") + "</li>";
      }).join("") + "</ol>";
  };

  UI.cargando = function (el, si) {
    if (!el) return;
    if (si) { el.dataset.texto = el.textContent; el.disabled = true; el.textContent = "Espera…"; }
    else { el.disabled = false; if (el.dataset.texto) el.textContent = el.dataset.texto; }
  };

  UI.textoItem = function (it) {
    return it.cantidad + " × " + it.nombre + (it.detalle ? " (" + it.detalle + ")" : "");
  };

  UI.whatsappPedido = function (p) {
    var cfg = window.HANKANTI_CONFIG || {};
    var l = ["Hola Hankanti, quiero confirmar mi pedido " + p.codigo + ":"];
    p.items.forEach(function (it) { l.push("- " + UI.textoItem(it) + " (" + UI.soles(it.precio * it.cantidad).replace("\u00a0", " ") + ")"); });
    if (p.descuento_premio > 0) l.push("Premio tarjeta de sellos: -" + UI.soles(p.descuento_premio).replace("\u00a0", " "));
    if (p.descuento_cupon > 0) l.push("Cupón " + p.cupon + ": -" + UI.soles(p.descuento_cupon).replace("\u00a0", " "));
    l.push("Total: " + UI.soles(p.total).replace("\u00a0", " "));
    l.push("Entrega: " + p.entrega);
    l.push("Nombre: " + p.cliente_nombre);
    l.push("Celular: " + p.cliente_telefono);
    if (p.nota) l.push("Nota: " + p.nota);
    return UI.whatsapp(l.join("\n"));
  };

  UI.whatsapp = function (texto) {
    var cfg = window.HANKANTI_CONFIG || {};
    return "https://wa.me/" + encodeURIComponent(cfg.whatsapp || "") + (texto ? "?text=" + encodeURIComponent(texto) : "");
  };

  // ---------- almacenamiento simple ----------
  UI.guardar = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { UI["_" + k] = v; } };
  UI.leer = function (k, def) {
    try { var v = localStorage.getItem(k); return v === null ? def : JSON.parse(v); }
    catch (e) { return ("_" + k) in UI ? UI["_" + k] : def; }
  };

  // ---------- carrito (guardado en el navegador) ----------
  var KC = "hk_v2_carrito";
  function clave(it) { return it.id + "|" + (it.detalle || ""); }
  function leerC() { var v = UI.leer(KC, []); return Array.isArray(v) ? v : []; }
  function guardarC(c) { UI.guardar(KC, c); document.dispatchEvent(new CustomEvent("carrito")); }
  UI.Carrito = {
    clave: clave,
    items: leerC,
    agregar: function (id, n, detalle) {
      var c = leerC(), k = clave({ id: id, detalle: detalle });
      var it = c.find(function (x) { return clave(x) === k; });
      if (it) it.cantidad = Math.min(50, it.cantidad + (n || 1));
      else c.push({ id: id, cantidad: Math.min(50, n || 1), detalle: detalle || "" });
      guardarC(c);
    },
    poner: function (k, n) {
      guardarC(leerC().map(function (x) { if (clave(x) === k) x.cantidad = Math.max(1, Math.min(50, n)); return x; }));
    },
    quitar: function (k) { guardarC(leerC().filter(function (x) { return clave(x) !== k; })); },
    vaciar: function () { guardarC([]); },
    fijar: function (lista) { guardarC(lista); },
    contar: function () { return leerC().reduce(function (s, x) { return s + x.cantidad; }, 0); },
    deProducto: function (id) { return leerC().filter(function (x) { return x.id === id; }).reduce(function (s, x) { return s + x.cantidad; }, 0); }
  };

  // Cupón elegido para el carrito
  UI.CuponCarrito = {
    obtener: function () { return UI.leer("hk_v2_cupon", ""); },
    poner: function (c) { UI.guardar("hk_v2_cupon", String(c || "").toUpperCase()); document.dispatchEvent(new CustomEvent("cupon")); },
    quitar: function () { UI.guardar("hk_v2_cupon", ""); document.dispatchEvent(new CustomEvent("cupon")); }
  };

  // ---------- animaciones al hacer scroll ----------
  UI.reducirMovimiento = function () {
    try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; }
  };
  UI.revelar = function (raiz) {
    var els = UI.$$(".revelar:not(.visible)", raiz);
    if (!("IntersectionObserver" in window) || UI.reducirMovimiento()) { els.forEach(function (e) { e.classList.add("visible"); }); return; }
    var io = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("visible"); io.unobserve(en.target); } });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    els.forEach(function (e) { io.observe(e); });
  };

  // ---------- confeti de celebración ----------
  UI.confeti = function () {
    if (UI.reducirMovimiento()) return;
    var colores = ["#641d2b", "#c58a38", "#f3e8d5", "#c2415d", "#2f6f6a"];
    var cont = document.createElement("div");
    cont.className = "confeti";
    cont.setAttribute("aria-hidden", "true");
    for (var i = 0; i < 70; i++) {
      var s = document.createElement("span");
      s.style.left = Math.random() * 100 + "%";
      s.style.background = colores[i % colores.length];
      s.style.animationDelay = Math.random() * 0.6 + "s";
      s.style.animationDuration = 1.6 + Math.random() * 1.4 + "s";
      s.style.transform = "rotate(" + Math.random() * 360 + "deg)";
      cont.appendChild(s);
    }
    document.body.appendChild(cont);
    setTimeout(function () { cont.remove(); }, 3500);
  };

  // ---------- cabecera común ----------
  UI.cabecera = async function () {
    var badge = UI.$("#cuenta-carrito");
    function pintar() {
      if (!badge) return;
      var n = UI.Carrito.contar();
      if (String(n) !== badge.textContent) { badge.classList.remove("salta"); void badge.offsetWidth; if (n > 0) badge.classList.add("salta"); }
      badge.textContent = n; badge.hidden = n === 0;
    }
    pintar();
    document.addEventListener("carrito", pintar);
    window.addEventListener("storage", pintar);

    var cab = UI.$(".cabecera");
    if (cab) {
      var sombra = function () { cab.classList.toggle("con-sombra", window.scrollY > 8); };
      window.addEventListener("scroll", sombra, { passive: true }); sombra();
    }

    var D = window.HankantiDatos;
    try {
      await D.listo();
      var u = await D.usuarioActual();
      var enlace = UI.$("#enlace-cuenta");
      if (enlace) enlace.textContent = u ? "Hola, " + u.nombre.split(" ")[0] : "Ingresar";
      var adm = UI.$("#enlace-admin");
      if (adm) adm.hidden = !(u && u.rol === "admin");
      var modo = UI.$("#modo");
      if (modo) modo.textContent = D.modo === "local"
        ? "Modo demostración: cuentas y pedidos se guardan en este navegador."
        : "Cuentas y pedidos protegidos con Supabase.";
      return u;
    } catch (e) {
      UI.toast(e.message, "error");
      return null;
    }
  };

  UI.menuMovil = function () {
    var b = UI.$("#btn-menu"), n = UI.$("#nav");
    if (!b || !n) return;
    b.addEventListener("click", function () {
      var abierto = n.classList.toggle("abierto");
      b.setAttribute("aria-expanded", abierto ? "true" : "false");
    });
    UI.$$("a", n).forEach(function (a) { a.addEventListener("click", function () { n.classList.remove("abierto"); b.setAttribute("aria-expanded", "false"); }); });
  };

  window.UI = UI;
})();
