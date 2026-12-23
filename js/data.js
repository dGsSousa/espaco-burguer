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
const STORE = { whatsapp: "5500900000000", lat: -3.8955934538707804, lng: -40.92672241599588, zoom: 15, mapboxToken: "", googleKey: "AIzaSyBO7N68JgpMEk8QSDtOomnfRMHrgbJN7jI" }; // googleKey: chave do Google Maps (mapa de satélite do Google). mapboxToken: opcional, para trocar o satélite padrão (Esri) pelo do Mapbox

// Bebidas e adicionais (reserva; o banco tem prioridade)
CATEGORIES.push({ id: "bebidas", name: "Bebidas" });
PRODUCTS.push(
  { id: "b1", cat: "bebidas", name: "Coca-Cola Lata", desc: "350 ml, gelada", price: 6, img: "", emoji: "🥤" },
  { id: "b2", cat: "bebidas", name: "Guaraná Antarctica Lata", desc: "350 ml, gelada", price: 6, img: "", emoji: "🥤" },
  { id: "b3", cat: "bebidas", name: "Suco de Laranja", desc: "500 ml, natural", price: 9, img: "", emoji: "🧃" },
  { id: "b4", cat: "bebidas", name: "Água Mineral", desc: "500 ml, sem gás", price: 4, img: "", emoji: "💧" }
);
const ADDON_LIST = [ // só valem para a categoria "hamburgueres"
  { id: "a1", name: "Bacon extra", price: 5 }, { id: "a2", name: "Cheddar extra", price: 3 },
  { id: "a3", name: "Hambúrguer extra", price: 8 }, { id: "a4", name: "Ovo", price: 3 }
];
