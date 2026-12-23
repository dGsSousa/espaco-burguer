// Acompanhamento do pedido: abre no mesmo painel e se atualiza sozinho (consulta a cada 8 segundos)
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
let pollTimer;
const trackLink = tk => `${location.origin}${location.pathname}?pedido=${tk}`;

// Pedidos em andamento deste aparelho (só os códigos, sem dados pessoais; guarda os 3 mais recentes)
const getOrders = () => { try { return JSON.parse(localStorage.getItem("orders")) || []; } catch (e) { return []; } };
const setOrders = a => { try { localStorage.setItem("orders", JSON.stringify(a.slice(-3))); } catch (e) {} };
const addOrder = tk => setOrders(getOrders().filter(x => x !== tk).concat(tk));
const dropOrder = tk => setOrders(getOrders().filter(x => x !== tk));
// A altura das faixas empurra a barra de categorias, que também fica fixa
const fitBanners = () => document.documentElement.style.setProperty("--banner-h", $("#trackBanners").offsetHeight + "px");

// Uma faixa fixa no topo para cada pedido em andamento (some quando o pedido termina)
function updateBanner(s, token) {
  const box = $("#trackBanners");
  let b = box.querySelector(`[data-token="${token}"]`);
  if (!s || FINISHED.includes(s.status)) { b?.remove(); dropOrder(token); return fitBanners(); }
  if (!b) { b = document.createElement("button"); b.className = "track-banner"; b.dataset.token = token; b.onclick = () => showTracking(token); box.append(b); }
  b.classList.toggle("go", s.status === "out_for_delivery");
  b.innerHTML = `<span><span class="emo">🛵</span> Pedido nº ${s.number} · ${LABELS[s.status]}</span><span>›</span>`;
  fitBanners();
}
const refreshBanners = () => getOrders().forEach(async tk => { try { updateBanner(await getOrderStatus(tk), tk); } catch (e) {} });

function renderTracking(box, s, token) {
  updateBanner(s, token);
  if (!s) { box.innerHTML = `<p class="track-msg">Pedido não encontrado.</p>`; return; }
  sTitle.textContent = `Pedido nº ${s.number}`;
  const steps = (s.payment === "pix" ? ["awaiting_payment"] : []).concat(["received", "preparing", "out_for_delivery", "delivered"]);
  const idx = s.status === "delivered" ? steps.length : steps.indexOf(s.status);
  box.innerHTML = `<p class="track-msg">${MESSAGES[s.status]}</p>`
    + (s.status === "cancelled" ? "" : `<ol class="steps">${steps.map((k, i) => `<li class="${i < idx ? "done" : i === idx ? "now" : ""}"><i></i><span>${LABELS[k]}</span></li>`).join("")}</ol>`)
    + (s.status === "awaiting_payment" && s.payment === "pix" ? `<div class="pix"><b>Pague com Pix</b><code>${PIX_DEMO}</code><button class="ghost" id="copyPix">Copiar código</button><small>Código de exemplo: o real será gerado pelo provedor de Pix.</small></div>` : "")
    + `<div class="tot small"><span>Total do pedido</span><b>${brl(s.total)}</b></div><p class="hint">Esta tela atualiza sozinha.</p>`;
}

function showTracking(token) {
  clearTimeout(pollTimer);
  sheet.classList.add("open"); document.body.style.overflow = "hidden";
  sTitle.textContent = "Acompanhar pedido"; sBack.hidden = true;
  sBody.innerHTML = `<div id="trackBox"><p class="hint">Carregando…</p></div>`; sBody.scrollTop = 0;
  sFoot.innerHTML = `<button class="ghost" id="copyLink" data-link="${trackLink(token)}">Copiar link do pedido</button><button class="cta" data-close>Voltar ao cardápio</button>`;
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
  const c = e.target.closest("#copyLink");
  if (c) navigator.clipboard?.writeText(c.dataset.link).then(() => (c.textContent = "Link copiado!"));
});

// Ao abrir o site: link com ?pedido=CÓDIGO abre o acompanhamento; os pedidos em andamento viram faixas no topo
(async () => {
  if (!backendOn()) return;
  const param = new URLSearchParams(location.search).get("pedido");
  if (param) { addOrder(param); history.replaceState(null, "", location.pathname); showTracking(param); }
  try { const old = localStorage.getItem("lastOrder"); if (old) { addOrder(old); localStorage.removeItem("lastOrder"); } } catch (e) {}
  refreshBanners();
  setInterval(() => { if (!document.hidden) refreshBanners(); }, 15000);
})();
