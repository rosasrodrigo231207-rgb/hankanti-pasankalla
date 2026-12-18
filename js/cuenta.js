/* Página «Mi cuenta»: ingreso, registro, tarjeta de sellos, vales, pedidos con seguimiento y opiniones. */
(function () {
  "use strict";
  var UI = window.UI, D = window.HankantiDatos;
  var $ = UI.$;
  var pedidos = [];

  function pestana(cual) {
    var ing = cual === "ingresar";
    $("#tab-ingresar").setAttribute("aria-selected", ing ? "true" : "false");
    $("#tab-registro").setAttribute("aria-selected", ing ? "false" : "true");
    $("#form-ingresar").hidden = !ing;
    $("#form-registro").hidden = ing;
  }

  function pintarSellos(n) {
    var meta = D.SELLOS_PARA_PREMIO;
    var llenos = Math.min(n, meta);
    var html = "";
    for (var i = 1; i <= meta; i++) html += '<span class="sello' + (i <= llenos ? " lleno" : "") + '" style="animation-delay:' + (i * 0.12) + 's">' + i + "</span>";
    html += '<span class="sello premio' + (n >= meta ? " lleno" : "") + '">🎁</span>';
    $("#sellos").innerHTML = html;
    $("#sellos").setAttribute("aria-label", llenos + " de " + meta + " sellos");
    if (n >= meta) {
      $("#texto-sellos").innerHTML = "<strong>¡Tienes tu premio!</strong> En tu próximo pedido marca «Usar mi premio» y te descontamos una bolsita (S/&nbsp;2.00).";
      $("#btn-usar").hidden = false;
    } else {
      var faltan = meta - n;
      $("#texto-sellos").textContent = "Tienes " + n + " " + (n === 1 ? "sello" : "sellos") + ". Te " + (faltan === 1 ? "falta 1 pedido entregado" : "faltan " + faltan + " pedidos entregados") + " para tu bolsita gratis.";
      $("#btn-usar").hidden = true;
    }
  }

  async function pintarVales() {
    var usados = {};
    pedidos.forEach(function (p) { if (p.cupon && p.estado !== "cancelado") usados[p.cupon] = true; });
    var vales = [];
    if (!usados.BIENVENIDA) vales.push({ codigo: "BIENVENIDA", texto: "S/ 1.00 de descuento en tu primera compra (desde S/ 2.00)." });
    if (UI.leer("hk_v2_juego_ganado", false) && !usados.ADIVINA) vales.push({ codigo: "ADIVINA", texto: "Premio del juego: S/ 0.50 de descuento." });
    try {
      (await D.cuponesDestacados()).forEach(function (c) { if (!usados[c.codigo]) vales.push({ codigo: c.codigo, texto: c.descripcion + (c.vence ? " Hasta el " + UI.fechaCorta(c.vence) + "." : "") }); });
    } catch (e) { /* sin destacados */ }
    $("#mis-vales").innerHTML = vales.length ? vales.map(function (v) {
      return '<div class="vale"><span class="vale-monto">🏷️</span><div class="vale-info"><strong>' + UI.esc(v.codigo) + "</strong><span>" + UI.esc(v.texto) + "</span></div>" +
        '<button type="button" class="vale-codigo" data-usar="' + UI.esc(v.codigo) + '">Usar</button></div>';
    }).join("") : '<p class="mini">Ya usaste tus vales. <a href="index.html#juego">Juega a «Adivina el sabor»</a> para ganar otro.</p>';
  }

  function formOpinion(p) {
    var id = "op" + p.id, radios = "";
    for (var i = 5; i >= 1; i--) {
      radios += '<input type="radio" name="' + id + '" id="' + id + "-" + i + '" value="' + i + '"><label for="' + id + "-" + i + '" title="' + i + ' estrellas">★</label>';
    }
    return '<form class="form-opinion" data-pedido="' + p.id + '">' +
      "<strong>¿Qué te pareció?</strong>" +
      '<fieldset class="elegir-estrellas"><legend class="mini" style="position:absolute;left:-999px">Estrellas</legend>' + radios + "</fieldset>" +
      '<textarea rows="2" maxlength="300" placeholder="Cuéntanos (opcional)"></textarea>' +
      '<p class="error mini-error" role="alert"></p>' +
      '<button class="btn mini-btn">Enviar opinión</button></form>';
  }

  function pintarPedidos() {
    var cont = $("#mis-pedidos");
    if (!pedidos.length) {
      cont.innerHTML = '<p class="vacio">Aún no tienes pedidos. <a href="index.html#productos">Ver productos</a></p>';
      return;
    }
    cont.innerHTML = pedidos.map(function (p) {
      return '<article class="tarjeta pedido">' +
        '<div class="pedido-cab"><strong>' + UI.esc(p.codigo) + "</strong>" + UI.estado(p.estado) + "</div>" +
        '<p class="mini">' + UI.esc(UI.fecha(p.creado)) + " · " + UI.esc(p.entrega) + "</p>" +
        UI.lineaTiempo(p.estado) +
        "<ul>" + p.items.map(function (it) { return "<li>" + UI.esc(UI.textoItem(it)) + "</li>"; }).join("") + "</ul>" +
        '<p class="pedido-total">' +
        (p.descuento_premio > 0 ? '<span class="mini">Premio −' + UI.soles(p.descuento_premio) + "</span> " : "") +
        (p.descuento_cupon > 0 ? '<span class="mini">' + UI.esc(p.cupon) + " −" + UI.soles(p.descuento_cupon) + "</span> " : "") +
        "Total <strong>" + UI.soles(p.total) + "</strong></p>" +
        (p.estado === "pendiente" ? '<a class="enlace" target="_blank" rel="noopener" href="' + UI.esc(UI.whatsappPedido(p)) + '">Enviar por WhatsApp</a>' : "") +
        (p.estado === "entregado" ? (p.opinion ? '<p class="mini">Tu opinión: ' + UI.estrellas(p.opinion.estrellas) + "</p>" : formOpinion(p)) : "") +
        "</article>";
    }).join("");
  }

  async function cargarCuenta() {
    pedidos = await D.misPedidos();
    pintarPedidos();
    pintarSellos(await D.misSellos());
    await pintarVales();
  }

  async function mostrarCuenta(u) {
    $("#vista-acceso").hidden = true;
    $("#vista-cuenta").hidden = false;
    $("#saludo").textContent = "Hola, " + u.nombre;
    $("#datos-usuario").textContent = u.email + (u.telefono ? " · " + u.telefono : "") + (u.rol === "admin" ? " · Administrador" : "");
    try { await cargarCuenta(); }
    catch (e) { $("#mis-pedidos").innerHTML = '<p class="error">' + UI.esc(e.message) + "</p>"; }
  }

  function mostrarAcceso() {
    $("#vista-cuenta").hidden = true;
    $("#vista-acceso").hidden = false;
    if (location.hash === "#registro") pestana("registro");
  }

  async function ingresar(ev) {
    ev.preventDefault();
    var btn = $("#btn-ingresar"), err = $("#i-error");
    err.textContent = "";
    UI.cargando(btn, true);
    try {
      await D.ingresar($("#i-email").value, $("#i-pass").value);
      location.reload();
    } catch (e) { err.textContent = e.message; UI.cargando(btn, false); }
  }

  async function registrar(ev) {
    ev.preventDefault();
    var btn = $("#btn-registrar"), err = $("#r-error");
    err.className = "error"; err.textContent = "";
    UI.cargando(btn, true);
    try {
      var r = await D.registrar({
        nombre: $("#r-nombre").value, email: $("#r-email").value,
        telefono: $("#r-telefono").value, password: $("#r-pass").value
      });
      if (r.requiereConfirmacion) {
        err.className = "ok-msg";
        err.textContent = "Te enviamos un correo para confirmar tu cuenta. Después, ingresa con tu correo y contraseña.";
        UI.cargando(btn, false);
        return;
      }
      UI.guardar("hk_v2_bienvenida", true);
      location.reload();
    } catch (e) { err.className = "error"; err.textContent = e.message; UI.cargando(btn, false); }
  }

  async function enviarOpinion(form) {
    var err = form.querySelector(".error"), btn = form.querySelector("button");
    err.textContent = "";
    var marcada = form.querySelector("input[type=radio]:checked");
    if (!marcada) { err.textContent = "Elige de 1 a 5 estrellas."; return; }
    UI.cargando(btn, true);
    try {
      await D.opinar(form.getAttribute("data-pedido"), marcada.value, form.querySelector("textarea").value);
      UI.toast("¡Gracias por tu opinión!");
      await cargarCuenta();
    } catch (e) { err.textContent = e.message; UI.cargando(btn, false); }
  }

  async function iniciar() {
    UI.menuMovil();
    $("#tab-ingresar").addEventListener("click", function () { pestana("ingresar"); });
    $("#tab-registro").addEventListener("click", function () { pestana("registro"); });
    $("#form-ingresar").addEventListener("submit", ingresar);
    $("#form-registro").addEventListener("submit", registrar);
    $("#form-ingresar").addEventListener("input", function () { $("#i-error").textContent = ""; });
    $("#form-registro").addEventListener("input", function () { var e = $("#r-error"); e.className = "error"; e.textContent = ""; });
    $("#btn-salir").addEventListener("click", async function () {
      await D.salir();
      location.href = "index.html";
    });
    $("#mis-pedidos").addEventListener("submit", function (e) {
      var f = e.target.closest(".form-opinion");
      if (f) { e.preventDefault(); enviarOpinion(f); }
    });
    $("#mis-vales").addEventListener("click", function (e) {
      var b = e.target.closest("[data-usar]");
      if (!b) return;
      UI.CuponCarrito.poner(b.getAttribute("data-usar"));
      UI.toast("Cupón " + b.getAttribute("data-usar") + " listo en tu carrito.");
      setTimeout(function () { location.href = "index.html#productos"; }, 600);
    });
    var u = await UI.cabecera();
    $("#cargando").hidden = true;
    if (u) {
      await mostrarCuenta(u);
      if (UI.leer("hk_v2_bienvenida", false)) {
        UI.guardar("hk_v2_bienvenida", false);
        UI.confeti();
        UI.toast("¡Bienvenido! Tu cupón BIENVENIDA te espera en «Mis vales».");
      }
    } else mostrarAcceso();
  }

  iniciar();
})();
