// Recorrido de bienvenida: va por las zonas, ilumina cada parte y explica para qué sirve.
// Se puede hacer entero o solo de una zona (desde Ajustes, o desde el aviso de bienvenida de Hoy).
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { IconoCerrar } from "./Iconos.jsx";
import { Laurel } from "./Corona.jsx";

const VISTO = "aurelia-recorrido";

// Cada paso: zona, pestaña (opcional), selectores a iluminar (el primero visible; si no hay, tarjeta centrada).
export const ZONAS_TOUR = [
  { id: "hoy", nombre: "Hoy" },
  { id: "rutinas", nombre: "Rutinas", seccion: true },
  { id: "entreno", nombre: "Entreno", seccion: true },
  { id: "comida", nombre: "Comida", seccion: true },
  { id: "sueno", nombre: "Sueño", seccion: true },
  { id: "progreso", nombre: "Progreso" },
  { id: "ajustes", nombre: "Ajustes" },
];

const PASOS = [
  { zona: "hoy", titulo: "Bienvenido a Aurelia", texto: "Tu cuaderno de bienestar, a la romana: hábitos, entreno, comida y sueño en un solo sitio, con rangos y coronas que ganas siendo constante. Te enseño cada parte en un par de minutos.", inicio: true },
  { zona: "hoy", sel: ".navegacion", titulo: "Las zonas", texto: "Desde aquí vas a cada zona: Hoy, Rutinas, Entreno, Comida, Sueño y Progreso. Las que no uses las puedes apagar en Ajustes y desaparecen de todas partes." },
  { zona: "hoy", sel: ".cabecera-dia", titulo: "Hoy, día a día", texto: "Hoy es tu día de un vistazo. Con las flechas vas a días anteriores para revisar o apuntar algo que se te pasó. Debajo ves tu racha y lo que te falta para el siguiente rango." },
  { zona: "hoy", sel: ".corona", seccion: "rutinas", titulo: "La corona del día", texto: "Cada cosa que haces dora una hoja del laurel. Cuando lo completas todo, el día es perfecto: suma a tu racha y caen hojas de laurel." },
  { zona: "hoy", sel: ".semana", seccion: "rutinas", titulo: "Tu semana", texto: "Cada columna es un día: cuánto hiciste de lo que tocaba. Toca uno para ir a ese día." },
  { zona: "hoy", sel: ".resumen-dia", titulo: "El resumen", texto: "Las calorías que te quedan, los entrenos de la semana y tu peso. Toca cualquiera para ir a su zona." },
  { zona: "hoy", sel: ".sueno-hoy", seccion: "sueno", titulo: "Cómo dormiste", texto: "Si aún no has apuntado la noche, te lo recuerda aquí arriba. Un toque y la apuntas." },
  { zona: "hoy", sel: ".entreno-hoy", seccion: "entreno", titulo: "El entreno que toca", texto: "Según tu plan, Aurelia te dice qué día de entreno toca. Pulsa ▶ y empieza la sesión con sus series, pesos y descansos." },
  { zona: "hoy", sel: ".momento", seccion: "rutinas", titulo: "Lo de hoy, por momentos", texto: "Tus rutinas, suplementos y hábitos de mañana, tarde y noche. Toca uno para marcarlo; los que llevan cantidad (agua, pasos) se suman con + y −." },
  { zona: "hoy", sel: ".comidas-hoy", seccion: "comida", titulo: "Las comidas del día", texto: "Apunta lo que comes sin salir de Hoy. Con la cámara haces una foto del plato y Aurelia calcula lo que lleva. Con «+» repites una ración de lo que ya apuntaste." },
  { zona: "hoy", sel: ".dominadas", seccion: "entreno", titulo: "El reto de dominadas", texto: "Suma dominadas a lo largo del día hasta llegar a tu objetivo. La meta crece contigo." },

  { zona: "rutinas", sel: ".pestanas", titulo: "Rutinas", texto: "Aquí preparas lo que se repite: el skincare, los suplementos y tus hábitos. En «Trayectoria» ves tu constancia del año." },
  { zona: "rutinas", pestana: "mias", sel: ".rutinas-cuidado, .grupo-rutinas", titulo: "Rutinas de cuidado", texto: "Una rutina es una lista de pasos en orden, como el skincare de mañana. Se marcan paso a paso en Hoy y la rutina se completa sola." },
  { zona: "rutinas", pestana: "mias", sel: ".mis-rutinas .tarjeta:last-of-type, .filas", titulo: "Hábitos y suplementos", texto: "Crea hábitos diarios, de ciertos días o de «x veces por semana», con aviso a una hora. Los suplementos llevan dosis y existencias, y te avisa antes de que se acaben." },

  { zona: "entreno", pestana: "semana", sel: ".pestanas", titulo: "Entreno", texto: "«Esta semana» te dice qué toca. En «Planes» montas tus planes rotativos (o se los pides a Claude), en «Ejercicios» está la biblioteca con técnica e imágenes y en «Historial», todo lo que has hecho." },
  { zona: "entreno", pestana: "semana", sel: ".esta-semana, .dia-entreno__cabecera", titulo: "La sesión en vivo", texto: "Empieza el día que toca y apunta series, pesos y repeticiones mientras entrenas, con el descanso cronometrado. Aurelia te propone cuándo subir peso según la progresión que elijas en Ajustes." },

  { zona: "comida", pestana: "dia", sel: ".pestanas", titulo: "Comida", texto: "«Día» es tu diario de comidas, «Mis platos» tu recetario con lo que comes a menudo y «Trayectoria» cómo vas a lo largo del mes." },
  { zona: "comida", pestana: "dia", sel: ".anillo", titulo: "Calorías y macros", texto: "Lo que te queda del día y cómo vas de proteína, hidratos y grasa. Los objetivos salen de tus datos y tu ritmo (Ajustes › Tu cuerpo y tus objetivos)." },
  { zona: "comida", pestana: "dia", sel: ".comida__listas", titulo: "Cuatro formas de apuntar", texto: "En cada comida, «Añadir»: busca un alimento, escanea el código de barras, haz una foto del plato o elige uno de Mis platos. Toca lo apuntado para cambiar cantidades o raciones." },

  { zona: "sueno", pestana: "noche", sel: ".noche__esfera", titulo: "Sueño", texto: "Apunta la noche arrastrando los dos puntos del reloj: cuándo te acostaste y cuándo te levantaste. Puedes usar el reloj de sol o la esfera." },
  { zona: "sueno", pestana: "noche", sel: ".noche__campos", titulo: "Calidad y notas", texto: "Di qué tal dormiste y añade una nota corta (café tarde, siesta…). En «Trayectoria» verás tu media, tu horario y cómo evoluciona." },

  { zona: "progreso", pestana: "honores", sel: ".pestanas", titulo: "Progreso", texto: "«Honores» son tus rangos y premios, «Cuerpo» tu peso, medidas, fotos y metas, y «Análisis» el informe de cómo te va." },
  { zona: "progreso", pestana: "honores", sel: ".columna-tarjeta", titulo: "Cursus honorum", texto: "Todo lo que haces da XP. Con XP subes de rango, de Tirón a Emperador, y la columna se dora hasta tu rango." },
  { zona: "progreso", pestana: "honores", sel: "[aria-labelledby=t-virtudes]", titulo: "Las cuatro virtudes", texto: "Disciplina (hábitos), Fortaleza (entreno), Templanza (comida) y Sabiduría (constancia, peso y metas). El escudo muestra el equilibrio entre ellas." },
  { zona: "progreso", pestana: "honores", sel: "[aria-labelledby=t-coronas]", titulo: "Coronas", texto: "Logros que se desbloquean: tu primer día perfecto, rachas de 7, 30 y 100 días, récords… Toca una para ver qué pide." },
  { zona: "progreso", pestana: "cuerpo", sel: "[aria-labelledby=t-peso]", titulo: "Tu cuerpo", texto: "Apunta el peso y verás la tendencia, los miliarios hacia tu peso ideal, tus medidas, la composición corporal y las fotos de progreso (que nunca salen de tu servidor)." },
  { zona: "progreso", pestana: "analisis", sel: ".analisis, [aria-labelledby=t-semana]", titulo: "Análisis", texto: "El informe de la semana y las gráficas de hábitos, entreno y comida, para ver qué funciona y qué no." },

  { zona: "ajustes", sel: "[aria-labelledby=t-secciones]", titulo: "Ajustes", texto: "Enciende o apaga zonas enteras sin perder nada de lo apuntado." },
  { zona: "ajustes", sel: "#perfil", titulo: "Tu cuerpo y tus objetivos", texto: "Con tu altura, peso, actividad y ritmo, Aurelia calcula tus calorías y macros. Más abajo están los avisos al móvil, el aspecto, el sueño y cómo instalarla como app." },
  { zona: "ajustes", sel: "[aria-labelledby=t-recorrido]", titulo: "Repite cuando quieras", texto: "Desde aquí vuelves a hacer este recorrido, entero o solo de una zona. ¡A por el laurel!", fin: true },
];

export const iniciarTour = (zona = null) => window.dispatchEvent(new CustomEvent("tour", { detail: { zona } }));
export const tourVisto = () => !!localStorage.getItem(VISTO);
export const marcarTourVisto = () => localStorage.setItem(VISTO, "1");

const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden"; };
const buscar = (sel) => (sel ? [...document.querySelectorAll(sel)].find(visible) || null : null);

export default function Tour({ activas, zona, onIr }) {
  const [pasos, setPasos] = useState(null);
  const [i, setI] = useState(0);
  const [rect, setRect] = useState(null);
  const [listo, setListo] = useState(false);
  const tarjeta = useRef(null);
  const [alto, setAlto] = useState(0);

  useEffect(() => {
    const f = (e) => {
      const z = e.detail?.zona;
      const on = (p) => (!p.seccion || activas[p.seccion] !== false) && (ZONAS_TOUR.find((x) => x.id === p.zona)?.seccion ? activas[p.zona] !== false : true);
      let lista = PASOS.filter(on);
      if (z) lista = lista.filter((p) => p.zona === z && !p.inicio && !p.fin);
      setPasos(lista); setI(0);
    };
    window.addEventListener("tour", f);
    return () => window.removeEventListener("tour", f);
  }, [activas]);

  const paso = pasos?.[i];
  const cerrar = useCallback(() => { marcarTourVisto(); setPasos(null); setRect(null); }, []);

  // Al cambiar de paso: ir a su zona y pestaña, esperar a que aparezca lo que hay que iluminar y llevarlo a la vista.
  useEffect(() => {
    if (!paso) return undefined;
    let vivo = true, t0 = performance.now(), id = 0;
    setListo(false); setRect(null);
    (async () => {
      if (paso.zona !== zona) await onIr(paso.zona);
      if (paso.pestana) window.dispatchEvent(new CustomEvent("pestana", { detail: { zona: paso.zona, valor: paso.pestana } }));
      const esperar = () => {
        if (!vivo) return;
        const el = buscar(paso.sel);
        if (el || !paso.sel || performance.now() - t0 > 1800) {
          // Lo alto (más de media pantalla) se alinea arriba, bajo la barra; lo demás, al centro.
          if (el) el.scrollIntoView({ block: el.getBoundingClientRect().height > window.innerHeight * 0.55 ? "start" : "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
          else window.scrollTo({ top: 0 });
          setListo(true);
          return;
        }
        id = requestAnimationFrame(esperar);
      };
      setTimeout(esperar, 60);
    })();
    return () => { vivo = false; cancelAnimationFrame(id); };
  }, [paso]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sigue al elemento mientras se desplaza la página o cambia el tamaño.
  useEffect(() => {
    if (!paso || !listo) return undefined;
    let id = 0;
    const medir = () => {
      const el = buscar(paso.sel);
      const r = el?.getBoundingClientRect();
      setRect((a) => {
        if (!r) return null;
        const n = { top: r.top, left: r.left, width: r.width, height: r.height };
        return a && Math.abs(a.top - n.top) < 0.5 && Math.abs(a.left - n.left) < 0.5 && Math.abs(a.height - n.height) < 0.5 && Math.abs(a.width - n.width) < 0.5 ? a : n;
      });
      id = requestAnimationFrame(medir);
    };
    medir();
    return () => cancelAnimationFrame(id);
  }, [paso, listo]);

  useLayoutEffect(() => { if (tarjeta.current) setAlto(tarjeta.current.offsetHeight); }, [paso, listo, rect?.width]);
  useEffect(() => { if (listo) tarjeta.current?.focus({ preventScroll: true }); }, [listo, i]);

  useEffect(() => {
    if (!paso) return undefined;
    const f = (e) => {
      if (e.key === "Escape") cerrar();
      else if (e.key === "ArrowRight") setI((x) => (x < pasos.length - 1 ? x + 1 : x));
      else if (e.key === "ArrowLeft") setI((x) => Math.max(0, x - 1));
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [paso, pasos, cerrar]);

  if (!paso) return null;
  const ultimo = i === pasos.length - 1;
  const M = 8, vh = window.innerHeight, vw = window.innerWidth;
  // El foco nunca se sale de la pantalla: si lo iluminado es muy alto, se recorta para dejar sitio a la tarjeta.
  let foco = null;
  if (rect) {
    const top = Math.max(4, rect.top - M), fin = Math.min(rect.top + rect.height + M, vh - 4);
    foco = { top, left: Math.max(4, rect.left - M), width: Math.min(vw - 8, rect.width + 2 * M), height: Math.max(0, fin - top) };
    if (foco.height > vh - alto - 40) foco.height = Math.max(80, vh - alto - 40 - top);
  }
  // La tarjeta va debajo del foco si cabe, si no encima, y si tampoco, abajo del todo.
  let estilo = {};
  if (foco) {
    const abajo = foco.top + foco.height + 12, arriba = foco.top - 12 - alto;
    if (abajo + alto < vh - 8) estilo = { top: abajo };
    else if (arriba > 8) estilo = { top: arriba };
    else estilo = { bottom: 12 };
    if (vw >= 700) { const l = Math.min(Math.max(16, foco.left), vw - 16 - 400); estilo.left = l; estilo.transform = "none"; }
  }
  return (
    <div className="tour" role="dialog" aria-modal="true" aria-labelledby="t-tour">
      {foco ? <div className="tour__foco" style={foco} /> : <div className="tour__velo" />}
      <div ref={tarjeta} tabIndex={-1} className={`tour__tarjeta${foco ? "" : " tour__tarjeta--centro"}${listo ? " es-lista" : ""}`} style={estilo}>
        {(paso.inicio || paso.fin) && <div className="tour__laurel" aria-hidden="true"><Laurel size={56} /></div>}
        <div className="tour__cabeza">
          <span className="tour__cuenta">{i + 1} de {pasos.length}</span>
          <button type="button" className="tour__cerrar" onClick={cerrar} aria-label="Salir del recorrido"><IconoCerrar size={18} /></button>
        </div>
        <h2 id="t-tour" className="tour__titulo">{paso.titulo}</h2>
        <p className="tour__texto">{paso.texto}</p>
        <div className="tour__barra" aria-hidden="true"><span style={{ width: `${((i + 1) / pasos.length) * 100}%` }} /></div>
        <div className="tour__botones">
          {i > 0 ? <button type="button" className="boton boton--pequeno" onClick={() => setI(i - 1)}>Atrás</button> : <button type="button" className="tour__saltar" onClick={cerrar}>Ahora no</button>}
          <button type="button" className="boton boton--pequeno boton--primario" onClick={() => (ultimo ? cerrar() : setI(i + 1))}>{ultimo ? "Terminar" : i === 0 && paso.inicio ? "Empezar" : "Siguiente"}</button>
        </div>
      </div>
    </div>
  );
}

// Aviso de Hoy para quien llega por primera vez.
export function OfertaTour() {
  const [ver, setVer] = useState(() => !tourVisto());
  if (!ver) return null;
  return (
    <section className="oferta-tour" aria-labelledby="t-oferta-tour">
      <div className="oferta-tour__laurel" aria-hidden="true"><Laurel size={44} /></div>
      <div>
        <h2 id="t-oferta-tour">¿Primera vez en Aurelia?</h2>
        <p>Te enseño qué hace cada parte en un par de minutos.</p>
      </div>
      <div className="oferta-tour__botones">
        <button type="button" className="boton boton--pequeno boton--primario" onClick={() => { setVer(false); iniciarTour(); }}>Ver el recorrido</button>
        <button type="button" className="tour__saltar" onClick={() => { marcarTourVisto(); setVer(false); }}>Ahora no</button>
      </div>
    </section>
  );
}
