/*
 * Catálogo inicial de Hankanti.
 * En modo local se copia al navegador la primera vez.
 * En modo Supabase los productos vienen de la tabla "productos"
 * (ver supabase/esquema.sql, que carga estos mismos datos).
 */
window.HANKANTI_CATALOGO = [
  {
    id: "chocolate", nombre: "Pasankalla de chocolate", precio: 2.00, unidades: 1,
    descripcion: "Pasankalla bañada en cobertura de chocolate bitter. Bolsita de 40 g.",
    imagen: "img/chocolate.jpg", octogonos: ["azucar", "grasas"], alergenos: "Contiene leche.",
    stock: 60, activo: true, orden: 1
  },
  {
    id: "canela", nombre: "Pasankalla de canela y chancaca", precio: 2.00, unidades: 1,
    descripcion: "Con miel de chancaca y canela. Bolsita de 40 g.",
    imagen: "img/canela.jpg", octogonos: ["azucar"], alergenos: "",
    stock: 45, activo: true, orden: 2
  },
  {
    id: "mani", nombre: "Pasankalla con maní", precio: 2.00, unidades: 1,
    descripcion: "Con maní tostado y un baño ligero de azúcar. Bolsita de 40 g.",
    imagen: "img/mani.jpg", octogonos: ["azucar"], alergenos: "Contiene maní.",
    stock: 45, activo: true, orden: 3
  },
  {
    id: "pack3", nombre: "Pack de 3 sabores", precio: 5.50, unidades: 3,
    descripcion: "Tres bolsitas de 40 g. Ármalo con los sabores que quieras.",
    imagen: "img/packs.jpg", octogonos: ["azucar", "grasas"], alergenos: "Puede contener leche y maní.",
    stock: 20, activo: true, orden: 4
  },
  {
    id: "navideno", nombre: "Pack navideño", precio: 7.00, unidades: 3,
    descripcion: "Los tres sabores con tarjeta y lazo para regalar. Solo en diciembre.",
    imagen: "img/packs.jpg", octogonos: ["azucar", "grasas"], alergenos: "Contiene leche y maní.",
    stock: 15, activo: true, orden: 5
  },
  {
    id: "fiesta", nombre: "Pack fiesta (10 bolsitas)", precio: 18.00, unidades: 10,
    descripcion: "Diez bolsitas de 40 g para cumpleaños y reuniones. Ármalo a tu gusto.",
    imagen: "img/packs.jpg", octogonos: ["azucar", "grasas"], alergenos: "Puede contener leche y maní.",
    stock: 10, activo: true, orden: 6
  }
];

/* Packs que el cliente puede armar: id del producto → cantidad de bolsitas */
window.HANKANTI_PACKS_ARMABLES = { pack3: 3, fiesta: 10 };
window.HANKANTI_SABORES = [
  { id: "chocolate", nombre: "Chocolate", color: "#4a2a20" },
  { id: "canela", nombre: "Canela y chancaca", color: "#c58a38" },
  { id: "mani", nombre: "Maní", color: "#e8cf9a" }
];

/* Cupones iniciales del modo local (en Supabase están en esquema.sql) */
window.HANKANTI_CUPONES = [
  { codigo: "BIENVENIDA", descripcion: "S/ 1.00 de descuento en tu primera compra", tipo: "monto", valor: 1.00, minimo: 2.00, vence: null, max_usos: null, una_vez_por_celular: true, destacado: false, activo: true },
  { codigo: "ADIVINA", descripcion: "Premio del juego «Adivina el sabor»: S/ 0.50 de descuento", tipo: "monto", valor: 0.50, minimo: 2.00, vence: null, max_usos: null, una_vez_por_celular: true, destacado: false, activo: true },
  { codigo: "PUNO10", descripcion: "10 % de descuento en compras desde S/ 10", tipo: "porcentaje", valor: 10, minimo: 10.00, vence: "2027-01-31", max_usos: 100, una_vez_por_celular: true, destacado: true, activo: true }
];
