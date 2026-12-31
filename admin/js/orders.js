// Pedidos em andamento: atualização a cada 6 s, aviso sonoro e impressão automática
const Orders = {
  data: [], known: null, filter: "all", onUpdate: null,
  NAMES: { awaiting_payment: "Aguardando pagamento", received: "Novo", preparing: "Em preparo", out_for_delivery: "Em entrega" },
  NEXT: { awaiting_payment: ["received", "Confirmar pagamento"], received: ["preparing", "Iniciar preparo"], preparing: null, out_for_delivery: ["delivered", "Entregue"] },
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
  // Aviso de status pelo WhatsApp do próprio aparelho da equipe (não precisa de número/API da empresa)
  waMsg(o) {
    const name = o.customer_name.split(/\s+/)[0] || o.customer_name;
    const msgs = {
      awaiting_payment: `Olá, ${name}! Seu pedido #${o.id} no Espaço Burguer foi registrado e está aguardando a confirmação do pagamento via Pix.`,
      received: `Olá, ${name}! Recebemos seu pedido #${o.id} no Espaço Burguer e já vamos iniciar o preparo. 🍔`,
      preparing: o.kitchen_ready
        ? `Olá, ${name}! Seu pedido #${o.id} no Espaço Burguer está pronto e aguardando o entregador. Já já sai para entrega! 🛵`
        : `Olá, ${name}! Seu pedido #${o.id} no Espaço Burguer está sendo preparado. 👨‍🍳`,
      out_for_delivery: `Olá, ${name}! Seu pedido #${o.id} no Espaço Burguer saiu para entrega. Já está a caminho! 🛵`,
      delivered: `Olá, ${name}! Seu pedido #${o.id} no Espaço Burguer foi entregue. Bom apetite! 🍔`,
      cancelled: `Olá, ${name}! Seu pedido #${o.id} no Espaço Burguer foi cancelado. Se precisar de ajuda, é só responder esta mensagem.`
    };
    return msgs[o.status] || `Olá, ${name}! Aqui é do Espaço Burguer, sobre o seu pedido #${o.id}.`;
  },
  waUrl(o) {
    return `https://wa.me/55${String(o.customer_phone || "").replace(/\D/g, "")}?text=${encodeURIComponent(this.waMsg(o))}`;
  },
  card(o) {
    const mins = Math.max(0, Math.round((Date.now() - new Date(o.created_at)) / 60000)), nx = this.NEXT[o.status];
    const ready = o.status === "preparing" && !!o.kitchen_ready;
    const statusName = ready ? "Aguardando entregador" : this.NAMES[o.status];
    const readyBtn = o.status === "preparing"
      ? `<button class="go ready${ready ? " on" : ""}" type="button" data-ready="${o.id}" data-ready-val="${ready ? "0" : "1"}" aria-pressed="${ready}" title="${ready ? "Clique para desmarcar" : "Marcar pedido como feito"}">${ready ? "✓ Feito" : "Feito"}</button>`
      : "";
    const late = mins >= (o.status === "out_for_delivery" ? 45 : 20);
    const pay = { pix: "Pix", cash: o.change_for ? `Dinheiro (troco p/ ${brl(o.change_for)})` : "Dinheiro (sem troco)", card: `Cartão ${esc(o.card_type || "")}` }[o.payment];
    const items = (o.order_items || []).map(i => `<li><span class="it-q">${i.qty}×</span><span class="it-name">${esc(i.name)}${i.addons?.length ? `<small>+ ${i.addons.map(a => esc(a.name)).join(", ")}</small>` : ""}${i.note ? `<small class="note">Cozinha: ${esc(i.note)}</small>` : ""}</span></li>`).join("");
    const maps = o.lat ? `<a href="https://www.google.com/maps?q=${o.lat},${o.lng}" target="_blank" rel="noopener">Ver no mapa</a>` : "";
    return `<article class="o s-${o.status}${ready ? " ready" : ""}${late ? " late" : ""}">
      <div class="o-head">
        <div class="o-title"><b class="o-id">#${o.id}</b><span class="o-status">${statusName}</span></div>
        <span class="o-time${late ? " late" : ""}">${late ? "⏱ " : ""}${mins} min</span>
      </div>
      <div class="o-client">
        <span class="o-line"><span class="o-ico" aria-hidden="true">👤</span><b>${esc(o.customer_name)}</b></span>
        <a class="o-wa" href="${esc(this.waUrl(o))}" target="_blank" rel="noopener" aria-label="Avisar ${esc(o.customer_name)} pelo WhatsApp sobre o pedido #${o.id}" title="Abrir WhatsApp com o aviso de status do pedido"><span aria-hidden="true">📲</span> Avisar</a>
      </div>
      <p class="o-addr"><span class="o-ico" aria-hidden="true">📍</span><span>${esc(o.street)}, ${esc(o.house_number || "s/n")}${o.complement ? " - " + esc(o.complement) : ""} · ${esc(o.neighborhood)}${maps ? ` · ${maps}` : ""}</span></p>
      <ul class="o-items">${items}</ul>
      <div class="o-pay"><span>${pay}${Number(o.discount) > 0 ? ` · cupom ${esc(o.coupon_code || "")} (- ${brl(o.discount)})` : ""}</span><b>${brl(o.total)}</b></div>
      <div class="btns">${nx ? `<button class="go" type="button" data-id="${o.id}" data-to="${nx[0]}">${nx[1]}</button>` : ""}${readyBtn}<button class="print" type="button" data-print="${o.id}" aria-label="Imprimir pedido #${o.id}" title="Imprimir">🖨️</button><button class="no" type="button" data-id="${o.id}" data-to="cancelled">Cancelar</button></div>
    </article>`;
  },
  view(el) {
    const draw = () => {
      const tabs = [["all", "Todos", this.data.length], ...Object.entries(this.NAMES).map(([k, v]) => [k, v, this.count(k)])];
      const list = this.data.filter(o => this.filter === "all" || o.status === this.filter);
      el.innerHTML = `<nav class="tabs" aria-label="Filtrar pedidos por status">${tabs.map(([k, v, c]) => `<button type="button" class="${this.filter === k ? "on" : ""}" data-f="${k}" aria-pressed="${this.filter === k}">${v} <i>${c}</i></button>`).join("")}</nav>`
        + (list.length ? `<div class="orders">${list.map(o => this.card(o)).join("")}</div>` : `<p class="empty">Nenhum pedido${this.filter === "all" ? "" : " neste status"}.</p>`);
    };
    el.onclick = async e => {
      const f = e.target.closest("[data-f]"), p = e.target.closest("[data-print]"), b = e.target.closest("[data-to]"), rd = e.target.closest("[data-ready]");
      if (f) { this.filter = f.dataset.f; draw(); }
      if (p) { const o = this.data.find(o => o.id == p.dataset.print); if (o) Print.send(o); }
      if (b && !b.disabled) {
        if (b.dataset.to === "cancelled" && !confirm("Cancelar este pedido?")) return;
        Sound.stop();
        b.disabled = true;
        try { await save(`orders?id=eq.${b.dataset.id}`, "PATCH", { status: b.dataset.to }); toast(`Pedido #${b.dataset.id} atualizado ✔`); await this.load(); }
        catch (err) { b.disabled = false; toast(err.message, true); }
      }
      if (rd && !rd.disabled) {
        const val = rd.dataset.readyVal === "1";
        rd.disabled = true;
        try {
          await save(`orders?id=eq.${rd.dataset.ready}`, "PATCH", { kitchen_ready: val });
          toast(val ? `Pedido #${rd.dataset.ready} feito · aguardando entregador` : `Pedido #${rd.dataset.ready} voltou para em preparo`);
          await this.load();
        } catch (err) { rd.disabled = false; toast(err.message, true); }
      }
    };
    this.onUpdate = draw; draw();
  }
};
