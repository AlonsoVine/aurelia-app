// El día de Aurelia termina a las 4:00 (como en el servidor): de madrugada sigue siendo «hoy» el día anterior.
export const CORTE_DIA = 4;
export const hoyLocal = () => {
  const d = new Date(Date.now() - CORTE_DIA * 3_600_000);
  const p = (x) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export const mover = (fecha, n) => {
  const d = new Date(`${fecha}T12:00:00`);
  d.setDate(d.getDate() + n);
  const p = (x) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

const ROMANOS = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
export function romano(n) {
  let s = "";
  for (const [v, l] of ROMANOS) while (n >= v) { s += l; n -= v; }
  return s;
}

export function titularFecha(fecha) {
  const d = new Date(`${fecha}T12:00:00`);
  const dia = d.toLocaleDateString("es-ES", { weekday: "long" });
  const mes = d.toLocaleDateString("es-ES", { month: "long" });
  return { dia: dia[0].toUpperCase() + dia.slice(1), numero: d.getDate(), mes, anio: d.getFullYear() };
}

export const INICIAL_DIA = ["D", "L", "M", "X", "J", "V", "S"];
export const NOMBRE_DIA = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
export const inicialDe = (fecha) => INICIAL_DIA[new Date(`${fecha}T12:00:00`).getDay()];

// Fecha de hoy que cambia sola a medianoche (y al volver a la app tras horas en segundo plano).
import { useEffect, useRef, useState } from "react";
export function useHoy() {
  const [hoy, setHoy] = useState(hoyLocal);
  useEffect(() => {
    const mirar = () => setHoy(hoyLocal());
    const t = setInterval(mirar, 60_000);
    document.addEventListener("visibilitychange", mirar);
    window.addEventListener("focus", mirar);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", mirar); window.removeEventListener("focus", mirar); };
  }, []);
  return hoy;
}
// Si estabas viendo «hoy» y cambia el día, pasa al nuevo hoy.
export function useSeguirHoy(fecha, setFecha) {
  const hoy = useHoy();
  const antes = useRef(hoy);
  useEffect(() => {
    if (antes.current !== hoy) { if (fecha === antes.current) setFecha(hoy); antes.current = hoy; }
  }, [hoy, fecha, setFecha]);
  return hoy;
}
