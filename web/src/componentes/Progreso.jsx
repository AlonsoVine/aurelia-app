import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { hoyLocal, romano } from "../fechas.js";
import { Hoja } from "./Editor.jsx";
import { MACROS, prepararFoto } from "./Comida.jsx";
import { IconoMas, IconoPapelera, IconoCheck, IconoCamara } from "./Iconos.jsx";
import { Laurel } from "./Corona.jsx";
import Pestanas, { usePestana } from "./Pestanas.jsx";
import { useSecciones } from "../secciones.js";
import Cuerpo, { ZONAS } from "./Cuerpo.jsx";

const fmt = (n, d = 0) => (n == null ? "—" : Number(n).toLocaleString("es-ES", { maximumFractionDigits: d, minimumFractionDigits: d }));
const fechaCorta = (f) => new Date(`${f}T12:00`).toLocaleDateString("es-ES", { day: "numeric", month: "short" });

// ── Cursus honorum: la columna de rangos (como en la web pública) ──
// Éntasis del fuste: fracción que se estrecha cada lado según la altura (0 abajo, 1 arriba); es el mismo de su clip-path.
const ENTASIS = [[0, 0], [1 / 3, 0], [0.5, 0.0066], [2 / 3, 0.0162], [5 / 6, 0.0275], [1, 0.04]];
function estrechez(y) {
  for (let k = 1; k < ENTASIS.length; k++) {
    if (y <= ENTASIS[k][0]) { const a = ENTASIS[k - 1], b = ENTASIS[k]; return a[1] + ((b[1] - a[1]) * (y - a[0])) / (b[0] - a[0]); }
  }
  return 0.04;
}
// Miles siempre con punto (9.000, como 36.000), para que los umbrales se lean igual.
const miles = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const sinMovimiento = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

// Lleva un número hasta `destino` como oro fundido (rápido al principio, suave al final); sin animar si se pide menos movimiento.
function useSubida(destino, ms = 1700) {
  const [v, setV] = useState(() => (sinMovimiento() ? destino : 0));
  const actual = useRef(v);
  useEffect(() => {
    if (sinMovimiento()) { actual.current = destino; setV(destino); return undefined; }
    const desde = actual.current;
    let id = 0, t0 = null;
    const paso = (t) => {
      if (t0 === null) t0 = t;
      const k = Math.min(1, (t - t0) / ms), e = 1 - (1 - k) ** 3;
      actual.current = desde + (destino - desde) * e;
      setV(actual.current);
      if (k < 1) id = requestAnimationFrame(paso);
    };
    const espera = setTimeout(() => { id = requestAnimationFrame(paso); }, 250);
    return () => { clearTimeout(espera); cancelAnimationFrame(id); };
  }, [destino, ms]);
  return v;
}

function Tambores({ rangos, nivel, dorados }) {
  return (
    <ol className="columna__tambores">
      {rangos.map((rg, j) => (
        <li key={rg.nombre} className={`tambor${dorados && nivel >= j + 1 ? " es-dorado" : ""}${dorados && nivel > j && nivel < j + 1 ? " es-llenandose" : ""}`}>
          <span className="tambor__nombre">{romano(j + 1)} · {rg.nombre}</span>
          <span className="tambor__xp">{miles(rg.xp)}</span>
        </li>
      ))}
    </ol>
  );
}

// Tu rango encima de la columna: insignia con el nivel, el nombre y la barra que se llena hacia el siguiente.
function Rango({ juego }) {
  const r = juego.rango;
  const lleno = useSubida(r.siguiente ? r.progreso : 1, 1200);
  return (
    <div className="rango">
      <div className="rango__insignia" aria-hidden="true">
        <Laurel size={68} />
        <span>{romano(r.indice + 1)}</span>
      </div>
      <div className="rango__texto">
        <p className="rango__eti">Tu rango</p>
        <p className="rango__nombre">{r.nombre}</p>
        <span className="rango__barra" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((r.siguiente ? r.progreso : 1) * 100)}
          aria-label={r.siguiente ? `Camino a ${r.siguiente.nombre}` : "Rango máximo"}><span style={{ width: `${lleno * 100}%` }} /></span>
        <p className="rango__pie"><b>{miles(juego.xp)} XP</b>{r.siguiente ? <> · te faltan {miles(r.siguiente.xp - juego.xp)} para <span className="rango__sig">{romano(r.indice + 2)} · {r.siguiente.nombre}</span></> : " · la cima del Imperio"}</p>
      </div>
    </div>
  );
}

function Columna({ juego }) {
  const rangos = juego.rangos, n = rangos.length, r = juego.rango;
  // El oro llena solo los tambores de los rangos alcanzados: nunca sube por encima del tuyo.
  // Lo que falta para el siguiente lo dice la línea de debajo.
  const nivel = useSubida(Math.min(n, r.indice + 1));
  const actual = Math.max(0, Math.min(r.indice, Math.floor(nivel + 1e-6) - 1));
  const lado = estrechez((actual + 0.5) / n) * 100;
  const emperador = actual === n - 1;
  return (
    <section className="tarjeta columna-tarjeta" aria-labelledby="t-rango">
      <h2 id="t-rango" className="tarjeta__titulo">Cursus honorum</h2>
      <Rango juego={juego} />
      <div className="columna" style={{ "--n": n }} role="img"
        aria-label={`Columna de rangos: eres ${r.nombre}, el ${romano(r.indice + 1)} de ${romano(n)}`}>
        {emperador && <div className="columna__laurea" aria-hidden="true"><Laurel size={120} /></div>}
        <svg className="columna__capitel" viewBox="0 0 300 60" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="col-toro" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8a6a2e" /><stop offset=".38" stopColor="#f0d89c" /><stop offset=".7" stopColor="#c9a45c" /><stop offset="1" stopColor="#6b4f20" /></linearGradient>
            <linearGradient id="col-escocia" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3a2616" /><stop offset=".55" stopColor="#8a6a2e" /><stop offset="1" stopColor="#c9a45c" /></linearGradient>
            <linearGradient id="col-escocia-alta" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#3a2616" /><stop offset=".55" stopColor="#8a6a2e" /><stop offset="1" stopColor="#c9a45c" /></linearGradient>
          </defs>
          {/* Capitel: la basa ática reflejada (ábaco, toro, escocia y toro), con las volutas bajo el ábaco */}
          <path d="M6 2h288" stroke="currentColor" strokeWidth="2" />
          <path d="M22 18c-15 1-16 21-2 21 9 0 10-11 2-11M278 18c15 1 16 21 2 21-9 0-10-11-2-11" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M11 4h278v14H11z" fill="#3a2130" stroke="currentColor" strokeWidth="1.5" />
          <rect x="25" y="19" width="250" height="13" rx="6.5" fill="url(#col-toro)" stroke="currentColor" strokeWidth="1.5" />
          <path d="M40 32h220v2H40z" fill="#4a2a3b" stroke="currentColor" strokeWidth="1" />
          <path d="M43 34h214c-12 3-12 8-3 11H46c9-3 9-8-3-11z" fill="url(#col-escocia-alta)" stroke="currentColor" strokeWidth="1.5" />
          <path d="M60 39.5h180" stroke="currentColor" strokeOpacity=".5" />
          <path d="M44 45h212v2H44z" fill="#4a2a3b" stroke="currentColor" strokeWidth="1" />
          <rect x="35" y="47" width="230" height="11" rx="5.5" fill="url(#col-toro)" stroke="currentColor" strokeWidth="1.5" />
          <path className="columna__junta" d="M42 59h216" stroke="currentColor" strokeWidth="1" />
        </svg>
        <div className="columna__tramo">
          <div className="columna__fuste">
            <Tambores rangos={rangos} nivel={nivel} dorados />
            <div className="columna__oro" style={{ height: `${(nivel / n) * 100}%` }}><Tambores rangos={rangos} nivel={nivel} /></div>
          </div>
          <div className="columna__cinta" style={{ bottom: `${(actual / n) * 100}%`, left: `${lado}%`, right: `${lado}%` }} aria-hidden="true">
            <span className="cinta__banda" />
            <svg className="cinta__lazo" viewBox="0 0 36 44" preserveAspectRatio="xMinYMid meet">
              <path d="M3 22c8-9 16-9 15-1-1 6-9 6-15 1zM18 21c7-7 15-4 13 2-2 5-9 3-13-2z" fill="#8f2c3f" stroke="#f0d89c" strokeWidth=".9" />
              <path d="M16 23c1 7-1 13 3 20l4-3c-4-5-2-11-3-17M20 22c5 5 6 11 13 15l1-4c-6-3-8-8-12-12" fill="#7a1f33" stroke="#f0d89c" strokeWidth=".8" />
              <circle cx="17.5" cy="21.5" r="3.4" fill="#a63a4d" stroke="#f0d89c" strokeWidth=".9" />
            </svg>
            <span className="cinta__etiqueta"><span>TU</span><span>RANGO</span></span>
          </div>
        </div>
        <svg className="columna__basa" viewBox="0 0 300 60" fill="none" aria-hidden="true">
          {/* basa ática: toro, escocia y toro sobre el plinto */}
          <path className="columna__junta" d="M42 1h216" stroke="currentColor" strokeWidth="1" />
          <rect x="35" y="2" width="230" height="11" rx="5.5" fill="url(#col-toro)" stroke="currentColor" strokeWidth="1.5" />
          <path d="M44 13h212v2H44z" fill="#4a2a3b" stroke="currentColor" strokeWidth="1" />
          <path d="M46 15h208c-9 3-9 8 3 11H43c12-3 12-8 3-11z" fill="url(#col-escocia)" stroke="currentColor" strokeWidth="1.5" />
          <path d="M60 20.5h180" stroke="currentColor" strokeOpacity=".5" />
          <path d="M40 26h220v2H40z" fill="#4a2a3b" stroke="currentColor" strokeWidth="1" />
          <rect x="25" y="28" width="250" height="13" rx="6.5" fill="url(#col-toro)" stroke="currentColor" strokeWidth="1.5" />
          <path d="M11 42h278v14H11z" fill="#3a2130" stroke="currentColor" strokeWidth="1.5" />
          <path d="M6 58h288" stroke="currentColor" strokeWidth="2" />
        </svg>
      </div>
    </section>
  );
}

// ── Virtudes: el clipeus virtutis, cuatro arcos que muestran el equilibrio entre ellas ──
const COLOR_VIRTUD = { disciplina: "var(--oro)", fortaleza: "var(--rosa)", templanza: "var(--patina)", sabiduria: "var(--lila)" };
const CX = 110;
const punto = (r, g) => { const a = ((g - 90) * Math.PI) / 180; return [CX + r * Math.cos(a), CX + r * Math.sin(a)]; };
const arco = (i) => { const [x1, y1] = punto(78, i * 90 + 4), [x2, y2] = punto(78, i * 90 + 86); return `M${x1.toFixed(2)} ${y1.toFixed(2)} A78 78 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`; };
const CLAVOS = Array.from({ length: 24 }, (_, k) => punto(101, k * 15));
const deQue = (q) => q.charAt(0).toLowerCase() + q.slice(1);

function Clipeo({ virtudes }) {
  const [sel, setSel] = useState(0);
  const [listo, setListo] = useState(sinMovimiento);
  useEffect(() => {
    if (listo) return undefined;
    const t = setTimeout(() => setListo(true), 200);
    return () => clearTimeout(t);
  }, [listo]);
  const max = Math.max(0, ...virtudes.map((v) => v.xp));
  const v = virtudes[sel];
  const nivel = (x) => (x.nivel ? romano(x.nivel) : "0");
  return (
    <section className="tarjeta clipeo" aria-labelledby="t-virtudes">
      <h2 id="t-virtudes" className="tarjeta__titulo">Virtudes</h2>
      <div className="clipeo__cuerpo">
        <svg className="clipeo__escudo" viewBox="0 0 220 220" aria-hidden="true">
          <circle cx={CX} cy={CX} r="104" className="clipeo__fondo" />
          <circle cx={CX} cy={CX} r="98" fill="none" stroke="rgba(201,164,92,.35)" strokeWidth=".8" />
          {CLAVOS.map(([x, y]) => <circle key={`${x}-${y}`} cx={x.toFixed(2)} cy={y.toFixed(2)} r="1.3" fill="rgba(227,201,142,.55)" />)}
          {virtudes.map((x, i) => {
            const p = max ? x.xp / max : 0;
            return (
              <g key={x.id} className={`clipeo__arco${i === sel ? " es-activo" : ""}`} style={{ "--c": COLOR_VIRTUD[x.id] }} onClick={() => setSel(i)}>
                <path d={arco(i)} className="clipeo__pista" />
                <path d={arco(i)} pathLength="100" className="clipeo__relleno"
                  style={{ strokeDasharray: `${listo ? (p * 100).toFixed(1) : 0} 100`, opacity: p ? 0.55 + 0.45 * p : 0 }} />
              </g>
            );
          })}
          <circle cx={CX} cy={CX} r="62" fill="none" stroke="rgba(201,164,92,.3)" strokeWidth=".8" />
          <circle cx={CX} cy={CX} r="46" fill="#3a2130" stroke="#c9a45c" strokeWidth="1.2" />
          <g transform={`translate(${CX - 34} ${CX - 34})`} className="clipeo__laurel"><Laurel size={68} /></g>
          <text x={CX} y={CX + 6} textAnchor="middle" className="clipeo__numeral" style={{ fill: COLOR_VIRTUD[v.id], fontSize: nivel(v).length > 3 ? 14 : nivel(v).length > 2 ? 17 : 20 }}>{nivel(v)}</text>
        </svg>
        <div className="clipeo__lado">
          <ul className="clipeo__virtudes" aria-label="Virtudes">
            {virtudes.map((x, i) => (
              <li key={x.id}>
                <button type="button" className="virtud-b" style={{ "--c": COLOR_VIRTUD[x.id] }} aria-pressed={i === sel} onClick={() => setSel(i)}>
                  <span className="virtud-b__num" aria-hidden="true">{nivel(x)}</span>
                  <span className="virtud-b__nombre">{x.nombre}</span>
                  <span className="virtud-b__xp">{miles(x.xp)} XP</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="clipeo__texto" aria-live="polite" style={{ "--c": COLOR_VIRTUD[v.id] }}>
            <b>{v.nombre}</b>{v.nivel ? `, nivel ${romano(v.nivel)}` : ""}: se alimenta de {deQue(v.que)}.
            <span className="clipeo__xp">{miles(v.xp)} XP{max > 0 && v.xp < max ? ` · la mayor tiene ${miles(max)}` : max > 0 ? " · tu virtud más fuerte" : ""}</span>
          </p>
        </div>
      </div>
    </section>
  );
}

// ── Peso ──
function Grafica({ pesos, ideal, hitos }) {
  const datos = pesos.slice(-90);
  if (datos.length < 2) return <p className="nota grafica__vacia">Con dos pesadas empiezo a dibujar tu tendencia.</p>;
  const W = 420, H = 200, m = { t: 14, r: 34, b: 24, l: 4 };
  const t0 = Date.parse(datos[0].fecha), t1 = Date.parse(datos.at(-1).fecha);
  const vals = datos.flatMap((p) => [p.kg, p.tendencia]).concat(ideal ? [ideal] : []);
  const min = Math.floor(Math.min(...vals) - 0.5), max = Math.ceil(Math.max(...vals) + 0.5);
  const x = (f) => m.l + ((Date.parse(f) - t0) / Math.max(1, t1 - t0)) * (W - m.l - m.r);
  const y = (v) => m.t + (1 - (v - min) / (max - min)) * (H - m.t - m.b);
  const linea = datos.map((p, i) => `${i ? "L" : "M"}${x(p.fecha).toFixed(1)},${y(p.tendencia).toFixed(1)}`).join("");
  const paso = Math.max(1, Math.ceil((max - min) / 4));
  const marcas = []; for (let v = min; v <= max; v += paso) marcas.push(v);
  return (
    <svg className="grafica" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Peso de ${fmt(datos[0].kg, 1)} a ${fmt(datos.at(-1).kg, 1)} kg`}>
      {marcas.map((v) => (
        <g key={v}><line x1={m.l} x2={W - m.r} y1={y(v)} y2={y(v)} className="grafica__rejilla" /><text x={W - m.r + 8} y={y(v) + 4} className="grafica__eje">{v}</text></g>
      ))}
      {ideal && ideal >= min && ideal <= max && (
        <g><line x1={m.l} x2={W - m.r} y1={y(ideal)} y2={y(ideal)} className="grafica__ideal" /><text x={m.l + 4} y={y(ideal) - 6} className="grafica__eti">Ideal {fmt(ideal, 1)}</text></g>
      )}
      {hitos?.lista.filter((x) => !x.final && x.kg > min && x.kg < max).map((x) => (
        <g key={x.n}><line x1={m.l} x2={W - m.r} y1={y(x.kg)} y2={y(x.kg)} className={`grafica__hito${x.alcanzado ? " es-hecho" : ""}`} /><text x={m.l + 4} y={y(x.kg) - 4} className="grafica__hito-eti">{romano(x.n)}</text></g>
      ))}
      {datos.map((p) => <circle key={p.fecha} cx={x(p.fecha)} cy={y(p.kg)} r="3" className="grafica__punto"><title>{`${fechaCorta(p.fecha)}: ${fmt(p.kg, 1)} kg`}</title></circle>)}
      <path d={linea} className="grafica__linea" />
      <text x={m.l} y={H - 6} className="grafica__eje">{fechaCorta(datos[0].fecha)}</text>
      <text x={W - m.r} y={H - 6} className="grafica__eje" textAnchor="end">{fechaCorta(datos.at(-1).fecha)}</text>
    </svg>
  );
}

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const fechaLarga = (f) => { const [y, m, d] = f.split("-").map(Number); return `${d} de ${MESES[m - 1]}${y !== new Date().getFullYear() ? ` de ${y}` : ""}`; };

export function Prevision({ p, ideal }) {
  if (!p) return null;
  const ritmo = p.ritmo_semana == null ? null : `${p.ritmo_semana > 0 ? "+" : ""}${fmt(p.ritmo_semana, 2)} kg/semana`;
  if (!p.fecha) return (
    <p className="prevision prevision--parada">{p.basado === "datos" ? `A tu ritmo de estas semanas (${ritmo}) no te acercas a ${fmt(ideal, 1)} kg.` : "Aún no hay datos para prever cuándo llegas."}</p>
  );
  return (
    <p className="prevision">
      <span className="prevision__eti">Llegarías a {fmt(ideal, 1)} kg</span>
      <strong>hacia el {fechaLarga(p.fecha)}</strong>
      <span className="prevision__sub">{p.semanas} {p.semanas === 1 ? "semana" : "semanas"} · {p.basado === "datos" ? `a tu ritmo real, ${ritmo}` : `al ritmo de tu plan, ${ritmo}; con dos semanas de pesadas se calcula con tus datos`}</span>
    </p>
  );
}

// Línea simple con fechas: para medidas (y lo que haga falta). Menos es mejor: marca el primer y el último valor.
function Linea({ puntos, unidad, etiqueta }) {
  const W = 320, H = 120, m = 16;
  const xs = puntos.map((p) => Date.parse(p.fecha)), vs = puntos.map((p) => p.v);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), v0 = Math.min(...vs), v1 = Math.max(...vs);
  const x = (t) => m + ((t - x0) / (x1 - x0 || 1)) * (W - 2 * m), y = (v) => H - m - ((v - v0) / (v1 - v0 || 1)) * (H - 2 * m - 10);
  const corta = (f) => new Date(`${f}T12:00`).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
  return (
    <svg className="linea" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${etiqueta}: de ${fmt(vs[0], 1)} a ${fmt(vs.at(-1), 1)} ${unidad}`}>
      <polyline points={puntos.map((p) => `${x(Date.parse(p.fecha))},${y(p.v)}`).join(" ")} fill="none" stroke="var(--patina)" strokeWidth="2" strokeLinejoin="round" />
      {puntos.map((p) => <circle key={p.fecha} cx={x(Date.parse(p.fecha))} cy={y(p.v)} r="3" fill="var(--porfido)" stroke="var(--patina)" strokeWidth="1.5" />)}
      <text x={x(xs[0])} y={y(vs[0]) - 8} className="linea__valor">{fmt(vs[0], 1)}</text>
      <text x={x(xs.at(-1))} y={y(vs.at(-1)) - 8} textAnchor="end" className="linea__valor">{fmt(vs.at(-1), 1)}</text>
      <text x={m} y={H - 2} className="linea__eje">{corta(puntos[0].fecha)}</text>
      <text x={W - m} y={H - 2} textAnchor="end" className="linea__eje">{corta(puntos.at(-1).fecha)}</text>
    </svg>
  );
}

// ── Tu semana: el informe de los últimos 7 días ──
function Semana() {
  const [i, setI] = useState(null);
  const on = useSecciones();
  useEffect(() => { api("informe-semanal").then(setI).catch(() => {}); }, [on]);
  if (!i) return null;
  const corta = (f) => new Date(`${f}T12:00`).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
  const horas = (m) => `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, "0")}` : ""}`;
  const datos = [
    on.rutinas && ["Hábitos", i.habitos.porcentaje == null ? "—" : `${i.habitos.porcentaje} %`, `${i.habitos.dias_completos} ${i.habitos.dias_completos === 1 ? "día completo" : "días completos"}`],
    ["Peso", i.peso ? `${fmt(i.peso.actual, 1)} kg` : "—", i.peso?.cambio != null ? `${i.peso.cambio > 0 ? "+" : ""}${fmt(i.peso.cambio, 1)} en la semana` : "sin pesadas"],
    on.sueno && ["Sueño", i.sueno ? horas(i.sueno.minutos) : "—", i.sueno ? `media de ${i.sueno.noches} ${i.sueno.noches === 1 ? "noche" : "noches"}${i.sueno.calidad ? ` · calidad ${fmt(i.sueno.calidad, 1)}` : ""}` : "sin apuntar"],
    on.entreno && ["Entreno", `${i.entreno.sesiones}`, i.entreno.sesiones ? `${fmt(i.entreno.minutos)} min · ${fmt(i.entreno.volumen)} kg` : "sesiones"],
    on.comida && ["Proteína", i.comida.proteinas == null ? "—" : `${fmt(i.comida.proteinas)} g`, i.comida.dias ? `media · objetivo ${fmt(i.comida.objetivo_proteinas)} g` : "sin apuntar"],
  ];
  return (
    <section className="tarjeta" aria-labelledby="t-semana">
      <div className="tarjeta__barra">
        <h2 id="t-semana" className="tarjeta__titulo">Tu semana</h2>
        <span className="nota">{corta(i.desde)} – {corta(i.hasta)}</span>
      </div>
      <dl className="informe-semana">
        {datos.filter(Boolean).map(([e, v, sub]) => <div key={e}><dt>{e}</dt><dd>{v}<small>{sub}</small></dd></div>)}
      </dl>
      {on.entreno && i.entreno.records.length > 0 && <p className="informe-semana__records">Récords: {i.entreno.records.map((r) => `${r.nombre} (${fmt(r.peso, 1)} kg)`).join(", ")}.</p>}
      {on.rutinas && i.habitos.flojos.length > 0 && <p className="nota">A reforzar: {i.habitos.flojos.map((x) => `${x.nombre} (${x.hecho} de ${x.toca})`).join(" y ")}.</p>}
    </section>
  );
}

// ── Fotos de progreso: mismas poses, misma luz; se comparan la primera y la última ──
const POSE = { frente: "De frente", perfil: "De perfil", espalda: "De espaldas" };
const urlFoto = (f) => `/api/progreso/fotos/archivo/${f.archivo}`;
function FotosProgreso() {
  const [d, setD] = useState(null);
  const [pose, setPose] = useState("frente");
  const [subiendo, setSubiendo] = useState(false);
  const [ver, setVer] = useState(null);
  const [error, setError] = useState("");
  const entrada = useRef(null);
  useEffect(() => { api("progreso/fotos").then(setD).catch((e) => setError(e.message)); }, []);
  if (!d) return error ? <p className="aviso">{error}</p> : null;
  const deLaPose = d.fotos.filter((f) => f.pose === pose);
  const [ultima, primera] = [deLaPose[0], deLaPose.at(-1)];
  const subir = async (e) => {
    const f = e.target.files?.[0]; e.target.value = "";
    if (!f) return;
    setSubiendo(true); setError("");
    try { setD(await api("progreso/fotos", { metodo: "POST", cuerpo: { pose, imagen: await prepararFoto(f) } })); }
    catch (x) { setError(x.message); }
    setSubiendo(false);
  };
  const Marco = ({ f, titulo }) => (
    <figure className="foto-prog">
      <button type="button" onClick={() => setVer(f)} aria-label={`Ver la foto del ${fechaLarga(f.fecha)}`}><img src={urlFoto(f)} alt="" loading="lazy" /></button>
      <figcaption><strong>{titulo}</strong> {fechaLarga(f.fecha)}{f.kg ? ` · ${fmt(f.kg, 1)} kg` : ""}</figcaption>
    </figure>
  );
  return (
    <section className="tarjeta" aria-labelledby="t-fotos-prog">
      <div className="tarjeta__barra">
        <h2 id="t-fotos-prog" className="tarjeta__titulo">Fotos</h2>
        <button type="button" className="boton boton--pequeno" disabled={subiendo} onClick={() => entrada.current?.click()}><IconoCamara size={16} /> {subiendo ? "Guardando…" : "Añadir"}</button>
        <input ref={entrada} type="file" accept="image/*" capture="user" hidden onChange={subir} />
      </div>
      <div className="chips" role="group" aria-label="Pose">
        {d.poses.map((p) => <button key={p} type="button" className={`chip${pose === p ? " es-activo" : ""}`} aria-pressed={pose === p} onClick={() => setPose(p)}>{POSE[p]}</button>)}
      </div>
      {error && <p className="aviso" role="alert">{error}</p>}
      {!ultima ? (
        <p className="nota">Una foto al mes, {POSE[pose].toLowerCase()}, con la misma luz y la misma ropa. Cuando la báscula se atasca, las fotos cuentan la verdad. Solo se guardan en tu servidor.</p>
      ) : (
        <div className={`fotos-prog${primera !== ultima ? " fotos-prog--par" : ""}`}>
          {primera !== ultima && <Marco f={primera} titulo="Antes" />}
          <Marco f={ultima} titulo={primera !== ultima ? "Ahora" : "Primera"} />
        </div>
      )}
      {deLaPose.length > 2 && (
        <ul className="fotos-prog__tira">
          {deLaPose.map((f) => <li key={f.id}><button type="button" onClick={() => setVer(f)}><img src={urlFoto(f)} alt={`Foto del ${fechaLarga(f.fecha)}`} loading="lazy" /></button></li>)}
        </ul>
      )}
      {ver && (
        <Hoja titulo={`${POSE[ver.pose]} · ${fechaLarga(ver.fecha)}`} onCerrar={() => setVer(null)}>
          <img className="foto-prog__grande" src={urlFoto(ver)} alt="" />
          <div className="formulario__pie">
            <button type="button" className="boton" onClick={async () => {
              if (!window.confirm("¿Borrar esta foto? No se puede deshacer.")) return;
              setD(await api(`progreso/fotos/${ver.id}`, { metodo: "DELETE" })); setVer(null);
            }}><IconoPapelera size={16} /> Borrar</button>
          </div>
        </Hoja>
      )}
    </section>
  );
}

function Medidas({ partes, onGuardado, onCerrar }) {
  const [f, setF] = useState({});
  const [error, setError] = useState("");
  const enviar = async (e) => {
    e.preventDefault();
    try { onGuardado(await api("medidas", { metodo: "POST", cuerpo: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, Number(v) || null])) })); onCerrar(); }
    catch (err) { setError(err.message); }
  };
  return (
    <Hoja titulo="Medidas de hoy" onCerrar={onCerrar}>
      <form className="formulario" onSubmit={enviar}>
        <p className="nota">En centímetros. Rellena solo las que tomes; con la cinta, por la mañana y sin apretar.</p>
        <div className="fila-campos fila-campos--estrecha">
          {partes.map((p) => <label key={p} className="campo"><span>{ZONAS[p] || p}</span><input type="number" inputMode="decimal" step="0.1" min="10" max="250" value={f[p] || ""} onChange={(e) => setF({ ...f, [p]: e.target.value })} /></label>)}
        </div>
        {error && <p className="aviso" role="alert">{error}</p>}
        <div className="formulario__pie"><button type="submit" className="boton boton--primario">Guardar medidas</button></div>
      </form>
    </Hoja>
  );
}

function Peso({ onCambio }) {
  const [d, setD] = useState(null);
  const [kg, setKg] = useState("");
  const [medidas, setMedidas] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { api("peso").then(setD).catch((e) => setError(e.message)); }, []);
  if (!d) return error ? <p className="aviso" role="alert">{error}</p> : null;
  const hoy = hoyLocal();
  const pesadoHoy = d.pesos.at(-1)?.fecha === hoy;
  const guardar = async (e) => {
    e.preventDefault();
    try { setD(await api("peso", { metodo: "POST", cuerpo: { kg: Number(String(kg).replace(",", ".")) } })); setKg(""); setError(""); onCambio(); }
    catch (err) { setError(err.message); }
  };

  return (
    <>
    <section className="tarjeta peso" aria-labelledby="t-peso">
      <div className="tarjeta__barra">
        <h2 id="t-peso" className="tarjeta__titulo">Peso</h2>
        <form className="peso__form" onSubmit={guardar}>
          <input type="text" inputMode="decimal" pattern="\d{2,3}([.,]\d{1,2})?" placeholder={pesadoHoy ? "Corregir hoy" : "Peso de hoy"} value={kg} onChange={(e) => setKg(e.target.value)} aria-label="Peso de hoy en kg" />
          <span>kg</span>
          <button type="submit" className="boton boton--pequeno boton--primario" disabled={!kg}>Apuntar</button>
        </form>
      </div>
      {error && <p className="aviso" role="alert">{error}</p>}
      <dl className="cifras">
        <div><dt>Actual</dt><dd>{fmt(d.actual, 1)} <small>kg</small></dd></div>
        <div><dt>Tendencia</dt><dd>{fmt(d.tendencia, 1)} <small>kg</small></dd></div>
        <div><dt>Semana</dt><dd className={d.cambio_semana < 0 ? "es-bien" : d.cambio_semana > 0 ? "es-aviso" : ""}>{d.cambio_semana == null ? "—" : `${d.cambio_semana > 0 ? "+" : ""}${fmt(d.cambio_semana, 1)}`} <small>kg</small></dd></div>
        <div><dt>IMC</dt><dd>{fmt(d.imc, 1)}</dd></div>
      </dl>
      {d.ideal && d.avance != null && (
        <div className="camino">
          <div className="camino__eti"><span>{fmt(d.inicial, 1)} kg</span><span>{Math.round(d.avance * 100)} % del camino</span><span>{fmt(d.ideal, 1)} kg</span></div>
          <span className="barra barra--gruesa"><span style={{ width: `${d.avance * 100}%`, background: "var(--patina)" }} /></span>
          <p className="nota">{d.actual > d.ideal ? `Te quedan ${fmt(d.actual - d.ideal, 1)} kg para tu peso ideal.` : "Estás en tu peso ideal."}</p>
          <Prevision p={d.prevision} ideal={d.ideal} />
        </div>
      )}
      <Miliarios h={d.hitos} inicial={d.inicial} actual={d.tendencia} onGuardado={setD} />
      {!d.ideal && <p className="nota">Pon tu peso de partida y tu peso ideal en Ajustes para ver el camino.</p>}
      <Grafica pesos={d.pesos} ideal={d.ideal} hitos={d.hitos} />
      <div className="medidas">
        <div className="tarjeta__barra">
          <h3 className="subtitulo">Medidas</h3>
          <button type="button" className="enlace" onClick={() => setMedidas(true)}>Apuntar todas</button>
        </div>
        <Cuerpo d={d} onGuardado={setD} Linea={Linea} />
      </div>
      {medidas && <Medidas partes={d.partes} onGuardado={setD} onCerrar={() => setMedidas(false)} />}
    </section>
    <Composicion c={d.composicion} />
    </>
  );
}

// ── Miliarios: metas intermedias en el camino al peso ideal, como las piedras que marcaban las millas de una vía ──
const ESTADO_HITO = {
  hecho: (h) => `Alcanzado el ${fechaCorta(h.alcanzado)}${h.meta ? ", a tiempo" : ""}`,
  tarde: (h) => `Alcanzado el ${fechaCorta(h.alcanzado)}, después de tu fecha (${fechaCorta(h.meta)})`,
  "a-tiempo": (h) => `Previsto hacia el ${fechaCorta(h.prevista)}: antes de tu fecha (${fechaCorta(h.meta)})`,
  justo: (h) => `Previsto hacia el ${fechaCorta(h.prevista)}: después de tu fecha (${fechaCorta(h.meta)})`,
  vencido: (h) => `Tu fecha (${fechaCorta(h.meta)}) ya pasó: ponle otra`,
  "sin-ritmo": (h) => `Tu fecha: ${fechaCorta(h.meta)} · aún sin ritmo para prever`,
  pendiente: (h) => (h.prevista ? `Previsto hacia el ${fechaCorta(h.prevista)}` : "Sin previsión todavía"),
};
const TONO_HITO = { hecho: "es-bien", "a-tiempo": "es-bien", tarde: "", justo: "es-aviso", vencido: "es-aviso" };

function Miliarios({ h, inicial, actual, onGuardado }) {
  const [abierto, setAbierto] = useState(null);
  const [fecha, setFecha] = useState("");
  const [error, setError] = useState("");
  if (!h) return null;
  const enviar = async (cuerpo) => {
    try { onGuardado(await api("peso/hitos", { metodo: "PUT", cuerpo })); setAbierto(null); setError(""); }
    catch (e) { setError(e.message); }
  };
  const fin = h.lista.at(-1).kg, total = Math.abs(fin - inicial) || 1;
  const pos = (kg) => Math.max(0, Math.min(1, Math.abs(kg - inicial) / total)) * 100;
  const abrir = (x) => { setAbierto(x); setFecha(x.meta || ""); };
  return (
    <div className="miliarios">
      <div className="tarjeta__barra">
        <h3 className="subtitulo">Miliarios <span className="nota">{h.hechos} de {h.lista.length}</span></h3>
        <label className="miliarios__paso">
          <span>Uno cada</span>
          <select value={h.auto ? "" : h.paso} onChange={(e) => enviar({ paso: e.target.value ? Number(e.target.value) : null })} aria-label="Distancia entre miliarios">
            <option value="">{h.paso} kg (auto)</option>
            {[1, 2, 3, 5].map((p) => <option key={p} value={p}>{p} kg</option>)}
          </select>
        </label>
      </div>
      <div className="via" role="img" aria-label={`Camino de ${fmt(inicial, 1)} a ${fmt(fin, 1)} kg: ${h.hechos} de ${h.lista.length} miliarios alcanzados`}>
        <span className="via__hecho" style={{ width: `${actual != null ? pos(actual) : 0}%` }} />
        {h.lista.map((x) => (
          <span key={x.n} className={`via__piedra${x.alcanzado ? " es-hecho" : ""}${x.n === h.siguiente ? " es-siguiente" : ""}${x.final ? " es-final" : ""}`} style={{ left: `${pos(x.kg)}%` }}>
            <span className="via__num">{x.final ? "★" : romano(x.n)}</span>
          </span>
        ))}
        {actual != null && <span className="via__tu" style={{ left: `${pos(actual)}%` }} title={`Hoy: ${fmt(actual, 1)} kg`} />}
      </div>
      <ul className="miliarios__lista">
        {h.lista.map((x) => (
          <li key={x.n}>
            <button type="button" className={`miliario${x.alcanzado ? " es-hecho" : ""}${x.n === h.siguiente ? " es-siguiente" : ""}`} onClick={() => abrir(x)}>
              <span className="miliario__piedra" aria-hidden="true">{x.final ? "★" : romano(x.n)}</span>
              <span className="miliario__texto">
                <span className="miliario__kg">{fmt(x.kg, 1)} kg{x.final && <small> · tu peso ideal</small>}{x.n === h.siguiente && <small> · el siguiente</small>}</span>
                <span className={`miliario__sub ${TONO_HITO[x.estado] || ""}`}>{ESTADO_HITO[x.estado](x)}</span>
              </span>
              <span className="miliario__fecha">{x.alcanzado ? "" : x.meta ? "Cambiar fecha" : "Poner fecha"}</span>
            </button>
          </li>
        ))}
      </ul>
      {error && !abierto && <p className="aviso" role="alert">{error}</p>}
      {abierto && (
        <Hoja titulo={`${abierto.final ? "Peso ideal" : `Miliario ${romano(abierto.n)}`} · ${fmt(abierto.kg, 1)} kg`} onCerrar={() => setAbierto(null)}>
          <form className="formulario" onSubmit={(e) => { e.preventDefault(); enviar({ kg: abierto.kg, fecha }); }}>
            {abierto.alcanzado && <p className="nota">Lo alcanzaste el {fechaLarga(abierto.alcanzado)}. Ave.</p>}
            <label className="campo"><span>Quiero llegar el</span><input type="date" value={fecha} min={hoyLocal()} onChange={(e) => setFecha(e.target.value)} autoFocus /></label>
            {abierto.prevista && <p className="nota">A tu ritmo llegarías hacia el {fechaLarga(abierto.prevista)}.</p>}
            {error && <p className="aviso" role="alert">{error}</p>}
            <div className="formulario__pie">
              {abierto.meta && <button type="button" className="boton" onClick={() => enviar({ kg: abierto.kg, fecha: null })}>Quitar fecha</button>}
              <button type="submit" className="boton boton--primario" disabled={!fecha}>Guardar fecha</button>
            </div>
          </form>
        </Hoja>
      )}
    </div>
  );
}

// ── Composición: IMC, grasa y compañía, a partir del peso, el perfil y las medidas ──
const AYUDA = {
  imc: "Peso entre altura al cuadrado. Orientativo: no distingue músculo de grasa.",
  grasa: { medidas: "Por el método de la Marina de EE. UU., con tu cintura, cuello y cadera.", imc: "Estimada por tu IMC y edad. Apunta cintura y cuello (y cadera) para afinarla." },
  ffmi: "Índice de masa libre de grasa: cuánto músculo llevas para tu altura. 18-20 es lo normal; más de 22, muy trabajado.",
  cintura: "Cintura entre altura. Por debajo de 0,5 es lo saludable.",
};
function Composicion({ c }) {
  const [abierto, setAbierto] = useState(null);
  if (!c) return null;
  const tono = (cat) => (["normal", "saludable", "en forma", "atlética", "trabajada", "muy trabajada"].includes(cat) ? "es-bien" : ["sobrepeso", "riesgo aumentado", "media", "bajo peso", "baja"].includes(cat) ? "" : "es-aviso");
  const Dato = ({ id, eti, valor, unidad, sub, cat }) => (
    <div className="compo__dato">
      <button type="button" className="compo__eti" aria-expanded={abierto === id} onClick={() => setAbierto(abierto === id ? null : id)}>{eti} <span aria-hidden="true">ⓘ</span></button>
      <strong>{valor ?? "—"}{valor != null && unidad && <small> {unidad}</small>}</strong>
      {cat && <span className={`compo__cat ${tono(cat)}`}>{cat}</span>}
      {sub && <span className="compo__sub">{sub}</span>}
    </div>
  );
  const pos = c.imc ? Math.max(0, Math.min(1, (c.imc - 15) / 25)) : null;
  return (
    <section className="tarjeta compo" aria-labelledby="t-compo">
      <h2 id="t-compo" className="tarjeta__titulo">Composición</h2>
      {c.imc == null ? <p className="nota">Para calcularla falta tu {c.faltan.join(", ")}: ponlo en Ajustes (perfil) y apunta tu peso.</p> : (<>
        <div className="compo__imc">
          <span className="compo__escala" aria-hidden="true"><span style={{ left: `${pos * 100}%` }} /></span>
          <div className="compo__marcas" aria-hidden="true"><span>15</span><span>18,5</span><span>25</span><span>30</span><span>40</span></div>
        </div>
        <div className="compo__rejilla">
          <Dato id="imc" eti="IMC" valor={fmt(c.imc, 1)} cat={c.imc_categoria} sub={`Peso sano: ${fmt(c.peso_sano[0], 0)}-${fmt(c.peso_sano[1], 0)} kg`} />
          <Dato id="grasa" eti="Grasa corporal" valor={c.grasa != null ? fmt(c.grasa, 1) : null} unidad="%" cat={c.grasa_categoria} sub={c.grasa_metodo === "imc" ? "estimada" : c.grasa_metodo ? "por medidas" : null} />
          <Dato id="masa" eti="Masa magra" valor={c.masa_magra != null ? fmt(c.masa_magra, 1) : null} unidad="kg" sub={c.masa_grasa != null ? `${fmt(c.masa_grasa, 1)} kg de grasa` : null} />
          <Dato id="ffmi" eti="FFMI" valor={c.ffmi != null ? fmt(c.ffmi, 1) : null} cat={c.ffmi_categoria} sub="músculo para tu altura" />
          <Dato id="cintura" eti="Cintura / altura" valor={c.cintura_altura != null ? fmt(c.cintura_altura, 2) : null} cat={c.cintura_altura_categoria} sub={c.cintura_cadera != null ? `cintura/cadera ${fmt(c.cintura_cadera, 2)}${c.cintura_cadera_riesgo ? ", alta" : ""}` : c.cintura_altura == null ? "apunta tu cintura" : null} />
          <Dato id="gasto" eti="Gasto diario" valor={c.gasto != null ? c.gasto.toLocaleString("es-ES") : null} unidad="kcal" sub={c.basal ? `${c.basal.toLocaleString("es-ES")} en reposo · ${fmt(c.agua, 1)} L de agua` : null} />
        </div>
        {abierto && <p className="nota compo__ayuda">{abierto === "grasa" ? AYUDA.grasa[c.grasa_metodo] || "Necesita tu fecha de nacimiento o tus medidas." : abierto === "masa" ? "Lo que pesas sin la grasa: músculo, huesos, órganos y agua." : abierto === "gasto" ? "Lo que quemas al día según tu actividad (Mifflin-St Jeor), y el agua orientativa: 35 ml por kilo." : AYUDA[abierto]}</p>}
        <p className="nota compo__aviso">Son estimaciones orientativas, no un diagnóstico.</p>
      </>)}
    </section>
  );
}

// ── Metas ──
const TIPOS_META = {
  peso: { nombre: "Llegar a un peso", unidad: "kg" },
  gym_semana: { nombre: "Días de gimnasio esta semana", unidad: "días" },
  proteina: { nombre: "Proteína media (7 días)", unidad: "g" },
  habitos: { nombre: "Cumplir hábitos (7 días)", unidad: "%" },
  libre: { nombre: "Libre", unidad: "" },
};

function EditorMeta({ inicial, onGuardar, onCerrar }) {
  const [f, setF] = useState({ titulo: "", tipo: "peso", valor: "", fecha_limite: "", ...inicial, valor: inicial?.valor ?? "", fecha_limite: inicial?.fecha_limite ?? "" });
  const [error, setError] = useState("");
  const enviar = async (e) => { e.preventDefault(); try { await onGuardar({ ...f, valor: f.valor === "" ? null : Number(f.valor) }); } catch (err) { setError(err.message); } };
  return (
    <Hoja titulo={inicial?.id ? "Editar meta" : "Nueva meta"} onCerrar={onCerrar}>
      <form className="formulario" onSubmit={enviar}>
        <label className="campo"><span>Qué quieres lograr</span><input required maxLength={80} value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} placeholder="Bajar a 82 kg antes del verano" autoFocus /></label>
        <div className="fila-campos">
          <label className="campo"><span>Cómo se mide</span>
            <select value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })}>{Object.entries(TIPOS_META).map(([k, v]) => <option key={k} value={k}>{v.nombre}</option>)}</select>
          </label>
          {f.tipo !== "libre" && <label className="campo"><span>Objetivo ({TIPOS_META[f.tipo].unidad})</span><input type="number" inputMode="decimal" step="any" required value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} /></label>}
          <label className="campo"><span>Fecha límite (opcional)</span><input type="date" value={f.fecha_limite} onChange={(e) => setF({ ...f, fecha_limite: e.target.value })} /></label>
        </div>
        {f.tipo === "libre" && <p className="nota">Las metas libres las cierras tú cuando las cumplas.</p>}
        {error && <p className="aviso" role="alert">{error}</p>}
        <div className="formulario__pie"><button type="submit" className="boton boton--primario">Guardar meta</button></div>
      </form>
    </Hoja>
  );
}

function Metas({ metas, onCambio }) {
  const [editando, setEditando] = useState(null);
  const hoy = hoyLocal();
  const guardar = async (c) => { await api(editando.id ? `metas/${editando.id}` : "metas", { metodo: editando.id ? "PUT" : "POST", cuerpo: c }); setEditando(null); onCambio(); };
  const [error, setError] = useState("");
  const intentar = async (fn) => { try { setError(""); await fn(); onCambio(); } catch (e) { setError(e.message); } };
  const cerrar = (m) => intentar(() => api(`metas/${m.id}/cerrar`, { metodo: "POST", cuerpo: { reabrir: !!m.cerrada } }));
  const borrar = (m) => window.confirm(`¿Borrar la meta «${m.titulo}»?`) && intentar(() => api(`metas/${m.id}`, { metodo: "DELETE" }));
  return (
    <section className="tarjeta" aria-labelledby="t-metas">
      <div className="tarjeta__barra">
        <h2 id="t-metas" className="tarjeta__titulo">Metas</h2>
        <button type="button" className="boton boton--pequeno" onClick={() => setEditando({})}><IconoMas size={18} /> Meta</button>
      </div>
      {error && <p className="aviso" role="alert">{error}</p>}
      {!metas.length && <p className="nota">Ponte una meta con fecha: bajar a tu peso ideal, ir tres días al gimnasio, llegar a tu proteína. Cumplirla da 100 XP de Sabiduría.</p>}
      <ul className="metas">
        {metas.map((m) => {
          const dias = m.fecha_limite ? Math.round((Date.parse(m.fecha_limite) - Date.parse(hoy)) / 864e5) : null;
          return (
            <li key={m.id} className={`meta${m.cerrada ? " es-cerrada" : ""}`}>
              <button type="button" className={`sello${m.cerrada ? " es-hecho" : ""}`} onClick={() => cerrar(m)} aria-label={m.cerrada ? `Reabrir ${m.titulo}` : `Dar por cumplida ${m.titulo}`}>{m.cerrada && <IconoCheck size={16} />}</button>
              <button type="button" className="meta__texto" onClick={() => setEditando(m)}>
                <span className="meta__titulo">{m.titulo}</span>
                <span className="meta__sub">
                  {m.cerrada ? `Cumplida el ${fechaCorta(m.cerrada)}` : [m.progreso != null && `${Math.round(m.progreso * 100)} %`, dias != null && (dias >= 0 ? `quedan ${dias} días` : `venció hace ${-dias} días`)].filter(Boolean).join(", ")}
                </span>
                {!m.cerrada && m.progreso != null && <span className="barra"><span style={{ width: `${m.progreso * 100}%` }} /></span>}
              </button>
              <button type="button" className="redondo redondo--claro" onClick={() => borrar(m)} aria-label={`Borrar ${m.titulo}`}><IconoPapelera size={18} /></button>
            </li>
          );
        })}
      </ul>
      {editando && <EditorMeta inicial={editando.id ? editando : null} onGuardar={guardar} onCerrar={() => setEditando(null)} />}
    </section>
  );
}

// ── Coronas ──
function Coronas({ coronas }) {
  const hechas = coronas.filter((c) => c.hecho && !c.doble).length, total = coronas.filter((c) => !c.doble).length;
  return (
    <section className="tarjeta coronas-tarjeta" aria-labelledby="t-coronas">
      <div className="tarjeta__barra">
        <h2 id="t-coronas" className="tarjeta__titulo">Coronas</h2>
        <span className="nota">{hechas} de {total}</span>
      </div>
      <ul className="coronas">
        {coronas.map((c) => (
          <li key={c.id} className={`corona-logro${c.doble ? " corona-logro--doble" : ""}${c.hecho ? " es-hecha" : ""}${c.nueva ? " es-nueva" : ""}`}>
            <span className="corona-logro__icono" aria-hidden="true">{c.doble ? <><Laurel size={78} /><span className="corona-logro__interior"><Laurel size={40} /></span></> : <Laurel size={46} />}</span>
            <span className="corona-logro__nombre">{c.nombre}</span>
            <span className="corona-logro__que">{c.hecho && c.desde ? `Desde el ${fechaCorta(c.desde)}` : c.que}</span>
            {!c.hecho && c.progreso > 0 && <span className="barra"><span style={{ width: `${c.progreso * 100}%` }} /></span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

// ── Análisis ──
const MESES_CORTOS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

// Año natural: una fila por mes y una casilla por día (1 al 31), como un calendario de pared.
export function Mapa({ mapa }) {
  const meses = MESES_CORTOS.map(() => []);
  for (const d of mapa) meses[Number(d.fecha.slice(5, 7)) - 1].push(d);
  const nivel = (d) => (d.futuro || d.pct == null ? "vacio" : d.pct >= 1 ? 4 : d.pct >= 0.75 ? 3 : d.pct >= 0.4 ? 2 : d.pct > 0 ? 1 : 0);
  const anio = mapa[0]?.fecha.slice(0, 4);
  const hoy = mapa.find((d) => !d.futuro && mapa[mapa.indexOf(d) + 1]?.futuro)?.fecha;
  return (
    <div className="mapa-anio">
      <div className="mapa-anio__rejilla" role="img" aria-label={`Cumplimiento de hábitos día a día en ${anio}`}>
        {meses.map((dias, m) => (
          <div key={m} className="mapa-anio__mes">
            <span className="mapa-anio__nombre">{MESES_CORTOS[m]}</span>
            {dias.map((d) => <span key={d.fecha} className={`celda celda--${nivel(d)}${d.fecha === hoy ? " celda--hoy" : ""}`} title={d.pct == null ? d.fecha : `${d.fecha}: ${Math.round(d.pct * 100)} %`} />)}
          </div>
        ))}
      </div>
      <div className="mapa-calor__leyenda" aria-hidden="true"><span>{anio}</span><span className="mapa-anio__hueco" /><span>Menos</span>{[0, 1, 2, 3, 4].map((n) => <span key={n} className={`celda celda--${n}`} />)}<span>Todo</span></div>
    </div>
  );
}

function Analisis({ a }) {
  const on = useSecciones(); // las secciones apagadas en Ajustes no salen en el análisis
  const obj = a.comida.objetivos;
  const maxSem = Math.max(3, ...a.entreno.semanas.map((s) => s.gimnasio + s.casa));
  const maxMus = Math.max(1, ...a.entreno.musculos.map((m) => m.series));
  return (
    <div className="analisis">
      {on.rutinas && <section className="tarjeta" aria-labelledby="t-habitos-a">
        <h2 id="t-habitos-a" className="tarjeta__titulo">Constancia</h2>
        <Mapa mapa={a.mapa} />
        {a.habitos.length > 0 && (
          <>
            <h3 className="subtitulo">Hábitos en 30 días</h3>
            <ul className="barras-h">
              {a.habitos.map((h) => (
                <li key={h.id}><span className="barras-h__nombre">{h.nombre}</span><span className="barra"><span style={{ width: `${(h.pct || 0) * 100}%`, background: h.pct >= 0.8 ? "var(--patina)" : "var(--oro)" }} /></span><span className="barras-h__cifra">{Math.round((h.pct || 0) * 100)} %</span></li>
              ))}
            </ul>
          </>
        )}
      </section>}

      {on.comida && <section className="tarjeta" aria-labelledby="t-comida-a">
        <h2 id="t-comida-a" className="tarjeta__titulo">Alimentación</h2>
        {a.comida.semana ? (
          <>
            <p className="nota">Media de los {a.comida.semana.dias} días con registro de esta semana frente a tu objetivo.</p>
            <ul className="barras-h">
              {[{ id: "kcal", nombre: "Calorías", u: "kcal", color: "var(--hueso-2)" }, ...MACROS.map((m) => ({ ...m, u: "g" })), { id: "fibra", nombre: "Fibra", u: "g", color: "var(--hueso-3)" }].map((m) => {
                const pct = obj[m.id] ? a.comida.semana[m.id] / obj[m.id] : 0;
                return (
                  <li key={m.id}><span className="barras-h__nombre">{m.nombre}</span>
                    <span className="barra barra--objetivo"><span style={{ width: `${Math.min(100, pct * 100 / 1.3)}%`, background: m.color }} /><i style={{ left: `${100 / 1.3}%` }} /></span>
                    <span className="barras-h__cifra">{fmt(a.comida.semana[m.id])} / {fmt(obj[m.id])} {m.u}</span></li>
                );
              })}
            </ul>
            <div className="columnas" role="img" aria-label="Calorías de los últimos 14 días">
              {a.comida.dias.map((d) => {
                const pct = obj.kcal ? d.kcal / obj.kcal : 0;
                return <span key={d.fecha} className={`columnas__col${pct > 1.1 ? " es-aviso" : pct >= 0.9 ? " es-bien" : ""}`} style={{ height: `${Math.min(100, pct * 75)}%` }} title={`${d.fecha}: ${fmt(d.kcal)} kcal`} />;
              })}
              <i className="columnas__objetivo" style={{ bottom: "75%" }} />
            </div>
          </>
        ) : <p className="nota">Registra tu comida unos días y aquí verás cómo vas frente a tus objetivos.</p>}
      </section>}

      {on.entreno && <section className="tarjeta" aria-labelledby="t-entreno-a">
        <h2 id="t-entreno-a" className="tarjeta__titulo">Entreno</h2>
        <h3 className="subtitulo">Días por semana</h3>
        <div className="columnas columnas--semanas" role="img" aria-label="Días de entreno por semana">
          {a.entreno.semanas.map((s) => (
            <span key={s.lunes} className="columnas__pila" title={`Semana del ${fechaCorta(s.lunes)}: ${s.gimnasio} gimnasio, ${s.casa} casa`}>
              <span className="columnas__casa" style={{ height: `${(s.casa / maxSem) * 100}%` }} />
              <span className={`columnas__gym${s.gimnasio >= 2 ? " es-bien" : ""}`} style={{ height: `${(s.gimnasio / maxSem) * 100}%` }} />
            </span>
          ))}
          <i className="columnas__objetivo" style={{ bottom: `${(2 / maxSem) * 100}%` }} />
        </div>
        <p className="leyenda"><span className="leyenda__gym" /> Gimnasio <span className="leyenda__casa" /> Casa <span className="leyenda__linea" /> Mínimo de 2</p>
        <h3 className="subtitulo">Series por músculo en 30 días</h3>
        {a.entreno.musculos.length ? (
          <ul className="barras-h">
            {a.entreno.musculos.map((m) => (
              <li key={m.musculo}><span className="barras-h__nombre">{m.musculo}</span><span className="barra"><span style={{ width: `${(m.series / maxMus) * 100}%` }} /></span><span className="barras-h__cifra">{m.series}</span></li>
            ))}
          </ul>
        ) : <p className="nota">Cuando termines sesiones verás aquí qué músculos trabajas más y cuáles olvidas.</p>}
      </section>}
    </div>
  );
}

export default function Progreso() {
  const [p, setP] = usePestana("progreso", ["honores", "cuerpo", "analisis"]);
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const cargar = useCallback(() => api("progreso").then(setD).catch((e) => setError(e.message)), []);
  useEffect(() => { cargar(); }, [cargar]);
  return (
    <div className="progreso">
      <header className="cabecera-zona"><h1 className="titulo-zona">Progreso</h1></header>
      {error && <p className="aviso" role="alert">{error}</p>}
      {!d && !error && <p className="cargando">Cargando…</p>}
      {d && (
        <>
          <Pestanas etiqueta="Secciones de progreso" valor={p} onCambiar={setP}
            opciones={[["honores", "Honores"], ["cuerpo", "Cuerpo"], ["analisis", "Análisis"]]} />
          {p === "honores" && (
            <div className="progreso__rejilla">
              <div className="progreso__juego">
                <Columna juego={d.juego} />
                <Clipeo virtudes={d.juego.virtudes} />
              </div>
              <Coronas coronas={d.juego.coronas} />
            </div>
          )}
          {p === "cuerpo" && (
            <div className="progreso__rejilla">
              <Peso onCambio={cargar} />
              <Metas metas={d.metas} onCambio={cargar} />
              <FotosProgreso />
            </div>
          )}
          {p === "analisis" && (
            <div className="progreso__rejilla">
              <Semana />
              <Analisis a={d.analisis} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
