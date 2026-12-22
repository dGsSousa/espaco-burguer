-- Espaço Burguer · estrutura do banco. Rode no Supabase: SQL Editor > New query > Run.
create extension if not exists pgcrypto;

create type order_status as enum ('awaiting_payment','received','preparing','out_for_delivery','delivered','cancelled');
create type payment_method as enum ('pix','cash','card');

-- Cardápio -------------------------------------------------------------
create table categories (id text primary key, name text not null, position int not null default 0, active boolean not null default true);
create table products (
  id text primary key,
  category_id text references categories(id) on delete set null,   -- nulo = só aparece no carrossel
  name text not null, description text not null default '',
  price numeric(10,2) not null check (price >= 0),
  image_url text, emoji text default '🍔',
  is_featured boolean not null default false, featured_bg text,
  available boolean not null default true,                         -- false = esgotado
  position int not null default 0
);
create table neighborhoods (name text primary key, fee numeric(10,2) not null check (fee >= 0), active boolean not null default true);
create table store_settings (id int primary key default 1 check (id = 1), is_open boolean not null default true, whatsapp text, lat double precision, lng double precision);

-- Equipe (você, cozinha, motoboys) -------------------------------------
create table staff (user_id uuid primary key references auth.users(id) on delete cascade, role text not null check (role in ('admin','kitchen','courier')));

-- Pedidos ----------------------------------------------------------------
create table orders (
  id bigint generated always as identity primary key,                -- número do pedido
  public_token uuid not null default gen_random_uuid() unique,       -- código secreto da tela de acompanhamento
  status order_status not null,
  customer_name text not null, customer_phone text not null,
  neighborhood text not null, street text not null, house_number text, complement text,
  lat double precision, lng double precision,
  payment payment_method not null, card_type text, change_for numeric(10,2),
  subtotal numeric(10,2) not null default 0, delivery_fee numeric(10,2) not null default 0, total numeric(10,2) not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), anonymized_at timestamptz
);
create table order_items (
  id bigint generated always as identity primary key,
  order_id bigint not null references orders(id) on delete cascade,
  product_id text, name text not null, unit_price numeric(10,2) not null, qty int not null check (qty > 0)
);
create index on orders (status, created_at desc);
create index on order_items (order_id);

create function touch_updated_at() returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
create trigger orders_touch before update on orders for each row execute function touch_updated_at();

-- Permissões -------------------------------------------------------------
create function is_staff() returns boolean language sql stable security definer set search_path = public
  as $$ select exists (select 1 from staff where user_id = auth.uid()) $$;
create function is_admin() returns boolean language sql stable security definer set search_path = public
  as $$ select exists (select 1 from staff where user_id = auth.uid() and role = 'admin') $$;

alter table categories enable row level security;  alter table products enable row level security;
alter table neighborhoods enable row level security; alter table store_settings enable row level security;
alter table staff enable row level security;       alter table orders enable row level security;
alter table order_items enable row level security;

-- Cardápio: qualquer pessoa lê; só admin altera
create policy "ler" on categories for select using (true);    create policy "admin" on categories for all to authenticated using (is_admin()) with check (is_admin());
create policy "ler" on products for select using (true);      create policy "admin" on products for all to authenticated using (is_admin()) with check (is_admin());
create policy "ler" on neighborhoods for select using (true); create policy "admin" on neighborhoods for all to authenticated using (is_admin()) with check (is_admin());
create policy "ler" on store_settings for select using (true);create policy "admin" on store_settings for all to authenticated using (is_admin()) with check (is_admin());
create policy "ver o próprio papel" on staff for select to authenticated using (user_id = auth.uid());
-- Pedidos: clientes NÃO acessam a tabela (só pelas funções abaixo); equipe lê e atualiza o status
create policy "equipe lê" on orders for select to authenticated using (is_staff());
create policy "equipe atualiza" on orders for update to authenticated using (is_staff()) with check (is_staff());
create policy "equipe lê" on order_items for select to authenticated using (is_staff());

-- Criar pedido: o preço vem SEMPRE do banco, nunca do navegador -----------
create function create_order(payload jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_fee numeric; v_sub numeric := 0; v_id bigint; v_token uuid; v_item jsonb; v_prod products;
        v_pay payment_method := (payload->>'payment')::payment_method; v_change numeric := nullif(payload->>'change_for','')::numeric;
begin
  if not (select is_open from store_settings where id = 1) then raise exception 'A loja está fechada no momento.'; end if;
  if length(trim(coalesce(payload->>'name',''))) < 3 or length(regexp_replace(coalesce(payload->>'phone',''),'\D','','g')) not between 10 and 11
     or length(trim(coalesce(payload->>'street',''))) < 3 then raise exception 'Dados de entrega inválidos.'; end if;
  select fee into v_fee from neighborhoods where name = payload->>'neighborhood' and active;
  if v_fee is null then raise exception 'Bairro não atendido.'; end if;
  if jsonb_typeof(payload->'items') <> 'array' or jsonb_array_length(payload->'items') not between 1 and 50 then raise exception 'Sacola vazia.'; end if;

  insert into orders (status, customer_name, customer_phone, neighborhood, street, house_number, complement, lat, lng, payment, card_type, delivery_fee)
  values (case when v_pay = 'pix' then 'awaiting_payment'::order_status else 'received'::order_status end,
          trim(payload->>'name'), regexp_replace(payload->>'phone','\D','','g'), payload->>'neighborhood', trim(payload->>'street'),
          left(payload->>'number',10), left(payload->>'complement',80), (payload->>'lat')::float8, (payload->>'lng')::float8,
          v_pay, left(payload->>'card_type',20), v_fee)
  returning id, public_token into v_id, v_token;

  for v_item in select * from jsonb_array_elements(payload->'items') loop
    select * into v_prod from products where id = v_item->>'id' and available;
    if not found then raise exception 'Um dos itens não está disponível.'; end if;
    if (v_item->>'qty')::int not between 1 and 50 then raise exception 'Quantidade inválida.'; end if;
    insert into order_items (order_id, product_id, name, unit_price, qty) values (v_id, v_prod.id, v_prod.name, v_prod.price, (v_item->>'qty')::int);
    v_sub := v_sub + v_prod.price * (v_item->>'qty')::int;
  end loop;
  if v_pay = 'cash' and v_change is not null and v_change < v_sub + v_fee then raise exception 'O troco deve ser maior ou igual ao total.'; end if;
  update orders set subtotal = v_sub, total = v_sub + v_fee, change_for = v_change where id = v_id;
  return jsonb_build_object('number', v_id, 'token', v_token, 'total', v_sub + v_fee);
end $$;

-- Acompanhar pedido: só devolve status, nunca dados pessoais
create function get_order_status(p_token uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('number', id, 'status', status, 'total', total, 'payment', payment, 'updated_at', updated_at)
  from orders where public_token = p_token $$;

revoke execute on function create_order(jsonb), get_order_status(uuid) from public;
grant execute on function create_order(jsonb), get_order_status(uuid) to anon, authenticated;

-- Privacidade: apaga dados pessoais de pedidos antigos (agende com pg_cron; ver README)
create function anonymize_old_orders(days int default 30) returns void language sql security definer set search_path = public as $$
  update orders set customer_name = '(removido)', customer_phone = '', street = '(removido)', house_number = null, complement = null,
         lat = null, lng = null, anonymized_at = now()
  where created_at < now() - make_interval(days => days) and anonymized_at is null and status in ('delivered','cancelled') $$;
revoke execute on function anonymize_old_orders(int) from public, anon, authenticated;

-- Fotos dos produtos (bucket público; só admin envia) e tempo real para a equipe
insert into storage.buckets (id, name, public) values ('product-images','product-images', true) on conflict do nothing;
create policy "fotos: leitura pública" on storage.objects for select using (bucket_id = 'product-images');
create policy "fotos: admin gerencia" on storage.objects for all to authenticated using (bucket_id = 'product-images' and is_admin()) with check (bucket_id = 'product-images' and is_admin());
alter publication supabase_realtime add table orders;
