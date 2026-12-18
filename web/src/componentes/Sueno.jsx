import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { confirmarSalida, marcarSucio } from "../sinGuardar.js";
import { mover, NOMBRE_DIA } from "../fechas.js";
import Pestanas, { usePestana } from "./Pestanas.jsx";
import { IconoIzq, IconoDer, IconoLuna, IconoFuego, IconoEstrella, IconoPapelera } from "./Iconos.jsx";

export const CALIDADES = ["Pésima", "Mala", "Regular", "Buena", "Excelente"];
const aMin = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
export const duracion = (a, l) => (aMin(l) - aMin(a) + 1440) % 1440;
export const horas = (m) => (m == null ? "—" : `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, "0")}` : ""}`);
const fmt = (n, d = 1) => Number(n).toLocaleString("es-ES", { maximumFractionDigits: d });
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const corta = (f) => { const d = new Date(`${f}T12:00:00`); return `${d.getDate()} ${MESES[d.getMonth()]}`; };
// La noche que termina el día 18 es «la noche del 17 al 18».
function nombreNoche(fecha, hoy) {
  if (fecha === hoy) return "Anoche";
  if (fecha === mover(hoy, -1)) return "Antenoche";
  const antes = new Date(`${mover(fecha, -1)}T12:00:00`), d = new Date(`${fecha}T12:00:00`);
  return `Del ${NOMBRE_DIA[antes.getDay()]} ${antes.getDate()} al ${NOMBRE_DIA[d.getDay()]} ${d.getDate()}`;
}

// Esfera de 24 horas: la medianoche arriba, el arco va de acostarte a levantarte.
// Los dos puntos se arrastran (de 5 en 5 minutos); tocar el aro mueve el punto más cercano; con el teclado, flechas.
const PASO = 5;
const aHora = (m) => { const x = ((Math.round(m / PASO) * PASO) % 1440 + 1440) % 1440; return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`; };
const distancia = (a, b) => { const d = Math.abs(a - b) % 1440; return Math.min(d, 1440 - d); };

// Horas en números romanos. Los romanos no tenían cero: la medianoche es la XXIV.
const ROMANAS = ["XXIV", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX", "XXI", "XXII", "XXIII"];

// estilo «esfera»: aro con las cuatro horas mayores. «sol»: reloj de sol de 24 h, con sus líneas horarias, las horas pares
// grabadas y la noche como la sombra (umbra) que va de acostarte a levantarte.
export function Esfera({ acostarse, levantarse, objetivo, onCambiar, estilo = "esfera" }) {
  const sol = estilo === "sol";
  const svg = useRef(null);
  const [arrastrando, setArrastrando] = useState(null); // "acostarse" | "levantarse" | null
  const ok = acostarse && levantarse;
  const m = ok ? duracion(acostarse, levantarse) : null;
  const R = 78, C = 100;
  const punto = (min, r = R) => { const a = (min / 1440) * 2 * Math.PI - Math.PI / 2; return [C + r * Math.cos(a), C + r * Math.sin(a)]; };
  // Minutos del día que corresponden a un punto de la pantalla.
  const minutosEn = (e) => {
    const b = svg.current.getBoundingClientRect();
    const x = ((e.clientX - b.left) / b.width) * 200 - C, y = ((e.clientY - b.top) / b.height) * 200 - C;
    const a = Math.atan2(y, x) + Math.PI / 2;
    return (((a / (2 * Math.PI)) * 1440) % 1440 + 1440) % 1440;
  };
  const poner = (cual, min) => onCambiar?.({ [cual]: aHora(min) });
  const empezar = (cual) => (e) => {
    if (!onCambiar) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setArrastrando(cual);
  };
  const moverA = (cual) => (e) => { if (arrastrando === cual) poner(cual, minutosEn(e)); };
  const soltar = () => setArrastrando(null);
  // Tocar el aro: va el punto más cercano y se sigue arrastrando desde ahí.
  const tocarAro = (e) => {
    if (!onCambiar || !ok) return;
    const min = minutosEn(e);
    const cual = distancia(min, aMin(acostarse)) <= distancia(min, aMin(levantarse)) ? "acostarse" : "levantarse";
    poner(cual, min);
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setArrastrando(cual);
  };
  const teclas = (cual, hora) => (e) => {
    const d = { ArrowUp: PASO, ArrowRight: PASO, ArrowDown: -PASO, ArrowLeft: -PASO, PageUp: 60, PageDown: -60 }[e.key];
    if (!d) return;
    e.preventDefault();
    poner(cual, aMin(hora) + d);
  };

  let arco = null;
  if (ok && m > 0) {
    const [x1, y1] = punto(aMin(acostarse)), [x2, y2] = punto(aMin(levantarse));
    arco = `M ${x1} ${y1} A ${R} ${R} 0 ${m > 720 ? 1 : 0} 1 ${x2} ${y2}`;
  }
  const llega = m != null && m >= objetivo;
  const tiradores = ok ? [["acostarse", acostarse, "Hora de acostarte"], ["levantarse", levantarse, "Hora de levantarte"]] : [];
  return (
    <svg ref={svg} className={`esfera${sol ? " esfera--sol" : ""}${onCambiar ? " es-movible" : ""}${arrastrando ? " es-arrastrando" : ""}`} viewBox="0 0 200 200"
      role="group" aria-label={ok ? `Dormiste ${horas(m)} de ${horas(objetivo)} de objetivo` : "Sin horas aún"}>
      {sol ? (
        <>
          <circle cx={C} cy={C} r="98" className="esfera__cara" />
          <circle cx={C} cy={C} r="83" className="esfera__filete" />
          {ok && m > 0 && (() => {
            const [x1, y1] = punto(aMin(acostarse)), [x2, y2] = punto(aMin(levantarse));
            return <path d={`M ${C} ${C} L ${x1} ${y1} A ${R} ${R} 0 ${m > 720 ? 1 : 0} 1 ${x2} ${y2} Z`} className="esfera__umbra" />;
          })()}
          {Array.from({ length: 24 }, (_, h) => {
            const [x1, y1] = punto(h * 60, 44), [x2, y2] = punto(h * 60, h % 6 ? 70 : 74);
            return <line key={h} x1={x1} y1={y1} x2={x2} y2={y2} className={`esfera__linea${h % 6 ? "" : " es-mayor"}`} />;
          })}
          {ROMANAS.map((t, h) => {
            if (h % 2) return null;
            const [x, y] = punto(h * 60, 90.5);
            return <text key={t} x={x} y={y} className={`esfera__romana${h % 6 ? "" : " es-mayor"}`} textAnchor="middle" dominantBaseline="central">{t}</text>;
          })}
          <circle cx={C} cy={C} r="40" className="esfera__centro" />
          <g className="esfera__sol" aria-hidden="true">
            <circle cx={C} cy={C - 25} r="3.2" />
            {Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * 2 * Math.PI; return <line key={i} x1={C + 5 * Math.cos(a)} y1={C - 25 + 5 * Math.sin(a)} x2={C + 7.5 * Math.cos(a)} y2={C - 25 + 7.5 * Math.sin(a)} />; })}
          </g>
        </>
      ) : (
        <>
          <circle cx={C} cy={C} r={R} className="esfera__pista" />
          {Array.from({ length: 24 }, (_, h) => {
            const [x1, y1] = punto(h * 60, h % 6 ? 90 : 87), [x2, y2] = punto(h * 60, 95);
            return <line key={h} x1={x1} y1={y1} x2={x2} y2={y2} className={`esfera__marca${h % 6 ? "" : " es-mayor"}`} />;
          })}
          {[0, 6, 12, 18].map((h) => {
            const [x, y] = punto(h * 60, 60);
            return <text key={h} x={x} y={y} className="esfera__hora" textAnchor="middle" dominantBaseline="central">{ROMANAS[h]}</text>;
          })}
        </>
      )}
      {arco && <path d={arco} className={`esfera__arco${llega ? " es-bien" : ""}`} />}
      {onCambiar && ok && <circle cx={C} cy={C} r={R} className="esfera__aro" onPointerDown={tocarAro} onPointerMove={(e) => arrastrando && poner(arrastrando, minutosEn(e))} onPointerUp={soltar} onPointerCancel={soltar} />}
      {tiradores.map(([cual, hora, nombre]) => {
        const [x, y] = punto(aMin(hora));
        return (
          <g key={cual} className={`esfera__tirador esfera__tirador--${cual}${arrastrando === cual ? " es-activo" : ""}`}
            tabIndex={onCambiar ? 0 : undefined} role={onCambiar ? "slider" : undefined} aria-label={nombre} aria-valuetext={hora}
            aria-valuemin={0} aria-valuemax={1435} aria-valuenow={aMin(hora)}
            onPointerDown={empezar(cual)} onPointerMove={moverA(cual)} onPointerUp={soltar} onPointerCancel={soltar} onKeyDown={teclas(cual, hora)}>
            <circle cx={x} cy={y} r="18" className="esfera__toque" />
            <circle cx={x} cy={y} r={(arrastrando === cual ? 9 : 7) - (sol ? 1.5 : 0)} className="esfera__punto" />
          </g>
        );
      })}
      <text x={C} y={sol ? C + 3 : C - 6} textAnchor="middle" className="esfera__cifra">{arrastrando ? (arrastrando === "acostarse" ? acostarse : levantarse) : ok ? horas(m) : "—"}</text>
      <text x={C} y={sol ? C + 20 : C + 18} textAnchor="middle" className="esfera__sub">{arrastrando ? (arrastrando === "acostarse" ? "te acuestas" : "te levantas") : `de ${horas(objetivo)}`}</text>
    </svg>
  );
}

function Noche({ d, onGuardado }) {
  const hoy = d.fecha;
  const [fecha, setFecha] = useState(hoy);
  const existente = d.noches.find((n) => n.fecha === fecha) || null;
  const base = existente || { acostarse: d.ultima?.acostarse || "23:30", levantarse: d.ultima?.levantarse || "07:30", calidad: null, nota: "" };
  const [f, setF] = useState(base);
  const [msg, setMsg] = useState("");
  const [guardando, setGuardando] = useState(false);
  const form = useRef(null);
  // Cambiar de noche con cambios sin guardar pregunta antes.
  const irA = async (x) => { if (x === fecha || (await confirmarSalida(form.current))) setFecha(x); };
  // Al cambiar de noche (o al llegar datos nuevos), el formulario muestra lo apuntado esa noche.
  useEffect(() => { setF(base); setMsg(""); }, [fecha, existente?.fecha, existente?.minutos, existente?.calidad, existente?.nota]); // eslint-disable-line react-hooks/exhaustive-deps

  const guardar = async (e) => {
    e.preventDefault();
    setGuardando(true); setMsg("");
    try {
      await api(`sueno/${fecha}`, { metodo: "PUT", cuerpo: { acostarse: f.acostarse, levantarse: f.levantarse, calidad: f.calidad, nota: f.nota } });
      setMsg("Guardada."); onGuardado();
    } catch (er) { setMsg(er.message); }
    setGuardando(false);
  };
  const borrar = async () => {
    if (!window.confirm(`¿Borrar lo apuntado de ${nombreNoche(fecha, hoy).toLowerCase()}?`)) return;
    try { await api(`sueno/${fecha}`, { metodo: "DELETE", cuerpo: {} }); onGuardado(); } catch (er) { setMsg(er.message); }
  };
  const m = f.acostarse && f.levantarse ? duracion(f.acostarse, f.levantarse) : null;

  return (
    <div className="sueno__noche">
      <section className="tarjeta noche" aria-labelledby="t-noche">
        <div className="noche__cabecera">
          <button type="button" className="redondo redondo--claro" onClick={() => irA(mover(fecha, -1))} aria-label="Noche anterior"><IconoIzq /></button>
          <div>
            <h2 id="t-noche" className="tarjeta__titulo">{nombreNoche(fecha, hoy)}</h2>
            <p className="noche__estado">{existente ? `Apuntada: ${horas(existente.minutos)}` : "Sin apuntar"}</p>
          </div>
          <button type="button" className="redondo redondo--claro" onClick={() => irA(mover(fecha, 1))} disabled={fecha >= hoy} aria-label="Noche siguiente"><IconoDer /></button>
        </div>
        <form ref={form} className="noche__cuerpo" data-guardar onSubmit={guardar}>
          <div className="noche__esfera">
            <Esfera acostarse={f.acostarse} levantarse={f.levantarse} objetivo={d.objetivo} estilo={d.reloj} onCambiar={(c) => { marcarSucio(form.current); setF((x) => ({ ...x, ...c })); }} />
            <p className="nota">Arrastra los puntos del reloj o escribe las horas.</p>
            <div className="reloj-cambio" data-sin-aviso role="radiogroup" aria-label="Reloj">
              {[["esfera", "Esfera"], ["sol", "Reloj de sol"]].map(([v, t]) => (
                <button key={v} type="button" role="radio" aria-checked={d.reloj === v} className={`reloj-cambio__op${d.reloj === v ? " es-activo" : ""}`}
                  onClick={() => d.reloj !== v && api("sueno/ajustes", { metodo: "PUT", cuerpo: { reloj: v } }).then(onGuardado).catch(() => {})}>{t}</button>
              ))}
            </div>
          </div>
          <div className="noche__campos">
            <div className="fila-campos fila-campos--estrecha">
              <label className="campo"><span>Me acosté</span>
                <input type="time" required value={f.acostarse} onChange={(e) => setF({ ...f, acostarse: e.target.value })} /></label>
              <label className="campo"><span>Me levanté</span>
                <input type="time" required value={f.levantarse} onChange={(e) => setF({ ...f, levantarse: e.target.value })} /></label>
            </div>
            <fieldset className="campo">
              <legend>¿Qué tal dormiste?</legend>
              <div className="chips calidad">
                {CALIDADES.map((c, i) => (
                  <button key={c} type="button" className={`chip${f.calidad === i + 1 ? " es-activo" : ""}`} aria-pressed={f.calidad === i + 1}
                    onClick={() => setF({ ...f, calidad: f.calidad === i + 1 ? null : i + 1 })}>{c}</button>
                ))}
              </div>
            </fieldset>
            <label className="campo"><span>Nota <small>(opcional)</small></span>
              <input type="text" maxLength={200} value={f.nota || ""} placeholder="Café tarde, me desvelé, siesta…" onChange={(e) => setF({ ...f, nota: e.target.value })} /></label>
            {m != null && m < 15 && <p className="nota">Revisa las horas: así no sale una noche.</p>}
            <div className="botones">
              <button type="submit" className="boton boton--primario" disabled={guardando}>{existente ? "Guardar cambios" : "Guardar la noche"}</button>
              {existente && <button type="button" className="boton boton--peligro" onClick={borrar}><IconoPapelera size={18} /> Borrar</button>}
            </div>
            {msg && <p className="nota" role="status">{msg}</p>}
          </div>
        </form>
      </section>

      <section className="tarjeta" aria-labelledby="t-ultimas">
        <h2 id="t-ultimas" className="tarjeta__titulo">Últimas noches</h2>
        {d.noches.length ? (
          <ul className="noches">
            {[...d.noches].reverse().slice(0, 7).map((n) => (
              <li key={n.fecha}>
                <button type="button" className={`noches__fila${n.fecha === fecha ? " es-actual" : ""}`} onClick={async () => { await irA(n.fecha); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                  <span className="noches__dia">{corta(n.fecha)}</span>
                  <span className="noches__horas">{n.acostarse} → {n.levantarse}{n.nota && <small>{n.nota}</small>}</span>
                  <span className={`noches__dur${n.minutos >= d.objetivo ? " es-bien" : ""}`}>{horas(n.minutos)}</span>
                  <span className="noches__calidad">{n.calidad ? CALIDADES[n.calidad - 1] : ""}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="nota">Cuando apuntes tus noches, aquí verás las de la última semana.</p>}
      </section>
    </div>
  );
}

function Trayectoria({ d, onCambio }) {
  const [msg, setMsg] = useState("");
  const hoy = d.fecha;
  const dias = Array.from({ length: 30 }, (_, i) => mover(hoy, i - 29));
  const porFecha = new Map(d.noches.map((n) => [n.fecha, n]));
  const tope = Math.max(d.objetivo * 1.35, ...d.noches.map((n) => n.minutos));
  const m7 = d.media7, m30 = d.media30;
  const reparto = CALIDADES.map((c, i) => ({ c, n: d.noches.filter((x) => x.calidad === i + 1).length }));
  const maxRep = Math.max(1, ...reparto.map((r) => r.n));
  const cambiarObjetivo = async (objetivo) => {
    try { await api("sueno/ajustes", { metodo: "PUT", cuerpo: { objetivo } }); onCambio(); setMsg(""); } catch (e) { setMsg(e.message); }
  };
  return (
    <div className="trayectoria sueno__trayectoria">
      <div className="cifras-grandes">
        <div><IconoLuna size={22} /><strong>{horas(m7?.minutos)}</strong><span>de media en 7 días</span></div>
        <div><IconoEstrella size={22} /><strong>{m7?.calidad != null ? fmt(m7.calidad) : "—"}</strong><span>calidad de 5</span></div>
        <div><IconoFuego size={22} /><strong>{d.racha}</strong><span>{d.racha === 1 ? "noche" : "noches"} con {horas(d.objetivo)} o más</span></div>
      </div>

      <section className="tarjeta" aria-labelledby="t-duracion">
        <h2 id="t-duracion" className="tarjeta__titulo">Duración en 30 días</h2>
        <div className="columnas columnas--mes" role="img" aria-label="Horas dormidas en las últimas 30 noches">
          {dias.map((f) => {
            const n = porFecha.get(f);
            return <span key={f} className={`columnas__col${!n ? " es-vacio" : n.minutos >= d.objetivo ? " es-bien" : ""}`}
              style={{ height: n ? `${(n.minutos / tope) * 100}%` : "4%" }} title={n ? `${corta(f)}: ${horas(n.minutos)}` : `${corta(f)}: sin apuntar`} />;
          })}
          <i className="columnas__objetivo" style={{ bottom: `${(d.objetivo / tope) * 100}%` }} />
        </div>
        <p className="leyenda"><span className="leyenda__gym" /> Llegas al objetivo <span className="leyenda__oro" /> Por debajo <span className="leyenda__vacio" /> Sin apuntar <span className="leyenda__linea" /> {horas(d.objetivo)}</p>
        <label className="campo campo--linea"><span>Tu objetivo por noche</span>
          <select value={d.objetivo} onChange={(e) => cambiarObjetivo(Number(e.target.value))}>
            {Array.from({ length: 13 }, (_, i) => 360 + i * 30).map((v) => <option key={v} value={v}>{horas(v)}</option>)}
          </select>
        </label>
        {msg && <p className="aviso" role="alert">{msg}</p>}
      </section>

      <section className="tarjeta" aria-labelledby="t-horario">
        <h2 id="t-horario" className="tarjeta__titulo">Horario</h2>
        {m30 ? (
          <table className="horario">
            <thead><tr><th /><th scope="col">7 días</th><th scope="col">30 días</th></tr></thead>
            <tbody>
              <tr><th scope="row">Te acuestas</th><td>{m7?.acostarse ?? "—"}</td><td>{m30.acostarse}</td></tr>
              <tr><th scope="row">Te levantas</th><td>{m7?.levantarse ?? "—"}</td><td>{m30.levantarse}</td></tr>
              <tr><th scope="row">Duermes</th><td>{horas(m7?.minutos)}</td><td>{horas(m30.minutos)}</td></tr>
              <tr><th scope="row">Regularidad</th><td>{m7 ? `± ${m7.variacion} min` : "—"}</td><td>± {m30.variacion} min</td></tr>
            </tbody>
          </table>
        ) : <p className="nota">Apunta unas cuantas noches y verás a qué hora te acuestas y te levantas de media.</p>}
        {m30 && <p className="nota">La regularidad es cuánto se mueve tu hora de acostarte: cuanto menos, mejor descansas.</p>}
      </section>

      <section className="tarjeta" aria-labelledby="t-calidad">
        <h2 id="t-calidad" className="tarjeta__titulo">Calidad en 30 días</h2>
        {reparto.some((r) => r.n) ? (
          <ul className="barras-h">
            {[...reparto].reverse().map((r) => (
              <li key={r.c}><span className="barras-h__nombre">{r.c}</span>
                <span className="barra"><span style={{ width: `${(r.n / maxRep) * 100}%` }} /></span>
                <span className="barras-h__cifra">{r.n}</span></li>
            ))}
          </ul>
        ) : <p className="nota">Marca qué tal dormiste al apuntar cada noche.</p>}
      </section>
    </div>
  );
}

export default function Sueno() {
  const [p, setP] = usePestana("sueno", ["noche", "trayectoria"]);
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const cargar = useCallback(() => api("sueno?dias=30").then((x) => { setD(x); setError(""); }).catch((e) => setError(e.message)), []);
  useEffect(() => { cargar(); }, [cargar]);
  return (
    <div className="sueno">
      <header className="cabecera-zona"><h1 className="titulo-zona">Sueño</h1></header>
      <Pestanas etiqueta="Secciones de sueño" valor={p} onCambiar={setP} opciones={[["noche", "Mis noches"], ["trayectoria", "Trayectoria"]]} />
      {error && <p className="aviso" role="alert">{error}</p>}
      {!d && !error && <p className="cargando">Cargando…</p>}
      {d && (p === "noche" ? <Noche d={d} onGuardado={cargar} /> : <Trayectoria d={d} onCambio={cargar} />)}
    </div>
  );
}

// En Hoy: la noche de anoche de un vistazo o, si falta, el hueco para apuntarla.
export function SuenoHoy({ onIr }) {
  const [d, setD] = useState(undefined);
  useEffect(() => { api("sueno?dias=7").then(setD).catch(() => setD(null)); }, []);
  if (!d) return null;
  const ir = () => { localStorage.setItem("pestana-sueno", "noche"); onIr("sueno"); };
  const n = d.hoy;
  return (
    <section className="sueno-hoy" aria-labelledby="t-sueno-hoy">
      <h2 id="t-sueno-hoy" className="momento__titulo">Sueño</h2>
      {n ? (
        <button type="button" className="sueno-hoy__tarjeta" onClick={ir}>
          <IconoLuna size={20} />
          <span className="sueno-hoy__texto">
            <span className="sueno-hoy__cifra">{horas(n.minutos)}<small> de {horas(d.objetivo)}</small></span>
            <span className="sueno-hoy__sub">{n.acostarse} → {n.levantarse}{n.calidad ? ` · ${CALIDADES[n.calidad - 1].toLowerCase()}` : ""}</span>
          </span>
        </button>
      ) : (
        <button type="button" className="sueno-hoy__tarjeta sueno-hoy__tarjeta--toca" onClick={ir}>
          <IconoLuna size={20} />
          <span className="sueno-hoy__texto">
            <span className="sueno-hoy__toca">Te toca</span>
            <span className="sueno-hoy__sub">Apunta cómo dormiste anoche</span>
          </span>
        </button>
      )}
    </section>
  );
}
