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
  contar();
}

// Contador anónimo (GoatCounter, sin cookies ni datos personales): solo la ruta. «/app/» cada vez que se abre y
// «/app/instalada» una única vez por móvil, la primera que se abre ya instalada. Respeta «No rastrear».
const CONTADOR = "https://aurelia-alonsovine.goatcounter.com/count";
function contar() {
  try {
    if (navigator.doNotTrack === "1" || location.hostname !== "aurelia.alonsovine.com") return;
    const ping = (ruta) => { new Image().src = `${CONTADOR}?p=${encodeURIComponent(ruta)}&rnd=${Math.random().toString(36).slice(2)}`; };
    ping("/app/");
    const instalada = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
    if (instalada && !localStorage.getItem("aurelia-instalacion-contada")) {
      localStorage.setItem("aurelia-instalacion-contada", "1");
      ping("/app/instalada");
    }
  } catch { /* contar nunca debe romper la app */ }
}
