/* Utilidades de interfaz y carrito compartidas por todas las páginas. */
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

  var ETIQ_ESTADO = { pendiente: "Pendiente", confirmado: "Confirmado", entregado: "Entregado", cancelado: "Cancelado" };
  UI.estado = function (e) { return '<span class="estado e-' + UI.esc(e) + '">' + UI.esc(ETIQ_ESTADO[e] || e) + "</span>"; };
  UI.nombreEstado = function (e) { return ETIQ_ESTADO[e] || e; };

  UI.cargando = function (el, si) {
    if (!el) return;
    if (si) { el.dataset.texto = el.textContent; el.disabled = true; el.textContent = "Espera…"; }
    else { el.disabled = false; if (el.dataset.texto) el.textContent = el.dataset.texto; }
  };

  UI.whatsappPedido = function (p) {
    var cfg = window.HANKANTI_CONFIG || {};
    var l = ["Hola Hankanti, quiero confirmar mi pedido " + p.codigo + ":"];
    p.items.forEach(function (it) { l.push("- " + it.cantidad + " x " + it.nombre + " (" + UI.soles(it.precio * it.cantidad) + ")"); });
    if (p.descuento > 0) l.push("Premio tarjeta de sellos: -" + UI.soles(p.descuento));
    l.push("Total: " + UI.soles(p.total));
    l.push("Entrega: " + p.entrega);
    l.push("Nombre: " + p.cliente_nombre);
    l.push("Celular: " + p.cliente_telefono);
    if (p.nota) l.push("Nota: " + p.nota);
    return "https://wa.me/" + encodeURIComponent(cfg.whatsapp || "") + "?text=" + encodeURIComponent(l.join("\n"));
  };

  // ---------- carrito (guardado en el navegador) ----------
  var KC = "hk_v1_carrito";
  function leerC() {
    try { var v = JSON.parse(localStorage.getItem(KC) || "[]"); return Array.isArray(v) ? v : []; }
    catch (e) { return UI._c || []; }
  }
  function guardarC(c) {
    try { localStorage.setItem(KC, JSON.stringify(c)); } catch (e) { UI._c = c; }
    document.dispatchEvent(new CustomEvent("carrito"));
  }
  UI.Carrito = {
    items: leerC,
    agregar: function (id, n) {
      var c = leerC(), it = c.find(function (x) { return x.id === id; });
      if (it) it.cantidad = Math.min(50, it.cantidad + (n || 1)); else c.push({ id: id, cantidad: Math.min(50, n || 1) });
      guardarC(c);
    },
    poner: function (id, n) {
      var c = leerC().map(function (x) { if (x.id === id) x.cantidad = Math.max(1, Math.min(50, n)); return x; });
      guardarC(c);
    },
    quitar: function (id) { guardarC(leerC().filter(function (x) { return x.id !== id; })); },
    vaciar: function () { guardarC([]); },
    fijar: function (lista) { guardarC(lista); },
    contar: function () { return leerC().reduce(function (s, x) { return s + x.cantidad; }, 0); }
  };

  // ---------- cabecera común ----------
  UI.cabecera = async function () {
    var badge = UI.$("#cuenta-carrito");
    function pintar() { if (badge) { var n = UI.Carrito.contar(); badge.textContent = n; badge.hidden = n === 0; } }
    pintar();
    document.addEventListener("carrito", pintar);
    window.addEventListener("storage", pintar);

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
