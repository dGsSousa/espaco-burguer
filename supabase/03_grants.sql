-- Permissões de acesso às tabelas pela API. Projetos novos do Supabase NÃO liberam isso sozinhos.
-- Rode no SQL Editor (pode rodar mais de uma vez sem problema).

-- Cardápio: qualquer visitante lê; só usuários logados tentam alterar (e as regras RLS deixam só o admin)
grant select on public.categories, public.products, public.neighborhoods, public.store_settings to anon, authenticated;
grant insert, update, delete on public.categories, public.products, public.neighborhoods, public.store_settings to authenticated;

-- Equipe e pedidos: só usuários logados (clientes NÃO têm acesso direto aos pedidos)
grant select on public.staff to authenticated;
grant select, update on public.orders to authenticated;
grant select on public.order_items to authenticated;

-- As regras de segurança usam estas duas funções
grant execute on function public.is_staff(), public.is_admin() to anon, authenticated;
