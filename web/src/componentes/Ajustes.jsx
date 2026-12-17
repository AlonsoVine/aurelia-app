import { useEffect, useState } from "react";
import { api } from "../api.js";
import { guardarTema, temaGuardado } from "../tema.js";
import { activarAvisos, desactivarAvisos, estadoAvisos, esIOS, instalada } from "../push.js";
import { Perfil, Datos } from "./Perfil.jsx";
import { IconoCampana } from "./Iconos.jsx";

const TEXTO_AVISOS = {
  activo: "Activados en este dispositivo.",
  inactivo: "Desactivados en este dispositivo.",
  bloqueado: "El navegador los tiene bloqueados. Permítelos en los ajustes del sitio y vuelve aquí.",
  "no-soportado": "Este navegador no admite avisos.",
};

function Avisos() {
  const [estado, setEstado] = useState("cargando");
  const [msg, setMsg] = useState("");
  useEffect(() => { estadoAvisos().then(setEstado).catch(() => setEstado("no-soportado")); }, []);
  const iosSinInstalar = esIOS() && !instalada();
  const accion = async (fn) => { setMsg(""); try { setEstado(await fn()); } catch (e) { setMsg(e.message); } };
  return (
    <section className="tarjeta" aria-labelledby="t-avisos">
      <h2 id="t-avisos" className="tarjeta__titulo"><IconoCampana /> Avisos</h2>
      {iosSinInstalar ? (
        <p>En iPhone, los avisos funcionan con Aurelia instalada: pulsa Compartir y luego «Añadir a pantalla de inicio», y ábrela desde su icono.</p>
      ) : (
        <>
          <p>{TEXTO_AVISOS[estado] || "Comprobando…"}</p>
          <div className="botones">
            {estado === "inactivo" && <button type="button" className="boton boton--primario" onClick={() => accion(activarAvisos)}>Activar avisos</button>}
            {estado === "activo" && (
              <>
                <button type="button" className="boton" onClick={async () => {
                  const r = await api("push/prueba", { metodo: "POST" }).catch((e) => ({ error: e.message }));
                  setMsg(r.error || (r.enviados ? "Aviso de prueba enviado." : "No hay dispositivos suscritos."));
                }}>Enviar uno de prueba</button>
                <button type="button" className="boton" onClick={() => accion(desactivarAvisos)}>Desactivar</button>
              </>
            )}
          </div>
        </>
      )}
      {msg && <p className="nota" role="status">{msg}</p>}
      <ResumenNoche />
      <AvisoEntreno />
      <AvisoInforme />
    </section>
  );
}

function ResumenNoche() {
  const [r, setR] = useState(null);
  const [msg, setMsg] = useState("");
  useEffect(() => { api("avisos/resumen-noche").then(setR).catch(() => {}); }, []);
  if (!r) return null;
  const guardar = async (cambio) => {
    const nuevo = { ...r, ...cambio };
    setR(nuevo);
    try { await api("avisos/resumen-noche", { metodo: "PUT", cuerpo: { activo: nuevo.activo, hora: nuevo.hora } }); } catch (e) { setMsg(e.message); }
  };
  return (
    <div className="resumen-noche">
      <label className="interruptor">
        <input type="checkbox" checked={r.activo} onChange={(e) => guardar({ activo: e.target.checked })} />
        <span>Resumen de la noche</span>
      </label>
      <p className="nota">Un aviso con lo que te queda del día: hábitos sin marcar, proteína y calorías.</p>
      {r.activo && (
        <div className="resumen-noche__fila">
          <label className="campo campo--linea"><span>A las</span><input type="time" value={r.hora} onChange={(e) => e.target.value && guardar({ hora: e.target.value })} /></label>
          <button type="button" className="boton boton--pequeno" onClick={async () => {
            const x = await api("avisos/resumen-noche/probar", { metodo: "POST" }).catch((e) => ({ error: e.message }));
            setMsg(x.error || (x.enviados ? "Enviado: así llegará esta noche." : "No hay dispositivos con avisos activados."));
          }}>Probar ahora</button>
        </div>
      )}
      {msg && <p className="nota" role="status">{msg}</p>}
    </div>
  );
}

const DIAS_SEMANA = [[1, "L"], [2, "M"], [3, "X"], [4, "J"], [5, "V"], [6, "S"], [0, "D"]];
function AvisoEntreno() {
  const [r, setR] = useState(null);
  useEffect(() => { api("avisos/entreno").then(setR).catch(() => {}); }, []);
  if (!r) return null;
  const guardar = (cambio) => { const n = { ...r, ...cambio }; setR(n); api("avisos/entreno", { metodo: "PUT", cuerpo: n }).catch(() => {}); };
  return (
    <div className="resumen-noche">
      <label className="interruptor">
        <input type="checkbox" checked={r.activo} onChange={(e) => guardar({ activo: e.target.checked })} />
        <span>Recordarme el entreno</span>
      </label>
      <p className="nota">Esos días, si aún no has entrenado, te dice qué día de tu plan toca, con un botón para empezar.</p>
      {r.activo && (
        <div className="resumen-noche__fila">
          <div className="chips" role="group" aria-label="Días de entreno">
            {DIAS_SEMANA.map(([d, l]) => (
              <button key={d} type="button" className={`chip chip--dia${r.dias.includes(d) ? " es-activo" : ""}`} aria-pressed={r.dias.includes(d)}
                onClick={() => guardar({ dias: r.dias.includes(d) ? r.dias.filter((x) => x !== d) : [...r.dias, d] })}>{l}</button>
            ))}
          </div>
          <label className="campo campo--linea"><span>A las</span><input type="time" value={r.hora} onChange={(e) => e.target.value && guardar({ hora: e.target.value })} /></label>
        </div>
      )}
    </div>
  );
}

function AvisoInforme() {
  const [r, setR] = useState(null);
  const [msg, setMsg] = useState("");
  useEffect(() => { api("avisos/informe").then(setR).catch(() => {}); }, []);
  if (!r) return null;
  const guardar = (cambio) => { const n = { ...r, ...cambio }; setR(n); api("avisos/informe", { metodo: "PUT", cuerpo: n }).catch(() => {}); };
  return (
    <div className="resumen-noche">
      <label className="interruptor">
        <input type="checkbox" checked={r.activo} onChange={(e) => guardar({ activo: e.target.checked })} />
        <span>Informe de la semana</span>
      </label>
      <p className="nota">Hábitos, peso, entreno y comida de los últimos 7 días. También lo tienes en Progreso.</p>
      {r.activo && (
        <div className="resumen-noche__fila">
          <label className="campo campo--linea"><span>El</span>
            <select value={r.dia} onChange={(e) => guardar({ dia: Number(e.target.value) })}>
              {[[0, "domingo"], [1, "lunes"], [5, "viernes"], [6, "sábado"]].map(([d, n]) => <option key={d} value={d}>{n}</option>)}
            </select></label>
          <label className="campo campo--linea"><span>a las</span><input type="time" value={r.hora} onChange={(e) => e.target.value && guardar({ hora: e.target.value })} /></label>
          <button type="button" className="boton boton--pequeno" onClick={async () => {
            const x = await api("avisos/informe/probar", { metodo: "POST" }).catch((e) => ({ error: e.message }));
            setMsg(x.error || (x.enviados ? "Enviado." : "No hay dispositivos con avisos activados."));
          }}>Probar</button>
        </div>
      )}
      {msg && <p className="nota" role="status">{msg}</p>}
    </div>
  );
}

function Instalar() {
  if (instalada()) return null;
  return (
    <section className="tarjeta" aria-labelledby="t-instalar">
      <h2 id="t-instalar" className="tarjeta__titulo">Instalar en el móvil</h2>
      <p>{esIOS()
        ? "En Safari, pulsa Compartir y luego «Añadir a pantalla de inicio»."
        : "En Chrome, abre el menú y elige «Instalar aplicación» o «Añadir a pantalla de inicio»."}</p>
    </section>
  );
}

function Tema() {
  const [t, setT] = useState(temaGuardado());
  const OPC = [["oscuro", "Pórfido (oscuro)"], ["claro", "Mármol (claro)"], ["auto", "Como el móvil"]];
  return (
    <section className="tarjeta" aria-labelledby="t-tema">
      <h2 id="t-tema" className="tarjeta__titulo">Aspecto</h2>
      <div className="chips" role="group" aria-label="Tema">
        {OPC.map(([v, n]) => <button key={v} type="button" className={`chip${t === v ? " es-activo" : ""}`} aria-pressed={t === v} onClick={() => { setT(v); guardarTema(v); }}>{n}</button>)}
      </div>
      <p className="nota">Se guarda en este dispositivo.</p>
    </section>
  );
}

function Preferencias() {
  const [pref, setPref] = useState(null);
  const [prog, setProg] = useState(null);
  const [msg, setMsg] = useState("");
  useEffect(() => { Promise.all([api("preferencias"), api("progresion")]).then(([a, b]) => { setPref(a); setProg(b); }).catch((e) => setMsg(e.message)); }, []);
  if (!pref || !prog) return msg ? <p className="aviso">{msg}</p> : null;
  const guardarPref = async (hoy_comidas) => { setPref({ ...pref, hoy_comidas }); try { setPref(await api("preferencias", { metodo: "PUT", cuerpo: { hoy_comidas } })); } catch (e) { setMsg(e.message); } };
  const guardarProg = async (cambios) => {
    const p = { ...prog, ...cambios }; setProg(p);
    try { setProg(await api("progresion", { metodo: "PUT", cuerpo: p })); setMsg(""); } catch (e) { setMsg(e.message); }
  };
  return (
    <>
      <section className="tarjeta" aria-labelledby="t-hoy-comidas">
        <h2 id="t-hoy-comidas" className="tarjeta__titulo">Comidas en Hoy</h2>
        <p className="nota">Cómo apuntas desayuno, comida, cena y picoteo desde la pantalla de Hoy.</p>
        <div className="opciones-tarjeta" role="radiogroup" aria-label="Comidas en Hoy">
          {[["sugerencias", "Mis platos a un toque", "Cada comida te enseña tus platos habituales de esa hora."], ["boton", "Botón «Añadir»", "Un hueco limpio por comida; al tocar eliges plato, foto o alimento."]].map(([v, t, d]) => (
            <button key={v} type="button" role="radio" aria-checked={pref.hoy_comidas === v} className={`opcion${pref.hoy_comidas === v ? " es-activa" : ""}`} onClick={() => guardarPref(v)}>
              <strong>{t}</strong><span>{d}</span>
            </button>
          ))}
        </div>
      </section>
      <section className="tarjeta" aria-labelledby="t-progresion">
        <h2 id="t-progresion" className="tarjeta__titulo">Progresión del entreno</h2>
        <label className="interruptor">
          <input type="checkbox" checked={prog.activa} onChange={(e) => guardarProg({ activa: e.target.checked })} />
          <span>Proponerme cuándo subir peso</span>
        </label>
        <p className="nota">Si completas todas las series y repeticiones, te propone subir; si llevas semanas con el mismo peso, te avisa.</p>
        {prog.activa && (
          <div className="fila-campos">
            <label className="campo"><span>Subir de</span>
              <select value={prog.incremento} onChange={(e) => guardarProg({ incremento: Number(e.target.value) })}>
                {[1, 1.25, 2, 2.5, 5].map((n) => <option key={n} value={n}>{String(n).replace(".", ",")} kg</option>)}
              </select></label>
            <label className="campo"><span>Avisar tras</span>
              <select value={prog.semanas} onChange={(e) => guardarProg({ semanas: Number(e.target.value) })}>
                {[2, 3, 4, 5, 6, 8].map((n) => <option key={n} value={n}>{n} semanas igual</option>)}
              </select></label>
          </div>
        )}
        <label className="campo"><span>Semana de descarga</span>
          <select value={prog.descarga || 0} onChange={(e) => guardarProg({ descarga: Number(e.target.value) })}>
            <option value={0}>Nunca</option>
            {[4, 5, 6, 8].map((n) => <option key={n} value={n}>Cada {n} semanas</option>)}
          </select></label>
        <p className="nota">Esa semana los pesos bajan un 40 % y cada ejercicio lleva una serie menos, para recuperar y volver más fuerte.</p>
        {msg && <p className="aviso">{msg}</p>}
      </section>
    </>
  );
}

// Dominadas de la barra de casa: si salen en Hoy, el mínimo diario y los botones de serie rápida.
function Dominadas() {
  const [a, setA] = useState(null);
  const [rapidas, setRapidas] = useState("");
  const [msg, setMsg] = useState("");
  useEffect(() => { api("dominadas/ajustes").then((x) => { setA(x); setRapidas(x.rapidas.join(", ")); }).catch(() => {}); }, []);
  if (!a) return null;
  const guardar = async (cambio) => {
    const n = { ...a, ...cambio }; setA(n);
    try { const r = await api("dominadas/ajustes", { metodo: "PUT", cuerpo: n }); setA(r); setRapidas(r.rapidas.join(", ")); setMsg(""); }
    catch (e) { setMsg(e.message); }
  };
  const leerRapidas = () => guardar({ rapidas: rapidas.split(/[\s,;+]+/).filter(Boolean).map(Number) });
  return (
    <section className="tarjeta" aria-labelledby="t-dominadas-aj">
      <h2 id="t-dominadas-aj" className="tarjeta__titulo">Dominadas</h2>
      <label className="interruptor">
        <input type="checkbox" checked={a.activo} onChange={(e) => guardar({ activo: e.target.checked })} />
        <span>Mostrarlas en Hoy</span>
      </label>
      {a.activo && (
        <div className="fila-campos">
          <label className="campo"><span>Mínimo diario</span>
            <input type="number" inputMode="numeric" min="1" max="500" value={a.meta}
              onChange={(e) => setA({ ...a, meta: e.target.value })} onBlur={() => guardar({ meta: Number(a.meta) })} /></label>
          <label className="campo"><span>Series rápidas (una o dos)</span>
            <input type="text" inputMode="numeric" value={rapidas} placeholder="10, 15"
              onChange={(e) => setRapidas(e.target.value)} onBlur={leerRapidas} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} /></label>
        </div>
      )}
      <p className="nota">Los botones de serie rápida apuntan esa serie de un toque; para otra cantidad está el hueco «Otra». Cada día que llegas al mínimo suma XP de Fortaleza.</p>
      {msg && <p className="aviso" role="alert">{msg}</p>}
    </section>
  );
}

// Peso: cada cuánto toca pesarse y el aviso de la mañana.
function Peso() {
  const [p, setP] = useState(null);
  useEffect(() => { api("avisos/peso").then(setP).catch(() => {}); }, []);
  if (!p) return null;
  const guardar = (cambio) => { const n = { ...p, ...cambio }; setP(n); api("avisos/peso", { metodo: "PUT", cuerpo: n }).catch(() => {}); };
  return (
    <section className="tarjeta" aria-labelledby="t-peso-aj">
      <h2 id="t-peso-aj" className="tarjeta__titulo">Pesarse</h2>
      <div className="chips" role="group" aria-label="Cada cuánto toca pesarse">
        {[[7, "Cada semana"], [14, "Cada 2 semanas"], [30, "Cada mes"], [60, "Cada 2 meses"]].map(([d, n]) => (
          <button key={d} type="button" className={`chip${p.cada === d ? " es-activo" : ""}`} aria-pressed={p.cada === d} onClick={() => guardar({ cada: d })}>{n}</button>
        ))}
      </div>
      <p className="nota">Cuando toca, el peso sale destacado al final de Hoy hasta que lo apuntes. Puedes pesarte antes cuando quieras.</p>
      <label className="interruptor">
        <input type="checkbox" checked={p.aviso} onChange={(e) => guardar({ aviso: e.target.checked })} />
        <span>Avisarme cada mañana mientras toque</span>
      </label>
      {p.aviso && (
        <div className="resumen-noche__fila">
          <label className="campo campo--linea"><span>A las</span><input type="time" value={p.hora} onChange={(e) => e.target.value && guardar({ hora: e.target.value })} /></label>
        </div>
      )}
    </section>
  );
}

export default function Ajustes() {
  return (
    <div className="ajustes">
      <header className="cabecera-zona">
        <h1 className="titulo-zona">Ajustes</h1>
      </header>
      <Perfil />
      <Tema />
      <Preferencias />
      <Dominadas />
      <Peso />
      <Avisos />
      <Datos />
      <Instalar />
      <p className="nota ajustes__nota">Tus rutinas, suplementos y hábitos se editan ahora en la sección Rutinas.</p>
      <p className="ajustes__firma">Hecha por <a href="https://alonsovine.com" target="_blank" rel="noopener">Alonso Viñé</a> · <a href="https://github.com/AlonsoVine/aurelia-app" target="_blank" rel="noopener">código abierto</a></p>
    </div>
  );
}
