import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { hoyLocal, mover, titularFecha, useSeguirHoy } from "../fechas.js";
import { Hoja } from "./Editor.jsx";
import MisPlatos, { ListaPlatos, ComerPlato } from "./Platos.jsx";
import Pestanas, { usePestana } from "./Pestanas.jsx";
import { ofrecerDeshacer } from "./Deshacer.jsx";
import { IconoIzq, IconoDer, IconoMas, IconoPapelera, IconoCamara, IconoBuscar, IconoCodigo, IconoEstrella, IconoLibro, IconoLapiz, IconoMenos, IconoCerrar } from "./Iconos.jsx";

const NUTRIENTES = ["kcal", "proteinas", "hidratos", "azucares", "grasas", "saturadas", "fibra", "sal"];
export const MACROS = [
  { id: "proteinas", nombre: "Proteína", color: "var(--patina)" },
  { id: "hidratos", nombre: "Hidratos", color: "var(--oro)" },
  { id: "grasas", nombre: "Grasa", color: "var(--rosa)" },
];
const fmt = (n, d = 0) => (Number(n) || 0).toLocaleString("es-ES", { maximumFractionDigits: d });
const escalar = (por100, g) => Object.fromEntries(NUTRIENTES.map((k) => [k, ((por100[k] || 0) * g) / 100]));

// ── Resumen del día ──
function Anillo({ valor, objetivo }) {
  const pct = objetivo ? Math.min(1, valor / objetivo) : 0;
  const pasado = objetivo && valor > objetivo * 1.05;
  const r = 52, c = 2 * Math.PI * r;
  const quedan = Math.round(objetivo - valor);
  return (
    <figure className="anillo" aria-label={`${fmt(valor)} de ${fmt(objetivo)} kcal`}>
      <svg viewBox="0 0 120 120">
        <circle cx="60" cy="60" r={r} className="anillo__fondo" />
        <circle cx="60" cy="60" r={r} className={`anillo__valor${pasado ? " es-pasado" : ""}`} strokeDasharray={`${pct * c} ${c}`} transform="rotate(-90 60 60)" />
      </svg>
      <figcaption>
        <strong>{fmt(Math.abs(quedan))}</strong>
        <span>{quedan >= 0 ? "kcal quedan" : "kcal de más"}</span>
      </figcaption>
    </figure>
  );
}

function Totales({ totales, objetivos }) {
  return (
    <section className="totales tarjeta" aria-label="Resumen del día">
      <Anillo valor={totales.kcal} objetivo={objetivos.kcal} />
      <div className="totales__detalle">
        <p className="totales__kcal"><strong>{fmt(totales.kcal)}</strong> de {fmt(objetivos.kcal)} kcal</p>
        {MACROS.map((m) => {
          const pct = objetivos[m.id] ? Math.min(100, (totales[m.id] / objetivos[m.id]) * 100) : 0;
          return (
            <div key={m.id} className="macro">
              <span className="macro__nombre">{m.nombre}</span>
              <span className="macro__cifra">{fmt(totales[m.id])} / {fmt(objetivos[m.id])} g</span>
              <span className="barra"><span style={{ width: `${pct}%`, background: m.color }} /></span>
            </div>
          );
        })}
        <p className="totales__menores">
          <span>Fibra {fmt(totales.fibra)}/{fmt(objetivos.fibra)} g</span>
          <span className={totales.azucares > objetivos.azucares ? "es-aviso" : ""}>Azúcar {fmt(totales.azucares)}/{fmt(objetivos.azucares)} g</span>
          <span className={totales.sal > objetivos.sal ? "es-aviso" : ""}>Sal {fmt(totales.sal, 1)}/{fmt(objetivos.sal)} g</span>
        </p>
      </div>
    </section>
  );
}

// ── Elegir cantidad de un alimento ──
export function Cantidad({ alimento, onAnadir, onVolver, boton = "Añadir" }) {
  const [g, setG] = useState(String(alimento.racion || 100));
  const [error, setError] = useState("");
  const gramos = Number(g) || 0;
  const v = escalar(alimento, gramos);
  const raciones = [...new Set([alimento.racion, 50, 100, 150, 200].filter(Boolean))].slice(0, 5);
  return (
    <form className="formulario" onSubmit={async (e) => { e.preventDefault(); if (gramos > 0) { try { await onAnadir(alimento, gramos); } catch (err) { setError(err.message); } } }}>
      <div>
        <p className="elegido__nombre">{alimento.nombre}</p>
        <p className="nota">{alimento.marca ? `${alimento.marca}, ` : ""}{fmt(alimento.kcal)} kcal por 100 g</p>
      </div>
      <label className="campo"><span>Cantidad en gramos</span>
        <input type="number" inputMode="decimal" min="1" max="5000" step="any" value={g} onChange={(e) => setG(e.target.value)} autoFocus />
      </label>
      <div className="chips">
        {raciones.map((r) => <button key={r} type="button" className={`chip${gramos === r ? " es-activo" : ""}`} onClick={() => setG(String(r))}>{r === alimento.racion ? `Ración, ${r} g` : `${r} g`}</button>)}
      </div>
      <dl className="valores">
        <div><dt>Calorías</dt><dd>{fmt(v.kcal)} kcal</dd></div>
        {MACROS.map((m) => <div key={m.id}><dt>{m.nombre}</dt><dd>{fmt(v[m.id], 1)} g</dd></div>)}
      </dl>
      {error && <p className="aviso" role="alert">{error}</p>}
      <div className="formulario__pie">
        <button type="button" className="boton" onClick={onVolver}>Volver</button>
        <button type="submit" className="boton boton--primario" disabled={!gramos}>{boton}</button>
      </div>
    </form>
  );
}

function FilaAlimento({ a, onElegir, onFavorito }) {
  return (
    <li className="fila fila--alimento">
      <button type="button" className="fila__texto fila__boton" onClick={() => onElegir(a)}>
        <span className="fila__nombre">{a.nombre}</span>
        <span className="fila__sub">{[a.marca, `${fmt(a.kcal)} kcal/100 g`, `P ${fmt(a.proteinas, 1)} g`, a.origen === "ia" ? "de una foto" : a.origen === "off" ? "Open Food Facts" : null].filter(Boolean).join(", ")}</span>
      </button>
      {onFavorito && (
        <button type="button" className={`redondo redondo--claro${a.favorito ? " es-favorito" : ""}`} aria-pressed={a.favorito} aria-label={a.favorito ? `Quitar ${a.nombre} de favoritos` : `Marcar ${a.nombre} como favorito`} onClick={() => onFavorito(a)}>
          <IconoEstrella size={18} />
        </button>
      )}
    </li>
  );
}

function AlimentoNuevo({ inicial, onCreado, onVolver }) {
  const [f, setF] = useState({ nombre: inicial || "", marca: "", kcal: "", proteinas: "", hidratos: "", azucares: "", grasas: "", saturadas: "", fibra: "", sal: "", racion: "" });
  const [error, setError] = useState("");
  const pon = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const enviar = async (e) => {
    e.preventDefault();
    try { onCreado(await api("alimentos", { metodo: "POST", cuerpo: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, k === "nombre" || k === "marca" ? v : v === "" ? null : Number(v)])) })); }
    catch (err) { setError(err.message); }
  };
  const campo = (k, nombre) => <label className="campo"><span>{nombre}</span><input type="number" inputMode="decimal" min="0" step="any" value={f[k]} onChange={pon(k)} /></label>;
  return (
    <form className="formulario" onSubmit={enviar}>
      <p className="nota">Copia los valores por 100 g de la etiqueta. Si prefieres, haz una foto de la tabla y te la leo.</p>
      <div className="fila-campos">
        <label className="campo"><span>Nombre</span><input required maxLength={80} value={f.nombre} onChange={pon("nombre")} autoFocus /></label>
        <label className="campo"><span>Marca (opcional)</span><input maxLength={40} value={f.marca} onChange={pon("marca")} /></label>
      </div>
      <div className="fila-campos fila-campos--estrecha">
        {campo("kcal", "Kcal")}{campo("proteinas", "Proteína g")}{campo("hidratos", "Hidratos g")}{campo("azucares", "Azúcares g")}
        {campo("grasas", "Grasa g")}{campo("saturadas", "Saturada g")}{campo("fibra", "Fibra g")}{campo("sal", "Sal g")}
        {campo("racion", "Ración g")}
      </div>
      {error && <p className="aviso" role="alert">{error}</p>}
      <div className="formulario__pie">
        <button type="button" className="boton" onClick={onVolver}>Volver</button>
        <button type="submit" className="boton boton--primario">Crear alimento</button>
      </div>
    </form>
  );
}

export function Buscar({ onElegir }) {
  const [q, setQ] = useState("");
  const [locales, setLocales] = useState([]);
  const [fuera, setFuera] = useState(null);
  const [buscandoFuera, setBuscandoFuera] = useState(false);
  const [error, setError] = useState("");
  const [creando, setCreando] = useState(false);
  useEffect(() => {
    let vale = true;
    const t = setTimeout(() => api(`alimentos?q=${encodeURIComponent(q)}`).then((d) => vale && setLocales(d.lista)).catch(() => {}), 150);
    setFuera(null);
    return () => { vale = false; clearTimeout(t); };
  }, [q]);
  const buscarFuera = async () => {
    setBuscandoFuera(true); setError("");
    try { setFuera((await api(`alimentos/fuera?q=${encodeURIComponent(q)}`)).lista); }
    catch (e) { setError(e.message); }
    setBuscandoFuera(false);
  };
  const elegirFuera = async (a) => { try { onElegir(await api("alimentos/fuera", { metodo: "POST", cuerpo: a })); } catch (e) { setError(e.message); } };
  const favorito = async (a) => {
    try {
      await api(`alimentos/${a.id}/favorito`, { metodo: "POST", cuerpo: { favorito: !a.favorito } });
      setLocales((l) => l.map((x) => (x.id === a.id ? { ...x, favorito: !x.favorito } : x)));
    } catch (e) { setError(e.message); }
  };
  if (creando) return <AlimentoNuevo inicial={q} onCreado={onElegir} onVolver={() => setCreando(false)} />;
  return (
    <div className="buscar">
      <form className="buscador buscador--icono" onSubmit={(e) => { e.preventDefault(); if (q.trim().length > 1) buscarFuera(); }} role="search">
        <IconoBuscar size={20} />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Pollo, yogur griego, Hacendado…" aria-label="Buscar alimento" autoFocus />
      </form>
      {!q && <p className="buscar__titulo">Favoritos y recientes</p>}
      {locales.length > 0 && <ul className="filas">{locales.map((a) => <FilaAlimento key={a.id} a={a} onElegir={onElegir} onFavorito={favorito} />)}</ul>}
      {!q && !locales.length && <p className="nota">Aquí aparecerán los alimentos que uses. Busca uno o haz una foto del plato.</p>}
      {q.trim().length > 1 && (
        <>
          {fuera == null && (
            <button type="button" className="boton boton--ancho" onClick={buscarFuera} disabled={buscandoFuera}>
              {buscandoFuera ? "Buscando en Open Food Facts…" : `Buscar «${q.trim()}» en Open Food Facts`}
            </button>
          )}
          {fuera && <p className="buscar__titulo">Open Food Facts</p>}
          {fuera && !fuera.length && <p className="nota">No hay resultados con ese nombre.</p>}
          {fuera?.length > 0 && <ul className="filas">{fuera.map((a, i) => <FilaAlimento key={`${a.codigo}-${i}`} a={a} onElegir={elegirFuera} />)}</ul>}
        </>
      )}
      {error && <p className="aviso" role="alert">{error}</p>}
      <button type="button" className="enlace buscar__crear" onClick={() => setCreando(true)}>Crear un alimento con sus valores</button>
    </div>
  );
}

function Codigo({ onElegir }) {
  const video = useRef(null);
  const [codigo, setCodigo] = useState("");
  const [estado, setEstado] = useState("");
  const [camara, setCamara] = useState(false);
  const soporta = typeof window !== "undefined" && "BarcodeDetector" in window && navigator.mediaDevices?.getUserMedia;

  const buscar = useCallback(async (c) => {
    setEstado("Buscando el producto…");
    try { onElegir(await api(`alimentos/codigo/${c}`)); }
    catch (e) { setEstado(e.message); }
  }, [onElegir]);

  useEffect(() => {
    if (!camara) return;
    let flujo, parar = false;
    (async () => {
      try {
        flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        video.current.srcObject = flujo;
        await video.current.play();
        const detector = new window.BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] });
        while (!parar) {
          const r = await detector.detect(video.current).catch(() => []);
          if (r[0]?.rawValue) { parar = true; navigator.vibrate?.(60); setCamara(false); setCodigo(r[0].rawValue); buscar(r[0].rawValue); break; }
          await new Promise((ok) => setTimeout(ok, 250));
        }
      } catch { setEstado("No puedo abrir la cámara. Escribe el código a mano."); setCamara(false); }
    })();
    return () => { parar = true; flujo?.getTracks().forEach((t) => t.stop()); };
  }, [camara, buscar]);

  return (
    <div className="codigo">
      {camara ? (
        <div className="codigo__visor">
          <video ref={video} playsInline muted />
          <span className="codigo__marco" aria-hidden="true" />
          <button type="button" className="boton" onClick={() => setCamara(false)}>Cancelar</button>
        </div>
      ) : soporta ? (
        <button type="button" className="boton boton--primario boton--ancho" onClick={() => { setEstado(""); setCamara(true); }}><IconoCodigo size={20} /> Escanear con la cámara</button>
      ) : (
        <p className="nota">Este navegador no lee códigos con la cámara. Escribe los números que hay bajo las barras.</p>
      )}
      <form className="codigo__manual" onSubmit={(e) => { e.preventDefault(); buscar(codigo.trim()); }}>
        <label className="campo"><span>Código de barras</span>
          <input inputMode="numeric" pattern="\d{6,14}" value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))} placeholder="8410000000000" />
        </label>
        <button type="submit" className="boton" disabled={codigo.length < 6}>Buscar</button>
      </form>
      {estado && <p className="nota" role="status">{estado}</p>}
    </div>
  );
}

// Reduce la foto a 1280 px de lado mayor en JPEG antes de enviarla.
const FOTOS_MAX = 4;

export async function prepararFoto(archivo) {
  const img = await createImageBitmap(archivo);
  const escala = Math.min(1, 1280 / Math.max(img.width, img.height));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.round(img.width * escala); lienzo.height = Math.round(img.height * escala);
  lienzo.getContext("2d").drawImage(img, 0, 0, lienzo.width, lienzo.height);
  return lienzo.toDataURL("image/jpeg", 0.85);
}

// Modo de IA del servidor (claude, api o no): se pregunta una vez por sesión.
// «clave»: el propio dispositivo guarda la clave de la API (Aurelia de bolsillo); en el servidor nunca viene.
let modoIAPromesa = null;
const modoIA = () => (modoIAPromesa ??= api("comida/ia").catch(() => ({ modo: "claude" })));

function ClaveApi({ onCambio }) {
  const [clave, setClave] = useState("");
  const [error, setError] = useState("");
  const guardar = async (e) => {
    e.preventDefault(); setError("");
    try { const d = await api("comida/ia/clave", { metodo: "PUT", cuerpo: { clave } }); modoIAPromesa = Promise.resolve(d); onCambio(d); }
    catch (err) { setError(err.message); }
  };
  return (
    <form className="foto__inicio" onSubmit={guardar}>
      <p className="nota">Para que Claude analice tus fotos, pega tu clave de la API de Claude (consíguela en console.anthropic.com). Se guarda solo en este móvil y la foto va directa a Claude; cada análisis cuesta unos céntimos en tu cuenta.</p>
      <label className="campo"><span>Clave de la API</span>
        <input type="password" autoComplete="off" spellCheck={false} value={clave} onChange={(e) => setClave(e.target.value)} placeholder="sk-ant-…" />
      </label>
      {error && <p className="aviso" role="alert">{error}</p>}
      <div className="botones"><button type="submit" className="boton boton--primario" disabled={!clave.trim()}>Guardar clave</button></div>
      <p className="nota">Sin clave también puedes apuntar la comida con el buscador, el código de barras o tus platos.</p>
    </form>
  );
}

export function Foto({ comida, fecha, onGuardado, onPlato, texto = false }) {
  const [ia, setIa] = useState(null);
  const modo = ia?.modo ?? null;
  useEffect(() => { let vale = true; modoIA().then((d) => vale && setIa(d)); return () => { vale = false; }; }, []);
  const quitarClave = async () => {
    try { const d = await api("comida/ia/clave", { metodo: "PUT", cuerpo: { clave: "" } }); modoIAPromesa = Promise.resolve(d); setIa(d); } catch { /* sigue igual */ }
  };
  const [vistas, setVistas] = useState([]); // hasta 4 fotos de lo mismo: el plato y, si quieres, el envase o la etiqueta
  const vista = vistas[0] || null;
  const [comentario, setComentario] = useState("");
  const [estado, setEstado] = useState("listo");
  const [res, setRes] = useState(null);
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");
  const [correccion, setCorreccion] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [aPlatos, setAPlatos] = useState(false);
  const [nombrePlato, setNombrePlato] = useState("");
  const camara = useRef(null), galeria = useRef(null);

  const elegir = async (e) => {
    const fs = [...(e.target.files || [])];
    e.target.value = "";
    if (!fs.length) return;
    setError(""); setRes(null);
    try {
      const nuevas = await Promise.all(fs.slice(0, FOTOS_MAX - vistas.length).map(prepararFoto));
      setVistas((v) => [...v, ...nuevas].slice(0, FOTOS_MAX));
      if (fs.length > FOTOS_MAX - vistas.length) setError(`Como mucho ${FOTOS_MAX} fotos: me quedo con las primeras.`);
    } catch { setError("No puedo leer esa imagen. Prueba con otra."); }
  };
  // Las fotos de apoyo (la etiqueta, el envase) solo sirven para el análisis: al guardar o descartar se borran.
  const soltarExtras = (r) => (r?.fotos || []).slice(1).forEach((f) => api(`fotos/${f}`, { metodo: "DELETE" }).catch(() => {}));
  // Cada alimento guarda sus valores por gramo para poder cambiar la cantidad.
  const ponResultado = (r) => { setRes(r); setNombrePlato(r.alimentos.length === 1 ? r.alimentos[0].nombre : r.busqueda ? r.busqueda[0].toUpperCase() + r.busqueda.slice(1) : ""); setItems(r.alimentos.map((a) => ({ ...a, base: a.gramos, original: { ...a } }))); };
  const analizar = async () => {
    setEstado("analizando"); setError("");
    try {
      ponResultado(await api("comida/analizar", { metodo: "POST", cuerpo: texto ? { descripcion } : { imagenes: vistas, comentario } }));
      setEstado("listo");
    } catch (e) { setError(e.message); setEstado("listo"); }
  };
  // Reanalizar la misma foto con lo que el usuario corrige; Claude ve su análisis anterior con los cambios hechos a mano.
  const reanalizar = async () => {
    if (!correccion.trim()) return;
    setEstado("analizando"); setError("");
    try {
      const anterior = { nota: res.nota, alimentos: items.map((x) => ({ ...x, gramos: Number(x.gramos) })) };
      ponResultado(await api("comida/analizar", { metodo: "POST", cuerpo: texto ? { descripcion, foto: res.foto, correccion, anterior } : { fotos: res.fotos || [res.foto], comentario, correccion, anterior } }));
      if (texto) setDescripcion((c) => `${c}. ${correccion.trim()}`.slice(0, 400));
      else setComentario((c) => [c, correccion.trim()].filter(Boolean).join(". ").slice(0, 300));
      setCorreccion("");
      setEstado("listo");
    } catch (e) { setError(e.message); setEstado("listo"); }
  };
  const cambiar = (i, k, v) => setItems((l) => l.map((x, j) => {
    if (j !== i) return x;
    if (k !== "gramos") return { ...x, [k]: v };
    const g = Number(v) || 0;
    const f = x.base ? g / x.base : 0;
    return { ...x, gramos: v, ...Object.fromEntries(NUTRIENTES.map((n) => [n, x.original[n] * f])) };
  }));
  const guardar = async () => {
    setEstado("guardando");
    try {
      const lista = items.map((x) => ({ ...x, gramos: Number(x.gramos) }));
      const d = await api("comida/lote", { metodo: "POST", cuerpo: { fecha, comida, foto: res.foto, items: lista } });
      if (aPlatos) await api("platos", { metodo: "POST", cuerpo: { nombre: nombrePlato.trim() || lista[0].nombre, comida, raciones: 1, foto: res.foto, descripcion: texto ? descripcion : comentario, ingredientes: lista } });
      soltarExtras(res);
      onGuardado(d);
    } catch (e) { setError(e.message); setEstado("listo"); }
  };
  const total = items.reduce((a, x) => a + (x.kcal || 0), 0);

  return (
    <div className="foto">
      <input ref={camara} type="file" accept="image/*" capture="environment" hidden onChange={elegir} />
      <input ref={galeria} type="file" accept="image/*" multiple hidden onChange={elegir} />
      {modo === "no" && ia?.clave && <ClaveApi onCambio={setIa} />}
      {modo === "no" && !ia?.clave && (
        <div className="foto__inicio">
          <p className="nota">El análisis de fotos está apagado en este servidor. Apunta la comida con el buscador, el código de barras o tus platos.</p>
          <p className="nota">Para encenderlo, pon una clave de la API de Claude (<code>ANTHROPIC_API_KEY</code>) o usa la imagen con Claude Code. Lo explica la guía de instalación.</p>
        </div>
      )}
      {texto && !res && modo !== "no" && (
        <form className="foto__inicio" onSubmit={(e) => { e.preventDefault(); if (descripcion.trim()) analizar(); }}>
          <p className="nota">Cuéntale a Claude qué has comido, con las cantidades si las sabes. Te lo desglosa, le busca una foto y luego tú lo corriges.</p>
          <label className="campo"><span>Qué has comido</span>
            <textarea rows={3} maxLength={400} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} disabled={estado === "analizando"}
              placeholder="Un tercio de cerveza Águila. O: un plato de lentejas con chorizo y un trozo de pan." />
          </label>
          {estado === "analizando" && <p className="foto__analizando foto__analizando--texto" role="status"><span className="pulso" aria-hidden="true" />Claude está pensándolo…<small>unos 15 segundos</small></p>}
          <div className="botones"><button type="submit" className="boton boton--primario" disabled={!descripcion.trim() || estado === "analizando"}>Analizar con Claude</button></div>
        </form>
      )}
      {!texto && !vista && modo !== "no" && (
        <div className="foto__inicio">
          <p className="nota">{onPlato
            ? "Haz una foto de tu plato y cuéntale qué lleva y cómo lo haces. Claude separa los ingredientes con sus gramos; tú lo corriges y queda guardado."
            : "Haz una foto del plato, de la etiqueta o del producto, o sube una captura. Claude separa cada alimento y estima gramos y nutrientes; luego tú lo corriges."}</p>
          <div className="botones">
            <button type="button" className="boton boton--primario" onClick={() => camara.current.click()}><IconoCamara size={20} /> Hacer foto</button>
            <button type="button" className="boton" onClick={() => galeria.current.click()}>Elegir de la galería</button>
          </div>
          {ia?.clave && <p className="nota">Usas tu clave de la API de Claude, guardada en este móvil. <button type="button" className="enlace" onClick={quitarClave}>Quitar la clave</button></p>}
        </div>
      )}
      {vista && (
        <>
          <div className="foto__marco">
            <img src={vista} alt="Foto de la comida" />
            {estado === "analizando" && <div className="foto__analizando" role="status"><span className="pulso" aria-hidden="true" />{res ? "Claude está aplicando tu corrección…" : vistas.length > 1 ? `Claude está mirando las ${vistas.length} fotos…` : "Claude está mirando el plato…"}<small>unos 15 segundos</small></div>}
          </div>
          {(vistas.length > 1 || !res) && (
            <ul className="fotos-extra" aria-label="Fotos para analizar">
              {vistas.map((v, i) => (
                <li key={i}>
                  <img src={v} alt={i === 0 ? "Foto principal" : `Foto ${i + 1}`} />
                  {!res && estado !== "analizando" && <button type="button" className="fotos-extra__quitar" onClick={() => setVistas((l) => l.filter((_, j) => j !== i))} aria-label={`Quitar la foto ${i + 1}`}><IconoCerrar size={14} /></button>}
                </li>
              ))}
              {!res && vistas.length < FOTOS_MAX && estado !== "analizando" && (
                <li>
                  <button type="button" className="fotos-extra__mas" onClick={() => camara.current.click()} aria-label="Añadir otra foto con la cámara"><IconoCamara size={20} /><span>Otra foto</span></button>
                </li>
              )}
            </ul>
          )}
          {!res && (
            <>
              <p className="nota fotos-extra__nota">¿Tienes el envase o la etiqueta de algo del plato? Añade su foto{vistas.length < FOTOS_MAX ? <> (o <button type="button" className="enlace" onClick={() => galeria.current.click()}>elígela de la galería</button>)</> : null} y Claude usará sus valores exactos. Hasta {FOTOS_MAX} fotos.</p>
              <label className="campo"><span>{onPlato ? "Qué lleva y cómo lo haces" : "Comentario (opcional)"}</span>
                {onPlato
                  ? <textarea rows={3} maxLength={300} value={comentario} onChange={(e) => setComentario(e.target.value)} placeholder="Pizza casera: masa con 250 g de harina, tomate, 150 g de mozzarella, jamón y champiñones. Salen dos raciones." />
                  : <input maxLength={300} value={comentario} onChange={(e) => setComentario(e.target.value)} placeholder="Media ración, con aceite de oliva, marca Hacendado…" />}
              </label>
              <div className="botones">
                <button type="button" className="boton" onClick={() => setVistas([])} disabled={estado === "analizando"}>Empezar de nuevo</button>
                <button type="button" className="boton boton--primario" onClick={analizar} disabled={estado === "analizando"}>Analizar con Claude</button>
              </div>
            </>
          )}
        </>
      )}
      {res && (
        <div className="borrador">
          {texto && (res.foto
            ? <img className="borrador__foto" src={`/api/fotos/${res.foto}`} alt={`Foto de ${res.busqueda || "la comida"}`} />
            : <p className="nota">No he encontrado una foto para esto; se guarda sin ella.</p>)}
          {texto && estado === "analizando" && <p className="foto__analizando foto__analizando--texto" role="status"><span className="pulso" aria-hidden="true" />Claude está aplicando tu corrección…</p>}
          {res.nota && <p className="borrador__nota">{res.nota}</p>}
          {!items.length && <p className="nota">{texto ? "No he entendido qué comida es. Corrígelo abajo." : "No he encontrado comida en la foto."}</p>}
          <ul className="borrador__lista">
            {items.map((x, i) => (
              <li key={i} className="borrador__item">
                <input className="borrador__nombre" value={x.nombre} onChange={(e) => cambiar(i, "nombre", e.target.value)} aria-label="Nombre del alimento" />
                <span className={`confianza confianza--${x.confianza}`} title={`Confianza ${x.confianza}`}>{x.confianza}</span>
                <label className="borrador__gramos">
                  <input type="number" inputMode="decimal" min="1" value={x.gramos} onChange={(e) => cambiar(i, "gramos", e.target.value)} aria-label={`Gramos de ${x.nombre}`} /> g
                </label>
                <span className="borrador__kcal">{fmt(x.kcal)} kcal</span>
                <button type="button" className="redondo redondo--claro" onClick={() => setItems((l) => l.filter((_, j) => j !== i))} aria-label={`Quitar ${x.nombre}`}><IconoPapelera size={18} /></button>
                <input type="range" className="borrador__deslizador" min={Math.max(1, Math.round(x.base * 0.25))} max={Math.round(x.base * 2.5)} value={Number(x.gramos) || 0}
                  onChange={(e) => cambiar(i, "gramos", e.target.value)} aria-label={`Ajustar gramos de ${x.nombre}`} />
                <span className="borrador__macros">P {fmt(x.proteinas, 1)} · H {fmt(x.hidratos, 1)} · G {fmt(x.grasas, 1)}{x.nota ? ` — ${x.nota}` : ""}</span>
              </li>
            ))}
          </ul>
          <form className="borrador__corregir" onSubmit={(e) => { e.preventDefault(); reanalizar(); }}>
            <label className="campo"><span>¿Algo que corregir?</span>
              <textarea rows={2} maxLength={300} value={correccion} onChange={(e) => setCorreccion(e.target.value)}
                placeholder="Llevaba nata y un chorro de aceite; la ración era más grande…" disabled={estado === "analizando"} />
            </label>
            <button type="submit" className="boton" disabled={!correccion.trim() || estado === "analizando"}>
              {estado === "analizando" ? "Claude está revisándolo…" : "Volver a analizar"}</button>
          </form>
          {!onPlato && items.length > 0 && (
            <div className="borrador__platos">
              <label className="interruptor-linea"><input type="checkbox" checked={aPlatos} onChange={(e) => setAPlatos(e.target.checked)} /> Guardarlo también en Mis platos</label>
              {aPlatos && <label className="campo"><span>Nombre en Mis platos</span><input maxLength={80} value={nombrePlato} onChange={(e) => setNombrePlato(e.target.value)} placeholder={items[0]?.nombre} /></label>}
            </div>
          )}
          {error && <p className="aviso" role="alert">{error}</p>}
          <div className="formulario__pie">
            <button type="button" className="boton" onClick={() => { (res.fotos || [res.foto]).filter(Boolean).forEach((f) => api(`fotos/${f}`, { metodo: "DELETE" }).catch(() => {})); setVistas([]); setRes(null); setCorreccion(""); }}>Descartar</button>
            {onPlato
              ? <button type="button" className="boton boton--primario" disabled={!items.length} onClick={() => { soltarExtras(res); onPlato({ foto: res.foto, comentario, items: items.map((x) => ({ ...x, gramos: Number(x.gramos) })) }); }}>Seguir con el plato</button>
              : <button type="button" className="boton boton--primario" disabled={!items.length || estado === "guardando"} onClick={guardar}>Guardar {fmt(total)} kcal</button>}
          </div>
        </div>
      )}
      {error && !res && <p className="aviso" role="alert">{error}</p>}
    </div>
  );
}

function MisComidas({ comida, fecha, onHecho }) {
  const [lista, setLista] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { api("comidas-guardadas").then((d) => setLista(d.lista)).catch((e) => setError(e.message)); }, []);
  const usar = async (g) => { try { onHecho(await api("comidas-guardadas/usar", { metodo: "POST", cuerpo: { id: g.id, fecha, comida } })); } catch (e) { setError(e.message); } };
  const copiar = async () => {
    try { onHecho(await api("comida/copiar", { metodo: "POST", cuerpo: { fecha, comida } })); } catch (e) { setError(e.message); }
  };
  const borrar = async (g) => { try { await api(`comidas-guardadas/${g.id}`, { metodo: "DELETE" }); setLista((l) => l.filter((x) => x.id !== g.id)); } catch (e) { setError(e.message); } };
  return (
    <div className="mis-comidas">
      <button type="button" className="boton boton--ancho" onClick={copiar}>Repetir lo que comí ayer aquí</button>
      {error && <p className="nota" role="status">{error}</p>}
      <p className="buscar__titulo">Comidas guardadas</p>
      {lista && !lista.length && <p className="nota">Guarda una comida que repitas (el desayuno de siempre, por ejemplo) desde su menú y la añadirás de un toque.</p>}
      <ul className="filas">
        {lista?.map((g) => (
          <li key={g.id} className="fila fila--alimento">
            <button type="button" className="fila__texto fila__boton" onClick={() => usar(g)}>
              <span className="fila__nombre">{g.nombre}</span>
              <span className="fila__sub">{g.items.map((x) => x.nombre).join(", ")}, {fmt(g.kcal)} kcal</span>
            </button>
            <button type="button" className="redondo redondo--claro" onClick={() => borrar(g)} aria-label={`Borrar ${g.nombre}`}><IconoPapelera size={18} /></button>
          </li>
        ))}
      </ul>
    </div>
  );
}

const PESTANAS = [
  { id: "platos", nombre: "Mis platos", Icono: IconoEstrella },
  { id: "foto", nombre: "Foto", Icono: IconoCamara },
  { id: "texto", nombre: "Describir", Icono: IconoLapiz },
  { id: "buscar", nombre: "Buscar", Icono: IconoBuscar },
  { id: "codigo", nombre: "Código", Icono: IconoCodigo },
  { id: "mis", nombre: "Repetir", Icono: IconoLibro },
];

function PlatosParaAnadir({ comida, comidas, fecha, onDia, onCerrar }) {
  const [platos, setPlatos] = useState(null);
  const [plato, setPlato] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { api(`platos?comida=${comida}`).then((d) => setPlatos(d.lista)).catch((e) => setError(e.message)); }, [comida]);
  if (error) return <p className="aviso" role="alert">{error}</p>;
  if (!platos) return <p className="cargando">Cargando…</p>;
  if (plato) {
    return (
      <div className="anadir-plato">
        <button type="button" className="enlace" onClick={() => setPlato(null)}>‹ Todos mis platos</button>
        <p className="elegido__nombre">{plato.nombre}</p>
        <ComerPlato plato={plato} comida={comida} comidas={comidas} fecha={fecha} onDia={onDia} onHecho={onCerrar} />
      </div>
    );
  }
  return (
    <>
      <Recientes comida={comida} fecha={fecha} onDia={onDia} onCerrar={onCerrar} />
      {platos.length ? <ListaPlatos platos={platos} comidas={comidas} onElegir={setPlato} compacta />
        : <div className="vacio"><p>Aún no tienes platos guardados. Créalos en Comida › Mis platos.</p></div>}
    </>
  );
}

// Lo último apuntado (de foto, del buscador o descrito), para volver a ponerlo de un toque.
function Recientes({ comida, fecha, onDia, onCerrar }) {
  const [lista, setLista] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { api("comida/recientes").then((d) => setLista(d.lista)).catch(() => setLista([])); }, []);
  if (!lista?.length) return null;
  const poner = async (x) => { try { onDia(await api(`comida/registro/${x.id}/repetir`, { metodo: "POST", cuerpo: { fecha, comida } })); onCerrar(); } catch (e) { setError(e.message); } };
  return (
    <div className="recientes">
      <p className="buscar__titulo">Lo último que apuntaste</p>
      {error && <p className="aviso" role="alert">{error}</p>}
      <ul className="filas">
        {lista.slice(0, 5).map((x) => (
          <li key={x.id} className="fila fila--alimento">
            <button type="button" className="fila__texto fila__boton" onClick={() => poner(x)}>
              <span className="fila__nombre">{x.nombre}</span>
              <span className="fila__sub">{fmt(x.gramos)} g, {fmt(x.kcal)} kcal</span>
            </button>
            <span className="fila__mas" aria-hidden="true"><IconoMas size={18} /></span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Anadir({ comida, comidas, fecha, onDia, onCerrar }) {
  const [pestana, setPestana] = useState(() => localStorage.getItem("aurelia-pestana-comida") || "platos");
  const [elegido, setElegido] = useState(null);
  const [destino, setDestino] = useState(comida);
  const ir = (p) => { setPestana(p); setElegido(null); localStorage.setItem("aurelia-pestana-comida", p); };
  const anadir = async (a, gramos) => { onDia(await api("comida/registro", { metodo: "POST", cuerpo: { fecha, comida: destino, alimento_id: a.id, gramos } })); onCerrar(); };
  const nombre = comidas.find((c) => c.id === destino)?.nombre;
  return (
    <Hoja titulo={`Añadir a ${nombre?.toLowerCase()}`} onCerrar={onCerrar}>
      <div className="anadir">
        <div className="segmentos segmentos--ancho" role="tablist">
          {PESTANAS.map((p) => (
            <button key={p.id} type="button" role="tab" aria-selected={pestana === p.id} className={`segmento${pestana === p.id ? " es-activo" : ""}`} onClick={() => ir(p.id)}>
              <p.Icono size={18} /><span>{p.nombre}</span>
            </button>
          ))}
        </div>
        <label className="campo campo--linea anadir__destino"><span>Va a</span>
          <select value={destino} onChange={(e) => setDestino(e.target.value)}>{comidas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select>
        </label>
        {elegido ? <Cantidad alimento={elegido} onAnadir={anadir} onVolver={() => setElegido(null)} /> : (
          <>
            {pestana === "platos" && <PlatosParaAnadir comida={destino} comidas={comidas} fecha={fecha} onDia={onDia} onCerrar={onCerrar} />}
            {pestana === "foto" && <Foto comida={destino} fecha={fecha} onGuardado={(d) => { onDia(d); onCerrar(); }} />}
            {pestana === "texto" && <Foto texto comida={destino} fecha={fecha} onGuardado={(d) => { onDia(d); onCerrar(); }} />}
            {pestana === "buscar" && <Buscar onElegir={setElegido} />}
            {pestana === "codigo" && <Codigo onElegir={setElegido} />}
            {pestana === "mis" && <MisComidas comida={destino} fecha={fecha} onHecho={(d) => { onDia(d); onCerrar(); }} />}
          </>
        )}
      </div>
    </Hoja>
  );
}

// Raciones: «2», «1,5», «½».
export const fmtRaciones = (r) => (r === 0.5 ? "½" : Number(r).toLocaleString("es-ES", { maximumFractionDigits: 2 }));
// Una ración más de lo apuntado («de esto me tomo otra»), con la opción de deshacer. De ½ o 1,5 se pasa al entero siguiente.
export async function otraRacion(x, onDia) {
  const r = Math.floor(x.raciones ?? 1) + 1;
  onDia(await api(`comida/registro/${x.id}/raciones`, { metodo: "PUT", cuerpo: { raciones: r } }));
  ofrecerDeshacer(`${x.nombre}: ${fmtRaciones(r)} raciones`, async () => onDia(await api(`comida/registro/${x.id}/raciones`, { metodo: "PUT", cuerpo: { raciones: x.raciones ?? 1 } })));
}

export function EditarItem({ item: inicial, comidas, onDia, onCerrar }) {
  // Las raciones se cambian al momento; el resto (gramos, comida) al pulsar Guardar.
  const [item, setItem] = useState(inicial);
  const [g, setG] = useState(String(inicial.gramos));
  const [comida, setComida] = useState(inicial.comida);
  const [error, setError] = useState("");
  const [enPlatos, setEnPlatos] = useState(!!inicial.plato_id);
  const f = (Number(g) || 0) / item.gramos;
  const raciones = item.raciones ?? 1, unidad = item.unidad_g ?? item.gramos;
  const ponerRaciones = async (r) => {
    try {
      const d = await api(`comida/registro/${item.id}/raciones`, { metodo: "PUT", cuerpo: { raciones: r } });
      onDia(d);
      const nuevo = d.items.find((x) => x.id === item.id);
      if (nuevo) { setItem(nuevo); setG(String(nuevo.gramos)); }
      setError("");
    } catch (err) { setError(err.message); }
  };
  const menos = raciones > 1 ? Math.ceil(raciones) - 1 || 0.5 : 0.5;
  const guardar = async (e) => { e.preventDefault(); try { onDia(await api(`comida/registro/${item.id}`, { metodo: "PUT", cuerpo: { gramos: Number(g), comida } })); onCerrar(); } catch (err) { setError(err.message); } };
  const borrar = async () => {
    try {
      onDia(await api(`comida/registro/${item.id}`, { metodo: "DELETE" })); onCerrar();
      ofrecerDeshacer(`Borrado: ${item.nombre}`, async () => onDia(await api(`comida/registro/${item.id}/restaurar`, { metodo: "POST" })));
    } catch (err) { setError(err.message); }
  };
  const aPlatos = async () => {
    try { await api(`platos/desde-registro/${item.id}`, { metodo: "POST", cuerpo: { comida } }); setEnPlatos(true); setError(""); }
    catch (err) { setError(err.message); }
  };
  return (
    <Hoja titulo={item.nombre} onCerrar={onCerrar}>
      <form className="formulario" onSubmit={guardar}>
        {item.foto && <img className="item__foto" src={`/api/fotos/${item.foto}`} alt="Foto con la que se registró" />}
        <div className="raciones" role="group" aria-labelledby="t-raciones">
          <span id="t-raciones" className="raciones__eti">Raciones</span>
          <div className="raciones__control">
            <button type="button" className="redondo" onClick={() => ponerRaciones(menos)} disabled={raciones <= 0.5} aria-label="Una ración menos"><IconoMenos size={18} /></button>
            <strong className="raciones__cifra" aria-live="polite">{fmtRaciones(raciones)}</strong>
            <button type="button" className="redondo" onClick={() => ponerRaciones(Math.floor(raciones) + 1)} aria-label="Una ración más"><IconoMas size={18} /></button>
          </div>
          <p className="nota raciones__nota">Una ración: {fmt(unidad)} g, lo que apuntaste la primera vez.</p>
        </div>
        <div className="fila-campos">
          <label className="campo"><span>Gramos en total</span><input type="number" inputMode="decimal" min="1" step="any" required value={g} onChange={(e) => setG(e.target.value)} /></label>
          <label className="campo"><span>Comida</span><select value={comida} onChange={(e) => setComida(e.target.value)}>{comidas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></label>
        </div>
        <div className="item__acciones">
          {enPlatos
            ? <span className="item__hecho"><IconoEstrella size={16} /> En Mis platos</span>
            : <button type="button" className="boton boton--pequeno" onClick={aPlatos}><IconoEstrella size={16} /> Guardar en Mis platos</button>}
        </div>
        <dl className="valores">
          <div><dt>Calorías</dt><dd>{fmt(item.kcal * f)} kcal</dd></div>
          {MACROS.map((m) => <div key={m.id}><dt>{m.nombre}</dt><dd>{fmt(item[m.id] * f, 1)} g</dd></div>)}
          <div><dt>Fibra</dt><dd>{fmt(item.fibra * f, 1)} g</dd></div>
          <div><dt>Azúcares</dt><dd>{fmt(item.azucares * f, 1)} g</dd></div>
          <div><dt>Saturada</dt><dd>{fmt(item.saturadas * f, 1)} g</dd></div>
          <div><dt>Sal</dt><dd>{fmt(item.sal * f, 2)} g</dd></div>
        </dl>
        {error && <p className="aviso" role="alert">{error}</p>}
        <div className="formulario__pie">
          <button type="button" className="boton boton--peligro" onClick={borrar}>Quitar</button>
          <button type="submit" className="boton boton--primario">Guardar</button>
        </div>
      </form>
    </Hoja>
  );
}

function GuardarComida({ comida, fecha, onCerrar }) {
  const [nombre, setNombre] = useState("");
  const [hecho, setHecho] = useState(false);
  const [error, setError] = useState("");
  const enviar = async (e) => {
    e.preventDefault();
    try { await api("comidas-guardadas", { metodo: "POST", cuerpo: { nombre, fecha, comida: comida.id } }); setHecho(true); setTimeout(onCerrar, 900); }
    catch (err) { setError(err.message); }
  };
  return (
    <Hoja titulo={`Guardar ${comida.nombre.toLowerCase()}`} onCerrar={onCerrar}>
      <form className="formulario" onSubmit={enviar}>
        <p className="nota">La tendrás en «Mis comidas» para añadirla entera de un toque.</p>
        <label className="campo"><span>Nombre</span><input required maxLength={60} value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Desayuno de siempre" autoFocus /></label>
        {error && <p className="aviso" role="alert">{error}</p>}
        <div className="formulario__pie"><button type="submit" className="boton boton--primario" disabled={hecho}>{hecho ? "Guardada" : "Guardar"}</button></div>
      </form>
    </Hoja>
  );
}

function TrayectoriaComida() {
  const [t, setT] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { api("comida/trayectoria").then(setT).catch((e) => setError(e.message)); }, []);
  if (!t) return error ? <p className="aviso" role="alert">{error}</p> : <p className="cargando">Cargando…</p>;
  const o = t.objetivos;
  const max = Math.max(o.kcal * 1.35, ...t.dias.map((d) => d.kcal || 0));
  return (
    <div className="trayectoria">
      <div className="cifras-grandes">
        <div><strong>{t.medias.semana.kcal != null ? fmt(t.medias.semana.kcal) : "—"}</strong><span>kcal de media esta semana</span></div>
        <div><strong>{t.dentro}/{t.registrados}</strong><span>días en tu objetivo (±10 %)</span></div>
        <div><strong>{t.proteina_ok}/{t.registrados}</strong><span>días con tu proteína</span></div>
      </div>
      <section className="tarjeta">
        <h2 className="tarjeta__titulo">Calorías · 30 días</h2>
        <div className="columnas columnas--mes" role="img" aria-label={`Calorías de los últimos 30 días frente a tu objetivo de ${o.kcal} kcal`}>
          {t.dias.map((d) => {
            const pct = d.kcal == null ? 0 : d.kcal / o.kcal;
            return <span key={d.fecha} className={`columnas__col${d.kcal == null ? " es-vacio" : pct > 1.1 ? " es-aviso" : pct >= 0.9 ? " es-bien" : ""}`} style={{ height: d.kcal == null ? "3%" : `${(d.kcal / max) * 100}%` }} title={`${d.fecha}: ${d.kcal == null ? "sin registro" : `${fmt(d.kcal)} kcal`}`} />;
          })}
          <i className="columnas__objetivo" style={{ bottom: `${(o.kcal / max) * 100}%` }} />
        </div>
        <p className="leyenda leyenda--items"><span><span className="leyenda__linea" /> Objetivo, {fmt(o.kcal)} kcal</span><span><span className="punto punto--bien" /> En objetivo</span><span><span className="punto punto--aviso" /> Por encima</span></p>
      </section>
      <section className="tarjeta">
        <h2 className="tarjeta__titulo">Medias</h2>
        <table className="tabla-valores">
          <thead><tr><th scope="col"><span className="solo-lector">Dato</span></th><th scope="col">7 días</th><th scope="col">30 días</th><th scope="col">Objetivo</th></tr></thead>
          <tbody>
            <tr><th scope="row">Calorías</th><td>{t.medias.semana.kcal != null ? fmt(t.medias.semana.kcal) : "—"}</td><td>{t.medias.mes.kcal != null ? fmt(t.medias.mes.kcal) : "—"}</td><td>{fmt(o.kcal)}</td></tr>
            <tr><th scope="row">Proteína</th><td>{t.medias.semana.proteinas != null ? `${fmt(t.medias.semana.proteinas)} g` : "—"}</td><td>{t.medias.mes.proteinas != null ? `${fmt(t.medias.mes.proteinas)} g` : "—"}</td><td>{fmt(o.proteinas)} g</td></tr>
          </tbody>
        </table>
        <p className="nota">Cuentan solo los días en los que apuntaste algo: {t.medias.semana.dias} esta semana, {t.medias.mes.dias} en el mes.</p>
      </section>
      {t.mas_comidos.length > 0 && (
        <section className="tarjeta">
          <h2 className="tarjeta__titulo">Lo que más comes</h2>
          <ul className="filas">{t.mas_comidos.map((m) => <li key={m.nombre} className="fila"><span className="fila__texto"><span className="fila__nombre">{m.nombre}</span><span className="fila__sub">{fmt(m.kcal)} kcal de media</span></span><strong className="cifra-oro">{m.veces}×</strong></li>)}</ul>
        </section>
      )}
    </div>
  );
}

export default function Comida({ onIrPerfil }) {
  const [p, setP] = usePestana("comida", ["dia", "platos", "trayectoria"]);
  const [fecha, setFecha] = useState(hoyLocal());
  const [dia, setDia] = useState(null);
  const [error, setError] = useState("");
  const [anadir, setAnadir] = useState(null);
  const [editar, setEditar] = useState(null);
  const [guardar, setGuardar] = useState(null);
  const hoy = useSeguirHoy(fecha, setFecha);
  useEffect(() => {
    let vale = true;
    api(`comida?fecha=${fecha}`).then((d) => { if (vale) { setDia(d); setError(""); } }).catch((e) => vale && setError(e.message));
    return () => { vale = false; };
  }, [fecha]);
  const t = titularFecha(fecha);

  return (
    <div className="comida">
      <header className="cabecera-zona"><h1 className="titulo-zona">Comida</h1></header>
      <Pestanas etiqueta="Secciones de comida" valor={p} onCambiar={setP} opciones={[["dia", "Día"], ["platos", "Mis platos"], ["trayectoria", "Trayectoria"]]} />
      {p === "platos" && dia && <MisPlatos comidas={dia.comidas} fecha={hoy} onDia={(d) => { if (fecha === hoy) setDia(d); }} />}
      {p === "trayectoria" && <TrayectoriaComida />}
      {p === "dia" && <>
      <header className="cabecera-dia cabecera-dia--compacta">
        <button type="button" className="redondo redondo--claro" onClick={() => setFecha(mover(fecha, -1))} aria-label="Día anterior"><IconoIzq /></button>
        <div className="cabecera-dia__texto">
          <h2 className="titulo-dia">{t.dia} {t.numero}</h2>
          <p className="cabecera-dia__mes">
            de {t.mes}
            {fecha !== hoy && <button type="button" className="enlace" onClick={() => setFecha(hoy)}>Volver a hoy</button>}
          </p>
        </div>
        <button type="button" className="redondo redondo--claro" onClick={() => setFecha(mover(fecha, 1))} disabled={fecha >= hoy} aria-label="Día siguiente"><IconoDer /></button>
      </header>
      {error && <p className="aviso" role="alert">{error}</p>}
      {dia && (
        <div className="comida__rejilla">
          <div className="comida__panel">
            <Totales totales={dia.totales} objetivos={dia.objetivos} />
            {dia.objetivos.sinPerfil && (
              <p className="nota comida__perfil">Estos objetivos son genéricos. <button type="button" className="enlace" onClick={onIrPerfil}>Pon tus datos</button> y los calculo para ti.</p>
            )}
          </div>
          <div className="comida__listas">
            {dia.comidas.map((c) => {
              const items = dia.items.filter((x) => x.comida === c.id);
              const kcal = items.reduce((a, x) => a + x.kcal, 0);
              return (
                <section key={c.id} className="momento comida__seccion" aria-labelledby={`c-${c.id}`}>
                  <h2 id={`c-${c.id}`} className="momento__titulo">{c.nombre}{items.length > 0 && <span className="momento__cifra">{fmt(kcal)} kcal</span>}</h2>
                  {items.length > 0 && (
                    <ul className="lista">
                      {items.map((x) => (
                        <li key={x.id} className="registro-fila">
                          <button type="button" className="registro" onClick={() => setEditar(x)}>
                            <span className="registro__texto">
                              <span className="registro__nombre">{x.raciones !== 1 && <span className="registro__por">{fmtRaciones(x.raciones)} ×</span>}{x.nombre}</span>
                              <span className="registro__sub">{x.raciones !== 1 ? `${fmtRaciones(x.raciones)} × ${fmt(x.unidad_g)} g` : `${fmt(x.gramos)} g`} · P {fmt(x.proteinas)} · H {fmt(x.hidratos)} · G {fmt(x.grasas)}</span>
                            </span>
                            <span className="registro__kcal">{fmt(x.kcal)}<small> kcal</small></span>
                          </button>
                          <button type="button" className="redondo redondo--claro registro__mas" onClick={() => otraRacion(x, setDia).catch((e) => setError(e.message))}
                            aria-label={`Otra ración de ${x.nombre}`} title="Otra ración"><IconoMas size={18} /></button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="comida__acciones">
                    <button type="button" className="boton boton--pequeno" onClick={() => setAnadir(c.id)}><IconoMas size={18} /> Añadir</button>
                    {items.length > 0 && <button type="button" className="enlace" onClick={() => setGuardar(c)}>Guardar esta comida</button>}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}
      </>}
      {anadir && <Anadir comida={anadir} comidas={dia.comidas} fecha={fecha} onDia={setDia} onCerrar={() => setAnadir(null)} />}
      {editar && <EditarItem item={editar} comidas={dia.comidas} onDia={setDia} onCerrar={() => setEditar(null)} />}
      {guardar && <GuardarComida comida={guardar} fecha={fecha} onCerrar={() => setGuardar(null)} />}
    </div>
  );
}
