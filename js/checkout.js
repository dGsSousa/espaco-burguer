// Painel único: Etapa 1 (sacola) -> Etapa 2 (dados, entrega e pagamento) -> confirmação
const sheet = $("#sheet"), sBody = $("#sheetBody"), sFoot = $("#sheetFoot"), sTitle = $("#sheetTitle"), sBack = $("#sheetBack");
const sheetPanel = sheet.querySelector(".panel"), progressEls = document.querySelectorAll("#sheetProgress i");
let sheetReturn = null, curStep = 0;
function setStep(n) {
  if (n === curStep) return;
  curStep = n;
  progressEls.forEach((el, i) => el.classList.toggle("on", i < n));
  const bar = progressEls[0]?.parentElement; // acompanhamento/“Meus Pedidos” não fazem parte das 3 etapas
  if (bar) bar.hidden = n === 0;
}
function stepAnim() { [sBody, sFoot].forEach(el => { el.classList.remove("step-in"); void el.offsetWidth; el.classList.add("step-in"); }); }
const PIX_DEMO = "00020126580014br.gov.bcb.pix0136EXEMPLO-DE-CODIGO-PIX-SERA-GERADO-PELO-PROVEDOR5204000053039865802BR";
const order = { name: "", phone: "", bairro: "", street: "", number: "", comp: "", note: "", coords: null, remember: false, pay: "", cardType: "Crédito", change: "", noChange: false };
try { const s = JSON.parse(localStorage.getItem("customer")); if (s) { delete s.note; Object.assign(order, s); order.remember = true; } } catch (e) {}

let sentOrder = null, appliedCoupon = null; // cupom: { code, type, value, description }
const feeOf = () => NEIGHBORHOODS.find(n => n.name === order.bairro)?.fee;
const discountOf = () => {
  const c = appliedCoupon; if (!c) return 0;
  const s = subtotal(), f = feeOf() || 0;
  const d = c.type === "percent" ? s * c.value / 100 : c.type === "fixed" ? c.value : f;
  return Math.min(Math.round(d * 100) / 100, s + f);
};
const totalOf = () => Math.max(0, subtotal() + (feeOf() || 0) - discountOf());
const mapsLink = c => `https://www.google.com/maps?q=${c.lat},${c.lng}`;
function maskPhone(v) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length > 10) return d.replace(/(\d{2})(\d{5})(\d{4})/, "($1) $2-$3");
  if (d.length > 6) return d.replace(/(\d{2})(\d{4})(\d{0,4})/, "($1) $2-$3");
  return d.length > 2 ? d.replace(/(\d{2})(\d*)/, "($1) $2") : d;
}

// Máscara de moeda (R$): os dígitos digitados viram centavos
const maskMoney = v => { const d = v.replace(/\D/g, "").slice(0, 7); return d ? brl(+d / 100) : ""; };
const moneyToNumber = s => (+String(s).replace(/\D/g, "")) / 100;

/* ---- Abrir / fechar ---- */
function openSheet() {
  sheetReturn = document.activeElement;
  sheet.classList.add("open"); document.body.style.overflow = "hidden";
  showBag(); sBody.scrollTop = 0;
  sheetPanel?.focus({ preventScroll: true });
}
function closeSheet() {
  if (!sheet.classList.contains("open")) return;
  sheet.classList.remove("open"); $("#mapView").hidden = true; document.body.style.overflow = "";
  if (typeof dismissFinishedOrders === "function") dismissFinishedOrders(); // pedido finalizado só sai da faixa quando o cliente fecha o painel
  sheetReturn?.focus?.({ preventScroll: true }); sheetReturn = null;
}
$("#cartBar").onclick = openSheet;
$("#sheetClose").onclick = closeSheet;
sBack.onclick = () => { showBag(); sBody.scrollTop = 0; };
document.addEventListener("keydown", e => { if (e.key === "Escape" && sheet.classList.contains("open")) closeSheet(); });
sheet.addEventListener("click", e => {
  const t = e.target, q = t.closest("[data-q]");
  if (t === sheet || t.closest("[data-close]")) return closeSheet();
  if (q) return updateBagQty(q.dataset.id, +q.dataset.q);
  if (t.closest("#goCheckout")) showCheckout();
  if (t.closest("#applyCoupon")) applyCoupon();
  if (t.closest("#mapBtn")) openMap();
  if (t.closest("#confirm")) confirmOrder();
  if (t.closest("#copyPix")) navigator.clipboard?.writeText(PIX_DEMO).then(() => ($("#copyPix").textContent = "Código copiado!"));
  if (t.closest("#finish")) { clearCart(); closeSheet(); }
});

/* ---- Etapa 1: sacola ---- */
function renderBagFoot(hasLines) {
  sFoot.innerHTML = `<div class="tot"><span>Subtotal dos itens</span><b class="green">${brl(subtotal())}</b></div>
    <button class="cta" id="goCheckout" type="button" ${hasLines ? "" : "disabled"}>Continuar <span aria-hidden="true">→</span></button>`;
}
// Atualiza só a linha alterada e o rodapé (sem redesenhar a sacola inteira: mantém rolagem e evita "pulos")
function updateBagQty(key, delta) {
  changeQty(key, delta);
  const line = [...sBody.querySelectorAll(".line")].find(x => x.dataset.line === key);
  if (cart[key] && line) {
    const l = cartLines().find(x => x.key === key);
    line.querySelector(".qty-n").textContent = cart[key].qty;
    const price = line.querySelector(".lprice");
    price.textContent = brl(l.unit * cart[key].qty);
    price.classList.remove("pulse"); void price.offsetWidth; price.classList.add("pulse");
    renderBagFoot(true);
  } else {
    const top = sBody.scrollTop;
    showBag(false);
    sBody.scrollTop = top;
  }
}
function showBag(animate = true) {
  setStep(1);
  sTitle.textContent = "Sua sacola"; sBack.hidden = true;
  const lines = cartLines();
  sBody.innerHTML = lines.length
    ? `<p class="hint">Revise os itens antes de continuar.</p>` + lines.map(({ key, item: i, qty, addons, unit, note }) => { const img = safeUrl(i.img); return `
      <div class="line" data-line="${esc(key)}">
        <div class="lthumb" ${img ? `style="background-image:url(${esc(img)})"` : ""}>${img ? "" : esc(i.emoji || "🍔")}</div>
        <div class="linfo"><b>${esc(i.name)}</b><small>${addons.length ? addons.map(a => "+ " + esc(a.name)).join(", ") + " · " : ""}${brl(unit)} cada</small>${note ? `<small class="item-note">Cozinha: ${esc(note)}</small>` : ""}
          <div class="qty"><button type="button" data-q="-1" data-id="${esc(key)}" aria-label="Diminuir quantidade de ${esc(i.name)}">−</button><span class="qty-n">${qty}</span><button type="button" data-q="1" data-id="${esc(key)}" aria-label="Aumentar quantidade de ${esc(i.name)}">+</button></div></div>
        <b class="lprice">${brl(unit * qty)}</b>
      </div>`; }).join("") + `<button class="ghost" data-close type="button">+ Adicionar mais itens</button>`
    : `<p class="empty">Sua sacola está vazia.</p><button class="ghost" data-close type="button">Ver cardápio</button>`;
  renderBagFoot(lines.length > 0);
  if (animate) stepAnim();
}

/* ---- Etapa 2: dados, entrega e pagamento ---- */
const FIELDS = { "f-name": "name", "f-phone": "phone", "f-bairro": "bairro", "f-street": "street", "f-number": "number", "f-comp": "comp", "f-note": "note" };
function showCheckout() {
  setStep(2);
  sTitle.textContent = "Entrega e pagamento"; sBack.hidden = false; sBack.onclick = () => { showBag(); sBody.scrollTop = 0; };
  sBody.innerHTML = `
    <section class="grp"><h3>👤 Seus dados</h3>
    <input id="f-site" name="contact_hp" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px;height:0;opacity:0">
    <label>Nome e Sobrenome<input id="f-name" autocomplete="name"></label>
    <label>WhatsApp<input id="f-phone" inputmode="tel" autocomplete="tel" placeholder="(00) 00000-0000"></label>
    </section>
    <section class="grp"><h3>📍 Entrega</h3>
    <label>Bairro<select id="f-bairro"><option value="">Selecione o bairro</option>
      ${NEIGHBORHOODS.map(n => `<option value="${esc(n.name)}">${esc(n.name)} — ${brl(n.fee)}</option>`).join("")}</select></label>
    <div class="row2">
      <label>Rua ou avenida<input id="f-street" autocomplete="street-address" placeholder="Nome da rua"></label>
      <button class="pin" id="mapBtn" type="button" aria-label="Marcar local no mapa"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/></svg></button>
    </div>
    <small class="hint" id="mapInfo"></small>
    <div class="row2 num"><label>Número (opcional)<input id="f-number" inputmode="numeric" placeholder="Nº"></label><label>Complemento (opcional)<input id="f-comp" placeholder="Apto, bloco etc."></label></div>
    <label class="check"><input type="checkbox" id="f-remember"> Lembrar meus dados neste aparelho</label>
    <small class="hint">Ficam salvos só neste celular, para o próximo pedido.</small>
    </section>
    <section class="grp"><h3>💳 Pagamento</h3>
    <div class="pays">
      <label class="pay"><input type="radio" name="pay" value="pix"><b>Pix</b><small>QR Code e copia e cola, confirmação automática</small></label>
      <label class="pay"><input type="radio" name="pay" value="cash"><b>Dinheiro</b><small>Pago na entrega</small></label>
      <label class="pay"><input type="radio" name="pay" value="card"><b>Cartão</b><small>Maquininha na entrega</small></label>
    </div>
    <div id="payExtra"></div></section>
    <section class="grp"><h3>🏷️ Cupom de desconto</h3>
    <div class="row2"><label>Código do cupom<input id="f-coupon" autocomplete="off" autocapitalize="characters" placeholder="Ex.: BEMVINDO10"></label><button class="ghost" id="applyCoupon" type="button">Aplicar</button></div>
    <small class="hint" id="couponMsg"></small></section>
    <section class="grp"><h3>🛵 Observação para o entregador</h3>
    <label>Algum detalhe para a entrega? (opcional)<textarea id="f-note" maxlength="300" rows="2" placeholder="Ex.: tocar o interfone, portão azul, deixar na portaria…"></textarea></label>
    <small class="hint">Para alterações nos produtos (ex.: sem cebola), use a observação ao adicionar o item.</small></section>
    <p class="legal">Ao confirmar o pedido, você concorda com o <a href="privacidade.html" target="_blank" rel="noopener">Aviso de Privacidade</a>. Seus dados são usados para preparar e entregar o pedido e são anonimizados após 30 dias.</p>`;
  Object.entries(FIELDS).forEach(([id, k]) => ($("#" + id).value = order[k] || ""));
  if (order.pay) sBody.querySelector(`[name=pay][value=${order.pay}]`).checked = true;
  $("#f-remember").checked = order.remember;
  $("#f-coupon").value = appliedCoupon?.code || "";
  renderPayExtra(); renderCoupon(); setMapInfo(); renderTotals(); revalidateCoupon();
  sBody.scrollTop = 0; // a etapa 2 sempre começa em "Nome completo"
  stepAnim();
}
function renderCoupon() {
  const msg = $("#couponMsg"); if (!msg) return;
  msg.textContent = appliedCoupon ? `✔ ${appliedCoupon.description || appliedCoupon.code} aplicado.` : "Tem cupom? Digite o código e toque em Aplicar.";
  const b = $("#applyCoupon"); if (b) b.textContent = appliedCoupon ? "Remover" : "Aplicar";
}
async function applyCoupon() {
  const inp = $("#f-coupon"); if (!inp) return;
  if (appliedCoupon) { appliedCoupon = null; inp.value = ""; renderCoupon(); renderTotals(); return; }
  const code = inp.value.trim().toUpperCase();
  if (!code || !backendOn()) return (renderCoupon(), $("#couponMsg").textContent = code ? "Cupom indisponível sem conexão." : "Digite um código.");
  const btn = $("#applyCoupon"); if (btn) btn.disabled = true;
  try {
    const r = await previewCoupon(code, subtotal(), feeOf() || 0);
    if (r.ok) { appliedCoupon = { code: r.code, type: r.type, value: Number(r.value), description: r.description || "" }; inp.value = r.code; renderCoupon(); }
    else { appliedCoupon = null; renderCoupon(); $("#couponMsg").textContent = r.error || "Cupom inválido."; }
  } catch (e) { renderCoupon(); $("#couponMsg").textContent = e.message || "Não foi possível validar o cupom."; }
  if (btn) btn.disabled = false;
  renderTotals();
}
async function revalidateCoupon() {
  if (!appliedCoupon) return;
  const code = appliedCoupon.code;
  try {
    const r = await previewCoupon(code, subtotal(), feeOf() || 0);
    if (appliedCoupon?.code !== code) return;
    appliedCoupon = r.ok ? { code: r.code, type: r.type, value: Number(r.value), description: r.description || "" } : null;
    renderCoupon(); renderTotals();
  } catch (e) {}
}
function renderPayExtra() {
  $("#payExtra").innerHTML = {
    cash: `<label>Troco para quanto?<input id="f-change" inputmode="decimal" placeholder="R$ 0,00"></label>
           <label class="check"><input type="checkbox" id="f-noChange"> Não preciso de troco</label>`,
    card: `<div class="seg">${["Crédito", "Débito"].map(t => `<label><input type="radio" name="card" value="${t}" ${order.cardType === t ? "checked" : ""}><span>${t}</span></label>`).join("")}</div>
           <p class="hint">O entregador leva a maquininha.</p>`,
    pix: `<p class="hint">Ao confirmar, você recebe o QR Code e o copia e cola. A cozinha começa o preparo quando o pagamento é confirmado.</p>`
  }[order.pay] || "";
  if ($("#f-change")) { $("#f-change").value = order.change; $("#f-change").disabled = order.noChange; $("#f-noChange").checked = order.noChange; }
}
function renderTotals() {
  const f = feeOf(), d = discountOf();
  sFoot.innerHTML = `
    <div class="tot small"><span>Subtotal</span><span>${brl(subtotal())}</span></div>
    <div class="tot small"><span>Taxa de entrega</span><span>${f === undefined ? "Selecione o bairro" : brl(f)}</span></div>
    ${d > 0 ? `<div class="tot small"><span>Desconto (${esc(appliedCoupon.code)})</span><span>- ${brl(d)}</span></div>` : ""}
    <div class="tot"><span>Total</span><b class="green">${brl(totalOf())}</b></div>
    <p class="err" id="err" role="alert"></p>
    <button class="cta" id="confirm" type="button">Confirmar pedido</button>`;
}
sBody.addEventListener("input", e => {
  const t = e.target;
  sBody.querySelector(`.field-err[data-for="${t.id || t.name}"]`)?.remove(); t.classList.remove("invalid"); t.removeAttribute?.("aria-invalid");
  if (t.id === "f-phone") t.value = maskPhone(t.value);
  if (t.id === "f-number") t.value = t.value.replace(/[^\dA-Za-z]/g, "").toUpperCase().slice(0, 6);
  if (FIELDS[t.id]) order[FIELDS[t.id]] = t.value;
  if (t.id === "f-bairro") renderTotals();
  if (t.id === "f-remember") order.remember = t.checked;
  if (t.id === "f-coupon") $("#couponMsg").textContent = "";
  if (t.id === "f-change") { t.value = maskMoney(t.value); order.change = t.value; }
  if (t.id === "f-noChange") { order.noChange = t.checked; if (t.checked) order.change = ""; renderPayExtra(); }
  if (t.name === "pay") { order.pay = t.value; renderPayExtra(); $("#payExtra").scrollIntoView({ behavior: "smooth", block: "nearest" }); }
  if (t.name === "card") order.cardType = t.value;
});

function validate() {
  const e = [], change = moneyToNumber(order.change);
  if (order.name.trim().split(/\s+/).length < 2) e.push(["f-name", "Campo obrigatório: informe nome e sobrenome."]);
  if (order.phone.replace(/\D/g, "").length < 10) e.push(["f-phone", "Campo obrigatório: informe um WhatsApp válido, com DDD."]);
  if (!order.bairro) e.push(["f-bairro", "Campo obrigatório: selecione o bairro."]);
  if (order.street.trim().length < 3) e.push(["f-street", "Campo obrigatório: informe a rua ou avenida."]);
  if (!order.pay) e.push(["pay", "Escolha a forma de pagamento."]);
  else if (order.pay === "cash" && !order.noChange && !(change >= totalOf()))
    e.push(["f-change", `Informe o troco (a partir de ${brl(totalOf())}) ou marque "Não preciso de troco".`]);
  return e;
}
// Mostra cada aviso logo abaixo do seu campo
function showErrors(errs) {
  document.querySelectorAll(".field-err").forEach(x => x.remove());
  document.querySelectorAll(".invalid").forEach(x => x.classList.remove("invalid"));
  document.querySelectorAll("[aria-invalid]").forEach(x => x.removeAttribute("aria-invalid"));
  errs.forEach(([id, msg]) => {
    const input = $("#" + id), m = document.createElement("small");
    m.className = "field-err"; m.dataset.for = id; m.textContent = msg;
    input?.classList.add("invalid"); input?.setAttribute("aria-invalid", "true");
    if (id === "pay") $(".pays").after(m);
    else if (id === "f-street") input.closest(".row2").after(m);
    else input.closest("label").append(m);
  });
}
function buildSummary() {
  const pay = { pix: "Pix", cash: order.noChange ? "Dinheiro (sem troco)" : `Dinheiro (troco para ${brl(moneyToNumber(order.change))})`, card: `Cartão de ${order.cardType} (maquininha na entrega)` }[order.pay];
  return [`*Novo pedido - Espaço Burguer*`, ...cartLines().map(l => `${l.qty}x ${l.item.name}${l.addons.length ? " (+ " + l.addons.map(a => a.name).join(", ") + ")" : ""}${l.note ? ` [cozinha: ${l.note}]` : ""} - ${brl(l.unit * l.qty)}`), ``,
    `Subtotal: ${brl(subtotal())}`, `Taxa de entrega (${order.bairro}): ${brl(feeOf())}`,
    ...(discountOf() > 0 ? [`Desconto (${appliedCoupon.code}): - ${brl(discountOf())}`] : []), `*Total: ${brl(totalOf())}*`, ``,
    `*Cliente:* ${order.name} - ${order.phone}`,
    `*Endereço:* ${order.street}, ${order.number || "s/n"}${order.comp ? " - " + order.comp : ""} - ${order.bairro}`,
    order.coords ? `*Local exato:* ${mapsLink(order.coords)}` : ``, `*Pagamento:* ${pay}`,
    ...(order.note.trim() ? [`*Observação para o entregador:* ${order.note.trim()}`] : [])].filter(l => l !== undefined).join("\n");
}
const buildPayload = () => ({
  hp: $("#f-site")?.value || "", // campo-isca: robôs preenchem, pessoas não
  name: order.name.trim(), phone: order.phone.replace(/\D/g, ""), neighborhood: order.bairro, street: order.street.trim(),
  number: order.number, complement: order.comp.trim(), note: order.note.trim(), coupon: appliedCoupon?.code || null,
  lat: order.coords?.lat ?? null, lng: order.coords?.lng ?? null,
  payment: order.pay, card_type: order.pay === "card" ? order.cardType : null,
  change_for: order.pay === "cash" && !order.noChange ? moneyToNumber(order.change) : null,
  items: cartLines().map(l => ({ id: l.item.id, qty: l.qty, addons: l.addons.map(a => a.id), note: l.note || "" }))
});
async function confirmOrder() {
  const errs = validate();
  showErrors(errs);
  if (errs.length) {
    $(".field-err").scrollIntoView({ block: "center", behavior: "smooth" });
    $("#" + errs[0][0])?.focus({ preventScroll: true });
    return;
  }
  try {
    if (order.remember) { const keep = { ...order }; delete keep.remember; delete keep.note; localStorage.setItem("customer", JSON.stringify({ ...keep, pay: "", change: "", noChange: false })); }
    else localStorage.removeItem("customer"); // sem a caixinha marcada, nada fica guardado
  } catch (e) {}
  sentOrder = null;
  if (backendOn()) {
    const btn = $("#confirm"); btn.disabled = true; btn.textContent = "Enviando...";
    try { sentOrder = await createOrder(buildPayload()); }
    catch (e) { $("#err").textContent = e.message; btn.disabled = false; btn.textContent = "Confirmar pedido"; return; }
  }
  if (sentOrder) { // pedido gravado no banco: limpa a sacola e vai direto para o acompanhamento
    clearCart();
    addOrder(sentOrder.token);
    return showTracking(sentOrder.token);
  }
  showDone();
}
function showDone() {
  setStep(3);
  sTitle.textContent = "Pedido confirmado"; sBack.hidden = true; sBody.scrollTop = 0;
  const summary = buildSummary();
  sBody.innerHTML = `<p class="hint">Resumo do pedido</p><pre class="summary" id="sum"></pre>` + (order.pay === "pix"
    ? `<div class="pix"><b>Pague com Pix</b><code>${PIX_DEMO}</code><button class="ghost" id="copyPix" type="button">Copiar código</button>
       <small>Código de exemplo: o real será gerado pelo provedor de Pix quando o backend estiver pronto.</small></div>` : "");
  $("#sum").textContent = summary.replace(/\*/g, "");
  // Com o backend ligado o pedido já foi para a cozinha; sem ele, segue para o WhatsApp da loja
  if (sentOrder) { sTitle.textContent = "Pedido recebido"; try { localStorage.setItem("lastOrder", sentOrder.token); } catch (e) {} }
  sFoot.innerHTML = (sentOrder ? "" : `<a class="cta" target="_blank" rel="noopener" href="https://wa.me/${STORE.whatsapp}?text=${encodeURIComponent(summary)}">Enviar pedido pelo WhatsApp</a>`)
    + `<button class="ghost" id="finish" type="button">Voltar ao cardápio</button>`;
  stepAnim();
}

/* ---- Mapa (Leaflet + OpenStreetMap, carregado só quando necessário) ---- */
let map, leafletReady;
function loadLeaflet() {
  leafletReady ??= new Promise((ok, fail) => {
    const css = Object.assign(document.createElement("link"), { rel: "stylesheet", href: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css" });
    const cssDone = new Promise(r => { css.onload = r; css.onerror = r; });
    const js = Object.assign(document.createElement("script"), { src: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js" });
    js.onload = () => cssDone.then(ok);
    js.onerror = () => { leafletReady = null; fail(); };
    document.head.append(css, js);
  });
  return leafletReady;
}
// Google Maps: só carrega quando o cliente abre o mapa (cada abertura conta 1 "map load")
function loadGoogle() {
  window.gmapsReady ??= new Promise((ok, fail) => {
    window.__gm = ok;
    window.gm_authFailure = () => { $("#mapMsg").textContent = "Google Maps recusou a chave: ative a Maps JavaScript API, o faturamento e inclua o endereço do site nas restrições da chave."; };
    const s = Object.assign(document.createElement("script"), { src: `https://maps.googleapis.com/maps/api/js?key=${STORE.googleKey}&callback=__gm` });
    s.onerror = () => { window.gmapsReady = null; fail(); };
    document.head.append(s);
  });
  return window.gmapsReady;
}
// Mesmo formato do mapa Leaflet (setView, getCenter, invalidateSize), para o resto do código não mudar
function makeGoogleMap(start, zoom) {
  const g = new google.maps.Map($("#map"), { center: { lat: start[0], lng: start[1] }, zoom, mapTypeId: "hybrid", disableDefaultUI: true, zoomControl: true, gestureHandling: "greedy", clickableIcons: false });
  return {
    setView: (ll, z) => { g.setCenter({ lat: ll[0], lng: ll[1] }); if (z) g.setZoom(z); },
    getCenter: () => ({ lat: g.getCenter().lat(), lng: g.getCenter().lng() }),
    invalidateSize: () => google.maps.event.trigger(g, "resize")
  };
}
// Reserva (sem chave do Google): satélite da Esri com nomes de ruas
function satelliteLayers() {
  const esri = p => `https://services.arcgisonline.com/ArcGIS/rest/services/${p}/MapServer/tile/{z}/{y}/{x}`;
  return [L.tileLayer(esri("World_Imagery"), { maxNativeZoom: 18, maxZoom: 19, attribution: "Imagens © Esri, Maxar, Earthstar Geographics" }),
          L.tileLayer(esri("Reference/World_Transportation"), { maxNativeZoom: 18, maxZoom: 19 })];
}
function setMapInfo() {
  const c = order.coords;
  $("#mapInfo").innerHTML = c ? `📍 Local marcado no mapa · <a href="${mapsLink(c)}" target="_blank" rel="noopener" style="color:var(--yellow)">ver</a>` : "Toque no pin para marcar o ponto exato da entrega (opcional).";
}
function locate() {
  if (!map) return;
  navigator.geolocation?.getCurrentPosition(
    p => { const ll = [p.coords.latitude, p.coords.longitude]; map.setView(ll, 18); $("#mapMsg").textContent = "Arraste o mapa até o ponto exato."; },
    () => ($("#mapMsg").textContent = "Sem acesso ao GPS. Arraste o mapa até o local da entrega."),
    { enableHighAccuracy: true, timeout: 8000 });
}
async function openMap() {
  $("#mapView").hidden = false;
  try { await (STORE.googleKey ? loadGoogle() : loadLeaflet()); } catch (e) { $("#mapMsg").textContent = "Não foi possível carregar o mapa. Verifique a internet."; return; }
  const c = order.coords, start = c ? [c.lat, c.lng] : [STORE.lat, STORE.lng];
  if (!map) {
    if (STORE.googleKey) map = makeGoogleMap(start, c ? 18 : STORE.zoom);
    else {
      map = L.map("map", { zoomControl: false, maxZoom: 19 }).setView(start, c ? 18 : STORE.zoom);
      satelliteLayers().forEach(l => l.addTo(map));
      L.control.zoom({ position: "topright" }).addTo(map);
    }
  } else map.setView(start, c ? 18 : STORE.zoom);
  setTimeout(() => map.invalidateSize(), 50);
  if (!c) locate();
}
$("#mapBack").onclick = () => ($("#mapView").hidden = true);
$("#mapGps").onclick = locate;
$("#mapOk").onclick = () => {
  const ll = map.getCenter(); // o pin fica fixo no centro da tela
  order.coords = { lat: +ll.lat.toFixed(6), lng: +ll.lng.toFixed(6) };
  $("#mapView").hidden = true; setMapInfo();
};
