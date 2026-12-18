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
    descripcion: "Una bolsita de cada sabor: chocolate, canela y chancaca, y maní.",
    imagen: "img/packs.jpg", octogonos: ["azucar", "grasas"], alergenos: "Contiene leche y maní.",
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
    descripcion: "Diez bolsitas surtidas para cumpleaños y reuniones.",
    imagen: "img/packs.jpg", octogonos: ["azucar", "grasas"], alergenos: "Contiene leche y maní.",
    stock: 10, activo: true, orden: 6
  }
];
