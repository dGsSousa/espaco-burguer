// Impressão do pedido na térmica. Tudo passa por Print.send(): para trocar a forma de imprimir
// (ex.: Bluetooth/ESC-POS silencioso) basta alterar esta função; o texto vem de Print.lines().
const Print = {
  cols: () => +localStorage.getItem("printCols") || 32,           // 32 colunas = papel 58 mm, 48 = 80 mm
  auto: () => localStorage.getItem("autoPrint") === "1",
  lines(o) {
    const W = this.cols(), line = "-".repeat(W), ctr = t => " ".repeat(Math.max(0, (W - t.length) >> 1)) + t;
    const row = (l, r) => l.slice(0, W - r.length - 1).padEnd(W - r.length) + r;
    const wrap = t => (String(t).match(new RegExp(`.{1,${W}}(?:\\s+|$)`, "g")) || [""]).map(x => x.trim());
    const pay = { pix: o.status === "awaiting_payment" ? "Pix - AGUARDANDO PAGAMENTO (nao preparar)" : "Pix (PAGO)", cash: o.change_for ? `Dinheiro - troco p/ ${brl(o.change_for)} (levar ${brl(o.change_for - o.total)})` : "Dinheiro - sem troco", card: `Cartao ${o.card_type || ""} (maquininha)` }[o.payment];
    return [ctr("ESPACO BURGUER"), ctr(`PEDIDO #${o.id}  ${hhmm(o.created_at)}`), line,
      ...wrap(`Cliente: ${o.customer_name}`), `Tel: ${o.customer_phone}`,
      ...wrap(`End: ${o.street}, ${o.house_number || "s/n"}${o.complement ? " - " + o.complement : ""}`), ...wrap(`Bairro: ${o.neighborhood}`),
      ...(o.lat ? [`Mapa: google.com/maps?q=${o.lat},${o.lng}`] : []), line,
      ...o.order_items.flatMap(i => [row(`${i.qty}x ${i.name}`, brl(i.unit_price * i.qty)), ...(i.addons || []).map(a => `   + ${a.name}`), ...(i.note ? wrap(`   OBS: ${i.note}`) : [])]), line,
      row("Subtotal", brl(o.subtotal)), row("Entrega", brl(o.delivery_fee)), ...(Number(o.discount) > 0 ? [row(`Desconto${o.coupon_code ? " " + o.coupon_code : ""}`, "-" + brl(o.discount))] : []),
      row("TOTAL", brl(o.total)), line, ...wrap(`Pagamento: ${pay}`), ...(o.note ? wrap(`Obs do pedido: ${o.note}`) : []), "", "", ""];
  },
  send(o) { this.browserPrint(this.lines(o)); },
  browserPrint(lines) {
    const f = Object.assign(document.createElement("iframe"), { style: "position:fixed;width:0;height:0;border:0" });
    document.body.append(f);
    const d = f.contentDocument, w = this.cols() === 32 ? "54mm" : "76mm";
    d.open(); d.write(`<style>@page{margin:0}body{margin:2mm}pre{font:${this.cols() === 32 ? 9 : 9.5}px/1.3 monospace;width:${w};white-space:pre-wrap}</style><pre>${esc(lines.join("\n"))}</pre>`); d.close();
    setTimeout(() => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 3000); }, 150);
  },
  view(el) {
    el.innerHTML = `<div class="panel"><h3>Largura do papel</h3>
      <div class="seg" role="group" aria-label="Largura do papel">${[[32, "58 mm"], [48, "80 mm"]].map(([c, l]) => `<button type="button" data-c="${c}" class="${this.cols() === c ? "on" : ""}" aria-pressed="${this.cols() === c}">${l}</button>`).join("")}</div>
      <label class="chk"><input type="checkbox" id="auto" ${this.auto() ? "checked" : ""}> Imprimir pedidos novos automaticamente</label>
      <button class="btn hot" id="test" type="button">🖨️ Imprimir teste</button>
      <p class="hint">Impressão automática: no computador, abra o Chrome com <b>--kiosk-printing</b> para imprimir sem confirmar. No celular a janela de impressão aparece a cada pedido; a impressão silenciosa por Bluetooth é a próxima etapa.</p></div>`;
    el.onclick = e => {
      const c = e.target.closest("[data-c]");
      if (c) { localStorage.setItem("printCols", c.dataset.c); this.view(el); }
      if (e.target.closest("#test")) this.send({ id: 0, created_at: new Date().toISOString(), customer_name: "Cliente Teste", customer_phone: "00000000000", street: "Rua Exemplo", house_number: "123", neighborhood: "Centro", payment: "cash", change_for: 100, total: 49.9, subtotal: 45.9, delivery_fee: 4, order_items: [{ qty: 1, name: "Meteoro Bacon", unit_price: 34.9, addons: [{ name: "Bacon extra" }] }, { qty: 1, name: "Batata Clássica", unit_price: 11 }] });
    };
    el.onchange = e => { if (e.target.id === "auto") localStorage.setItem("autoPrint", e.target.checked ? "1" : "0"); };
  }
};
