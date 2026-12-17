// Arranque de Aurelia de bolsillo: el service worker hace de servidor, así que la app espera a que tome el mando.
export async function prepararBolsillo() {
  const raiz = document.getElementById("raiz");
  const aviso = (t) => { raiz.innerHTML = `<p style="font-family:'Alegreya Sans',system-ui,sans-serif;color:#efe6d6;text-align:center;padding:30vh 24px 0;line-height:1.5">${t}</p>`; };
  if (!("serviceWorker" in navigator) || !("indexedDB" in window)) {
    aviso("Este navegador no puede guardar Aurelia en el móvil. Ábrela con Safari (iPhone) o Chrome (Android).");
    throw new Error("sin service worker");
  }
  aviso("Preparando Aurelia en tu móvil…");
  await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL });
  if (!navigator.serviceWorker.controller) {
    await new Promise((ok) => navigator.serviceWorker.addEventListener("controllerchange", ok, { once: true }));
  }
  // Pide al navegador que no borre los datos por falta de espacio.
  navigator.storage?.persist?.().catch(() => {});
  raiz.innerHTML = "";
}
