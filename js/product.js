// Modal do produto: foto maior, descrição, adicionais (só hambúrgueres) e quantidade
const pm = $("#pmodal"), pmBody = $("#pmBody"), pmFoot = $("#pmFoot");
let cur = null;
const pmUnit = () => cur.p.price + [...cur.add].reduce((s, a) => s + ADDONS[a].price, 0);

function openProduct(id) {
  const p = ITEMS[id];
  if (!p || p.available === false) return;
  cur = { p, qty: 1, add: new Set(), note: "" };
  const extras = p.cat === "hamburgueres" && ADDON_LIST.length, img = safeUrl(p.img);
  pmBody.innerHTML = `<div class="pm-img" ${img ? `style="background-image:url('${esc(img)}')"` : ""}>${img ? "" : esc(p.emoji || "🍔")}</div>
    <div><h2>${esc(p.name)}</h2><p class="hint">${esc(p.desc)}</p><b class="pm-price">${brl(p.price)}</b></div>`
    + (extras ? `<h3>ADICIONAIS</h3>` + ADDON_LIST.map(a => `<label class="addon"><input type="checkbox" value="${esc(a.id)}"><span>${esc(a.name)}</span><b>+ ${brl(a.price)}</b></label>`).join("") : "")
    + `<label class="obs">Observação do item (opcional)<textarea id="pmNote" maxlength="140" rows="2" placeholder="Ex.: sem cebola, ponto da carne…"></textarea></label>`;
  pmBody.scrollTop = 0; renderPmFoot();
  pm.classList.add("open"); document.body.style.overflow = "hidden";
}
function renderPmFoot() {
  if (STORE.isOpen === false) { pmFoot.innerHTML = `<p class="hint">Loja fechada no momento: só é possível visualizar.</p>`; return; }
  pmFoot.innerHTML = `<div class="qty"><button data-pq="-1" aria-label="Diminuir">−</button><span>${cur.qty}</span><button data-pq="1" aria-label="Aumentar">+</button></div>
    <button class="cta" id="pmAdd">Adicionar · ${brl(pmUnit() * cur.qty)}</button>`;
}
function closeProduct() { pm.classList.remove("open"); document.body.style.overflow = ""; }

$("#menu").addEventListener("click", e => {
  if (e.target.closest(".add")) return; // o "+" continua sendo adição rápida
  const c = e.target.closest(".card[data-pid]");
  if (c) openProduct(c.dataset.pid);
});
pm.addEventListener("click", e => {
  const t = e.target, q = t.closest("[data-pq]");
  if (t === pm || t.closest("#pmClose")) return closeProduct();
  if (q) { cur.qty = Math.min(50, Math.max(1, cur.qty + +q.dataset.pq)); renderPmFoot(); }
  if (t.closest("#pmAdd")) { addToCart(cur.p.id, [...cur.add], cur.qty, cur.note); closeProduct(); feedback(); }
});
pmBody.addEventListener("input", e => {
  if (e.target.id === "pmNote") { cur.note = e.target.value; return; }
  if (e.target.type !== "checkbox") return;
  e.target.checked ? cur.add.add(e.target.value) : cur.add.delete(e.target.value);
  renderPmFoot();
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && pm.classList.contains("open")) closeProduct(); });
