import { api } from "./api.js";

const aBytes = (b64) => {
  const p = "=".repeat((4 - (b64.length % 4)) % 4);
  const s = atob((b64 + p).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

export function soportaAvisos() {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export const esIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
export const instalada = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

export async function estadoAvisos() {
  if (!soportaAvisos()) return "no-soportado";
  if (Notification.permission === "denied") return "bloqueado";
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  return sub ? "activo" : "inactivo";
}

export async function activarAvisos() {
  const permiso = await Notification.requestPermission();
  if (permiso !== "granted") return permiso === "denied" ? "bloqueado" : "inactivo";
  const reg = await navigator.serviceWorker.ready;
  const { clave } = await api("push/clave");
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: aBytes(clave) });
  await api("push/suscribir", { metodo: "POST", cuerpo: sub.toJSON() });
  return "activo";
}

export async function desactivarAvisos() {
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (sub) {
    await api("push/quitar", { metodo: "POST", cuerpo: { endpoint: sub.endpoint } }).catch(() => {});
    await sub.unsubscribe();
  }
  return "inactivo";
}
