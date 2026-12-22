const $ = s => document.querySelector(s);
const brl = v => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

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
let activeId = "", locked = false, lockTimer;
function setActive(id) {
  document.querySelectorAll(".chip").forEach(ch => {
    const on = ch.dataset.cat === id;
    ch.classList.toggle("on", on);
    if (on && activeId !== id) { // centraliza o chip só dentro da barra (não mexe na rolagem da página)
      const bar = $("#cats");
      bar.scrollTo({ left: ch.offsetLeft - (bar.clientWidth - ch.offsetWidth) / 2, behavior: "smooth" });
    }
  });
  activeId = id;
}
// Trava o spy enquanto a rolagem suave do clique acontece; destrava 150ms depois que ela para
function lockSpy() { locked = true; clearTimeout(lockTimer); lockTimer = setTimeout(() => { locked = false; spy(); }, 150); }

$("#cats").onclick = e => {
  const id = e.target.closest("[data-cat]")?.dataset.cat;
  if (!id) return;
  setActive(id); lockSpy();
  if (id === "todas") window.scrollTo({ top: 0, behavior: "smooth" });
  else document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
};

// Scroll spy: a categoria ativa é a última seção cujo topo já passou da linha logo abaixo da barra
function spy() {
  if (locked) return;
  const limit = $("#cats").offsetHeight + 40;
  let current = "todas";
  sections.forEach(s => { if (s.getBoundingClientRect().top <= limit) current = s.id; });
  setActive(current);
}
window.addEventListener("scroll", () => (locked ? lockSpy() : spy()), { passive: true });
$("#search").oninput = e => renderMenu(e.target.value);

/* ---------- Início ---------- */
renderCarousel(); play();
renderCats(); renderMenu(); updateBadge();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
