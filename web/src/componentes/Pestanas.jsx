import { useEffect, useState } from "react";
import { confirmarSalida } from "../sinGuardar.js";

// Pestañas de cada sección; recuerda la última elegida en este dispositivo.
export function usePestana(zona, ids, inicial) {
  const [p, setP] = useState(() => { const g = localStorage.getItem(`pestana-${zona}`); return ids.includes(g) ? g : inicial || ids[0]; });
  // El recorrido de bienvenida puede abrir una pestaña concreta: window «pestana» con { zona, valor }.
  useEffect(() => {
    const f = (e) => { if (e.detail?.zona === zona && ids.includes(e.detail.valor)) { localStorage.setItem(`pestana-${zona}`, e.detail.valor); setP(e.detail.valor); } };
    window.addEventListener("pestana", f);
    return () => window.removeEventListener("pestana", f);
  }, [zona]); // eslint-disable-line react-hooks/exhaustive-deps
  return [p, async (v) => { if (v !== p && !(await confirmarSalida())) return; localStorage.setItem(`pestana-${zona}`, v); setP(v); window.scrollTo({ top: 0 }); }];
}

export default function Pestanas({ opciones, valor, onCambiar, etiqueta }) {
  return (
    <div className="pestanas" role="tablist" aria-label={etiqueta}>
      {opciones.map(([v, t]) => (
        <button key={v} type="button" role="tab" aria-selected={valor === v} className={valor === v ? "es-activa" : ""} onClick={() => onCambiar(v)}>{t}</button>
      ))}
    </div>
  );
}
