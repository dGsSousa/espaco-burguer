-- Dados iniciais (iguais aos de js/data.js). Rode depois do 01_schema.sql.
insert into categories (id, name, position) values ('hamburgueres','Hambúrgueres',1), ('batata-frita','Batata Frita',2), ('combos','Combos',3);
insert into products (id, category_id, name, description, price, emoji, position) values
 ('p1','hamburgueres','Meteoro Bacon','Cheddar e bacon crocante',34.90,'🍔',1),
 ('p2','hamburgueres','Solar Cheddar','Frango crocante e coleslaw',29.90,'🍔',2),
 ('p3','hamburgueres','Nebulosa Duplo','Dois smash, queijo e molho da casa',36.90,'🍔',3),
 ('p4','batata-frita','Batata Clássica','Porção grande, bem sequinha',18.90,'🍟',1),
 ('p5','batata-frita','Batata Cheddar Bacon','Cobertura de cheddar e bacon',26.90,'🍟',2),
 ('p6','combos','Combo Meteoro','Meteoro Bacon, batata e refri',49.90,'🍱',1),
 ('p7','combos','Combo Solar','Solar Cheddar, batata e refri',44.90,'🍱',2);
insert into products (id, name, description, price, is_featured, featured_bg, position) values
 ('c1','Full Cosmos','3 Hamburgers, 3 Batatas Grandes e 3 Coca',62.90,true,'linear-gradient(135deg,#2a1457,#6b2fb3)',1),
 ('c2','Duo Galáctico','2 Hamburgers, 1 Batata e 2 Refrigerantes',49.90,true,'linear-gradient(135deg,#3b1450,#c2410c)',2),
 ('c3','Solo Orbital','1 Hamburger, 1 Batata e 1 Refrigerante',29.90,true,'linear-gradient(135deg,#10234f,#5b2fb3)',3);
insert into neighborhoods (name, fee) values ('Centro',4), ('Bairro Alto',6), ('Jardim das Flores',7), ('Vila Nova',8);
insert into store_settings (id, whatsapp, lat, lng) values (1, '5500900000000', -14.235, -51.925);

-- Seu usuário administrador: 1) crie em Authentication > Users; 2) copie o UUID dele e rode (descomentado):
-- insert into staff (user_id, role) values ('COLE-O-UUID-AQUI', 'admin');
