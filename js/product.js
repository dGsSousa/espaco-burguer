// Modal do produto: foto maior, descrição, adicionais (só hambúrgueres) e quantidade
const pm = $("#pmodal"), pmBody = $("#pmBody"), pmFoot = $("#pmFoot");
const pmLb = $("#pmLightbox"), pmLbImg = $("#pmLbImg"), pmLbClose = $("#pmLbClose");
let cur = null, pmReturn = null, pmLbReturn = null;
const pmUnit = () => cur.p.price + [...cur.add].reduce((s, a) => s + ADDONS[a].price, 0);
const zoomIcon = `<svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M11 8v6M8 11h6"/></svg>`;

function openProduct(id) {
  const p = ITEMS[id];
  if (!p || p.available === false) return;
  cur = { p, qty: 1, add: new Set(), note: "" };
  const extras = p.cat === "hamburgueres" && ADDON_LIST.length, img = safeUrl(p.img);
  pmBody.innerHTML = `<div class="pm-img" ${img ? `style="background-image:url('${esc(img)}')"` : ""}>
      ${img ? `<button class="pm-zoom" id="pmZoom" type="button" aria-label="Ampliar foto de ${esc(p.name)}">${zoomIcon}</button>` : esc(p.emoji || "🍔")}
    </div>
    <div><h2>${esc(p.name)}</h2><p class="hint">${esc(p.desc)}</p><b class="pm-price">${brl(p.price)}</b></div>`
    + (extras ? `<h3>ADICIONAIS</h3>` + ADDON_LIST.map(a => `<label class="addon"><input type="checkbox" value="${esc(a.id)}"><span>${esc(a.name)}</span><b>+ ${brl(a.price)}</b></label>`).join("") : "")
    + `<label class="obs">Observação para a cozinha (opcional)<textarea id="pmNote" maxlength="140" rows="2" placeholder="Ex.: sem cebola, ponto da carne, sem molho…"></textarea></label>`;
  pmBody.scrollTop = 0; renderPmFoot();
  pmReturn = document.activeElement;
  pm.classList.add("open"); document.body.style.overflow = "hidden";
  pm.querySelector(".panel")?.focus({ preventScroll: true });
}
function renderPmFoot() {
  if (STORE.isOpen === false) { pmFoot.innerHTML = `<p class="hint">Loja fechada no momento: só é possível visualizar.</p>`; return; }
  pmFoot.innerHTML = `<div class="qty"><button type="button" data-pq="-1" aria-label="Diminuir quantidade">−</button><span>${cur.qty}</span><button type="button" data-pq="1" aria-label="Aumentar quantidade">+</button></div>
    <button class="cta" id="pmAdd" type="button">Adicionar · ${brl(pmUnit() * cur.qty)}</button>`;
}
function openLightbox(p) {
  const img = safeUrl(p.img);
  if (!img) return;
  pmLbReturn = pm.querySelector("#pmZoom") || document.activeElement;
  pmLbImg.src = img; pmLbImg.alt = p.name || "Foto do produto";
  pm.inert = true;
  pmLb.classList.add("open");
  pmLbClose.focus({ preventScroll: true });
}
function closeLightbox() {
  if (!pmLb.classList.contains("open")) return;
  pmLb.classList.remove("open");
  pm.inert = false;
  pmLbReturn?.focus?.({ preventScroll: true }); pmLbReturn = null;
}
function closeProduct() {
  if (!pm.classList.contains("open")) return;
  closeLightbox();
  pm.classList.remove("open"); document.body.style.overflow = "";
  pmReturn?.focus?.({ preventScroll: true }); pmReturn = null;
}

$("#menu").addEventListener("click", e => {
  if (e.target.closest(".add")) return; // o "+" continua sendo adição rápida
  const c = e.target.closest(".card[data-pid]");
  if (c) openProduct(c.dataset.pid);
});
// Teclado: Enter/Espaço no card (quando o foco está no próprio card) abre os detalhes
$("#menu").addEventListener("keydown", e => {
  if (e.key !== "Enter" && e.key !== " ") return;
  const c = e.target.closest(".card[data-pid]");
  if (c && e.target === c) { e.preventDefault(); openProduct(c.dataset.pid); }
});
pm.addEventListener("click", e => {
  const t = e.target, q = t.closest("[data-pq]");
  if (t === pm || t.closest("#pmClose")) return closeProduct();
  if (t.closest("#pmZoom")) return openLightbox(cur.p);
  if (q) { cur.qty = Math.min(50, Math.max(1, cur.qty + +q.dataset.pq)); renderPmFoot(); }
  if (t.closest("#pmAdd")) { const name = cur.p.name; addToCart(cur.p.id, [...cur.add], cur.qty, cur.note); closeProduct(); feedback(name); }
});
pmLb.addEventListener("click", e => { if (e.target === pmLb || e.target.closest("#pmLbClose")) closeLightbox(); });
pmBody.addEventListener("input", e => {
  if (e.target.id === "pmNote") { cur.note = e.target.value; return; }
  if (e.target.type !== "checkbox") return;
  e.target.checked ? cur.add.add(e.target.value) : cur.add.delete(e.target.value);
  renderPmFoot();
});
document.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  if (pmLb.classList.contains("open")) closeLightbox();
  else if (pm.classList.contains("open")) closeProduct();
});
