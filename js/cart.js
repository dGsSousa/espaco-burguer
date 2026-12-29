// Estado do carrinho: cada linha = produto + adicionais escolhidos + quantidade
const ITEMS = {}, ADDONS = {};
let cart = {};
try { cart = JSON.parse(localStorage.getItem("cart")) || {}; } catch (e) {}
if (Object.values(cart).some(l => typeof l !== "object")) cart = {}; // formato antigo
const saveCart = () => { try { localStorage.setItem("cart", JSON.stringify(cart)); } catch (e) {} };

function rebuildItems() {
  [ITEMS, ADDONS].forEach(o => Object.keys(o).forEach(k => delete o[k]));
  [...COMBOS, ...PRODUCTS].forEach(i => (ITEMS[i.id] = i));
  ADDON_LIST.forEach(a => (ADDONS[a.id] = a));
  // tira da sacola o que sumiu do cardápio ou ficou esgotado
  Object.entries(cart).forEach(([k, l]) => {
    if (!ITEMS[l.id] || ITEMS[l.id].available === false || l.add.some(a => !ADDONS[a])) delete cart[k];
  });
}
rebuildItems();

function addToCart(id, add = [], qty = 1, note = "") {
  add = [...add].sort();
  note = String(note || "").trim().replace(/\s+/g, " ").slice(0, 140);
  const base = add.length ? `${id}|${add.join(",")}` : id;
  const key = note ? `${base}|${note}` : base;
  if (cart[key]) cart[key].qty = Math.min(50, cart[key].qty + qty); else cart[key] = { id, add, qty, note };
  saveCart(); updateBadge();
}
function changeQty(key, d) {
  const l = cart[key];
  if (!l) return;
  l.qty = Math.min(50, l.qty + d);
  if (l.qty <= 0) delete cart[key];
  saveCart(); updateBadge();
}
function clearCart() { cart = {}; saveCart(); updateBadge(); }
const cartLines = () => Object.entries(cart).map(([key, l]) => {
  const item = ITEMS[l.id], addons = l.add.map(a => ADDONS[a]);
  return { key, item, addons, qty: l.qty, note: l.note || "", unit: item.price + addons.reduce((s, a) => s + a.price, 0) };
});
const subtotal = () => cartLines().reduce((s, l) => s + l.unit * l.qty, 0);

function updateBadge() {
  const count = Object.values(cart).reduce((a, l) => a + l.qty, 0);
  $("#cartBar").hidden = count === 0;
  $("#cbCount").textContent = count;
  $("#cbTotal").textContent = brl(subtotal());
  document.body.classList.toggle("has-cart", count > 0);
}
// Feedback ao adicionar: a barra "pulsa" e aparece um aviso rápido
function feedback() {
  const bar = $("#cartBar"), toast = $("#toast");
  bar.classList.remove("bump"); void bar.offsetWidth; bar.classList.add("bump");
  toast.classList.add("show");
  clearTimeout(feedback.t);
  feedback.t = setTimeout(() => toast.classList.remove("show"), 1300);
}
// Botões "+" dos cards e botão de preço do carrossel (adição rápida, sem adicionais)
document.addEventListener("click", e => {
  const btn = e.target.closest(".add[data-id], .price[data-id]");
  if (btn && STORE.isOpen !== false) { addToCart(btn.dataset.id); feedback(); }
});
