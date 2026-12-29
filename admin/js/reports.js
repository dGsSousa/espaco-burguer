// Relatórios avançados: período (com comparativo), top produtos/adicionais, bairros, pagamentos, dias, horários e tempos.
const Reports = {
  view(el) {
    el.innerHTML = `<nav class="tabs" aria-label="Período do relatório">${[[0, "Hoje"], [7, "7 dias"], [30, "30 dias"], [-1, "Personalizado"]].map(([d, l], i) => `<button type="button" data-d="${d}" class="${i ? "" : "on"}" aria-pressed="${i ? "false" : "true"}">${l}</button>`).join("")}</nav>
      <div class="bar rep-dates" id="repDates" hidden><label>De<input type="date" id="repFrom"></label><label>Até<input type="date" id="repTo"></label><button type="button" class="btn hot" id="repGo">Gerar</button></div>
      <div id="rep" aria-live="polite"><p class="hint">Carregando…</p></div>`;
    const isoDay = d => { const x = new Date(d); x.setHours(12, 0, 0, 0); return x.toISOString().slice(0, 10); };
    el.onclick = e => {
      const b = e.target.closest("[data-d]"), go = e.target.closest("#repGo");
      if (b) {
        el.querySelectorAll("[data-d]").forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
        const d = +b.dataset.d, box = $("#repDates", el);
        box.hidden = d !== -1;
        if (d === -1) { if (!$("#repFrom", el).value) { $("#repFrom", el).value = isoDay(Date.now() - 6 * 864e5); $("#repTo", el).value = isoDay(Date.now()); } return; }
        const to = new Date(), from = new Date(); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() - d);
        this.run(from, to, new Date(from - (to - from)), from);
      }
      if (go) {
        const f = $("#repFrom", el).value, t = $("#repTo", el).value;
        if (!f || !t) return toast("Escolha as duas datas.", true);
        const from = new Date(f + "T00:00:00"), to = new Date(t + "T23:59:59.999");
        if (to < from) return toast("A data final deve ser depois da inicial.", true);
        this.run(from, to, new Date(from - (to - from)), from);
      }
    };
    const to = new Date(), from = new Date(); from.setHours(0, 0, 0, 0);
    this.run(from, to, new Date(from - (to - from)), from);
  },
  async run(from, to, pFrom, pTo) {
    const q = (a, b) => api(`orders?select=*,order_items(*)&created_at=gte.${a.toISOString()}&created_at=lt.${b.toISOString()}&order=created_at.asc`);
    try {
      const [rows, prev] = await Promise.all([q(from, to), q(pFrom, pTo)]);
      const calc = list => {
        // Faturamento ignora cancelados e Pix ainda não pagos (aguardando pagamento)
        const ok = list.filter(r => r.status !== "cancelled" && r.status !== "awaiting_payment"), sum = (a, f = r => r.total) => a.reduce((s, r) => s + Number(f(r) || 0), 0);
        return { ok, n: ok.length, rev: sum(ok), ticket: ok.length ? sum(ok) / ok.length : 0, fee: sum(ok, r => r.delivery_fee), disc: sum(ok, r => r.discount),
          cancel: list.filter(r => r.status === "cancelled").length, pending: list.filter(r => r.status === "awaiting_payment").length };
      };
      const cur = calc(rows), old = calc(prev);
      const delta = (a, b) => b ? `${a >= b ? "▲" : "▼"} ${Math.abs((a - b) / b * 100).toFixed(0)}% vs anterior` : "sem base anterior";
      const fmtMin = v => v == null ? "—" : `${Math.round(v)} min`;
      const avg = (a, b) => { const v = cur.ok.map(r => r.status_log?.[a] && r.status_log?.[b] ? (new Date(r.status_log[b]) - new Date(r.status_log[a])) / 60000 : null).filter(x => x != null && x >= 0 && x < 720); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
      const prep = avg("received", "out_for_delivery"), deliv = avg("out_for_delivery", "delivered"), full = avg("received", "delivered");

      const prod = {}, add = {}, hood = {}, pay = {}, dayMap = {}, hourMap = new Array(24).fill(0);
      cur.ok.forEach(r => {
        const t = Number(r.total);
        (hood[r.neighborhood] = hood[r.neighborhood] || { n: 0, rev: 0}); hood[r.neighborhood].n++; hood[r.neighborhood].rev += t;
        (pay[r.payment] = pay[r.payment] || { n: 0, rev: 0 }); pay[r.payment].n++; pay[r.payment].rev += t;
        const dk = new Date(r.created_at).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
        (dayMap[dk] = dayMap[dk] || { n: 0, rev: 0 }); dayMap[dk].n++; dayMap[dk].rev += t;
        hourMap[new Date(r.created_at).getHours()]++;
        (r.order_items || []).forEach(i => {
          (prod[i.name] = prod[i.name] || { q: 0, rev: 0 }); prod[i.name].q += i.qty; prod[i.name].rev += Number(i.unit_price) * i.qty;
          (i.addons || []).forEach(a => { (add[a.name] = add[a.name] || { q: 0, rev: 0 }); add[a.name].q += i.qty; add[a.name].rev += Number(a.price || 0) * i.qty; });
        });
      });
      const top = o => Object.entries(o).sort((a, b) => b[1].rev - a[1].rev);
      const panel = (t, html) => `<div class="panel"><h3>${t}</h3>${html || `<p class="hint">Sem dados no período.</p>`}</div>`;
      const rank = (title, arr) => {
        if (!arr.length) return panel(title, "");
        const max = Math.max(...arr.map(x => x[1]));
        return panel(title, arr.map(([l, v, det]) => `<div class="rep-row"><div class="rep-top"><span>${esc(l)}</span><span>${esc(det)}</span></div><div class="rep-bar"><i style="width:${Math.max(3, Math.round(v / max * 100))}%"></i></div></div>`).join(""));
      };
      const card = (l, v, d) => {
        const color = d?.startsWith("▲") ? "var(--g)" : d?.startsWith("▼") ? "var(--r)" : "var(--mut)";
        return `<div class="card"><small>${l}</small><b>${v}</b>${d ? `<small style="color:${color}">${d}</small>` : ""}</div>`;
      };
      const payName = { pix: "Pix", cash: "Dinheiro", card: "Cartão" }, period = `${from.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })} → ${to.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`;

      $("#rep").innerHTML = `<p class="hint">Período: ${esc(period)} · ${cur.ok.length} pedido(s) válido(s) de ${rows.length}</p>
        <div class="cards">
          ${card("Faturamento", brl(cur.rev), delta(cur.rev, old.rev))}
          ${card("Pedidos", cur.n, delta(cur.n, old.n))}
          ${card("Ticket médio", brl(cur.ticket), delta(cur.ticket, old.ticket))}
          ${card("Taxas de entrega", brl(cur.fee))}
          ${card("Descontos (cupons)", brl(cur.disc))}
          ${card("Cancelados / aguard. Pix", `${cur.cancel} / ${cur.pending} (${rows.length ? Math.round(cur.cancel / rows.length * 100) : 0}% canc.)`)}
          ${card("Recebido → saiu", fmtMin(prep), "média em min")}
          ${card("Saiu → entregue", fmtMin(deliv), "média em min")}
        </div>
        ${full != null ? `<p class="hint">Tempo médio total (recebido até entregue): <b>${fmtMin(full)}</b> em ${cur.ok.filter(r => r.status_log?.delivered).length} pedido(s) entregue(s).</p>` : ""}
        <div class="cards cols-1">
          ${rank("Top produtos (faturamento com adicionais)", top(prod).slice(0, 8).map(([n, s]) => [n, s.rev, `${s.q} un · ${brl(s.rev)}`]))}
          ${rank("Top adicionais", top(add).slice(0, 6).map(([n, s]) => [n, s.q, `${s.q} un · ${brl(s.rev)}`]))}
          ${rank("Bairros (faturamento)", top(hood).slice(0, 8).map(([n, s]) => [n, s.rev, `${s.n} pedido(s) · ${brl(s.rev)}`]))}
          ${rank("Formas de pagamento", top(pay).map(([k, s]) => [payName[k] || k, s.rev, `${s.n} pedido(s) · ${Math.round(s.n / (cur.n || 1) * 100)}% · ${brl(s.rev)}`]))}
          ${rank("Vendas por dia", Object.entries(dayMap).map(([d, s]) => [d, s.rev, `${s.n} pedido(s) · ${brl(s.rev)}`]))}
          ${rank("Horários de pico", hourMap.map((n, h) => [String(h).padStart(2, "0") + "h", n, n + " pedido(s)"]).filter(x => x[1] > 0))}
        </div>`;
    } catch (e) { const r = $("#rep"); if (r) r.innerHTML = `<p class="bad">${esc(e.message)}</p>`; }
  }
};
