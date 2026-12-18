// Cambios sin guardar: si sales de un formulario tocado (cerrar la ficha, cambiar de zona o de pestaña, recargar),
// Aurelia pregunta si guardar, descartar o seguir editando.
// Vigila los formularios de edición (.formulario o [data-guardar]); lo que esté dentro de [data-sin-aviso] no cuenta.
import { esperarEscrituras, fallosEscritura } from "./api.js";

const sucios = new Set();
const VIGILADOS = "form.formulario, form[data-guardar]";

const formDe = (el) => {
  const f = el?.closest?.(VIGILADOS);
  if (!f || el.closest("[data-sin-aviso]") || el.type === "search") return null;
  return f;
};

export const marcarSucio = (form) => { if (form) sucios.add(form); };
export const marcarLimpio = (form) => sucios.delete(form);

if (typeof document !== "undefined") {
  const tocar = (e) => marcarSucio(formDe(e.target));
  document.addEventListener("input", tocar, true);
  document.addEventListener("change", tocar, true);
  // Chips y opciones (botones con aria-pressed o role=radio/checkbox) también son cambios.
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("button[aria-pressed], button[role=radio], button[role=checkbox]");
    if (b) marcarSucio(formDe(b));
  }, true);
  document.addEventListener("submit", (e) => sucios.delete(e.target), true);
  window.addEventListener("beforeunload", (e) => { if (pendientes().length) { e.preventDefault(); e.returnValue = ""; } });
}

export function pendientes(raiz = document) {
  for (const f of sucios) if (!f.isConnected) sucios.delete(f);
  return [...sucios].filter((f) => raiz === document || raiz?.contains(f));
}

// El diálogo lo pinta <SinGuardar /> (componentes/SinGuardar.jsx); aquí solo se le pide la respuesta.
const preguntar = (form) => new Promise((resolver) => {
  const boton = form.querySelector("button[type=submit], button:not([type])");
  const guardar = boton?.textContent.trim() || "Guardar";
  window.dispatchEvent(new CustomEvent("sin-guardar", { detail: { guardar, resolver } }));
});

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// Envía el formulario como si pulsaras su botón y espera a que acabe; false si no se guardó (falta un dato, error).
async function guardar(form) {
  const fallos = fallosEscritura();
  const alertas = form.querySelectorAll("[role=alert]").length;
  form.requestSubmit();
  if (sucios.has(form)) return false; // el navegador lo paró: falta un dato obligatorio
  await espera(30);
  await esperarEscrituras();
  await espera(30);
  const ok = fallosEscritura() === fallos && (!form.isConnected || form.querySelectorAll("[role=alert]").length <= alertas);
  if (!ok) marcarSucio(form);
  return ok;
}

// true si se puede salir: no había cambios, se guardaron o se descartaron.
export async function confirmarSalida(raiz = document) {
  const lista = pendientes(raiz);
  if (!lista.length) return true;
  const r = await preguntar(lista[0]);
  if (r === "seguir") return false;
  if (r === "descartar") { lista.forEach((f) => sucios.delete(f)); return true; }
  if (!(await guardar(lista[0]))) return false;
  return confirmarSalida(raiz);
}
