// Corona de laurel: una hoja por cada cosa que toca hoy; se doran según las haces, de abajo arriba.
const C = 120, R = 92;
// Hoja con su peciolo: nace en la rama y se abre hacia fuera o hacia dentro.
const HOJA = "M0,0 L4,0 C10,-9 23,-10 34,0 C23,10 10,9 4,0Z";
const NERVIO = "M4,0 L29,0";
const rad = (g) => (g * Math.PI) / 180;

function hojas(n) {
  const porLado = Math.max(11, Math.ceil(n / 2));
  const lista = [];
  for (let i = 0; i < porLado * 2; i++) {
    const s = i % 2 === 0 ? 1 : -1; // 1: izquierda (ángulo crece), -1: derecha
    const k = Math.floor(i / 2);
    const t = porLado === 1 ? 0 : k / (porLado - 1);
    const ang = 90 + s * (16 + t * 138);
    const fuera = k % 2 === 0 ? 1 : -1;
    const r = R + fuera * 1.5;
    const x = C + r * Math.cos(rad(ang)), y = C + r * Math.sin(rad(ang));
    const giro = ang + s * 90 + s * fuera * -44;
    lista.push({ x, y, giro, escala: 1 - t * 0.3 });
  }
  return lista;
}

function tallo(s) {
  const p = [];
  for (let a = 12; a <= 156; a += 6) {
    const g = 90 + s * a;
    p.push(`${(C + R * Math.cos(rad(g))).toFixed(1)},${(C + R * Math.sin(rad(g))).toFixed(1)}`);
  }
  return `M${p.join(" L")}`;
}

export default function Corona({ hechos, total }) {
  const n = Math.max(total, 6);
  const lista = hojas(n);
  // Si hay más hojas que tareas (mínimo estético), se doran en proporción.
  const doradas = total ? Math.round((hechos / total) * lista.length) : 0;
  const completo = total > 0 && hechos === total;
  return (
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
        {lista.map((h, i) => (
          <g key={i} className={`corona__hoja${i < doradas ? " es-dorada" : ""}`} style={{ transitionDelay: `${(i % 8) * 25}ms` }}
            transform={`translate(${h.x.toFixed(1)} ${h.y.toFixed(1)}) rotate(${h.giro.toFixed(1)}) scale(${h.escala.toFixed(2)})`}>
            <path d={HOJA} />
            <path d={NERVIO} className="corona__nervio" />
          </g>
        ))}
        <g className="corona__lazo" transform={`translate(${C} ${C + R + 2})`}>
          <path d="M-3,0 C-14,-9 -24,-2 -16,5 C-11,8 -6,4 -3,0Z M3,0 C14,-9 24,-2 16,5 C11,8 6,4 3,0Z" />
          <path d="M-2,2 C-6,10 -10,16 -16,22 M2,2 C6,10 10,16 16,22" fill="none" />
          <circle r="3.2" />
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
