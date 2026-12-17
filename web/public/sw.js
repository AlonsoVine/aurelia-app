// Service worker de Aurelia: la app abre sin red y recibe los avisos push.
const VERSION = "aurelia-v5";
const BASE = ["/", "/manifest.webmanifest", "/icono.svg", "/icono-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(BASE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // API: primero la red; sin red, lo último que se vio.
  if (url.pathname.startsWith("/api/")) {
    // La copia completa, las fotos y las imágenes de ejercicios no se guardan aquí (pesan y no hacen falta sin red).
    if (/^\/api\/(exportar|fotos\/|img\/)/.test(url.pathname)) return;
    e.respondWith(fetch(req).then((r) => {
      if (r.ok) { const copia = r.clone(); caches.open(VERSION).then((c) => c.put(req, copia)); }
      return r;
    }).catch(() => caches.match(req).then((r) => r || new Response(JSON.stringify({ error: "Sin conexión" }), { status: 503, headers: { "content-type": "application/json" } }))));
    return;
  }
  // Archivos con huella: caché primero. Páginas: red primero, caché si no hay red.
  if (url.pathname.startsWith("/assets/")) {
    e.respondWith(caches.match(req).then((r) => r || fetch(req).then((res) => { const c = res.clone(); caches.open(VERSION).then((x) => x.put(req, c)); return res; })));
    return;
  }
  e.respondWith(fetch(req).then((res) => {
    if (res.ok && req.mode === "navigate") { const c = res.clone(); caches.open(VERSION).then((x) => x.put("/", c)); }
    return res;
  }).catch(() => caches.match(req).then((r) => r || caches.match("/"))));
});

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data.json(); } catch { d = { titulo: "Aurelia", cuerpo: e.data?.text() || "" }; }
  // El fin del descanso no hace falta si estás mirando la app (ya suena y vibra en ella).
  if (d.etiqueta === "descanso") {
    e.waitUntil(self.clients.matchAll({ type: "window" }).then((ws) => {
      if (ws.some((w) => w.visibilityState === "visible")) return;
      return self.registration.showNotification(d.titulo, { body: d.cuerpo, tag: "descanso", renotify: true, vibrate: [300, 120, 300, 120, 300],
        icon: "/icono-192.png", badge: "/icono-aviso.png", data: { url: d.url } });
    }));
    return;
  }
  const acciones = [];
  if (d.marcar?.length) acciones.push({ action: "hecho", title: "Hecho" });
  if (d.empezar) acciones.push({ action: "empezar", title: "Empezar" });
  e.waitUntil(self.registration.showNotification(d.titulo || "Aurelia", {
    body: d.cuerpo || "",
    tag: d.etiqueta,
    icon: "/icono-192.png",
    badge: "/icono-aviso.png",
    actions: acciones,
    data: { url: d.url || "/", marcar: d.marcar || null, fecha: d.fecha || null, empezar: d.empezar || null },
  }));
});

const abrir = (destino) => self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ws) => {
  const w = ws.find((x) => new URL(x.url).origin === location.origin);
  if (w) { w.navigate(destino); return w.focus(); }
  return self.clients.openWindow(destino);
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const d = e.notification.data || {};
  if (e.action === "hecho" && d.marcar) {
    // Se marca sin abrir la app; si falla (sin red), se abre para hacerlo a mano.
    e.waitUntil(Promise.all(d.marcar.map((m) => fetch("/api/marcar", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...m, fecha: d.fecha || undefined }),
    }).then((r) => { if (!r.ok) throw new Error(r.status); }))).catch(() => abrir(d.url || "/")));
    return;
  }
  if ((e.action === "empezar" || !e.action) && d.empezar) { e.waitUntil(abrir(`/?empezar=${d.empezar}#entreno`)); return; }
  e.waitUntil(abrir(d.url || "/"));
});
