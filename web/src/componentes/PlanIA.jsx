// Entrevista breve para que Claude diseñe un plan: una pregunta cada vez, el borrador para revisar y corregir, y guardarlo.
import { useEffect, useState } from "react";
import { api } from "../api.js";
import { Hoja } from "./Editor.jsx";

const DIAS = [2, 3, 4, 5, 6];
const MINUTOS = [30, 45, 60, 75, 90];

function Chips({ opciones, valor, onCambio, etiqueta }) {
  return (
    <div className="chips entrevista__chips" role="radiogroup" aria-label={etiqueta}>
      {opciones.map(([id, nombre]) => (
        <button key={id} type="button" role="radio" aria-checked={valor === id} className={`chip${valor === id ? " es-activo" : ""}`} onClick={() => onCambio(id)}>{nombre}</button>
      ))}
    </div>
  );
}

export default function PlanIA({ onCerrar, onGuardado }) {
  const [info, setInfo] = useState(null);
  const [e, setE] = useState({ objetivo: null, nivel: null, dias: null, minutos: null, lugar: null, material: "", limitaciones: "", otros: "" });
  const [paso, setPaso] = useState(0);
  const [plan, setPlan] = useState(null);
  const [estado, setEstado] = useState("listo");
  const [correccion, setCorreccion] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    api("planes/entrevista").then((d) => { setInfo(d); if (d.ultima) setE((x) => ({ ...x, ...Object.fromEntries(Object.entries(d.ultima).map(([k, v]) => [k, v ?? (typeof x[k] === "string" ? "" : null)])) })); })
      .catch((err) => setError(err.message));
  }, []);

  const pon = (k) => (v) => { setE((x) => ({ ...x, [k]: v })); if (["objetivo", "nivel", "dias", "minutos"].includes(k)) setTimeout(() => setPaso((p) => p + 1), 180); };
  const disenar = async (conCorreccion = false) => {
    setEstado("pensando"); setError("");
    try {
      const cuerpo = { ...e, ...(conCorreccion ? { anterior: plan, correccion } : {}) };
      setPlan(await api("planes/generar", { metodo: "POST", cuerpo }));
      setCorreccion("");
    } catch (err) { setError(err.message); }
    setEstado("listo");
  };
  const guardar = async (empezar) => {
    setEstado("guardando");
    try { await api("planes/borrador", { metodo: "POST", cuerpo: { plan, empezar, lugar: e.lugar } }); onGuardado(); }
    catch (err) { setError(err.message); setEstado("listo"); }
  };

  if (!info) return <Hoja titulo="Diseñar un plan con Claude" onCerrar={onCerrar}>{error ? <p className="aviso" role="alert">{error}</p> : <p className="cargando">Cargando…</p>}</Hoja>;
  if (!info.ia) return <Hoja titulo="Diseñar un plan con Claude" onCerrar={onCerrar}><p className="nota">Claude está apagado en este servidor. Crea el plan a mano con «Nuevo plan».</p></Hoja>;

  const preguntas = [
    { titulo: "¿Qué quieres conseguir?", listo: !!e.objetivo, cuerpo: <Chips etiqueta="Objetivo" opciones={Object.entries(info.objetivos)} valor={e.objetivo} onCambio={pon("objetivo")} /> },
    { titulo: "¿Cómo vas de experiencia?", listo: !!e.nivel, cuerpo: <Chips etiqueta="Nivel" opciones={Object.entries(info.niveles)} valor={e.nivel} onCambio={pon("nivel")} /> },
    { titulo: "¿Cuántos días a la semana puedes entrenar?", listo: !!e.dias, cuerpo: <Chips etiqueta="Días por semana" opciones={DIAS.map((n) => [n, `${n} días`])} valor={e.dias} onCambio={pon("dias")} /> },
    { titulo: "¿Cuánto tiempo tienes cada día?", listo: !!e.minutos, cuerpo: <Chips etiqueta="Minutos por sesión" opciones={MINUTOS.map((n) => [n, n < 60 ? `${n} min` : n === 60 ? "1 hora" : `${n} min`])} valor={e.minutos} onCambio={pon("minutos")} /> },
    { titulo: "¿Dónde vas a entrenar?", listo: !!e.lugar && (e.lugar !== "casa_material" || !!e.material.trim()), cuerpo: (
      <>
        <Chips etiqueta="Lugar" opciones={Object.entries(info.lugares)} valor={e.lugar} onCambio={pon("lugar")} />
        {e.lugar === "casa_material" && <label className="campo"><span>¿Qué material tienes?</span><input maxLength={200} value={e.material} onChange={(ev) => setE({ ...e, material: ev.target.value })} placeholder="Dos mancuernas de 10 kg, una barra de dominadas y bandas" /></label>}
      </>
    ) },
    { titulo: "¿Alguna lesión o algo que evitar?", listo: true, cuerpo: (
      <>
        <label className="campo"><span>Lesiones o limitaciones (opcional)</span><textarea rows={2} maxLength={300} value={e.limitaciones} onChange={(ev) => setE({ ...e, limitaciones: ev.target.value })} placeholder="Me molesta el hombro derecho en press; nada de saltos por la rodilla" /></label>
        <label className="campo"><span>Algo más que deba saber (opcional)</span><textarea rows={2} maxLength={300} value={e.otros} onChange={(ev) => setE({ ...e, otros: ev.target.value })} placeholder="Quiero llegar a 15 dominadas seguidas; los viernes voy justo de tiempo" /></label>
      </>
    ) },
  ];
  const ultima = paso === preguntas.length - 1, q = preguntas[paso];

  return (
    <Hoja titulo={plan ? plan.nombre : "Diseñar un plan con Claude"} onCerrar={onCerrar}>
      {!plan && estado !== "pensando" && (
        <div className="entrevista">
          <ol className="entrevista__pasos" aria-label={`Pregunta ${paso + 1} de ${preguntas.length}`}>
            {preguntas.map((p, i) => <li key={i} className={i < paso ? "es-hecho" : i === paso ? "es-actual" : ""}><button type="button" onClick={() => setPaso(i)} disabled={i > paso && !preguntas.slice(0, i).every((x) => x.listo)} aria-label={`Ir a la pregunta ${i + 1}`} /></li>)}
          </ol>
          <h3 className="entrevista__pregunta">{q.titulo}</h3>
          {q.cuerpo}
          {paso === 0 && <p className="nota">Claude usa también tu perfil (edad, altura y peso) y los ejercicios de tu biblioteca.</p>}
          {error && <p className="aviso" role="alert">{error}</p>}
          <div className="formulario__pie">
            {paso > 0 ? <button type="button" className="boton" onClick={() => setPaso(paso - 1)}>Atrás</button> : <span />}
            {ultima
              ? <button type="button" className="boton boton--primario" onClick={() => disenar(false)} disabled={!preguntas.every((x) => x.listo)}>Diseñar mi plan</button>
              : <button type="button" className="boton boton--primario" onClick={() => setPaso(paso + 1)} disabled={!q.listo}>Siguiente</button>}
          </div>
        </div>
      )}
      {estado === "pensando" && (
        <div className="entrevista__pensando" role="status">
          <span className="pulso" aria-hidden="true" />
          <p>{plan ? "Claude está rehaciendo el plan con tu corrección…" : "Claude está diseñando tu plan…"}</p>
          <small>Puede tardar un minuto.</small>
        </div>
      )}
      {plan && estado !== "pensando" && (
        <div className="borrador-plan">
          {plan.descripcion && <p className="borrador-plan__descripcion">{plan.descripcion}</p>}
          <p className="etiquetas">
            <span className="etiqueta">{plan.dias.length} días</span>
            <span className="etiqueta">{plan.semanas} semanas</span>
            <span className="etiqueta">{e.minutos} min por sesión</span>
          </p>
          {plan.nota && <p className="borrador__nota">{plan.nota}</p>}
          <ol className="borrador-plan__dias">
            {plan.dias.map((d, i) => (
              <li key={i} className="borrador-plan__dia">
                <h4><span className="plan-dia__n">Día {i + 1}</span> {d.nombre}</h4>
                <ul>
                  {d.ejercicios.map((x, j) => (
                    <li key={j}>
                      <span className="borrador-plan__ejercicio">{x.nombre}{x.grupo ? <small> · {x.grupo}</small> : null}</span>
                      <span className="borrador-plan__series">{Number(x.reps) >= 120 ? `${Math.round(x.reps / 60)} min` : `${x.series} × ${x.reps}`}{x.peso ? `, ${x.peso} kg` : ""}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
          <form className="borrador__corregir" onSubmit={(ev) => { ev.preventDefault(); if (correccion.trim()) disenar(true); }}>
            <label className="campo"><span>¿Algo que cambiar?</span>
              <textarea rows={2} maxLength={400} value={correccion} onChange={(ev) => setCorreccion(ev.target.value)} placeholder="Más espalda y menos pierna; quita el peso muerto; el jueves solo tengo 30 minutos" />
            </label>
            <button type="submit" className="boton" disabled={!correccion.trim()}>Volver a diseñar</button>
          </form>
          {error && <p className="aviso" role="alert">{error}</p>}
          <div className="formulario__pie formulario__pie--envuelve">
            <button type="button" className="boton" onClick={() => guardar(false)} disabled={estado === "guardando"}>Guardar sin empezar</button>
            <button type="button" className="boton boton--primario" onClick={() => guardar(true)} disabled={estado === "guardando"}>Empezar esta semana</button>
          </div>
        </div>
      )}
    </Hoja>
  );
}
