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
let pollTimer, bannerToken;
const trackLink = t => `${location.origin}${location.pathname}?pedido=${t}`;

// Faixa "Acompanhar meu pedido" no topo do cardápio (some quando o pedido termina)
function updateBanner(s, token) {
  const b = $("#trackBanner");
  if (!s || FINISHED.includes(s.status)) { b.hidden = true; try { localStorage.removeItem("lastOrder"); } catch (e) {} return; }
  bannerToken = token; b.hidden = false;
  b.innerHTML = `<span>🛵 Pedido nº ${s.number} · ${LABELS[s.status]}</span><span>›</span>`;
}
$("#trackBanner").onclick = () => showTracking(bannerToken);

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

// Ao abrir o site: link com ?pedido=CÓDIGO abre o acompanhamento; senão, mostra a faixa se houver pedido em andamento
(async () => {
  if (!backendOn()) return;
  const param = new URLSearchParams(location.search).get("pedido");
  if (param) {
    try { localStorage.setItem("lastOrder", param); } catch (e) {}
    history.replaceState(null, "", location.pathname);
    return showTracking(param);
  }
  let token = null;
  try { token = localStorage.getItem("lastOrder"); } catch (e) {}
  if (!token) return;
  try { updateBanner(await getOrderStatus(token), token); } catch (e) {}
})();
