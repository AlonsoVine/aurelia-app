import { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { Hoja } from "./Editor.jsx";
import { IconoCheck, IconoMas } from "./Iconos.jsx";

export const urlImagen = (ruta) => (ruta ? `/api/img/${ruta.split("/").map(encodeURIComponent).join("/")}` : null);
const mayus = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const kg = (n) => `${Number(n).toLocaleString("es-ES")} kg`;

export function Miniatura({ ruta, nombre, grande = false }) {
  const [mal, setMal] = useState(false);
  if (!ruta || mal) return <span className={`mini mini--vacia${grande ? " mini--grande" : ""}`} aria-hidden="true">{nombre?.[0]}</span>;
  return <img className={`mini${grande ? " mini--grande" : ""}`} src={urlImagen(ruta)} alt="" loading="lazy" onError={() => setMal(true)} />;
}

// Las dos fotos del ejercicio alternan para enseñar el movimiento.
function Movimiento({ imagenes, nombre }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (imagenes.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((x) => (x + 1) % imagenes.length), 1100);
    return () => clearInterval(t);
  }, [imagenes.length]);
  if (!imagenes.length) return null;
  return (
    <div className="movimiento">
      {imagenes.map((r, k) => <img key={r} src={urlImagen(r)} alt={k === 0 ? `${nombre}, posición inicial` : `${nombre}, posición final`} className={k === i ? "es-visible" : ""} />)}
    </div>
  );
}

export function DetalleEjercicio({ id, onCerrar, onElegir }) {
  const [e, setE] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { api(`ejercicios/${encodeURIComponent(id)}`).then(setE).catch((x) => setError(x.message)); }, [id]);
  const favorito = async () => {
    await api(`ejercicios/${encodeURIComponent(id)}/favorito`, { metodo: "POST", cuerpo: { favorito: !e.favorito } });
    setE({ ...e, favorito: !e.favorito });
  };
  return (
    <Hoja titulo={e?.nombre || "Ejercicio"} onCerrar={onCerrar}>
      {error && <p className="aviso">{error}</p>}
      {e && (
        <div className="detalle">
          <Movimiento imagenes={e.imagenes} nombre={e.nombre} />
          <dl className="ficha-ejercicio">
            <div><dt>Músculo</dt><dd>{e.primarios.map(mayus).join(", ")}</dd></div>
            {e.secundarios.length > 0 && <div><dt>También trabaja</dt><dd>{e.secundarios.map(mayus).join(", ")}</dd></div>}
            <div><dt>Material</dt><dd>{mayus(e.material)}</dd></div>
            <div><dt>Nivel</dt><dd>{mayus(e.nivel || "—")}</dd></div>
          </dl>
          {e.records.peso > 0 && (
            <div className="records">
              <div><span className="records__cifra">{kg(e.records.peso)}</span><span>mejor peso</span></div>
              <div><span className="records__cifra">{kg(e.records.unoRM)}</span><span>1RM estimado</span></div>
              <div><span className="records__cifra">{e.records.reps}</span><span>máx. repeticiones</span></div>
            </div>
          )}
          {e.historial.filter((h) => h.mejor1rm > 0).length >= 2 && <Evolucion historial={e.historial} />}
          {e.instrucciones.length > 0 && (
            <section>
              <h3 className="subtitulo">Cómo se hace</h3>
              <ol className="instrucciones">{e.instrucciones.map((t, k) => <li key={k}>{t}</li>)}</ol>
            </section>
          )}
          {e.historial.length > 0 && (
            <section>
              <h3 className="subtitulo">Últimas veces</h3>
              <ul className="historial-ej">
                {e.historial.map((h) => (
                  <li key={h.sesion_id}>
                    <span>{new Date(`${h.fecha}T12:00`).toLocaleDateString("es-ES", { day: "numeric", month: "short" })}</span>
                    <span>{h.series.map((s) => `${s.peso ?? 0}×${s.reps ?? 0}`).join("  ")}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <footer className="formulario__pie">
            <button type="button" className="boton" onClick={favorito} aria-pressed={e.favorito}>{e.favorito ? "Quitar de favoritos" : "Añadir a favoritos"}</button>
            {onElegir && <button type="button" className="boton boton--primario" onClick={() => onElegir(e)}>Añadir</button>}
          </footer>
        </div>
      )}
    </Hoja>
  );
}

export default function Biblioteca({ onElegir, elegidos = [] }) {
  const [filtros, setFiltros] = useState(null);
  const [q, setQ] = useState("");
  const [musculo, setMusculo] = useState("");
  const [material, setMaterial] = useState("");
  const [lugar, setLugar] = useState("");
  const [favoritos, setFavoritos] = useState(false);
  const [res, setRes] = useState({ total: 0, lista: [] });
  const [viendo, setViendo] = useState(null);
  const pedido = useRef(0);

  useEffect(() => { api("ejercicios/filtros").then(setFiltros); }, []);
  const parametros = (desde) => new URLSearchParams({ q, musculo, material, lugar, desde, limite: 40, ...(favoritos ? { favoritos: 1 } : {}) });
  useEffect(() => {
    const n = ++pedido.current;
    const t = setTimeout(() => api(`ejercicios?${parametros(0)}`).then((r) => n === pedido.current && setRes(r)), q ? 180 : 0);
    return () => clearTimeout(t);
  }, [q, musculo, material, lugar, favoritos]); // eslint-disable-line react-hooks/exhaustive-deps
  const mas = async () => {
    const r = await api(`ejercicios?${parametros(res.lista.length)}`);
    setRes((x) => ({ total: r.total, lista: [...x.lista, ...r.lista] }));
  };

  return (
    <div className="biblioteca">
      <div className="buscador">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar: sentadilla, remo, glúteo…" aria-label="Buscar ejercicio" />
        <div className="filtros">
          <div className="segmentos" role="radiogroup" aria-label="Lugar">
            {[["", "Todo"], ["casa", "En casa"]].map(([v, t]) => (
              <label key={v} className={lugar === v ? "es-activo" : ""}><input type="radio" name="lugar-bib" checked={lugar === v} onChange={() => setLugar(v)} />{t}</label>
            ))}
          </div>
          <select value={musculo} onChange={(e) => setMusculo(e.target.value)} aria-label="Músculo">
            <option value="">Todos los músculos</option>
            {filtros?.musculos.map((m) => <option key={m} value={m}>{mayus(m)}</option>)}
          </select>
          <select value={material} onChange={(e) => setMaterial(e.target.value)} aria-label="Material">
            <option value="">Todo el material</option>
            {filtros?.materiales.map((m) => <option key={m} value={m}>{mayus(m)}</option>)}
          </select>
          <label className="casilla"><input type="checkbox" checked={favoritos} onChange={(e) => setFavoritos(e.target.checked)} /> Favoritos</label>
        </div>
        <p className="nota" role="status">{res.total} {res.total === 1 ? "ejercicio" : "ejercicios"}</p>
      </div>

      <ul className="rejilla-ejercicios">
        {res.lista.map((e) => {
          const ya = elegidos.includes(e.id);
          return (
            <li key={e.id} className="tarjeta-ej">
              <button type="button" className="tarjeta-ej__abrir" onClick={() => setViendo(e.id)}>
                <Miniatura ruta={e.imagen} nombre={e.nombre} />
                <span className="tarjeta-ej__texto">
                  <span className="tarjeta-ej__nombre">{e.favorito && <span className="estrella" aria-label="Favorito">★</span>}{e.nombre}</span>
                  <span className="tarjeta-ej__sub">{mayus(e.primarios.join(", "))}, {e.material}</span>
                </span>
              </button>
              {onElegir && (
                <button type="button" className={`redondo${ya ? " es-elegido" : ""}`} onClick={() => onElegir(e)} aria-label={ya ? `${e.nombre} añadido` : `Añadir ${e.nombre}`}>
                  {ya ? <IconoCheck size={18} /> : <IconoMas size={18} />}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {res.lista.length < res.total && <div className="centrado"><button type="button" className="boton" onClick={mas}>Ver más</button></div>}
      {res.total === 0 && <div className="vacio"><p>No hay ejercicios con esos filtros.</p></div>}
      {viendo && <DetalleEjercicio id={viendo} onCerrar={() => setViendo(null)} onElegir={onElegir ? (e) => { onElegir(e); setViendo(null); } : null} />}
    </div>
  );
}

// 1RM estimado de las últimas sesiones: la línea que dice si te haces más fuerte.
function Evolucion({ historial }) {
  const p = historial.filter((h) => h.mejor1rm > 0).slice().reverse();
  const W = 320, H = 110, m = 14;
  const vs = p.map((h) => h.mejor1rm), min = Math.min(...vs), max = Math.max(...vs), rango = max - min || 1;
  const x = (i) => m + (i * (W - 2 * m)) / (p.length - 1), y = (v) => H - m - ((v - min) / rango) * (H - 2 * m);
  const mejor = vs.indexOf(max);
  const dif = vs.at(-1) - vs[0];
  return (
    <section>
      <h3 className="subtitulo">Evolución</h3>
      <p className="nota">1RM estimado: {String(Math.round(vs[0] * 2) / 2).replace(".", ",")} → <strong>{String(Math.round(vs.at(-1) * 2) / 2).replace(".", ",")} kg</strong>
        {dif !== 0 && ` (${dif > 0 ? "+" : ""}${String(Math.round(dif * 2) / 2).replace(".", ",")} kg en ${p.length} sesiones)`}</p>
      <svg className="evolucion" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Evolución del 1RM estimado">
        <polyline points={p.map((h, i) => `${x(i)},${y(h.mejor1rm)}`).join(" ")} fill="none" stroke="var(--oro)" strokeWidth="2" strokeLinejoin="round" />
        {p.map((h, i) => <circle key={h.sesion_id} cx={x(i)} cy={y(h.mejor1rm)} r={i === mejor ? 5 : 3} fill={i === mejor ? "var(--oro-claro)" : "var(--porfido)"} stroke="var(--oro)" strokeWidth="1.5" />)}
        <text x={x(mejor)} y={Math.max(11, y(max) - 9)} textAnchor="middle" className="evolucion__record">récord</text>
      </svg>
    </section>
  );
}
