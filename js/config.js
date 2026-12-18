/*
 * Configuración de Hankanti
 * -------------------------------------------------------------
 * 1) whatsapp: número que recibe los pedidos, con código de país 51,
 *    sin "+", sin espacios. Ejemplo: "51987654321".
 * 2) supabaseUrl y supabaseAnonKey: déjalos vacíos para usar el modo
 *    local (cuentas y pedidos guardados en el navegador). Pega aquí las
 *    claves de tu proyecto de Supabase para tener cuentas reales.
 *    (Supabase > Project Settings > API > Project URL y anon public key)
 */
window.HANKANTI_CONFIG = {
  whatsapp: "51935316873",

  supabaseUrl: "",
  supabaseAnonKey: "",

  // Solo se usa en el modo local (sin Supabase)
  adminLocal: { email: "admin@hankanti.pe", password: "Hankanti2026" },

  horario: "Lunes a viernes, de 10 a. m. a 1 p. m.",
  puntosEntrega: [
    "Puerta principal de la Ciudad Universitaria (Av. Floral)",
    "Plaza de Armas de Puno",
    "Mercado Bellavista",
    "Jirón Lima (pasaje peatonal)"
  ],
  pagos: "Pago contra entrega: efectivo, Yape o Plin."
};
