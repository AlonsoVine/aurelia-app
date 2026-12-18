import { useCallback, useEffect, useRef, useState } from "react";
import { api, ErrorApi, marcar, vaciarCola } from "../api.js";
import { hoyLocal, mover, titularFecha, inicialDe, useSeguirHoy, romano } from "../fechas.js";
import Corona from "./Corona.jsx";
import { EntrenoHoy, ComidasHoy, PesoRapido, Dominadas } from "./HoyExtra.jsx";
import { SuenoHoy } from "./Sueno.jsx";
import { useSecciones } from "../secciones.js";
import { IconoCheck, IconoIzq, IconoDer, IconoMas, IconoMenos, IconoFuego } from "./Iconos.jsx";

export const MOMENTOS = [
  { id: "manana", nombre: "Mañana" },
  { id: "tarde", nombre: "Tarde" },
  { id: "noche", nombre: "Noche" },
  { id: "cualquiera", nombre: "Durante el día" },
];

const hecho = (h, cantidad) => cantidad != null && cantidad >= (h.meta ?? 1);

function Sello({ activo }) {
  return <span className={`sello${activo ? " es-hecho" : ""}`} aria-hidden="true">{activo && <IconoCheck size={16} />}</span>;
}

function Subtexto({ h }) {
  const partes = [];
  if (h.dosis) partes.push(h.dosis);
  if (h.existencias != null) partes.push(h.existencias <= (h.aviso_existencias ?? 7) ? `quedan ${h.existencias}, repón pronto` : `quedan ${h.existencias}`);
  if (h.hora_aviso) partes.unshift(h.hora_aviso);
  if (h.veces_semana) partes.push(`${h.veces_semana} veces por semana`);
  if (!partes.length) return null;
  const bajo = h.existencias != null && h.existencias <= (h.aviso_existencias ?? 7);
  return <span className={`tarea__sub${bajo ? " es-aviso" : ""}`}>{partes.join(", ")}</span>;
}

function TareaSiNo({ h, onCambiar }) {
  return (
    <li>
      <button type="button" className={`tarea${h.hecho ? " es-hecha" : ""}`} aria-pressed={h.hecho} onClick={() => onCambiar(h, h.hecho ? 0 : 1)}>
        <Sello activo={h.hecho} />
        <span className="tarea__texto">
          <span className="tarea__nombre">{h.nombre}</span>
          <Subtexto h={h} />
        </span>
      </button>
    </li>
  );
}

function TareaCantidad({ h, onCambiar }) {
  const valor = h.cantidad ?? 0;
  const grande = h.meta > 50;
  const paso = grande ? Math.pow(10, Math.max(0, Math.floor(Math.log10(h.meta)) - 1)) : 1;
  const [editando, setEditando] = useState(false);
  const [borrador, setBorrador] = useState("");
  const pct = Math.min(100, (valor / h.meta) * 100);
  const fmt = (n) => n.toLocaleString("es-ES");
  return (
    <li className={`tarea tarea--cantidad${h.hecho ? " es-hecha" : ""}`}>
      <Sello activo={h.hecho} />
      <span className="tarea__texto">
        <span className="tarea__nombre">{h.nombre}</span>
        {editando ? (
          <form className="tarea__editar" onSubmit={(e) => { e.preventDefault(); onCambiar(h, Number(borrador) || 0); setEditando(false); }}>
            <input type="number" inputMode="decimal" min="0" autoFocus value={borrador} onChange={(e) => setBorrador(e.target.value)}
              aria-label={`${h.nombre}: cantidad de hoy`} />
            <button type="submit" className="boton boton--pequeno">Guardar</button>
          </form>
        ) : (
          <button type="button" className="tarea__valor" onClick={() => { setBorrador(String(valor || "")); setEditando(true); }}>
            {fmt(valor)} de {fmt(h.meta)} {h.unidad}
          </button>
        )}
        <span className="barra" aria-hidden="true"><span style={{ width: `${pct}%` }} /></span>
      </span>
      <span className="pasos">
        <button type="button" className="redondo" aria-label={`Quitar ${fmt(paso)} a ${h.nombre}`} disabled={valor <= 0}
          onClick={() => onCambiar(h, Math.max(0, valor - paso))}><IconoMenos size={18} /></button>
        <button type="button" className="redondo" aria-label={`Sumar ${fmt(paso)} a ${h.nombre}`}
          onClick={() => onCambiar(h, valor + paso)}><IconoMas size={18} /></button>
      </span>
    </li>
  );
}

const Tarea = ({ h, onCambiar }) => (h.meta ? <TareaCantidad h={h} onCambiar={onCambiar} /> : <TareaSiNo h={h} onCambiar={onCambiar} />);

function Rutina({ rutina, pasos, onCambiar, onTodo }) {
  const hechos = pasos.filter((p) => p.hecho).length;
  const completa = hechos === pasos.length;
  return (
    <section className={`rutina${completa ? " es-completa" : ""}`} aria-label={rutina.nombre}>
      <header className="rutina__cabecera">
        <h3>{rutina.nombre}</h3>
        <span className="rutina__cuenta">{hechos} de {pasos.length}</span>
        {!completa && <button type="button" className="enlace" onClick={() => onTodo(pasos)}>Marcar todo</button>}
      </header>
      <ol className="lista lista--pasos">
        {pasos.map((p) => <Tarea key={p.id} h={p} onCambiar={onCambiar} />)}
      </ol>
    </section>
  );
}

function Semana({ semana, fecha, onIr }) {
  return (
    <ol className="semana" aria-label="Esta semana, de lunes a domingo">
      {semana.map((d) => {
        const pct = d.total ? d.hechos / d.total : 0;
        return (
          <li key={d.fecha}>
            <button type="button" className={`semana__dia${d.fecha === fecha ? " es-actual" : ""}${d.completo ? " es-completo" : ""}`}
              onClick={() => onIr(d.fecha)} disabled={d.futuro} aria-label={d.futuro ? `${d.fecha}: aún no ha llegado` : `${d.fecha}: ${d.hechos} de ${d.total}`}>
              <span className="semana__columna"><span style={{ height: `${Math.round(pct * 100)}%` }} /></span>
              <span className="semana__inicial">{inicialDe(d.fecha)}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

// Una línea bajo la fecha: la racha y el rango, con lo que falta para el siguiente. El desglose está en Progreso.
function Estado({ racha, juego, onIr }) {
  const fmt = (n) => Number(n).toLocaleString("es-ES");
  return (
    <button type="button" className="estado-dia" onClick={() => { localStorage.setItem("pestana-progreso", "honores"); onIr?.("progreso"); }}>
      {racha != null && <span className={`estado-dia__racha${racha ? "" : " es-cero"}`}><IconoFuego size={15} />{racha ? `${racha} ${racha === 1 ? "día" : "días"} de racha` : "Empieza la racha hoy"}</span>}
      {juego && <span className="estado-dia__rango">{juego.rango} {romano(juego.nivel)}{juego.siguiente ? `, ${fmt(juego.faltan_xp)} XP para ${juego.siguiente}` : ""}</span>}
    </button>
  );
}

function Resumen({ r, onIr }) {
  if (!r || !(r.comida || r.entreno || r.peso)) return null;
  const quedan = !r.comida ? null : r.comida.objetivo_kcal ? Math.round(r.comida.objetivo_kcal - r.comida.kcal) : null;
  const fmt = (n, d = 0) => Number(n).toLocaleString("es-ES", { maximumFractionDigits: d });
  return (
    <ul className="resumen-dia" aria-label="El resto de tu día">
      {r.comida && <li><button type="button" onClick={() => onIr("comida")}>
        <span className="resumen-dia__eti">Comida</span>
        <span className={`resumen-dia__cifra${quedan < 0 ? " es-pasado" : ""}`}>{quedan == null ? "—" : fmt(Math.abs(quedan))}</span>
        <span className="resumen-dia__sub">{quedan == null ? "sin objetivo" : quedan >= 0 ? "kcal quedan" : "kcal de más"}</span>
      </button></li>}
      {r.entreno && <li><button type="button" onClick={() => onIr("entreno")}>
        <span className="resumen-dia__eti">Gimnasio</span>
        <span className={`resumen-dia__cifra${r.entreno.gimnasio_semana >= 2 ? " es-bien" : ""}`}>{r.entreno.gimnasio_semana}<small> de 2-3</small></span>
        <span className="resumen-dia__sub">esta semana{r.entreno.casa_semana ? `, +${r.entreno.casa_semana} en casa` : ""}</span>
      </button></li>}
      <li><button type="button" onClick={() => { localStorage.setItem("pestana-progreso", "cuerpo"); onIr("progreso"); }}>
        <span className="resumen-dia__eti">Peso</span>
        <span className="resumen-dia__cifra">{r.peso.actual ? fmt(r.peso.actual, 1) : "—"}<small> kg</small></span>
        <span className="resumen-dia__sub">{r.peso.cambio_semana == null ? (r.peso.toca_pesarse ? "toca pesarte" : "este mes") : `${r.peso.cambio_semana > 0 ? "+" : ""}${fmt(r.peso.cambio_semana, 1)} en 7 días`}</span>
      </button></li>
    </ul>
  );
}

export default function Hoy({ onIr }) {
  const [version, setVersion] = useState(0);
  const [fecha, setFecha] = useState(hoyLocal());
  const [dia, setDia] = useState(null);
  const [error, setError] = useState("");
  const hoy = useSeguirHoy(fecha, setFecha);
  const on = useSecciones(); // secciones apagadas en Ajustes: no salen aquí
  const [resumen, setResumen] = useState(null);
  useEffect(() => { api("resumen").then(setResumen).catch(() => {}); }, [version, on]);
  // Las marcas se envían en orden y solo la respuesta de la última se pinta (toques rápidos en + y −).
  const cola = useRef(Promise.resolve());
  const ultima = useRef(0);
  const enviar = (h, f, cantidad) => {
    const n = ++ultima.current;
    const p = cola.current.then(() => marcar(h.id, f, cantidad));
    cola.current = p.catch(() => {});
    return p.then((nuevo) => (n === ultima.current ? nuevo : null));
  };

  const cargar = useCallback(async (f) => {
    try { setDia(await api(`hoy?fecha=${f}`)); setError(""); }
    catch (e) { setError(e.message); }
  }, []);

  useEffect(() => { cargar(fecha); }, [fecha, cargar]);
  useEffect(() => {
    const alVolver = () => vaciarCola().then((n) => n && cargar(fecha));
    window.addEventListener("online", alVolver);
    document.addEventListener("visibilitychange", alVolver);
    alVolver();
    return () => { window.removeEventListener("online", alVolver); document.removeEventListener("visibilitychange", alVolver); };
  }, [fecha, cargar]);

  const aplicarLocal = (cambios) => setDia((d) => {
    const habitos = d.habitos.map((h) => (h.id in cambios ? { ...h, cantidad: cambios[h.id] || null, hecho: hecho(h, cambios[h.id] || null) } : h));
    return { ...d, habitos, hechos: habitos.filter((h) => h.hecho).length };
  });

  const cambiar = async (h, cantidad) => {
    aplicarLocal({ [h.id]: cantidad });
    try {
      const nuevo = await enviar(h, fecha, cantidad);
      if (nuevo) setDia(nuevo);
    } catch (e) { setError(e.message); cargar(fecha); }
  };

  const marcarTodo = async (pasos) => {
    const pend = pasos.filter((p) => !p.hecho);
    aplicarLocal(Object.fromEntries(pend.map((p) => [p.id, p.meta ?? 1])));
    try {
      let ultimo = null;
      for (const p of pend) ultimo = (await enviar(p, fecha, p.meta ?? 1)) || ultimo;
      if (ultimo) setDia(ultimo);
    } catch (e) { if (e instanceof ErrorApi) { setError(e.message); cargar(fecha); } }
  };

  const t = titularFecha(fecha);

  return (
    <div className="hoy">
      <header className="cabecera-dia">
        <button type="button" className="redondo redondo--claro" onClick={() => setFecha(mover(fecha, -1))} aria-label="Día anterior"><IconoIzq /></button>
        <div className="cabecera-dia__texto">
          <h1 className="titulo-dia">{t.dia} {t.numero}</h1>
          <p className="cabecera-dia__mes">
            de {t.mes}
            {fecha !== hoy && <button type="button" className="enlace" onClick={() => setFecha(hoy)}>Volver a hoy</button>}
          </p>
          {fecha === hoy && dia && <Estado racha={on.rutinas ? dia.racha : null} juego={resumen?.juego} onIr={onIr} />}
        </div>
        <button type="button" className="redondo redondo--claro" onClick={() => setFecha(mover(fecha, 1))} disabled={fecha >= hoy} aria-label="Día siguiente"><IconoDer /></button>
      </header>

      {error && <p className="aviso" role="alert">{error === "Sin conexión" ? "Sin conexión con el servidor. Lo que marques se guardará y se enviará al volver." : error}</p>}

      {dia && (
        <div className="hoy__rejilla">
          <aside className="hoy__panel">
            {on.rutinas && <Corona hechos={dia.hechos} total={dia.total} fecha={fecha} />}
            {on.rutinas && <Semana semana={dia.semana} fecha={fecha} onIr={setFecha} />}
            {fecha === hoy && onIr && <Resumen r={resumen} onIr={onIr} />}
            {on.entreno && <Dominadas fecha={fecha} onCambio={() => setVersion((v) => v + 1)} />}
            <blockquote className="cita">
              <p>{dia.cita.texto}</p>
              <footer>Marco Aurelio, <cite>Meditaciones {dia.cita.libro}</cite></footer>
            </blockquote>
          </aside>

          <div className="hoy__listas">
            {fecha === hoy && on.sueno && <SuenoHoy onIr={onIr} />}
            {fecha === hoy && on.entreno && <EntrenoHoy onIr={onIr} />}
            {on.rutinas && dia.habitos.length === 0 && (
              <div className="vacio">
                <p>No tienes nada programado para este día.</p>
                <button type="button" className="boton" onClick={() => onIr("rutinas")}>Crear una rutina</button>
              </div>
            )}
            {on.rutinas && MOMENTOS.map((m) => {
              const delMomento = dia.habitos.filter((h) => h.momento === m.id);
              if (!delMomento.length) return null;
              const rutinas = dia.rutinas.filter((r) => delMomento.some((h) => h.rutina_id === r.id));
              const sueltos = delMomento.filter((h) => !h.rutina_id || !rutinas.some((r) => r.id === h.rutina_id));
              return (
                <section key={m.id} className="momento" aria-labelledby={`m-${m.id}`}>
                  <h2 id={`m-${m.id}`} className="momento__titulo">{m.nombre}</h2>
                  {rutinas.map((r) => (
                    <Rutina key={r.id} rutina={r} pasos={delMomento.filter((h) => h.rutina_id === r.id)} onCambiar={cambiar} onTodo={marcarTodo} />
                  ))}
                  {sueltos.length > 0 && (
                    <ul className="lista">
                      {sueltos.map((h) => <Tarea key={h.id} h={h} onCambiar={cambiar} />)}
                    </ul>
                  )}
                </section>
              );
            })}
            {on.comida && <ComidasHoy fecha={fecha} onCambio={() => setVersion((v) => v + 1)} />}
            {fecha === hoy && <PesoRapido onCambio={() => setVersion((v) => v + 1)} />}
          </div>
        </div>
      )}
    </div>
  );
}
