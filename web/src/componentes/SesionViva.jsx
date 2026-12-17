import { Fragment, useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { Hoja } from "./Editor.jsx";
import Biblioteca, { Miniatura } from "./Biblioteca.jsx";
import { IconoCheck, IconoMas, IconoPapelera, IconoCerrar } from "./Iconos.jsx";

const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, "0")}`;

function pitido() {
  try {
    const ctx = new AudioContext();
    [0, 0.22].forEach((t) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.18);
      o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.2);
    });
  } catch { /* sin audio */ }
}

// Descanso con hora de fin absoluta: sigue bien aunque el móvil congele la pestaña un rato.
function Descanso({ fin, total, onCambiar, onTerminar }) {
  const [ahora, setAhora] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setAhora(Date.now()), 250); return () => clearInterval(t); }, []);
  const queda = Math.ceil((fin - ahora) / 1000);
  const avisado = useRef(false);
  // El servidor avisa al terminar (llega con el móvil bloqueado); si lo saltas antes, se cancela.
  const finRef = useRef(fin);
  useEffect(() => { finRef.current = fin; api("avisos/descanso", { metodo: "POST", cuerpo: { segundos: Math.round((fin - Date.now()) / 1000) } }).catch(() => {}); }, [fin]);
  useEffect(() => () => { if (Date.now() < finRef.current - 1000) api("avisos/descanso", { metodo: "DELETE" }).catch(() => {}); }, []);
  useEffect(() => {
    if (queda <= 0 && !avisado.current) {
      avisado.current = true;
      navigator.vibrate?.([200, 100, 200]);
      pitido();
      const t = setTimeout(onTerminar, 1500);
      return () => clearTimeout(t);
    }
  }, [queda, onTerminar]);
  const pct = Math.max(0, Math.min(1, (fin - ahora) / (total * 1000)));
  return (
    <div className="descanso" role="timer" aria-live="off" aria-label={`Descanso: quedan ${mmss(queda)}`}>
      <span className="descanso__barra" style={{ transform: `scaleX(${pct})` }} aria-hidden="true" />
      <button type="button" className="boton boton--pequeno" onClick={() => onCambiar(-15)}>−15 s</button>
      <span className="descanso__tiempo">{queda > 0 ? mmss(queda) : "¡Vamos!"}</span>
      <button type="button" className="boton boton--pequeno" onClick={() => onCambiar(15)}>+15 s</button>
      <button type="button" className="redondo redondo--claro" onClick={onTerminar} aria-label="Saltar descanso"><IconoCerrar size={18} /></button>
    </div>
  );
}

function CampoNumero({ valor, onGuardar, etiqueta, paso = "any", sufijo }) {
  const [v, setV] = useState(valor ?? "");
  useEffect(() => { setV(valor ?? ""); }, [valor]);
  return (
    <label className="campo-serie">
      <input type="number" inputMode="decimal" step={paso} min="0" value={v} aria-label={etiqueta}
        onChange={(e) => setV(e.target.value)} onFocus={(e) => e.target.select()}
        onBlur={() => { if (String(v) !== String(valor ?? "")) onGuardar(v === "" ? null : Number(v)); }} />
      {sufijo && <span aria-hidden="true">{sufijo}</span>}
    </label>
  );
}

// Calentamiento para pesos de verdad: series de aproximación al 40 %, 60 % y 80 % (redondeadas a 2,5 kg).
function Calentamiento({ peso }) {
  if (peso < 40) return null;
  const r = (f) => Math.max(20, Math.round((peso * f) / 2.5) * 2.5);
  const pasos = [[r(0.4), 8], [r(0.6), 5], [r(0.8), 3]].filter(([p], i, a) => i === 0 || p > a[i - 1][0]);
  return (
    <details className="calentamiento">
      <summary>Calentamiento</summary>
      <p>{pasos.map(([p, n]) => `${String(p).replace(".", ",")}×${n}`).join("  ·  ")}<small> antes de tus series, sin descanso largo</small></p>
    </details>
  );
}

function Bloque({ b, onSerie, onMarcar, onAnadir, onQuitar }) {
  const anterior = b.anterior.length ? b.anterior.map((s) => `${s.peso ?? 0}×${s.reps ?? 0}`).join("  ") : null;
  const sg = b.sugerencia;
  return (
    <section className="bloque" aria-label={b.nombre}>
      <header className="bloque__cabecera">
        <Miniatura ruta={b.imagen} nombre={b.nombre} />
        <div>
          <h3>{b.nombre}</h3>
          <p className="nota">{sg ? sg.texto : anterior ? `La última vez: ${anterior}` : "Primera vez con este ejercicio"}</p>
          {!sg && !anterior && b.series.some((x) => x.peso) && <p className="consejo consejo--orientativo">Peso orientativo: cámbialo por lo que de verdad puedas mover y desde la próxima vez partirá de ahí.</p>}
          {sg?.consejo && <p className={`consejo consejo--${sg.tipo}`}>{sg.consejo}</p>}
          <Calentamiento peso={Math.max(0, ...b.series.map((x) => x.peso || 0))} />
        </div>
        <button type="button" className="redondo redondo--claro" onClick={onQuitar} aria-label={`Quitar ${b.nombre} de la sesión`}><IconoPapelera size={18} /></button>
      </header>
      <table className="series">
        <thead><tr><th scope="col">Serie</th><th scope="col">Peso</th><th scope="col">Reps</th><th scope="col"><span className="solo-lector">Hecha</span></th></tr></thead>
        <tbody>
          {b.series.map((s) => (
            <tr key={s.id} className={s.hecha ? "es-hecha" : ""}>
              <th scope="row">{s.n}{s.reps_objetivo && <small> {s.reps_objetivo}</small>}</th>
              <td><CampoNumero valor={s.peso} etiqueta={`Serie ${s.n}: peso en kg`} sufijo="kg" onGuardar={(peso) => onSerie(s, { peso })} /></td>
              <td><CampoNumero valor={s.reps} paso="1" etiqueta={`Serie ${s.n}: repeticiones`} onGuardar={(reps) => onSerie(s, { reps })} /></td>
              <td>
                <button type="button" className={`sello sello--boton${s.hecha ? " es-hecho" : ""}`} aria-pressed={s.hecha}
                  aria-label={`Serie ${s.n} ${s.hecha ? "hecha" : "por hacer"}`} onClick={() => onMarcar(s)}>
                  {s.hecha && <IconoCheck size={16} />}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" className="enlace" onClick={onAnadir}>Añadir serie</button>
    </section>
  );
}

function Resumen({ r, onCerrar }) {
  return (
    <Hoja titulo="Sesión terminada" onCerrar={onCerrar}>
      <div className="resumen">
        <p className="resumen__nombre">{r.nombre}, {r.lugar === "casa" ? "en casa" : "en el gimnasio"}</p>
        <div className="records">
          <div><span className="records__cifra">{r.minutos}</span><span>minutos</span></div>
          <div><span className="records__cifra">{r.series}</span><span>{r.series === 1 ? "serie" : "series"} en {r.ejercicios} {r.ejercicios === 1 ? "ejercicio" : "ejercicios"}</span></div>
          <div><span className="records__cifra">{r.volumen.toLocaleString("es-ES")}</span><span>kg de volumen</span></div>
        </div>
        {r.records.length > 0 && (
          <section className="laureles">
            <h3 className="subtitulo">Récords nuevos</h3>
            <ul>{r.records.map((x) => <li key={x.ejercicio}><strong>{x.ejercicio}</strong>: {x.tipo} {x.valor} kg (antes {x.antes} kg)</li>)}</ul>
          </section>
        )}
        <footer className="formulario__pie"><button type="button" className="boton boton--primario" onClick={onCerrar}>Cerrar</button></footer>
      </div>
    </Hoja>
  );
}

export default function SesionViva({ inicial, onSalir }) {
  const [s, setS] = useState(inicial);
  const [descanso, setDescanso] = useState(null); // { fin, total }
  const [anadiendo, setAnadiendo] = useState(false);
  const [resumen, setResumen] = useState(null);
  const [error, setError] = useState("");
  const [ahora, setAhora] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setAhora(Date.now()), 15000); return () => clearInterval(t); }, []);
  const minutos = Math.max(0, Math.floor((ahora - new Date(s.inicio.replace(" ", "T"))) / 60000));

  // Los cambios van en fila: así el último que llega es el último que hiciste.
  const cola = useRef(Promise.resolve());
  const hacer = (llamada) => {
    cola.current = cola.current.then(async () => { try { setError(""); setS(await llamada()); } catch (e) { setError(e.message); } });
    return cola.current;
  };
  const editar = (serie, cambios) => hacer(() => api(`series/${serie.id}`, { metodo: "PUT", cuerpo: cambios }));
  const marcar = (serie) => {
    const hecha = !serie.hecha;
    hacer(() => api(`series/${serie.id}`, { metodo: "PUT", cuerpo: { hecha } }));
    if (hecha && serie.descanso > 0) setDescanso({ inicio: Date.now(), fin: Date.now() + serie.descanso * 1000, total: serie.descanso });
  };

  const terminar = async () => {
    if (!window.confirm("¿Terminar la sesión? Las series sin marcar no se guardan.")) return;
    try { setResumen(await api(`sesiones/${s.id}/terminar`, { metodo: "POST" })); } catch (e) { setError(e.message); }
  };
  const descartar = async () => {
    if (!window.confirm("¿Descartar esta sesión? Se borra entera.")) return;
    try { await api(`sesiones/${s.id}`, { metodo: "DELETE" }); onSalir(); } catch (e) { setError(e.message); }
  };

  const hechas = s.bloques.reduce((a, b) => a + b.series.filter((x) => x.hecha).length, 0);
  const total = s.bloques.reduce((a, b) => a + b.series.length, 0);

  return (
    <div className="sesion">
      <header className="sesion__cabecera">
        <div>
          <h1 className="titulo-zona">{s.nombre}</h1>
          <p className="nota">{minutos} min, {hechas} de {total} series, {s.lugar === "casa" ? "en casa" : "en el gimnasio"}</p>
        </div>
        <div className="botones">
          <button type="button" className="boton" onClick={descartar}>Descartar</button>
          <button type="button" className="boton boton--primario" onClick={terminar}>Terminar</button>
        </div>
      </header>
      {error && <p className="aviso" role="alert">{error}</p>}
      {s.descarga && <p className="consejo consejo--descarga">Semana de descarga: pesos al 60 % y una serie menos. Muévelos con buena técnica y sin llegar al fallo.</p>}

      <div className="bloques">
        {s.bloques.map((b, i) => (
          <Fragment key={b.bloque}>
          {b.grupo && b.grupo !== s.bloques[i - 1]?.grupo && (
            <h2 className={`grupo-sesion${/^superserie/i.test(b.grupo) ? " grupo-sesion--superserie" : ""}`}>{b.grupo}
              {/^superserie/i.test(b.grupo) && <small> · alterna los dos ejercicios sin descanso entre ellos</small>}</h2>
          )}
          <Bloque b={b} onSerie={editar} onMarcar={marcar}
            onAnadir={() => hacer(() => api(`sesiones/${s.id}/bloques/${b.bloque}/series`, { metodo: "POST" }))}
            onQuitar={() => window.confirm(`¿Quitar ${b.nombre} de esta sesión?`) && hacer(() => api(`sesiones/${s.id}/bloques/${b.bloque}`, { metodo: "DELETE" }))} />
          </Fragment>
        ))}
        {!s.bloques.length && <div className="vacio"><p>Añade el primer ejercicio de la sesión.</p></div>}
        <button type="button" className="boton boton--ancho" onClick={() => setAnadiendo(true)}><IconoMas size={18} /> Añadir ejercicio</button>
      </div>

      {descanso && <Descanso key={descanso.inicio} fin={descanso.fin} total={descanso.total} onTerminar={() => setDescanso(null)}
        onCambiar={(d) => setDescanso((x) => ({ ...x, fin: Math.max(Date.now(), x.fin + d * 1000), total: Math.max(15, x.total + d) }))} />}

      {anadiendo && (
        <Hoja titulo="Añadir ejercicio" onCerrar={() => setAnadiendo(false)}>
          <Biblioteca elegidos={s.bloques.map((b) => b.ejercicio_id)}
            onElegir={(e) => { setAnadiendo(false); hacer(() => api(`sesiones/${s.id}/ejercicios`, { metodo: "POST", cuerpo: { ejercicio_id: e.id } })); }} />
        </Hoja>
      )}
      {resumen && <Resumen r={resumen} onCerrar={() => { setResumen(null); onSalir(); }} />}
    </div>
  );
}
