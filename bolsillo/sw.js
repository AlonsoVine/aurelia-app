// Service worker de Aurelia de bolsillo: guarda la app para abrir sin red y atiende /app/api/* con el servidor local.
import "./shims/entorno.js";
import { atender, iniciar } from "./servidor-local.js";

const BASE = new URL(self.registration.scope).pathname; // «/app/»
const CACHE = `aurelia-bolsillo-${__VERSION__}`;
const PRECARGA = __PRECARGA__.map((f) => BASE + f);

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([BASE, ...PRECARGA])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith("aurelia-bolsillo-") && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim())
    .then(() => iniciar(BASE).catch(() => {})));
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin || !url.pathname.startsWith(BASE)) return;
  if (url.pathname.startsWith(`${BASE}api/`)) { e.respondWith(atender(e.request, BASE)); return; }
  if (e.request.method !== "GET") return;
  // La app: lo guardado primero (abre sin red); las páginas, la red primero para coger versiones nuevas.
  if (e.request.mode === "navigate") {
    e.respondWith(fetch(e.request).catch(() => caches.match(BASE)));
    return;
  }
  e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request)));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((cs) => (cs[0] ? cs[0].focus() : self.clients.openWindow(BASE))));
});
