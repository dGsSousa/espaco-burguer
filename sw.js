// Service worker: tenta a rede primeiro (cardápio sempre atualizado) e usa o cache se estiver offline.
const V = "espaco-burguer-v21";
const FILES = ["./", "index.html", "privacidade.html", "css/style.css", "css/privacidade.css", "js/data.js", "js/cart.js", "js/app.js", "js/checkout.js", "js/api.js", "js/tracking.js", "js/product.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "img/logo.png"];

self.addEventListener("install", e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => clients.claim())
));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(V).then(c => c.put(e.request, copy)); } return r; })
      .catch(() => caches.match(e.request))
  );
});
