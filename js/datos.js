/*
 * Capa de datos de Hankanti (versión 2).
 * Un mismo conjunto de funciones trabaja de dos formas:
 *  - Modo "supabase": cuentas reales y pedidos en la base de datos.
 *  - Modo "local": todo se guarda en el navegador (sirve para probar
 *    y para la exposición sin configurar nada).
 * Todas las funciones son asíncronas y lanzan Error con un mensaje
 * listo para mostrar al usuario.
 */
(function () {
  "use strict";

  var CFG = window.HANKANTI_CONFIG || {};
  var SELLOS_PARA_PREMIO = 5;
  var DESCUENTO_PREMIO = 2.0;
  var ESTADOS = ["pendiente", "confirmado", "entregado", "cancelado"];
  var TRANSICIONES = {
    pendiente: ["confirmado", "cancelado"],
    confirmado: ["entregado", "cancelado"],
    entregado: [],
    cancelado: []
  };

  // ---------- utilidades comunes ----------
  function centavos(n) { return Math.round(Number(n) * 100); }
  function aSoles(c) { return Math.round(c) / 100; }
  function limpiarTelefono(t) { return String(t || "").replace(/[\s-]/g, ""); }
  function telefonoValido(t) { return /^9\d{8}$/.test(limpiarTelefono(t)); }
  function emailValido(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || "")); }
  function normCodigo(c) { return String(c || "").trim().toUpperCase(); }
  function hoyLima() {
    try { return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(new Date()); }
    catch (e) { return new Date().toISOString().slice(0, 10); }
  }
  function solesTxt(n) { return "S/ " + Number(n).toFixed(2); }

  function validarDatosPedido(d) {
    if (!d || !Array.isArray(d.items) || d.items.length === 0) return "El carrito está vacío.";
    for (var i = 0; i < d.items.length; i++) {
      var c = Number(d.items[i].cantidad);
      if (!Number.isInteger(c) || c < 1 || c > 50) return "Cada producto debe tener entre 1 y 50 unidades.";
      if (String(d.items[i].detalle || "").length > 120) return "El detalle de un pack es demasiado largo.";
    }
    if (!String(d.nombre || "").trim()) return "Escribe tu nombre.";
    if (!telefonoValido(d.telefono)) return "Escribe un celular válido de 9 dígitos que empiece con 9.";
    if (!String(d.entrega || "").trim()) return "Elige un punto de entrega.";
    if (String(d.nota || "").length > 300) return "La nota puede tener como máximo 300 caracteres.";
    return "";
  }

  function validarRegistro(d) {
    if (!String(d.nombre || "").trim()) return "Escribe tu nombre.";
    if (!emailValido(d.email)) return "Escribe un correo válido.";
    if (!telefonoValido(d.telefono)) return "Escribe un celular válido de 9 dígitos que empiece con 9.";
    if (String(d.password || "").length < 6) return "La contraseña debe tener al menos 6 caracteres.";
    return "";
  }

  function vacio(v) { return v === null || v === undefined || String(v).trim() === ""; }

  function validarCuponAdmin(c) {
    var cod = normCodigo(c.codigo);
    if (!/^[A-Z0-9-]{3,20}$/.test(cod)) return "El código debe tener de 3 a 20 letras, números o guiones, sin espacios.";
    if (!String(c.descripcion || "").trim()) return "Escribe una descripción para el cupón.";
    if (c.tipo !== "monto" && c.tipo !== "porcentaje") return "Elige el tipo de descuento.";
    var v = vacio(c.valor) ? NaN : Number(c.valor);
    if (!(v > 0)) return "El valor del descuento debe ser mayor que 0.";
    if (c.tipo === "porcentaje" && v > 100) return "El porcentaje no puede pasar de 100.";
    if (!vacio(c.minimo) && !(Number(c.minimo) >= 0)) return "La compra mínima no es válida.";
    if (!vacio(c.max_usos) && !(Number.isInteger(Number(c.max_usos)) && Number(c.max_usos) > 0)) return "Los usos máximos deben ser un número entero mayor que 0.";
    if (!vacio(c.vence) && !/^\d{4}-\d{2}-\d{2}$/.test(c.vence)) return "La fecha de vencimiento no es válida.";
    return "";
  }

  function limpiarCupon(c) {
    return {
      codigo: normCodigo(c.codigo), descripcion: String(c.descripcion).trim(), tipo: c.tipo,
      valor: aSoles(centavos(c.valor)), minimo: vacio(c.minimo) ? 0 : aSoles(centavos(c.minimo)),
      vence: vacio(c.vence) ? null : c.vence,
      max_usos: vacio(c.max_usos) ? null : Number(c.max_usos),
      una_vez_por_celular: !!c.una_vez_por_celular, destacado: !!c.destacado, activo: !!c.activo
    };
  }

  // Descuento de un cupón (en céntimos) sobre la base; lanza error si no aplica.
  function revisarCupon(c, codigo, subtotalC, baseC, telefono, pedidos) {
    if (!c || !c.activo) throw new Error("El cupón " + codigo + " no existe o ya no está activo.");
    if (c.vence && c.vence < hoyLima()) throw new Error("El cupón " + codigo + " ya venció.");
    if (subtotalC < centavos(c.minimo || 0)) throw new Error("El cupón " + codigo + " es para compras desde " + solesTxt(c.minimo) + ".");
    var usados = pedidos.filter(function (p) { return p.cupon === c.codigo && p.estado !== "cancelado"; });
    if (c.max_usos && usados.length >= c.max_usos) throw new Error("El cupón " + codigo + " ya se agotó.");
    if (c.una_vez_por_celular && telefono && usados.some(function (p) { return p.cliente_telefono === telefono; })) {
      throw new Error("Ya usaste el cupón " + codigo + " con este celular.");
    }
    var base = Math.max(0, baseC);
    if (c.tipo === "monto") return Math.min(centavos(c.valor), base);
    return Math.min(Math.round(base * Number(c.valor) / 100), base);
  }

  function calcularSellos(pedidos) {
    var entregados = 0, canjes = 0;
    pedidos.forEach(function (p) {
      if (p.estado === "entregado") entregados++;
      if (p.canje && p.estado !== "cancelado") canjes++;
    });
    return Math.max(0, entregados - SELLOS_PARA_PREMIO * canjes);
  }

  function codigoPedido(id) { return "HK-" + String(id).padStart(4, "0"); }

  // ---------- almacenamiento local seguro ----------
  var memoria = {};
  var LS = {
    leer: function (k, def) {
      try {
        var v = window.localStorage.getItem(k);
        return v === null ? def : JSON.parse(v);
      } catch (e) {
        return k in memoria ? memoria[k] : def;
      }
    },
    escribir: function (k, v) {
      try { window.localStorage.setItem(k, JSON.stringify(v)); }
      catch (e) { memoria[k] = v; }
    },
    borrar: function (k) {
      try { window.localStorage.removeItem(k); } catch (e) { delete memoria[k]; }
    }
  };

  async function hash(texto) {
    var t = "hankanti:" + texto;
    try {
      if (window.crypto && window.crypto.subtle && window.TextEncoder) {
        var buf = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
        return "s:" + Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, "0"); }).join("");
      }
    } catch (e) { /* se usa el respaldo */ }
    var h = 5381;
    for (var i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) >>> 0;
    return "d:" + h.toString(16);
  }

  function nuevoId() {
    return "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function copia(o) { return JSON.parse(JSON.stringify(o)); }

  // =====================================================================
  //  MODO LOCAL
  // =====================================================================
  var K = {
    usuarios: "hk_v1_usuarios", sesion: "hk_v1_sesion", productos: "hk_v1_productos",
    pedidos: "hk_v1_pedidos", seq: "hk_v1_seq", cupones: "hk_v2_cupones", opiniones: "hk_v2_opiniones", seqOp: "hk_v2_seq_op"
  };

  async function exigirAdmin(msg) {
    var u = await Local.usuarioActual();
    if (!u || u.rol !== "admin") throw new Error(msg || "Solo un administrador puede hacer esto.");
    return u;
  }

  var Local = {
    modo: "local",

    init: async function () {
      if (!LS.leer(K.productos, null)) LS.escribir(K.productos, copia(window.HANKANTI_CATALOGO || []));
      if (!LS.leer(K.cupones, null)) LS.escribir(K.cupones, copia(window.HANKANTI_CUPONES || []));
      var usuarios = LS.leer(K.usuarios, []);
      var adm = CFG.adminLocal || {};
      if (adm.email && !usuarios.some(function (u) { return u.email === adm.email.toLowerCase(); })) {
        usuarios.push({
          id: "admin", email: adm.email.toLowerCase(), nombre: "Administrador Hankanti",
          telefono: "900000000", rol: "admin", hash: await hash(adm.password || ""), creado: new Date().toISOString()
        });
        LS.escribir(K.usuarios, usuarios);
      }
    },

    usuarioActual: async function () {
      var id = LS.leer(K.sesion, null);
      if (!id) return null;
      var u = LS.leer(K.usuarios, []).find(function (x) { return x.id === id; });
      if (!u) { LS.borrar(K.sesion); return null; }
      return { id: u.id, email: u.email, nombre: u.nombre, telefono: u.telefono, rol: u.rol };
    },

    registrar: async function (d) {
      var err = validarRegistro(d);
      if (err) throw new Error(err);
      var usuarios = LS.leer(K.usuarios, []);
      var email = d.email.trim().toLowerCase();
      if (usuarios.some(function (u) { return u.email === email; })) throw new Error("Ese correo ya tiene una cuenta.");
      var u = {
        id: nuevoId(), email: email, nombre: d.nombre.trim(), telefono: limpiarTelefono(d.telefono),
        rol: "cliente", hash: await hash(d.password), creado: new Date().toISOString()
      };
      usuarios.push(u);
      LS.escribir(K.usuarios, usuarios);
      LS.escribir(K.sesion, u.id);
      return { usuario: await Local.usuarioActual(), requiereConfirmacion: false };
    },

    ingresar: async function (email, password) {
      var e = String(email || "").trim().toLowerCase();
      var h = await hash(password || "");
      var u = LS.leer(K.usuarios, []).find(function (x) { return x.email === e && x.hash === h; });
      if (!u) throw new Error("Correo o contraseña incorrectos.");
      LS.escribir(K.sesion, u.id);
      return Local.usuarioActual();
    },

    salir: async function () { LS.borrar(K.sesion); },

    productos: async function () {
      return LS.leer(K.productos, []).slice().sort(function (a, b) { return (a.orden || 0) - (b.orden || 0); });
    },

    actualizarProducto: async function (id, cambios) {
      await exigirAdmin("Solo un administrador puede cambiar productos.");
      var lista = LS.leer(K.productos, []);
      var p = lista.find(function (x) { return x.id === id; });
      if (!p) throw new Error("Producto no encontrado.");
      if ("stock" in cambios) {
        var s = vacio(cambios.stock) ? NaN : Number(cambios.stock);
        if (!Number.isInteger(s) || s < 0) throw new Error("El stock debe ser un número entero de 0 o más.");
        p.stock = s;
      }
      if ("precio" in cambios) {
        var pr = vacio(cambios.precio) ? NaN : Number(cambios.precio);
        if (!(pr >= 0)) throw new Error("El precio no es válido.");
        p.precio = aSoles(centavos(pr));
      }
      if ("activo" in cambios) p.activo = !!cambios.activo;
      LS.escribir(K.productos, lista);
      return p;
    },

    validarCupon: async function (codigo, subtotal, telefono) {
      var cod = normCodigo(codigo);
      if (!cod) throw new Error("Escribe un código de cupón.");
      var c = LS.leer(K.cupones, []).find(function (x) { return x.codigo === cod; });
      var tel = telefonoValido(telefono) ? limpiarTelefono(telefono) : "";
      revisarCupon(c, cod, centavos(subtotal), centavos(subtotal), tel, LS.leer(K.pedidos, []));
      return { codigo: c.codigo, descripcion: c.descripcion, tipo: c.tipo, valor: Number(c.valor), minimo: Number(c.minimo || 0), vence: c.vence };
    },

    cuponesDestacados: async function () {
      var hoy = hoyLima();
      return LS.leer(K.cupones, []).filter(function (c) { return c.activo && c.destacado && (!c.vence || c.vence >= hoy); });
    },

    crearPedido: async function (d) {
      var err = validarDatosPedido(d);
      if (err) throw new Error(err);
      var u = await Local.usuarioActual();
      var tel = limpiarTelefono(d.telefono);
      var productos = LS.leer(K.productos, []);
      var porProducto = {}, lineas = {}, orden = [];
      d.items.forEach(function (it) {
        var cant = Number(it.cantidad), det = String(it.detalle || "").trim();
        porProducto[it.id] = (porProducto[it.id] || 0) + cant;
        var k = it.id + "|" + det;
        if (!lineas[k]) { lineas[k] = { id: it.id, detalle: det, cantidad: 0 }; orden.push(k); }
        lineas[k].cantidad += cant;
      });
      var subtotal = 0;
      Object.keys(porProducto).forEach(function (id) {
        var p = productos.find(function (x) { return x.id === id; });
        if (porProducto[id] > 50) throw new Error("Cada producto debe tener entre 1 y 50 unidades.");
        if (!p || !p.activo) throw new Error("Un producto del carrito ya no está disponible.");
        if (p.stock < porProducto[id]) throw new Error("No hay stock suficiente de " + p.nombre + " (quedan " + p.stock + ").");
        subtotal += centavos(p.precio) * porProducto[id];
      });
      var pedidos = LS.leer(K.pedidos, []);
      var premio = 0, canje = false;
      if (d.canje) {
        if (!u) throw new Error("Ingresa a tu cuenta para usar tu premio.");
        var sellos = calcularSellos(pedidos.filter(function (p) { return p.usuario_id === u.id; }));
        if (sellos < SELLOS_PARA_PREMIO) throw new Error("Aún no tienes 5 sellos para el premio.");
        premio = Math.min(centavos(DESCUENTO_PREMIO), subtotal);
        canje = true;
      }
      var cupon = normCodigo(d.cupon), dcup = 0;
      if (cupon) {
        var c = LS.leer(K.cupones, []).find(function (x) { return x.codigo === cupon; });
        dcup = revisarCupon(c, cupon, subtotal, subtotal - premio, tel, pedidos);
        if (dcup === 0) cupon = ""; // no se gasta un cupón que no descuenta nada
      }
      var items = orden.map(function (k) {
        var l = lineas[k], p = productos.find(function (x) { return x.id === l.id; });
        return { producto_id: p.id, nombre: p.nombre, precio: p.precio, cantidad: l.cantidad, unidades: p.unidades || 1, detalle: l.detalle };
      });
      Object.keys(porProducto).forEach(function (id) {
        productos.find(function (x) { return x.id === id; }).stock -= porProducto[id];
      });
      var seq = LS.leer(K.seq, 0) + 1;
      var pedido = {
        id: seq, codigo: codigoPedido(seq), usuario_id: u ? u.id : null,
        cliente_nombre: d.nombre.trim(), cliente_telefono: tel,
        entrega: d.entrega, nota: String(d.nota || "").trim(),
        subtotal: aSoles(subtotal), descuento_premio: aSoles(premio), cupon: cupon || null, descuento_cupon: aSoles(dcup),
        descuento: aSoles(premio + dcup), total: aSoles(subtotal - premio - dcup),
        canje: canje, estado: "pendiente", creado: new Date().toISOString(), items: items
      };
      pedidos.push(pedido);
      LS.escribir(K.productos, productos);
      LS.escribir(K.pedidos, pedidos);
      LS.escribir(K.seq, seq);
      return pedido;
    },

    misPedidos: async function () {
      var u = await Local.usuarioActual();
      if (!u) return [];
      var ops = LS.leer(K.opiniones, []);
      return LS.leer(K.pedidos, []).filter(function (p) { return p.usuario_id === u.id; })
        .map(function (p) {
          var o = ops.find(function (x) { return x.pedido_id === p.id; });
          p.opinion = o ? { id: o.id, estrellas: o.estrellas } : null;
          return p;
        })
        .sort(function (a, b) { return b.id - a.id; });
    },

    todosPedidos: async function () {
      await exigirAdmin("Solo un administrador puede ver todos los pedidos.");
      return LS.leer(K.pedidos, []).slice().sort(function (a, b) { return b.id - a.id; });
    },

    cambiarEstado: async function (id, estado) {
      await exigirAdmin("Solo un administrador puede cambiar pedidos.");
      if (ESTADOS.indexOf(estado) < 0) throw new Error("Estado no válido.");
      var pedidos = LS.leer(K.pedidos, []);
      var p = pedidos.find(function (x) { return x.id === Number(id); });
      if (!p) throw new Error("Pedido no encontrado.");
      if (TRANSICIONES[p.estado].indexOf(estado) < 0) throw new Error("No se puede pasar de " + p.estado + " a " + estado + ".");
      if (estado === "cancelado") {
        var productos = LS.leer(K.productos, []);
        p.items.forEach(function (it) {
          var pr = productos.find(function (x) { return x.id === it.producto_id; });
          if (pr) pr.stock += it.cantidad;
        });
        LS.escribir(K.productos, productos);
      }
      p.estado = estado;
      LS.escribir(K.pedidos, pedidos);
      return p;
    },

    misSellos: async function () {
      return calcularSellos(await Local.misPedidos());
    },

    seguirPedido: async function (codigo, telefono) {
      var cod = normCodigo(codigo), tel = limpiarTelefono(telefono);
      var p = LS.leer(K.pedidos, []).find(function (x) { return x.codigo === cod && x.cliente_telefono === tel; });
      if (!p) throw new Error("No encontramos un pedido con ese código y ese celular.");
      return {
        codigo: p.codigo, estado: p.estado, creado: p.creado, entrega: p.entrega, total: p.total, descuento: p.descuento,
        items: p.items.map(function (it) { return { nombre: it.nombre, cantidad: it.cantidad, detalle: it.detalle, precio: it.precio }; })
      };
    },

    opinionesPublicas: async function () {
      return LS.leer(K.opiniones, []).filter(function (o) { return o.visible; })
        .sort(function (a, b) { return b.id - a.id; }).slice(0, 12)
        .map(function (o) { return { id: o.id, nombre: o.nombre, estrellas: o.estrellas, comentario: o.comentario, creado: o.creado }; });
    },

    opinar: async function (pedidoId, estrellas, comentario) {
      var u = await Local.usuarioActual();
      if (!u) throw new Error("Ingresa a tu cuenta para opinar.");
      var e = Number(estrellas);
      if (!Number.isInteger(e) || e < 1 || e > 5) throw new Error("Elige de 1 a 5 estrellas.");
      if (String(comentario || "").length > 300) throw new Error("El comentario puede tener como máximo 300 caracteres.");
      var p = LS.leer(K.pedidos, []).find(function (x) { return x.id === Number(pedidoId) && x.usuario_id === u.id; });
      if (!p) throw new Error("Pedido no encontrado.");
      if (p.estado !== "entregado") throw new Error("Puedes opinar cuando tu pedido esté entregado.");
      var ops = LS.leer(K.opiniones, []);
      if (ops.some(function (o) { return o.pedido_id === p.id; })) throw new Error("Ya opinaste sobre este pedido.");
      var id = LS.leer(K.seqOp, 0) + 1;
      var o = {
        id: id, pedido_id: p.id, codigo: p.codigo, usuario_id: u.id, nombre: u.nombre.split(" ")[0] || "Cliente",
        estrellas: e, comentario: String(comentario || "").trim() || null, visible: true, creado: new Date().toISOString()
      };
      ops.push(o);
      LS.escribir(K.opiniones, ops);
      LS.escribir(K.seqOp, id);
      return o;
    },

    // ----- administración de cupones y opiniones -----
    cupones: async function () {
      await exigirAdmin("Solo un administrador puede ver los cupones.");
      return LS.leer(K.cupones, []);
    },

    guardarCupon: async function (c, esNuevo) {
      await exigirAdmin("Solo un administrador puede cambiar cupones.");
      var err = validarCuponAdmin(c);
      if (err) throw new Error(err);
      var limpio = limpiarCupon(c);
      var lista = LS.leer(K.cupones, []);
      var i = lista.findIndex(function (x) { return x.codigo === limpio.codigo; });
      if (esNuevo && i >= 0) throw new Error("Ya existe un cupón con el código " + limpio.codigo + ".");
      if (!esNuevo && i < 0) throw new Error("Cupón no encontrado.");
      if (i >= 0) lista[i] = limpio; else lista.push(limpio);
      LS.escribir(K.cupones, lista);
      return limpio;
    },

    todasOpiniones: async function () {
      await exigirAdmin("Solo un administrador puede ver todas las opiniones.");
      return LS.leer(K.opiniones, []).slice().sort(function (a, b) { return b.id - a.id; });
    },

    visibilidadOpinion: async function (id, visible) {
      await exigirAdmin("Solo un administrador puede moderar opiniones.");
      var ops = LS.leer(K.opiniones, []);
      var o = ops.find(function (x) { return x.id === Number(id); });
      if (!o) throw new Error("Opinión no encontrada.");
      o.visible = !!visible;
      LS.escribir(K.opiniones, ops);
      return o;
    }
  };

  // =====================================================================
  //  MODO SUPABASE
  // =====================================================================
  var sb = null;

  function traducir(err) {
    var m = (err && (err.message || err.error_description)) || String(err || "Error desconocido");
    if (/Invalid login credentials/i.test(m)) return "Correo o contraseña incorrectos.";
    if (/already registered|already been registered/i.test(m)) return "Ese correo ya tiene una cuenta.";
    if (/Email not confirmed/i.test(m)) return "Confirma tu correo antes de ingresar (revisa tu bandeja de entrada).";
    if (/Password should be at least/i.test(m)) return "La contraseña debe tener al menos 6 caracteres.";
    if (/rate limit/i.test(m)) return "Demasiados intentos. Espera un momento y vuelve a intentar.";
    if (/Failed to fetch|NetworkError/i.test(m)) return "No hay conexión con el servidor. Revisa tu internet.";
    if (/duplicate key value.*cupones/i.test(m)) return "Ya existe un cupón con ese código.";
    return m;
  }

  function cargarScript(src) {
    return new Promise(function (ok, mal) {
      var s = document.createElement("script");
      s.src = src; s.onload = ok;
      s.onerror = function () { mal(new Error("No se pudo cargar Supabase. Revisa tu conexión.")); };
      document.head.appendChild(s);
    });
  }

  function uno(x) { return Array.isArray(x) ? (x[0] || null) : (x || null); }

  function normalizarPedido(p) {
    var items = (p.pedido_items || p.items || []).map(function (it) {
      return {
        producto_id: it.producto_id, nombre: it.nombre, precio: Number(it.precio), cantidad: Number(it.cantidad),
        unidades: Number(it.unidades || 1), detalle: it.detalle || ""
      };
    });
    var op = uno(p.opiniones);
    return {
      id: Number(p.id), codigo: p.codigo, usuario_id: p.usuario_id, cliente_nombre: p.cliente_nombre,
      cliente_telefono: p.cliente_telefono, entrega: p.entrega, nota: p.nota || "",
      subtotal: Number(p.subtotal), descuento_premio: Number(p.descuento_premio || 0), cupon: p.cupon || null,
      descuento_cupon: Number(p.descuento_cupon || 0), descuento: Number(p.descuento), total: Number(p.total),
      canje: !!p.canje, estado: p.estado, creado: p.creado, items: items,
      opinion: op ? { id: op.id, estrellas: op.estrellas } : null
    };
  }

  function normalizarCupon(c) {
    return {
      codigo: c.codigo, descripcion: c.descripcion, tipo: c.tipo, valor: Number(c.valor), minimo: Number(c.minimo || 0),
      vence: c.vence || null, max_usos: c.max_usos === null || c.max_usos === undefined ? null : Number(c.max_usos),
      una_vez_por_celular: !!c.una_vez_por_celular, destacado: !!c.destacado, activo: !!c.activo
    };
  }

  async function rpc(fn, args) {
    var r = await sb.rpc(fn, args || {});
    if (r.error) throw new Error(traducir(r.error));
    return r.data;
  }

  var Remoto = {
    modo: "supabase",

    init: async function () {
      if (!window.supabase || !window.supabase.createClient) {
        await cargarScript("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2");
      }
      sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey);
    },

    usuarioActual: async function () {
      var r = await sb.auth.getSession();
      var ses = r.data && r.data.session;
      if (!ses) return null;
      var meta = ses.user.user_metadata || {};
      var q = await sb.from("perfiles").select("id,nombre,telefono,rol").eq("id", ses.user.id).maybeSingle();
      var perfil = q.data || {};
      return {
        id: ses.user.id, email: ses.user.email,
        nombre: perfil.nombre || meta.nombre || ses.user.email,
        telefono: perfil.telefono || meta.telefono || "",
        rol: perfil.rol || "cliente"
      };
    },

    registrar: async function (d) {
      var err = validarRegistro(d);
      if (err) throw new Error(err);
      var r = await sb.auth.signUp({
        email: d.email.trim().toLowerCase(), password: d.password,
        options: { data: { nombre: d.nombre.trim(), telefono: limpiarTelefono(d.telefono) } }
      });
      if (r.error) throw new Error(traducir(r.error));
      if (r.data && r.data.user && Array.isArray(r.data.user.identities) && r.data.user.identities.length === 0) {
        throw new Error("Ese correo ya tiene una cuenta.");
      }
      if (!r.data.session) return { usuario: null, requiereConfirmacion: true };
      return { usuario: await Remoto.usuarioActual(), requiereConfirmacion: false };
    },

    ingresar: async function (email, password) {
      var r = await sb.auth.signInWithPassword({ email: String(email || "").trim().toLowerCase(), password: password || "" });
      if (r.error) throw new Error(traducir(r.error));
      return Remoto.usuarioActual();
    },

    salir: async function () { await sb.auth.signOut(); },

    productos: async function () {
      var r = await sb.from("productos").select("*").order("orden");
      if (r.error) throw new Error(traducir(r.error));
      return r.data.map(function (p) { p.precio = Number(p.precio); p.stock = Number(p.stock); return p; });
    },

    actualizarProducto: async function (id, cambios) {
      var c = {};
      if ("stock" in cambios) {
        var s = vacio(cambios.stock) ? NaN : Number(cambios.stock);
        if (!Number.isInteger(s) || s < 0) throw new Error("El stock debe ser un número entero de 0 o más.");
        c.stock = s;
      }
      if ("precio" in cambios) {
        var pr = vacio(cambios.precio) ? NaN : Number(cambios.precio);
        if (!(pr >= 0)) throw new Error("El precio no es válido.");
        c.precio = aSoles(centavos(pr));
      }
      if ("activo" in cambios) c.activo = !!cambios.activo;
      var r = await sb.from("productos").update(c).eq("id", id).select();
      if (r.error) throw new Error(traducir(r.error));
      if (!r.data || r.data.length === 0) throw new Error("Solo un administrador puede cambiar productos.");
      return r.data[0];
    },

    validarCupon: async function (codigo, subtotal, telefono) {
      var cod = normCodigo(codigo);
      if (!cod) throw new Error("Escribe un código de cupón.");
      var c = await rpc("validar_cupon", { p_codigo: cod, p_subtotal: aSoles(centavos(subtotal)), p_telefono: limpiarTelefono(telefono) });
      return normalizarCupon(c);
    },

    cuponesDestacados: async function () {
      var r = await sb.from("cupones").select("*").eq("activo", true).eq("destacado", true);
      if (r.error) throw new Error(traducir(r.error));
      var hoy = hoyLima();
      return r.data.map(normalizarCupon).filter(function (c) { return !c.vence || c.vence >= hoy; });
    },

    crearPedido: async function (d) {
      var err = validarDatosPedido(d);
      if (err) throw new Error(err);
      var data = await rpc("crear_pedido", {
        p_items: d.items.map(function (i) { return { id: i.id, cantidad: Number(i.cantidad), detalle: String(i.detalle || "") }; }),
        p_nombre: d.nombre.trim(), p_telefono: limpiarTelefono(d.telefono),
        p_entrega: d.entrega, p_nota: String(d.nota || "").trim(), p_canje: !!d.canje, p_cupon: normCodigo(d.cupon)
      });
      return normalizarPedido(data);
    },

    misPedidos: async function () {
      var u = await Remoto.usuarioActual();
      if (!u) return [];
      var r = await sb.from("pedidos").select("*, pedido_items(*), opiniones(id,estrellas)").eq("usuario_id", u.id).order("id", { ascending: false });
      if (r.error) throw new Error(traducir(r.error));
      return r.data.map(normalizarPedido);
    },

    todosPedidos: async function () {
      var r = await sb.from("pedidos").select("*, pedido_items(*)").order("id", { ascending: false });
      if (r.error) throw new Error(traducir(r.error));
      return r.data.map(normalizarPedido);
    },

    cambiarEstado: async function (id, estado) {
      return rpc("actualizar_estado", { p_id: Number(id), p_estado: estado });
    },

    misSellos: async function () {
      return Number(await rpc("mis_sellos")) || 0;
    },

    seguirPedido: async function (codigo, telefono) {
      var p = await rpc("seguir_pedido", { p_codigo: normCodigo(codigo), p_telefono: limpiarTelefono(telefono) });
      p.total = Number(p.total); p.descuento = Number(p.descuento);
      p.items = (p.items || []).map(function (it) { return { nombre: it.nombre, cantidad: Number(it.cantidad), detalle: it.detalle || "", precio: Number(it.precio) }; });
      return p;
    },

    opinionesPublicas: async function () {
      var r = await sb.from("opiniones").select("id,nombre,estrellas,comentario,creado").eq("visible", true).order("id", { ascending: false }).limit(12);
      if (r.error) throw new Error(traducir(r.error));
      return r.data;
    },

    opinar: async function (pedidoId, estrellas, comentario) {
      return rpc("opinar", { p_pedido: Number(pedidoId), p_estrellas: Number(estrellas), p_comentario: String(comentario || "") });
    },

    cupones: async function () {
      var r = await sb.from("cupones").select("*").order("creado");
      if (r.error) throw new Error(traducir(r.error));
      return r.data.map(normalizarCupon);
    },

    guardarCupon: async function (c, esNuevo) {
      var err = validarCuponAdmin(c);
      if (err) throw new Error(err);
      var limpio = limpiarCupon(c);
      var r = esNuevo
        ? await sb.from("cupones").insert(limpio).select()
        : await sb.from("cupones").update(limpio).eq("codigo", limpio.codigo).select();
      if (r.error) throw new Error(traducir(r.error));
      if (!r.data || r.data.length === 0) throw new Error("Solo un administrador puede cambiar cupones.");
      return normalizarCupon(r.data[0]);
    },

    todasOpiniones: async function () {
      var r = await sb.from("opiniones").select("*, pedidos(codigo)").order("id", { ascending: false });
      if (r.error) throw new Error(traducir(r.error));
      return r.data.map(function (o) { var p = uno(o.pedidos); o.codigo = p ? p.codigo : ""; return o; });
    },

    visibilidadOpinion: async function (id, visible) {
      var r = await sb.from("opiniones").update({ visible: !!visible }).eq("id", Number(id)).select();
      if (r.error) throw new Error(traducir(r.error));
      if (!r.data || r.data.length === 0) throw new Error("Solo un administrador puede moderar opiniones.");
      return r.data[0];
    }
  };

  // ---------- selección del modo ----------
  var usarSupabase = !!(CFG.supabaseUrl && CFG.supabaseAnonKey);
  var Store = usarSupabase ? Remoto : Local;
  var listo = null;
  Store.listo = function () {
    if (!listo) listo = Store.init();
    return listo;
  };
  Store.SELLOS_PARA_PREMIO = SELLOS_PARA_PREMIO;
  Store.DESCUENTO_PREMIO = DESCUENTO_PREMIO;
  Store.TRANSICIONES = TRANSICIONES;
  Store.calcularSellos = calcularSellos;
  Store.limpiarTelefono = limpiarTelefono;
  Store.telefonoValido = telefonoValido;
  Store.hoyLima = hoyLima;
  // Descuento de un cupón ya validado (vista previa del carrito), en soles
  Store.descuentoCupon = function (c, base) {
    var b = Math.max(0, centavos(base));
    if (!c) return 0;
    if (c.tipo === "monto") return aSoles(Math.min(centavos(c.valor), b));
    return aSoles(Math.min(Math.round(b * Number(c.valor) / 100), b));
  };

  window.HankantiDatos = Store;
})();
