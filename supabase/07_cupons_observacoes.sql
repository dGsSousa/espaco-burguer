-- 07 · Observações por item/pedido e cupons de desconto. Rode uma vez no SQL Editor (depois do 06).
-- Os cupons de exemplo abaixo já vêm DESATIVADOS: ative/edite em Painel > Cupons quando for usar.

-- Observações ---------------------------------------------------------------
alter table orders add column if not exists note text;
alter table order_items add column if not exists note text;

-- Cupons ---------------------------------------------------------------------
create table if not exists coupons (
  id text primary key check (id = upper(id)),
  description text not null default '',
  discount_type text not null check (discount_type in ('percent','fixed','free_delivery')),
  discount_value numeric(10,2) not null default 0 check (discount_value >= 0),
  min_subtotal numeric(10,2) not null default 0 check (min_subtotal >= 0),
  max_uses int check (max_uses is null or max_uses > 0),
  used_count int not null default 0,
  starts_at timestamptz,
  expires_at timestamptz,
  active boolean not null default false,
  created_at timestamptz not null default now(),
  check (discount_type <> 'percent' or discount_value <= 100)
);
alter table coupons enable row level security;
create policy "admin" on coupons for all to authenticated using (is_admin()) with check (is_admin());
grant select, insert, update, delete on public.coupons to authenticated;

alter table orders add column if not exists coupon_code text;
alter table orders add column if not exists discount numeric(10,2) not null default 0;

-- Regra única de validação (usada pela prévia no checkout e pelo pedido no servidor)
create or replace function coupon_check(p_code text, p_subtotal numeric, p_fee numeric) returns jsonb
language plpgsql stable set search_path = public as $$
declare c coupons; v_code text := upper(trim(coalesce(p_code,''))); v_disc numeric; v_fee numeric := greatest(coalesce(p_fee,0),0); v_sub numeric := greatest(coalesce(p_subtotal,0),0);
begin
  if v_code = '' then return jsonb_build_object('ok', false, 'error', 'Informe um código de cupom.'); end if;
  select * into c from coupons where id = v_code;
  if not found or not c.active then return jsonb_build_object('ok', false, 'error', 'Cupom inválido ou indisponível.'); end if;
  if c.starts_at is not null and now() < c.starts_at then return jsonb_build_object('ok', false, 'error', 'Este cupom ainda não está valendo.'); end if;
  if c.expires_at is not null and now() > c.expires_at then return jsonb_build_object('ok', false, 'error', 'Este cupom expirou.'); end if;
  if c.max_uses is not null and c.used_count >= c.max_uses then return jsonb_build_object('ok', false, 'error', 'Este cupom atingiu o limite de usos.'); end if;
  if v_sub < c.min_subtotal then
    return jsonb_build_object('ok', false, 'error', 'Cupom válido para produtos a partir de R$ ' || replace(to_char(c.min_subtotal, 'FM999990.00'), '.', ',') || '.');
  end if;
  v_disc := case c.discount_type
    when 'percent' then round(v_sub * c.discount_value / 100, 2)
    when 'fixed' then c.discount_value
    when 'free_delivery' then v_fee
  end;
  v_disc := least(coalesce(v_disc,0), v_sub + v_fee);
  return jsonb_build_object('ok', true, 'code', c.id, 'description', c.description, 'discount', v_disc, 'type', c.discount_type, 'value', c.discount_value);
end $$;
revoke execute on function coupon_check(text, numeric, numeric) from public, anon, authenticated;

-- Prévia pública para o cliente (só devolve o efeito do cupom, nunca a lista de cupons)
create or replace function coupon_preview(p_code text, p_subtotal numeric, p_fee numeric default 0) returns jsonb
language sql stable security definer set search_path = public as $$ select coupon_check(p_code, p_subtotal, p_fee) $$;
revoke execute on function coupon_preview(text, numeric, numeric) from public;
grant execute on function coupon_preview(text, numeric, numeric) to anon, authenticated;

-- create_order_core atualizado: observações + cupom recalculado no servidor
create or replace function create_order_core(payload jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_fee numeric; v_sub numeric := 0; v_id bigint; v_token uuid; v_item jsonb; v_prod products; v_a addons; v_aid text; v_unit numeric; v_ad jsonb;
        v_pay payment_method := (payload->>'payment')::payment_method; v_change numeric := nullif(payload->>'change_for','')::numeric;
        v_code text := upper(trim(coalesce(payload->>'coupon',''))); v_cp jsonb; v_disc numeric := 0; v_total numeric;
begin
  if not (select is_open from store_settings where id = 1) then raise exception 'A loja está fechada no momento.'; end if;
  if length(trim(coalesce(payload->>'name',''))) < 3 or length(regexp_replace(coalesce(payload->>'phone',''),'\D','','g')) not between 10 and 11
     or length(trim(coalesce(payload->>'street',''))) < 3 then raise exception 'Dados de entrega inválidos.'; end if;
  select fee into v_fee from neighborhoods where name = payload->>'neighborhood' and active;
  if v_fee is null then raise exception 'Bairro não atendido.'; end if;
  if jsonb_typeof(payload->'items') <> 'array' or jsonb_array_length(payload->'items') not between 1 and 50 then raise exception 'Sacola vazia.'; end if;

  insert into orders (status, customer_name, customer_phone, neighborhood, street, house_number, complement, lat, lng, payment, card_type, delivery_fee, note)
  values (case when v_pay = 'pix' then 'awaiting_payment'::order_status else 'received'::order_status end,
          trim(payload->>'name'), regexp_replace(payload->>'phone','\D','','g'), payload->>'neighborhood', trim(payload->>'street'),
          left(payload->>'number',10), left(payload->>'complement',80), (payload->>'lat')::float8, (payload->>'lng')::float8,
          v_pay, left(payload->>'card_type',20), v_fee, nullif(left(trim(coalesce(payload->>'note','')), 300), ''))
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
    insert into order_items (order_id, product_id, name, unit_price, qty, addons, note)
    values (v_id, v_prod.id, v_prod.name, v_unit, (v_item->>'qty')::int, v_ad, nullif(left(trim(coalesce(v_item->>'note','')), 140), ''));
    v_sub := v_sub + v_unit * (v_item->>'qty')::int;
  end loop;

  if v_code <> '' then
    v_cp := coupon_check(v_code, v_sub, v_fee);
    if not coalesce((v_cp->>'ok')::boolean, false) then raise exception '%', coalesce(v_cp->>'error', 'Cupom inválido.'); end if;
    v_disc := coalesce((v_cp->>'discount')::numeric, 0);
  end if;
  v_total := greatest(0, v_sub + v_fee - v_disc);
  if v_pay = 'cash' and v_change is not null and v_change < v_total then raise exception 'O troco deve ser maior ou igual ao total.'; end if;
  update orders set subtotal = v_sub, discount = v_disc, coupon_code = nullif(v_code,''), total = v_total, change_for = v_change where id = v_id;
  if v_code <> '' then update coupons set used_count = used_count + 1 where id = v_code; end if;
  return jsonb_build_object('number', v_id, 'token', v_token, 'total', v_total, 'discount', v_disc);
end $$;
revoke execute on function create_order_core(jsonb) from public, anon, authenticated;

-- Exemplos de cupons (todos desativados; edite ou crie outros em Painel > Cupons)
insert into coupons (id, description, discount_type, discount_value, min_subtotal, max_uses, expires_at, active) values
  ('BEMVINDO10', '10% de desconto no primeiro pedido', 'percent', 10, 30, 100, null, false),
  ('FRETEGRATIS', 'Entrega grátis para pedidos acima de R$ 40', 'free_delivery', 0, 40, 200, null, false),
  ('COMBO5', 'R$ 5 de desconto em pedidos acima de R$ 50', 'fixed', 5, 50, 50, now() + interval '30 days', false),
  ('PROMO20', '20% de desconto (promoção relâmpago de 7 dias)', 'percent', 20, 80, 20, now() + interval '7 days', false)
on conflict (id) do nothing;

notify pgrst, 'reload schema';
