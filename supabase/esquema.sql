-- =====================================================================
--  HANKANTI · Esquema para Supabase
--  Cómo usarlo: Supabase > SQL Editor > New query > pegar todo > Run.
--  Se puede ejecutar más de una vez sin perder datos.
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

create table if not exists public.pedido_items (
  id          bigint generated always as identity primary key,
  pedido_id   bigint not null references public.pedidos(id) on delete cascade,
  producto_id text not null references public.productos(id),
  nombre      text not null,
  precio      numeric(8,2) not null,
  cantidad    int not null check (cantidad between 1 and 50),
  unidades    int not null default 1
);

create index if not exists pedidos_usuario_idx on public.pedidos(usuario_id);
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

-- ---------- Crear pedido (valida precios, stock y premio en el servidor) ----------
create or replace function public.crear_pedido(
  p_items jsonb, p_nombre text, p_telefono text, p_entrega text,
  p_nota text default '', p_canje boolean default false
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_item record;
  v_prod public.productos%rowtype;
  v_subtotal numeric(8,2) := 0;
  v_desc numeric(8,2) := 0;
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

  -- Agrupa y valida cada producto (bloquea la fila para evitar sobreventa)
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
    v_desc := least(2.00, v_subtotal);
  end if;

  insert into public.pedidos (usuario_id, cliente_nombre, cliente_telefono, entrega, nota,
                              subtotal, descuento, total, canje)
  values (v_uid, trim(p_nombre), v_tel, trim(p_entrega), nullif(trim(coalesce(p_nota, '')), ''),
          v_subtotal, v_desc, v_subtotal - v_desc, coalesce(p_canje, false))
  returning id into v_id;

  update public.pedidos set codigo = 'HK-' || lpad(v_id::text, 4, '0') where id = v_id;

  for v_item in
    select x->>'id' as id, sum((x->>'cantidad')::int) as cantidad
    from jsonb_array_elements(p_items) x group by x->>'id'
  loop
    insert into public.pedido_items (pedido_id, producto_id, nombre, precio, cantidad, unidades)
    select v_id, p.id, p.nombre, p.precio, v_item.cantidad, p.unidades
    from public.productos p where p.id = v_item.id;
    update public.productos set stock = stock - v_item.cantidad where id = v_item.id;
  end loop;

  return (
    select to_jsonb(pe) || jsonb_build_object('items', coalesce(
      (select jsonb_agg(to_jsonb(i) order by i.id) from public.pedido_items i where i.pedido_id = pe.id), '[]'::jsonb))
    from public.pedidos pe where pe.id = v_id
  );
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
    update public.productos pr set stock = pr.stock + i.cantidad
    from public.pedido_items i where i.pedido_id = p_id and i.producto_id = pr.id;
  end if;
  update public.pedidos set estado = p_estado where id = p_id;
  return (select to_jsonb(p) from public.pedidos p where p.id = p_id);
end $$;

-- ---------- Seguridad por filas (RLS) ----------
alter table public.perfiles     enable row level security;
alter table public.productos    enable row level security;
alter table public.pedidos      enable row level security;
alter table public.pedido_items enable row level security;

drop policy if exists "perfil propio o admin" on public.perfiles;
create policy "perfil propio o admin" on public.perfiles
  for select using (id = auth.uid() or public.es_admin());

drop policy if exists "productos visibles" on public.productos;
create policy "productos visibles" on public.productos
  for select using (true);

drop policy if exists "admin edita productos" on public.productos;
create policy "admin edita productos" on public.productos
  for update using (public.es_admin()) with check (public.es_admin());

drop policy if exists "pedidos propios o admin" on public.pedidos;
create policy "pedidos propios o admin" on public.pedidos
  for select using (usuario_id = auth.uid() or public.es_admin());

drop policy if exists "items de pedidos visibles" on public.pedido_items;
create policy "items de pedidos visibles" on public.pedido_items
  for select using (exists (
    select 1 from public.pedidos p
    where p.id = pedido_id and (p.usuario_id = auth.uid() or public.es_admin())));

-- Permisos de las funciones
revoke all on function public.crear_pedido(jsonb, text, text, text, text, boolean) from public;
revoke all on function public.actualizar_estado(bigint, text) from public;
revoke all on function public.mis_sellos() from public;
revoke all on function public.sellos_de(uuid) from public;
revoke execute on function public.sellos_de(uuid) from anon, authenticated;
grant execute on function public.crear_pedido(jsonb, text, text, text, text, boolean) to anon, authenticated;
grant execute on function public.actualizar_estado(bigint, text) to authenticated;
grant execute on function public.mis_sellos() to anon, authenticated;
grant execute on function public.es_admin() to anon, authenticated;

-- ---------- Productos iniciales ----------
insert into public.productos (id, nombre, descripcion, precio, unidades, imagen, octogonos, alergenos, stock, activo, orden) values
  ('chocolate', 'Pasankalla de chocolate', 'Pasankalla bañada en cobertura de chocolate bitter. Bolsita de 40 g.', 2.00, 1, 'img/chocolate.jpg', '{azucar,grasas}', 'Contiene leche.', 60, true, 1),
  ('canela', 'Pasankalla de canela y chancaca', 'Con miel de chancaca y canela. Bolsita de 40 g.', 2.00, 1, 'img/canela.jpg', '{azucar}', '', 45, true, 2),
  ('mani', 'Pasankalla con maní', 'Con maní tostado y un baño ligero de azúcar. Bolsita de 40 g.', 2.00, 1, 'img/mani.jpg', '{azucar}', 'Contiene maní.', 45, true, 3),
  ('pack3', 'Pack de 3 sabores', 'Una bolsita de cada sabor: chocolate, canela y chancaca, y maní.', 5.50, 3, 'img/packs.jpg', '{azucar,grasas}', 'Contiene leche y maní.', 20, true, 4),
  ('navideno', 'Pack navideño', 'Los tres sabores con tarjeta y lazo para regalar. Solo en diciembre.', 7.00, 3, 'img/packs.jpg', '{azucar,grasas}', 'Contiene leche y maní.', 15, true, 5),
  ('fiesta', 'Pack fiesta (10 bolsitas)', 'Diez bolsitas surtidas para cumpleaños y reuniones.', 18.00, 10, 'img/packs.jpg', '{azucar,grasas}', 'Contiene leche y maní.', 10, true, 6)
on conflict (id) do nothing;

-- ---------- Convertir tu cuenta en administrador ----------
-- 1) Regístrate en la página con tu correo.
-- 2) Cambia el correo y ejecuta solo esta línea:
-- update public.perfiles set rol = 'admin' where id = (select id from auth.users where email = 'tu-correo@ejemplo.com');
