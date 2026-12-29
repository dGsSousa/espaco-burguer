// Cadastro de produtos, categorias, adicionais e bairros (um editor genérico, configurado por tabela).
// Para criar um novo cadastro, basta adicionar uma entrada em SCHEMAS (ver modules.js para o botão).
// Campo: [coluna, rótulo, tipo (text|money|number|bool|select|image|datetime), obrigatório, opções do select]
const toLocal = iso => { if (!iso) return ""; const d = new Date(iso); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const fromLocal = v => (v ? new Date(v).toISOString() : null);
const couponFmt = c => c.discount_type === "percent" ? `${Number(c.discount_value)}%` : c.discount_type === "fixed" ? brl(c.discount_value) : "Frete grátis";
const SCHEMAS = {
  products: { title: "Produtos", pk: "id", order: "category_id.asc.nullsfirst,position.asc", toggle: "available", add: "Novo produto",
    sub: (r, ctx) => `${esc(ctx.cats[r.category_id] || "Só no carrossel")}${r.is_featured ? " · ⭐ destaque" : ""}`, right: r => brl(r.price), thumb: r => r.image_url ? `<img src="${esc(r.image_url)}" alt="" loading="lazy">` : esc(r.emoji || "🍔"),
    fields: [["name", "Nome", "text", 1], ["description", "Descrição", "text"], ["price", "Preço (R$)", "money", 1], ["category_id", "Categoria", "select"], ["image_url", "Foto", "image"],
      ["emoji", "Emoji (aparece se não houver foto)", "text"], ["is_featured", "Mostrar no carrossel de combos", "bool"], ["featured_bg", "Cor do destaque (CSS, opcional)", "text"],
      ["position", "Ordem na lista", "number"], ["available", "Disponível (desmarque se esgotou)", "bool"]] },
  categories: { title: "Categorias", pk: "id", order: "position.asc", toggle: "active", add: "Nova categoria", slug: 1, sub: () => "", right: r => `Ordem ${r.position}`, thumb: () => "🗂️",
    fields: [["name", "Nome", "text", 1], ["position", "Ordem", "number"], ["active", "Ativa", "bool"]] },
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
const NULLABLE = new Set(["image_url", "featured_bg", "emoji", "category_id", "max_uses", "starts_at", "expires_at"]);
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
    el.innerHTML = (name === "neighborhoods" ? "" : `<nav class="tabs">${["products", "categories", "addons", "coupons"].map(k => `<button data-tab="${k}" class="${k === name ? "on" : ""}">${SCHEMAS[k].title}</button>`).join("")}</nav>`)
      + `<div class="bar"><input id="q" type="search" placeholder="Buscar…"><button class="btn hot" id="new">+ ${S.add}</button></div><div id="rows"><p class="hint">Carregando…</p></div>`;
    let rows = [], cats = [];
    const draw = () => {
      const q = $("#q", el).value.trim().toLowerCase(), ctx = { cats: Object.fromEntries(cats.map(c => [c.id, c.name])) };
      const line = r => `<div class="row ${r[S.toggle] ? "" : "off"}"><div class="th">${S.thumb(r)}</div><div class="mid"><b>${esc(r.name)}</b><small>${S.sub(r, ctx)}</small></div><b class="pr">${S.right(r)}</b>
        <label class="sw"><input type="checkbox" data-tg="${esc(r[S.pk])}" ${r[S.toggle] ? "checked" : ""} aria-label="Ativar/desativar"><i></i></label><button class="ed" data-ed="${esc(r[S.pk])}" aria-label="Editar">✏️</button></div>`;
      const shown = rows.filter(r => r.name.toLowerCase().includes(q));
      const groups = name === "products" ? [...cats.map(c => [c.name, shown.filter(r => r.category_id === c.id)]), ["Só no carrossel", shown.filter(r => !r.category_id)]] : [["", shown]];
      $("#rows", el).innerHTML = groups.filter(([, g]) => g.length).map(([t, g]) => (t ? `<div class="cat">${esc(t)}</div>` : "") + g.map(line).join("")).join("") || `<p class="empty">Nada por aqui ainda.</p>`;
    };
    const load = async () => {
      try { [rows, cats] = await Promise.all([api(`${name}?select=*&order=${S.order}`), api("categories?select=id,name&order=position.asc")]); draw(); }
      catch (e) { $("#rows", el).innerHTML = `<p class="bad">${esc(e.message)}</p>`; }
    };
    el.onclick = e => {
      const t = e.target.closest("[data-tab]"), ed = e.target.closest("[data-ed]");
      if (t) this.view(el, t.dataset.tab);
      if (e.target.closest("#new")) this.form(name, null, cats, load);
      if (ed) this.form(name, rows.find(r => String(r[S.pk]) === ed.dataset.ed), cats, load);
    };
    el.oninput = e => { if (e.target.id === "q") draw(); };
    el.onchange = async e => {   // liga/desliga direto na lista (ex.: marcar esgotado)
      const k = e.target.dataset.tg;
      if (k === undefined) return;
      try { await save(`${name}?${S.pk}=eq.${encodeURIComponent(k)}`, "PATCH", { [S.toggle]: e.target.checked }); toast(e.target.checked ? "Ativado" : "Desativado"); load(); }
      catch (err) { toast(err.message, true); e.target.checked = !e.target.checked; }
    };
    load();
  },
  form(name, row, cats, done) {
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
    m.innerHTML = `<form><h3>${row ? "Editar" : S.add}</h3>${S.fields.map(field).join("")}<p class="ferr"></p>
      <div class="acts">${row ? `<button type="button" class="del" id="del">Excluir</button>` : ""}<button type="button" id="cancel">Cancelar</button><button class="hot">Salvar</button></div></form>`;
    document.body.append(m);
    const close = () => m.remove(), err = t => ($(".ferr", m).textContent = t);
    m.onclick = async e => {
      if (e.target === m || e.target.id === "cancel") close();
      if (e.target.id === "pick") $("#file", m).click();
      if (e.target.id === "rmimg") { $("#f_image_url", m).value = ""; $("#pv", m).textContent = "Sem foto"; }
      if (e.target.id === "del" && confirm("Excluir definitivamente? (Para apenas esconder, use a chave de ativar/desativar.)")) {
        try { await save(`${name}?${S.pk}=eq.${encodeURIComponent(row[S.pk])}`, "DELETE"); close(); done(); } catch (x) { err(x.message); }
      }
    };
    m.onchange = async e => {
      if (e.target.id !== "file" || !e.target.files[0]) return;
      $("#pv", m).textContent = "Enviando…";
      try { const url = await uploadImage(e.target.files[0]); $("#f_image_url", m).value = url; $("#pv", m).innerHTML = `<img src="${esc(url)}" alt="">`; }
      catch (x) { $("#pv", m).textContent = "Sem foto"; err(x.message); }
    };
    $("form", m).onsubmit = async e => {
      e.preventDefault(); err("");
      const body = {};
      S.fields.forEach(([k, , type]) => {
        const f = $("#f_" + k, m);
        body[k] = type === "bool" ? f.checked : type === "money" ? money(f.value) : type === "datetime" ? fromLocal(f.value) : type === "number" ? (f.value === "" && NULLABLE.has(k) ? null : +f.value || 0) : f.value.trim() || (NULLABLE.has(k) ? null : "");
      });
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
      } catch (x) { err(x.message); }
    };
  }
};
