# Espaço Burguer · delivery

- `index.html` + `css/` + `js/`: cardápio do cliente (PWA). Dados do cardápio vêm do Supabase; `js/data.js` é só reserva.
- `admin/`: painel da cozinha e gestão (`seusite.com/admin/`). Telas em `admin/js/`: `orders.js` (pedidos), `catalog.js` (cadastros), `reports.js`, `print.js` (impressora).
  Para adicionar um botão/módulo novo, inclua uma linha em `MODULES` no `admin/js/modules.js`. Para um novo cadastro, inclua uma entrada em `SCHEMAS` no `catalog.js`.
- `supabase/`: rode no SQL Editor, em ordem: 01, 02, 03, 04, 05, 06, 07, 08, 09. O `07_cupons_observacoes.sql` adiciona observações por item/pedido e cupons (4 exemplos já cadastrados e **desativados**; gerencie em Painel > Cupons). O `08_feito_gestao.sql` adiciona o sinalizador interno "Feito · Aguardando entregador" usado apenas no painel de gestão. O `09_privacidade_limpeza.sql` agenda a anonimização automática de pedidos antigos (30 dias) via `pg_cron` — habilite a extensão `pg_cron` em Database > Extensions antes de rodar, se necessário.
- Privacidade: o aviso ao cliente fica em `privacidade.html` (link no rodapé do cardápio e no checkout). Ao tiver o WhatsApp/e-mail oficiais da loja, atualize o trecho de contato no arquivo.
- Compartilhamento do link (Instagram/WhatsApp): título, descrição e imagem `img/og-image.png` (1200×630) estão no `<head>` do `index.html`. Em produção o `npm run build` troca os caminhos para URL absoluta usando `SITE_URL` ou o domínio da Vercel; fora da Vercel, rode `SITE_URL=https://seudominio.com npm run build`.
- Aviso de status por WhatsApp: no painel de gestão, o botão **Avisar** abre o WhatsApp do aparelho da equipe com a mensagem do status já pronta (não precisa de número/API da empresa). No app do entregador, o link de WhatsApp também leva a mensagem de saída para entrega.
- Configurações: `js/api.js` (Supabase) e `js/data.js` (`STORE`: WhatsApp, coordenadas da loja, chave do Google Maps).
- Testar local: `python3 -m http.server 8080` e abrir http://localhost:8080
- Chave do Google: no Google Cloud, restrinja a "Sites" (seu domínio e http://localhost:8080/*) e só à Maps JavaScript API.
- `entrega/`: app do motoboy (`seusite.com/entrega/`). Crie o usuário em Authentication > Users e rode no SQL Editor:
  `insert into staff (user_id, role) values ('UUID-DO-USUARIO', 'courier');`
- Login dos painéis: só nome + senha. Criar usuário: Supabase > Authentication > Users > Add user, com e-mail `nome@espacoburguer.app` (nome em minúsculas, sem acento, espaço vira ponto) e "Auto Confirm User" marcado; depois `insert into staff (user_id, role) values ('UUID', 'admin'|'kitchen'|'courier');`
- Publicação (Vercel): `vercel.json` roda `npm run build` (gera `dist/` minificado, sem `supabase/` e sem LEIA-ME). Rode no SQL Editor também o `supabase/06_seguranca.sql`.
