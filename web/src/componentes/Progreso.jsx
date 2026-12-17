import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { hoyLocal, romano } from "../fechas.js";
import { Hoja } from "./Editor.jsx";
import { MACROS, prepararFoto } from "./Comida.jsx";
import { IconoMas, IconoPapelera, IconoCheck, IconoCamara } from "./Iconos.jsx";
import { Laurel } from "./Corona.jsx";
import Pestanas, { usePestana } from "./Pestanas.jsx";

const fmt = (n, d = 0) => (n == null ? "—" : Number(n).toLocaleString("es-ES", { maximumFractionDigits: d, minimumFractionDigits: d }));
const fechaCorta = (f) => new Date(`${f}T12:00`).toLocaleDateString("es-ES", { day: "numeric", month: "short" });

// ── Rango ──
function Rango({ juego }) {
  const r = juego.rango;
  return (
    <section className="rango" aria-label="Tu rango">
      <div className="rango__insignia" aria-hidden="true">
        <Laurel size={72} />
        <span>{romano(r.indice + 1)}</span>
      </div>
      <div className="rango__texto">
        <p className="rango__eti">Rango</p>
        <h2 className="rango__nombre">{r.nombre}</h2>
        <span className="barra barra--gruesa"><span style={{ width: `${Math.round(r.progreso * 100)}%` }} /></span>
        <p className="nota">{fmt(juego.xp)} XP{r.siguiente ? `, te faltan ${fmt(r.siguiente.xp - juego.xp)} para ${r.siguiente.nombre}` : ", la cumbre del imperio"}</p>
      </div>
    </section>
  );
}

function Virtudes({ virtudes }) {
  return (
    <ul className="virtudes" aria-label="Virtudes">
      {virtudes.map((v) => (
        <li key={v.id} className={`virtud virtud--${v.id}`}>
          <span className="virtud__nivel">{v.nivel ? romano(v.nivel) : "0"}</span>
          <span className="virtud__nombre">{v.nombre}</span>
          <span className="virtud__que">{v.que}</span>
          <span className="virtud__xp">{fmt(v.xp)} XP</span>
        </li>
      ))}
    </ul>
  );
}

// ── Peso ──
function Grafica({ pesos, ideal }) {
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
  useEffect(() => { api("informe-semanal").then(setI).catch(() => {}); }, []);
  if (!i) return null;
  const corta = (f) => new Date(`${f}T12:00`).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
  const datos = [
    ["Hábitos", i.habitos.porcentaje == null ? "—" : `${i.habitos.porcentaje} %`, `${i.habitos.dias_completos} ${i.habitos.dias_completos === 1 ? "día completo" : "días completos"}`],
    ["Peso", i.peso ? `${fmt(i.peso.actual, 1)} kg` : "—", i.peso?.cambio != null ? `${i.peso.cambio > 0 ? "+" : ""}${fmt(i.peso.cambio, 1)} en la semana` : "sin pesadas"],
    ["Entreno", `${i.entreno.sesiones}`, i.entreno.sesiones ? `${fmt(i.entreno.minutos)} min · ${fmt(i.entreno.volumen)} kg` : "sesiones"],
    ["Proteína", i.comida.proteinas == null ? "—" : `${fmt(i.comida.proteinas)} g`, i.comida.dias ? `media · objetivo ${fmt(i.comida.objetivo_proteinas)} g` : "sin apuntar"],
  ];
  return (
    <section className="tarjeta" aria-labelledby="t-semana">
      <div className="tarjeta__barra">
        <h2 id="t-semana" className="tarjeta__titulo">Tu semana</h2>
        <span className="nota">{corta(i.desde)} – {corta(i.hasta)}</span>
      </div>
      <dl className="informe-semana">
        {datos.map(([e, v, sub]) => <div key={e}><dt>{e}</dt><dd>{v}<small>{sub}</small></dd></div>)}
      </dl>
      {i.entreno.records.length > 0 && <p className="informe-semana__records">Récords: {i.entreno.records.map((r) => `${r.nombre} (${fmt(r.peso, 1)} kg)`).join(", ")}.</p>}
      {i.habitos.flojos.length > 0 && <p className="nota">A reforzar: {i.habitos.flojos.map((x) => `${x.nombre} (${x.hecho} de ${x.toca})`).join(" y ")}.</p>}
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
          {partes.map((p) => <label key={p} className="campo"><span>{p[0].toUpperCase() + p.slice(1)}</span><input type="number" inputMode="decimal" step="0.1" min="10" max="250" value={f[p] || ""} onChange={(e) => setF({ ...f, [p]: e.target.value })} /></label>)}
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
  const [parte, setParte] = useState(null);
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
  const ultMedidas = {};
  for (const m of d.medidas) ultMedidas[m.parte] = m;
  const primMedidas = {};
  for (const m of [...d.medidas].reverse()) primMedidas[m.parte] = m;

  return (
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
      {!d.ideal && <p className="nota">Pon tu peso de partida y tu peso ideal en Ajustes para ver el camino.</p>}
      <Grafica pesos={d.pesos} ideal={d.ideal} />
      <div className="medidas">
        <div className="tarjeta__barra">
          <h3 className="subtitulo">Medidas</h3>
          <button type="button" className="enlace" onClick={() => setMedidas(true)}>Apuntar medidas</button>
        </div>
        {Object.keys(ultMedidas).length ? (
          <ul className="medidas__lista">
            {d.partes.filter((p) => ultMedidas[p]).map((p) => {
              const dif = ultMedidas[p].cm - primMedidas[p].cm;
              const elegida = (parte || d.partes.find((x) => ultMedidas[x])) === p;
              return <li key={p}><button type="button" className={`medida${elegida ? " es-activo" : ""}`} aria-pressed={elegida} onClick={() => setParte(p)}>
                <span>{p}</span><strong>{fmt(ultMedidas[p].cm, 1)} cm</strong>{dif !== 0 && <small className={dif < 0 ? "es-bien" : ""}>{dif > 0 ? "+" : ""}{fmt(dif, 1)}</small>}</button></li>;
            })}
          </ul>
        ) : <p className="nota">La cintura dice más que la báscula. Mídela una vez al mes.</p>}
        {(() => {
          const p = parte || d.partes.find((x) => ultMedidas[x]);
          const serie = d.medidas.filter((m) => m.parte === p);
          return serie.length >= 2 ? <Linea puntos={serie.map((m) => ({ fecha: m.fecha, v: m.cm }))} unidad="cm" etiqueta={`Evolución de ${p}`} /> : null;
        })()}
      </div>
      {medidas && <Medidas partes={d.partes} onGuardado={setD} onCerrar={() => setMedidas(false)} />}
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
  const hechas = coronas.filter((c) => c.hecho).length;
  return (
    <section className="tarjeta coronas-tarjeta" aria-labelledby="t-coronas">
      <div className="tarjeta__barra">
        <h2 id="t-coronas" className="tarjeta__titulo">Coronas</h2>
        <span className="nota">{hechas} de {coronas.length}</span>
      </div>
      <ul className="coronas">
        {coronas.map((c) => (
          <li key={c.id} className={`corona-logro${c.hecho ? " es-hecha" : ""}${c.nueva ? " es-nueva" : ""}`}>
            <span className="corona-logro__icono" aria-hidden="true"><Laurel size={46} /></span>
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
  const obj = a.comida.objetivos;
  const maxSem = Math.max(3, ...a.entreno.semanas.map((s) => s.gimnasio + s.casa));
  const maxMus = Math.max(1, ...a.entreno.musculos.map((m) => m.series));
  return (
    <div className="analisis">
      <section className="tarjeta" aria-labelledby="t-habitos-a">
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
      </section>

      <section className="tarjeta" aria-labelledby="t-comida-a">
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
      </section>

      <section className="tarjeta" aria-labelledby="t-entreno-a">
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
      </section>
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
                <Rango juego={d.juego} />
                <Virtudes virtudes={d.juego.virtudes} />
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
