/* Página «Seguir mi pedido»: busca por código + celular y muestra la línea de tiempo. */
(function () {
  "use strict";
  var UI = window.UI, D = window.HankantiDatos;
  var $ = UI.$;

  function pintar(p) {
    $("#resultado").innerHTML =
      '<article class="tarjeta">' +
      '<div class="pedido-cab"><h2>' + UI.esc(p.codigo) + "</h2>" + UI.estado(p.estado) + "</div>" +
      '<p class="mini">' + UI.esc(UI.fecha(p.creado)) + " · Entrega: " + UI.esc(p.entrega) + "</p>" +
      UI.lineaTiempo(p.estado, true) +
      '<ul class="resumen">' + p.items.map(function (it) {
        return "<li><span>" + it.cantidad + " × " + UI.esc(it.nombre) + (it.detalle ? '<small class="detalle">' + UI.esc(it.detalle) + "</small>" : "") +
          "</span><span>" + UI.soles(it.precio * it.cantidad) + "</span></li>";
      }).join("") +
      (p.descuento > 0 ? "<li><span>Descuentos</span><span>−" + UI.soles(p.descuento) + "</span></li>" : "") +
      '<li class="total"><span>Total</span><span>' + UI.soles(p.total) + "</span></li></ul>" +
      '<div class="acciones" style="margin-top:1rem">' +
      '<a class="btn whatsapp" target="_blank" rel="noopener" href="' + UI.esc(UI.whatsapp("Hola Hankanti, consulto por mi pedido " + p.codigo + ".")) + '">Consultar por WhatsApp</a>' +
      '<a class="btn claro-borde" href="index.html#productos">Seguir comprando</a></div>' +
      "</article>";
    if (p.estado === "entregado") UI.confeti();
  }

  async function buscar(ev) {
    if (ev) ev.preventDefault();
    var err = $("#s-error"), btn = $("#btn-seguir");
    err.textContent = "";
    var codigo = $("#s-codigo").value.trim(), tel = $("#s-telefono").value;
    if (!/^HK-?\d{1,6}$/i.test(codigo)) { err.textContent = "Escribe el código tal como lo recibiste, por ejemplo HK-0001."; return; }
    if (!D.telefonoValido(tel)) { err.textContent = "Escribe un celular válido de 9 dígitos que empiece con 9."; return; }
    var m = codigo.toUpperCase().match(/^HK-?(\d+)$/);
    codigo = "HK-" + m[1].padStart(4, "0");
    $("#s-codigo").value = codigo;
    UI.cargando(btn, true);
    try {
      await D.listo();
      pintar(await D.seguirPedido(codigo, tel));
    } catch (e) {
      $("#resultado").innerHTML = "";
      err.textContent = e.message;
    } finally { UI.cargando(btn, false); }
  }

  async function iniciar() {
    UI.menuMovil();
    $("#form-seguir").addEventListener("submit", buscar);
    $("#form-seguir").addEventListener("input", function () { $("#s-error").textContent = ""; });
    var params = new URLSearchParams(location.search);
    if (params.get("codigo")) $("#s-codigo").value = params.get("codigo").slice(0, 12);
    var u = await UI.cabecera();
    if (u && u.telefono) $("#s-telefono").value = u.telefono;
    if ($("#s-codigo").value && $("#s-telefono").value) buscar();
    else if ($("#s-codigo").value) $("#s-telefono").focus();
  }

  iniciar();
})();
