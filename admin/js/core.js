// Núcleo do painel: utilidades, login (Supabase Auth) e acesso à API
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);   // dados do cliente nunca entram como HTML
const brl = v => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const hhmm = iso => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
const money = s => { s = String(s).trim(); return (s.includes(",") ? parseFloat(s.replace(/\./g, "").replace(",", ".")) : parseFloat(s)) || 0; };

const STAFF_DOMAIN = "espacoburguer.app";   // o usuário digita só o nome; por trás vira "nome@espacoburguer.app"
const loginId = u => { u = u.trim(); return u.includes("@") ? u : u.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "") + "@" + STAFF_DOMAIN; };

const Auth = { s: null, role: null };
try { Auth.s = JSON.parse(localStorage.getItem("adminSession")); } catch (e) {}
async function authCall(body, type) {
  const r = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=${type}`, { method: "POST", headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY }, body: JSON.stringify(body) });
  const d = await r.json();
  if (!r.ok) throw new Error(/invalid login/i.test(d.msg || d.error_description || "") ? "Usuário ou senha incorretos." : d.error_description || d.msg || "Falha no login");
  Auth.s = { token: d.access_token, refresh: d.refresh_token, exp: Date.now() + d.expires_in * 1000 };
  localStorage.setItem("adminSession", JSON.stringify(Auth.s));
}
async function token() {
  if (Auth.s.exp - Date.now() < 60000) { try { await authCall({ refresh_token: Auth.s.refresh }, "refresh_token"); } catch (e) { logout(); throw e; } }
  return Auth.s.token;
}
async function api(path, opts = {}) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...opts, headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${await token()}`, ...opts.headers } });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).message || "Erro " + r.status);
  return r.status === 204 ? null : r.json();
}
const save = (path, method, body) => api(path, { method, headers: { Prefer: "return=minimal" }, body: body && JSON.stringify(body) });
const claim = () => JSON.parse(atob(Auth.s.token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));

let AC; addEventListener("pointerdown", () => { try { AC ??= new (window.AudioContext || webkitAudioContext)(); } catch (e) {} }, { once: true });
function beep() { try { const o = AC.createOscillator(); o.connect(AC.destination); o.frequency.value = 880; o.start(); setTimeout(() => o.stop(), 450); navigator.vibrate?.(300); } catch (e) {} }
function toast(msg, bad) { const t = $("#toast"); t.textContent = msg; t.className = "show" + (bad ? " bad" : ""); clearTimeout(toast.t); toast.t = setTimeout(() => (t.className = ""), 2600); }
