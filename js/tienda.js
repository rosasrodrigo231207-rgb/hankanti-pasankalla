/* Página de la tienda: catálogo, arma tu pack, promociones, opiniones, carrito y pedido. */
(function () {
  "use strict";
  var UI = window.UI, D = window.HankantiDatos, CFG = window.HANKANTI_CONFIG || {};
  var $ = UI.$;
  var ARMABLES = window.HANKANTI_PACKS_ARMABLES || {};
  var SABORES = window.HANKANTI_SABORES || [];
  var productos = [];
  var usuario = null;
  var sellos = 0;
  var cupon = null;          // cupón validado { codigo, descripcion, tipo, valor, minimo }

  var PALETAS = {
    chocolate: { borde: "#2e1810", f: ["#5a3427", "#6e4030", "#4a2a20", "#61392a", "#6e4030"], base: "#3b2118" },
    canela: { borde: "#9c6a2a", f: ["#d9a35a", "#e6b86e", "#c98f3f", "#dca85f", "#e6b86e"], base: "#b07a33" },
    mani: { borde: "#b9925a", f: ["#fbf1dc", "#fff7e8", "#f6e4c2", "#fbf1dc", "#fff7e8"], base: "#d89b3c" }
  };
  function granoSabor(sabor) {
    var p = PALETAS[sabor] || PALETAS.mani;
    var extra = sabor === "mani" ? '<circle cx="27" cy="22" r="3" fill="#b5793a"/><circle cx="38" cy="33" r="2.5" fill="#a96d31"/>' :
      sabor === "canela" ? '<path d="M18 28q6-6 12 0M30 18q6-5 12 1" stroke="#8d5a22" stroke-width="1.6" fill="none"/>' :
      '<path d="M16 22q8-7 16 0M28 36q8-6 16 0" stroke="#2a150e" stroke-width="1.6" fill="none" opacity=".6"/>';
    return '<svg viewBox="0 0 60 56" aria-hidden="true"><g stroke="' + p.borde + '" stroke-width="1.2">' +
      '<circle cx="22" cy="24" r="14" fill="' + p.f[0] + '"/><circle cx="38" cy="20" r="13" fill="' + p.f[1] + '"/>' +
      '<circle cx="30" cy="34" r="15" fill="' + p.f[2] + '"/><circle cx="44" cy="34" r="10" fill="' + p.f[3] + '"/>' +
      '<circle cx="16" cy="38" r="9" fill="' + p.f[4] + '"/></g>' + extra +
      '<path d="M24 44c3 5 9 6 13 2l-2 7c-3 2-7 2-10 0z" fill="' + p.base + '"/></svg>';
  }

  function porId(id) { return productos.find(function (p) { return p.id === id; }); }
  function stockLibre(id) { var p = porId(id); return p ? p.stock - UI.Carrito.deProducto(id) : 0; }

  // ======================= PORTADA ANIMADA =======================
  function granosPortada() {
    var cont = $("#hero-granos");
    if (!cont) return;
    var html = "";
    for (var i = 0; i < 16; i++) {
      var t = 26 + Math.round(Math.random() * 40);
      html += '<span class="grano" style="left:' + (Math.random() * 96).toFixed(1) + "%;top:" + (Math.random() * 88).toFixed(1) +
        "%;width:" + t + "px;height:" + t + "px;animation-delay:" + (i * 0.12).toFixed(2) + "s," + (1.2 + Math.random() * 2).toFixed(2) + "s;--giro:" +
        Math.round(Math.random() * 360) + 'deg"><svg viewBox="0 0 60 56"><use href="#grano"/></svg></span>';
    }
    cont.innerHTML = html;
  }

  // ======================= PROMOCIONES =======================
  async function pintarPromos() {
    var lista = [];
    try { lista = await D.cuponesDestacados(); } catch (e) { lista = []; }
    var franja = $("#franja-promo");
    var cerrada = false;
    try { cerrada = sessionStorage.getItem("hk_franja_cerrada") === "1"; } catch (e) { /* nada */ }
    if (lista.length && !cerrada) {
      var i = 0;
      var mostrar = function () {
        var c = lista[i % lista.length];
        $("#franja-contenido").innerHTML =
          '<span class="franja-txt">🎉 <strong>' + UI.esc(c.descripcion) + "</strong>" +
          (c.vence ? " · hasta el " + UI.esc(UI.fechaCorta(c.vence)) : "") + "</span>" +
          '<button type="button" class="franja-codigo" data-copiar="' + UI.esc(c.codigo) + '" title="Copiar código">' + UI.esc(c.codigo) + "</button>" +
          '<button type="button" class="franja-cerrar" aria-label="Cerrar aviso">×</button>';
        i++;
      };
      mostrar();
      franja.hidden = false;
      if (lista.length > 1) setInterval(mostrar, 6000);
    }
    var grid = $("#grid-promos");
    if (grid && lista.length) {
      grid.insertAdjacentHTML("afterbegin", lista.map(function (c) {
        var monto = c.tipo === "porcentaje" ? Number(c.valor) + " %" : UI.soles(c.valor);
        return '<article class="vale vale-destacado revelar"><span class="vale-monto">' + UI.esc(monto) + "</span>" +
          '<div class="vale-info"><strong>' + UI.esc(c.descripcion) + "</strong><span>" +
          (c.minimo > 0 ? "Compra mínima " + UI.soles(c.minimo) + ". " : "") +
          (c.vence ? "Válido hasta el " + UI.esc(UI.fechaCorta(c.vence)) + "." : "") + "</span></div>" +
          '<button type="button" class="vale-codigo" data-copiar="' + UI.esc(c.codigo) + '">' + UI.esc(c.codigo) + "</button></article>";
      }).join(""));
      UI.revelar(grid);
    }
  }

  // ======================= OPINIONES =======================
  async function pintarOpiniones() {
    var lista = [];
    try { lista = await D.opinionesPublicas(); } catch (e) { lista = []; }
    var res = $("#resumen-opiniones"), cont = $("#lista-opiniones");
    if (!lista.length) {
      res.innerHTML = '<p class="sub">Aún no hay opiniones. Cuando recibas tu pedido, entra a <a href="cuenta.html">Mi cuenta</a> y cuéntanos qué te pareció.</p>';
      cont.innerHTML = "";
      return;
    }
    var prom = lista.reduce(function (s, o) { return s + Number(o.estrellas); }, 0) / lista.length;
    res.innerHTML = '<span class="prom">' + prom.toFixed(1) + "</span>" + UI.estrellas(Math.round(prom)) +
      '<span class="mini">' + lista.length + " " + (lista.length === 1 ? "opinión" : "opiniones") + " de clientes con pedido entregado</span>";
    cont.innerHTML = lista.map(function (o) {
      return '<article class="opinion revelar">' + UI.estrellas(o.estrellas) +
        (o.comentario ? "<p>«" + UI.esc(o.comentario) + "»</p>" : "") +
        '<span class="opinion-autor">' + UI.esc(o.nombre) + " · " + UI.esc(UI.fecha(o.creado).split(",")[0]) + "</span></article>";
    }).join("");
    UI.revelar(cont);
  }

  // ======================= CATÁLOGO =======================
  function pintarProductos() {
    var cont = $("#lista-productos");
    var visibles = productos.filter(function (p) { return p.activo; });
    if (!visibles.length) { cont.innerHTML = '<p class="cargando">Por ahora no hay productos disponibles.</p>'; return; }
    cont.innerHTML = visibles.map(function (p, i) {
      var agotado = p.stock <= 0;
      var armable = !!ARMABLES[p.id];
      var etiqueta = p.id === "navideno" ? "Temporada" : armable ? "Personalizable" : i === 0 ? "El favorito" : "";
      return '<article class="producto revelar' + (agotado ? " agotado" : "") + '" style="--retraso:' + (i % 3) * 0.08 + 's">' +
        '<div class="producto-img"><img src="' + UI.esc(p.imagen) + '" alt="' + UI.esc(p.nombre) + '" loading="lazy">' + UI.octogonos(p.octogonos) +
        (etiqueta ? '<span class="cinta-prod">' + etiqueta + "</span>" : "") + "</div>" +
        '<div class="producto-info">' +
        "<h3>" + UI.esc(p.nombre) + "</h3>" +
        "<p>" + UI.esc(p.descripcion) + "</p>" +
        (p.alergenos ? '<p class="alergeno">' + UI.esc(p.alergenos) + "</p>" : "") +
        '<div class="producto-pie">' +
        '<span class="precio">' + UI.soles(p.precio) + "</span>" +
        (agotado ? '<span class="agotado-txt">Agotado</span>' : '<span class="quedan">Quedan ' + p.stock + "</span>") +
        "</div>" +
        (agotado
          ? '<button class="btn primario ancho" disabled>Sin stock</button>'
          : armable
            ? '<button class="btn dorado ancho" data-armar="' + UI.esc(p.id) + '">Armar este pack</button>'
            : '<button class="btn primario ancho" data-agregar="' + UI.esc(p.id) + '">Agregar al carrito</button>') +
        "</div></article>";
    }).join("");
    UI.revelar(cont);
  }

  function agregar(id) {
    var p = porId(id);
    if (!p || !p.activo) return;
    if (stockLibre(id) < 1) { UI.toast("Solo quedan " + p.stock + " de " + p.nombre + ".", "error"); return; }
    UI.Carrito.agregar(id, 1, "");
    UI.toast(p.nombre + " agregado al carrito.");
  }

  // ======================= ARMA TU PACK =======================
  var arma = { pack: null, cuentas: {} };

  function packsDisponibles() {
    return Object.keys(ARMABLES).map(porId).filter(function (p) { return p && p.activo; });
  }
  function capacidad() { return ARMABLES[arma.pack] || 0; }
  function llenos() { return SABORES.reduce(function (s, x) { return s + (arma.cuentas[x.id] || 0); }, 0); }
  function detallePack() {
    return SABORES.filter(function (s) { return arma.cuentas[s.id] > 0; })
      .map(function (s) { return arma.cuentas[s.id] + " " + s.nombre.toLowerCase(); }).join(" + ");
  }

  function elegirPack(id) {
    arma.pack = id;
    arma.cuentas = {};
    pintarArma(true);
  }

  function pintarArma(reiniciarBolsa) {
    var disp = packsDisponibles();
    var sec = $("#arma");
    if (!disp.length) { sec.hidden = true; return; }
    sec.hidden = false;
    if (!arma.pack || !disp.some(function (p) { return p.id === arma.pack; })) { arma.pack = disp[0].id; arma.cuentas = {}; }
    $("#selector-pack").innerHTML = disp.map(function (p) {
      var sel = p.id === arma.pack;
      return '<button type="button" role="radio" aria-checked="' + sel + '" class="opcion-pack' + (sel ? " activa" : "") + '" data-pack="' + p.id + '">' +
        "<strong>" + ARMABLES[p.id] + " bolsitas</strong><span>" + UI.soles(p.precio) + "</span></button>";
    }).join("");
    var cap = capacidad(), n = llenos();
    $("#filas-sabores").innerHTML = SABORES.map(function (s) {
      var c = arma.cuentas[s.id] || 0;
      return '<div class="fila-sabor"><span class="punto-sabor" style="background:' + s.color + '"></span>' +
        "<span class=\"fs-nombre\">" + UI.esc(s.nombre) + "</span>" +
        '<div class="cantidad"><button type="button" data-restar="' + s.id + '" aria-label="Quitar ' + UI.esc(s.nombre) + '"' + (c === 0 ? " disabled" : "") + ">−</button>" +
        "<span>" + c + "</span>" +
        '<button type="button" data-sumar="' + s.id + '" aria-label="Agregar ' + UI.esc(s.nombre) + '"' + (n >= cap ? " disabled" : "") + ">+</button></div></div>";
    }).join("");
    // bolsa visual
    var bolsa = $("#bolsa-granos");
    bolsa.className = "bolsa-granos t" + cap;
    if (reiniciarBolsa || bolsa.children.length !== cap) {
      var h = "";
      for (var i = 0; i < cap; i++) h += '<span class="hueco"></span>';
      bolsa.innerHTML = h;
    }
    var orden = [];
    SABORES.forEach(function (s) { for (var k = 0; k < (arma.cuentas[s.id] || 0); k++) orden.push(s.id); });
    UI.$$(".hueco", bolsa).forEach(function (el, i) {
      var sabor = orden[i] || "";
      if (el.getAttribute("data-sabor") !== sabor) {
        el.setAttribute("data-sabor", sabor);
        el.innerHTML = sabor ? granoSabor(sabor) : "";
      }
    });
    var p = porId(arma.pack);
    $("#arma-estado").textContent = n < cap ? "Elige " + (cap - n) + " " + (cap - n === 1 ? "bolsita más" : "bolsitas más") + " (" + n + " de " + cap + ")" : "¡Pack completo! " + detallePack();
    $("#arma-precio").innerHTML = p ? UI.soles(p.precio) + '<span class="mini"> · ahorras ' + UI.soles(Math.max(0, cap * 2 - p.precio)) + " frente a bolsitas sueltas</span>" : "";
    var boton = $("#btn-agregar-pack");
    boton.disabled = n !== cap || !p || stockLibre(p.id) < 1;
    boton.textContent = p && stockLibre(p.id) < 1 ? "Sin stock de este pack" : "Agregar pack al carrito";
  }

  function azar() {
    var cap = capacidad();
    arma.cuentas = {};
    for (var i = 0; i < cap; i++) {
      var s = SABORES[Math.floor(Math.random() * SABORES.length)].id;
      arma.cuentas[s] = (arma.cuentas[s] || 0) + 1;
    }
    pintarArma(true);
  }

  function agregarPack() {
    var p = porId(arma.pack);
    if (!p || llenos() !== capacidad()) return;
    if (stockLibre(p.id) < 1) { UI.toast("No queda stock de " + p.nombre + ".", "error"); return; }
    UI.Carrito.agregar(p.id, 1, detallePack());
    UI.toast(p.nombre + " (" + detallePack() + ") agregado al carrito.");
    var bolsa = $("#bolsa");
    bolsa.classList.remove("al-carrito"); void bolsa.offsetWidth; bolsa.classList.add("al-carrito");
    setTimeout(function () { arma.cuentas = {}; pintarArma(true); }, 700);
  }

  // ======================= CARRITO =======================
  function totales() {
    var sub = 0;
    UI.Carrito.items().forEach(function (it) { var p = porId(it.id); if (p) sub += Math.round(p.precio * 100) * it.cantidad; });
    sub = sub / 100;
    var usarPremio = $("#f-canje").checked && !$("#caja-canje").hidden;
    var premio = usarPremio ? Math.min(D.DESCUENTO_PREMIO, sub) : 0;
    var aplica = !!cupon && sub >= cupon.minimo;
    var dc = aplica ? D.descuentoCupon(cupon, sub - premio) : 0;
    return { sub: sub, premio: premio, cupon: dc, aplica: aplica, total: Math.round((sub - premio - dc) * 100) / 100 };
  }

  function pintarCupon() {
    var t = totales();
    var caja = $("#cupon-aplicado");
    if (!cupon) { caja.hidden = true; $("#cupon-entrada").hidden = false; return; }
    $("#cupon-entrada").hidden = true;
    caja.hidden = false;
    caja.innerHTML = '<span class="chip-cupon">🏷️ <strong>' + UI.esc(cupon.codigo) + "</strong> · " + UI.esc(cupon.descripcion) + "</span>" +
      '<button type="button" class="quitar" id="quitar-cupon">Quitar</button>' +
      (!t.aplica && t.sub > 0 ? '<p class="aviso">Agrega ' + UI.soles(cupon.minimo - t.sub) + " más para usar este cupón.</p>" : "");
  }

  async function aplicarCupon(codigo, silencioso) {
    var err = $("#error-cupon");
    err.textContent = "";
    codigo = String(codigo || "").trim().toUpperCase();
    if (!codigo) { if (!silencioso) err.textContent = "Escribe un código de cupón."; return; }
    try {
      // Se valida con un monto alto: la compra mínima se revisa aparte para poder avisar cuánto falta.
      cupon = await D.validarCupon(codigo, 100000, $("#f-telefono").value);
      UI.CuponCarrito.poner(codigo);
      $("#f-cupon").value = "";
      if (!silencioso) UI.toast("Cupón " + codigo + " aplicado.");
    } catch (e) {
      cupon = null;
      if (silencioso) UI.CuponCarrito.quitar(); else err.textContent = e.message;
    }
    pintarCarrito();
  }

  function pintarCarrito() {
    var items = UI.Carrito.items();
    if (productos.length) {
      var validos = items.filter(function (it) { var p = porId(it.id); return p && p.activo; });
      if (validos.length !== items.length) { UI.Carrito.fijar(validos); return; } // el evento vuelve a pintar
    }
    var cont = $("#carrito-items");
    if (!items.length) {
      cont.innerHTML = '<div class="vacio"><svg viewBox="0 0 60 56" width="64" height="60" aria-hidden="true"><use href="#grano"/></svg><p>Tu carrito está vacío.<br>Agrega un sabor o arma tu pack.</p></div>';
      $("#form-pedido").hidden = true;
      return;
    }
    $("#form-pedido").hidden = false;
    cont.innerHTML = items.map(function (it) {
      var p = porId(it.id);
      if (!p) return "";
      var k = UI.esc(UI.Carrito.clave(it));
      return '<div class="item">' +
        '<img src="' + UI.esc(p.imagen) + '" alt="">' +
        '<div class="item-info"><strong>' + UI.esc(p.nombre) + "</strong>" +
        (it.detalle ? '<span class="detalle">' + UI.esc(it.detalle) + "</span>" : "") +
        "<span>" + UI.soles(p.precio) + " c/u</span>" +
        '<div class="cantidad">' +
        '<button type="button" data-menos="' + k + '" aria-label="Quitar uno">−</button>' +
        "<span>" + it.cantidad + "</span>" +
        '<button type="button" data-mas="' + k + '" data-id="' + UI.esc(p.id) + '" aria-label="Agregar uno">+</button>' +
        "</div></div>" +
        '<div class="item-der"><strong>' + UI.soles(p.precio * it.cantidad) + "</strong>" +
        '<button type="button" class="quitar" data-quitar="' + k + '">Quitar</button></div>' +
        "</div>";
    }).join("");
    var t = totales();
    $("#c-subtotal").textContent = UI.soles(t.sub);
    $("#fila-premio").hidden = t.premio <= 0;
    $("#c-premio").textContent = "−" + UI.soles(t.premio);
    $("#fila-cupon").hidden = t.cupon <= 0;
    $("#c-cupon-nombre").textContent = "Cupón " + (cupon ? cupon.codigo : "");
    $("#c-cupon").textContent = "−" + UI.soles(t.cupon);
    $("#c-total").textContent = UI.soles(t.total);
    pintarCupon();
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
      return "<li><span>" + it.cantidad + " × " + UI.esc(it.nombre) + (it.detalle ? '<small class="detalle">' + UI.esc(it.detalle) + "</small>" : "") +
        "</span><span>" + UI.soles(it.precio * it.cantidad) + "</span></li>";
    }).join("");
    if (p.descuento_premio > 0) filas += "<li><span>Premio de sellos</span><span>−" + UI.soles(p.descuento_premio) + "</span></li>";
    if (p.descuento_cupon > 0) filas += "<li><span>Cupón " + UI.esc(p.cupon) + "</span><span>−" + UI.soles(p.descuento_cupon) + "</span></li>";
    $("#modal-cuerpo").innerHTML =
      '<p class="codigo">Código: <strong>' + UI.esc(p.codigo) + "</strong></p>" +
      UI.lineaTiempo(p.estado) +
      '<ul class="resumen">' + filas + '<li class="total"><span>Total</span><span>' + UI.soles(p.total) + "</span></li></ul>" +
      "<p>Entrega: <strong>" + UI.esc(p.entrega) + "</strong></p>" +
      '<p class="mini">Envía el pedido por WhatsApp para coordinar la hora. ' + UI.esc(CFG.pagos || "") + "</p>";
    $("#btn-whatsapp").href = UI.whatsappPedido(p);
    $("#btn-seguir").href = "seguimiento.html?codigo=" + encodeURIComponent(p.codigo);
    var avisos = $("#toasts");
    if (avisos) avisos.innerHTML = "";
    $("#modal").hidden = false;
    UI.confeti();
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
    var t = totales();
    var datos = {
      items: UI.Carrito.items(),
      nombre: $("#f-nombre").value,
      telefono: $("#f-telefono").value,
      entrega: $("#f-entrega").value,
      nota: $("#f-nota").value,
      canje: $("#f-canje").checked && !$("#caja-canje").hidden,
      cupon: cupon && t.aplica && t.cupon > 0 ? cupon.codigo : ""
    };
    UI.cargando(btn, true);
    try {
      var pedido = await D.crearPedido(datos);
      UI.Carrito.vaciar();
      UI.CuponCarrito.quitar();
      cupon = null;
      $("#f-nota").value = "";
      productos = await D.productos();
      pintarProductos();
      pintarArma(false);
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

  // ======================= INICIO =======================
  async function iniciar() {
    UI.menuMovil();
    granosPortada();
    $("#texto-horario").textContent = CFG.horario || "";
    $("#texto-pagos").textContent = CFG.pagos || "";
    $("#texto-pagos-2").textContent = CFG.pagos || "";
    $("#btn-wa-general").href = UI.whatsapp("Hola Hankanti, quiero hacer una consulta.");
    $("#lista-puntos").innerHTML = (CFG.puntosEntrega || []).map(function (p) { return "<li><span>📍</span>" + UI.esc(p) + "</li>"; }).join("");
    $("#f-entrega").innerHTML = '<option value="">Elige un punto</option>' +
      (CFG.puntosEntrega || []).map(function (p) { return '<option value="' + UI.esc(p) + '">' + UI.esc(p) + "</option>"; }).join("");

    // Eventos generales
    $("#abrir-carrito").addEventListener("click", abrirCarrito);
    $("#cerrar-carrito").addEventListener("click", cerrarCarrito);
    $("#velo").addEventListener("click", cerrarCarrito);
    $("#cerrar-modal").addEventListener("click", function () { $("#modal").hidden = true; });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { cerrarCarrito(); $("#modal").hidden = true; }
    });
    document.addEventListener("click", function (e) {
      var c = e.target.closest("[data-copiar]");
      if (c && !e.target.closest("#juego-cuerpo")) UI.copiar(c.getAttribute("data-copiar"));
      if (e.target.closest(".franja-cerrar")) {
        $("#franja-promo").hidden = true;
        try { sessionStorage.setItem("hk_franja_cerrada", "1"); } catch (er) { /* nada */ }
      }
    });
    $("#lista-productos").addEventListener("click", function (e) {
      var b = e.target.closest("[data-agregar]");
      if (b) { agregar(b.getAttribute("data-agregar")); return; }
      var a = e.target.closest("[data-armar]");
      if (a) { elegirPack(a.getAttribute("data-armar")); $("#arma").scrollIntoView({ behavior: UI.reducirMovimiento() ? "auto" : "smooth" }); }
    });

    // Arma tu pack
    $("#selector-pack").addEventListener("click", function (e) {
      var b = e.target.closest("[data-pack]");
      if (b) elegirPack(b.getAttribute("data-pack"));
    });
    $("#filas-sabores").addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b || b.disabled) return;
      var id;
      if ((id = b.getAttribute("data-sumar")) && llenos() < capacidad()) arma.cuentas[id] = (arma.cuentas[id] || 0) + 1;
      else if ((id = b.getAttribute("data-restar")) && arma.cuentas[id] > 0) arma.cuentas[id]--;
      pintarArma(false);
    });
    $("#btn-azar").addEventListener("click", azar);
    $("#btn-limpiar").addEventListener("click", function () { arma.cuentas = {}; pintarArma(true); });
    $("#btn-agregar-pack").addEventListener("click", agregarPack);

    // Carrito
    $("#carrito-items").addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      var k, it;
      if ((k = b.getAttribute("data-mas"))) {
        var id = b.getAttribute("data-id"), p = porId(id);
        if (p && stockLibre(id) < 1) { UI.toast("Solo quedan " + p.stock + " de " + p.nombre + ".", "error"); return; }
        it = UI.Carrito.items().find(function (x) { return UI.Carrito.clave(x) === k; });
        if (it) UI.Carrito.poner(k, it.cantidad + 1);
      } else if ((k = b.getAttribute("data-menos"))) {
        it = UI.Carrito.items().find(function (x) { return UI.Carrito.clave(x) === k; });
        if (it && it.cantidad <= 1) UI.Carrito.quitar(k); else if (it) UI.Carrito.poner(k, it.cantidad - 1);
      } else if ((k = b.getAttribute("data-quitar"))) {
        UI.Carrito.quitar(k);
      }
    });
    $("#btn-cupon").addEventListener("click", function () { aplicarCupon($("#f-cupon").value, false); });
    $("#f-cupon").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); aplicarCupon($("#f-cupon").value, false); } });
    $("#cupon-aplicado").addEventListener("click", function (e) {
      if (e.target.id === "quitar-cupon") { cupon = null; UI.CuponCarrito.quitar(); pintarCarrito(); }
    });
    document.addEventListener("cupon", function () {
      var c = UI.CuponCarrito.obtener();
      if (c && (!cupon || cupon.codigo !== c)) aplicarCupon(c, true);
    });
    $("#f-canje").addEventListener("change", pintarCarrito);
    $("#form-pedido").addEventListener("submit", enviarPedido);
    $("#form-pedido").addEventListener("input", function (e) { if (e.target.id !== "f-cupon") $("#error-pedido").textContent = ""; });
    document.addEventListener("carrito", function () { pintarCarrito(); pintarArma(false); });

    // Juego
    if (window.HankantiJuego) window.HankantiJuego.iniciar($("#juego-cuerpo"));

    UI.revelar();
    usuario = await UI.cabecera();
    if (usuario) {
      $("#f-nombre").value = usuario.nombre || "";
      $("#f-telefono").value = usuario.telefono || "";
    }
    try {
      productos = await D.productos();
      pintarProductos();
      pintarArma(true);
    } catch (e) {
      $("#lista-productos").innerHTML = '<p class="error">No se pudieron cargar los productos: ' + UI.esc(e.message) + "</p>";
    }
    await actualizarSellos();
    var guardado = UI.CuponCarrito.obtener();
    if (guardado) await aplicarCupon(guardado, true); else pintarCarrito();
    pintarPromos();
    pintarOpiniones();
  }

  iniciar();
})();
