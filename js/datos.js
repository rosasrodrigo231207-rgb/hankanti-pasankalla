/*
 * Capa de datos de Hankanti.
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
  function emailValido(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || "")); }

  function validarDatosPedido(d) {
    if (!d || !Array.isArray(d.items) || d.items.length === 0) return "El carrito está vacío.";
    for (var i = 0; i < d.items.length; i++) {
      var c = Number(d.items[i].cantidad);
      if (!Number.isInteger(c) || c < 1 || c > 50) return "Cada producto debe tener entre 1 y 50 unidades.";
    }
    if (!String(d.nombre || "").trim()) return "Escribe tu nombre.";
    if (!/^9\d{8}$/.test(limpiarTelefono(d.telefono))) return "Escribe un celular válido de 9 dígitos que empiece con 9.";
    if (!String(d.entrega || "").trim()) return "Elige un punto de entrega.";
    if (String(d.nota || "").length > 300) return "La nota puede tener como máximo 300 caracteres.";
    return "";
  }

  function validarRegistro(d) {
    if (!String(d.nombre || "").trim()) return "Escribe tu nombre.";
    if (!emailValido(d.email)) return "Escribe un correo válido.";
    if (!/^9\d{8}$/.test(limpiarTelefono(d.telefono))) return "Escribe un celular válido de 9 dígitos que empiece con 9.";
    if (String(d.password || "").length < 6) return "La contraseña debe tener al menos 6 caracteres.";
    return "";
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

  // =====================================================================
  //  MODO LOCAL
  // =====================================================================
  var K = { usuarios: "hk_v1_usuarios", sesion: "hk_v1_sesion", productos: "hk_v1_productos", pedidos: "hk_v1_pedidos", seq: "hk_v1_seq" };

  var Local = {
    modo: "local",

    init: async function () {
      if (!LS.leer(K.productos, null)) {
        LS.escribir(K.productos, JSON.parse(JSON.stringify(window.HANKANTI_CATALOGO || [])));
      }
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
      var u = await Local.usuarioActual();
      if (!u || u.rol !== "admin") throw new Error("Solo un administrador puede cambiar productos.");
      var lista = LS.leer(K.productos, []);
      var p = lista.find(function (x) { return x.id === id; });
      if (!p) throw new Error("Producto no encontrado.");
      if ("stock" in cambios) {
        var s = String(cambios.stock).trim() === "" ? NaN : Number(cambios.stock);
        if (!Number.isInteger(s) || s < 0) throw new Error("El stock debe ser un número entero de 0 o más.");
        p.stock = s;
      }
      if ("precio" in cambios) {
        var pr = String(cambios.precio).trim() === "" ? NaN : Number(cambios.precio);
        if (!(pr >= 0)) throw new Error("El precio no es válido.");
        p.precio = aSoles(centavos(pr));
      }
      if ("activo" in cambios) p.activo = !!cambios.activo;
      LS.escribir(K.productos, lista);
      return p;
    },

    crearPedido: async function (d) {
      var err = validarDatosPedido(d);
      if (err) throw new Error(err);
      var u = await Local.usuarioActual();
      var productos = LS.leer(K.productos, []);
      var agrupado = {};
      d.items.forEach(function (it) { agrupado[it.id] = (agrupado[it.id] || 0) + Number(it.cantidad); });
      var items = [], subtotal = 0;
      Object.keys(agrupado).forEach(function (id) {
        var p = productos.find(function (x) { return x.id === id; });
        if (!p || !p.activo) throw new Error("Un producto del carrito ya no está disponible.");
        if (p.stock < agrupado[id]) throw new Error("No hay stock suficiente de " + p.nombre + " (quedan " + p.stock + ").");
        items.push({ producto_id: p.id, nombre: p.nombre, precio: p.precio, cantidad: agrupado[id], unidades: p.unidades || 1 });
        subtotal += centavos(p.precio) * agrupado[id];
      });
      var pedidos = LS.leer(K.pedidos, []);
      var descuento = 0, canje = false;
      if (d.canje) {
        if (!u) throw new Error("Ingresa a tu cuenta para usar tu premio.");
        var sellos = calcularSellos(pedidos.filter(function (p) { return p.usuario_id === u.id; }));
        if (sellos < SELLOS_PARA_PREMIO) throw new Error("Aún no tienes 5 sellos para el premio.");
        descuento = Math.min(centavos(DESCUENTO_PREMIO), subtotal);
        canje = true;
      }
      Object.keys(agrupado).forEach(function (id) {
        var p = productos.find(function (x) { return x.id === id; });
        p.stock -= agrupado[id];
      });
      var seq = LS.leer(K.seq, 0) + 1;
      var pedido = {
        id: seq, codigo: codigoPedido(seq), usuario_id: u ? u.id : null,
        cliente_nombre: d.nombre.trim(), cliente_telefono: limpiarTelefono(d.telefono),
        entrega: d.entrega, nota: String(d.nota || "").trim(),
        subtotal: aSoles(subtotal), descuento: aSoles(descuento), total: aSoles(subtotal - descuento),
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
      return LS.leer(K.pedidos, []).filter(function (p) { return p.usuario_id === u.id; })
        .sort(function (a, b) { return b.id - a.id; });
    },

    todosPedidos: async function () {
      var u = await Local.usuarioActual();
      if (!u || u.rol !== "admin") throw new Error("Solo un administrador puede ver todos los pedidos.");
      return LS.leer(K.pedidos, []).slice().sort(function (a, b) { return b.id - a.id; });
    },

    cambiarEstado: async function (id, estado) {
      var u = await Local.usuarioActual();
      if (!u || u.rol !== "admin") throw new Error("Solo un administrador puede cambiar pedidos.");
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
      var lista = await Local.misPedidos();
      return calcularSellos(lista);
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

  function normalizarPedido(p) {
    var items = (p.pedido_items || p.items || []).map(function (it) {
      return { producto_id: it.producto_id, nombre: it.nombre, precio: Number(it.precio), cantidad: Number(it.cantidad), unidades: Number(it.unidades || 1) };
    });
    return {
      id: Number(p.id), codigo: p.codigo, usuario_id: p.usuario_id, cliente_nombre: p.cliente_nombre,
      cliente_telefono: p.cliente_telefono, entrega: p.entrega, nota: p.nota || "",
      subtotal: Number(p.subtotal), descuento: Number(p.descuento), total: Number(p.total),
      canje: !!p.canje, estado: p.estado, creado: p.creado, items: items
    };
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
      // Si Supabase devuelve un usuario sin identidades, el correo ya existía.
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
      return r.data.map(function (p) { p.precio = Number(p.precio); return p; });
    },

    actualizarProducto: async function (id, cambios) {
      var c = {};
      if ("stock" in cambios) {
        var s = String(cambios.stock).trim() === "" ? NaN : Number(cambios.stock);
        if (!Number.isInteger(s) || s < 0) throw new Error("El stock debe ser un número entero de 0 o más.");
        c.stock = s;
      }
      if ("precio" in cambios) {
        var pr = String(cambios.precio).trim() === "" ? NaN : Number(cambios.precio);
        if (!(pr >= 0)) throw new Error("El precio no es válido.");
        c.precio = aSoles(centavos(pr));
      }
      if ("activo" in cambios) c.activo = !!cambios.activo;
      var r = await sb.from("productos").update(c).eq("id", id).select();
      if (r.error) throw new Error(traducir(r.error));
      if (!r.data || r.data.length === 0) throw new Error("Solo un administrador puede cambiar productos.");
      return r.data[0];
    },

    crearPedido: async function (d) {
      var err = validarDatosPedido(d);
      if (err) throw new Error(err);
      var r = await sb.rpc("crear_pedido", {
        p_items: d.items.map(function (i) { return { id: i.id, cantidad: Number(i.cantidad) }; }),
        p_nombre: d.nombre.trim(), p_telefono: limpiarTelefono(d.telefono),
        p_entrega: d.entrega, p_nota: String(d.nota || "").trim(), p_canje: !!d.canje
      });
      if (r.error) throw new Error(traducir(r.error));
      return normalizarPedido(r.data);
    },

    misPedidos: async function () {
      var u = await Remoto.usuarioActual();
      if (!u) return [];
      var r = await sb.from("pedidos").select("*, pedido_items(*)").eq("usuario_id", u.id).order("id", { ascending: false });
      if (r.error) throw new Error(traducir(r.error));
      return r.data.map(normalizarPedido);
    },

    todosPedidos: async function () {
      var r = await sb.from("pedidos").select("*, pedido_items(*)").order("id", { ascending: false });
      if (r.error) throw new Error(traducir(r.error));
      return r.data.map(normalizarPedido);
    },

    cambiarEstado: async function (id, estado) {
      var r = await sb.rpc("actualizar_estado", { p_id: Number(id), p_estado: estado });
      if (r.error) throw new Error(traducir(r.error));
      return r.data;
    },

    misSellos: async function () {
      var r = await sb.rpc("mis_sellos");
      if (r.error) throw new Error(traducir(r.error));
      return Number(r.data) || 0;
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

  window.HankantiDatos = Store;
})();
