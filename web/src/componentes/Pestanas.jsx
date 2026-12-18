import { useState } from "react";
import { confirmarSalida } from "../sinGuardar.js";

// Pestañas de cada sección; recuerda la última elegida en este dispositivo.
export function usePestana(zona, ids, inicial) {
  const [p, setP] = useState(() => { const g = localStorage.getItem(`pestana-${zona}`); return ids.includes(g) ? g : inicial || ids[0]; });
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
