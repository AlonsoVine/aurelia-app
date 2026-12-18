import { useCallback, useEffect, useState } from "react";
import { api } from "../api.js";
import { Hoja } from "./Editor.jsx";
import Biblioteca, { Miniatura } from "./Biblioteca.jsx";
import SesionViva from "./SesionViva.jsx";
import Pestanas, { usePestana } from "./Pestanas.jsx";
import { IconoArriba, IconoAbajo, IconoMas, IconoPapelera, IconoCheck, IconoReloj, IconoPlay, IconoLapiz, IconoAbajo as IconoDesplegar } from "./Iconos.jsx";
import PlanIA from "./PlanIA.jsx";

export const fechaCorta = (f) => new Date(`${f.slice(0, 10)}T12:00`).toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" });
const mayus = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const mmss = (s) => (s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : `${s} s`);
const CALENTAMIENTO = /calentamiento|final|estiramiento|cardio/i;

// Nombre por músculos: los dos más trabajados («Pecho y tríceps»).
export function nombrePorMusculos(ejercicios) {
  const n = new Map();
  for (const x of ejercicios) if (!CALENTAMIENTO.test(x.grupo || "")) for (const m of x.primarios || []) n.set(m, (n.get(m) || 0) + x.series);
  const top = [...n].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([m]) => m);
  return top.length ? mayus(top.join(" y ")) : "";
}

const GRUPOS = {
  musculos: ["Calentamiento", "Pecho", "Espalda", "Hombro", "Bíceps", "Tríceps", "Cuádriceps", "Isquios y glúteo", "Gemelos", "Abdomen"],
  superseries: ["Calentamiento", "Superserie A", "Superserie B", "Superserie C", "Superserie D", "Final"],
  bloques: ["Calentamiento", "Principal", "Accesorios", "Cardio", "Estiramientos"],
};
function grupoInicial(estilo, lista, e) {
  if (estilo === "superseries") {
    const ult = lista.at(-1)?.grupo;
    const n = lista.filter((x) => x.grupo === ult).length;
    if (ult?.startsWith("Superserie") && n < 2) return ult;
    const usadas = new Set(lista.map((x) => x.grupo));
    return GRUPOS.superseries.slice(1, 5).find((g) => !usadas.has(g)) || "Superserie A";
  }
  if (estilo === "bloques") return "Principal";
  return mayus(e.primarios?.[0] || "");
}

// Ejercicios agrupados como los ve el plan: por músculo, superseries emparejadas o bloques.
export function Agrupados({ ejercicios }) {
  const grupos = [];
  for (const x of ejercicios) {
    const g = grupos.at(-1);
    if (g && g.nombre === (x.grupo || "")) g.lista.push(x); else grupos.push({ nombre: x.grupo || "", lista: [x] });
  }
  return (
    <div className="agrupados">
      {grupos.map((g, i) => {
        const superserie = /^superserie/i.test(g.nombre) && g.lista.length > 1;
        return (
          <div key={i} className={`agrupado${superserie ? " agrupado--superserie" : ""}${CALENTAMIENTO.test(g.nombre) ? " agrupado--suave" : ""}`}>
            {g.nombre && <h4 className="agrupado__titulo">{g.nombre}{superserie && <span> · sin descanso entre los dos</span>}</h4>}
            <ul>
              {g.lista.map((x, j) => (
                <li key={`${x.ejercicio_id}-${j}`} className="ejercicio-plan">
                  <Miniatura ruta={x.imagen} nombre={x.nombre} />
                  <span className="ejercicio-plan__texto">
                    <span className="ejercicio-plan__nombre">{x.nombre}</span>
                    <span className="ejercicio-plan__pauta">{x.series} × {x.reps}{x.descanso > 0 && <> · descanso {mmss(x.descanso)}</>}{x.peso ? ` · ${String(x.peso).replace(".", ",")} kg` : ""}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

function EditorEntreno({ inicial, estilo = "musculos", planId, onGuardar, onBorrar, onCerrar }) {
  const [f, setF] = useState({ nombre: inicial?.nombre || "", lugar: inicial?.lugar || "gimnasio", nota: inicial?.nota || "" });
  const [lista, setLista] = useState(() => (inicial?.ejercicios || []).map((x) => ({
    ejercicio_id: x.ejercicio_id, nombre: x.nombre, imagen: x.imagen, primarios: x.primarios, series: x.series, reps: x.reps, peso: x.peso ?? "", descanso: x.descanso, grupo: x.grupo || "",
  })));
  const [eligiendo, setEligiendo] = useState(false);
  const [error, setError] = useState("");
  const cambiar = (i, k, v) => setLista((l) => l.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const mover = (i, d) => setLista((l) => { const c = [...l]; [c[i], c[i + d]] = [c[i + d], c[i]]; return c; });
  const sugerido = nombrePorMusculos(lista.map((x) => ({ ...x, series: Number(x.series) || 1 })));

  const enviar = async (e) => {
    e.preventDefault();
    try {
      await onGuardar({ ...f, nombre: f.nombre || sugerido, plan_id: planId, ejercicios: lista.map((x) => ({ ...x, peso: x.peso === "" ? null : Number(x.peso), series: Number(x.series), descanso: Number(x.descanso) })) });
    } catch (err) { setError(err.message); }
  };

  return (
    <Hoja titulo={inicial?.id ? `Editar ${inicial.nombre}` : "Nuevo día de entreno"} onCerrar={onCerrar}>
      <form className="formulario" onSubmit={enviar}>
        <div className="fila-campos">
          <label className="campo"><span>Nombre</span>
            <input maxLength={80} required={!sugerido} value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} placeholder={sugerido || "Pecho y tríceps"} />
          </label>
          <label className="campo">
            <span>Dónde</span>
            <select value={f.lugar} onChange={(e) => setF({ ...f, lugar: e.target.value })}>
              <option value="gimnasio">Gimnasio</option><option value="casa">Casa</option>
            </select>
          </label>
        </div>
        {sugerido && f.nombre !== sugerido && <button type="button" className="enlace" onClick={() => setF({ ...f, nombre: sugerido })}>Llamarlo «{sugerido}»</button>}

        <fieldset className="campo">
          <legend>Ejercicios</legend>
          <datalist id="grupos-plan">{GRUPOS[estilo].map((g) => <option key={g} value={g} />)}</datalist>
          <ol className="lista-plan">
            {lista.map((x, i) => (
              <li key={`${x.ejercicio_id}-${i}`} className="plan">
                <div className="plan__cabecera">
                  <Miniatura ruta={x.imagen} nombre={x.nombre} />
                  <span className="plan__nombre">{x.nombre}</span>
                  <span className="fila__acciones">
                    <button type="button" className="redondo redondo--claro" disabled={i === 0} onClick={() => mover(i, -1)} aria-label={`Subir ${x.nombre}`}><IconoArriba size={18} /></button>
                    <button type="button" className="redondo redondo--claro" disabled={i === lista.length - 1} onClick={() => mover(i, 1)} aria-label={`Bajar ${x.nombre}`}><IconoAbajo size={18} /></button>
                    <button type="button" className="redondo redondo--claro" onClick={() => setLista((l) => l.filter((_, j) => j !== i))} aria-label={`Quitar ${x.nombre}`}><IconoPapelera size={18} /></button>
                  </span>
                </div>
                <div className="plan__campos plan__campos--cinco">
                  <label className="plan__grupo"><span>{estilo === "superseries" ? "Superserie o bloque" : estilo === "bloques" ? "Bloque" : "Grupo"}</span><input list="grupos-plan" maxLength={40} value={x.grupo} onChange={(e) => cambiar(i, "grupo", e.target.value)} /></label>
                  <label><span>Series</span><input type="number" inputMode="numeric" min="1" max="20" value={x.series} onChange={(e) => cambiar(i, "series", e.target.value)} /></label>
                  <label><span>Reps</span><input value={x.reps} maxLength={7} onChange={(e) => cambiar(i, "reps", e.target.value)} placeholder="8-12" /></label>
                  <label><span>Kg</span><input type="number" inputMode="decimal" min="0" step="any" value={x.peso} onChange={(e) => cambiar(i, "peso", e.target.value)} /></label>
                  <label><span>Descanso s</span><input type="number" inputMode="numeric" min="0" step="15" value={x.descanso} onChange={(e) => cambiar(i, "descanso", e.target.value)} /></label>
                </div>
              </li>
            ))}
          </ol>
          <button type="button" className="boton" onClick={() => setEligiendo(true)}><IconoMas size={18} /> Añadir ejercicios</button>
        </fieldset>

        <label className="campo"><span>Nota</span><input maxLength={300} value={f.nota} onChange={(e) => setF({ ...f, nota: e.target.value })} placeholder="Calentar 5 min en la elíptica" /></label>
        {error && <p className="aviso" role="alert">{error}</p>}
        <footer className="formulario__pie">
          {inicial?.id && <button type="button" className="boton boton--peligro" onClick={onBorrar}>Quitar del plan</button>}
          <button type="submit" className="boton boton--primario">Guardar</button>
        </footer>
      </form>

      {eligiendo && (
        <Hoja titulo="Añadir ejercicios" onCerrar={() => setEligiendo(false)}>
          <Biblioteca elegidos={lista.map((x) => x.ejercicio_id)} onElegir={(e) => setLista((l) => (l.some((x) => x.ejercicio_id === e.id)
            ? l.filter((x) => x.ejercicio_id !== e.id)
            : [...l, { ejercicio_id: e.id, nombre: e.nombre, imagen: e.imagen, primarios: e.primarios, series: 3, reps: "8-12", peso: "",
              descanso: estilo === "superseries" && l.at(-1)?.grupo === grupoInicial(estilo, l, e) ? 90 : estilo === "superseries" ? 0 : 90, grupo: grupoInicial(estilo, l, e) }]))} />
          <div className="formulario__pie"><button type="button" className="boton boton--primario" onClick={() => setEligiendo(false)}>Listo ({lista.length})</button></div>
        </Hoja>
      )}
    </Hoja>
  );
}

function EditorPlan({ inicial, estilos, onGuardar, onBorrar, onCerrar }) {
  const [f, setF] = useState({ nombre: inicial?.nombre || "", estilo: inicial?.estilo || "musculos", semanas: inicial?.semanas || 1, descripcion: inicial?.descripcion || "" });
  const [error, setError] = useState("");
  const enviar = async (e) => { e.preventDefault(); try { await onGuardar({ ...f, semanas: Number(f.semanas) }); } catch (err) { setError(err.message); } };
  const AYUDA = { musculos: "Cada día se centra en uno o dos grupos musculares.", superseries: "Ejercicios por parejas, uno detrás de otro sin descanso.", bloques: "Calentamiento, principal, accesorios y cardio." };
  return (
    <Hoja titulo={inicial?.id ? `Editar ${inicial.nombre}` : "Nuevo plan de entreno"} onCerrar={onCerrar}>
      <form className="formulario" onSubmit={enviar}>
        <label className="campo"><span>Nombre del plan</span><input required maxLength={60} value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} placeholder="Fuerza por músculos" /></label>
        <fieldset className="campo">
          <legend>Cómo se agrupan los ejercicios</legend>
          <div className="opciones-tarjeta">
            {Object.entries(estilos).map(([v, t]) => (
              <button key={v} type="button" role="radio" aria-checked={f.estilo === v} className={`opcion${f.estilo === v ? " es-activa" : ""}`} onClick={() => setF({ ...f, estilo: v })}>
                <strong>{t}</strong><span>{AYUDA[v]}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <label className="campo"><span>Semanas seguidas con este plan antes de pasar al siguiente</span>
          <select value={f.semanas} onChange={(e) => setF({ ...f, semanas: e.target.value })}>{[1, 2, 3, 4, 6, 8].map((n) => <option key={n} value={n}>{n} {n === 1 ? "semana" : "semanas"}</option>)}</select>
        </label>
        <label className="campo"><span>Descripción</span><textarea rows={3} maxLength={300} value={f.descripcion} onChange={(e) => setF({ ...f, descripcion: e.target.value })} placeholder="Para qué es este plan y cómo encararlo" /></label>
        {error && <p className="aviso" role="alert">{error}</p>}
        <footer className="formulario__pie">
          {inicial?.id && <button type="button" className="boton boton--peligro" onClick={onBorrar}>Archivar plan</button>}
          <button type="submit" className="boton boton--primario">Guardar</button>
        </footer>
      </form>
    </Hoja>
  );
}

// ── Esta semana ──
function EstaSemana({ datos, onEmpezar, onIrPlanes }) {
  const [abierto, setAbierto] = useState(null);
  const t = datos.toca;
  if (!t) {
    return (
      <div className="vacio vacio--grande">
        <p>Aún no tienes ningún plan. Crea uno con sus días y Aurelia te dirá cada día qué te toca.</p>
        <button type="button" className="boton boton--primario" onClick={onIrPlanes}>Crear un plan</button>
      </div>
    );
  }
  const plan = datos.planes.find((p) => p.id === t.plan.id);
  const diaPlan = (id) => plan?.dias.find((d) => d.id === id);
  const hechos = t.dias.filter((d) => d.hecho).length;
  const hoyToca = t.hoy_hecho ? null : t.toca;
  return (
    <div className="esta-semana">
      <section className="semana-plan">
        <p className="semana-plan__antetitulo">{t.semanas > 1 ? `Semana ${t.semana} de ${t.semanas}` : "Esta semana"} · {datos.estilos[t.plan.estilo]}</p>
        <h2 className="semana-plan__titulo">{t.plan.nombre}</h2>
        <div className="semana-plan__progreso" aria-label={`${hechos} de ${t.dias.length} días hechos`}>
          {t.dias.map((d) => <span key={d.id} className={d.hecho ? "es-hecho" : d.id === hoyToca?.id ? "es-toca" : ""} />)}
          <span className="semana-plan__cuenta">{hechos} de {t.dias.length}</span>
        </div>
        {t.siguiente && <p className="nota">{t.siguiente.en === 1 ? "La semana que viene" : `Dentro de ${t.siguiente.en} semanas`}: {t.siguiente.nombre}</p>}
      </section>

      {t.hoy_hecho && (
        <div className="hecho-hoy"><IconoCheck size={20} /> Hoy ya entrenaste <strong>{t.hoy_hecho.nombre}</strong>. {t.toca ? `Lo siguiente: ${t.toca.nombre}.` : "Semana completa."}</div>
      )}
      {t.completada && !t.hoy_hecho && <div className="hecho-hoy"><IconoCheck size={20} /> Semana completa. El lunes empieza la siguiente.</div>}

      <ol className="dias-semana">
        {t.dias.map((d) => {
          const toca = d.id === hoyToca?.id;
          const dp = diaPlan(d.id);
          const ver = abierto === d.id || (toca && abierto === null);
          return (
            <li key={d.id} className={`dia-entreno${toca ? " dia-entreno--toca" : ""}${d.hecho ? " dia-entreno--hecho" : ""}`}>
              <button type="button" className="dia-entreno__cabecera" aria-expanded={ver} onClick={() => setAbierto(ver ? -1 : d.id)}>
                <span className="dia-entreno__estado" aria-hidden="true">{d.hecho ? <IconoCheck size={18} /> : toca ? <IconoPlay size={16} /> : null}</span>
                <span className="dia-entreno__texto">
                  {toca && <span className="dia-entreno__toca">Te toca hoy</span>}
                  <span className="dia-entreno__nombre">{d.nombre}</span>
                  <span className="dia-entreno__datos">{d.hecho ? `Hecho el ${fechaCorta(d.hecho)}` : <>{d.musculos.map(mayus).join(", ")}</>}</span>
                </span>
                <span className="dia-entreno__min"><IconoReloj size={15} /> {d.minutos}′</span>
                <IconoDesplegar size={18} className={`dia-entreno__flecha${ver ? " es-abierta" : ""}`} />
              </button>
              {ver && dp && (
                <div className="dia-entreno__cuerpo">
                  <Agrupados ejercicios={dp.ejercicios} />
                  {dp.nota && <p className="nota">{dp.nota}</p>}
                  {!d.hecho && <button type="button" className={`boton ${toca ? "boton--primario boton--grande" : ""} boton--ancho`} onClick={() => onEmpezar({ entreno_id: d.id })}><IconoPlay size={16} /> Empezar {d.nombre}</button>}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <div className="botones botones--centro">
        <button type="button" className="enlace" onClick={() => onEmpezar({ lugar: "gimnasio" })}>Sesión libre en el gimnasio</button>
        <button type="button" className="enlace" onClick={() => onEmpezar({ lugar: "casa" })}>Sesión libre en casa</button>
      </div>
    </div>
  );
}

// ── Planes ──
function Planes({ datos, onCambio, onEmpezar }) {
  const [editPlan, setEditPlan] = useState(null);
  const [editDia, setEditDia] = useState(null); // { plan, dia }
  const [abierto, setAbierto] = useState(null);
  const [ordenando, setOrdenando] = useState(null); // id del plan cuyos días se están ordenando
  const [conClaude, setConClaude] = useState(false);
  const [error, setError] = useState("");
  const intentar = async (fn) => { try { setError(""); await fn(); } catch (e) { setError(e.message); } };
  const moverDia = (plan, i, d) => intentar(async () => {
    const ids = plan.dias.map((x) => x.id);
    [ids[i], ids[i + d]] = [ids[i + d], ids[i]];
    await api(`planes/${plan.id}/orden`, { metodo: "POST", cuerpo: { ids } });
    onCambio();
  });

  return (
    <div className="planes">
      <button type="button" className="plan-ia" onClick={() => setConClaude(true)}>
        <span className="plan-ia__titulo">Diseñar un plan con Claude</span>
        <span className="plan-ia__sub">Seis preguntas: objetivo, experiencia, días, tiempo, dónde y lesiones. Te propone un plan y lo ajustáis juntos.</span>
      </button>
      <p className="nota planes__intro">Cada plan es una semana de entreno. Los que están en rotación se turnan en este orden, cada uno las semanas que le pongas; el cambio llega el lunes. Apaga los que no quieras usar ahora: no se borran.</p>
      {error && <p className="aviso" role="alert">{error}</p>}
      {datos.planes.map((p, n) => (
        <article key={p.id} className={`plan-tarjeta${p.actual ? " plan-tarjeta--actual" : ""}${p.en_rotacion ? "" : " plan-tarjeta--apagado"}`}>
          <header className="plan-tarjeta__cabecera">
            <span className="plan-tarjeta__numero" aria-hidden="true">{p.en_rotacion ? ["I", "II", "III", "IV", "V", "VI"][n] || n + 1 : "–"}</span>
            <div className="plan-tarjeta__titulos">
              <h2>{p.nombre}</h2>
              <p className="etiquetas">
                <span className="etiqueta">{datos.estilos[p.estilo]}</span>
                <span className="etiqueta">{p.dias.length} días</span>
                <span className="etiqueta">{p.semanas} {p.semanas === 1 ? "semana" : "semanas"}</span>
                {p.actual && <span className="etiqueta etiqueta--oro">En curso</span>}
              </p>
            </div>
            <button type="button" className="redondo redondo--claro" onClick={() => setEditPlan(p)} aria-label={`Editar ${p.nombre}`}><IconoLapiz size={18} /></button>
          </header>
          <label className="interruptor plan-tarjeta__rotacion">
            <input type="checkbox" checked={!!p.en_rotacion} onChange={(e) => intentar(async () => { await api(`planes/${p.id}/rotacion`, { metodo: "POST", cuerpo: { activo: e.target.checked } }); onCambio(); })} />
            <span>{p.en_rotacion ? "En rotación" : "Apagado: no entra en el turno"}</span>
          </label>
          {p.descripcion && <p className="plan-tarjeta__descripcion">{p.descripcion}</p>}
          {p.dias.length > 1 && (
            <div className="mis-rutinas__barra">
              <button type="button" className={`chip${ordenando === p.id ? " es-activo" : ""}`} aria-pressed={ordenando === p.id} onClick={() => setOrdenando(ordenando === p.id ? null : p.id)}>
                {ordenando === p.id ? "Listo" : <><IconoArriba size={14} /><IconoAbajo size={14} /> Cambiar el orden</>}
              </button>
            </div>
          )}
          <ol className="plan-dias">
            {p.dias.map((d, i) => {
              const ver = abierto === d.id;
              return (
                <li key={d.id} className="plan-dia">
                  <div className="plan-dia__fila">
                    <button type="button" className="plan-dia__nombre" aria-expanded={ver} onClick={() => setAbierto(ver ? null : d.id)}>
                      <span className="plan-dia__n">Día {i + 1}</span> {d.nombre}
                      <small>{d.ejercicios.length} ejercicios · {d.minutos}′</small>
                    </button>
                    {ordenando === p.id && <span className="fila__acciones">
                      <button type="button" className="redondo redondo--claro" disabled={i === 0} onClick={() => moverDia(p, i, -1)} aria-label={`Subir ${d.nombre}`}><IconoArriba size={18} /></button>
                      <button type="button" className="redondo redondo--claro" disabled={i === p.dias.length - 1} onClick={() => moverDia(p, i, 1)} aria-label={`Bajar ${d.nombre}`}><IconoAbajo size={18} /></button>
                    </span>}
                  </div>
                  {ver && (
                    <div className="plan-dia__cuerpo">
                      <Agrupados ejercicios={d.ejercicios} />
                      <div className="botones">
                        <button type="button" className="boton boton--pequeno" onClick={() => setEditDia({ plan: p, dia: d })}><IconoLapiz size={16} /> Editar día</button>
                        <button type="button" className="boton boton--pequeno" disabled={!d.ejercicios.length} onClick={() => onEmpezar({ entreno_id: d.id })}><IconoPlay size={14} /> Hacerlo ahora</button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          <div className="botones">
            <button type="button" className="boton boton--pequeno" onClick={() => setEditDia({ plan: p, dia: null })}><IconoMas size={16} /> Añadir día</button>
            {!p.actual && <button type="button" className="boton boton--pequeno" onClick={() => intentar(async () => { await api(`planes/${p.id}/empezar`, { metodo: "POST" }); onCambio(); })}>Usarlo esta semana</button>}
          </div>
        </article>
      ))}
      <button type="button" className="boton boton--primario boton--ancho" onClick={() => setEditPlan({})}><IconoMas size={18} /> Nuevo plan</button>

      {datos.sueltas.length > 0 && (
        <section className="tarjeta">
          <h2 className="tarjeta__titulo">Rutinas sin plan</h2>
          <ul className="filas">
            {datos.sueltas.map((t) => (
              <li key={t.id} className="fila">
                <span className="fila__texto"><span className="fila__nombre">{t.nombre}</span><span className="fila__sub">{t.ejercicios.length} ejercicios</span></span>
                <span className="fila__acciones">
                  <button type="button" className="boton boton--pequeno" onClick={() => onEmpezar({ entreno_id: t.id })}>Empezar</button>
                  <button type="button" className="redondo redondo--claro" onClick={() => setEditDia({ plan: null, dia: t })} aria-label={`Editar ${t.nombre}`}><IconoLapiz size={18} /></button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {conClaude && <PlanIA onCerrar={() => setConClaude(false)} onGuardado={() => { setConClaude(false); onCambio(); }} />}
      {editPlan && (
        <EditorPlan inicial={editPlan.id ? editPlan : null} estilos={datos.estilos} onCerrar={() => setEditPlan(null)}
          onGuardar={async (c) => { await api(editPlan.id ? `planes/${editPlan.id}` : "planes", { metodo: editPlan.id ? "PUT" : "POST", cuerpo: c }); setEditPlan(null); onCambio(); }}
          onBorrar={() => window.confirm(`¿Archivar el plan «${editPlan.nombre}» y sus días? Las sesiones hechas se conservan.`)
            && intentar(async () => { await api(`planes/${editPlan.id}`, { metodo: "DELETE" }); setEditPlan(null); onCambio(); })} />
      )}
      {editDia && (
        <EditorEntreno inicial={editDia.dia} estilo={editDia.plan?.estilo} planId={editDia.plan?.id} onCerrar={() => setEditDia(null)}
          onGuardar={async (c) => { await api(editDia.dia ? `entrenos/${editDia.dia.id}` : "entrenos", { metodo: editDia.dia ? "PUT" : "POST", cuerpo: c }); setEditDia(null); onCambio(); }}
          onBorrar={() => window.confirm(`¿Quitar «${editDia.dia.nombre}»? Las sesiones hechas se conservan.`)
            && intentar(async () => { await api(`entrenos/${editDia.dia.id}`, { metodo: "DELETE" }); setEditDia(null); onCambio(); })} />
      )}
    </div>
  );
}

// ── Historial ──
function Historial() {
  const [h, setH] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { api("entreno/historial").then(setH).catch((e) => setError(e.message)); }, []);
  if (!h) return error ? <p className="aviso" role="alert">{error}</p> : <p className="cargando">Cargando…</p>;
  const maxSem = Math.max(4, ...h.semanas.map((s) => s.dias));
  const maxMus = Math.max(1, ...h.musculos.map((m) => m.series));
  const constantes = h.semanas.filter((s) => s.dias >= 2).length;
  return (
    <div className="historial-entreno">
      <div className="cifras-grandes">
        <div><strong>{h.total}</strong><span>sesiones en total</span></div>
        <div><strong>{h.semana.gimnasio + h.semana.casa}</strong><span>días esta semana</span></div>
        <div><strong>{constantes}/12</strong><span>semanas con 2 o más</span></div>
      </div>
      <section className="tarjeta">
        <h2 className="tarjeta__titulo">Constancia</h2>
        <div className="columnas columnas--semanas" role="img" aria-label="Días de entreno por semana, últimas 12 semanas">
          {h.semanas.map((s) => <span key={s.desde} className={`columnas__col${s.dias >= 2 ? " es-bien" : ""}`} style={{ height: `${(s.dias / maxSem) * 100}%` }} title={`Semana del ${fechaCorta(s.desde)}: ${s.dias} días`} />)}
          <i className="columnas__objetivo" style={{ bottom: `${(2 / maxSem) * 100}%` }} />
        </div>
        <p className="leyenda"><span className="leyenda__linea" /> Mínimo de 2 días · últimas 12 semanas</p>
      </section>
      {h.musculos.length > 0 && (
        <section className="tarjeta">
          <h2 className="tarjeta__titulo">Series por músculo · 30 días</h2>
          <ul className="barras-h">{h.musculos.map((m) => <li key={m.musculo}><span className="barras-h__nombre">{mayus(m.musculo)}</span><span className="barra"><span style={{ width: `${(m.series / maxMus) * 100}%` }} /></span><span className="barras-h__cifra">{m.series}</span></li>)}</ul>
        </section>
      )}
      {h.mejores.length > 0 && (
        <section className="tarjeta">
          <h2 className="tarjeta__titulo">Mejores pesos</h2>
          <ul className="filas">{h.mejores.map((m) => <li key={m.nombre} className="fila"><span className="fila__texto"><span className="fila__nombre">{m.nombre}</span><span className="fila__sub">{fechaCorta(m.fecha)}</span></span><strong className="cifra-oro">{String(m.peso).replace(".", ",")} kg</strong></li>)}</ul>
        </section>
      )}
      <section className="tarjeta">
        <h2 className="tarjeta__titulo">Sesiones</h2>
        {h.sesiones.length ? (
          <ul className="historial">
            {h.sesiones.map((s) => (
              <li key={s.id}>
                <span className="historial__fecha">{fechaCorta(s.inicio)}</span>
                <span className="historial__nombre">{s.nombre}<small> {s.lugar === "casa" ? "en casa" : "en el gimnasio"}</small></span>
                <span className="historial__datos">{s.minutos} min · {s.series} series · {Math.round(s.volumen).toLocaleString("es-ES")} kg</span>
              </li>
            ))}
          </ul>
        ) : <p className="nota">Aquí aparecerán tus sesiones terminadas, con su duración, series y volumen.</p>}
      </section>
    </div>
  );
}

export default function Entreno() {
  const [p, setP] = usePestana("entreno", ["semana", "planes", "ejercicios", "historial"]);
  const [datos, setDatos] = useState(null);
  const [sesion, setSesion] = useState(undefined);
  const [error, setError] = useState("");

  const cargar = useCallback(async () => {
    try {
      const [d, a] = await Promise.all([api("planes"), api("sesiones/activa")]);
      setDatos(d); setSesion(a.sesion);
    } catch (x) { setError(x.message); }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);
  // Hoy puede pedir empezar un día concreto (#entreno?empezar=ID).
  useEffect(() => {
    const id = sessionStorage.getItem("empezar-entreno");
    if (id && sesion === null) { sessionStorage.removeItem("empezar-entreno"); empezar({ entreno_id: Number(id) }); }
  }, [sesion]); // eslint-disable-line react-hooks/exhaustive-deps

  const empezar = async (cuerpo) => {
    try { setSesion(await api("sesiones", { metodo: "POST", cuerpo })); window.scrollTo(0, 0); } catch (x) { setError(x.message); }
  };

  if (sesion) return <SesionViva inicial={sesion} onSalir={() => { setSesion(null); cargar(); }} />;

  return (
    <div className="entreno">
      <header className="cabecera-zona"><h1 className="titulo-zona">Entreno</h1></header>
      <Pestanas etiqueta="Secciones de entreno" valor={p} onCambiar={setP}
        opciones={[["semana", "Esta semana"], ["planes", "Planes"], ["ejercicios", "Ejercicios"], ["historial", "Historial"]]} />
      {error && <p className="aviso" role="alert">{error}</p>}
      {!datos && !error && <p className="cargando">Cargando…</p>}
      {datos && p === "semana" && <EstaSemana datos={datos} onEmpezar={empezar} onIrPlanes={() => setP("planes")} />}
      {datos && p === "planes" && <Planes datos={datos} onCambio={cargar} onEmpezar={empezar} />}
      {p === "ejercicios" && <Biblioteca />}
      {p === "historial" && <Historial />}
    </div>
  );
}
