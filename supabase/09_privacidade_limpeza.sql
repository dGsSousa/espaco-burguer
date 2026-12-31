-- 09 — Privacidade: limpeza automática de dados pessoais antigos (LGPD).
-- Rode uma vez no SQL Editor (depois do 08). Requer a extensão pg_cron habilitada
-- (no Supabase: Dashboard > Database > Extensions > pg_cron, ou `create extension if not exists pg_cron;`).

create extension if not exists pg_cron;

-- Anonimiza pedidos entregues/cancelados com mais de 30 dias e também limpa
-- observações e o IP usado no anti-abuso. Mantém apenas dados não identificáveis
-- para relatórios (valores, itens, pagamento, bairro e datas).
create or replace function public.anonymize_old_orders(days int default 30)
returns void language plpgsql security definer set search_path = public as $$
declare v_days int := greatest(coalesce(days, 30), 1);
begin
  with old as (
    select id from orders
    where created_at < now() - make_interval(days => v_days)
      and anonymized_at is null
      and status in ('delivered', 'cancelled')
    for update
  ),
  upd as (
    update orders o set
      customer_name = '(removido)',
      customer_phone = '',
      street = '(removido)',
      house_number = null,
      complement = null,
      lat = null,
      lng = null,
      note = null,
      client_ip = null,
      anonymized_at = now()
    from old
    where o.id = old.id
    returning o.id
  )
  update order_items i set note = null
  where i.order_id in (select id from upd);
end $$;

revoke execute on function public.anonymize_old_orders(int) from public, anon, authenticated;

-- Agenda diária às 03:30 (horário de Brasília no servidor da Supabase).
-- Reexecutar o script atualiza o agendamento existente com o mesmo nome.
select cron.schedule(
  'limpeza-dados-pessoais',
  '30 3 * * *',
  $$select public.anonymize_old_orders(30)$$
);

-- Conferir o agendamento:
-- select jobid, jobname, schedule, active from cron.job where jobname = 'limpeza-dados-pessoais';
-- Rodar manualmente para testar:
-- select public.anonymize_old_orders(30);
