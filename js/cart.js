// Estado do carrinho (itens, quantidades, subtotal e contador do cabeçalho)
const ITEMS = Object.fromEntries([...COMBOS, ...PRODUCTS].map(i => [i.id, i]));
let cart = {};
try { cart = JSON.parse(localStorage.getItem("cart")) || {}; } catch (e) {}
Object.keys(cart).forEach(id => { if (!ITEMS[id]) delete cart[id]; });

const saveCart = () => { try { localStorage.setItem("cart", JSON.stringify(cart)); } catch (e) {} };
function changeQty(id, d) {
  cart[id] = (cart[id] || 0) + d;
  if (cart[id] <= 0) delete cart[id];
  saveCart(); updateBadge();
}
const addToCart = id => changeQty(id, 1);
function clearCart() { cart = {}; saveCart(); updateBadge(); }
const cartLines = () => Object.entries(cart).map(([id, qty]) => ({ item: ITEMS[id], qty }));
const subtotal = () => cartLines().reduce((s, l) => s + l.item.price * l.qty, 0);

function updateBadge() {
  const total = Object.values(cart).reduce((a, b) => a + b, 0);
  const badge = document.querySelector("#cartBadge");
  badge.textContent = total;
  badge.hidden = total === 0;
}
// Botões "+" dos cards e botão de preço do carrossel
document.addEventListener("click", e => {
  const btn = e.target.closest(".add[data-id], .price[data-id]");
  if (btn) addToCart(btn.dataset.id);
});
