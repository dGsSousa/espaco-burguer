-- Horário de cada etapa do pedido. Rode no SQL Editor (uma vez).
alter table orders add column status_log jsonb not null default '{}';
update orders set status_log = jsonb_build_object(status::text, created_at) where status_log = '{}'::jsonb;

create or replace function log_status() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.status_log := jsonb_build_object(new.status::text, now());
  elsif new.status is distinct from old.status then
    new.status_log := old.status_log || jsonb_build_object(new.status::text, now());
  end if;
  return new;
end $$;
create trigger orders_log before insert or update on orders for each row execute function log_status();

create or replace function get_order_status(p_token uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('number', id, 'status', status, 'total', total, 'payment', payment, 'updated_at', updated_at, 'log', status_log)
  from orders where public_token = p_token $$;
