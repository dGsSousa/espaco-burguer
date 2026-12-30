// Cadastro de produtos, categorias, adicionais e bairros (um editor genérico, configurado por tabela).
// Para criar um novo cadastro, basta adicionar uma entrada em SCHEMAS (ver modules.js para o botão).
// Campo: [coluna, rótulo, tipo (text|money|number|bool|select|image|datetime), obrigatório, opções do select]
const toLocal = iso => { if (!iso) return ""; const d = new Date(iso); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const fromLocal = v => (v ? new Date(v).toISOString() : null);
const couponFmt = c => c.discount_type === "percent" ? `${Number(c.discount_value)}%` : c.discount_type === "fixed" ? brl(c.discount_value) : "Frete grátis";
const SCHEMAS = {
  products: { title: "Produtos", pk: "id", order: "position.asc,id.asc", toggle: "available", add: "Novo produto", drag: 1,
    sub: (r, ctx) => `${esc(ctx.cats[r.category_id] || "Só no carrossel")}${r.is_featured ? " · ⭐ destaque" : ""}`, right: r => brl(r.price), thumb: r => r.image_url ? `<img src="${esc(r.image_url)}" alt="" loading="lazy">` : esc(r.emoji || "🍔"),
    fields: [["name", "Nome", "text", 1], ["description", "Descrição", "text"], ["price", "Preço (R$)", "money", 1], ["category_id", "Categoria", "select"], ["image_url", "Foto", "image"],
      ["is_featured", "Mostrar no carrossel de combos", "bool"], ["available", "Disponível (desmarque se esgotou)", "bool"]] },
  categories: { title: "Categorias", pk: "id", order: "position.asc,id.asc", toggle: "active", add: "Nova categoria", slug: 1, drag: 1, sub: () => "", right: () => "", thumb: () => "🗂️",
    fields: [["name", "Nome", "text", 1], ["active", "Ativa", "bool"]] },
  addons: { title: "Adicionais", pk: "id", order: "position.asc", toggle: "available", add: "Novo adicional", sub: () => "Valem só para hambúrgueres", right: r => brl(r.price), thumb: () => "➕",
    fields: [["name", "Nome", "text", 1], ["price", "Preço (R$)", "money", 1], ["position", "Ordem", "number"], ["available", "Disponível", "bool"]] },
  neighborhoods: { title: "Regiões de entrega", pk: "name", order: "fee.asc", toggle: "active", add: "Novo bairro", sub: () => "", right: r => brl(r.fee), thumb: () => "📍",
    fields: [["name", "Bairro", "text", 1], ["fee", "Taxa de entrega (R$)", "money", 1], ["active", "Atendemos este bairro", "bool"]] },
  coupons: { title: "Cupons", pk: "id", order: "active.desc,id.asc", toggle: "active", add: "Novo cupom", code: 1, defaultOff: 1,
    sub: c => `${esc(c.description || "Sem descrição")}${Number(c.min_subtotal) > 0 ? ` · mín. ${brl(c.min_subtotal)}` : ""} · ${c.used_count || 0}${c.max_uses ? "/" + c.max_uses : ""} usos${c.expires_at ? ` · até ${new Date(c.expires_at).toLocaleDateString("pt-BR")}` : ""}`,
    right: c => couponFmt(c), thumb: () => "🏷️",
    fields: [["id", "Código (maiúsculas, sem espaços)", "text", 1], ["description", "Descrição (aparece para o cliente)", "text"],
      ["discount_type", "Tipo de desconto", "select", 1, [["percent", "Percentual (%)"], ["fixed", "Valor fixo (R$)"], ["free_delivery", "Frete grátis"]]],
      ["discount_value", "Valor (% ou R$) — 0 se frete grátis", "number", 1], ["min_subtotal", "Mínimo em produtos (R$)", "number"],
      ["max_uses", "Limite de usos (vazio = ilimitado)", "number"], ["starts_at", "Início (opcional)", "datetime"], ["expires_at", "Fim (opcional)", "datetime"],
      ["active", "Ativo (desligado = não funciona para clientes)", "bool"]] }
};
const NULLABLE = new Set(["image_url", "category_id", "max_uses", "starts_at", "expires_at"]);
const slug = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24);

// Reduz a foto (máx. 900 px) e envia para o Storage do Supabase; devolve o link público
async function uploadImage(file) {
  const bmp = await createImageBitmap(file), k = Math.min(1, 900 / Math.max(bmp.width, bmp.height));
  const cv = Object.assign(document.createElement("canvas"), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
  cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
  const blob = await new Promise(r => cv.toBlob(r, "image/jpeg", 0.82));
  const path = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}.jpg`;
  const r = await fetch(`${SUPABASE_URL}/storage/v1/object/product-images/${path}`, { method: "POST", headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${await token()}`, "Content-Type": "image/jpeg" }, body: blob });
  if (!r.ok) throw new Error("Não foi possível enviar a foto.");
  return `${SUPABASE_URL}/storage/v1/object/public/product-images/${path}`;
}

const Catalog = {
  async view(el, name) {
    const S = SCHEMAS[name];
    el.innerHTML = (name === "neighborhoods" ? "" : `<nav class="tabs" aria-label="Seções do cadastro">${["products", "categories", "addons", "coupons"].map(k => `<button type="button" data-tab="${k}" class="${k === name ? "on" : ""}" aria-pressed="${k === name}">${SCHEMAS[k].title}</button>`).join("")}</nav>`)
      + `<div class="bar"><input id="q" type="search" placeholder="Buscar…" aria-label="Buscar ${S.title.toLowerCase()}"><button type="button" class="btn hot" id="new">+ ${S.add}</button></div><div id="rows"><p class="hint">Carregando…</p></div>`;
    let rows = [], cats = [], drag = null, savingOrder = false;
    const qEl = () => $("#q", el), searching = () => !!qEl().value.trim();
    const draw = () => {
      const q = qEl().value.trim().toLowerCase(), ctx = { cats: Object.fromEntries(cats.map(c => [c.id, c.name])) };
      const line = r => `<div class="row ${r[S.toggle] ? "" : "off"}" data-row="${esc(r[S.pk])}">${S.drag ? `<button type="button" class="drag" data-drag aria-label="Reordenar ${esc(r.name ?? r[S.pk])}: arraste ou use as setas para cima e para baixo" title="Arraste para cima/baixo ou use as setas ↑ ↓">⠿</button>` : ""}<div class="th">${S.thumb(r)}</div><div class="mid"><div class="mid-top"><b>${esc(r.name ?? r[S.pk])}</b>${S.right(r) ? `<b class="pr">${S.right(r)}</b>` : ""}</div><small>${S.sub(r, ctx)}</small></div>
        <div class="row-actions"><label class="sw" title="Ativar/desativar"><input type="checkbox" data-tg="${esc(r[S.pk])}" ${r[S.toggle] ? "checked" : ""} aria-label="Ativar ou desativar ${esc(r.name)}"><i></i></label><button type="button" class="ed" data-ed="${esc(r[S.pk])}" aria-label="Editar ${esc(r.name)}">✏️</button></div></div>`;
      const shown = rows.filter(r => String(r.name ?? r[S.pk] ?? "").toLowerCase().includes(q));
      const groups = name === "products" ? [...cats.map(c => [c.name, shown.filter(r => r.category_id === c.id)]), ["Só no carrossel", shown.filter(r => !r.category_id)]] : [["", shown]];
      $("#rows", el).innerHTML = groups.filter(([, g]) => g.length).map(([t, g]) => `<div class="cat-group">${t ? `<div class="cat">${esc(t)}</div>` : ""}${g.map(line).join("")}</div>`).join("") || `<p class="empty">Nada por aqui ainda.</p>`;
    };
    const load = async () => {
      try { [rows, cats] = await Promise.all([api(`${name}?select=*&order=${S.order}`), api("categories?select=id,name&order=position.asc")]); draw(); }
      catch (e) { $("#rows", el).innerHTML = `<p class="bad">${esc(e.message)}</p>`; }
    };
    const saveOrder = async () => {
      const ids = [...el.querySelectorAll("#rows [data-row]")].map(x => x.dataset.row);
      if (!ids.length) return;
      const byId = Object.fromEntries(rows.map(r => [String(r[S.pk]), r])), updates = [];
      ids.forEach((id, i) => {
        const r = byId[id]; if (!r) return;
        const pos = i + 1;
        if (Number(r.position) !== pos) { r.position = pos; updates.push(save(`${name}?${S.pk}=eq.${encodeURIComponent(id)}`, "PATCH", { position: pos })); }
      });
      if (!updates.length) return;
      savingOrder = true;
      try { await Promise.all(updates); toast("Ordem atualizada ✔"); }
      catch (err) { toast(err.message, true); }
      finally { savingOrder = false; await load(); }
    };
    const moveRow = async (row, dir) => {
      if (!row) return;
      const group = row.closest(".cat-group"), sib = dir < 0 ? row.previousElementSibling : row.nextElementSibling;
      if (!group || !sib?.matches("[data-row]")) return;
      if (dir < 0) group.insertBefore(row, sib); else group.insertBefore(sib, row);
      await saveOrder();
    };
    el.onclick = e => {
      const t = e.target.closest("[data-tab]"), ed = e.target.closest("[data-ed]");
      if (t) this.view(el, t.dataset.tab);
      if (e.target.closest("#new")) this.form(name, null, cats, load, () => rows);
      if (ed) this.form(name, rows.find(r => String(r[S.pk]) === ed.dataset.ed), cats, load, () => rows);
    };
    el.oninput = e => { if (e.target.id === "q") draw(); };
    el.onchange = async e => {   // liga/desliga direto na lista (ex.: marcar esgotado)
      const k = e.target.dataset.tg;
      if (k === undefined) return;
      try { await save(`${name}?${S.pk}=eq.${encodeURIComponent(k)}`, "PATCH", { [S.toggle]: e.target.checked }); toast(e.target.checked ? "Ativado" : "Desativado"); load(); }
      catch (err) { toast(err.message, true); e.target.checked = !e.target.checked; }
    };
    el.onpointerdown = e => {
      if (!S.drag || drag || savingOrder || searching()) return;
      const h = e.target.closest("[data-drag]"), row = h?.closest("[data-row]"), group = row?.closest(".cat-group");
      if (!h || !row || !group) return;
      e.preventDefault();
      drag = { row, group, startY: e.clientY, moved: false, pointerId: e.pointerId };
      try { el.setPointerCapture(e.pointerId); } catch (x) {}
    };
    el.onpointermove = e => {
      if (!drag || e.pointerId !== drag.pointerId) return;
      if (!drag.moved) {
        if (Math.abs(e.clientY - drag.startY) < 5) return;
        drag.moved = true; drag.row.classList.add("dragging");
      }
      e.preventDefault();
      const list = [...drag.group.querySelectorAll("[data-row]")].filter(r => r !== drag.row);
      const next = list.find(r => { const b = r.getBoundingClientRect(); return e.clientY < b.top + b.height / 2; });
      if (next) { if (drag.row.nextElementSibling !== next) drag.group.insertBefore(drag.row, next); }
      else if (drag.group.lastElementChild !== drag.row) drag.group.append(drag.row);
    };
    el.onpointerup = el.onpointercancel = e => {
      if (!drag || (e.pointerId !== undefined && e.pointerId !== drag.pointerId)) return;
      const d = drag; drag = null;
      d.row.classList.remove("dragging");
      try { el.releasePointerCapture(d.pointerId); } catch (x) {}
      if (d.moved) saveOrder();
    };
    el.onkeydown = async e => {
      if (!S.drag || searching() || savingOrder || !["ArrowUp", "ArrowDown"].includes(e.key)) return;
      const h = e.target.closest("[data-drag]");
      if (!h) return;
      e.preventDefault();
      const id = h.closest("[data-row]")?.dataset.row;
      await moveRow(h.closest("[data-row]"), e.key === "ArrowUp" ? -1 : 1);
      [...el.querySelectorAll("[data-row]")].find(x => x.dataset.row === id)?.querySelector("[data-drag]")?.focus();
    };
    load();
  },
  form(name, row, cats, done, getRows = () => []) {
    const S = SCHEMAS[name], m = document.createElement("div"); m.className = "modal";
    const field = ([k, label, type, req, sel]) => {
      const v = row ? row[k] : type === "bool" ? (S.defaultOff ? false : ["available", "active"].includes(k)) : type === "select" ? (sel?.[0]?.[0] || "") : type === "number" ? (NULLABLE.has(k) ? "" : 0) : "", id = "f_" + k;
      if (type === "bool") return `<label class="chk"><input type="checkbox" id="${id}" ${v ? "checked" : ""}> ${label}</label>`;
      if (type === "select") return `<label>${label}${req ? " *" : ""}<select id="${id}">${sel ? sel.map(([ov, ol]) => `<option value="${esc(ov)}" ${ov === v ? "selected" : ""}>${esc(ol)}</option>`).join("") : `<option value="">— nenhuma (só carrossel) —</option>${cats.map(c => `<option value="${esc(c.id)}" ${c.id === v ? "selected" : ""}>${esc(c.name)}</option>`).join("")}`}</select></label>`;
      if (type === "image") return `<div class="img"><div class="pv" id="pv">${v ? `<img src="${esc(v)}" alt="">` : "Sem foto"}</div><input type="hidden" id="${id}" value="${esc(v || "")}"><input type="file" id="file" accept="image/*" hidden>
        <button type="button" class="btn" id="pick">📷 Escolher foto</button><button type="button" class="btn" id="rmimg">Remover</button></div>`;
      if (type === "datetime") return `<label>${label}<input id="${id}" type="datetime-local" value="${esc(toLocal(v))}"></label>`;
      const shown = type === "money" && row ? Number(v).toFixed(2).replace(".", ",") : v;
      return `<label>${label}${req ? " *" : ""}<input id="${id}" type="${type === "number" ? "number" : "text"}" ${type === "number" ? 'step="0.01"' : ""} ${type === "money" ? 'inputmode="decimal"' : ""} value="${esc(shown)}" ${req ? "required" : ""} ${row && S.pk === k ? "disabled" : ""}></label>`;
    };
    m.innerHTML = `<form role="dialog" aria-modal="true" aria-labelledby="mtitle">
      <div class="mhead"><h3 id="mtitle">${row ? "Editar" : S.add}</h3><button type="button" class="mclose" id="mclose" aria-label="Fechar">✕</button></div>
      <div class="mbody">${S.fields.map(field).join("")}</div>
      <p class="ferr" role="alert"></p>
      <div class="acts">${row ? `<button type="button" class="del" id="del">Excluir</button>` : ""}<button type="button" id="cancel">Cancelar</button><button type="submit" class="hot">Salvar</button></div></form>`;
    document.body.append(m);
    document.body.classList.add("modal-open");
    const form = $("form", m), err = t => ($(".ferr", m).textContent = t);
    let closed = false;
    const onKey = e => { if (e.key === "Escape") { e.preventDefault(); close(); } };
    const close = () => {
      if (closed) return; closed = true;
      m.classList.remove("open"); document.body.classList.remove("modal-open");
      document.removeEventListener("keydown", onKey);
      setTimeout(() => m.remove(), 230);
    };
    document.addEventListener("keydown", onKey);
    requestAnimationFrame(() => {
      m.classList.add("open");
      form.querySelector("input:not([type=hidden]):not([type=file]),select")?.focus({ preventScroll: true });
    });
    m.onclick = async e => {
      if (e.target === m || e.target.id === "cancel" || e.target.id === "mclose") close();
      if (e.target.id === "pick") $("#file", m).click();
      if (e.target.id === "rmimg") { $("#f_image_url", m).value = ""; $("#pv", m).textContent = "Sem foto"; }
      if (e.target.id === "del" && confirm("Excluir definitivamente? (Para apenas esconder, use a chave de ativar/desativar.)")) {
        try { await save(`${name}?${S.pk}=eq.${encodeURIComponent(row[S.pk])}`, "DELETE"); close(); done(); } catch (x) { err(x.message); }
      }
    };
    m.onchange = async e => {
      if (name === "products" && e.target.id === "f_category_id" && !e.target.value) $("#f_is_featured", m).checked = true;
      if (e.target.id !== "file" || !e.target.files[0]) return;
      $("#pv", m).textContent = "Enviando…";
      try { const url = await uploadImage(e.target.files[0]); $("#f_image_url", m).value = url; $("#pv", m).innerHTML = `<img src="${esc(url)}" alt="">`; }
      catch (x) { $("#pv", m).textContent = "Sem foto"; err(x.message); }
    };
    form.onsubmit = async e => {
      e.preventDefault(); err("");
      const body = {};
      S.fields.forEach(([k, , type]) => {
        const f = $("#f_" + k, m);
        body[k] = type === "bool" ? f.checked : type === "money" ? money(f.value) : type === "datetime" ? fromLocal(f.value) : type === "number" ? (f.value === "" && NULLABLE.has(k) ? null : +f.value || 0) : f.value.trim() || (NULLABLE.has(k) ? null : "");
      });
      const nextPos = getRows().reduce((mx, r) => Math.max(mx, Number(r.position) || 0), 0) + 1;
      if (name === "products") {
        if (!body.category_id) body.is_featured = true;   // produto sem categoria é exclusivo do carrossel
        const catChanged = !row || (row.category_id || null) !== (body.category_id || null);
        if (catChanged) body.position = nextPos;
      } else if (name === "categories" && !row) {
        body.position = nextPos;
      }
      const submit = $('button[type="submit"]', m);
      submit.disabled = true;
      try {
        if (row) { if (S.pk === "name") delete body.name; await save(`${name}?${S.pk}=eq.${encodeURIComponent(row[S.pk])}`, "PATCH", body); }
        else {
          if (S.pk === "id") {
            if (S.code) { body.id = String(body.id || "").replace(/[^A-Za-z0-9_-]/g, "").toUpperCase().slice(0, 24); if (!body.id) throw new Error("Informe o código do cupom."); }
            else body.id = slug(body.name) + (S.slug ? "" : "-" + Math.random().toString(36).slice(2, 5));
          }
          await save(name, "POST", body);
        }
        close(); toast("Salvo ✔"); done();
      } catch (x) { submit.disabled = false; err(x.message); }
    };
  }
};
