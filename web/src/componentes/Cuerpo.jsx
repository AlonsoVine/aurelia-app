// Tu cuerpo, a escala: el Hombre de Vitruvio dibujado a sanguina con tus medidas (las que faltan salen con la media).
// Cada zona se toca para medirla; mientras escribes la medida, la lámina se redibuja a esa escala.
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api.js";
import { geometria, svg, MEDIA } from "./vitruvio.mjs";

export const ZONAS = {
  cuello: "Cuello", pecho: "Pecho", biceps: "Bíceps", cintura: "Cintura",
  cadera: "Cadera", gluteo: "Glúteo", cuadriceps: "Cuádriceps", gemelo: "Gemelo",
};
export const COMO_MEDIR = {
  cuello: "Justo debajo de la nuez, con la cinta recta.",
  pecho: "Por los pezones, con los brazos relajados y al final de soltar el aire.",
  biceps: "En la parte más gruesa del brazo, sin apretar el músculo.",
  cintura: "A la altura del ombligo, sin meter tripa.",
  cadera: "Por el hueso de la cadera (las crestas ilíacas).",
  gluteo: "Por la parte más saliente del glúteo, con los pies juntos.",
  cuadriceps: "A mitad del muslo, entre la ingle y la rodilla.",
  gemelo: "En la parte más gruesa de la pantorrilla, de pie.",
};
const fmt = (n) => (Number(n) || 0).toLocaleString("es-ES", { maximumFractionDigits: 1 });

// Lo que se ve debajo de la lámina: la zona elegida, cómo medirla, su evolución y el campo para apuntarla.
export default function Cuerpo({ d, onGuardado, Linea }) {
  const [elegida, setElegida] = useState(() => {
    // Si falta alguna zona, la primera sin medir ya sale elegida: así se ve que se toca.
    const hechas = new Set(d.medidas.map((m) => m.parte));
    return Object.keys(ZONAS).find((k) => !hechas.has(k)) ?? null;
  });
  const [cm, setCm] = useState("");
  const tactil = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  const [error, setError] = useState("");
  const [hecho, setHecho] = useState("");
  const [info, setInfo] = useState(false);
  const saber = useRef(null);
  // Al abrir la nota sobre Vitruvio, baja con suavidad hasta ella.
  useEffect(() => { if (info) saber.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); }, [info]);
  const sexo = d.cuerpo?.sexo === "mujer" ? "mujer" : "hombre";
  const altura = Number(d.cuerpo?.altura) || (sexo === "mujer" ? 163 : 176);
  const ult = {}, prim = {};
  for (const m of d.medidas) { ult[m.parte] = m; if (!prim[m.parte]) prim[m.parte] = m; }
  // Lo que no está medido sale con la media de tu sexo, escalada por tu IMC.
  const escala = d.imc ? Math.max(0.85, Math.min(1.4, Math.sqrt(d.imc / 23.5))) : 1;
  const valores = Object.fromEntries(Object.keys(ZONAS).map((k) => [k, ult[k] ? { cm: ult[k].cm, medida: true } : { cm: Math.round(MEDIA[sexo][k] * (k === "cuello" ? Math.sqrt(escala) : escala)), medida: false }]));
  // Vista previa: lo que estás escribiendo ya se dibuja a escala, antes de apuntarlo.
  const tecleado = Number(String(cm).replace(",", "."));
  const previa = elegida && tecleado >= 15 && tecleado <= 200 ? { ...valores, [elegida]: { cm: tecleado, medida: true } } : valores;
  const sinMedir = Object.values(valores).filter((v) => !v.medida).length;
  const html = useMemo(() => {
    const cms = (v) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x.cm]));
    const geo = geometria(cms(previa), altura, sexo);
    // La silueta de antes: tus primeras medidas, en las zonas que han cambiado.
    const cambio = Object.keys(prim).some((k) => ult[k] && Math.abs(ult[k].cm - prim[k].cm) >= 0.5);
    const anterior = cambio ? geometria({ ...cms(previa), ...Object.fromEntries(Object.entries(prim).map(([k, m]) => [k, m.cm])) }, altura, sexo) : null;
    return svg(geo, { info, elegida, valores: previa, anterior, id: "cuerpo" });
  }, [JSON.stringify(previa), JSON.stringify(prim), altura, sexo, elegida, info]);

  // ± medio centímetro sin abrir el teclado: parte de lo escrito, de tu última medida o de la media.
  const ajustar = (paso) => {
    const base = tecleado >= 15 ? tecleado : Math.round(valores[elegida].cm * 2) / 2;
    setCm(String(Math.max(15, Math.min(200, base + paso))).replace(".", ","));
  };
  const elegir = (k) => { setElegida(k === elegida ? null : k); setCm(""); setError(""); setHecho(""); };
  const zonaDe = (ev) => ev.target.closest?.("[data-zona]")?.dataset.zona;
  const apuntar = async (e) => {
    e.preventDefault();
    try {
      const r = await api("medidas", { metodo: "POST", cuerpo: { [elegida]: tecleado } });
      onGuardado(r); setHecho(`${ZONAS[elegida]}: ${fmt(tecleado)} cm apuntado.`); setCm(""); setError("");
      // Siguiente zona sin medir, para medirlo todo seguido.
      const orden = Object.keys(ZONAS), sig = orden.slice(orden.indexOf(elegida) + 1).concat(orden).find((k) => k !== elegida && !valores[k].medida);
      if (sig) setElegida(sig);
    } catch (err) { setError(err.message); }
  };
  const serie = elegida ? d.medidas.filter((m) => m.parte === elegida) : [];
  const dif = elegida && ult[elegida] ? ult[elegida].cm - prim[elegida].cm : 0;

  return (
    <div className="cuerpo">
      <div className="lamina" dangerouslySetInnerHTML={{ __html: html }}
        onClick={(ev) => { if (ev.target.closest?.("[data-info]")) return setInfo((v) => !v); const z = zonaDe(ev); if (z) elegir(z); }}
        onKeyDown={(ev) => { if (ev.key !== "Enter" && ev.key !== " ") return; if (ev.target.closest?.("[data-info]")) { ev.preventDefault(); return setInfo((v) => !v); } const z = zonaDe(ev); if (z) { ev.preventDefault(); elegir(z); } }} />
      {info && (
        <section className="cuerpo__saber" ref={saber} aria-label="Sobre la lámina">
          <div className="cuerpo__cabecera">
            <h4 className="cuerpo__titulo">Vitruvio y Leonardo</h4>
            <button type="button" className="boton boton--pequeno" onClick={() => setInfo(false)}>Cerrar</button>
          </div>
          <p><strong>Marco Vitruvio Polión</strong> fue un arquitecto e ingeniero romano del siglo I a. C. Sirvió como ingeniero militar con Julio César y dedicó a Augusto <em>De architectura</em>, el único tratado de arquitectura de la Antigüedad que ha llegado entero hasta hoy. En su libro III escribe que un cuerpo bien proporcionado, tumbado con los brazos y las piernas abiertos, cabe en un círculo con centro en el ombligo y, de pie con los brazos en cruz, en un cuadrado, porque su altura es igual a su envergadura.</p>
          <p>Quince siglos después, hacia 1490, <strong>Leonardo da Vinci</strong> lo dibujó a pluma y tinta en una hoja de unos 34 × 25 cm. Superpuso las dos posturas y corrigió a Vitruvio: el círculo y el cuadrado no comparten centro. Anotó las medidas en su escritura de espejo, de derecha a izquierda. Lo guardan las Gallerie dell'Accademia de Venecia y, como es muy frágil, se expone muy pocas veces.</p>
          <p>Esta lámina usa sus proporciones (la cabeza mide un octavo de la altura y la envergadura es igual a la altura) y cambia los contornos según tus medidas.</p>
        </section>
      )}
      <p className="cuerpo__pie">{sinMedir ? `${sinMedir === 8 ? "Todas las zonas salen" : `${sinMedir} zonas salen`} con la media. Toca una para medirla.` : "Todas tus medidas, a escala. Toca una zona para actualizarla."}</p>
      {hecho && <p className="nota cuerpo__hecho" role="status">{hecho}</p>}
      {elegida && (
        <form className="cuerpo__zona" onSubmit={apuntar}>
          <div className="cuerpo__cabecera">
            <h4 className="cuerpo__titulo">{ZONAS[elegida]}</h4>
            {ult[elegida] && <span className="cuerpo__dato">{fmt(ult[elegida].cm)} cm{dif !== 0 && <small className={dif < 0 === (elegida === "cintura" || elegida === "cadera") ? "es-bien" : ""}> {dif > 0 ? "+" : ""}{fmt(dif)} desde la primera</small>}</span>}
          </div>
          <p className="nota">{COMO_MEDIR[elegida]}</p>
          <div className="cuerpo__apuntar">
            <input type="text" inputMode="decimal" pattern="\d{2,3}([.,]\d)?" placeholder="Nueva" value={cm} onChange={(e) => setCm(e.target.value)} aria-label={`${ZONAS[elegida]} de hoy en centímetros`} autoFocus={!tactil} />
            <span>cm</span>
            <span className="cuerpo__pasos">
              <button type="button" className="boton boton--pequeno" onClick={() => ajustar(-0.5)} aria-label="Medio centímetro menos">−</button>
              <button type="button" className="boton boton--pequeno" onClick={() => ajustar(0.5)} aria-label="Medio centímetro más">+</button>
            </span>
            <button type="submit" className="boton boton--pequeno boton--primario" disabled={!(tecleado >= 15 && tecleado <= 200)}>Apuntar</button>
          </div>
          {cm && tecleado >= 15 && <p className="nota cuerpo__previa">La lámina ya muestra {fmt(tecleado)} cm. Apúntalo para guardarlo.</p>}
          {error && <p className="aviso" role="alert">{error}</p>}
          {serie.length >= 2 && <Linea puntos={serie.map((m) => ({ fecha: m.fecha, v: m.cm }))} unidad="cm" etiqueta={`Evolución de ${ZONAS[elegida].toLowerCase()}`} />}
        </form>
      )}
    </div>
  );
}
