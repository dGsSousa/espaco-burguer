const $ = s => document.querySelector(s);
const brl = v => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/* ---------- Carrinho ---------- */
let cart = {};
try { cart = JSON.parse(localStorage.getItem("cart")) || {}; } catch (e) {}

function addToCart(id) {
  cart[id] = (cart[id] || 0) + 1;
  try { localStorage.setItem("cart", JSON.stringify(cart)); } catch (e) {}
  updateBadge();
}
function updateBadge() {
  const total = Object.values(cart).reduce((a, b) => a + b, 0);
  const badge = $("#cartBadge");
  badge.textContent = total;
  badge.hidden = total === 0;
}
// Um único listener para todos os botões "+" e de preço
document.addEventListener("click", e => {
  const btn = e.target.closest("[data-id]");
  if (btn) addToCart(btn.dataset.id);
});

/* ---------- Carrossel ---------- */
let idx = 0, timer;
function renderCarousel() {
  $("#slides").innerHTML = COMBOS.map(c => `
    <div class="slide" style="background-color:#000;--bg:${c.bg};${c.img ? `--img:url(${c.img});` : ""}background-image:linear-gradient(90deg,rgba(0,0,0,.85) 40%,transparent),${c.img ? `url(${c.img}),` : ""}${c.bg}">
      <small>● DESTAQUE</small><h2>${c.name}</h2><p>${c.desc}</p>
      <button class="price" data-id="${c.id}">${brl(c.price)} →</button>
    </div>`).join("");
  $("#dots").innerHTML = COMBOS.map((_, i) => `<i data-i="${i}"></i>`).join("");
  go(0);
}
function go(i) {
  idx = (i + COMBOS.length) % COMBOS.length;
  $("#slides").style.transform = `translateX(-${idx * 100}%)`;
  document.querySelectorAll("#dots i").forEach((d, n) => d.classList.toggle("on", n === idx));
}
function play() { clearInterval(timer); timer = setInterval(() => go(idx + 1), 4000); }
function manual(i) { go(i); play(); }

$("#prev").onclick = () => manual(idx - 1);
$("#next").onclick = () => manual(idx + 1);
$("#dots").onclick = e => { if (e.target.dataset.i) manual(+e.target.dataset.i); };
let startX = 0; // deslizar com o dedo
$("#carousel").addEventListener("touchstart", e => (startX = e.touches[0].clientX), { passive: true });
$("#carousel").addEventListener("touchend", e => {
  const dx = e.changedTouches[0].clientX - startX;
  if (Math.abs(dx) > 40) manual(idx + (dx < 0 ? 1 : -1));
});

/* ---------- Categorias + cardápio ---------- */
let sections = [];
const card = p => `
  <article class="card">
    <div class="thumb" ${p.img ? `style="background-image:url(${p.img})"` : ""}>${p.img ? "" : p.emoji || "🍔"}</div>
    <h3>${p.name}</h3><p>${p.desc}</p>
    <div class="row"><b>${brl(p.price)}</b><button class="add" data-id="${p.id}" aria-label="Adicionar ${p.name}">+</button></div>
  </article>`;

function renderMenu(filter = "") {
  const q = filter.trim().toLowerCase();
  const html = CATEGORIES.map(c => {
    const items = PRODUCTS.filter(p => p.cat === c.id && p.name.toLowerCase().includes(q));
    return items.length
      ? `<section class="section" id="${c.id}"><h2>// ${c.name.toUpperCase()}</h2><div class="grid">${items.map(card).join("")}</div></section>`
      : "";
  }).join("");
  $("#menu").innerHTML = html || `<p class="empty">Nenhum item encontrado.</p>`;
  sections = [...document.querySelectorAll(".section")];
  spy();
}

function renderCats() {
  const all = [{ id: "todas", name: "Todas" }, ...CATEGORIES];
  $("#cats").innerHTML = all.map(c => `<button class="chip" data-cat="${c.id}">${c.name}</button>`).join("");
}
$("#cats").onclick = e => {
  const id = e.target.dataset.cat;
  if (!id) return;
  if (id === "todas") window.scrollTo({ top: $("#cats").offsetTop - 1, behavior: "smooth" });
  else document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
};

// Scroll spy: a categoria ativa é a última seção cujo topo já passou da barra
function spy() {
  const limit = $("#cats").offsetHeight + 24;
  let current = "todas";
  sections.forEach(s => { if (s.getBoundingClientRect().top <= limit) current = s.id; });
  document.querySelectorAll(".chip").forEach(ch => {
    const on = ch.dataset.cat === current;
    ch.classList.toggle("on", on);
    if (on && !ch.dataset.seen) ch.scrollIntoView({ inline: "center", block: "nearest" });
    ch.dataset.seen = on ? "1" : "";
  });
}
window.addEventListener("scroll", spy, { passive: true });
$("#search").oninput = e => renderMenu(e.target.value);

/* ---------- Início ---------- */
renderCarousel(); play();
renderCats(); renderMenu(); updateBadge();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
