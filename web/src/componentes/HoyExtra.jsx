// Lo que Hoy trae de las otras secciones: el entreno que toca y las comidas del día.
import { useCallback, useEffect, useState } from "react";
import { api } from "../api.js";
import { Anadir, Foto, EditarItem, otraRacion, fmtRaciones } from "./Comida.jsx";
import { Hoja } from "./Editor.jsx";
import { ofrecerDeshacer } from "./Deshacer.jsx";
import { FotoPlato, fmt } from "./Platos.jsx";
import { IconoPlay, IconoCheck, IconoReloj, IconoMas, IconoCerrar, IconoCamara } from "./Iconos.jsx";
import { hoyLocal } from "../fechas.js";

const mayus = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

export function EntrenoHoy({ onIr }) {
  const [t, setT] = useState(undefined);
  useEffect(() => { api("entreno/toca").then((d) => setT(d.toca)).catch(() => setT(null)); }, []);
  if (t === undefined) return null;
  const empezar = (id) => { sessionStorage.setItem("empezar-entreno", String(id)); onIr("entreno"); };
  if (!t) {
    return (
      <section className="entreno-hoy entreno-hoy--vacio">
        <p>Crea un plan de entreno o enciende uno en Entreno › Planes y aquí verás cada día lo que te toca.</p>
        <button type="button" className="enlace" onClick={() => onIr("entreno")}>Ir a Entreno</button>
      </section>
    );
  }
  const hechos = t.dias.filter((d) => d.hecho).length;
  const d = t.hoy_hecho ? null : t.toca;
  return (
    <section className={`entreno-hoy${t.hoy_hecho ? " entreno-hoy--hecho" : ""}`} aria-labelledby="t-entreno-hoy">
      <div className="entreno-hoy__cabecera">
        <h2 id="t-entreno-hoy" className="momento__titulo">Entreno</h2>
        <span className="entreno-hoy__plan">{t.plan.nombre} · {hechos} de {t.dias.length}</span>
      </div>
      {t.hoy_hecho ? (
        <p className="entreno-hoy__hecho"><IconoCheck size={20} /> Hecho: <strong>{t.hoy_hecho.nombre}</strong></p>
      ) : d ? (
        <button type="button" className="entreno-hoy__tarjeta" onClick={() => empezar(d.id)}>
          <span className="entreno-hoy__texto">
            <span className="entreno-hoy__toca">Te toca</span>
            <span className="entreno-hoy__nombre">{d.nombre}</span>
            <span className="entreno-hoy__datos"><IconoReloj size={14} /> {d.minutos} min · {d.musculos.map(mayus).join(", ")}</span>
          </span>
          <span className="entreno-hoy__boton" aria-hidden="true"><IconoPlay size={20} /></span>
          <span className="solo-lector">Empezar ahora</span>
        </button>
      ) : (
        <p className="entreno-hoy__hecho"><IconoCheck size={20} /> Semana de entreno completa.</p>
      )}
    </section>
  );
}

// La comida que toca según la hora: desayuno por la mañana, cena por la noche (y de madrugada, hasta las 4:00).
function comidaPorHora(comidas) {
  const h = new Date().getHours() + new Date().getMinutes() / 60;
  const quiero = h < 4 ? "cena" : h < 11 ? "desayuno" : h < 16.5 ? "comida" : h < 19.5 ? "merienda" : "cena";
  return (comidas.find((c) => c.id === quiero || c.nombre.toLowerCase() === quiero) || comidas[0])?.id;
}

export function ComidasHoy({ fecha, onCambio }) {
  const [dia, setDia] = useState(null);
  const [platos, setPlatos] = useState([]);
  const [modo, setModo] = useState("sugerencias");
  const [anadir, setAnadir] = useState(null);
  const [foto, setFoto] = useState(null);
  const [puesto, setPuesto] = useState(null);
  const [editar, setEditar] = useState(null);
  const [error, setError] = useState("");
  const cargar = useCallback(() => {
    Promise.all([api(`comida?fecha=${fecha}`), api("platos"), api("preferencias")])
      .then(([d, p, pr]) => { setDia(d); setPlatos(p.lista); setModo(pr.hoy_comidas); }).catch((e) => setError(e.message));
  }, [fecha]);
  useEffect(() => { cargar(); }, [cargar]);
  const nuevoDia = (d) => { setDia(d); onCambio?.(); };

  const comerYa = async (p, comida) => {
    setPuesto(`${comida}-${p.id}`);
    try { nuevoDia(await api(`platos/${p.id}/comer`, { metodo: "POST", cuerpo: { fecha, comida, raciones: 1 } })); }
    catch (e) { setError(e.message); }
    setTimeout(() => setPuesto(null), 1200);
  };
  const quitar = async (x) => {
    try {
      nuevoDia(await api(`comida/registro/${x.id}`, { metodo: "DELETE" }));
      ofrecerDeshacer(`Quitado: ${x.nombre}`, async () => nuevoDia(await api(`comida/registro/${x.id}/restaurar`, { metodo: "POST" })));
    } catch (e) { setError(e.message); }
  };

  if (!dia) return error ? <p className="aviso">{error}</p> : null;
  const total = dia.totales.kcal, obj = dia.objetivos.kcal;
  // Sugerencias: primero los habituales de esa comida, luego los más comidos; tres por hueco.
  const sugerir = (c, items) => platos.filter((p) => p.comida === c.id || (!p.comida && p.veces > 0))
    .filter((p) => !items.some((x) => x.plato_id === p.id)).slice(0, 3);

  return (
    <section className="comidas-hoy" aria-labelledby="t-comidas-hoy">
      <div className="comidas-hoy__cabecera">
        <h2 id="t-comidas-hoy" className="momento__titulo">Comidas</h2>
        <span className={`comidas-hoy__total${total > obj * 1.1 ? " es-pasado" : ""}`}>{fmt(total)} <small>de {fmt(obj)} kcal</small></span>
        <button type="button" className="redondo comidas-hoy__foto" onClick={() => setFoto(comidaPorHora(dia.comidas))} aria-label="Hacer una foto de lo que comes"><IconoCamara size={20} /></button>
      </div>
      <div className="comidas-hoy__barra" aria-hidden="true"><span style={{ width: `${Math.min(100, (total / obj) * 100)}%` }} /></div>
      {error && <p className="aviso" role="alert">{error}</p>}
      <ul className="huecos">
        {dia.comidas.map((c) => {
          const items = dia.items.filter((x) => x.comida === c.id);
          const kcal = items.reduce((a, x) => a + x.kcal, 0);
          const sug = modo === "sugerencias" ? sugerir(c, items) : [];
          return (
            <li key={c.id} className={`hueco${items.length ? " hueco--lleno" : ""}`}>
              <div className="hueco__cabecera">
                <span className="hueco__nombre">{c.nombre}</span>
                {items.length > 0 && <span className="hueco__kcal">{fmt(kcal)} kcal</span>}
                <button type="button" className="redondo redondo--claro hueco__mas" onClick={() => setAnadir(c.id)} aria-label={`Añadir a ${c.nombre.toLowerCase()}`}><IconoMas size={18} /></button>
              </div>
              {items.length > 0 && (
                <ul className="hueco__items">
                  {items.map((x) => (
                    <li key={x.id}>
                      <button type="button" className="hueco__item" onClick={() => setEditar(x)}>{x.raciones !== 1 && <span className="registro__por">{fmtRaciones(x.raciones)} ×</span>}{x.nombre}</button><span className="hueco__item-kcal">{fmt(x.kcal)}</span>
                      <button type="button" className="hueco__quitar hueco__mas-racion" onClick={() => otraRacion(x, nuevoDia).catch((e) => setError(e.message))} aria-label={`Otra ración de ${x.nombre}`} title="Otra ración"><IconoMas size={14} /></button>
                      <button type="button" className="hueco__quitar" onClick={() => quitar(x)} aria-label={`Quitar ${x.nombre}`}><IconoCerrar size={14} /></button>
                    </li>
                  ))}
                </ul>
              )}
              {sug.length > 0 && (
                <div className="sugeridos">
                  {sug.map((p) => (
                    <button key={p.id} type="button" className={`sugerido${puesto === `${c.id}-${p.id}` ? " es-puesto" : ""}`} onClick={() => comerYa(p, c.id)}>
                      <FotoPlato plato={p} />
                      <span className="sugerido__texto"><span>{p.nombre}</span><small>{fmt(p.racion.kcal)} kcal</small></span>
                      {puesto === `${c.id}-${p.id}` ? <IconoCheck size={16} /> : <IconoMas size={16} />}
                    </button>
                  ))}
                </div>
              )}
              {modo === "boton" && !items.length && (
                <button type="button" className="boton boton--pequeno hueco__anadir" onClick={() => setAnadir(c.id)}><IconoMas size={16} /> Añadir</button>
              )}
            </li>
          );
        })}
      </ul>
      {editar && <EditarItem item={editar} comidas={dia.comidas} onDia={nuevoDia} onCerrar={() => setEditar(null)} />}
      {foto && (
        <Hoja titulo="Foto del plato" onCerrar={() => setFoto(null)}>
          <div className="chips foto-hoy__comidas" role="group" aria-label="¿Qué comida es?">
            {dia.comidas.map((c) => <button key={c.id} type="button" className={`chip${foto === c.id ? " es-activo" : ""}`} aria-pressed={foto === c.id} onClick={() => setFoto(c.id)}>{c.nombre}</button>)}
          </div>
          <Foto key={foto} comida={foto} fecha={fecha} onGuardado={(d) => { nuevoDia(d); setFoto(null); }} />
        </Hoja>
      )}
      {anadir && <Anadir comida={anadir} comidas={dia.comidas} fecha={fecha} onDia={nuevoDia} onCerrar={() => { setAnadir(null); cargar(); }} />}
    </section>
  );
}

// Peso de la mañana: solo aparece si hoy aún no te has pesado.
// Dominadas en la barra de casa: cada serie se apunta con un toque y suma hacia el mínimo del día. Todo en una línea.
export function Dominadas({ fecha, onCambio }) {
  const [d, setD] = useState(null);
  const [otra, setOtra] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { api(`dominadas?fecha=${fecha}`).then(setD).catch(() => {}); }, [fecha]);
  if (!d || !d.activo) return null;
  const hacer = async (p) => {
    try { setD(await p); setError(""); onCambio?.(); } catch (x) { setError(x.message); }
  };
  const anadir = (reps) => hacer(api("dominadas", { metodo: "POST", cuerpo: { fecha, reps } }));
  const quitar = (s) => hacer(api(`dominadas/${s.id}`, { metodo: "DELETE" }));
  const pct = Math.min(100, (d.total / d.meta) * 100);
  return (
    <section className={`dominadas${d.hecho ? " es-hecha" : ""}`} aria-labelledby="t-dominadas">
      <div className="dominadas__fila">
        <h2 id="t-dominadas" className="dominadas__titulo">Dominadas</h2>
        {d.rapidas.map((n) => (
          <button key={n} type="button" className="dominadas__mas" onClick={() => anadir(n)} aria-label={`Apuntar una serie de ${n}`}>+{n}</button>
        ))}
        <form className="dominadas__otra" onSubmit={(e) => { e.preventDefault(); if (otra) { anadir(Number(otra)); setOtra(""); } }}>
          <input type="number" inputMode="numeric" min="1" max="200" placeholder="Otra" value={otra} onChange={(e) => setOtra(e.target.value)} aria-label="Repeticiones de otra serie" />
          <button type="submit" className="dominadas__ok" disabled={!otra} aria-label="Apuntar la serie"><IconoMas size={16} /></button>
        </form>
        <span className="dominadas__cuenta"><strong>{d.total}</strong>/{d.meta}</span>
      </div>
      <span className="barra" aria-hidden="true"><span style={{ width: `${pct}%` }} /></span>
      {(d.series.length > 0 || d.racha > 0) && (
        <div className="dominadas__pie">
          {d.series.length > 0 && (
            <ol className="dominadas__series" aria-label="Series de hoy; toca una para quitarla">
              {d.series.map((s, i) => (
                <li key={s.id}>
                  <button type="button" className="dominadas__serie" onClick={() => quitar(s)} aria-label={`Quitar la serie ${i + 1} de ${s.reps}`}>
                    {s.reps}<IconoCerrar size={11} />
                  </button>
                </li>
              ))}
            </ol>
          )}
          {d.racha > 0 && <span className="dominadas__racha">{d.hecho && <IconoCheck size={14} />}{d.racha} {d.racha === 1 ? "día" : "días"} de racha</span>}
        </div>
      )}
      {error && <p className="aviso" role="alert">{error}</p>}
    </section>
  );
}

// Peso: abajo del todo. Una vez al mes toca pesarse (y se avisa cada mañana hasta que te pesas); el resto del tiempo, discreto.
export function PesoRapido({ onCambio }) {
  const [d, setD] = useState(null);
  const [kg, setKg] = useState("");
  const [hecho, setHecho] = useState(null);
  const [abierto, setAbierto] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { api("peso").then(setD).catch(() => {}); }, []);
  if (!d || (!hecho && d.pesos.at(-1)?.fecha === hoyLocal())) return null;
  if (hecho) return <p className="peso-rapido peso-rapido--hecho"><IconoCheck size={18} /> Apuntado: <strong>{fmt(hecho, 1)} kg</strong></p>;
  if (!d.toca_pesarse && !abierto) {
    return (
      <p className="peso-discreto">
        Última pesada: {d.actual ? `${fmt(d.actual, 1)} kg` : "ninguna"}.
        <button type="button" className="enlace" onClick={() => setAbierto(true)}>Apuntar peso</button>
      </p>
    );
  }
  const guardar = async (e) => {
    e.preventDefault();
    try { const r = await api("peso", { metodo: "POST", cuerpo: { kg: Number(String(kg).replace(",", ".")) } }); setHecho(r.actual); onCambio?.(); }
    catch (x) { setError(x.message); }
  };
  return (
    <form className={`peso-rapido${d.toca_pesarse ? " peso-rapido--toca" : ""}`} onSubmit={guardar}>
      <label htmlFor="peso-hoy">{d.toca_pesarse ? "Hoy te toca pesarte" : "Peso de hoy"}</label>
      <input id="peso-hoy" type="text" inputMode="decimal" placeholder={d.actual ? fmt(d.actual, 1) : "kg"} value={kg} onChange={(e) => setKg(e.target.value)} />
      <span>kg</span>
      <button type="submit" className="boton boton--pequeno boton--primario" disabled={!kg}>Apuntar</button>
      {d.toca_pesarse && <p className="peso-rapido__nota">{d.ultima ? `Tu última pesada fue hace ${Math.round((Date.parse(hoyLocal()) - Date.parse(d.ultima)) / 86400000)} días.` : "Apunta tu primer peso."} En ayunas, antes de desayunar.</p>}
      {error && <p className="aviso" role="alert">{error}</p>}
    </form>
  );
}
