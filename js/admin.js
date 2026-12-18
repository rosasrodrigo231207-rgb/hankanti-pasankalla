/* Panel de administración: indicadores, pedidos y stock. */
(function () {
  "use strict";
  var UI = window.UI, D = window.HankantiDatos;
  var $ = UI.$;
  var pedidos = [], productos = [];
  var ACCION = { confirmado: "Confirmar", entregado: "Marcar entregado", cancelado: "Cancelar" };

  function pintarKpis() {
    var entregados = pedidos.filter(function (p) { return p.estado === "entregado"; });
    var ventas = entregados.reduce(function (s, p) { return s + Math.round(p.total * 100); }, 0) / 100;
    var bolsitas = 0;
    entregados.forEach(function (p) { p.items.forEach(function (it) { bolsitas += it.cantidad * (it.unidades || 1); }); });
    var pendientes = pedidos.filter(function (p) { return p.estado === "pendiente" || p.estado === "confirmado"; }).length;
    var ticket = entregados.length ? ventas / entregados.length : 0;
    var K = [
      ["Pedidos registrados", pedidos.length],
      ["Por atender", pendientes],
      ["Ventas entregadas", UI.soles(ventas)],
      ["Bolsitas vendidas", bolsitas + " de 740"],
      ["Ticket promedio", UI.soles(ticket)]
    ];
    $("#kpis").innerHTML = K.map(function (k) {
      return '<div class="kpi"><span>' + UI.esc(k[0]) + "</span><strong>" + UI.esc(k[1]) + "</strong></div>";
    }).join("");
  }

  function pintarBarras() {
    var cuenta = {};
    pedidos.filter(function (p) { return p.estado === "entregado"; }).forEach(function (p) {
      p.items.forEach(function (it) { cuenta[it.nombre] = (cuenta[it.nombre] || 0) + it.cantidad; });
    });
    var filas = Object.keys(cuenta).map(function (k) { return [k, cuenta[k]]; }).sort(function (a, b) { return b[1] - a[1]; });
    if (!filas.length) { $("#barras").innerHTML = '<p class="vacio">Aún no hay pedidos entregados.</p>'; return; }
    var max = filas[0][1];
    $("#barras").innerHTML = filas.map(function (f) {
      return '<div class="barra"><span class="barra-nom">' + UI.esc(f[0]) + '</span><span class="barra-pista"><span style="width:' +
        Math.max(4, Math.round(f[1] / max * 100)) + '%"></span></span><strong>' + f[1] + "</strong></div>";
    }).join("");
  }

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
        "<td><strong>" + UI.esc(p.codigo) + "</strong>" + (p.usuario_id ? '<br><span class="mini">Con cuenta</span>' : '<br><span class="mini">Invitado</span>') + "</td>" +
        "<td>" + UI.esc(UI.fecha(p.creado)) + "</td>" +
        "<td>" + UI.esc(p.cliente_nombre) + '<br><a class="enlace" target="_blank" rel="noopener" href="https://wa.me/51' + UI.esc(p.cliente_telefono) + '">' + UI.esc(p.cliente_telefono) + "</a></td>" +
        "<td>" + p.items.map(function (it) { return it.cantidad + " × " + UI.esc(it.nombre); }).join("<br>") +
        (p.nota ? '<br><span class="mini">Nota: ' + UI.esc(p.nota) + "</span>" : "") + "</td>" +
        "<td>" + UI.esc(p.entrega) + "</td>" +
        "<td>" + UI.soles(p.total) + (p.descuento > 0 ? '<br><span class="mini">Premio −' + UI.soles(p.descuento) + "</span>" : "") + "</td>" +
        "<td>" + UI.estado(p.estado) + "</td>" +
        '<td class="acciones-celda">' + (acciones || '<span class="mini">—</span>') + "</td>" +
        "</tr>";
    }).join("");
  }

  async function cargar() {
    pedidos = await D.todosPedidos();
    productos = await D.productos();
    pintarKpis(); pintarBarras(); pintarProductos(); pintarPedidos();
  }

  function csv() {
    var cab = ["codigo", "fecha", "cliente", "celular", "entrega", "detalle", "subtotal", "descuento", "total", "estado", "nota"];
    var q = function (v) { return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; };
    var filas = pedidos.map(function (p) {
      return [p.codigo, p.creado, p.cliente_nombre, p.cliente_telefono, p.entrega,
        p.items.map(function (it) { return it.cantidad + " x " + it.nombre; }).join("; "),
        p.subtotal.toFixed(2), p.descuento.toFixed(2), p.total.toFixed(2), p.estado, p.nota].map(q).join(",");
    });
    var blob = new Blob(["\ufeff" + cab.join(",") + "\n" + filas.join("\n")], { type: "text/csv;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "pedidos_hankanti.csv";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  async function iniciar() {
    UI.menuMovil();
    var u = await UI.cabecera();
    $("#cargando").hidden = true;
    if (!u || u.rol !== "admin") { $("#sin-permiso").hidden = false; return; }
    $("#panel").hidden = false;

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

    try { await cargar(); } catch (e) { UI.toast(e.message, "error"); }
  }

  iniciar();
})();
