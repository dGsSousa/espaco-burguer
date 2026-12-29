// Relatório de vendas simples (por período). Novos relatórios: adicionar cartões em Reports.run().
const Reports = {
  view(el) {
    el.innerHTML = `<nav class="tabs">${[[0, "Hoje"], [7, "7 dias"], [30, "30 dias"]].map(([d, l], i) => `<button data-d="${d}" class="${i ? "" : "on"}">${l}</button>`).join("")}</nav><div id="rep"><p class="hint">Carregando…</p></div>`;
    el.onclick = e => { const b = e.target.closest("[data-d]"); if (b) { el.querySelectorAll("[data-d]").forEach(x => x.classList.toggle("on", x === b)); this.run(+b.dataset.d); } };
    this.run(0);
  },
  async run(days) {
    const from = new Date(); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() - days);
    try {
      const rows = await api(`orders?select=total,delivery_fee,payment,status&created_at=gte.${from.toISOString()}`);
      const ok = rows.filter(r => r.status !== "cancelled"), sum = (a, f = r => r.total) => a.reduce((s, r) => s + Number(f(r)), 0), by = p => sum(ok.filter(r => r.payment === p));
      const card = (l, v) => `<div class="card"><small>${l}</small><b>${v}</b></div>`;
      $("#rep").innerHTML = `<div class="cards">${card("Faturamento", brl(sum(ok)))}${card("Pedidos", ok.length)}${card("Ticket médio", brl(ok.length ? sum(ok) / ok.length : 0))}${card("Taxas de entrega", brl(sum(ok, r => r.delivery_fee)))}</div>
        <div class="cards">${card("Pix", brl(by("pix")))}${card("Dinheiro", brl(by("cash")))}${card("Cartão", brl(by("card")))}${card("Cancelados", rows.length - ok.length)}</div>`;
    } catch (e) { $("#rep").innerHTML = `<p class="bad">${esc(e.message)}</p>`; }
  }
};
