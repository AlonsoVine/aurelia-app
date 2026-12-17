// Tema de la app: oscuro por defecto; «auto» sigue al sistema. Se guarda en este dispositivo.
const COLOR = { oscuro: "#22121a", claro: "#f7f2ea" };
export const temaGuardado = () => localStorage.getItem("tema") || "oscuro";
export function aplicarTema(pref = temaGuardado()) {
  const claro = pref === "claro" || (pref === "auto" && matchMedia("(prefers-color-scheme: light)").matches);
  document.documentElement.dataset.tema = claro ? "claro" : "oscuro";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", COLOR[claro ? "claro" : "oscuro"]);
}
export function guardarTema(pref) { localStorage.setItem("tema", pref); aplicarTema(pref); }
matchMedia("(prefers-color-scheme: light)").addEventListener?.("change", () => aplicarTema());
