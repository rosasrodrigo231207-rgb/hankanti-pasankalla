# Hankanti · Pasankalla saborizada de Puno

Sitio web del emprendimiento **Hankanti**: catálogo, carrito, pedidos por WhatsApp, cuentas de cliente con tarjeta de sellos y panel de administración.

> «Sabor andino, en cada bocado»

**Página publicada:** https://rosasrodrigo231207-rgb.github.io/hankanti-pasankalla/

Proyecto del curso de **Marketing** (docente: Yucra Quispe Roger), Facultad de Ingeniería Estadística e Informática, Universidad Nacional del Altiplano – Puno.

**Integrantes:** Rodrigo Claudio Rosas Tuni · David León Callohuanca Condori

---

## Qué hace el sistema

| Para clientes | Para el equipo (panel) |
|---|---|
| Catálogo con precios, stock y octógonos de advertencia (Ley 30021) | Indicadores: pedidos, ventas, bolsitas vendidas frente a la meta de 740, ticket promedio |
| Carrito y pedido sin necesidad de cuenta | Lista de pedidos con filtro por estado |
| Envío del pedido armado por WhatsApp | Cambio de estado: pendiente → confirmado → entregado (o cancelado, que devuelve el stock) |
| Cuenta propia con historial de pedidos | Edición de precio, stock y visibilidad de cada producto |
| Tarjeta de sellos: 5 pedidos entregados = 1 bolsita gratis (S/ 2.00) | Descarga de pedidos en CSV |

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
2. En **SQL Editor → New query**, pega todo el archivo `supabase/esquema.sql` y presiona **Run**.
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

La clave *anon* es pública por diseño; la seguridad la dan las políticas de `esquema.sql`: cada cliente solo ve sus pedidos, los precios y el stock se validan en el servidor y solo los administradores cambian estados y productos.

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
├── index.html          Tienda: catálogo, carrito y pedido
├── cuenta.html         Ingreso, registro, tarjeta de sellos y mis pedidos
├── admin.html          Panel de administración
├── css/estilos.css     Estilos con los colores de la marca
├── js/
│   ├── config.js       WhatsApp, Supabase, puntos de entrega y horario
│   ├── catalogo.js     Productos iniciales
│   ├── datos.js        Capa de datos (modo local y modo Supabase)
│   ├── ui.js           Utilidades, carrito y cabecera
│   ├── tienda.js       Lógica de la tienda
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
| Pack de 3 sabores | S/ 5.50 |
| Pack navideño | S/ 7.00 |
| Pack fiesta (10 bolsitas) | S/ 18.00 |

Pago contra entrega: efectivo, Yape o Plin.
