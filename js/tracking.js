// Acompanhamento do pedido (mesmo painel; consulta a cada 8 s). Com 2+ pedidos: botão "Meus Pedidos".
const LABELS = { awaiting_payment: "Aguardando pagamento", received: "Pedido recebido", preparing: "Em preparo", out_for_delivery: "Saiu para entrega", delivered: "Entregue", cancelled: "Cancelado" };
const MESSAGES = {
  awaiting_payment: "Estamos aguardando o pagamento do Pix para começar o preparo.",
  received: "Recebemos seu pedido! Já vamos começar a preparar.",
  preparing: "Seu pedido está sendo preparado com carinho.",
  out_for_delivery: "Seu pedido saiu para entrega e logo chega até você!",
  delivered: "Pedido entregue. Bom apetite! 🍔",
  cancelled: "Este pedido foi cancelado. Se tiver dúvidas, fale com a loja."
};
const FINISHED = ["delivered", "cancelled"];
const dismissOnClose = new Set(); // pedidos finalizados vistos pelo cliente: saem da faixa ao fechar o painel
let pollTimer;
const statuses = {}; // pedidos em andamento deste aparelho: código -> último status
const trackLink = tk => `${location.origin}${location.pathname}?pedido=${tk}`;
const hhmm = iso => (iso ? new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "");
const since = s => hhmm(s.log?.[s.status] || s.updated_at);

// Códigos dos pedidos (sem dados pessoais; guarda os 3 mais recentes)
const getOrders = () => { try { return JSON.parse(localStorage.getItem("orders")) || []; } catch (e) { return []; } };
const setOrders = a => { try { localStorage.setItem("orders", JSON.stringify(a.slice(-3))); } catch (e) {} };
const addOrder = tk => setOrders(getOrders().filter(x => x !== tk).concat(tk));
const dropOrder = tk => setOrders(getOrders().filter(x => x !== tk));
const fitBanners = () => document.documentElement.style.setProperty("--banner-h", $("#trackBanners").offsetHeight + "px");

// Mantém o pedido na faixa mesmo depois de finalizado; só some se o servidor não o encontrar
// ou quando o cliente abre o acompanhamento e fecha o painel por conta própria.
function track(s, tk) {
  if (!s) { delete statuses[tk]; dropOrder(tk); return; }
  statuses[tk] = s;
}
function dismissFinishedOrders() {
  if (!dismissOnClose.size) return;
  dismissOnClose.forEach(tk => { delete statuses[tk]; dropOrder(tk); });
  dismissOnClose.clear();
  renderBanners();
}
const BANNER_EMOJI = { awaiting_payment: "⏳", received: "📥", preparing: "👨‍🍳", out_for_delivery: "🛵", delivered: "✅", cancelled: "⚠️" };
const bannerBtn = (cls, attr, text) => `<button class="track-banner st-${cls}" type="button" ${attr}><span><span class="emo" aria-hidden="true">${BANNER_EMOJI[cls] || "🛵"}</span> ${text}</span><span aria-hidden="true">›</span></button>`;
function renderBanners() {
  const box = $("#trackBanners"), list = Object.entries(statuses);
  let html = "";
  if (list.length === 1) html = bannerBtn(list[0][1].status, `data-token="${list[0][0]}"`, `Seu pedido · ${LABELS[list[0][1].status]}`);
  else if (list.length > 1) {
    const top = ["out_for_delivery", "preparing", "received", "awaiting_payment", "delivered", "cancelled"].find(k => list.some(([, s]) => s.status === k));
    html = bannerBtn(top, "data-all", `Meus Pedidos (${list.length})`);
  }
  if (box.dataset.h !== html) { box.innerHTML = html; box.dataset.h = html; }
  fitBanners();
  if ($("#myOrders")) renderMyOrders();
}
$("#trackBanners").onclick = e => {
  const b = e.target.closest(".track-banner");
  if (b) b.dataset.all !== undefined ? showMyOrders() : showTracking(b.dataset.token);
};
const updateBanner = (s, tk) => { track(s, tk); renderBanners(); };
async function refreshBanners() {
  await Promise.all(getOrders().map(async tk => {
    const cur = statuses[tk];
    if (cur && FINISHED.includes(cur.status)) return; // status final não muda mais; não precisa consultar
    try { track(await getOrderStatus(tk), tk); } catch (e) {}
  }));
  renderBanners();
}

// Lista de todos os pedidos
function renderMyOrders() {
  $("#myOrders").innerHTML = Object.entries(statuses).map(([tk, s]) =>
    `<button class="myo st-${s.status}" type="button" data-token="${tk}"><b>${esc(LABELS[s.status])}</b><small>desde as ${since(s)} · ${brl(s.total)}</small><span aria-hidden="true">›</span></button>`).join("")
    || `<p class="hint">Nenhum pedido em andamento.</p>`;
}
function showMyOrders() {
  clearTimeout(pollTimer);
  setStep(0);
  Object.entries(statuses).forEach(([tk, s]) => { if (FINISHED.includes(s.status)) dismissOnClose.add(tk); }); // status final já visível na lista
  sheet.classList.add("open"); document.body.style.overflow = "hidden";
  sTitle.textContent = "Meus Pedidos"; sBack.hidden = true;
  sBody.innerHTML = `<div id="myOrders"></div>`; renderMyOrders(); sBody.scrollTop = 0;
  sFoot.innerHTML = `<button class="cta" data-close type="button">Voltar ao cardápio</button>`;
}

// Detalhe de um pedido, com o horário de cada etapa
function renderTracking(box, s, token) {
  updateBanner(s, token);
  sBack.hidden = Object.keys(statuses).length < 2;
  if (!s) { box.innerHTML = `<p class="track-msg">Pedido não encontrado.</p>`; return; }
  if (FINISHED.includes(s.status)) dismissOnClose.add(token); // ao fechar o painel, a faixa deste pedido some
  const steps = (s.payment === "pix" ? ["awaiting_payment"] : []).concat(["received", "preparing", "out_for_delivery", "delivered"]);
  const idx = s.status === "delivered" ? steps.length : steps.indexOf(s.status);
  box.innerHTML = `<p class="track-msg">${MESSAGES[s.status]}</p>`
    + (s.status === "cancelled" ? "" : `<ol class="steps st-${s.status}">${steps.map((k, i) => `<li class="${i < idx ? "done" : i === idx ? "now" : ""}"><i></i><span>${LABELS[k]}</span><small>${i <= idx ? hhmm(s.log?.[k]) : ""}</small></li>`).join("")}</ol>`)
    + (s.status === "awaiting_payment" && s.payment === "pix" ? `<div class="pix"><b>Pague com Pix</b><code>${PIX_DEMO}</code><button class="ghost" id="copyPix">Copiar código</button><small>Código de exemplo: o real será gerado pelo provedor de Pix.</small></div>` : "")
    + `<div class="tot small"><span>Total do pedido</span><b>${brl(s.total)}</b></div><p class="hint">Esta tela atualiza sozinha.</p>`;
}
function showTracking(token) {
  clearTimeout(pollTimer);
  setStep(0);
  if (statuses[token] && FINISHED.includes(statuses[token].status)) dismissOnClose.add(token); // já finalizado: sai da faixa ao fechar
  sheet.classList.add("open"); document.body.style.overflow = "hidden";
  sTitle.textContent = "Acompanhar pedido"; sBack.hidden = Object.keys(statuses).length < 2; sBack.onclick = showMyOrders;
  sBody.innerHTML = `<div id="trackBox"><p class="hint">Carregando…</p></div>`; sBody.scrollTop = 0;
  sFoot.innerHTML = `<button class="ghost" id="copyLink" type="button" data-link="${trackLink(token)}">Copiar link do pedido</button><button class="cta" data-close type="button">Voltar ao cardápio</button>`;
  const tick = async () => {
    const box = $("#trackBox");
    if (!box || !sheet.classList.contains("open")) return; // saiu desta tela: para de consultar
    let stop = false;
    if (!document.hidden) {
      try { const s = await getOrderStatus(token); renderTracking(box, s, token); stop = !s || FINISHED.includes(s.status); }
      catch (e) { box.innerHTML = `<p class="track-msg">Não foi possível carregar o pedido. Verifique sua conexão.</p>`; }
    }
    if (!stop) pollTimer = setTimeout(tick, 8000);
  };
  tick();
}
sheet.addEventListener("click", e => {
  const c = e.target.closest("#copyLink"), m = e.target.closest(".myo");
  if (c) navigator.clipboard?.writeText(c.dataset.link).then(() => (c.textContent = "Link copiado!"));
  if (m) showTracking(m.dataset.token);
});

// Ao abrir o site: link com ?pedido=CÓDIGO abre o acompanhamento; pedidos em andamento viram faixa no topo
(async () => {
  if (!backendOn()) return;
  const param = new URLSearchParams(location.search).get("pedido");
  if (param) { addOrder(param); history.replaceState(null, "", location.pathname); showTracking(param); }
  try { const old = localStorage.getItem("lastOrder"); if (old) { addOrder(old); localStorage.removeItem("lastOrder"); } } catch (e) {}
  refreshBanners();
  setInterval(() => { if (!document.hidden) refreshBanners(); }, 15000);
})();
