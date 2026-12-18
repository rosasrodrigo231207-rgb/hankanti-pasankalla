-- =====================================================================
--  HANKANTI · Esquema para Supabase  (versión 2)
--  Cómo usarlo: Supabase > SQL Editor > New query > pegar todo > Run.
--  Se puede ejecutar más de una vez sin perder datos; también actualiza
--  una base creada con la versión 1.
-- =====================================================================

-- ---------- Tablas ----------
create table if not exists public.perfiles (
  id        uuid primary key references auth.users(id) on delete cascade,
  nombre    text not null,
  telefono  text,
  rol       text not null default 'cliente' check (rol in ('cliente', 'admin')),
  creado    timestamptz not null default now()
);

create table if not exists public.productos (
  id          text primary key,
  nombre      text not null,
  descripcion text,
  precio      numeric(8,2) not null check (precio >= 0),
  unidades    int not null default 1 check (unidades > 0),
  imagen      text,
  octogonos   text[] not null default '{}',
  alergenos   text,
  stock       int not null default 0 check (stock >= 0),
  activo      boolean not null default true,
  orden       int not null default 0
);

create table if not exists public.cupones (
  codigo              text primary key check (codigo = upper(codigo) and codigo ~ '^[A-Z0-9-]{3,20}$'),
  descripcion         text not null,
  tipo                text not null check (tipo in ('monto', 'porcentaje')),
  valor               numeric(8,2) not null check (valor > 0),
  minimo              numeric(8,2) not null default 0 check (minimo >= 0),
  vence               date,
  max_usos            int check (max_usos is null or max_usos > 0),
  una_vez_por_celular boolean not null default true,
  destacado           boolean not null default false,
  activo              boolean not null default true,
  creado              timestamptz not null default now(),
  constraint porcentaje_valido check (tipo <> 'porcentaje' or valor <= 100)
);

create table if not exists public.pedidos (
  id               bigint generated always as identity primary key,
  codigo           text unique,
  usuario_id       uuid references auth.users(id) on delete set null,
  cliente_nombre   text not null,
  cliente_telefono text not null check (cliente_telefono ~ '^9[0-9]{8}$'),
  entrega          text not null,
  nota             text,
  subtotal         numeric(8,2) not null check (subtotal >= 0),
  descuento        numeric(8,2) not null default 0 check (descuento >= 0),
  total            numeric(8,2) not null check (total >= 0),
  canje            boolean not null default false,
  estado           text not null default 'pendiente'
                   check (estado in ('pendiente', 'confirmado', 'entregado', 'cancelado')),
  creado           timestamptz not null default now()
);
alter table public.pedidos add column if not exists descuento_premio numeric(8,2) not null default 0;
alter table public.pedidos add column if not exists cupon text;
alter table public.pedidos add column if not exists descuento_cupon numeric(8,2) not null default 0;
-- Pedidos de la versión 1: el descuento que tenían era el premio de sellos
update public.pedidos set descuento_premio = descuento
  where canje and descuento > 0 and descuento_premio = 0 and cupon is null;

create table if not exists public.pedido_items (
  id          bigint generated always as identity primary key,
  pedido_id   bigint not null references public.pedidos(id) on delete cascade,
  producto_id text not null references public.productos(id),
  nombre      text not null,
  precio      numeric(8,2) not null,
  cantidad    int not null check (cantidad between 1 and 50),
  unidades    int not null default 1
);
alter table public.pedido_items add column if not exists detalle text;

create table if not exists public.opiniones (
  id          bigint generated always as identity primary key,
  pedido_id   bigint not null unique references public.pedidos(id) on delete cascade,
  usuario_id  uuid references auth.users(id) on delete set null,
  nombre      text not null,
  estrellas   int not null check (estrellas between 1 and 5),
  comentario  text check (comentario is null or length(comentario) <= 300),
  visible     boolean not null default true,
  creado      timestamptz not null default now()
);

create index if not exists pedidos_usuario_idx on public.pedidos(usuario_id);
create index if not exists pedidos_cupon_idx on public.pedidos(cupon);
create index if not exists items_pedido_idx on public.pedido_items(pedido_id);

-- ---------- Perfil automático al registrarse ----------
create or replace function public.crear_perfil()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfiles (id, nombre, telefono)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'nombre'), ''), split_part(new.email, '@', 1)),
    nullif(trim(new.raw_user_meta_data->>'telefono'), '')
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists al_crear_usuario on auth.users;
create trigger al_crear_usuario after insert on auth.users
  for each row execute function public.crear_perfil();

-- ---------- Funciones auxiliares ----------
create or replace function public.es_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfiles where id = auth.uid() and rol = 'admin');
$$;

create or replace function public.sellos_de(p_usuario uuid)
returns int language sql stable security definer set search_path = public as $$
  select greatest(0,
           count(*) filter (where estado = 'entregado')
         - 5 * count(*) filter (where canje and estado <> 'cancelado'))::int
  from public.pedidos where usuario_id = p_usuario;
$$;

create or replace function public.mis_sellos()
returns int language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null then 0 else public.sellos_de(auth.uid()) end;
$$;

-- Revisa un cupón y devuelve el descuento sobre la base indicada (o un error claro)
create or replace function public.descuento_cupon(p_codigo text, p_subtotal numeric, p_base numeric, p_telefono text)
returns numeric language plpgsql security definer set search_path = public as $$
declare
  c public.cupones%rowtype;
  v_cod text := upper(trim(coalesce(p_codigo, '')));
begin
  select * into c from public.cupones where codigo = v_cod for update;
  if not found or not c.activo then
    raise exception 'El cupón % no existe o ya no está activo.', v_cod;
  end if;
  if c.vence is not null and c.vence < (now() at time zone 'America/Lima')::date then
    raise exception 'El cupón % ya venció.', v_cod;
  end if;
  if p_subtotal < c.minimo then
    raise exception 'El cupón % es para compras desde S/ %.', v_cod, to_char(c.minimo, 'FM9990.00');
  end if;
  if c.max_usos is not null and
     (select count(*) from public.pedidos where cupon = v_cod and estado <> 'cancelado') >= c.max_usos then
    raise exception 'El cupón % ya se agotó.', v_cod;
  end if;
  if c.una_vez_por_celular and coalesce(p_telefono, '') <> '' and exists (
       select 1 from public.pedidos where cupon = v_cod and cliente_telefono = p_telefono and estado <> 'cancelado') then
    raise exception 'Ya usaste el cupón % con este celular.', v_cod;
  end if;
  if c.tipo = 'monto' then
    return least(c.valor, greatest(p_base, 0));
  end if;
  return least(round(greatest(p_base, 0) * c.valor / 100, 2), greatest(p_base, 0));
end $$;

-- Vista previa de un cupón desde el carrito
create or replace function public.validar_cupon(p_codigo text, p_subtotal numeric, p_telefono text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_tel text := regexp_replace(coalesce(p_telefono, ''), '[\s-]', '', 'g');
  v_cod text := upper(trim(coalesce(p_codigo, '')));
begin
  if v_tel !~ '^9[0-9]{8}$' then v_tel := ''; end if;
  perform public.descuento_cupon(v_cod, coalesce(p_subtotal, 0), coalesce(p_subtotal, 0), v_tel);
  return (select jsonb_build_object('codigo', codigo, 'descripcion', descripcion, 'tipo', tipo,
                                    'valor', valor, 'minimo', minimo, 'vence', vence)
          from public.cupones where codigo = v_cod);
end $$;

-- ---------- Crear pedido (valida precios, stock, premio y cupón en el servidor) ----------
drop function if exists public.crear_pedido(jsonb, text, text, text, text, boolean);

create or replace function public.crear_pedido(
  p_items jsonb, p_nombre text, p_telefono text, p_entrega text,
  p_nota text default '', p_canje boolean default false, p_cupon text default ''
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_item record;
  v_prod public.productos%rowtype;
  v_subtotal numeric(8,2) := 0;
  v_premio numeric(8,2) := 0;
  v_dcup numeric(8,2) := 0;
  v_cupon text := nullif(upper(trim(coalesce(p_cupon, ''))), '');
  v_id bigint;
  v_tel text := regexp_replace(coalesce(p_telefono, ''), '[\s-]', '', 'g');
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'El carrito está vacío.';
  end if;
  if coalesce(trim(p_nombre), '') = '' then raise exception 'Escribe tu nombre.'; end if;
  if v_tel !~ '^9[0-9]{8}$' then raise exception 'Escribe un celular válido de 9 dígitos que empiece con 9.'; end if;
  if coalesce(trim(p_entrega), '') = '' then raise exception 'Elige un punto de entrega.'; end if;
  if length(coalesce(p_nota, '')) > 300 then raise exception 'La nota puede tener como máximo 300 caracteres.'; end if;
  if exists (select 1 from jsonb_array_elements(p_items) x where length(coalesce(x->>'detalle', '')) > 120) then
    raise exception 'El detalle de un pack es demasiado largo.';
  end if;

  -- Valida cada producto y bloquea su fila para evitar sobreventa
  for v_item in
    select x->>'id' as id, sum((x->>'cantidad')::int) as cantidad
    from jsonb_array_elements(p_items) x group by x->>'id'
  loop
    if v_item.cantidad is null or v_item.cantidad < 1 or v_item.cantidad > 50 then
      raise exception 'Cada producto debe tener entre 1 y 50 unidades.';
    end if;
    select * into v_prod from public.productos where id = v_item.id for update;
    if not found or not v_prod.activo then
      raise exception 'Un producto del carrito ya no está disponible.';
    end if;
    if v_prod.stock < v_item.cantidad then
      raise exception 'No hay stock suficiente de % (quedan %).', v_prod.nombre, v_prod.stock;
    end if;
    v_subtotal := v_subtotal + v_prod.precio * v_item.cantidad;
  end loop;

  if p_canje then
    if v_uid is null then raise exception 'Ingresa a tu cuenta para usar tu premio.'; end if;
    perform pg_advisory_xact_lock(hashtext(v_uid::text));
    if public.sellos_de(v_uid) < 5 then raise exception 'Aún no tienes 5 sellos para el premio.'; end if;
    v_premio := least(2.00, v_subtotal);
  end if;

  if v_cupon is not null then
    v_dcup := public.descuento_cupon(v_cupon, v_subtotal, v_subtotal - v_premio, v_tel);
    if v_dcup = 0 then v_cupon := null; end if;  -- no se gasta un cupón que no descuenta nada
  end if;

  insert into public.pedidos (usuario_id, cliente_nombre, cliente_telefono, entrega, nota,
                              subtotal, descuento_premio, cupon, descuento_cupon, descuento, total, canje)
  values (v_uid, trim(p_nombre), v_tel, trim(p_entrega), nullif(trim(coalesce(p_nota, '')), ''),
          v_subtotal, v_premio, v_cupon, v_dcup, v_premio + v_dcup, v_subtotal - v_premio - v_dcup,
          coalesce(p_canje, false))
  returning id into v_id;

  update public.pedidos set codigo = 'HK-' || lpad(v_id::text, 4, '0') where id = v_id;

  for v_item in
    select x->>'id' as id, nullif(trim(coalesce(x->>'detalle', '')), '') as detalle,
           sum((x->>'cantidad')::int) as cantidad
    from jsonb_array_elements(p_items) x group by 1, 2
  loop
    insert into public.pedido_items (pedido_id, producto_id, nombre, precio, cantidad, unidades, detalle)
    select v_id, p.id, p.nombre, p.precio, v_item.cantidad, p.unidades, v_item.detalle
    from public.productos p where p.id = v_item.id;
  end loop;

  update public.productos p set stock = p.stock - s.cantidad
  from (select x->>'id' as id, sum((x->>'cantidad')::int) as cantidad
        from jsonb_array_elements(p_items) x group by 1) s
  where p.id = s.id;

  return (
    select to_jsonb(pe) || jsonb_build_object('items', coalesce(
      (select jsonb_agg(to_jsonb(i) order by i.id) from public.pedido_items i where i.pedido_id = pe.id), '[]'::jsonb))
    from public.pedidos pe where pe.id = v_id
  );
end $$;

-- ---------- Seguimiento público (código + celular) ----------
create or replace function public.seguir_pedido(p_codigo text, p_telefono text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v jsonb;
begin
  select jsonb_build_object(
           'codigo', p.codigo, 'estado', p.estado, 'creado', p.creado, 'entrega', p.entrega,
           'total', p.total, 'descuento', p.descuento,
           'items', coalesce((select jsonb_agg(jsonb_build_object('nombre', i.nombre, 'cantidad', i.cantidad,
                                                                  'detalle', i.detalle, 'precio', i.precio) order by i.id)
                              from public.pedido_items i where i.pedido_id = p.id), '[]'::jsonb))
    into v
  from public.pedidos p
  where p.codigo = upper(trim(coalesce(p_codigo, '')))
    and p.cliente_telefono = regexp_replace(coalesce(p_telefono, ''), '[\s-]', '', 'g');
  if v is null then raise exception 'No encontramos un pedido con ese código y ese celular.'; end if;
  return v;
end $$;

-- ---------- Opiniones (solo de pedidos entregados, una por pedido) ----------
create or replace function public.opinar(p_pedido bigint, p_estrellas int, p_comentario text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_estado text;
  v_nombre text;
  v_id bigint;
begin
  if v_uid is null then raise exception 'Ingresa a tu cuenta para opinar.'; end if;
  if p_estrellas is null or p_estrellas < 1 or p_estrellas > 5 then raise exception 'Elige de 1 a 5 estrellas.'; end if;
  if length(coalesce(p_comentario, '')) > 300 then raise exception 'El comentario puede tener como máximo 300 caracteres.'; end if;
  select estado into v_estado from public.pedidos where id = p_pedido and usuario_id = v_uid;
  if not found then raise exception 'Pedido no encontrado.'; end if;
  if v_estado <> 'entregado' then raise exception 'Puedes opinar cuando tu pedido esté entregado.'; end if;
  if exists (select 1 from public.opiniones where pedido_id = p_pedido) then
    raise exception 'Ya opinaste sobre este pedido.';
  end if;
  select split_part(nombre, ' ', 1) into v_nombre from public.perfiles where id = v_uid;
  insert into public.opiniones (pedido_id, usuario_id, nombre, estrellas, comentario)
  values (p_pedido, v_uid, coalesce(nullif(v_nombre, ''), 'Cliente'), p_estrellas, nullif(trim(coalesce(p_comentario, '')), ''))
  returning id into v_id;
  return (select to_jsonb(o) from public.opiniones o where o.id = v_id);
end $$;

-- ---------- Cambiar estado (solo administradores) ----------
create or replace function public.actualizar_estado(p_id bigint, p_estado text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_actual text;
begin
  if not public.es_admin() then raise exception 'Solo un administrador puede cambiar pedidos.'; end if;
  select estado into v_actual from public.pedidos where id = p_id for update;
  if not found then raise exception 'Pedido no encontrado.'; end if;
  if not (
       (v_actual = 'pendiente'  and p_estado in ('confirmado', 'cancelado'))
    or (v_actual = 'confirmado' and p_estado in ('entregado', 'cancelado'))
  ) then
    raise exception 'No se puede pasar de % a %.', v_actual, p_estado;
  end if;
  if p_estado = 'cancelado' then
    update public.productos pr set stock = pr.stock + s.cantidad
    from (select producto_id, sum(cantidad) as cantidad from public.pedido_items
          where pedido_id = p_id group by producto_id) s
    where s.producto_id = pr.id;
  end if;
  update public.pedidos set estado = p_estado where id = p_id;
  return (select to_jsonb(p) from public.pedidos p where p.id = p_id);
end $$;

-- ---------- Seguridad por filas (RLS) ----------
alter table public.perfiles     enable row level security;
alter table public.productos    enable row level security;
alter table public.cupones      enable row level security;
alter table public.pedidos      enable row level security;
alter table public.pedido_items enable row level security;
alter table public.opiniones    enable row level security;

drop policy if exists "perfil propio o admin" on public.perfiles;
create policy "perfil propio o admin" on public.perfiles
  for select using (id = auth.uid() or public.es_admin());

drop policy if exists "productos visibles" on public.productos;
create policy "productos visibles" on public.productos
  for select using (true);

drop policy if exists "admin edita productos" on public.productos;
create policy "admin edita productos" on public.productos
  for update using (public.es_admin()) with check (public.es_admin());

drop policy if exists "cupones destacados o admin" on public.cupones;
create policy "cupones destacados o admin" on public.cupones
  for select using ((activo and destacado) or public.es_admin());

drop policy if exists "admin crea cupones" on public.cupones;
create policy "admin crea cupones" on public.cupones
  for insert with check (public.es_admin());

drop policy if exists "admin edita cupones" on public.cupones;
create policy "admin edita cupones" on public.cupones
  for update using (public.es_admin()) with check (public.es_admin());

drop policy if exists "pedidos propios o admin" on public.pedidos;
create policy "pedidos propios o admin" on public.pedidos
  for select using (usuario_id = auth.uid() or public.es_admin());

drop policy if exists "items de pedidos visibles" on public.pedido_items;
create policy "items de pedidos visibles" on public.pedido_items
  for select using (exists (
    select 1 from public.pedidos p
    where p.id = pedido_id and (p.usuario_id = auth.uid() or public.es_admin())));

drop policy if exists "opiniones visibles" on public.opiniones;
create policy "opiniones visibles" on public.opiniones
  for select using (visible or usuario_id = auth.uid() or public.es_admin());

drop policy if exists "admin modera opiniones" on public.opiniones;
create policy "admin modera opiniones" on public.opiniones
  for update using (public.es_admin()) with check (public.es_admin());

-- ---------- Permisos de las funciones ----------
revoke all on function public.crear_pedido(jsonb, text, text, text, text, boolean, text) from public;
revoke all on function public.actualizar_estado(bigint, text) from public;
revoke all on function public.mis_sellos() from public;
revoke all on function public.sellos_de(uuid) from public;
revoke all on function public.descuento_cupon(text, numeric, numeric, text) from public;
revoke all on function public.validar_cupon(text, numeric, text) from public;
revoke all on function public.seguir_pedido(text, text) from public;
revoke all on function public.opinar(bigint, int, text) from public;
revoke execute on function public.sellos_de(uuid) from anon, authenticated;
revoke execute on function public.descuento_cupon(text, numeric, numeric, text) from anon, authenticated;
grant execute on function public.crear_pedido(jsonb, text, text, text, text, boolean, text) to anon, authenticated;
grant execute on function public.validar_cupon(text, numeric, text) to anon, authenticated;
grant execute on function public.seguir_pedido(text, text) to anon, authenticated;
grant execute on function public.opinar(bigint, int, text) to authenticated;
grant execute on function public.actualizar_estado(bigint, text) to authenticated;
grant execute on function public.mis_sellos() to anon, authenticated;
grant execute on function public.es_admin() to anon, authenticated;

-- ---------- Productos iniciales ----------
insert into public.productos (id, nombre, descripcion, precio, unidades, imagen, octogonos, alergenos, stock, activo, orden) values
  ('chocolate', 'Pasankalla de chocolate', 'Pasankalla bañada en cobertura de chocolate bitter. Bolsita de 40 g.', 2.00, 1, 'img/chocolate.jpg', '{azucar,grasas}', 'Contiene leche.', 60, true, 1),
  ('canela', 'Pasankalla de canela y chancaca', 'Con miel de chancaca y canela. Bolsita de 40 g.', 2.00, 1, 'img/canela.jpg', '{azucar}', '', 45, true, 2),
  ('mani', 'Pasankalla con maní', 'Con maní tostado y un baño ligero de azúcar. Bolsita de 40 g.', 2.00, 1, 'img/mani.jpg', '{azucar}', 'Contiene maní.', 45, true, 3),
  ('pack3', 'Pack de 3 sabores', 'Tres bolsitas de 40 g. Ármalo con los sabores que quieras.', 5.50, 3, 'img/packs.jpg', '{azucar,grasas}', 'Puede contener leche y maní.', 20, true, 4),
  ('navideno', 'Pack navideño', 'Los tres sabores con tarjeta y lazo para regalar. Solo en diciembre.', 7.00, 3, 'img/packs.jpg', '{azucar,grasas}', 'Contiene leche y maní.', 15, true, 5),
  ('fiesta', 'Pack fiesta (10 bolsitas)', 'Diez bolsitas de 40 g para cumpleaños y reuniones. Ármalo a tu gusto.', 18.00, 10, 'img/packs.jpg', '{azucar,grasas}', 'Puede contener leche y maní.', 10, true, 6)
on conflict (id) do nothing;

-- ---------- Cupones iniciales ----------
insert into public.cupones (codigo, descripcion, tipo, valor, minimo, vence, max_usos, una_vez_por_celular, destacado, activo) values
  ('BIENVENIDA', 'S/ 1.00 de descuento en tu primera compra', 'monto', 1.00, 2.00, null, null, true, false, true),
  ('ADIVINA', 'Premio del juego «Adivina el sabor»: S/ 0.50 de descuento', 'monto', 0.50, 2.00, null, null, true, false, true),
  ('PUNO10', '10 % de descuento en compras desde S/ 10', 'porcentaje', 10, 10.00, '2027-01-31', 100, true, true, true)
on conflict (codigo) do nothing;

-- ---------- Convertir tu cuenta en administrador ----------
-- 1) Regístrate en la página con tu correo.
-- 2) Cambia el correo y ejecuta solo esta línea:
-- update public.perfiles set rol = 'admin' where id = (select id from auth.users where email = 'tu-correo@ejemplo.com');
