import { useEffect, useRef, useState } from "react";
import { api } from "../api.js";

const ACTIVIDADES = {
  sedentario: "Sedentario (oficina, poco movimiento)",
  ligero: "Ligero (1-3 días de ejercicio)",
  moderado: "Moderado (3-5 días)",
  alto: "Alto (6-7 días)",
  muy_alto: "Muy alto (trabajo físico y entreno)",
};
const RITMOS = [
  { v: 0, nombre: "Mantener" }, { v: 0.25, nombre: "−0,25 kg/sem" }, { v: 0.5, nombre: "−0,5 kg/sem" }, { v: 0.75, nombre: "−0,75 kg/sem" }, { v: 1, nombre: "−1 kg/sem" },
];
const OBJ = [
  ["kcal", "Calorías", "kcal"], ["proteinas", "Proteína", "g"], ["hidratos", "Hidratos", "g"], ["grasas", "Grasa", "g"],
  ["fibra", "Fibra mínima", "g"], ["azucares", "Azúcar máximo", "g"], ["sal", "Sal máxima", "g"],
];
const fmt = (n) => (Number(n) || 0).toLocaleString("es-ES");

export function Perfil() {
  const [d, setD] = useState(null);
  const [p, setP] = useState(null);
  const [o, setO] = useState(null);
  const [estado, setEstado] = useState("");
  useEffect(() => {
    api("perfil").then((x) => {
      setD(x);
      setP(Object.fromEntries(Object.entries(x.perfil).map(([k, v]) => [k, v ?? ""])));
      const base = x.objetivos.modo === "manual" ? x.objetivos : x.objetivos.calculados || x.objetivos;
      setO({ modo: x.objetivos.modo, ...Object.fromEntries(OBJ.map(([k]) => [k, base[k] ?? ""])) });
    }).catch((e) => setEstado(e.message));
  }, []);
  if (!p) return estado ? <p className="aviso" role="alert">{estado}</p> : null;
  const pon = (k) => (e) => { setP({ ...p, [k]: e.target.value }); setEstado(""); };
  const ponO = (k) => (e) => { setO({ ...o, [k]: e.target.value }); setEstado(""); };
  const num = (v) => (v === "" ? null : Number(v));

  const guardar = async (e) => {
    e.preventDefault();
    try {
      const x = await api("perfil", { metodo: "PUT", cuerpo: {
        perfil: { ...p, altura: num(p.altura), peso_inicial: num(p.peso_inicial), peso_ideal: num(p.peso_ideal), ritmo: Number(p.ritmo), proteina_kg: num(p.proteina_kg), grasa_kg: num(p.grasa_kg), nacimiento: p.nacimiento || null },
        objetivos: o.modo === "manual" ? { modo: "manual", ...Object.fromEntries(OBJ.map(([k]) => [k, num(o[k])])) } : { modo: "auto" },
      } });
      setD(x);
      if (x.objetivos.modo === "auto" && x.objetivos.calculados) setO({ modo: "auto", ...Object.fromEntries(OBJ.map(([k]) => [k, x.objetivos.calculados[k]])) });
      setEstado("Guardado");
    } catch (err) { setEstado(err.message); }
  };
  const c = d.objetivos.calculados;

  return (
    <section className="tarjeta" id="perfil" aria-labelledby="t-perfil">
      <h2 id="t-perfil" className="tarjeta__titulo">Tu cuerpo y tus objetivos</h2>
      <form className="formulario" onSubmit={guardar}>
        <div className="fila-campos">
          <label className="campo"><span>Sexo</span>
            <select value={p.sexo} onChange={pon("sexo")}><option value="hombre">Hombre</option><option value="mujer">Mujer</option></select>
          </label>
          <label className="campo"><span>Nacimiento</span><input type="date" value={p.nacimiento} onChange={pon("nacimiento")} /></label>
          <label className="campo"><span>Altura (cm)</span><input type="number" inputMode="decimal" min="100" max="250" value={p.altura} onChange={pon("altura")} /></label>
        </div>
        <div className="fila-campos">
          <label className="campo"><span>Peso de partida (kg)</span><input type="number" inputMode="decimal" step="0.1" min="30" max="300" value={p.peso_inicial} onChange={pon("peso_inicial")} /></label>
          <label className="campo"><span>Peso ideal (kg)</span><input type="number" inputMode="decimal" step="0.1" min="30" max="300" value={p.peso_ideal} onChange={pon("peso_ideal")} /></label>
        </div>
        <label className="campo"><span>Actividad</span>
          <select value={p.actividad} onChange={pon("actividad")}>{Object.entries(ACTIVIDADES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </label>
        <fieldset className="campo"><legend>Ritmo</legend>
          <div className="chips">
            {RITMOS.map((r) => <button key={r.v} type="button" className={`chip${Number(p.ritmo) === r.v ? " es-activo" : ""}`} aria-pressed={Number(p.ritmo) === r.v} onClick={() => setP({ ...p, ritmo: r.v })}>{r.nombre}</button>)}
          </div>
        </fieldset>
        <div className="fila-campos">
          <label className="campo"><span>Proteína (g por kg)</span><input type="number" inputMode="decimal" step="0.1" min="0.8" max="3.5" value={p.proteina_kg} onChange={pon("proteina_kg")} /></label>
          <label className="campo"><span>Grasa (g por kg)</span><input type="number" inputMode="decimal" step="0.1" min="0.3" max="2" value={p.grasa_kg} onChange={pon("grasa_kg")} /></label>
        </div>

        {c ? (
          <p className="calculo">
            Gastas unas <strong>{fmt(c.detalle.gasto)} kcal</strong> al día (basal {fmt(c.detalle.basal)} × actividad).
            {c.detalle.deficit > 0 && <> Para bajar al ritmo elegido restamos {fmt(c.detalle.deficit)}.</>}
            {c.detalle.limitado && <> No bajamos de tu metabolismo basal, así que el ritmo real será algo menor.</>}
          </p>
        ) : <p className="nota">Con tu nacimiento, altura y peso calculo tus calorías y macros.</p>}

        <fieldset className="campo">
          <legend>Objetivos diarios</legend>
          <div className="segmentos" role="radiogroup">
            {[["auto", "Calculados"], ["manual", "A mano"]].map(([v, n]) => (
              <label key={v} className={o.modo === v ? "es-activo" : ""}><input type="radio" name="modo" checked={o.modo === v} onChange={() => setO({ ...o, modo: v })} />{n}</label>
            ))}
          </div>
          <div className="fila-campos fila-campos--estrecha objetivos">
            {OBJ.map(([k, n, u]) => (
              <label key={k} className="campo"><span>{n} ({u})</span>
                <input type="number" inputMode="decimal" min="0" step="any" value={o[k]} onChange={ponO(k)} disabled={o.modo === "auto"} />
              </label>
            ))}
          </div>
          {o.modo === "manual" && c && <button type="button" className="enlace" onClick={() => setO({ modo: "manual", ...Object.fromEntries(OBJ.map(([k]) => [k, c[k]])) })}>Partir de los calculados</button>}
        </fieldset>
        <div className="formulario__pie">
          {estado && <span className="nota" role="status">{estado}</span>}
          <button type="submit" className="boton boton--primario">Guardar</button>
        </div>
      </form>
    </section>
  );
}

export function Datos() {
  const [brian, setBrian] = useState(null);
  const [estado, setEstado] = useState("");
  const archivo = useRef(null);
  useEffect(() => { api("brian").then(setBrian).catch(() => {}); }, []);
  const sincronizar = async () => {
    setEstado("Escribiendo en Brian…");
    try {
      const r = await api("brian/sincronizar", { metodo: "POST" });
      setEstado(r.cambios ? `Brian al día${r.compactado?.length ? `; he compactado ${r.compactado.map((x) => `${x.mes} (${x.gym} gym, ${x.casa} casa)`).join(", ")}` : ""}.` : "Brian ya estaba al día.");
      setBrian(await api("brian"));
    } catch (e) { setEstado(e.message); }
  };
  const importar = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!window.confirm("Importar reemplaza todos tus datos por los del archivo. Antes guardo una copia de lo que hay ahora. ¿Seguimos?")) return;
    try { await api("importar", { metodo: "POST", cuerpo: JSON.parse(await f.text()) }); setEstado("Datos importados. Recargando…"); setTimeout(() => location.reload(), 800); }
    catch (err) { setEstado(err.message); }
  };
  const ultima = brian?.ultima?.fecha ? new Date(brian.ultima.fecha).toLocaleString("es-ES", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : null;
  return (
    <section className="tarjeta" aria-labelledby="t-datos">
      <h2 id="t-datos" className="tarjeta__titulo">Tus datos</h2>
      <p>Tus datos son tuyos: descarga una copia completa cuando quieras o recupera una anterior.</p>
      {brian?.disponible && <p className="nota">{brian.disponible ? (ultima ? `Última escritura en Brian: ${ultima}.` : "Aún no he escrito en Brian.") : "Brian no está en esta máquina."}</p>}
      <div className="botones">
        {brian?.disponible && <button type="button" className="boton" onClick={sincronizar}>Escribir en Brian ahora</button>}
        <a className="boton" href="/api/exportar" download>Descargar copia</a>
        <button type="button" className="boton" onClick={() => archivo.current.click()}>Importar copia</button>
        <input ref={archivo} type="file" accept="application/json,.json" hidden onChange={importar} />
      </div>
      {estado && <p className="nota" role="status">{estado}</p>}
    </section>
  );
}
