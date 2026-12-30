// Início do painel: cada item de MODULES vira um botão. Para adicionar uma ideia nova,
// inclua uma linha aqui. Campos: id, ic (ícone), t (título), d (descrição), view(el) | href | soon (texto "em breve"),
// hot (destaque amarelo), admin (só administrador), badge() (contador no canto).
const MODULES = [
  { group: "Operação", items: [
    { id: "pedidos", ic: "🧾", t: "Pedidos", d: "Cozinha e status", hot: 1, badge: () => Orders.count("received"), view: el => Orders.view(el) },
    { id: "entregas", ic: "🛵", t: "Entregas", d: "App do motoboy", href: "../entrega/" },
    { id: "impressora", ic: "🖨️", t: "Impressora", d: "Térmica e impressão automática", view: el => Print.view(el) } ] },
  { group: "Gestão", items: [
    { id: "cardapio", ic: "🍔", t: "Cardápio", d: "Produtos, categorias e adicionais", hot: 1, admin: 1, view: el => Catalog.view(el, "products") },
    { id: "regioes", ic: "📍", t: "Regiões de entrega", d: "Bairros e taxas", admin: 1, view: el => Catalog.view(el, "neighborhoods") },
    { id: "relatorios", ic: "📊", t: "Relatórios", d: "Vendas por período", admin: 1, view: el => Reports.view(el) },
    { id: "cupons", ic: "🏷️", t: "Cupons", d: "Códigos de desconto (exemplos desativados)", admin: 1, view: el => Catalog.view(el, "coupons") },
    { id: "horarios", ic: "🕒", t: "Horários", d: "Abertura automática", admin: 1, view: el => Hours.view(el) } ] }
];
const ALL = MODULES.flatMap(g => g.items);
const isAdmin = () => Auth.role === "admin";

function renderHome(el) {
  const n = s => Orders.count(s);
  el.innerHTML = `<div class="kpis"><div class="kpi new"><b>${n("received")}</b><small>NOVOS</small></div><div class="kpi prep"><b>${n("preparing")}</b><small>EM PREPARO</small></div>
    <div class="kpi go"><b>${n("out_for_delivery")}</b><small>EM ENTREGA</small></div><div class="kpi"><b>${n("awaiting_payment")}</b><small>AGUARD. PGTO</small></div></div>`
    + MODULES.map(g => {
      const items = g.items.filter(m => !m.admin || isAdmin());
      return items.length ? `<h2 class="grp">${g.group}</h2><div class="tiles">${items.map(m => {
        const b = m.badge?.(), inner = `<span class="ic">${m.ic}</span><b>${m.t}</b><small>${m.d}</small>${b ? `<span class="bdg">${b}</span>` : ""}`, cls = `tile ${m.hot ? "hot" : ""} ${m.soon ? "soon" : ""}`;
        return m.href ? `<a class="${cls}" href="${m.href}">${inner}</a>` : `<button type="button" class="${cls}" data-go="${m.id}">${inner}</button>`;
      }).join("")}</div>` : "";
    }).join("");
  el.onclick = e => { const t = e.target.closest("[data-go]"); if (t) location.hash = t.dataset.go; };
}

function route() {
  const id = location.hash.slice(1), m = ALL.find(x => x.id === id), el = $("#view");
  Orders.onUpdate = null; el.onclick = el.onchange = el.oninput = el.onpointerdown = el.onpointermove = el.onpointerup = el.onpointercancel = el.onkeydown = null; el.innerHTML = "";
  if (m?.admin && !isAdmin()) { toast("Apenas o administrador acessa esta área.", true); return (location.hash = ""); }
  $("#back").hidden = $(".logo").hidden = !m; $(".logo").hidden = !!m; $("#title").textContent = m ? m.t : "Espaço Burguer";
  if (!m) { Orders.onUpdate = () => renderHome(el); return renderHome(el); }
  if (m.soon) el.innerHTML = `<div class="panel"><h3>${m.ic} ${m.t}</h3><p class="hint">${m.soon}</p></div>`; else m.view(el);
}

const renderStore = () => { const b = $("#store"); b.hidden = !isAdmin() && Store.open === undefined; b.className = "pill " + (Store.open ? "on" : "off"); b.textContent = Store.open ? "🟢 Loja aberta" : "🔴 Loja fechada"; };
const Store = { open: true };
async function refreshStore() {   // situação real: botão manual + horário automático
  if (!Auth.s) return;
  try { Store.open = await api("rpc/store_open", { method: "POST", body: "{}" }); } catch (e) {}
  renderStore();
}
let storeTimer;   // um único timer do status da loja (não acumula a cada login)
function logout() { Orders.stop(); Sound.stop(); clearInterval(storeTimer); storeTimer = null; Auth.s = null; localStorage.removeItem("adminSession"); $("#app").hidden = true; $("#login").hidden = false; }

async function boot() {
  $("#login").hidden = true; $("#app").hidden = false;
  try { Auth.role = (await api(`staff?select=role&user_id=eq.${claim().sub}`))[0]?.role; } catch (e) {}
  if (!Auth.role) { logout(); $("#lerr").textContent = "Este usuário não faz parte da equipe."; return; }
  await refreshStore(); clearInterval(storeTimer); storeTimer = setInterval(refreshStore, 60000); Orders.start(); route();
  try { await navigator.wakeLock?.request("screen"); } catch (e) {}   // mantém a tela acesa na cozinha
}

$("#login").onsubmit = async e => {
  e.preventDefault(); $("#lerr").textContent = "";
  if (!backendOn()) return ($("#lerr").textContent = "Preencha js/api.js com a URL e a chave do Supabase.");
  Sound.unlock();
  try {
    await authCall({ email: loginId($("#email").value), password: $("#pass").value }, "password");
    if ("Notification" in window && Notification.permission === "default") Notification.requestPermission().catch(() => {});
    boot();
  } catch (err) { $("#lerr").textContent = err.message; }
};
$("#out").onclick = logout;
$("#back").onclick = () => (location.hash = "");
$("#store").onclick = async () => {
  if (!isAdmin()) return toast("Apenas o administrador abre/fecha a loja.", true);
  const was = Store.open;
  try { await save("store_settings?id=eq.1", "PATCH", { is_open: !was }); await refreshStore(); if (!was && !Store.open) toast("Fora do horário automático: desligue-o em Horários para abrir agora.", true); } catch (e) { toast(e.message, true); }
};
addEventListener("hashchange", () => Auth.s && !$("#app").hidden && route());
if (Auth.s) boot();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("../sw.js");
