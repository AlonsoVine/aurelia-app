// Corona de laurel de Hoy: dos ramas abiertas arriba y atadas abajo, con hojas en pares (una hacia fuera y otra
// hacia dentro) que menguan hacia las puntas; es el mismo dibujo que el icono. Cada par es una «hoja» del día y se
// dora según haces las cosas, de abajo arriba y alternando ramas.
import { useEffect, useRef, useState } from "react";

const C = 120, R = 88;
const HOJA = "M0,0 C9,-11.5 25,-12.5 37,0 C25,12.5 9,11.5 0,0Z";
const NERVIO = "M1.5,0 C12,-1 24,-1 33,0";
const rad = (g) => (g * Math.PI) / 180;
const DESDE = 16, HASTA = 132; // grados desde abajo: deja la corona abierta arriba

const pos = (ang, r) => [C + r * Math.cos(rad(ang)), C + r * Math.sin(rad(ang))];
const hojaEn = (ang, r, giro, esc) => { const [x, y] = pos(ang, r); return { x, y, giro, esc }; };

function pares(n) {
  const porLado = Math.max(6, Math.ceil(n / 2));
  const lista = [];
  for (let k = 0; k < porLado; k++) {
    for (const s of [1, -1]) { // 1: rama izquierda, -1: derecha
      const t = porLado === 1 ? 0 : k / (porLado - 1);
      const ang = 90 + s * (DESDE + 6 + t * (HASTA - DESDE - 10));
      const esc = 1 - t * 0.42;
      const par = [1, -1].map((fuera) =>
        hojaEn(ang, R + fuera * 2.5, ang + s * 90 + s * fuera * (fuera > 0 ? -42 : -30), esc * (fuera > 0 ? 1 : 0.74)));
      if (k === porLado - 1) par.push(hojaEn(90 + s * HASTA, R, 90 + s * HASTA + s * 90, 0.62)); // hoja de la punta
      lista.push(par);
    }
  }
  return lista;
}

function tallo(s) {
  const p = [];
  for (let a = DESDE; a <= HASTA; a += 4) p.push(pos(90 + s * a, R).map((v) => v.toFixed(1)).join(","));
  return `M${p.join(" L")}`;
}

// Lluvia de laurel: al completar el día caen hojas doradas por la pantalla, como en la web pública.
const azar = (a, b) => a + Math.random() * (b - a);
function Lluvia({ vez }) {
  const [hojas, setHojas] = useState([]);
  useEffect(() => {
    if (!vez || matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    setHojas(Array.from({ length: 16 }, (_, i) => ({
      id: `${vez}-${i}`, left: `${azar(3, 93)}%`, size: `${azar(18, 32)}px`,
      "--d": `${azar(2.4, 3.8).toFixed(2)}s`, "--r": `${azar(0, 0.9).toFixed(2)}s`,
      "--x1": `${azar(-50, 50).toFixed(0)}px`, "--x2": `${azar(-80, 80).toFixed(0)}px`,
      "--g0": `${azar(0, 360).toFixed(0)}deg`, "--g1": `${azar(120, 300).toFixed(0)}deg`, "--g2": `${azar(300, 560).toFixed(0)}deg`,
    })));
    const t = setTimeout(() => setHojas([]), 5200);
    return () => clearTimeout(t);
  }, [vez]);
  if (!hojas.length) return null;
  return (
    <div className="lluvia" aria-hidden="true">
      {hojas.map(({ id, size, left, ...v }) => (
        <svg key={id} viewBox="-2 -12 40 24" style={{ left, width: size, height: size, ...v }}>
          <path d={HOJA} fill="url(#oro)" stroke="rgba(240,216,156,.8)" strokeWidth="1" />
          <path d={NERVIO} fill="none" stroke="rgba(90,62,22,.55)" strokeWidth=".8" />
        </svg>
      ))}
    </div>
  );
}

export default function Corona({ hechos, total, fecha }) {
  const n = Math.max(total, 6);
  const lista = pares(n);
  // Si hay más pares que tareas (mínimo estético), se doran en proporción.
  const doradas = total ? Math.round((hechos / total) * lista.length) : 0;
  const completo = total > 0 && hechos === total;
  // Llueve solo cuando completas el día marcando, no al abrir un día que ya estaba completo.
  const antes = useRef({ fecha, completo });
  const [vez, setVez] = useState(0);
  useEffect(() => {
    if (antes.current.fecha === fecha && !antes.current.completo && completo) setVez((v) => v + 1);
    antes.current = { fecha, completo };
  }, [fecha, completo]);
  return (
    <>
    <Lluvia vez={vez} />
    <figure className={`corona${completo ? " corona--completa" : ""}`} aria-label={total ? `${hechos} de ${total} hechos hoy` : "Hoy no hay nada programado"}>
      <svg viewBox="0 0 240 240" aria-hidden="true">
        <defs>
          <linearGradient id="oro" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f0d89c" />
            <stop offset=".55" stopColor="#c9a45c" />
            <stop offset="1" stopColor="#8a6a2e" />
          </linearGradient>
        </defs>
        <path d={tallo(1)} className="corona__tallo" />
        <path d={tallo(-1)} className="corona__tallo" />
        {lista.map((par, i) => (
          <g key={i} className={`corona__hoja${i < doradas ? " es-dorada" : ""}`} style={{ transitionDelay: `${(i % 8) * 30}ms` }}>
            {par.map((h, j) => (
              <g key={j} transform={`translate(${h.x.toFixed(1)} ${h.y.toFixed(1)}) rotate(${h.giro.toFixed(1)}) scale(${h.esc.toFixed(2)})`}>
                <path d={HOJA} />
                <path d={NERVIO} className="corona__nervio" />
              </g>
            ))}
          </g>
        ))}
        <g className="corona__lazo" transform={`translate(${C} ${C + R + 4})`}>
          <path d="M0,0 C-11,-10 -23,-8 -21,1 C-19,8 -8,6 0,0Z M0,0 C11,-10 23,-8 21,1 C19,8 8,6 0,0Z" />
          <path d="M-3,3 L-12,20 M3,3 L12,20" fill="none" />
          <circle r="3.4" />
        </g>
      </svg>
      <figcaption className="corona__centro">
        {total ? (
          <>
            <span className="corona__cifra">{hechos}</span>
            <span className="corona__de">de {total}</span>
          </>
        ) : <span className="corona__de">Día libre</span>}
      </figcaption>
    </figure>
    </>
  );
}

// Corona de laurel pequeña (insignias de rango y coronas de logros).
// Laurel pequeño (rango y coronas): abierto arriba, atado abajo, hojas en pares que menguan hacia las puntas.
// Mismo dibujo que el de la web pública y el icono de la app.
const LAUREL = (() => {
  const c = 24, r = 15.5;
  const pos = (ang, rr) => { const a = (ang * Math.PI) / 180; return [c + rr * Math.cos(a), c + rr * Math.sin(a)]; };
  const hojas = [], ramas = [];
  const hoja = (x, y, giro, esc) => hojas.push(`translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${giro.toFixed(1)}) scale(${esc.toFixed(2)})`);
  for (const s of [1, -1]) {
    const p = [];
    for (let a = 14; a <= 134; a += 8) { const q = pos(90 + s * a, r); p.push(q[0].toFixed(2) + "," + q[1].toFixed(2)); }
    ramas.push("M" + p.join(" L"));
    for (let k = 0; k < 6; k++) {
      const t = k / 5, ang = 90 + s * (22 + t * 104), esc = 1 - t * 0.42;
      for (const fuera of [1, -1]) {
        const q = pos(ang, r + fuera * 0.5);
        hoja(q[0], q[1], ang + s * 90 + s * fuera * (fuera > 0 ? -44 : -30), esc * (fuera > 0 ? 0.95 : 0.72));
      }
    }
    const tip = pos(90 + s * 134, r);
    hoja(tip[0], tip[1], 90 + s * 134 + s * 90, 0.55);
  }
  return { ramas, hojas };
})();
const HOJITA = "M0,0 C2.4,-3.1 6.8,-3.4 10,0 C6.8,3.4 2.4,3.1 0,0Z";

export function Laurel({ size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="laurel">
      {LAUREL.ramas.map((d) => <path key={d} d={d} fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />)}
      <g fill="currentColor">{LAUREL.hojas.map((t) => <path key={t} d={HOJITA} transform={t} />)}</g>
      <path d="M24 40.2c-2.6-2.4-5.6-2.2-5.2.2.3 1.8 3.2 1.4 5.2-.2zm0 0c2.6-2.4 5.6-2.2 5.2.2-.3 1.8-3.2 1.4-5.2-.2z" fill="currentColor" />
      <path d="M23 41l-2.4 4.2M25 41l2.4 4.2" fill="none" stroke="currentColor" strokeWidth=".9" strokeLinecap="round" />
    </svg>
  );
}
