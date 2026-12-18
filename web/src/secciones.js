// Secciones encendidas o apagadas en Ajustes. Se recuerdan en este dispositivo para pintar la barra sin esperar a
// la red, y se confirman con el servidor al abrir. Cualquier componente se entera al cambiar.
import { useSyncExternalStore } from "react";
import { api } from "./api.js";

const CLAVE = "aurelia-secciones";
const TODAS = { rutinas: true, sueno: true, entreno: true, comida: true };
let activas = (() => { try { return { ...TODAS, ...JSON.parse(localStorage.getItem(CLAVE)) }; } catch { return { ...TODAS }; } })();
const oyentes = new Set();

function poner(nuevas) {
  activas = { ...TODAS, ...nuevas };
  localStorage.setItem(CLAVE, JSON.stringify(activas));
  oyentes.forEach((f) => f());
}

export const cargarSecciones = () => api("secciones").then((r) => { poner(r.activas); return r; });
export async function cambiarSeccion(id, valor) {
  const antes = activas;
  poner({ ...activas, [id]: valor });
  try { poner((await api("secciones", { metodo: "PUT", cuerpo: { [id]: valor } })).activas); }
  catch (e) { poner(antes); throw e; }
}

export function useSecciones() {
  return useSyncExternalStore((f) => { oyentes.add(f); return () => oyentes.delete(f); }, () => activas);
}
