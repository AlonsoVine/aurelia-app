import { useEffect, useMemo, useState } from "react";
import { api } from "../api.js";
import { Hoja } from "./Editor.jsx";
import { MACROS, Buscar, Cantidad, Foto } from "./Comida.jsx";
import { IconoMas, IconoPapelera, IconoLapiz, IconoCamara, IconoBuscar } from "./Iconos.jsx";

const NUTRIENTES = ["kcal", "proteinas", "hidratos", "azucares", "grasas", "saturadas", "fibra", "sal"];
const DETALLE = [["kcal", "Calorías", "kcal"], ["proteinas", "Proteína", "g"], ["hidratos", "Hidratos", "g"], ["azucares", "de ellos azúcares", "g"],
  ["grasas", "Grasa", "g"], ["saturadas", "de ella saturada", "g"], ["fibra", "Fibra", "g"], ["sal", "Sal", "g"]];
export const fmt = (n, d = 0) => (Number(n) || 0).toLocaleString("es-ES", { maximumFractionDigits: d });
const sumar = (l) => Object.fromEntries(NUTRIENTES.map((k) => [k, l.reduce((a, x) => a + (Number(x[k]) || 0), 0)]));

// Tonos para los platos sin foto: cada plato su color, siempre el mismo.
const TONOS = [["#6d3b3f", "#c98a8f"], ["#4a5a3c", "#a9bf86"], ["#6a4a26", "#d9b875"], ["#3d4e56", "#8fb3c2"], ["#5b3a5c", "#c29ac4"], ["#3f5a50", "#86b5a2"]];
const tono = (s) => TONOS[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % TONOS.length];

export function FotoPlato({ plato, grande = false }) {
  const [mal, setMal] = useState(false);
  if (plato.foto && !mal) return <img className={`foto-plato${grande ? " foto-plato--grande" : ""}`} src={`/api/fotos/${plato.foto}`} alt="" loading="lazy" onError={() => setMal(true)} />;
  const [a, b] = tono(plato.nombre);
  const iniciales = plato.nombre.split(/\s+/).filter((w) => w.length > 2).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
  return (
    <span className={`foto-plato foto-plato--sin${grande ? " foto-plato--grande" : ""}`} aria-hidden="true"
      style={{ background: `radial-gradient(circle at 30% 25%, ${b}55, transparent 60%), radial-gradient(circle at 70% 80%, ${a}, ${a}cc)` }}>
      <span className="foto-plato__sello">{iniciales}</span>
    </span>
  );
}

function Macros({ v, kcal = true }) {
  return (
    <span className="macros-linea">
      {kcal && <strong>{fmt(v.kcal)} kcal</strong>}
      {MACROS.map((m) => <span key={m.id} style={{ "--c": m.color }}><i />{m.nombre[0]} {fmt(v[m.id])}</span>)}
    </span>
  );
}

// ── Apuntar un plato: por raciones, por peso total o pesando cada ingrediente ──
export function ComerPlato({ plato, comida, comidas, fecha, onDia, onHecho }) {
  const [modo, setModo] = useState("raciones");
  const [raciones, setRaciones] = useState(1);
  const [total, setTotal] = useState(String(Math.round(plato.gramos_racion)));
  const [ings, setIngs] = useState(() => plato.ingredientes.map((x) => String(Math.round(x.gramos / plato.raciones))));
  const [destino, setDestino] = useState(comida || plato.comida || comidas[0]?.id);
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  const gramosIng = modo === "raciones" ? plato.ingredientes.map((x) => (x.gramos / plato.raciones) * raciones)
    : modo === "peso" ? plato.ingredientes.map((x) => (x.gramos * (Number(total) || 0)) / plato.gramos)
      : ings.map((g) => Number(g) || 0);
  const v = sumar(plato.ingredientes.map((x, i) => Object.fromEntries(NUTRIENTES.map((k) => [k, x.gramos ? (x[k] * gramosIng[i]) / x.gramos : 0]))));

  const apuntar = async () => {
    setEnviando(true); setError("");
    try {
      const cuerpo = { fecha, comida: destino, ...(modo === "raciones" ? { raciones } : { ingredientes: gramosIng.map((g) => Math.round(g * 10) / 10) }) };
      onDia?.(await api(`platos/${plato.id}/comer`, { metodo: "POST", cuerpo }));
      onHecho?.();
    } catch (e) { setError(e.message); setEnviando(false); }
  };

  return (
    <div className="comer">
      <div className="pestanas-mini" role="tablist" aria-label="Cómo lo apuntas">
        {[["raciones", "Raciones"], ["peso", "Peso del plato"], ["ingredientes", "Por ingrediente"]].map(([m, t]) => (
          <button key={m} type="button" role="tab" aria-selected={modo === m} className={modo === m ? "es-activa" : ""} onClick={() => setModo(m)}>{t}</button>
        ))}
      </div>
      {modo === "raciones" && (
        <div className="chips chips--grandes">
          {[0.5, 1, 1.5, 2].map((r) => <button key={r} type="button" className={`chip${raciones === r ? " es-activo" : ""}`} onClick={() => setRaciones(r)}>{r === 0.5 ? "½" : r === 1.5 ? "1½" : r} {r <= 1 ? "ración" : "raciones"}</button>)}
        </div>
      )}
      {modo === "peso" && (
        <label className="campo"><span>Lo que pesa tu plato (una ración son {fmt(plato.gramos_racion)} g)</span>
          <input type="number" inputMode="decimal" min="1" value={total} onChange={(e) => setTotal(e.target.value)} /></label>
      )}
      {modo === "ingredientes" && (
        <ul className="ingredientes-comer">
          {plato.ingredientes.map((x, i) => (
            <li key={i}><span>{x.nombre}</span>
              <label><input type="number" inputMode="decimal" min="0" value={ings[i]} aria-label={`Gramos de ${x.nombre}`}
                onChange={(e) => setIngs((l) => l.map((g, j) => (j === i ? e.target.value : g)))} /> g</label></li>
          ))}
        </ul>
      )}
      <div className="comer__total"><Macros v={v} /></div>
      <div className="comer__pie">
        <label className="campo campo--linea"><span>Va a</span>
          <select value={destino} onChange={(e) => setDestino(e.target.value)}>{comidas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select>
        </label>
        <button type="button" className="boton boton--primario" disabled={enviando || !v.kcal} onClick={apuntar}>Apuntar</button>
      </div>
      {error && <p className="aviso" role="alert">{error}</p>}
    </div>
  );
}

function DetallePlato({ plato, comida, comidas, fecha, onDia, onEditar, onCerrar }) {
  const habitual = comidas.find((c) => c.id === plato.comida)?.nombre;
  return (
    <Hoja titulo={plato.nombre} onCerrar={onCerrar}>
      <div className="detalle-plato">
        <div className="detalle-plato__cabeza">
          <FotoPlato plato={plato} grande />
          <div className="detalle-plato__texto">
            {plato.descripcion && <p>{plato.descripcion}</p>}
            <p className="etiquetas">
              {habitual && <span className="etiqueta">{habitual}</span>}
              <span className="etiqueta">{plato.raciones === 1 ? "1 ración" : `${fmt(plato.raciones, 1)} raciones`}</span>
              {plato.veces > 0 && <span className="etiqueta">comido {plato.veces} {plato.veces === 1 ? "vez" : "veces"}</span>}
              {plato.ejemplo && <span className="etiqueta">de ejemplo</span>}
            </p>
          </div>
        </div>

        <section>
          <h3 className="subtitulo">Ingredientes</h3>
          <ul className="ingredientes">
            {plato.ingredientes.map((x, i) => (
              <li key={i}><span className="ingredientes__nombre">{x.nombre}</span><span className="ingredientes__g">{fmt(x.gramos)} g</span><span className="ingredientes__kcal">{fmt(x.kcal)} kcal</span></li>
            ))}
          </ul>
        </section>

        <section>
          <h3 className="subtitulo">Valores</h3>
          <table className="tabla-valores">
            <thead><tr><th scope="col"><span className="solo-lector">Nutriente</span></th><th scope="col">Ración · {fmt(plato.gramos_racion)} g</th>{plato.raciones !== 1 && <th scope="col">Todo · {fmt(plato.gramos)} g</th>}</tr></thead>
            <tbody>
              {DETALLE.map(([k, n, u]) => (
                <tr key={k} className={n.startsWith("de ") ? "es-sub" : ""}><th scope="row">{n}</th><td>{fmt(plato.racion[k], k === "sal" ? 2 : 1)} {u}</td>{plato.raciones !== 1 && <td>{fmt(plato.total[k], k === "sal" ? 2 : 1)} {u}</td>}</tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="detalle-plato__comer">
          <h3 className="subtitulo">Apuntarlo hoy</h3>
          <ComerPlato plato={plato} comida={comida} comidas={comidas} fecha={fecha} onDia={onDia} onHecho={onCerrar} />
        </section>
        <button type="button" className="enlace detalle-plato__editar" onClick={onEditar}><IconoLapiz size={16} /> Editar plato</button>
      </div>
    </Hoja>
  );
}

// ── Crear o editar un plato ──
export function EditorPlato({ inicial, comidas, onGuardado, onCerrar }) {
  const [f, setF] = useState({ nombre: inicial?.nombre || "", descripcion: inicial?.descripcion || "", comida: inicial?.comida || "", raciones: inicial?.raciones || 1 });
  const [ings, setIngs] = useState(() => (inicial?.ingredientes || []).map((x) => ({ ...x, base: x.gramos, original: { ...x } })));
  const [buscando, setBuscando] = useState(false);
  const [elegido, setElegido] = useState(null);
  const [error, setError] = useState("");
  const total = sumar(ings);

  const gramos = (i, v) => setIngs((l) => l.map((x, j) => {
    if (j !== i) return x;
    const g = Number(v) || 0, k = x.base ? g / x.base : 0;
    return { ...x, gramos: v, ...Object.fromEntries(NUTRIENTES.map((n) => [n, x.original[n] * k])) };
  }));
  const anadir = (a, g) => {
    const x = { nombre: a.nombre, gramos: g, ...Object.fromEntries(NUTRIENTES.map((n) => [n, ((a[n] || 0) * g) / 100])) };
    setIngs((l) => [...l, { ...x, base: g, original: { ...x } }]);
    setElegido(null); setBuscando(false);
  };
  const guardar = async (e) => {
    e.preventDefault();
    try {
      const cuerpo = { ...f, raciones: Number(f.raciones) || 1, foto: inicial?.foto || null,
        ingredientes: ings.map((x) => ({ nombre: x.nombre, gramos: Number(x.gramos), ...Object.fromEntries(NUTRIENTES.map((n) => [n, Math.round((x[n] || 0) * 10) / 10])) })) };
      onGuardado(await api(inicial?.id ? `platos/${inicial.id}` : "platos", { metodo: inicial?.id ? "PUT" : "POST", cuerpo }));
    } catch (err) { setError(err.message); }
  };
  const borrar = async () => {
    if (!window.confirm(`¿Borrar «${inicial.nombre}» de tus platos? Lo que ya apuntaste se queda.`)) return;
    try { await api(`platos/${inicial.id}`, { metodo: "DELETE" }); onGuardado(null); } catch (err) { setError(err.message); }
  };

  if (buscando) {
    return (
      <Hoja titulo="Añadir ingrediente" onCerrar={() => { setBuscando(false); setElegido(null); }}>
        {elegido ? <Cantidad alimento={elegido} boton="Añadir al plato" onAnadir={anadir} onVolver={() => setElegido(null)} /> : <Buscar onElegir={setElegido} />}
      </Hoja>
    );
  }

  return (
    <Hoja titulo={inicial?.id ? `Editar ${inicial.nombre}` : "Nuevo plato"} onCerrar={onCerrar}>
      <form className="formulario" onSubmit={guardar}>
        {inicial?.foto && <FotoPlato plato={inicial} grande />}
        <label className="campo"><span>Nombre</span><input required maxLength={80} value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} placeholder="Pavo con brócoli" /></label>
        <div className="fila-campos">
          <label className="campo"><span>Lo sueles comer en</span>
            <select value={f.comida} onChange={(e) => setF({ ...f, comida: e.target.value })}>
              <option value="">Cualquier comida</option>
              {comidas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select></label>
          <label className="campo"><span>Raciones que salen</span>
            <input type="number" inputMode="decimal" min="0.5" max="20" step="0.5" value={f.raciones} onChange={(e) => setF({ ...f, raciones: e.target.value })} /></label>
        </div>
        <label className="campo"><span>Cómo lo haces</span><textarea rows={2} maxLength={600} value={f.descripcion} onChange={(e) => setF({ ...f, descripcion: e.target.value })} placeholder="Al horno 25 minutos, con un chorrito de aceite" /></label>

        <fieldset className="campo">
          <legend>Ingredientes (todo el plato)</legend>
          <ul className="ingredientes ingredientes--editar">
            {ings.map((x, i) => (
              <li key={i}>
                <input className="ingredientes__nombre-campo" value={x.nombre} maxLength={80} aria-label="Ingrediente" onChange={(e) => setIngs((l) => l.map((y, j) => (j === i ? { ...y, nombre: e.target.value } : y)))} />
                <label className="ingredientes__g"><input type="number" inputMode="decimal" min="1" value={x.gramos} aria-label={`Gramos de ${x.nombre}`} onChange={(e) => gramos(i, e.target.value)} /> g</label>
                <span className="ingredientes__kcal">{fmt(x.kcal)} kcal</span>
                <button type="button" className="redondo redondo--claro" onClick={() => setIngs((l) => l.filter((_, j) => j !== i))} aria-label={`Quitar ${x.nombre}`}><IconoPapelera size={18} /></button>
              </li>
            ))}
          </ul>
          <button type="button" className="boton boton--pequeno" onClick={() => setBuscando(true)}><IconoMas size={16} /> Añadir ingrediente</button>
        </fieldset>

        {ings.length > 0 && (
          <div className="comer__total">
            <span className="nota">Por ración</span>
            <Macros v={Object.fromEntries(NUTRIENTES.map((k) => [k, total[k] / (Number(f.raciones) || 1)]))} />
          </div>
        )}
        {error && <p className="aviso" role="alert">{error}</p>}
        <footer className="formulario__pie">
          {inicial?.id && <button type="button" className="boton boton--peligro" onClick={borrar}>Borrar</button>}
          <button type="submit" className="boton boton--primario" disabled={!ings.length}>Guardar plato</button>
        </footer>
      </form>
    </Hoja>
  );
}

function NuevoConFoto({ comidas, fecha, onListo, onCerrar }) {
  return (
    <Hoja titulo="Nuevo plato con foto" onCerrar={onCerrar}>
      <Foto comida={comidas[0]?.id} fecha={fecha} onGuardado={() => {}} onPlato={({ foto, comentario, items }) => onListo({
        foto, descripcion: comentario, raciones: 1,
        nombre: comentario ? comentario.split(/[:.,]/)[0].slice(0, 60) : items.slice(0, 2).map((x) => x.nombre).join(" con "),
        ingredientes: items.map((x) => Object.fromEntries([["nombre", x.nombre], ["gramos", x.gramos], ...NUTRIENTES.map((k) => [k, x[k] || 0])])),
      })} />
    </Hoja>
  );
}

// ── Lista de platos (en la sección y dentro de «Añadir») ──
export function ListaPlatos({ platos, comidas, onElegir, compacta = false }) {
  const nombre = (id) => comidas.find((c) => c.id === id)?.nombre;
  return (
    <ul className={`platos${compacta ? " platos--compacta" : ""}`}>
      {platos.map((p) => (
        <li key={p.id}>
          <button type="button" className="plato" onClick={() => onElegir(p)}>
            <FotoPlato plato={p} />
            <span className="plato__texto">
              <span className="plato__nombre">{p.nombre}</span>
              <span className="plato__sub">{fmt(p.racion.kcal)} kcal por ración{!compacta && nombre(p.comida) ? ` · ${nombre(p.comida)}` : ""}</span>
              {!compacta && <Macros v={p.racion} kcal={false} />}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export default function MisPlatos({ comidas, fecha, onDia }) {
  const [platos, setPlatos] = useState(null);
  const [filtro, setFiltro] = useState("");
  const [q, setQ] = useState("");
  const [viendo, setViendo] = useState(null);
  const [editando, setEditando] = useState(null);
  const [conFoto, setConFoto] = useState(false);
  const [error, setError] = useState("");
  const cargar = () => api("platos").then((d) => setPlatos(d.lista)).catch((e) => setError(e.message));
  useEffect(() => { cargar(); }, []);
  const lista = useMemo(() => (platos || []).filter((p) => (!filtro || p.comida === filtro)
    && (!q || p.nombre.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").includes(q.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")))), [platos, filtro, q]);

  if (!platos) return error ? <p className="aviso" role="alert">{error}</p> : <p className="cargando">Cargando…</p>;
  return (
    <div className="mis-platos">
      <div className="mis-platos__acciones">
        <button type="button" className="boton boton--primario" onClick={() => setConFoto(true)}><IconoCamara size={18} /> Nuevo con foto</button>
        <button type="button" className="boton" onClick={() => setEditando({})}><IconoMas size={18} /> A mano</button>
      </div>
      <label className="buscar-platos"><IconoBuscar size={18} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar en mis platos" aria-label="Buscar en mis platos" /></label>
      <div className="chips chips--desliza">
        <button type="button" className={`chip${!filtro ? " es-activo" : ""}`} onClick={() => setFiltro("")}>Todos</button>
        {comidas.map((c) => <button key={c.id} type="button" className={`chip${filtro === c.id ? " es-activo" : ""}`} onClick={() => setFiltro(c.id)}>{c.nombre}</button>)}
      </div>
      {error && <p className="aviso" role="alert">{error}</p>}
      {lista.length ? <ListaPlatos platos={lista} comidas={comidas} onElegir={setViendo} />
        : <div className="vacio"><p>{platos.length ? "Ningún plato con ese filtro." : "Aún no tienes platos. Haz una foto de lo que comes a menudo y guárdalo."}</p></div>}
      {platos.some((p) => p.ejemplo) && <p className="nota mis-platos__nota">Los platos marcados «de ejemplo» son para enseñarte cómo funciona; edítalos o bórralos cuando metas los tuyos.</p>}

      {viendo && <DetallePlato plato={viendo} comidas={comidas} fecha={fecha} onDia={(d) => { onDia?.(d); cargar(); }} onCerrar={() => setViendo(null)}
        onEditar={() => { setEditando(viendo); setViendo(null); }} />}
      {conFoto && <NuevoConFoto comidas={comidas} fecha={fecha} onCerrar={() => setConFoto(false)} onListo={(p) => { setConFoto(false); setEditando(p); }} />}
      {editando && <EditorPlato inicial={editando} comidas={comidas} onCerrar={() => setEditando(null)}
        onGuardado={(p) => { setEditando(null); cargar(); if (p) setViendo(p); }} />}
    </div>
  );
}
