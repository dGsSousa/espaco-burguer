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
