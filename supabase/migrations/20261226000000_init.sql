-- Vestia (TiendaWeb) · esquema inicial en el proyecto Supabase compartido con Cenit
-- Ejecutar una sola vez en el SQL Editor del proyecto compartido (fnnsksnzrxixmrupfnlx)
-- o con `supabase db push` después de `supabase link`.
-- Todas las tablas, funciones, triggers, índices y políticas usan el prefijo vestia_
-- para convivir con Cenit (que usa este proyecto para Storage, bucket CenIT).
-- El catálogo inicial está en supabase/seed.sql.
-- Cupones: la tabla y la lógica de `vestia_create_order` se conservan para el futuro,
-- aunque la tienda no muestra cupones por ahora y el seed no crea cupones activos.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Utilidades generales
-- ---------------------------------------------------------------------------

create or replace function public.vestia_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Perfiles y administradores
-- ---------------------------------------------------------------------------

create table if not exists public.vestia_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists vestia_profiles_set_updated_at on public.vestia_profiles;
create trigger vestia_profiles_set_updated_at
before update on public.vestia_profiles
for each row execute function public.vestia_set_updated_at();

alter table public.vestia_profiles enable row level security;

drop policy if exists "vestia_profiles_select_own" on public.vestia_profiles;
create policy "vestia_profiles_select_own"
on public.vestia_profiles for select
to authenticated
using (auth.uid() = id);

drop policy if exists "vestia_profiles_update_own" on public.vestia_profiles;
create policy "vestia_profiles_update_own"
on public.vestia_profiles for update
to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

create or replace function public.vestia_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.vestia_profiles (id, full_name, email, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.email,
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = coalesce(public.vestia_profiles.full_name, excluded.full_name),
        avatar_url = coalesce(public.vestia_profiles.avatar_url, excluded.avatar_url);
  return new;
end;
$$;

drop trigger if exists vestia_on_auth_user_created on auth.users;
create trigger vestia_on_auth_user_created
after insert on auth.users
for each row execute function public.vestia_handle_new_user();

create table if not exists public.vestia_admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.vestia_admin_users enable row level security;

-- Devuelve true para usuarios listados en admin_users o con
-- app_metadata.role = 'admin' en su token.
create or replace function public.vestia_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, auth, pg_temp
as $$
  select auth.uid() is not null
    and (
      exists (select 1 from public.vestia_admin_users a where a.user_id = auth.uid())
      or coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false)
    );
$$;

revoke all on function public.vestia_is_admin() from public;
grant execute on function public.vestia_is_admin() to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Configuración de la tienda (editable por administradores)
-- ---------------------------------------------------------------------------

create table if not exists public.vestia_settings (
  id text primary key check (id = 'store'),
  free_shipping_from numeric(10, 2) not null default 40.00 check (free_shipping_from >= 0),
  shipping_cost numeric(10, 2) not null default 4.90 check (shipping_cost >= 0),
  updated_at timestamptz not null default now()
);

insert into public.vestia_settings (id, free_shipping_from, shipping_cost)
values ('store', 40.00, 4.90)
on conflict (id) do nothing;

drop trigger if exists vestia_settings_set_updated_at on public.vestia_settings;
create trigger vestia_settings_set_updated_at
before update on public.vestia_settings
for each row execute function public.vestia_set_updated_at();

alter table public.vestia_settings enable row level security;

drop policy if exists "vestia_settings_read_public" on public.vestia_settings;
create policy "vestia_settings_read_public"
on public.vestia_settings for select
to anon, authenticated
using (true);

drop policy if exists "vestia_settings_admin_write" on public.vestia_settings;
create policy "vestia_settings_admin_write"
on public.vestia_settings for all
to authenticated
using (public.vestia_is_admin())
with check (public.vestia_is_admin());

-- ---------------------------------------------------------------------------
-- Catálogo
-- ---------------------------------------------------------------------------

create table if not exists public.vestia_products (
  id text primary key,
  name text not null,
  category text not null check (category in ('Mujer', 'Calzado', 'Accesorios')),
  price numeric(10, 2) not null check (price >= 0),
  old_price numeric(10, 2) check (old_price is null or old_price >= price),
  rating numeric(2, 1) not null default 0 check (rating >= 0 and rating <= 5),
  reviews integer not null default 0 check (reviews >= 0),
  art text not null default 'dress',
  tile text not null default '#f3f0ea',
  description text not null default '',
  colors jsonb not null default '[]'::jsonb,
  sizes text[] not null default array['Único'],
  deal boolean not null default false,
  stock_left integer check (stock_left is null or stock_left >= 0),
  collection text check (collection in ('nueva', 'esencial')),
  sort_order integer not null default 0,
  image_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vestia_products_colors_array check (jsonb_typeof(colors) = 'array'),
  constraint vestia_products_sizes_nonempty check (cardinality(sizes) > 0)
);

create index if not exists vestia_products_category_idx on public.vestia_products (category) where is_active;

drop trigger if exists vestia_products_set_updated_at on public.vestia_products;
create trigger vestia_products_set_updated_at
before update on public.vestia_products
for each row execute function public.vestia_set_updated_at();

alter table public.vestia_products enable row level security;

drop policy if exists "vestia_products_read_public" on public.vestia_products;
create policy "vestia_products_read_public"
on public.vestia_products for select
to anon, authenticated
using (is_active or public.vestia_is_admin());

drop policy if exists "vestia_products_insert_admin" on public.vestia_products;
create policy "vestia_products_insert_admin"
on public.vestia_products for insert
to authenticated
with check (public.vestia_is_admin());

drop policy if exists "vestia_products_update_admin" on public.vestia_products;
create policy "vestia_products_update_admin"
on public.vestia_products for update
to authenticated
using (public.vestia_is_admin())
with check (public.vestia_is_admin());

drop policy if exists "vestia_products_delete_admin" on public.vestia_products;
create policy "vestia_products_delete_admin"
on public.vestia_products for delete
to authenticated
using (public.vestia_is_admin());

-- Variantes por color/talla (stock futuro por variante; el catálogo actual
-- usa las listas colors/sizes del producto).
create table if not exists public.vestia_product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id text not null references public.vestia_products(id) on delete cascade,
  color_name text,
  size text,
  stock integer not null default 0 check (stock >= 0),
  sku text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, color_name, size)
);

create index if not exists vestia_product_variants_product_idx on public.vestia_product_variants (product_id);

drop trigger if exists vestia_product_variants_set_updated_at on public.vestia_product_variants;
create trigger vestia_product_variants_set_updated_at
before update on public.vestia_product_variants
for each row execute function public.vestia_set_updated_at();

alter table public.vestia_product_variants enable row level security;

drop policy if exists "vestia_variants_read_public" on public.vestia_product_variants;
create policy "vestia_variants_read_public"
on public.vestia_product_variants for select
to anon, authenticated
using (true);

drop policy if exists "vestia_variants_write_admin" on public.vestia_product_variants;
create policy "vestia_variants_write_admin"
on public.vestia_product_variants for all
to authenticated
using (public.vestia_is_admin())
with check (public.vestia_is_admin());

-- ---------------------------------------------------------------------------
-- Cupones y favoritos
-- ---------------------------------------------------------------------------

create table if not exists public.vestia_coupons (
  code text primary key check (code = upper(code) and code ~ '^[A-Z0-9_-]{2,32}$'),
  percent integer not null check (percent between 1 and 100),
  label text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists vestia_coupons_set_updated_at on public.vestia_coupons;
create trigger vestia_coupons_set_updated_at
before update on public.vestia_coupons
for each row execute function public.vestia_set_updated_at();

alter table public.vestia_coupons enable row level security;

drop policy if exists "vestia_coupons_read_public" on public.vestia_coupons;
create policy "vestia_coupons_read_public"
on public.vestia_coupons for select
to anon, authenticated
using (active or public.vestia_is_admin());

drop policy if exists "vestia_coupons_write_admin" on public.vestia_coupons;
create policy "vestia_coupons_write_admin"
on public.vestia_coupons for all
to authenticated
using (public.vestia_is_admin())
with check (public.vestia_is_admin());

create table if not exists public.vestia_favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id text not null references public.vestia_products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

alter table public.vestia_favorites enable row level security;

drop policy if exists "vestia_favorites_select_own" on public.vestia_favorites;
create policy "vestia_favorites_select_own"
on public.vestia_favorites for select
to authenticated
using (auth.uid() = user_id);

drop policy if exists "vestia_favorites_insert_own" on public.vestia_favorites;
create policy "vestia_favorites_insert_own"
on public.vestia_favorites for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "vestia_favorites_delete_own" on public.vestia_favorites;
create policy "vestia_favorites_delete_own"
on public.vestia_favorites for delete
to authenticated
using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Suscriptores de ofertas (newsletter)
-- ---------------------------------------------------------------------------

create table if not exists public.vestia_newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  user_id uuid references auth.users(id) on delete set null,
  source text not null default 'web',
  status text not null default 'subscribed' check (status in ('subscribed', 'unsubscribed')),
  unsubscribe_token uuid not null unique default gen_random_uuid(),
  subscribed_at timestamptz not null default now(),
  unsubscribed_at timestamptz,
  welcome_email_sent_at timestamptz,
  welcome_email_id text,
  updated_at timestamptz not null default now()
);

drop trigger if exists vestia_newsletter_subscribers_set_updated_at on public.vestia_newsletter_subscribers;
create trigger vestia_newsletter_subscribers_set_updated_at
before update on public.vestia_newsletter_subscribers
for each row execute function public.vestia_set_updated_at();

alter table public.vestia_newsletter_subscribers enable row level security;

drop policy if exists "vestia_newsletter_admin_read" on public.vestia_newsletter_subscribers;
create policy "vestia_newsletter_admin_read"
on public.vestia_newsletter_subscribers for select
to authenticated
using (public.vestia_is_admin());

-- Alta o reactivación desde la web. Devuelve solo el estado, nunca el token.
create or replace function public.vestia_subscribe_newsletter(p_email text, p_source text default 'web')
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if v_email = '' or length(v_email) > 254 or v_email !~* '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then
    raise exception 'invalid_email';
  end if;

  insert into public.vestia_newsletter_subscribers (email, user_id, source, status, unsubscribed_at, subscribed_at)
  values (
    v_email,
    auth.uid(),
    left(coalesce(nullif(btrim(coalesce(p_source, '')), ''), 'web'), 40),
    'subscribed',
    null,
    now()
  )
  on conflict (email) do update
    set status = 'subscribed',
        unsubscribed_at = null,
        user_id = coalesce(public.vestia_newsletter_subscribers.user_id, excluded.user_id),
        source = excluded.source,
        subscribed_at = case
          when public.vestia_newsletter_subscribers.status = 'unsubscribed' then now()
          else public.vestia_newsletter_subscribers.subscribed_at
        end;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.vestia_subscribe_newsletter(text, text) from public;
grant execute on function public.vestia_subscribe_newsletter(text, text) to anon, authenticated, service_role;

create or replace function public.vestia_unsubscribe_newsletter(p_token uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_updated integer;
begin
  if p_token is null then
    return false;
  end if;

  update public.vestia_newsletter_subscribers
     set status = 'unsubscribed',
         unsubscribed_at = now()
   where unsubscribe_token = p_token
     and status = 'subscribed';
  get diagnostics v_updated = row_count;

  -- Si ya estaba dada de baja, también se considera éxito.
  if v_updated = 0 then
    return exists (
      select 1 from public.vestia_newsletter_subscribers
       where unsubscribe_token = p_token
    );
  end if;

  return true;
end;
$$;

revoke all on function public.vestia_unsubscribe_newsletter(uuid) from public;
grant execute on function public.vestia_unsubscribe_newsletter(uuid) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Pedidos
-- ---------------------------------------------------------------------------

create table if not exists public.vestia_orders (
  id uuid primary key default gen_random_uuid(),
  number text not null unique check (number ~ '^VST-[0-9]{6}-[0-9]{4}$'),
  user_id uuid references auth.users(id) on delete set null,
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'preparing', 'shipped', 'delivered', 'cancelled')),
  payment_method text not null default 'contra_entrega'
    check (payment_method in ('contra_entrega')),
  payment_status text not null default 'pending'
    check (payment_status in ('pending', 'paid')),
  customer_name text not null,
  customer_phone text not null,
  customer_email text not null,
  province text not null,
  district text not null,
  corregimiento text not null default '',
  address text not null,
  reference text not null,
  notes text not null default '',
  subtotal numeric(10, 2) not null check (subtotal >= 0),
  discount numeric(10, 2) not null default 0 check (discount >= 0),
  coupon_code text,
  shipping numeric(10, 2) not null default 0 check (shipping >= 0),
  total numeric(10, 2) not null check (total >= 0),
  currency text not null default 'USD' check (currency = 'USD'),
  confirmation_email_sent_at timestamptz,
  confirmation_email_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists vestia_orders_user_id_idx on public.vestia_orders (user_id);
create index if not exists vestia_orders_email_idx on public.vestia_orders (lower(customer_email));
create index if not exists vestia_orders_created_at_idx on public.vestia_orders (created_at desc);

drop trigger if exists vestia_orders_set_updated_at on public.vestia_orders;
create trigger vestia_orders_set_updated_at
before update on public.vestia_orders
for each row execute function public.vestia_set_updated_at();

alter table public.vestia_orders enable row level security;

drop policy if exists "vestia_orders_select_own_or_admin" on public.vestia_orders;
create policy "vestia_orders_select_own_or_admin"
on public.vestia_orders for select
to authenticated
using (
  public.vestia_is_admin()
  or user_id = auth.uid()
  or (
    auth.uid() is not null
    and lower(customer_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  )
);

drop policy if exists "vestia_orders_admin_update" on public.vestia_orders;
create policy "vestia_orders_admin_update"
on public.vestia_orders for update
to authenticated
using (public.vestia_is_admin())
with check (public.vestia_is_admin());

create table if not exists public.vestia_order_items (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.vestia_orders(id) on delete cascade,
  product_id text references public.vestia_products(id) on delete set null,
  name text not null,
  variant text not null,
  size text not null,
  color text not null,
  qty integer not null check (qty between 1 and 20),
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  line_total numeric(10, 2) not null check (line_total >= 0),
  created_at timestamptz not null default now()
);

create index if not exists vestia_order_items_order_id_idx on public.vestia_order_items (order_id);

alter table public.vestia_order_items enable row level security;

drop policy if exists "vestia_order_items_select_own_or_admin" on public.vestia_order_items;
create policy "vestia_order_items_select_own_or_admin"
on public.vestia_order_items for select
to authenticated
using (
  exists (
    select 1
      from public.vestia_orders o
     where o.id = vestia_order_items.order_id
  )
);

-- Pedido contra entrega creado desde la web. Calcula precios, descuento y
-- envío en el servidor a partir del catálogo real (no confía en totales del
-- cliente) y permite pedidos de invitado (user_id = null).
create or replace function public.vestia_create_order(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_free_shipping_from numeric(10, 2) := 40.00;
  v_shipping_cost numeric(10, 2) := 4.90;

  v_uid uuid := auth.uid();
  v_customer jsonb := coalesce(p_payload -> 'customer', '{}'::jsonb);
  v_items jsonb := coalesce(p_payload -> 'items', '[]'::jsonb);

  v_name text := btrim(coalesce(v_customer ->> 'name', ''));
  v_phone text := btrim(coalesce(v_customer ->> 'phone', ''));
  v_phone_digits text;
  v_email text := lower(btrim(coalesce(v_customer ->> 'email', '')));
  v_province text := btrim(coalesce(v_customer ->> 'province', ''));
  v_district text := btrim(coalesce(v_customer ->> 'district', ''));
  v_corregimiento text := btrim(coalesce(v_customer ->> 'corregimiento', ''));
  v_address text := btrim(coalesce(v_customer ->> 'address', ''));
  v_reference text := btrim(coalesce(v_customer ->> 'reference', ''));
  v_notes text := btrim(coalesce(v_customer ->> 'notes', ''));
  v_coupon text := upper(btrim(coalesce(p_payload ->> 'coupon', '')));

  v_item jsonb;
  v_product public.vestia_products%rowtype;
  v_qty integer;
  v_size text;
  v_color text;
  v_line_total numeric(10, 2);
  v_items_out jsonb := '[]'::jsonb;
  v_subtotal numeric(10, 2) := 0;
  v_percent integer := 0;
  v_discounted numeric(10, 2);
  v_discount numeric(10, 2) := 0;
  v_shipping numeric(10, 2);
  v_total numeric(10, 2);

  v_now timestamptz := now();
  v_stamp text;
  v_number text;
  v_order_id uuid;
  v_attempt integer;
begin
  -- Configuración vigente de envío (la gestiona el administrador en vestia_settings).
  select
    coalesce((select free_shipping_from from public.vestia_settings where id = 'store'), 40.00),
    coalesce((select shipping_cost from public.vestia_settings where id = 'store'), 4.90)
  into v_free_shipping_from, v_shipping_cost;

  -- Validación de datos de contacto y entrega
  if length(v_name) < 3 or length(v_name) > 120 then
    raise exception 'invalid_name';
  end if;

  v_phone_digits := regexp_replace(v_phone, '\D', '', 'g');
  if left(v_phone_digits, 3) = '507' then
    v_phone_digits := substr(v_phone_digits, 4);
  end if;
  if v_phone_digits !~ '^[2-8][0-9]{7}$' or length(v_phone) > 30 then
    raise exception 'invalid_phone';
  end if;

  if length(v_email) > 254 or v_email !~* '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then
    raise exception 'invalid_email';
  end if;

  if v_province = '' or length(v_province) > 100 then
    raise exception 'invalid_province';
  end if;
  if v_district = '' or length(v_district) > 100 then
    raise exception 'invalid_district';
  end if;
  if length(v_corregimiento) > 120 then
    raise exception 'invalid_corregimiento';
  end if;
  if length(v_address) < 10 or length(v_address) > 300 then
    raise exception 'invalid_address';
  end if;
  if length(v_reference) < 5 or length(v_reference) > 300 then
    raise exception 'invalid_reference';
  end if;
  if length(v_notes) > 1000 then
    v_notes := left(v_notes, 1000);
  end if;

  if jsonb_typeof(v_items) <> 'array' or jsonb_array_length(v_items) = 0 then
    raise exception 'empty_order';
  end if;
  if jsonb_array_length(v_items) > 50 then
    raise exception 'order_too_large';
  end if;

  -- Cupón vigente (se valida contra la base, no contra el código del cliente)
  if v_coupon <> '' then
    select percent
      into v_percent
      from public.vestia_coupons
     where code = v_coupon
       and active;
    if not found then
      raise exception 'invalid_coupon';
    end if;
  end if;

  -- Precios y totales calculados en el servidor
  for v_item in select * from jsonb_array_elements(v_items) loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'invalid_item';
    end if;

    v_qty := coalesce((v_item ->> 'qty')::integer, 0);
    if v_qty < 1 or v_qty > 10 then
      raise exception 'invalid_quantity';
    end if;

    select *
      into v_product
      from public.vestia_products
     where id = coalesce(v_item ->> 'productId', '')
       and is_active;
    if not found then
      raise exception 'product_unavailable:%', coalesce(v_item ->> 'productId', '');
    end if;

    v_size := coalesce(v_item ->> 'size', '');
    if not (v_size = any (v_product.sizes)) then
      raise exception 'invalid_size:%', v_product.id;
    end if;

    v_color := coalesce(v_item ->> 'color', '');
    if jsonb_array_length(v_product.colors) > 0 then
      if not exists (
        select 1
          from jsonb_array_elements(v_product.colors) c
         where c ->> 'name' = v_color
      ) then
        raise exception 'invalid_color:%', v_product.id;
      end if;
    else
      v_color := coalesce(nullif(v_color, ''), 'Único');
    end if;

    v_line_total := round(v_product.price * v_qty, 2);
    v_subtotal := round(v_subtotal + v_line_total, 2);

    v_items_out := v_items_out || jsonb_build_object(
      'productId', v_product.id,
      'name', v_product.name,
      'variant', v_color || ' · Talla ' || v_size,
      'size', v_size,
      'color', v_color,
      'qty', v_qty,
      'unitPrice', v_product.price,
      'lineTotal', v_line_total
    );
  end loop;

  if v_percent > 0 then
    v_discounted := round(v_subtotal * (100 - v_percent) / 100.0, 2);
    v_discount := round(v_subtotal - v_discounted, 2);
  else
    v_discounted := v_subtotal;
    v_discount := 0;
  end if;

  v_shipping := case
    when v_discounted = 0 or v_discounted >= v_free_shipping_from then 0
    else v_shipping_cost
  end;
  v_total := round(v_discounted + v_shipping, 2);

  -- Número de pedido VST-YYMMDD-XXXX con reintento si colisiona
  v_stamp := to_char(now() at time zone 'America/Panama', 'YYMMDD');
  for v_attempt in 1..10 loop
    v_number := 'VST-' || v_stamp || '-' || lpad((floor(random() * 9000) + 1000)::integer::text, 4, '0');
    begin
      insert into public.vestia_orders (
        number, user_id, customer_name, customer_phone, customer_email,
        province, district, corregimiento, address, reference, notes,
        subtotal, discount, coupon_code, shipping, total
      ) values (
        v_number, v_uid, v_name, v_phone, v_email,
        v_province, v_district, v_corregimiento, v_address, v_reference, v_notes,
        v_subtotal, v_discount, nullif(v_coupon, ''), v_shipping, v_total
      )
      returning id into v_order_id;
      exit;
    exception when unique_violation then
      if v_attempt = 10 then
        raise exception 'order_number_generation_failed';
      end if;
    end;
  end loop;

  if v_order_id is null then
    raise exception 'order_number_generation_failed';
  end if;

  insert into public.vestia_order_items (order_id, product_id, name, variant, size, color, qty, unit_price, line_total)
  select
    v_order_id,
    (elem ->> 'productId'),
    (elem ->> 'name'),
    (elem ->> 'variant'),
    (elem ->> 'size'),
    (elem ->> 'color'),
    (elem ->> 'qty')::integer,
    (elem ->> 'unitPrice')::numeric,
    (elem ->> 'lineTotal')::numeric
  from jsonb_array_elements(v_items_out) as elem;

  return jsonb_build_object(
    'id', v_order_id,
    'number', v_number,
    'createdAt', v_now,
    'subtotal', v_subtotal,
    'discount', v_discount,
    'coupon', nullif(v_coupon, ''),
    'freeShippingFrom', v_free_shipping_from,
    'shipping', v_shipping,
    'total', v_total,
    'payment', 'Contra entrega',
    'items', v_items_out
  );
end;
$$;

revoke all on function public.vestia_create_order(jsonb) from public;
grant execute on function public.vestia_create_order(jsonb) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Permisos explícitos para los roles de la API (RLS sigue aplicando)
-- ---------------------------------------------------------------------------

grant select on public.vestia_products, public.vestia_product_variants, public.vestia_coupons to anon, authenticated;
grant insert, update, delete on public.vestia_products, public.vestia_product_variants, public.vestia_coupons to authenticated;

grant select, update on public.vestia_profiles to authenticated;
grant select, insert, delete on public.vestia_favorites to authenticated;

grant select on public.vestia_settings to anon, authenticated;
grant insert, update, delete on public.vestia_settings to authenticated;

grant select, update on public.vestia_orders to authenticated;
grant select on public.vestia_order_items to authenticated;

grant select on public.vestia_newsletter_subscribers to authenticated;

-- ---------------------------------------------------------------------------
-- Storage: fotos de producto (bucket público de lectura, escritura solo admin)
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'vestia-products',
  'vestia-products',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
on conflict (id) do nothing;

drop policy if exists "vestia_products_public_read" on storage.objects;
create policy "vestia_products_public_read"
on storage.objects for select
to anon, authenticated
using (bucket_id = 'vestia-products');

drop policy if exists "vestia_products_admin_insert" on storage.objects;
create policy "vestia_products_admin_insert"
on storage.objects for insert
to authenticated
with check (bucket_id = 'vestia-products' and public.vestia_is_admin());

drop policy if exists "vestia_products_admin_update" on storage.objects;
create policy "vestia_products_admin_update"
on storage.objects for update
to authenticated
using (bucket_id = 'vestia-products' and public.vestia_is_admin())
with check (bucket_id = 'vestia-products' and public.vestia_is_admin());

drop policy if exists "vestia_products_admin_delete" on storage.objects;
create policy "vestia_products_admin_delete"
on storage.objects for delete
to authenticated
using (bucket_id = 'vestia-products' and public.vestia_is_admin());
