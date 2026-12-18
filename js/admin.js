/* Panel de administración: resumen, pedidos, stock, cupones y opiniones. */
(function () {
  "use strict";
  var UI = window.UI, D = window.HankantiDatos;
  var $ = UI.$;
  var pedidos = [], productos = [], cupones = [], opiniones = [];
  var editando = null;
  var ACCION = { confirmado: "Confirmar", entregado: "Marcar entregado", cancelado: "Cancelar" };

  function suma(lista, f) { return lista.reduce(function (s, x) { return s + Math.round(f(x) * 100); }, 0) / 100; }

  // ---------- Resumen ----------
  function pintarResumen() {
    var entregados = pedidos.filter(function (p) { return p.estado === "entregado"; });
    var ventas = suma(entregados, function (p) { return p.total; });
    var descuentos = suma(entregados, function (p) { return p.descuento; });
    var bolsitas = 0;
    entregados.forEach(function (p) { p.items.forEach(function (it) { bolsitas += it.cantidad * (it.unidades || 1); }); });
    var pendientes = pedidos.filter(function (p) { return p.estado === "pendiente" || p.estado === "confirmado"; }).length;
    var prom = opiniones.length ? opiniones.reduce(function (s, o) { return s + Number(o.estrellas); }, 0) / opiniones.length : 0;
    var K = [
      ["Pedidos registrados", pedidos.length],
      ["Por atender", pendientes],
      ["Ventas entregadas", UI.soles(ventas)],
      ["Bolsitas vendidas", bolsitas + " de 740"],
      ["Descuentos dados", UI.soles(descuentos)],
      ["Opinión promedio", opiniones.length ? prom.toFixed(1) + " ★" : "—"]
    ];
    $("#kpis").innerHTML = K.map(function (k) {
      return '<div class="kpi"><span>' + UI.esc(k[0]) + "</span><strong>" + UI.esc(k[1]) + "</strong></div>";
    }).join("");
    $("#n-pendientes").textContent = pendientes ? "(" + pendientes + ")" : "";

    var cuenta = {};
    entregados.forEach(function (p) {
      p.items.forEach(function (it) { cuenta[it.nombre] = (cuenta[it.nombre] || 0) + it.cantidad; });
    });
    barras("#barras", cuenta, "Aún no hay pedidos entregados.");
    var cc = {};
    pedidos.forEach(function (p) { if (p.cupon && p.estado !== "cancelado") cc[p.cupon] = (cc[p.cupon] || 0) + 1; });
    barras("#barras-cupones", cc, "Aún no se usaron cupones.");
  }

  function barras(sel, cuenta, vacio) {
    var filas = Object.keys(cuenta).map(function (k) { return [k, cuenta[k]]; }).sort(function (a, b) { return b[1] - a[1]; });
    if (!filas.length) { $(sel).innerHTML = '<p class="vacio">' + vacio + "</p>"; return; }
    var max = filas[0][1];
    $(sel).innerHTML = filas.map(function (f) {
      return '<div class="barra"><span class="barra-nom">' + UI.esc(f[0]) + '</span><span class="barra-pista"><span style="width:' +
        Math.max(4, Math.round(f[1] / max * 100)) + '%"></span></span><strong>' + f[1] + "</strong></div>";
    }).join("");
  }

  // ---------- Pedidos ----------
  function pintarPedidos() {
    var f = $("#filtro").value;
    var lista = pedidos.filter(function (p) { return !f || p.estado === f; });
    var tb = $("#tabla-pedidos tbody");
    if (!lista.length) { tb.innerHTML = '<tr><td colspan="8" class="vacio">No hay pedidos' + (f ? " con ese estado" : "") + ".</td></tr>"; return; }
    tb.innerHTML = lista.map(function (p) {
      var acciones = (D.TRANSICIONES[p.estado] || []).map(function (e) {
        return '<button class="btn mini-btn' + (e === "cancelado" ? " peligro" : "") + '" data-id="' + p.id + '" data-estado="' + e + '">' + ACCION[e] + "</button>";
      }).join(" ");
      return "<tr>" +
        "<td><strong>" + UI.esc(p.codigo) + "</strong><br><span class=\"mini\">" + (p.usuario_id ? "Con cuenta" : "Invitado") + "</span></td>" +
        "<td>" + UI.esc(UI.fecha(p.creado)) + "</td>" +
        "<td>" + UI.esc(p.cliente_nombre) + '<br><a class="enlace" target="_blank" rel="noopener" href="https://wa.me/51' + UI.esc(p.cliente_telefono) + '">' + UI.esc(p.cliente_telefono) + "</a></td>" +
        "<td>" + p.items.map(function (it) {
          return it.cantidad + " × " + UI.esc(it.nombre) + (it.detalle ? '<span class="detalle">' + UI.esc(it.detalle) + "</span>" : "");
        }).join("<br>") +
        (p.nota ? '<br><span class="mini">Nota: ' + UI.esc(p.nota) + "</span>" : "") + "</td>" +
        "<td>" + UI.esc(p.entrega) + "</td>" +
        "<td>" + UI.soles(p.total) +
        (p.descuento_premio > 0 ? '<br><span class="mini">Premio −' + UI.soles(p.descuento_premio) + "</span>" : "") +
        (p.descuento_cupon > 0 ? '<br><span class="mini">' + UI.esc(p.cupon) + " −" + UI.soles(p.descuento_cupon) + "</span>" : "") + "</td>" +
        "<td>" + UI.estado(p.estado) + "</td>" +
        '<td class="acciones-celda">' + (acciones || '<span class="mini">—</span>') + "</td>" +
        "</tr>";
    }).join("");
  }

  // ---------- Productos ----------
  function pintarProductos() {
    $("#tabla-productos tbody").innerHTML = productos.map(function (p) {
      return "<tr data-id=\"" + UI.esc(p.id) + "\">" +
        "<td>" + UI.esc(p.nombre) + "</td>" +
        '<td><input type="number" class="in-precio" min="0" step="0.10" value="' + Number(p.precio).toFixed(2) + '" aria-label="Precio de ' + UI.esc(p.nombre) + '"></td>' +
        '<td><input type="number" class="in-stock" min="0" step="1" value="' + Number(p.stock) + '" aria-label="Stock de ' + UI.esc(p.nombre) + '"></td>' +
        '<td><input type="checkbox" class="in-activo"' + (p.activo ? " checked" : "") + ' aria-label="Visible en la tienda"></td>' +
        '<td><button class="btn mini-btn" data-guardar="' + UI.esc(p.id) + '">Guardar</button></td>' +
        "</tr>";
    }).join("");
  }

  // ---------- Cupones ----------
  function usos(codigo) { return pedidos.filter(function (p) { return p.cupon === codigo && p.estado !== "cancelado"; }).length; }

  function pintarCupones() {
    var tb = $("#tabla-cupones tbody");
    if (!cupones.length) { tb.innerHTML = '<tr><td colspan="9" class="vacio">No hay cupones.</td></tr>'; return; }
    var hoy = D.hoyLima();
    tb.innerHTML = cupones.map(function (c) {
      var vencido = c.vence && c.vence < hoy;
      return '<tr class="' + (!c.activo || vencido ? "oculta" : "") + '">' +
        "<td><strong>" + UI.esc(c.codigo) + "</strong></td>" +
        "<td>" + UI.esc(c.descripcion) + "</td>" +
        "<td>" + (c.tipo === "porcentaje" ? Number(c.valor) + " %" : UI.soles(c.valor)) + "</td>" +
        "<td>" + (c.minimo > 0 ? UI.soles(c.minimo) : "—") + "</td>" +
        "<td>" + (c.vence ? UI.esc(UI.fechaCorta(c.vence)) + (vencido ? ' <span class="estado e-cancelado">Vencido</span>' : "") : "—") + "</td>" +
        "<td>" + usos(c.codigo) + (c.max_usos ? " / " + c.max_usos : "") + "</td>" +
        "<td>" + (c.destacado ? "Sí" : "No") + "</td>" +
        "<td>" + (c.activo ? "Sí" : "No") + "</td>" +
        '<td><button class="btn mini-btn" data-editar="' + UI.esc(c.codigo) + '">Editar</button></td></tr>';
    }).join("");
  }

  function limpiarFormCupon() {
    editando = null;
    $("#form-cupon").reset();
    $("#c-codigo").disabled = false;
    $("#c-activo").checked = true; $("#c-unavez").checked = true; $("#c-minimo").value = "0";
    $("#titulo-form-cupon").textContent = "Nuevo cupón";
    $("#btn-guardar-cupon").textContent = "Crear cupón";
    $("#btn-cancelar-cupon").hidden = true;
    $("#c-error").textContent = "";
  }

  function editarCupon(codigo) {
    var c = cupones.find(function (x) { return x.codigo === codigo; });
    if (!c) return;
    editando = codigo;
    $("#c-codigo").value = c.codigo; $("#c-codigo").disabled = true;
    $("#c-descripcion").value = c.descripcion;
    $("#c-tipo").value = c.tipo;
    $("#c-valor").value = c.valor;
    $("#c-minimo").value = c.minimo;
    $("#c-vence").value = c.vence || "";
    $("#c-max").value = c.max_usos || "";
    $("#c-unavez").checked = c.una_vez_por_celular;
    $("#c-destacado").checked = c.destacado;
    $("#c-activo").checked = c.activo;
    $("#titulo-form-cupon").textContent = "Editar cupón " + c.codigo;
    $("#btn-guardar-cupon").textContent = "Guardar cambios";
    $("#btn-cancelar-cupon").hidden = false;
    $("#c-error").textContent = "";
    $("#form-cupon").scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function guardarCupon(ev) {
    ev.preventDefault();
    var btn = $("#btn-guardar-cupon"), err = $("#c-error");
    err.textContent = "";
    UI.cargando(btn, true);
    try {
      await D.guardarCupon({
        codigo: $("#c-codigo").value, descripcion: $("#c-descripcion").value, tipo: $("#c-tipo").value,
        valor: $("#c-valor").value, minimo: $("#c-minimo").value, vence: $("#c-vence").value, max_usos: $("#c-max").value,
        una_vez_por_celular: $("#c-unavez").checked, destacado: $("#c-destacado").checked, activo: $("#c-activo").checked
      }, !editando);
      UI.toast(editando ? "Cupón actualizado." : "Cupón creado.");
      UI.cargando(btn, false);
      limpiarFormCupon();
      await cargar();
    } catch (e) { err.textContent = e.message; UI.cargando(btn, false); }
  }

  // ---------- Opiniones ----------
  function pintarOpiniones() {
    var tb = $("#tabla-opiniones tbody");
    if (!opiniones.length) { tb.innerHTML = '<tr><td colspan="7" class="vacio">Aún no hay opiniones.</td></tr>'; return; }
    tb.innerHTML = opiniones.map(function (o) {
      return '<tr class="' + (o.visible ? "" : "oculta") + '">' +
        "<td>" + UI.esc(UI.fecha(o.creado)) + "</td>" +
        "<td>" + UI.esc(o.codigo || "") + "</td>" +
        "<td>" + UI.esc(o.nombre) + "</td>" +
        "<td>" + UI.estrellas(o.estrellas) + "</td>" +
        "<td>" + UI.esc(o.comentario || "—") + "</td>" +
        "<td>" + (o.visible ? "Visible" : "Oculta") + "</td>" +
        '<td><button class="btn mini-btn" data-opinion="' + o.id + '" data-visible="' + (o.visible ? "0" : "1") + '">' + (o.visible ? "Ocultar" : "Mostrar") + "</button></td></tr>";
    }).join("");
  }

  async function cargar() {
    var r = await Promise.all([D.todosPedidos(), D.productos(), D.cupones(), D.todasOpiniones()]);
    pedidos = r[0]; productos = r[1]; cupones = r[2]; opiniones = r[3];
    pintarResumen(); pintarPedidos(); pintarProductos(); pintarCupones(); pintarOpiniones();
  }

  function csv() {
    var cab = ["codigo", "fecha", "cliente", "celular", "entrega", "detalle", "subtotal", "premio", "cupon", "descuento_cupon", "total", "estado", "nota"];
    var q = function (v) { return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; };
    var filas = pedidos.map(function (p) {
      return [p.codigo, p.creado, p.cliente_nombre, p.cliente_telefono, p.entrega,
        p.items.map(function (it) { return UI.textoItem(it); }).join("; "),
        p.subtotal.toFixed(2), p.descuento_premio.toFixed(2), p.cupon || "", p.descuento_cupon.toFixed(2), p.total.toFixed(2), p.estado, p.nota].map(q).join(",");
    });
    var blob = new Blob(["\ufeff" + cab.join(",") + "\n" + filas.join("\n")], { type: "text/csv;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "pedidos_hankanti.csv";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  function pestana(nombre) {
    UI.$$(".pestanas-panel [data-tab]").forEach(function (b) { b.setAttribute("aria-selected", b.getAttribute("data-tab") === nombre ? "true" : "false"); });
    UI.$$("[data-panel]").forEach(function (p) { p.hidden = p.getAttribute("data-panel") !== nombre; });
  }

  async function iniciar() {
    UI.menuMovil();
    var u = await UI.cabecera();
    $("#cargando").hidden = true;
    if (!u || u.rol !== "admin") { $("#sin-permiso").hidden = false; return; }
    $("#panel").hidden = false;

    $(".pestanas-panel").addEventListener("click", function (e) {
      var b = e.target.closest("[data-tab]");
      if (b) pestana(b.getAttribute("data-tab"));
    });
    $("#filtro").addEventListener("change", pintarPedidos);
    $("#btn-actualizar").addEventListener("click", async function () {
      try { await cargar(); UI.toast("Datos actualizados."); } catch (e) { UI.toast(e.message, "error"); }
    });
    $("#btn-csv").addEventListener("click", csv);

    $("#tabla-pedidos").addEventListener("click", async function (e) {
      var b = e.target.closest("button[data-estado]");
      if (!b) return;
      var estado = b.getAttribute("data-estado");
      if (estado === "cancelado" && !window.confirm("¿Cancelar este pedido? El stock vuelve al inventario.")) return;
      UI.cargando(b, true);
      try {
        await D.cambiarEstado(Number(b.getAttribute("data-id")), estado);
        await cargar();
        UI.toast("Pedido actualizado a «" + UI.nombreEstado(estado) + "».");
      } catch (err) { UI.toast(err.message, "error"); UI.cargando(b, false); }
    });

    $("#tabla-productos").addEventListener("click", async function (e) {
      var b = e.target.closest("button[data-guardar]");
      if (!b) return;
      var fila = b.closest("tr");
      UI.cargando(b, true);
      try {
        await D.actualizarProducto(b.getAttribute("data-guardar"), {
          precio: fila.querySelector(".in-precio").value,
          stock: fila.querySelector(".in-stock").value,
          activo: fila.querySelector(".in-activo").checked
        });
        await cargar();
        UI.toast("Producto guardado.");
      } catch (err) { UI.toast(err.message, "error"); UI.cargando(b, false); }
    });

    $("#form-cupon").addEventListener("submit", guardarCupon);
    $("#form-cupon").addEventListener("input", function () { $("#c-error").textContent = ""; });
    $("#btn-cancelar-cupon").addEventListener("click", limpiarFormCupon);
    $("#tabla-cupones").addEventListener("click", function (e) {
      var b = e.target.closest("[data-editar]");
      if (b) editarCupon(b.getAttribute("data-editar"));
    });

    $("#tabla-opiniones").addEventListener("click", async function (e) {
      var b = e.target.closest("[data-opinion]");
      if (!b) return;
      UI.cargando(b, true);
      try {
        await D.visibilidadOpinion(b.getAttribute("data-opinion"), b.getAttribute("data-visible") === "1");
        await cargar();
        UI.toast("Opinión actualizada.");
      } catch (err) { UI.toast(err.message, "error"); UI.cargando(b, false); }
    });

    try { await cargar(); } catch (e) { UI.toast(e.message, "error"); }
  }

  iniciar();
})();
