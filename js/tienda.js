/* Página de la tienda: catálogo, carrito y pedido. */
(function () {
  "use strict";
  var UI = window.UI, D = window.HankantiDatos, CFG = window.HANKANTI_CONFIG || {};
  var $ = UI.$;
  var productos = [];
  var usuario = null;
  var sellos = 0;

  function porId(id) { return productos.find(function (p) { return p.id === id; }); }

  function pintarProductos() {
    var cont = $("#lista-productos");
    var visibles = productos.filter(function (p) { return p.activo; });
    if (!visibles.length) { cont.innerHTML = '<p class="cargando">Por ahora no hay productos disponibles.</p>'; return; }
    cont.innerHTML = visibles.map(function (p) {
      var agotado = p.stock <= 0;
      return '<article class="producto' + (agotado ? " agotado" : "") + '">' +
        '<div class="producto-img"><img src="' + UI.esc(p.imagen) + '" alt="' + UI.esc(p.nombre) + '" loading="lazy">' + UI.octogonos(p.octogonos) + "</div>" +
        '<div class="producto-info">' +
        "<h3>" + UI.esc(p.nombre) + "</h3>" +
        "<p>" + UI.esc(p.descripcion) + "</p>" +
        (p.alergenos ? '<p class="alergeno">' + UI.esc(p.alergenos) + "</p>" : "") +
        '<div class="producto-pie">' +
        '<span class="precio">' + UI.soles(p.precio) + "</span>" +
        (agotado
          ? '<span class="agotado-txt">Agotado</span>'
          : '<span class="quedan">Quedan ' + p.stock + "</span>") +
        "</div>" +
        '<button class="btn primario ancho" data-agregar="' + UI.esc(p.id) + '"' + (agotado ? " disabled" : "") + ">" +
        (agotado ? "Sin stock" : "Agregar al carrito") + "</button>" +
        "</div></article>";
    }).join("");
  }

  function cantidadEnCarrito(id) {
    var it = UI.Carrito.items().find(function (x) { return x.id === id; });
    return it ? it.cantidad : 0;
  }

  function agregar(id) {
    var p = porId(id);
    if (!p || !p.activo) return;
    if (cantidadEnCarrito(id) + 1 > p.stock) { UI.toast("Solo quedan " + p.stock + " de " + p.nombre + ".", "error"); return; }
    UI.Carrito.agregar(id, 1);
    UI.toast(p.nombre + " agregado al carrito.");
  }

  function totales() {
    var sub = 0;
    UI.Carrito.items().forEach(function (it) { var p = porId(it.id); if (p) sub += Math.round(p.precio * 100) * it.cantidad; });
    var usar = $("#f-canje").checked && !$("#caja-canje").hidden;
    var desc = usar ? Math.min(Math.round(D.DESCUENTO_PREMIO * 100), sub) : 0;
    return { sub: sub / 100, desc: desc / 100, total: (sub - desc) / 100 };
  }

  function pintarCarrito() {
    // Quita productos que ya no existen o se desactivaron.
    var items = UI.Carrito.items();
    if (productos.length) {
      var validos = items.filter(function (it) { var p = porId(it.id); return p && p.activo; });
      if (validos.length !== items.length) { UI.Carrito.fijar(validos); return; } // el evento vuelve a pintar
    }
    var cont = $("#carrito-items");
    if (!items.length) {
      cont.innerHTML = '<p class="vacio">Tu carrito está vacío.<br>Agrega un sabor para empezar.</p>';
      $("#form-pedido").hidden = true;
      return;
    }
    $("#form-pedido").hidden = false;
    cont.innerHTML = items.map(function (it) {
      var p = porId(it.id);
      if (!p) return "";
      return '<div class="item">' +
        '<img src="' + UI.esc(p.imagen) + '" alt="">' +
        '<div class="item-info"><strong>' + UI.esc(p.nombre) + "</strong><span>" + UI.soles(p.precio) + " c/u</span>" +
        '<div class="cantidad">' +
        '<button type="button" data-menos="' + UI.esc(p.id) + '" aria-label="Quitar uno">−</button>' +
        "<span>" + it.cantidad + "</span>" +
        '<button type="button" data-mas="' + UI.esc(p.id) + '" aria-label="Agregar uno">+</button>' +
        "</div></div>" +
        '<div class="item-der"><strong>' + UI.soles(p.precio * it.cantidad) + "</strong>" +
        '<button type="button" class="quitar" data-quitar="' + UI.esc(p.id) + '">Quitar</button></div>' +
        "</div>";
    }).join("");
    var t = totales();
    $("#c-subtotal").textContent = UI.soles(t.sub);
    $("#c-total").textContent = UI.soles(t.total);
    $("#fila-descuento").hidden = t.desc <= 0;
    $("#c-descuento").textContent = "−" + UI.soles(t.desc);
  }

  function abrirCarrito() {
    $("#carrito").classList.add("abierto");
    $("#carrito").setAttribute("aria-hidden", "false");
    $("#velo").hidden = false;
    document.body.classList.add("sin-scroll");
    $("#cerrar-carrito").focus();
  }
  function cerrarCarrito() {
    $("#carrito").classList.remove("abierto");
    $("#carrito").setAttribute("aria-hidden", "true");
    $("#velo").hidden = true;
    document.body.classList.remove("sin-scroll");
  }

  function mostrarConfirmacion(p) {
    var filas = p.items.map(function (it) {
      return "<li><span>" + it.cantidad + " × " + UI.esc(it.nombre) + "</span><span>" + UI.soles(it.precio * it.cantidad) + "</span></li>";
    }).join("");
    if (p.descuento > 0) filas += "<li><span>Premio de sellos</span><span>−" + UI.soles(p.descuento) + "</span></li>";
    $("#modal-cuerpo").innerHTML =
      '<p class="codigo">Código: <strong>' + UI.esc(p.codigo) + "</strong></p>" +
      '<ul class="resumen">' + filas + '<li class="total"><span>Total</span><span>' + UI.soles(p.total) + "</span></li></ul>" +
      "<p>Entrega: <strong>" + UI.esc(p.entrega) + "</strong></p>" +
      '<p class="mini">Envía el pedido por WhatsApp para coordinar la hora. ' + UI.esc(CFG.pagos || "") + "</p>";
    $("#btn-whatsapp").href = UI.whatsappPedido(p);
    $("#modal").hidden = false;
    $("#btn-whatsapp").focus();
  }

  async function actualizarSellos() {
    var caja = $("#caja-canje");
    caja.hidden = true;
    $("#f-canje").checked = false;
    if (!usuario) return;
    try {
      sellos = await D.misSellos();
      caja.hidden = sellos < D.SELLOS_PARA_PREMIO;
    } catch (e) { /* sin premio si falla */ }
  }

  async function enviarPedido(ev) {
    ev.preventDefault();
    var err = $("#error-pedido");
    err.textContent = "";
    var btn = $("#btn-pedir");
    var datos = {
      items: UI.Carrito.items(),
      nombre: $("#f-nombre").value,
      telefono: $("#f-telefono").value,
      entrega: $("#f-entrega").value,
      nota: $("#f-nota").value,
      canje: $("#f-canje").checked && !$("#caja-canje").hidden
    };
    UI.cargando(btn, true);
    try {
      var pedido = await D.crearPedido(datos);
      UI.Carrito.vaciar();
      $("#f-nota").value = "";
      productos = await D.productos();
      pintarProductos();
      pintarCarrito();
      await actualizarSellos();
      cerrarCarrito();
      mostrarConfirmacion(pedido);
    } catch (e) {
      err.textContent = e.message;
      try { productos = await D.productos(); pintarProductos(); pintarCarrito(); } catch (e2) { /* nada */ }
    } finally {
      UI.cargando(btn, false);
    }
  }

  async function iniciar() {
    UI.menuMovil();
    $("#texto-horario").textContent = CFG.horario || "";
    $("#texto-pagos").textContent = CFG.pagos || "";
    $("#texto-pagos-2").textContent = CFG.pagos || "";
    $("#lista-puntos").innerHTML = (CFG.puntosEntrega || []).map(function (p) { return "<li>" + UI.esc(p) + "</li>"; }).join("");
    $("#f-entrega").innerHTML = '<option value="">Elige un punto</option>' +
      (CFG.puntosEntrega || []).map(function (p) { return '<option value="' + UI.esc(p) + '">' + UI.esc(p) + "</option>"; }).join("");

    // Eventos
    $("#abrir-carrito").addEventListener("click", abrirCarrito);
    $("#cerrar-carrito").addEventListener("click", cerrarCarrito);
    $("#velo").addEventListener("click", cerrarCarrito);
    $("#cerrar-modal").addEventListener("click", function () { $("#modal").hidden = true; });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { cerrarCarrito(); $("#modal").hidden = true; }
    });
    $("#lista-productos").addEventListener("click", function (e) {
      var b = e.target.closest("[data-agregar]");
      if (b) agregar(b.getAttribute("data-agregar"));
    });
    $("#carrito-items").addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      var id;
      if ((id = b.getAttribute("data-mas"))) {
        var p = porId(id);
        if (p && cantidadEnCarrito(id) + 1 > p.stock) { UI.toast("Solo quedan " + p.stock + " de " + p.nombre + ".", "error"); return; }
        UI.Carrito.poner(id, cantidadEnCarrito(id) + 1);
      } else if ((id = b.getAttribute("data-menos"))) {
        var c = cantidadEnCarrito(id);
        if (c <= 1) UI.Carrito.quitar(id); else UI.Carrito.poner(id, c - 1);
      } else if ((id = b.getAttribute("data-quitar"))) {
        UI.Carrito.quitar(id);
      }
    });
    $("#f-canje").addEventListener("change", pintarCarrito);
    $("#form-pedido").addEventListener("submit", enviarPedido);
    $("#form-pedido").addEventListener("input", function () { $("#error-pedido").textContent = ""; });
    document.addEventListener("carrito", pintarCarrito);

    usuario = await UI.cabecera();
    if (usuario) {
      $("#f-nombre").value = usuario.nombre || "";
      $("#f-telefono").value = usuario.telefono || "";
    }
    try {
      productos = await D.productos();
      pintarProductos();
    } catch (e) {
      $("#lista-productos").innerHTML = '<p class="error">No se pudieron cargar los productos: ' + UI.esc(e.message) + "</p>";
    }
    await actualizarSellos();
    pintarCarrito();
  }

  iniciar();
})();
