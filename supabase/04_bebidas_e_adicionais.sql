-- Bebidas + adicionais dos hambúrgueres. Rode no SQL Editor (uma vez).
insert into categories (id, name, position) values ('bebidas', 'Bebidas', 4);
insert into products (id, category_id, name, description, price, emoji, position) values
 ('b1','bebidas','Coca-Cola Lata','350 ml, gelada',6.00,'🥤',1),
 ('b2','bebidas','Guaraná Antarctica Lata','350 ml, gelada',6.00,'🥤',2),
 ('b3','bebidas','Suco de Laranja','500 ml, natural',9.00,'🧃',3),
 ('b4','bebidas','Água Mineral','500 ml, sem gás',4.00,'💧',4);

create table addons (id text primary key, name text not null, price numeric(10,2) not null check (price >= 0), available boolean not null default true, position int not null default 0);
alter table addons enable row level security;
create policy "ler" on addons for select using (true);
create policy "admin" on addons for all to authenticated using (is_admin()) with check (is_admin());
grant select on public.addons to anon, authenticated;
grant insert, update, delete on public.addons to authenticated;
insert into addons (id, name, price, position) values ('a1','Bacon extra',5.00,1), ('a2','Cheddar extra',3.00,2), ('a3','Hambúrguer extra',8.00,3), ('a4','Ovo',3.00,4);

alter table order_items add column addons jsonb not null default '[]';

-- create_order atualizado: agora aceita adicionais (só em hambúrgueres) e calcula o preço deles no servidor
create or replace function create_order(payload jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_fee numeric; v_sub numeric := 0; v_id bigint; v_token uuid; v_item jsonb; v_prod products; v_a addons; v_aid text; v_unit numeric; v_ad jsonb;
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
    v_unit := v_prod.price; v_ad := '[]'::jsonb;
    if jsonb_typeof(v_item->'addons') = 'array' and jsonb_array_length(v_item->'addons') > 0 then
      if v_prod.category_id is distinct from 'hamburgueres' or jsonb_array_length(v_item->'addons') > 10 then raise exception 'Adicionais inválidos.'; end if;
      for v_aid in select jsonb_array_elements_text(v_item->'addons') loop
        select * into v_a from addons where id = v_aid and available;
        if not found then raise exception 'Um dos adicionais não está disponível.'; end if;
        v_ad := v_ad || jsonb_build_object('id', v_a.id, 'name', v_a.name, 'price', v_a.price);
        v_unit := v_unit + v_a.price;
      end loop;
    end if;
    insert into order_items (order_id, product_id, name, unit_price, qty, addons) values (v_id, v_prod.id, v_prod.name, v_unit, (v_item->>'qty')::int, v_ad);
    v_sub := v_sub + v_unit * (v_item->>'qty')::int;
  end loop;
  if v_pay = 'cash' and v_change is not null and v_change < v_sub + v_fee then raise exception 'O troco deve ser maior ou igual ao total.'; end if;
  update orders set subtotal = v_sub, total = v_sub + v_fee, change_for = v_change where id = v_id;
  return jsonb_build_object('number', v_id, 'token', v_token, 'total', v_sub + v_fee);
end $$;
