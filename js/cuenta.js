/* Página "Mi cuenta": ingreso, registro, tarjeta de sellos y pedidos. */
(function () {
  "use strict";
  var UI = window.UI, D = window.HankantiDatos;
  var $ = UI.$;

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
    for (var i = 1; i <= meta; i++) html += '<span class="sello' + (i <= llenos ? " lleno" : "") + '">' + i + "</span>";
    html += '<span class="sello premio' + (n >= meta ? " lleno" : "") + '">🎁</span>';
    $("#sellos").innerHTML = html;
    $("#sellos").setAttribute("aria-label", llenos + " de " + meta + " sellos");
    if (n >= meta) {
      $("#texto-sellos").innerHTML = "<strong>¡Tienes tu premio!</strong> En tu próximo pedido marca «Usar mi premio» y te descontamos una bolsita (S/ 2.00).";
      $("#btn-usar").hidden = false;
    } else {
      var faltan = meta - n;
      $("#texto-sellos").textContent = "Tienes " + n + " " + (n === 1 ? "sello" : "sellos") + ". Te " + (faltan === 1 ? "falta 1 pedido entregado" : "faltan " + faltan + " pedidos entregados") + " para tu bolsita gratis.";
      $("#btn-usar").hidden = true;
    }
  }

  function pintarPedidos(lista) {
    var cont = $("#mis-pedidos");
    if (!lista.length) {
      cont.innerHTML = '<p class="vacio">Aún no tienes pedidos. <a href="index.html#productos">Ver productos</a></p>';
      return;
    }
    cont.innerHTML = lista.map(function (p) {
      return '<article class="tarjeta pedido">' +
        '<div class="pedido-cab"><strong>' + UI.esc(p.codigo) + "</strong>" + UI.estado(p.estado) + "</div>" +
        '<p class="mini">' + UI.esc(UI.fecha(p.creado)) + " · " + UI.esc(p.entrega) + "</p>" +
        "<ul>" + p.items.map(function (it) { return "<li>" + it.cantidad + " × " + UI.esc(it.nombre) + "</li>"; }).join("") + "</ul>" +
        '<p class="pedido-total">' + (p.descuento > 0 ? '<span class="mini">Premio −' + UI.soles(p.descuento) + "</span> " : "") +
        "Total <strong>" + UI.soles(p.total) + "</strong></p>" +
        (p.estado === "pendiente" ? '<a class="enlace" target="_blank" rel="noopener" href="' + UI.esc(UI.whatsappPedido(p)) + '">Enviar por WhatsApp</a>' : "") +
        "</article>";
    }).join("");
  }

  async function mostrarCuenta(u) {
    $("#vista-acceso").hidden = true;
    $("#vista-cuenta").hidden = false;
    $("#saludo").textContent = "Hola, " + u.nombre;
    $("#datos-usuario").textContent = u.email + (u.telefono ? " · " + u.telefono : "") + (u.rol === "admin" ? " · Administrador" : "");
    try {
      var lista = await D.misPedidos();
      pintarPedidos(lista);
      pintarSellos(await D.misSellos());
    } catch (e) {
      $("#mis-pedidos").innerHTML = '<p class="error">' + UI.esc(e.message) + "</p>";
    }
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
    err.textContent = "";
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
      location.reload();
    } catch (e) { err.className = "error"; err.textContent = e.message; UI.cargando(btn, false); }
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
    var u = await UI.cabecera();
    $("#cargando").hidden = true;
    if (u) await mostrarCuenta(u); else mostrarAcceso();
  }

  iniciar();
})();
