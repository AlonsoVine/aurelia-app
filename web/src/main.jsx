import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/cinzel/500.css";
import "@fontsource/cinzel/600.css";
import "@fontsource/alegreya-sans/400.css";
import "@fontsource/alegreya-sans/400-italic.css";
import "@fontsource/alegreya-sans/500.css";
import "@fontsource/alegreya-sans/700.css";
import "./estilos.css";
import "./sueno.css";
import "./raciones.css";
import Hoy from "./componentes/Hoy.jsx";
import Ajustes from "./componentes/Ajustes.jsx";
import Entreno from "./componentes/Entreno.jsx";
import Comida from "./componentes/Comida.jsx";
import Progreso from "./componentes/Progreso.jsx";
import Rutinas from "./componentes/Rutinas.jsx";
import Sueno from "./componentes/Sueno.jsx";
import { cargarSecciones, useSecciones } from "./secciones.js";
import Deshacer from "./componentes/Deshacer.jsx";
import SinGuardar from "./componentes/SinGuardar.jsx";
import Tour, { OfertaTour } from "./componentes/Tour.jsx";
import "./tour.css";
import { confirmarSalida } from "./sinGuardar.js";
import "./sin-guardar.css";
import { aplicarTema } from "./tema.js";
import { IconoHoy, IconoEntreno, IconoComida, IconoProgreso, IconoAjustes, IconoRutinas, IconoLuna } from "./componentes/Iconos.jsx";

const ZONAS = [
  { id: "hoy", nombre: "Hoy", Icono: IconoHoy },
  { id: "rutinas", nombre: "Rutinas", Icono: IconoRutinas, seccion: true },
  { id: "entreno", nombre: "Entreno", Icono: IconoEntreno, seccion: true },
  { id: "comida", nombre: "Comida", Icono: IconoComida, seccion: true },
  { id: "sueno", nombre: "Sueño", Icono: IconoLuna, seccion: true },
  { id: "progreso", nombre: "Progreso", Icono: IconoProgreso },
  { id: "ajustes", nombre: "Ajustes", Icono: IconoAjustes, aparte: true },
];

// «#zona» o «#zona/pestaña» (los avisos abren, por ejemplo, el informe en #progreso/analisis).
const zonaDeUrl = () => {
  const [zona, pestana] = location.hash.slice(1).split("/");
  if (pestana) localStorage.setItem(`pestana-${zona}`, pestana);
  return ZONAS.find((z) => z.id === zona)?.id || "hoy";
};

function App() {
  const [zona, setZona] = useState(zonaDeUrl);
  const activas = useSecciones();
  // Las secciones apagadas en Ajustes desaparecen de la barra; si estabas en una, vuelves a Hoy.
  const zonas = ZONAS.filter((z) => !z.seccion || activas[z.id] !== false);
  useEffect(() => { cargarSecciones().catch(() => {}); }, []);
  useEffect(() => { if (!zonas.some((z) => z.id === zona)) { history.replaceState(null, "", "/"); setZona("hoy"); } }, [zona, zonas]);
  useEffect(() => {
    const f = () => setZona(zonaDeUrl());
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);
  useEffect(() => { document.title = zona === "hoy" ? "Aurelia" : `${ZONAS.find((z) => z.id === zona)?.nombre} · Aurelia`; }, [zona]);
  const ir = async (id) => { if (id !== zona && !(await confirmarSalida())) return; location.hash = id === "hoy" ? "" : id; setZona(id); window.scrollTo(0, 0); };

  return (
    <div className="app">
      <header className="barra-movil">
        <a className="barra-movil__marca" href="#" onClick={(e) => { e.preventDefault(); ir("hoy"); }}><img src="/icono.svg" alt="" width="26" height="26" /> Aurelia</a>
        <a className={`redondo redondo--claro${zona === "ajustes" ? " es-actual" : ""}`} href="#ajustes" aria-label="Ajustes" onClick={(e) => { e.preventDefault(); ir("ajustes"); }}><IconoAjustes size={20} /></a>
      </header>
      <nav className="navegacion" aria-label="Zonas">
        <a className="marca" href="#" onClick={(e) => { e.preventDefault(); ir("hoy"); }} aria-label="Aurelia, ir a Hoy">
          <img src="/icono.svg" alt="" width="34" height="34" />
          <span>Aurelia</span>
        </a>
        <ul>
          {zonas.map((z) => (
            <li key={z.id} className={z.aparte ? "solo-escritorio" : undefined}>
              <a href={`#${z.id}`} className={`navegacion__enlace${zona === z.id ? " es-actual" : ""}`} aria-current={zona === z.id ? "page" : undefined}
                onClick={(e) => { e.preventDefault(); ir(z.id); }}>
                <z.Icono />
                <span>{z.nombre}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <main className="contenido">
        {zona === "hoy" && <OfertaTour />}
        {zona === "hoy" && <Hoy onIr={ir} />}
        {zona === "rutinas" && activas.rutinas && <Rutinas />}
        {zona === "sueno" && activas.sueno && <Sueno />}
        {zona === "ajustes" && <Ajustes />}
        {zona === "entreno" && activas.entreno && <Entreno />}
        {zona === "comida" && activas.comida && <Comida onIrPerfil={() => { ir("ajustes"); setTimeout(() => document.getElementById("perfil")?.scrollIntoView({ behavior: "smooth" }), 300); }} />}
        {zona === "progreso" && <Progreso />}
      </main>
      <Deshacer />
      <SinGuardar />
      <Tour activas={activas} zona={zona} onIr={ir} />
    </div>
  );
}

// Un móvil con «Sitio de escritorio» activado ignora el viewport y pinta a ~980 px: avisar de cómo quitarlo.
if (matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 600 && innerWidth > 800) {
  const aviso = document.createElement("div");
  aviso.className = "aviso-escritorio";
  aviso.setAttribute("role", "alert");
  aviso.innerHTML = "<strong>Estás viendo la versión de ordenador.</strong> En Chrome: menú ⋮ → desmarca «Sitio de escritorio» y vuelve a abrir Aurelia.";
  document.body.prepend(aviso);
}

aplicarTema();

// Desde el aviso de entreno: «?empezar=ID#entreno» arranca esa sesión al abrir.
{
  const q = new URLSearchParams(location.search);
  if (q.get("empezar")) { sessionStorage.setItem("empezar-entreno", q.get("empezar")); history.replaceState(null, "", `/${location.hash}`); }
}

createRoot(document.getElementById("raiz")).render(<StrictMode><App /></StrictMode>);

if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
