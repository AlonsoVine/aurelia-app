// Sueño: una noche por día. La fecha es la de la mañana en que te levantas (la noche del 17 al 18 es el día 18).
// Guarda hora de acostarse y de levantarse, la duración que sale de ellas, la calidad percibida (1 a 5) y una nota breve.
import { ErrorUso, numero, texto } from "./api.mjs";
import { fechaLocal, sumarDias } from "./hoy.mjs";
import { leerAjuste, guardarAjuste } from "./db.mjs";

const ESQUEMA = `
CREATE TABLE IF NOT EXISTS sueno (
  fecha TEXT PRIMARY KEY,                       -- mañana en que te levantas
  acostarse TEXT NOT NULL,                      -- HH:MM
  levantarse TEXT NOT NULL,                     -- HH:MM
  minutos INTEGER NOT NULL,                     -- duración, de acostarse a levantarse
  calidad INTEGER,                              -- 1 pésima … 5 excelente, o NULL
  nota TEXT,
  creado TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
`;

export const SUENO_DEFECTO = { objetivo: 480, reloj: "sol" }; // minutos por noche; reloj: sol (por defecto) | esfera
export const RELOJES = ["esfera", "sol"];
export const CALIDADES = ["Pésima", "Mala", "Regular", "Buena", "Excelente"];
export const ajusteSueno = (db) => ({ ...SUENO_DEFECTO, ...leerAjuste(db, "sueno", {}) });

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const aMin = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
const aHora = (m) => { const x = ((Math.round(m) % 1440) + 1440) % 1440; return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`; };

// Minutos entre acostarse y levantarse; si te levantas «antes» en el reloj, has cruzado la medianoche.
export function duracion(acostarse, levantarse) {
  return (aMin(levantarse) - aMin(acostarse) + 1440) % 1440;
}

// La hora de acostarse se promedia en torno a la medianoche: las 23:30 y la 1:00 dan las 0:15, no las 12:15.
const minAcostarse = (h) => { const m = aMin(h); return m < 12 * 60 ? m + 1440 : m; };

export function medias(noches) {
  if (!noches.length) return null;
  const n = noches.length;
  const media = (xs) => xs.reduce((a, x) => a + x, 0) / xs.length;
  const aco = noches.map((x) => minAcostarse(x.acostarse));
  const mAco = media(aco);
  const conCalidad = noches.filter((x) => x.calidad);
  return {
    noches: n,
    minutos: Math.round(media(noches.map((x) => x.minutos))),
    calidad: conCalidad.length ? Math.round(media(conCalidad.map((x) => x.calidad)) * 10) / 10 : null,
    acostarse: aHora(mAco),
    levantarse: aHora(media(noches.map((x) => aMin(x.levantarse)))),
    // Regularidad: cuánto se aparta de media la hora de acostarte, en minutos.
    variacion: Math.round(media(aco.map((x) => Math.abs(x - mAco)))),
  };
}

export function crearSueno(db) {
  db.exec(ESQUEMA);
  const q = {
    una: db.prepare("SELECT * FROM sueno WHERE fecha = ?"),
    desde: db.prepare("SELECT * FROM sueno WHERE fecha >= ? AND fecha <= ? ORDER BY fecha"),
    todas: db.prepare("SELECT fecha, minutos FROM sueno ORDER BY fecha DESC"),
  };

  // Noches seguidas llegando al objetivo. Si hoy aún no está apuntada, no rompe la racha.
  function racha(hoy = fechaLocal(), objetivo = ajusteSueno(db).objetivo) {
    const m = new Map(q.todas.all().map((r) => [r.fecha, r.minutos]));
    let n = 0;
    for (let i = 0; i < 1000; i++) {
      const v = m.get(sumarDias(hoy, -i));
      if (v != null && v >= objetivo) n++;
      else if (i > 0 || v != null) break;
    }
    return n;
  }

  function estado(dias = 30, hoy = fechaLocal()) {
    const a = ajusteSueno(db);
    const noches = q.desde.all(sumarDias(hoy, -(dias - 1)), hoy);
    const ultimos = (k) => noches.filter((x) => x.fecha > sumarDias(hoy, -k));
    return {
      fecha: hoy,
      objetivo: a.objetivo,
      reloj: a.reloj,
      calidades: CALIDADES,
      hoy: q.una.get(hoy) || null,
      ultima: noches.at(-1) || null,
      noches,
      media7: medias(ultimos(7)),
      media30: medias(ultimos(30)),
      racha: racha(hoy, a.objetivo),
    };
  }

  function guardar(fecha, b) {
    if (!FECHA.test(fecha) || fecha > fechaLocal()) throw new ErrorUso("Fecha no válida");
    if (!HORA.test(b?.acostarse || "")) throw new ErrorUso("Pon a qué hora te acostaste (HH:MM)");
    if (!HORA.test(b?.levantarse || "")) throw new ErrorUso("Pon a qué hora te levantaste (HH:MM)");
    const minutos = duracion(b.acostarse, b.levantarse);
    if (minutos < 15) throw new ErrorUso("Entre acostarte y levantarte tiene que haber al menos un cuarto de hora");
    if (minutos > 16 * 60) throw new ErrorUso("Más de 16 horas no parece una noche: revisa las horas");
    const calidad = b.calidad == null || b.calidad === "" ? null : numero(b.calidad, "Calidad", 1, 5);
    if (calidad != null && !Number.isInteger(calidad)) throw new ErrorUso("Calidad no válida");
    const nota = texto(b.nota, "la nota", 200, true);
    db.prepare(`INSERT INTO sueno (fecha, acostarse, levantarse, minutos, calidad, nota) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(fecha) DO UPDATE SET acostarse = excluded.acostarse, levantarse = excluded.levantarse, minutos = excluded.minutos,
        calidad = excluded.calidad, nota = excluded.nota`).run(fecha, b.acostarse, b.levantarse, minutos, calidad, nota);
    return q.una.get(fecha);
  }

  function quitar(fecha) {
    if (!q.una.get(fecha)) throw new ErrorUso("Esa noche no está apuntada", 404);
    db.prepare("DELETE FROM sueno WHERE fecha = ?").run(fecha);
    return { ok: true };
  }

  // Se puede cambiar solo el objetivo, solo el reloj o los dos.
  function guardarAjustes(b) {
    const a = ajusteSueno(db);
    if (b?.objetivo !== undefined) {
      const objetivo = numero(b.objetivo, "Objetivo de sueño", 240, 720);
      if (!objetivo || !Number.isInteger(objetivo)) throw new ErrorUso("Pon un objetivo de sueño entre 4 y 12 horas");
      a.objetivo = objetivo;
    }
    if (b?.reloj !== undefined) {
      if (!RELOJES.includes(b.reloj)) throw new ErrorUso("Ese reloj no existe");
      a.reloj = b.reloj;
    }
    guardarAjuste(db, "sueno", a);
    return a;
  }

  // Para el resumen del día (/api/resumen) y el de Hoy: la última noche y las medias de 7 días.
  function resumen(hoy = fechaLocal()) {
    const e = estado(7, hoy);
    return { anoche: e.hoy ? { minutos: e.hoy.minutos, calidad: e.hoy.calidad } : null, media_7: e.media7?.minutos ?? null,
      calidad_7: e.media7?.calidad ?? null, objetivo: e.objetivo, racha: e.racha };
  }

  const rutas = [
    ["GET", /^\/api\/sueno$/, (req, url) => {
      const d = Number(url.searchParams.get("dias") || 30);
      return estado(Number.isInteger(d) && d >= 7 && d <= 366 ? d : 30);
    }],
    ["GET", /^\/api\/sueno\/ajustes$/, () => ajusteSueno(db)],
    ["PUT", /^\/api\/sueno\/ajustes$/, (req, url, b) => guardarAjustes(b)],
    ["PUT", /^\/api\/sueno\/(\d{4}-\d{2}-\d{2})$/, (req, url, b, m) => guardar(m[1], b)],
    ["DELETE", /^\/api\/sueno\/(\d{4}-\d{2}-\d{2})$/, (req, url, b, m) => quitar(m[1])],
  ];
  return { rutas, estado, guardar, quitar, racha, resumen, guardarAjustes };
}
