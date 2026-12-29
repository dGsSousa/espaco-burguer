-- 06 · Anti-abuso de pedidos, permissões do motoboy e horário automático. Rode uma vez no SQL Editor.

-- Horário automático (fuso de Brasília) ----------------------------------------
alter table store_settings add column auto_hours boolean not null default false,
  add column hours jsonb not null default '{"0":["18:00","23:00"],"1":["18:00","23:00"],"2":["18:00","23:00"],"3":["18:00","23:00"],"4":["18:00","23:00"],"5":["18:00","23:00"],"6":["18:00","23:00"]}';

-- Aberta = botão manual ligado E (horário automático desligado OU dentro do horário do dia). 0 = domingo
create function store_open() returns boolean language plpgsql stable security definer set search_path = public as $$
declare s store_settings; t time := (now() at time zone 'America/Sao_Paulo')::time; h jsonb;
begin
  select * into s from store_settings where id = 1;
  if not s.is_open then return false; end if;
  if not s.auto_hours then return true; end if;
  h := s.hours -> ((extract(dow from now() at time zone 'America/Sao_Paulo'))::int)::text;
  if h is null or jsonb_typeof(h) <> 'array' then return false; end if;
  if (h->>0)::time <= (h->>1)::time then return t >= (h->>0)::time and t < (h->>1)::time; end if;
  return t >= (h->>0)::time or t < (h->>1)::time;          -- passa da meia-noite (ex.: 18:00 às 02:00)
end $$;
grant execute on function store_open() to anon, authenticated;

-- Anti-abuso: a função pública passa a ser uma "porteira" que chama a original ----------
alter table orders add column client_ip text;
create index on orders (client_ip, created_at);
alter function create_order(jsonb) rename to create_order_core;
revoke execute on function create_order_core(jsonb) from public, anon, authenticated;

create function create_order(payload jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_h json := nullif(current_setting('request.headers', true), '')::json; v_res jsonb;
        v_ip text; v_phone text := regexp_replace(coalesce(payload->>'phone',''), '\D', '', 'g');
begin
  v_ip := coalesce(nullif(v_h->>'cf-connecting-ip', ''), nullif(split_part(coalesce(v_h->>'x-forwarded-for', ''), ',', 1), ''), 'desconhecido');
  if coalesce(payload->>'hp', '') <> '' then raise exception 'Pedido recusado.'; end if;                      -- campo-isca preenchido por robô
  if not store_open() then raise exception 'A loja está fechada no momento.'; end if;
  update orders set status = 'cancelled' where status = 'awaiting_payment' and created_at < now() - interval '30 minutes';  -- Pix não pago expira
  if v_ip <> 'desconhecido' and (select count(*) from orders where client_ip = v_ip and created_at > now() - interval '10 minutes') >= 6 then
    raise exception 'Muitos pedidos em pouco tempo. Aguarde alguns minutos.'; end if;
  if (select count(*) from orders where customer_phone = v_phone and status in ('awaiting_payment','received','preparing','out_for_delivery')) >= 3 then
    raise exception 'Já existem pedidos em andamento para este telefone.'; end if;
  v_res := create_order_core(payload);
  update orders set client_ip = v_ip where id = (v_res->>'number')::bigint;
  return v_res;
end $$;
grant execute on function create_order(jsonb) to anon, authenticated;

-- Permissões por função -----------------------------------------------------------
create function staff_role() returns text language sql stable security definer set search_path = public as $$ select role from staff where user_id = auth.uid() $$;
grant execute on function staff_role() to anon, authenticated;

-- A equipe só altera o STATUS do pedido (nunca valores, endereço ou itens)
revoke update on public.orders from authenticated;
grant update (status) on public.orders to authenticated;

-- Motoboy: só enxerga pedidos em preparo/entrega (e os entregues nas últimas 2 h) e só marca "saiu" e "entregue"
drop policy "equipe lê" on orders;
drop policy "equipe lê" on order_items;
create policy "equipe lê" on orders for select to authenticated using (staff_role() in ('admin','kitchen') or (staff_role() = 'courier' and (status in ('preparing','out_for_delivery') or (status = 'delivered' and updated_at > now() - interval '2 hours'))));
create policy "equipe lê" on order_items for select to authenticated using (exists (select 1 from orders o where o.id = order_items.order_id));
create function guard_order_update() returns trigger language plpgsql as $$
begin
  if staff_role() = 'courier' and not ((old.status = 'preparing' and new.status = 'out_for_delivery') or (old.status = 'out_for_delivery' and new.status = 'delivered')) then
    raise exception 'O entregador só pode marcar saída e entrega.'; end if;
  return new;
end $$;
create trigger orders_guard before update on orders for each row execute function guard_order_update();

notify pgrst, 'reload schema';
