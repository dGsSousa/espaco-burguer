// Estado do carrinho (itens, quantidades, subtotal e contador do cabeçalho)
const ITEMS = {};
function rebuildItems() {
  Object.keys(ITEMS).forEach(k => delete ITEMS[k]);
  [...COMBOS, ...PRODUCTS].forEach(i => (ITEMS[i.id] = i));
  // tira da sacola o que sumiu do cardápio ou ficou esgotado
  Object.keys(cart).forEach(id => { if (!ITEMS[id] || ITEMS[id].available === false) delete cart[id]; });
}
let cart = {};
try { cart = JSON.parse(localStorage.getItem("cart")) || {}; } catch (e) {}
rebuildItems();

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
  const count = Object.values(cart).reduce((a, b) => a + b, 0);
  $("#cartBar").hidden = count === 0;
  $("#cbCount").textContent = count;
  $("#cbTotal").textContent = brl(subtotal());
}
// Feedback ao adicionar: a barra "pulsa" e aparece um aviso rápido
function feedback() {
  const bar = $("#cartBar"), toast = $("#toast");
  bar.classList.remove("bump"); void bar.offsetWidth; bar.classList.add("bump");
  toast.classList.add("show");
  clearTimeout(feedback.t);
  feedback.t = setTimeout(() => toast.classList.remove("show"), 1300);
}
// Botões "+" dos cards e botão de preço do carrossel
document.addEventListener("click", e => {
  const btn = e.target.closest(".add[data-id], .price[data-id]");
  if (btn) { addToCart(btn.dataset.id); feedback(); }
});
