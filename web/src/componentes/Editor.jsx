import { useEffect, useRef, useState } from "react";
import { INICIAL_DIA, NOMBRE_DIA } from "../fechas.js";
import { MOMENTOS } from "./Hoy.jsx";
import { IconoCerrar } from "./Iconos.jsx";
import { confirmarSalida, pendientes } from "../sinGuardar.js";

// Hoja (móvil) o diálogo (escritorio) sobre <dialog>, que ya trae foco atrapado y Escape.
export function Hoja({ titulo, onCerrar, children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  // Con cambios sin guardar, cerrar (X, fuera o Escape) pregunta antes.
  const cerrar = async () => { if (await confirmarSalida(ref.current)) ref.current?.close(); };
  return (
    <dialog ref={ref} className="hoja" onClose={onCerrar} onClick={(e) => e.target === ref.current && cerrar()}
      onCancel={(e) => { if (pendientes(ref.current).length) { e.preventDefault(); cerrar(); } }}>
      <div className="hoja__caja">
        <header className="hoja__cabecera">
          <h2>{titulo}</h2>
          <button type="button" className="redondo redondo--claro" onClick={cerrar} aria-label="Cerrar"><IconoCerrar /></button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

const ORDEN_DIAS = [1, 2, 3, 4, 5, 6, 0];

export function EditorHabito({ inicial, rutinas, onGuardar, onBorrar, onCerrar }) {
  const [f, setF] = useState(() => ({
    nombre: "", tipo: "habito", momento: "manana", rutina_id: "", frecuencia: "diaria", dias: [], veces_semana: 3,
    meta: "", unidad: "", hora_aviso: "", dosis: "", existencias: "", aviso_existencias: 7, nota: "",
    ...inicial,
    ...(inicial?.nuevo && inicial.veces_semana ? { frecuencia: "semana" } : {}),
    ...(inicial?.id ? {
      rutina_id: inicial.rutina_id || "",
      frecuencia: inicial.veces_semana ? "semana" : inicial.dias?.length ? "dias" : "diaria",
      dias: inicial.dias || [], veces_semana: inicial.veces_semana || 3,
      meta: inicial.meta ?? "", unidad: inicial.unidad ?? "", hora_aviso: inicial.hora_aviso ?? "",
      dosis: inicial.dosis ?? "", existencias: inicial.existencias ?? "", nota: inicial.nota ?? "",
    } : {}),
  }));
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  const pon = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const sup = f.tipo === "suplemento";

  const enviar = async (e) => {
    e.preventDefault();
    setEnviando(true);
    try {
      await onGuardar({
        nombre: f.nombre, tipo: f.tipo, momento: f.momento, rutina_id: f.rutina_id || null,
        dias: f.frecuencia === "dias" ? f.dias : null,
        veces_semana: f.frecuencia === "semana" ? Number(f.veces_semana) : null,
        meta: !sup && f.meta !== "" ? Number(f.meta) : null, unidad: !sup ? f.unidad : null,
        hora_aviso: f.hora_aviso || null, dosis: sup ? f.dosis : null,
        existencias: sup && f.existencias !== "" ? Number(f.existencias) : null,
        aviso_existencias: Number(f.aviso_existencias) || 0, nota: f.nota,
      });
    } catch (err) { setError(err.message); setEnviando(false); }
  };

  return (
    <Hoja titulo={inicial?.id ? `Editar ${inicial.nombre}` : "Nuevo hábito"} onCerrar={onCerrar}>
      <form className="formulario" onSubmit={enviar}>
        <div className="segmentos" role="radiogroup" aria-label="Tipo">
          {[["habito", "Hábito"], ["suplemento", "Suplemento"]].map(([v, t]) => (
            <label key={v} className={f.tipo === v ? "es-activo" : ""}>
              <input type="radio" name="tipo" value={v} checked={f.tipo === v} onChange={pon("tipo")} />{t}
            </label>
          ))}
        </div>

        <label className="campo">
          <span>Nombre</span>
          <input required maxLength={80} value={f.nombre} onChange={pon("nombre")} placeholder={sup ? "Creatina" : "Protector solar"} autoFocus />
        </label>

        <div className="fila-campos">
          <label className="campo">
            <span>Rutina</span>
            <select value={f.rutina_id} onChange={pon("rutina_id")}>
              <option value="">Ninguna</option>
              {rutinas.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
            </select>
          </label>
          {!f.rutina_id && (
            <label className="campo">
              <span>Momento</span>
              <select value={f.momento} onChange={pon("momento")}>
                {MOMENTOS.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
              </select>
            </label>
          )}
        </div>

        {sup && (
          <div className="fila-campos">
            <label className="campo"><span>Dosis</span><input maxLength={40} value={f.dosis} onChange={pon("dosis")} placeholder="5 g" /></label>
            <label className="campo"><span>Tomas en el bote</span><input type="number" min="0" inputMode="numeric" value={f.existencias} onChange={pon("existencias")} /></label>
            <label className="campo"><span>Avisar cuando queden</span><input type="number" min="0" inputMode="numeric" value={f.aviso_existencias} onChange={pon("aviso_existencias")} /></label>
          </div>
        )}

        {!sup && (
          <div className="fila-campos">
            <label className="campo"><span>Objetivo diario (opcional)</span><input type="number" min="0" step="any" inputMode="decimal" value={f.meta} onChange={pon("meta")} placeholder="8" /></label>
            <label className="campo"><span>Unidad</span><input maxLength={20} value={f.unidad} onChange={pon("unidad")} placeholder="vasos" disabled={f.meta === ""} /></label>
          </div>
        )}

        <fieldset className="campo">
          <legend>Frecuencia</legend>
          <div className="segmentos">
            {[["diaria", "Diario"], ["dias", "Días fijos"], ["semana", "Por semana"]].map(([v, t]) => (
              <label key={v} className={f.frecuencia === v ? "es-activo" : ""}>
                <input type="radio" name="frecuencia" value={v} checked={f.frecuencia === v} onChange={pon("frecuencia")} />{t}
              </label>
            ))}
          </div>
          {f.frecuencia === "dias" && (
            <div className="dias">
              {ORDEN_DIAS.map((d) => (
                <label key={d} className={f.dias.includes(d) ? "es-activo" : ""} title={NOMBRE_DIA[d]}>
                  <input type="checkbox" checked={f.dias.includes(d)} aria-label={NOMBRE_DIA[d]}
                    onChange={() => setF((x) => ({ ...x, dias: x.dias.includes(d) ? x.dias.filter((y) => y !== d) : [...x.dias, d] }))} />
                  {INICIAL_DIA[d]}
                </label>
              ))}
            </div>
          )}
          {f.frecuencia === "semana" && (
            <label className="campo campo--linea">
              <input type="number" min="1" max="7" value={f.veces_semana} onChange={pon("veces_semana")} aria-label="Veces por semana" />
              <span>veces por semana, el día que quieras</span>
            </label>
          )}
        </fieldset>

        <label className="campo">
          <span>Hora <small>(opcional)</small></span>
          <input type="time" value={f.hora_aviso} onChange={pon("hora_aviso")} />
          <small>Sale junto al hábito en Hoy y te llega un aviso a esa hora. Vacío: sin hora ni aviso. Si está dentro de una rutina, manda la hora de la rutina.</small>
        </label>

        <label className="campo"><span>Nota</span><input maxLength={200} value={f.nota} onChange={pon("nota")} placeholder="Con el desayuno" /></label>

        {error && <p className="aviso" role="alert">{error}</p>}
        <footer className="formulario__pie">
          {inicial?.id && <button type="button" className="boton boton--peligro" onClick={onBorrar}>Archivar</button>}
          <button type="submit" className="boton boton--primario" disabled={enviando}>Guardar</button>
        </footer>
      </form>
    </Hoja>
  );
}

export function EditorRutina({ inicial, onGuardar, onBorrar, onCerrar }) {
  const [f, setF] = useState({ nombre: "", momento: "manana", hora_aviso: "", ...inicial, hora_aviso: inicial?.hora_aviso || "" });
  const [error, setError] = useState("");
  const pon = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  return (
    <Hoja titulo={inicial?.id ? `Editar ${inicial.nombre}` : "Nueva rutina"} onCerrar={onCerrar}>
      <form className="formulario" onSubmit={async (e) => { e.preventDefault(); try { await onGuardar(f); } catch (err) { setError(err.message); } }}>
        <label className="campo"><span>Nombre</span><input required maxLength={80} value={f.nombre} onChange={pon("nombre")} placeholder="Skincare de noche" autoFocus /></label>
        <div className="fila-campos">
          <label className="campo">
            <span>Momento</span>
            <select value={f.momento} onChange={pon("momento")}>{MOMENTOS.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}</select>
          </label>
          <label className="campo"><span>Hora <small>(opcional, con aviso)</small></span><input type="time" value={f.hora_aviso} onChange={pon("hora_aviso")} /></label>
        </div>
        <p className="nota">Los pasos se añaden como hábitos eligiendo esta rutina.</p>
        {error && <p className="aviso" role="alert">{error}</p>}
        <footer className="formulario__pie">
          {inicial?.id && <button type="button" className="boton boton--peligro" onClick={onBorrar}>Archivar rutina</button>}
          <button type="submit" className="boton boton--primario">Guardar</button>
        </footer>
      </form>
    </Hoja>
  );
}
