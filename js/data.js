// EDITE AQUI: combos, categorias e produtos do cardápio.
// "img" é opcional (ex.: "img/meteoro.jpg"). Sem imagem, aparece um emoji.
const COMBOS = [
  { id: "c1", name: "Full Cosmos", desc: "3 Hamburgers, 3 Batatas Grandes e 3 Coca", price: 62.9, img: "", bg: "linear-gradient(135deg,#2a1457,#6b2fb3)" },
  { id: "c2", name: "Duo Galáctico", desc: "2 Hamburgers, 1 Batata e 2 Refrigerantes", price: 49.9, img: "", bg: "linear-gradient(135deg,#3b1450,#c2410c)" },
  { id: "c3", name: "Solo Orbital", desc: "1 Hamburger, 1 Batata e 1 Refrigerante", price: 29.9, img: "", bg: "linear-gradient(135deg,#10234f,#5b2fb3)" }
];

const CATEGORIES = [
  { id: "hamburgueres", name: "Hambúrgueres" },
  { id: "batata-frita", name: "Batata Frita" },
  { id: "combos", name: "Combos" }
];

const PRODUCTS = [
  { id: "p1", cat: "hamburgueres", name: "Meteoro Bacon", desc: "Cheddar e bacon crocante", price: 34.9, img: "", emoji: "🍔" },
  { id: "p2", cat: "hamburgueres", name: "Solar Cheddar", desc: "Frango crocante e coleslaw", price: 29.9, img: "", emoji: "🍔" },
  { id: "p3", cat: "hamburgueres", name: "Nebulosa Duplo", desc: "Dois smash, queijo e molho da casa", price: 36.9, img: "", emoji: "🍔" },
  { id: "p4", cat: "batata-frita", name: "Batata Clássica", desc: "Porção grande, bem sequinha", price: 18.9, img: "", emoji: "🍟" },
  { id: "p5", cat: "batata-frita", name: "Batata Cheddar Bacon", desc: "Cobertura de cheddar e bacon", price: 26.9, img: "", emoji: "🍟" },
  { id: "p6", cat: "combos", name: "Combo Meteoro", desc: "Meteoro Bacon, batata e refri", price: 49.9, img: "", emoji: "🍱" },
  { id: "p7", cat: "combos", name: "Combo Solar", desc: "Solar Cheddar, batata e refri", price: 44.9, img: "", emoji: "🍱" }
];

// Bairros atendidos e taxa de cada um (edite à vontade)
const NEIGHBORHOODS = [
  { name: "Centro", fee: 4 },
  { name: "Bairro Alto", fee: 6 },
  { name: "Jardim das Flores", fee: 7 },
  { name: "Vila Nova", fee: 8 }
];

// Dados da loja. TROQUE lat/lng pelas coordenadas da sua loja (clique com o botão direito no Google Maps > copiar coordenadas)
// whatsapp: só números, com 55 + DDD (ex.: 5500900000000)
const STORE = { whatsapp: "5500900000000", lat: -3.8955831827793843, lng: -40.92673747880093, zoom: 15 };
