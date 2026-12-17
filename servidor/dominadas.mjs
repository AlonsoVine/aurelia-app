// Dominadas diarias en la barra de casa: series sueltas (10, 15…) que suman hacia un mínimo diario (40 por defecto).
import { ErrorUso, numero } from "./api.mjs";
import { fechaLocal, sumarDias } from "./hoy.mjs";
import { leerAjuste, guardarAjuste } from "./db.mjs";

export const DOMINADAS_DEFECTO = { activo: true, meta: 40, rapidas: [10, 15] };
// Lo guardado antes como «dominadas_meta» sigue valiendo.
export const ajusteDominadas = (db) => ({ ...DOMINADAS_DEFECTO, meta: leerAjuste(db, "dominadas_meta", DOMINADAS_DEFECTO.meta), ...leerAjuste(db, "dominadas", {}) });
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

export function crearDominadas(db) {
  const meta = () => ajusteDominadas(db).meta;
  const totales = () => new Map(db.prepare("SELECT fecha, SUM(reps) n FROM dominadas GROUP BY fecha").all().map((r) => [r.fecha, r.n]));

  // Días seguidos llegando al mínimo. Hoy suma si ya está, pero no rompe la racha si aún no.
  function racha(hoy = fechaLocal(), m = meta(), t = totales()) {
    let n = 0;
    for (let i = 0; i < 1000; i++) {
      const ok = (t.get(sumarDias(hoy, -i)) || 0) >= m;
      if (ok) n++;
      else if (i > 0) break;
    }
    return n;
  }

  // Días que llegaste al mínimo (para la XP de Fortaleza).
  const diasCumplidos = () => { const m = meta(); return [...totales().values()].filter((n) => n >= m).length; };

  function dia(fecha = fechaLocal()) {
    const series = db.prepare("SELECT id, reps, hecho_en FROM dominadas WHERE fecha = ? ORDER BY id").all(fecha);
    const total = series.reduce((a, s) => a + s.reps, 0);
    const a = ajusteDominadas(db);
    return { fecha, meta: a.meta, activo: a.activo, rapidas: a.rapidas, series, total, hecho: total >= a.meta, racha: racha(fechaLocal(), a.meta) };
  }

  const fechaDe = (v) => { if (v == null || v === "") return fechaLocal(); if (!FECHA.test(v) || v > fechaLocal()) throw new ErrorUso("Fecha no válida"); return v; };

  function anadir(b) {
    const reps = numero(b.reps, "Repeticiones", 0, 200);
    if (!reps || !Number.isInteger(reps)) throw new ErrorUso("Pon cuántas dominadas hiciste en la serie");
    const fecha = fechaDe(b.fecha);
    db.prepare("INSERT INTO dominadas (fecha, reps) VALUES (?, ?)").run(fecha, reps);
    return dia(fecha);
  }

  function quitar(id) {
    const f = db.prepare("SELECT fecha FROM dominadas WHERE id = ?").get(id);
    if (!f) throw new ErrorUso("Esa serie ya no está", 404);
    db.prepare("DELETE FROM dominadas WHERE id = ?").run(id);
    return dia(f.fecha);
  }

  function guardarAjustes(b) {
    const m = numero(b.meta, "Mínimo diario", 1, 500);
    if (!m || !Number.isInteger(m)) throw new ErrorUso("Pon un mínimo diario de dominadas");
    const rapidas = Array.isArray(b.rapidas) ? [...new Set(b.rapidas.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 100))] : [];
    if (!rapidas.length || rapidas.length > 2) throw new ErrorUso("Pon una o dos series rápidas");
    const a = { activo: b.activo !== false, meta: m, rapidas: rapidas.sort((x, y) => x - y) };
    guardarAjuste(db, "dominadas", a);
    return a;
  }

  const rutas = [
    ["GET", /^\/api\/dominadas$/, (req, url) => dia(fechaDe(url.searchParams.get("fecha")))],
    ["POST", /^\/api\/dominadas$/, (req, url, b) => anadir(b)],
    ["GET", /^\/api\/dominadas\/ajustes$/, () => ajusteDominadas(db)],
    ["PUT", /^\/api\/dominadas\/ajustes$/, (req, url, b) => guardarAjustes(b)],
    ["DELETE", /^\/api\/dominadas\/(\d+)$/, (req, url, b, m) => quitar(Number(m[1]))],
  ];
  return { rutas, dia, racha, diasCumplidos, meta };
}
