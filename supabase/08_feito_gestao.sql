-- 08 — Sinalização interna "Feito / Aguardando entregador" (visível só no painel de gestão).
-- O cliente não recebe este campo em get_order_status(); o app do entregador não exibe nem altera o sinalizador.
-- Rode uma vez no SQL Editor (depois do 07).

alter table orders add column if not exists kitchen_ready boolean not null default false;

-- A equipe pode atualizar o sinalizador (o trigger abaixo impede o entregador de alterá-lo)
grant update (kitchen_ready) on public.orders to authenticated;

create or replace function guard_order_update() returns trigger language plpgsql as $$
begin
  if staff_role() = 'courier' then
    if new.kitchen_ready is distinct from old.kitchen_ready then
      raise exception 'O entregador não pode alterar o sinalizador da cozinha.';
    end if;
    if not ((old.status = 'preparing' and new.status = 'out_for_delivery') or (old.status = 'out_for_delivery' and new.status = 'delivered')) then
      raise exception 'O entregador só pode marcar saída e entrega.';
    end if;
  end if;
  -- Ao sair de "Em preparo" (ex.: entregador marcou saída ou pedido foi cancelado), limpa o sinalizador
  if new.status is distinct from old.status and new.status <> 'preparing' then
    new.kitchen_ready := false;
  end if;
  return new;
end $$;

notify pgrst, 'reload schema';
