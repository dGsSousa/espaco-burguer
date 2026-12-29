// Pedidos em andamento: atualização a cada 6 s, aviso sonoro e impressão automática
const Orders = {
  data: [], known: null, filter: "all", onUpdate: null,
  NAMES: { awaiting_payment: "Aguardando pagamento", received: "Novo", preparing: "Em preparo", out_for_delivery: "Em entrega" },
  NEXT: { awaiting_payment: ["received", "Confirmar pagamento"], received: ["preparing", "Iniciar preparo"], preparing: ["out_for_delivery", "Saiu para entrega"], out_for_delivery: ["delivered", "Entregue"] },
  count(s) { return this.data.filter(o => o.status === s).length; },
  start() { this.load(); this.timer = setInterval(() => !document.hidden && this.load(), 6000); },
  stop() { clearInterval(this.timer); Sound.stop(); this.known = null; },
  async load() {
    try {
      this.data = await api("orders?select=*,order_items(*)&status=in.(awaiting_payment,received,preparing,out_for_delivery)&order=created_at.asc");
      this.detectNew(); this.remind();
      $("#sync").textContent = "● Online · " + new Date().toLocaleTimeString("pt-BR"); $("#sync").classList.remove("bad");
    } catch (e) { $("#sync").textContent = "● Sem conexão"; $("#sync").classList.add("bad"); }
    this.onUpdate?.();
  },
  detectNew() {
    const first = !this.known, ids = new Set(this.data.map(o => o.id));
    const fresh = first ? [] : this.data.filter(o => !this.known.has(o.id));
    if (fresh.length) {
      const o = fresh[0];
      Sound.play("order"); toast(`🔔 Novo pedido #${o.id}!`);
      notify(`Novo pedido #${o.id}`, `${o.customer_name} · ${brl(o.total)} · ${o.neighborhood}${o.payment === "pix" ? " · Pix" : ""}`);
      flashTitle(`${fresh.length} novo(s) pedido(s)`);
    }
    this.known = ids;
    const done = new Set(JSON.parse(localStorage.getItem("printed") || "[]"));   // pedidos já impressos
    this.data.filter(o => o.status === "received" && !done.has(o.id)).forEach(o => { done.add(o.id); if (!first && Print.auto()) Print.send(o); });
    localStorage.setItem("printed", JSON.stringify([...done].slice(-300)));
  },
  // Lembrete sonoro a cada 60 s se houver pedido novo esperando há mais de 4 min
  remind() {
    const now = Date.now(), wait = this.data.filter(o => o.status === "received" && now - new Date(o.created_at) > 240000);
    if (!wait.length) return;
    if (now - (this.remindAt || 0) > 60000) { this.remindAt = now; Sound.play("remind"); toast(`⏰ Pedido #${wait[0].id} esperando há mais de 4 min`, true); }
  },
  card(o) {
    const mins = Math.max(0, Math.round((Date.now() - new Date(o.created_at)) / 60000)), nx = this.NEXT[o.status];
    const pay = { pix: "Pix", cash: o.change_for ? `Dinheiro (troco p/ ${brl(o.change_for)})` : "Dinheiro (sem troco)", card: `Cartão ${esc(o.card_type || "")}` }[o.payment];
    const items = o.order_items.map(i => `<li>${i.qty}x ${esc(i.name)}${i.addons?.length ? `<small> + ${i.addons.map(a => esc(a.name)).join(", ")}</small>` : ""}${i.note ? `<small class="note"> 📝 ${esc(i.note)}</small>` : ""}</li>`).join("");
    return `<article class="o s-${o.status}"><div class="h"><b>#${o.id}</b><span>${this.NAMES[o.status]} · ${mins} min</span></div>
      <p><b>${esc(o.customer_name)}</b> · <a href="https://wa.me/55${esc(o.customer_phone)}" target="_blank" rel="noopener">WhatsApp</a></p>
      <p>${esc(o.street)}, ${esc(o.house_number || "s/n")}${o.complement ? " - " + esc(o.complement) : ""} · ${esc(o.neighborhood)}${o.lat ? ` · <a href="https://www.google.com/maps?q=${o.lat},${o.lng}" target="_blank" rel="noopener">mapa</a>` : ""}</p>
      ${o.note ? `<p class="note">📝 <b>Obs:</b> ${esc(o.note)}</p>` : ""}
      <ul>${items}</ul><p class="tot"><span>${pay}${Number(o.discount) > 0 ? ` · cupom ${esc(o.coupon_code || "")} (- ${brl(o.discount)})` : ""}</span><b>${brl(o.total)}</b></p>
      <div class="btns">${nx ? `<button class="go" data-id="${o.id}" data-to="${nx[0]}">${nx[1]}</button>` : ""}<button data-print="${o.id}" aria-label="Imprimir">🖨️</button><button class="no" data-id="${o.id}" data-to="cancelled">Cancelar</button></div></article>`;
  },
  view(el) {
    const draw = () => {
      const tabs = [["all", "Todos", this.data.length], ...Object.entries(this.NAMES).map(([k, v]) => [k, v, this.count(k)])];
      const list = this.data.filter(o => this.filter === "all" || o.status === this.filter);
      el.innerHTML = `<nav class="tabs">${tabs.map(([k, v, c]) => `<button class="${this.filter === k ? "on" : ""}" data-f="${k}">${v} <i>${c}</i></button>`).join("")}</nav>` + (list.map(o => this.card(o)).join("") || `<p class="empty">Nenhum pedido.</p>`);
    };
    el.onclick = async e => {
      const f = e.target.closest("[data-f]"), p = e.target.closest("[data-print]"), b = e.target.closest("[data-to]");
      if (f) { this.filter = f.dataset.f; draw(); }
      if (p) { const o = this.data.find(o => o.id == p.dataset.print); if (o) Print.send(o); }
      if (b) {
        if (b.dataset.to === "cancelled" && !confirm("Cancelar este pedido?")) return;
        Sound.stop();
        try { await save(`orders?id=eq.${b.dataset.id}`, "PATCH", { status: b.dataset.to }); this.load(); } catch (err) { toast(err.message, true); }
      }
    };
    this.onUpdate = draw; draw();
  }
};
