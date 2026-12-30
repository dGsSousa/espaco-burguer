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
  if (r.status === 204) return null;
  const text = await r.text();
  return text ? JSON.parse(text) : null;
}
const save = (path, method, body) => api(path, { method, headers: { Prefer: "return=minimal" }, body: body && JSON.stringify(body) });
const claim = () => JSON.parse(atob(Auth.s.token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));

// Som mais robusto: bipes sintetizados (oscilador + envelope), vários tons e repetição.
// O contexto de áudio é criado/retomado no primeiro toque/tecla para funcionar em segundo plano.
let AC;
function audio() { AC ??= new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === "suspended") AC.resume(); return AC; }
const Sound = {
  unlock() { try { const c = audio(), o = c.createOscillator(), g = c.createGain(); g.gain.value = 0.0001; o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + 0.02); } catch (e) {} },
  stop() { clearTimeout(this.t); this.rounds = 0; },
  tone(freq, start, dur, vol = 0.35) {
    const c = audio(), o = c.createOscillator(), g = c.createGain();
    o.type = "sine"; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, c.currentTime + start);
    g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur);
    o.connect(g).connect(c.destination); o.start(c.currentTime + start); o.stop(c.currentTime + start + dur + 0.04);
  },
  play(kind = "order") {
    try {
      const pat = { order: [880, 1175, 1568], delivery: [988, 1319], remind: [740, 740], ok: [1047] }[kind] || [880];
      const gap = kind === "order" ? 0.16 : 0.2, wait = pat.length * gap + 0.6;
      clearTimeout(this.t); this.rounds = kind === "order" ? 3 : kind === "delivery" ? 2 : 1;
      const fire = () => { pat.forEach((f, i) => this.tone(f, i * gap, 0.14)); if (--this.rounds > 0) this.t = setTimeout(fire, wait * 1000); };
      fire(); navigator.vibrate?.(kind === "order" ? [200, 100, 200] : 200);
    } catch (e) {}
  }
};
const beep = () => Sound.play("order");
["pointerdown", "keydown"].forEach(ev => addEventListener(ev, () => Sound.unlock(), { once: true }));

function notify(title, body) {   // aviso do sistema (aparece mesmo com a aba em segundo plano)
  try { if ("Notification" in window && Notification.permission === "granted") new Notification(title, { body, tag: "eb-" + title }); } catch (e) {}
}
let titleTimer;
function flashTitle(text) {
  if (!document.hidden) return;
  clearInterval(titleTimer); let on = false;
  titleTimer = setInterval(() => { document.title = (on = !on) ? "🔔 " + text : "Painel · Espaço Burguer"; }, 900);
}
addEventListener("visibilitychange", () => { if (!document.hidden) { clearInterval(titleTimer); document.title = "Painel · Espaço Burguer"; } });
function toast(msg, bad) { const t = $("#toast"); t.textContent = msg; t.className = "show" + (bad ? " bad" : ""); clearTimeout(toast.t); toast.t = setTimeout(() => (t.className = ""), 2600); }
