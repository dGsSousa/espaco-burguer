const $ = s => document.querySelector(s);
const brl = v => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
// Tudo que vem do banco/usuário entra escapado no HTML (proteção contra XSS)
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const safeUrl = u => { u = String(u || "").trim(); return /^(https?:\/\/|\/|img\/|icons\/)/i.test(u) ? u : ""; };
const slideBg = (img, bg) => `background-color:#000;${bg ? `--bg:${esc(bg)};` : ""}${img ? `--img:url(${esc(img)});` : ""}background-image:linear-gradient(90deg,rgba(0,0,0,.85) 40%,transparent),${img ? `url(${esc(img)}),` : ""}${esc(bg || "#000")}`;

/* ---------- Carrossel ---------- */
let idx = 0, timer;
function renderCarousel() {
  $("#carousel").hidden = !COMBOS.length;
  if (!COMBOS.length) return;
  $("#slides").innerHTML = COMBOS.map(c => `
    <div class="slide" style="${slideBg(safeUrl(c.img), c.bg)}">
      <small>● DESTAQUE</small><h2>${esc(c.name)}</h2><p>${esc(c.desc)}</p>
      <button class="price" type="button" data-id="${esc(c.id)}">${brl(c.price)} →</button>
    </div>`).join("");
  $("#dots").innerHTML = COMBOS.map((c, i) => `<button type="button" class="dot" data-i="${i}" aria-label="Ver combo ${i + 1}: ${esc(c.name)}"></button>`).join("");
  go(0);
}
function go(i) {
  if (!COMBOS.length) return;
  idx = (i + COMBOS.length) % COMBOS.length;
  const slidesEl = $("#slides");
  slidesEl.style.transform = `translateX(-${idx * 100}%)`;
  [...slidesEl.children].forEach((s, n) => s.setAttribute("aria-hidden", n === idx ? "false" : "true"));
  document.querySelectorAll("#dots [data-i]").forEach((d, n) => {
    d.classList.toggle("on", n === idx);
    if (n === idx) d.setAttribute("aria-current", "true"); else d.removeAttribute("aria-current");
  });
}
function play() { clearInterval(timer); if (COMBOS.length > 1 && !document.hidden) timer = setInterval(() => go(idx + 1), 4500); }
function manual(i) { go(i); play(); }

$("#prev").onclick = () => manual(idx - 1);
$("#next").onclick = () => manual(idx + 1);
$("#dots").onclick = e => { const d = e.target.closest("[data-i]"); if (d) manual(+d.dataset.i); };
let startX = 0; // deslizar com o dedo
const carouselEl = $("#carousel");
carouselEl.addEventListener("touchstart", e => (startX = e.touches[0].clientX), { passive: true });
carouselEl.addEventListener("touchend", e => {
  const dx = e.changedTouches[0].clientX - startX;
  if (Math.abs(dx) > 40) manual(idx + (dx < 0 ? 1 : -1));
});
// Pausa o avanço automático enquanto o mouse está em cima, o foco está no carrossel ou a aba está oculta
carouselEl.addEventListener("mouseenter", () => clearInterval(timer));
carouselEl.addEventListener("mouseleave", () => play());
carouselEl.addEventListener("focusin", () => clearInterval(timer));
carouselEl.addEventListener("focusout", () => play());
document.addEventListener("visibilitychange", () => (document.hidden ? clearInterval(timer) : play()));
carouselEl.addEventListener("keydown", e => {
  if (e.key === "ArrowLeft") { e.preventDefault(); manual(idx - 1); }
  if (e.key === "ArrowRight") { e.preventDefault(); manual(idx + 1); }
});

/* ---------- Categorias + cardápio ---------- */
let sections = [];
const card = p => { const img = safeUrl(p.img); return `
  <article class="card${p.available === false ? " soldout" : ""}" data-pid="${esc(p.id)}"${p.available === false ? "" : ' tabindex="0"'}>
    <div class="thumb" ${img ? `style="background-image:url(${esc(img)})"` : ""}>${img ? "" : esc(p.emoji || "🍔")}</div>
    <h3>${esc(p.name)}</h3><p>${esc(p.desc)}</p>
    <div class="row"><b>${brl(p.price)}</b>${p.available === false ? `<span class="sold">Esgotado</span>` : `<button class="add" type="button" data-id="${esc(p.id)}" aria-label="Adicionar ${esc(p.name)}">+</button>`}</div>
  </article>`; };

function renderMenu(filter = "") {
  const q = filter.trim().toLowerCase();
  document.body.classList.toggle("searching", !!q); // busca: esconde carrossel, faixa e categorias
  const html = CATEGORIES.map(c => {
    const items = PRODUCTS.filter(p => p.cat === c.id && p.name.toLowerCase().includes(q));
    return items.length
      ? `<section class="section" id="${esc(c.id)}"><h2>// ${esc(c.name.toUpperCase())}</h2><div class="grid">${items.map(card).join("")}</div></section>`
      : "";
  }).join("");
  $("#menu").innerHTML = html || `<p class="empty">Nenhum item encontrado.</p>`;
  sections = [...document.querySelectorAll(".section")];
  spy();
}

function renderCats() {
  const all = [{ id: "todas", name: "Todas" }, ...CATEGORIES];
  $("#cats").innerHTML = all.map(c => `<button class="chip" type="button" data-cat="${esc(c.id)}" aria-pressed="false">${esc(c.name)}</button>`).join("");
  fitCats();
}
// Altura real da barra sticky: mantém o scroll-margin-top das seções sempre alinhado (com ou sem faixa de pedido no topo)
function fitCats() {
  const h = $("#cats").offsetHeight;
  if (h) document.documentElement.style.setProperty("--cats-h", h + "px");
}
addEventListener("resize", fitCats);
let activeId = "", locked = false, lockTimer, picked = null;
function setActive(id) {
  document.querySelectorAll(".chip").forEach(ch => {
    const on = ch.dataset.cat === id;
    ch.classList.toggle("on", on);
    ch.setAttribute("aria-pressed", on ? "true" : "false");
    if (on && activeId !== id) { // centraliza o chip só dentro da barra (não mexe na rolagem da página)
      const bar = $("#cats");
      const left = ch.offsetLeft - (bar.clientWidth - ch.offsetWidth) / 2;
      bar.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
    }
  });
  activeId = id;
}
// Trava o spy enquanto a rolagem suave do clique acontece; destrava 150ms depois que ela para
function lockSpy() { locked = true; clearTimeout(lockTimer); lockTimer = setTimeout(() => { locked = false; spy(); }, 150); }

$("#cats").onclick = e => {
  const id = e.target.closest("[data-cat]")?.dataset.cat;
  if (!id) return;
  picked = id; setActive(id); lockSpy();
  if (id === "todas") window.scrollTo({ top: 0, behavior: "smooth" });
  else document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
};

// Scroll spy: a categoria ativa é a última seção cujo topo já passou da linha logo abaixo da barra
function spy() {
  if (locked) return;
  const line = window.innerHeight * 0.4;                       // linha de referência na tela
  const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
  let current = "todas";
  sections.forEach(s => { if (s.getBoundingClientRect().top <= line) current = s.id; });
  // no fim da página (que termina no último produto) vale a categoria clicada ou a última
  if (atBottom && sections.length) current = sections.some(s => s.id === picked) ? picked : sections[sections.length - 1].id;
  setActive(current);
}
["wheel", "touchmove"].forEach(ev => window.addEventListener(ev, () => (picked = null), { passive: true }));
window.addEventListener("scroll", () => (locked ? lockSpy() : spy()), { passive: true });
$("#search").oninput = e => renderMenu(e.target.value);

/* ---------- Início ---------- */
// Troca os dados de data.js (reserva) pelos que vieram do banco
function applyMenu(m) {
  CATEGORIES.splice(0, CATEGORIES.length, ...m.categories);
  PRODUCTS.splice(0, PRODUCTS.length, ...m.products);
  COMBOS.splice(0, COMBOS.length, ...m.combos);
  NEIGHBORHOODS.splice(0, NEIGHBORHOODS.length, ...m.neighborhoods);
  Object.entries(m.store).forEach(([k, v]) => { if (v != null) STORE[k] = v; });
  if (m.addons) ADDON_LIST.splice(0, ADDON_LIST.length, ...m.addons);
  rebuildItems();
  $("#closed").hidden = STORE.isOpen !== false;
}
// Bolinha do cabeçalho: verde = aberto, vermelha = fechado (vem de store_settings.is_open)
function renderStatus() {
  const open = STORE.isOpen !== false, el = $("#openStatus");
  el.hidden = false;
  el.classList.toggle("off", !open);
  document.body.classList.toggle("is-closed", !open);
  el.querySelector("span").textContent = open ? "Aberto" : "Fechado";
}
function renderAll() { renderStatus(); renderCarousel(); play(); renderCats(); renderMenu($("#search").value); fitCats(); updateBadge(); }

// Busca o cardápio no banco; devolve true se algo mudou desde a última vez
async function syncMenu() {
  const m = await loadMenu(), fresh = JSON.stringify(m);
  if (fresh === localStorage.getItem("menu")) return false;
  try { localStorage.setItem("menu", fresh); } catch (e) {}
  applyMenu(m);
  return true;
}
(async () => {
  let hasCache = false;
  try { const c = JSON.parse(localStorage.getItem("menu")); if (c) { applyMenu(c); hasCache = true; } } catch (e) {}
  if (backendOn() && !hasCache) await syncMenu().catch(e => console.warn("Cardápio do banco indisponível:", e.message)); // 1ª visita: espera o cardápio real
  renderAll();                                                    // visitas seguintes: abre na hora com o cache
  if (backendOn() && hasCache) syncMenu().then(changed => changed && renderAll()).catch(e => console.warn("Cardápio do banco indisponível:", e.message));
})();
setInterval(() => { if (backendOn() && !document.hidden) syncMenu().then(c => c && renderAll()).catch(() => {}); }, 60000); // abre/fecha sozinho no horário
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
