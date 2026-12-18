# Hankanti · Pasankalla saborizada de Puno

Sitio web del emprendimiento **Hankanti**, con diseño andino animado: catálogo, «Arma tu pack», minijuego «¿Adivinas el sabor?», promociones y vales de descuento, pedidos por WhatsApp, seguimiento del pedido, opiniones de clientes, tarjeta de sellos y panel de administración.

> «Sabor andino, en cada bocado»

**Página publicada:** https://rosasrodrigo231207-rgb.github.io/hankanti-pasankalla/

Proyecto del curso de **Marketing** (docente: Yucra Quispe Roger), Facultad de Ingeniería Estadística e Informática, Universidad Nacional del Altiplano – Puno.

**Integrantes:** Rodrigo Claudio Rosas Tuni · David León Callohuanca Condori

---

## Qué hace el sistema

| Para clientes | Para el equipo (panel) |
|---|---|
| Portada andina animada: textil (aguayo), maíz que «revienta» y la historia de la pasankalla | Resumen: pedidos, ventas, bolsitas frente a la meta de 740, descuentos dados y opinión promedio |
| Catálogo con precios, stock y octógonos de advertencia (Ley 30021) | Pedidos con filtro por estado y detalle de cada pack armado |
| **Arma tu pack:** 3 o 10 bolsitas con los sabores que quieras, viendo cómo se llena la bolsa | Cambio de estado: pendiente → confirmado → entregado (o cancelado, que devuelve el stock) |
| **¿Adivinas el sabor?:** 2 aciertos de 3 = cupón de S/ 0.50 | Precio, stock y visibilidad de cada producto |
| **Promociones y vales:** cupones de monto o porcentaje, con compra mínima, vencimiento y límite de usos | **Cupones:** crear y editar, destacar en la tienda y ver cuántas veces se usaron |
| Pedido sin cuenta y envío armado por WhatsApp | **Opiniones:** ver y ocultar |
| **Seguir mi pedido** con código + celular y línea de tiempo animada | Descarga de pedidos en CSV |
| Cuenta propia: historial, tarjeta de sellos (5 entregas = 1 bolsita gratis), vales y opiniones con estrellas | |

### Cupones incluidos

| Código | Descuento | Condiciones |
|---|---|---|
| `BIENVENIDA` | S/ 1.00 | Primera compra, desde S/ 2.00; uno por celular |
| `ADIVINA` | S/ 0.50 | Premio del minijuego, desde S/ 2.00; uno por celular |
| `PUNO10` | 10 % | Compras desde S/ 10, hasta el 31/01/2027, máximo 100 usos; destacado en la tienda |

Un cupón por pedido; se puede sumar al premio de la tarjeta de sellos. Las opiniones solo las pueden dejar clientes con cuenta y pedido entregado: la página no muestra reseñas inventadas.

## Dos modos de funcionamiento

El sistema elige el modo según `js/config.js`:

1. **Modo demostración (por defecto):** sin configurar nada. Cuentas, pedidos y stock se guardan en el navegador de quien usa la página. Sirve para probar y exponer.
   - Administrador de prueba: `admin@hankanti.pe` / `Hankanti2026` (solo existe en el navegador de cada persona).
2. **Modo Supabase (cuentas reales):** al pegar la URL y la clave pública de un proyecto de Supabase, las cuentas y los pedidos se guardan en una base de datos real, protegida con seguridad por filas.

## Configuración

### 1. Número de WhatsApp
En `js/config.js` cambia esta línea por el número que recibirá los pedidos (51 + 9 dígitos, sin espacios):

```js
whatsapp: "51935316873",
```

### 2. Cuentas reales con Supabase (opcional, gratis)
1. Crea una cuenta en <https://supabase.com> y un proyecto nuevo.
2. En **SQL Editor → New query**, pega todo el archivo `supabase/esquema.sql` y presiona **Run**. (Si ya lo habías ejecutado con la versión anterior, vuelve a ejecutarlo: actualiza la base sin borrar datos.)
3. En **Authentication → Sign In / Providers → Email**, desactiva **Confirm email** si quieres que los clientes entren sin confirmar el correo (si lo dejas activo, la página les avisa que revisen su correo).
4. En **Project Settings → API** copia **Project URL** y la clave **anon public** y pégalas en `js/config.js`:
   ```js
   supabaseUrl: "https://xxxx.supabase.co",
   supabaseAnonKey: "eyJ...",
   ```
5. Regístrate en la página con tu correo y, en el SQL Editor, conviértete en administrador:
   ```sql
   update public.perfiles set rol = 'admin'
   where id = (select id from auth.users where email = 'tu-correo@ejemplo.com');
   ```

La clave *anon* es pública por diseño; la seguridad la dan las políticas de `esquema.sql`: cada cliente solo ve sus pedidos, los precios, el stock, los cupones y el premio se validan en el servidor, y solo los administradores cambian estados, productos, cupones y opiniones.

## Ver la página en tu computadora
Abre `index.html` con doble clic, o desde la carpeta del proyecto:

```powershell
python -m http.server 8000
```
y entra a <http://localhost:8000>.

## Publicar con GitHub Pages
**Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` / `(root)` → Save.**
En uno o dos minutos la página queda en `https://rosasrodrigo231207-rgb.github.io/hankanti-pasankalla/`.

## Estructura

```
hankanti-pasankalla/
├── index.html          Tienda: portada, catálogo, arma tu pack, juego, promociones, opiniones y carrito
├── seguimiento.html    Seguir un pedido con código y celular
├── cuenta.html         Ingreso, registro, tarjeta de sellos, vales, pedidos y opiniones
├── admin.html          Panel: resumen, pedidos, productos, cupones y opiniones
├── css/estilos.css     Estilo «andino moderno» con animaciones
├── js/
│   ├── config.js       WhatsApp, Supabase, puntos de entrega y horario
│   ├── catalogo.js     Productos, sabores y cupones iniciales
│   ├── datos.js        Capa de datos (modo local y modo Supabase)
│   ├── ui.js           Utilidades, carrito y cabecera
│   ├── tienda.js       Lógica de la tienda y de «Arma tu pack»
│   ├── juego.js        Minijuego «¿Adivinas el sabor?»
│   ├── seguimiento.js  Seguimiento del pedido
│   ├── cuenta.js       Lógica de la cuenta
│   └── admin.js        Lógica del panel
├── supabase/esquema.sql  Tablas, funciones y seguridad
├── img/                Logo y fotos del producto
└── docs/               Informe del plan de marketing (PDF y LaTeX) y exposición (PPTX)
```

## Productos

| Producto | Precio |
|---|---|
| Pasankalla de chocolate (40 g) | S/ 2.00 |
| Pasankalla de canela y chancaca (40 g) | S/ 2.00 |
| Pasankalla con maní (40 g) | S/ 2.00 |
| Pack de 3 (ármalo a tu gusto) | S/ 5.50 |
| Pack navideño | S/ 7.00 |
| Pack fiesta, 10 bolsitas (ármalo a tu gusto) | S/ 18.00 |

Pago contra entrega: efectivo, Yape o Plin.
