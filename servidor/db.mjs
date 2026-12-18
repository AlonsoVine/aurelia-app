// Base de datos de Aurelia: un único archivo SQLite en datos/. Sin dependencias nativas (node:sqlite).
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const ESQUEMA = `
CREATE TABLE IF NOT EXISTS rutinas (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL,
  momento TEXT NOT NULL DEFAULT 'manana',      -- manana | tarde | noche | cualquiera
  orden INTEGER NOT NULL DEFAULT 0,
  hora_aviso TEXT,                             -- HH:MM o NULL
  activa INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS habitos (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'habito',          -- habito | suplemento
  momento TEXT NOT NULL DEFAULT 'cualquiera',
  rutina_id INTEGER REFERENCES rutinas(id) ON DELETE SET NULL,
  orden INTEGER NOT NULL DEFAULT 0,
  dias TEXT,                                    -- JSON [0..6] (0 = domingo) o NULL = todos
  veces_semana INTEGER,                         -- si se fija, toca cualquier día hasta cumplir N en la semana
  meta REAL,                                    -- cantidad objetivo (vasos, pasos…) o NULL = sí/no
  unidad TEXT,
  hora_aviso TEXT,
  dosis TEXT,
  existencias INTEGER,                          -- tomas que quedan (suplementos)
  aviso_existencias INTEGER DEFAULT 7,
  nota TEXT,
  activo INTEGER NOT NULL DEFAULT 1,
  creado TEXT NOT NULL DEFAULT (date('now','localtime'))
);
CREATE TABLE IF NOT EXISTS registros (
  habito_id INTEGER NOT NULL REFERENCES habitos(id) ON DELETE CASCADE,
  fecha TEXT NOT NULL,
  cantidad REAL NOT NULL DEFAULT 1,
  hecho_en TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  PRIMARY KEY (habito_id, fecha)
);
CREATE TABLE IF NOT EXISTS ajustes (clave TEXT PRIMARY KEY, valor TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS suscripciones (endpoint TEXT PRIMARY KEY, datos TEXT NOT NULL, creada TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS dominadas (
  id INTEGER PRIMARY KEY,
  fecha TEXT NOT NULL,                          -- día de Aurelia (corte a las 4:00)
  reps INTEGER NOT NULL,                        -- repeticiones de esa serie
  hecho_en TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS dominadas_fecha ON dominadas (fecha);
CREATE TABLE IF NOT EXISTS avisos_enviados (clave TEXT PRIMARY KEY, enviado TEXT NOT NULL DEFAULT (datetime('now','localtime')));
`;

export function abrirBase(archivo) {
  if (archivo !== ":memory:") fs.mkdirSync(path.dirname(archivo), { recursive: true });
  const db = new DatabaseSync(archivo);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  db.exec(ESQUEMA);
  return db;
}

// Ejemplos iniciales, editables y borrables: solo si la base está vacía.
export function sembrar(db) {
  const hay = db.prepare("SELECT COUNT(*) n FROM habitos").get().n;
  if (hay) return false;
  const rutina = db.prepare("INSERT INTO rutinas (nombre, momento, orden, hora_aviso) VALUES (?, ?, ?, ?)");
  const habito = db.prepare(`INSERT INTO habitos (nombre, tipo, momento, rutina_id, orden, meta, unidad, hora_aviso, dosis, existencias, dias)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const manana = rutina.run("Skincare de mañana", "manana", 0, "08:00").lastInsertRowid;
  const noche = rutina.run("Skincare de noche", "noche", 0, "22:30").lastInsertRowid;
  ["Limpiador", "Vitamina C", "Crema hidratante", "Protector solar"].forEach((n, i) =>
    habito.run(n, "habito", "manana", manana, i, null, null, null, null, null, null));
  ["Limpiador", "Retinol", "Crema de noche"].forEach((n, i) =>
    habito.run(n, "habito", "noche", noche, i, null, null, null, null, null, null));
  habito.run("Creatina", "suplemento", "manana", null, 0, null, null, "09:00", "5 g", 60, null);
  habito.run("Vitamina D", "suplemento", "manana", null, 1, null, null, null, "1 cápsula", 30, null);
  habito.run("Omega 3", "suplemento", "tarde", null, 0, null, null, null, "2 cápsulas", 45, null);
  habito.run("Magnesio", "suplemento", "noche", null, 1, null, null, "22:30", "1 cápsula", 30, null);
  habito.run("Agua", "habito", "cualquiera", null, 0, 8, "vasos", null, null, null, null);
  habito.run("Pasos", "habito", "cualquiera", null, 1, 10000, "pasos", null, null, null, null);
  habito.run("Leer", "habito", "noche", null, 2, null, null, null, null, null, null);
  // El día de Aurelia empieza a las 4:00: de madrugada, lo sembrado cuenta desde el día anterior.
  db.prepare("UPDATE habitos SET creado = date('now', 'localtime', '-4 hours')").run();
  return true;
}

// Pesarse: cada cuántos días toca y el aviso de la mañana (cada día, desde que toca, hasta que te pesas).
export const PESO_DEFECTO = { cada: 30, aviso: true, hora: "09:30" };
export const ajustePeso = (db) => ({ ...PESO_DEFECTO, ...leerAjuste(db, "peso", {}) });

export function leerAjuste(db, clave, defecto = null) {
  const fila = db.prepare("SELECT valor FROM ajustes WHERE clave = ?").get(clave);
  return fila ? JSON.parse(fila.valor) : defecto;
}

export function guardarAjuste(db, clave, valor) {
  db.prepare("INSERT INTO ajustes (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor")
    .run(clave, JSON.stringify(valor));
}

// Secciones que se pueden apagar desde Ajustes. Apagada, desaparece de la barra, de Hoy, de los avisos y de los
// resúmenes; sus datos se quedan en la base, así que al volver a encenderla todo sigue donde estaba.
export const SECCIONES = [
  { id: "rutinas", nombre: "Rutinas", detalle: "Skincare, suplementos y hábitos, y la corona de Hoy." },
  { id: "entreno", nombre: "Entreno", detalle: "Planes, sesiones, dominadas y sus avisos." },
  { id: "comida", nombre: "Comida", detalle: "Registro, recetario y objetivos de calorías." },
  { id: "sueno", nombre: "Sueño", detalle: "Horas de acostarte y levantarte, duración y calidad." },
];
export function seccionesActivas(db) {
  const g = leerAjuste(db, "secciones", {}) || {};
  return Object.fromEntries(SECCIONES.map((s) => [s.id, g[s.id] !== false]));
}
export const seccionActiva = (db, id) => seccionesActivas(db)[id] !== false;
export function guardarSecciones(db, b) {
  const actual = seccionesActivas(db);
  for (const s of SECCIONES) if (typeof b?.[s.id] === "boolean") actual[s.id] = b[s.id];
  guardarAjuste(db, "secciones", actual);
  return actual;
}
