// Conexão com o Supabase (sem biblioteca: só fetch, para o cardápio continuar leve).
// Preencha com os dados de Project Settings > API Keys. Use a chave "Publishable" (sb_publishable_...)
// ou, em projetos antigos, a "anon". Ambas são públicas por design.
// NUNCA coloque aqui a chave "Secret" (sb_secret_...) nem a "service_role".
const SUPABASE_URL = "https://rbtkhrmjvbampjdwbpsg.supabase.co";       // ex.: https://abcdxyz.supabase.co
const SUPABASE_ANON_KEY = "sb_publishable_tZT-DTT_qU_VkUgoyxhaFg_ilST0_z2";  // chave Publishable (ou anon)

const backendOn = () => Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

// Chaves novas (sb_publishable_...) vão só no cabeçalho "apikey"; a anon antiga (JWT) também vai em Authorization
function apiHeaders() {
  const h = { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY };
  if (!SUPABASE_ANON_KEY.startsWith("sb_")) h.Authorization = `Bearer ${SUPABASE_ANON_KEY}`;
  return h;
}

async function rpc(name, args) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: apiHeaders(),
    body: JSON.stringify(args)
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.message || "Não foi possível concluir. Tente novamente.");
  return data;
}
const createOrder = payload => rpc("create_order", { payload });
const getOrderStatus = token => rpc("get_order_status", { p_token: token });
const previewCoupon = (code, subtotal, fee) => rpc("coupon_preview", { p_code: code, p_subtotal: subtotal, p_fee: fee });

// ---------- Cardápio ----------
async function rest(path) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: apiHeaders() });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${data.message || "Falha ao carregar o cardápio"} (HTTP ${r.status}${data.code ? ", código " + data.code : ""})`);
  return data;
}
// Busca tudo em paralelo e converte para o formato que a tela já usa
async function loadMenu() {
  const [cats, prods, hoods, [settings], addons, open] = await Promise.all([
    rest("categories?select=id,name&active=eq.true&order=position"),
    rest("products?select=*&order=position"),
    rest("neighborhoods?select=name,fee&active=eq.true&order=fee"),
    rest("store_settings?select=*&id=eq.1"),
    rest("addons?select=id,name,price&available=eq.true&order=position").catch(() => []),
    rpc("store_open", {}).catch(() => null)   // aberta agora? (botão manual + horário automático)
  ]);
  const item = p => ({ id: p.id, cat: p.category_id, name: p.name, desc: p.description, price: Number(p.price),
    img: p.image_url || "", emoji: p.emoji || "🍔", available: p.available, bg: p.featured_bg });
  return {
    categories: cats,
    addons: addons.map(x => ({ id: x.id, name: x.name, price: Number(x.price) })),
    products: prods.filter(p => p.category_id).map(item),
    combos: prods.filter(p => (p.is_featured || !p.category_id) && p.available).map(item),
    neighborhoods: hoods.map(n => ({ name: n.name, fee: Number(n.fee) })),
    store: { whatsapp: settings?.whatsapp, lat: settings?.lat, lng: settings?.lng, isOpen: open === null ? settings?.is_open !== false : open }
  };
}
