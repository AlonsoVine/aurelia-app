import { useCallback, useEffect, useState } from "react";
import { api } from "../api.js";
import { MOMENTOS } from "./Hoy.jsx";
import { EditorHabito, EditorRutina } from "./Editor.jsx";
import { Mapa } from "./Progreso.jsx";
import Pestanas, { usePestana } from "./Pestanas.jsx";
import { IconoArriba, IconoAbajo, IconoLapiz, IconoMas, IconoCapsula, IconoRutinas, IconoFuego } from "./Iconos.jsx";

const DIAS = ["D", "L", "M", "X", "J", "V", "S"];
const momentoDe = (id) => MOMENTOS.find((m) => m.id === id)?.nombre || "";
const porDias = (h) => (h.dias && h.dias.length < 7) || h.veces_semana;
const cuando = (h) => (h.veces_semana ? `${h.veces_semana} veces por semana`
  : h.dias ? [1, 2, 3, 4, 5, 6, 0].filter((d) => h.dias.includes(d)).map((d) => DIAS[d]).join(" ") : null);

function Fila({ h, lista, i, onMover, onEditar, ordenar }) {
  return (
    <li className="fila">
      <span className="fila__texto">
        <span className="fila__nombre">{h.tipo === "suplemento" && <IconoCapsula size={16} />} {h.nombre}</span>
        <span className="fila__sub">
          {[h.dosis, h.meta && `${h.meta} ${h.unidad || ""}`.trim(), cuando(h), h.existencias != null && h.tipo === "suplemento" && `quedan ${h.existencias}`,
            h.hora_aviso && `aviso ${h.hora_aviso}`].filter(Boolean).join(" · ")}
        </span>
      </span>
      <span className="fila__acciones">
        {ordenar && <>
        <button type="button" className="redondo redondo--claro" disabled={i === 0} onClick={() => onMover(lista, i, -1)} aria-label={`Subir ${h.nombre}`}><IconoArriba size={18} /></button>
        <button type="button" className="redondo redondo--claro" disabled={i === lista.length - 1} onClick={() => onMover(lista, i, 1)} aria-label={`Bajar ${h.nombre}`}><IconoAbajo size={18} /></button>
        </>}
        <button type="button" className="redondo redondo--claro" onClick={() => onEditar(h)} aria-label={`Editar ${h.nombre}`}><IconoLapiz size={18} /></button>
      </span>
    </li>
  );
}

function Grupo({ titulo, pie, accion, children, vacio }) {
  return (
    <section className="tarjeta grupo-rutinas">
      <div className="tarjeta__barra">
        <h2 className="tarjeta__titulo">{titulo}</h2>
        {accion}
      </div>
      {children}
      {vacio && <p className="nota">{vacio}</p>}
      {pie && <p className="nota">{pie}</p>}
    </section>
  );
}

function MisRutinas() {
  const [datos, setDatos] = useState(null);
  const [editando, setEditando] = useState(null); // { tipo: "habito" | "rutina", item, base }
  const [error, setError] = useState("");
  const [ordenar, setOrdenar] = useState(false);
  const cargar = useCallback(() => api("habitos").then(setDatos).catch((e) => setError(e.message)), []);
  useEffect(() => { cargar(); }, [cargar]);

  const mover = async (lista, i, d) => {
    const ids = lista.map((x) => x.id);
    [ids[i], ids[i + d]] = [ids[i + d], ids[i]];
    try { await api("orden", { metodo: "POST", cuerpo: { tipo: "habitos", ids } }); cargar(); } catch (e) { setError(e.message); }
  };
  const guardar = async (tipo, item, cuerpo) => {
    const ruta = tipo === "habito" ? "habitos" : "rutinas";
    await api(item?.id ? `${ruta}/${item.id}` : ruta, { metodo: item?.id ? "PUT" : "POST", cuerpo });
    setEditando(null);
    cargar();
  };
  const archivar = async (tipo, item) => {
    const ruta = tipo === "habito" ? "habitos" : "rutinas";
    const pregunta = tipo === "habito"
      ? `¿Archivar «${item.nombre}»? Deja de aparecer, pero su historial se conserva.`
      : `¿Archivar la rutina «${item.nombre}»? Sus pasos pasan a ser hábitos sueltos.`;
    if (!window.confirm(pregunta)) return;
    try { await api(`${ruta}/${item.id}`, { metodo: "DELETE", cuerpo: {} }); setEditando(null); cargar(); } catch (e) { setError(e.message); }
  };

  if (!datos) return error ? <p className="aviso" role="alert">{error}</p> : <p className="cargando">Cargando…</p>;
  const sueltos = datos.habitos.filter((h) => !h.rutina_id);
  const suplementos = sueltos.filter((h) => h.tipo === "suplemento" && !porDias(h));
  const habitos = sueltos.filter((h) => h.tipo !== "suplemento" && !porDias(h));
  const dias = sueltos.filter(porDias);
  const nuevo = (base) => setEditando({ tipo: "habito", item: null, base });
  const filas = (lista) => <ul className="filas">{lista.map((h, i) => <Fila key={h.id} h={h} lista={lista} i={i} ordenar={ordenar} onMover={mover} onEditar={(x) => setEditando({ tipo: "habito", item: x })} />)}</ul>;

  return (
    <div className="mis-rutinas">
      {error && <p className="aviso" role="alert">{error}</p>}
      <div className="mis-rutinas__barra">
        <button type="button" className={`chip${ordenar ? " es-activo" : ""}`} aria-pressed={ordenar} onClick={() => setOrdenar(!ordenar)}>
          {ordenar ? "Listo" : <><IconoArriba size={14} /><IconoAbajo size={14} /> Cambiar el orden</>}
        </button>
      </div>
      <Grupo titulo="Rutinas de cuidado" accion={<button type="button" className="boton boton--pequeno" onClick={() => setEditando({ tipo: "rutina", item: null })}><IconoMas size={16} /> Rutina</button>}
        vacio={!datos.rutinas.length && "Crea tu rutina de mañana o de noche y añádele sus pasos en orden."}>
        <div className="rutinas-cuidado">
          {datos.rutinas.map((r) => {
            const pasos = datos.habitos.filter((h) => h.rutina_id === r.id);
            return (
              <article key={r.id} className="rutina-ficha">
                <header className="rutina-ficha__cabecera">
                  <div>
                    <h3>{r.nombre}</h3>
                    <p className="nota">{momentoDe(r.momento)}{r.hora_aviso && ` · aviso ${r.hora_aviso}`} · {pasos.length} {pasos.length === 1 ? "paso" : "pasos"}</p>
                  </div>
                  <button type="button" className="redondo redondo--claro" onClick={() => setEditando({ tipo: "rutina", item: r })} aria-label={`Editar ${r.nombre}`}><IconoLapiz size={18} /></button>
                </header>
                <ol className="filas filas--pasos">{pasos.map((h, i) => <Fila key={h.id} h={h} lista={pasos} i={i} ordenar={ordenar} onMover={mover} onEditar={(x) => setEditando({ tipo: "habito", item: x })} />)}</ol>
                <button type="button" className="enlace" onClick={() => nuevo({ rutina_id: r.id, momento: r.momento })}>Añadir paso</button>
              </article>
            );
          })}
        </div>
      </Grupo>

      <Grupo titulo="Suplementos" accion={<button type="button" className="boton boton--pequeno" onClick={() => nuevo({ tipo: "suplemento" })}><IconoMas size={16} /> Suplemento</button>}
        vacio={!suplementos.length && "Añade lo que tomas, con su dosis y cuántas tomas te quedan."}>
        {filas(suplementos)}
      </Grupo>

      <Grupo titulo="Hábitos diarios" accion={<button type="button" className="boton boton--pequeno" onClick={() => nuevo({})}><IconoMas size={16} /> Hábito</button>}
        vacio={!habitos.length && "Agua, pasos, lectura… lo que quieras cumplir cada día."}>
        {filas(habitos)}
      </Grupo>

      <Grupo titulo="Por días" accion={<button type="button" className="boton boton--pequeno" onClick={() => nuevo({ veces_semana: 2 })}><IconoMas size={16} /> Añadir</button>}
        vacio={!dias.length && "Lo que no toca a diario: mascarilla los domingos, exfoliante dos veces por semana…"}>
        {filas(dias)}
      </Grupo>

      {editando?.tipo === "habito" && (
        <EditorHabito inicial={editando.item || (editando.base && { ...editando.base, nuevo: true })} rutinas={datos.rutinas} onCerrar={() => setEditando(null)}
          onGuardar={(c) => guardar("habito", editando.item, c)} onBorrar={() => archivar("habito", editando.item)} />
      )}
      {editando?.tipo === "rutina" && (
        <EditorRutina inicial={editando.item} onCerrar={() => setEditando(null)}
          onGuardar={(c) => guardar("rutina", editando.item, c)} onBorrar={() => archivar("rutina", editando.item)} />
      )}
    </div>
  );
}

function Trayectoria() {
  const [d, setD] = useState(null);
  const [hoy, setHoy] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    Promise.all([api("progreso"), api("hoy")]).then(([p, h]) => { setD(p); setHoy(h); }).catch((e) => setError(e.message));
  }, []);
  if (!d) return error ? <p className="aviso" role="alert">{error}</p> : <p className="cargando">Cargando…</p>;
  const a = d.analisis;
  const media = a.habitos.length ? a.habitos.reduce((x, h) => x + (h.pct || 0), 0) / a.habitos.length : 0;
  const grupos = [["suplemento", "Suplementos"], ["habito", "Hábitos y cuidado"]];
  return (
    <div className="trayectoria">
      <div className="cifras-grandes">
        <div><IconoFuego size={22} /><strong>{hoy?.racha ?? 0}</strong><span>días de racha</span></div>
        <div><IconoRutinas size={22} /><strong>{Math.round(media * 100)} %</strong><span>cumplido en 30 días</span></div>
        <div><span className="cifras-grandes__laurel" aria-hidden="true">✦</span><strong>{d.juego.mejor_racha ?? 0}</strong><span>mejor racha</span></div>
      </div>
      <section className="tarjeta">
        <h2 className="tarjeta__titulo">Constancia</h2>
        <Mapa mapa={a.mapa} />
      </section>
      {grupos.map(([tipo, titulo]) => {
        const lista = a.habitos.filter((h) => h.tipo === tipo).sort((x, y) => (y.pct || 0) - (x.pct || 0));
        if (!lista.length) return null;
        return (
          <section key={tipo} className="tarjeta">
            <h2 className="tarjeta__titulo">{titulo}</h2>
            <p className="nota">Días cumplidos de los que tocaban en los últimos 30.</p>
            <ul className="barras-h">
              {lista.map((h) => (
                <li key={h.id}><span className="barras-h__nombre">{h.nombre}</span>
                  <span className="barra"><span style={{ width: `${(h.pct || 0) * 100}%`, background: h.pct >= 0.8 ? "var(--patina)" : "var(--oro)" }} /></span>
                  <span className="barras-h__cifra">{h.hecho}/{h.toca}</span></li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

export default function Rutinas() {
  const [p, setP] = usePestana("rutinas", ["mias", "trayectoria"]);
  return (
    <div className="rutinas">
      <header className="cabecera-zona"><h1 className="titulo-zona">Rutinas</h1></header>
      <Pestanas etiqueta="Secciones de rutinas" valor={p} onCambiar={setP} opciones={[["mias", "Mis rutinas"], ["trayectoria", "Trayectoria"]]} />
      {p === "mias" ? <MisRutinas /> : <Trayectoria />}
    </div>
  );
}
