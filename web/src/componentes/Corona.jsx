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
export function Laurel({ size = 40 }) {
  const hojas = [];
  // Cada rama sube por un arco desde abajo; las hojas van tangentes al arco y algo abiertas hacia fuera.
  for (let i = 0; i < 7; i++) {
    const g = 245 - i * 21; // grados matemáticos, de abajo a arriba por la izquierda
    const r = (g * Math.PI) / 180;
    const x = 24 + Math.cos(r) * 16, y = 24 - Math.sin(r) * 16;
    const giro = -g - 20;
    hojas.push(<ellipse key={`i${i}`} cx={x.toFixed(2)} cy={y.toFixed(2)} rx="2.2" ry="4.6" transform={`rotate(${giro} ${x.toFixed(2)} ${y.toFixed(2)})`} />);
    hojas.push(<ellipse key={`d${i}`} cx={(48 - x).toFixed(2)} cy={y.toFixed(2)} rx="2.2" ry="4.6" transform={`rotate(${-giro} ${(48 - x).toFixed(2)} ${y.toFixed(2)})`} />);
  }
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="laurel">
      <path d="M17.2 38.5A16 16 0 0 1 10 15M30.8 38.5A16 16 0 0 0 38 15" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      <g fill="currentColor" fillOpacity="0.85">{hojas}</g>
      <path d="M20 41.5c2 1.2 6 1.2 8 0" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
