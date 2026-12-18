// Entreno: biblioteca de ejercicios, rutinas de entreno (plantillas), sesiones serie a serie y récords.
import fs from "node:fs";
import path from "node:path";
import { ErrorUso, texto, numero } from "./api.mjs";
import { diaSesion, fechaLocal, lunes, sumarDias } from "./hoy.mjs";
import { leerAjuste, guardarAjuste } from "./db.mjs";
import { PLANES_EJEMPLO } from "./planes-ejemplo.mjs";

const ESQUEMA = `
CREATE TABLE IF NOT EXISTS ejercicios (
  id TEXT PRIMARY KEY, nombre TEXT NOT NULL, nombre_en TEXT, primarios TEXT NOT NULL DEFAULT '[]', secundarios TEXT NOT NULL DEFAULT '[]',
  material TEXT, categoria TEXT, nivel TEXT, mecanica TEXT, casa INTEGER NOT NULL DEFAULT 0,
  instrucciones TEXT NOT NULL DEFAULT '[]', imagenes TEXT NOT NULL DEFAULT '[]',
  propio INTEGER NOT NULL DEFAULT 0, favorito INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS entrenos (
  id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, lugar TEXT NOT NULL DEFAULT 'gimnasio', nota TEXT,
  orden INTEGER NOT NULL DEFAULT 0, activo INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS entreno_ejercicios (
  id INTEGER PRIMARY KEY, entreno_id INTEGER NOT NULL REFERENCES entrenos(id) ON DELETE CASCADE,
  ejercicio_id TEXT NOT NULL REFERENCES ejercicios(id), orden INTEGER NOT NULL DEFAULT 0,
  series INTEGER NOT NULL DEFAULT 3, reps TEXT NOT NULL DEFAULT '8-12', peso REAL, descanso INTEGER NOT NULL DEFAULT 90, nota TEXT
);
CREATE TABLE IF NOT EXISTS sesiones (
  id INTEGER PRIMARY KEY, entreno_id INTEGER REFERENCES entrenos(id) ON DELETE SET NULL, nombre TEXT NOT NULL,
  lugar TEXT NOT NULL DEFAULT 'gimnasio', inicio TEXT NOT NULL DEFAULT (datetime('now','localtime')), fin TEXT, nota TEXT
);
CREATE TABLE IF NOT EXISTS series (
  id INTEGER PRIMARY KEY, sesion_id INTEGER NOT NULL REFERENCES sesiones(id) ON DELETE CASCADE,
  ejercicio_id TEXT NOT NULL REFERENCES ejercicios(id), bloque INTEGER NOT NULL, n INTEGER NOT NULL,
  peso REAL, reps INTEGER, rpe REAL, hecha INTEGER NOT NULL DEFAULT 0, descanso INTEGER NOT NULL DEFAULT 90, reps_objetivo TEXT
);
CREATE INDEX IF NOT EXISTS series_ejercicio ON series(ejercicio_id, sesion_id);
CREATE TABLE IF NOT EXISTS planes (
  id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, estilo TEXT NOT NULL DEFAULT 'musculos', descripcion TEXT,
  semanas INTEGER NOT NULL DEFAULT 1, orden INTEGER NOT NULL DEFAULT 0, activo INTEGER NOT NULL DEFAULT 1
);
`;
// Columnas añadidas en la versión 2 (planes, grupos y superseries).
const COLUMNAS_NUEVAS = [["entrenos", "plan_id", "INTEGER"], ["entrenos", "dia", "INTEGER NOT NULL DEFAULT 0"],
  ["entreno_ejercicios", "grupo", "TEXT"], ["series", "grupo", "TEXT"], ["planes", "en_rotacion", "INTEGER NOT NULL DEFAULT 1"]];
export const ESTILOS = { musculos: "Por músculos", superseries: "Superseries", bloques: "Por bloques" };
export const PROGRESION_DEFECTO = { activa: true, incremento: 2.5, semanas: 4, descarga: 0 }; // descarga: cada cuántas semanas (0 = nunca)

const LUGARES = ["gimnasio", "casa"];
const IMG_RUTA = /^(?!\.)[A-Za-z0-9_\-(),'.]+\/[0-9]\.jpg$/;
const IMG_ORIGEN = "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/";

// 1RM estimado (Epley); con 1 repetición es el propio peso.
export const unoRM = (peso, reps) => (!peso || !reps ? 0 : reps === 1 ? peso : Math.round(peso * (1 + reps / 30) * 10) / 10);

export function cargarBiblioteca(db, archivo) {
  if (!fs.existsSync(archivo)) return 0;
  const lista = JSON.parse(fs.readFileSync(archivo, "utf8"));
  const st = db.prepare(`INSERT INTO ejercicios (id, nombre, nombre_en, primarios, secundarios, material, categoria, nivel, mecanica, casa, instrucciones, imagenes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET nombre = excluded.nombre, nombre_en = excluded.nombre_en, primarios = excluded.primarios,
      secundarios = excluded.secundarios, material = excluded.material, categoria = excluded.categoria, nivel = excluded.nivel,
      mecanica = excluded.mecanica, casa = excluded.casa, instrucciones = excluded.instrucciones, imagenes = excluded.imagenes
    WHERE propio = 0`);
  db.exec("BEGIN");
  for (const e of lista) st.run(e.id, e.nombre, e.nombre_en, JSON.stringify(e.primarios), JSON.stringify(e.secundarios), e.material,
    e.categoria, e.nivel, e.mecanica, e.casa ? 1 : 0, JSON.stringify(e.instrucciones), JSON.stringify(e.imagenes));
  db.exec("COMMIT");
  return lista.length;
}

const sinAcentos = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function fila(e, completo = false) {
  const base = {
    id: e.id, nombre: e.nombre, primarios: JSON.parse(e.primarios), material: e.material, categoria: e.categoria,
    nivel: e.nivel, casa: !!e.casa, imagen: JSON.parse(e.imagenes)[0] || null, propio: !!e.propio, favorito: !!e.favorito,
  };
  if (!completo) return base;
  return { ...base, nombre_en: e.nombre_en, secundarios: JSON.parse(e.secundarios), mecanica: e.mecanica,
    instrucciones: JSON.parse(e.instrucciones), imagenes: JSON.parse(e.imagenes) };
}

export function crearEntreno(db, dirDatos, dirBase) {
  db.exec(ESQUEMA);
  for (const [t, c, tipo] of COLUMNAS_NUEVAS) {
    if (!db.prepare(`PRAGMA table_info(${t})`).all().some((x) => x.name === c)) db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${tipo}`);
  }
  const total = db.prepare("SELECT COUNT(*) n FROM ejercicios WHERE propio = 0").get().n;
  const archivo = path.join(dirBase, "ejercicios.json");
  if (fs.existsSync(archivo) && (!total || fs.statSync(archivo).mtimeMs > (Number(db.prepare("SELECT valor FROM ajustes WHERE clave = 'biblioteca_mtime'").get()?.valor) || 0))) {
    cargarBiblioteca(db, archivo);
    db.prepare("INSERT INTO ajustes (clave, valor) VALUES ('biblioteca_mtime', ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor").run(String(fs.statSync(archivo).mtimeMs));
  }
  const dirImg = path.join(dirDatos, "ejercicios-img");

  // ── Biblioteca ──
  function buscar(p) {
    let filas = db.prepare("SELECT * FROM ejercicios ORDER BY favorito DESC, nombre").all();
    const q = sinAcentos(p.get("q") || "").trim();
    if (q) {
      const palabras = q.split(/\s+/);
      filas = filas.filter((e) => { const t = sinAcentos(`${e.nombre} ${e.nombre_en} ${e.primarios}`); return palabras.every((w) => t.includes(w)); });
      // Primero favoritos, luego los que empiezan por la búsqueda, luego los de nombre más corto (los más básicos).
      const puesto = (e) => { const n = sinAcentos(e.nombre); return n.startsWith(q) ? 0 : n.includes(q) ? 1 : 2; };
      filas.sort((a, b) => b.favorito - a.favorito || puesto(a) - puesto(b) || a.nombre.length - b.nombre.length);
    }
    const musculo = p.get("musculo"), material = p.get("material"), lugar = p.get("lugar"), categoria = p.get("categoria");
    if (musculo) filas = filas.filter((e) => JSON.parse(e.primarios).includes(musculo));
    if (material) filas = filas.filter((e) => e.material === material);
    if (lugar === "casa") filas = filas.filter((e) => e.casa);
    if (categoria) filas = filas.filter((e) => e.categoria === categoria);
    if (p.get("favoritos")) filas = filas.filter((e) => e.favorito);
    const desde = Number(p.get("desde")) || 0, limite = Math.min(Number(p.get("limite")) || 40, 100);
    return { total: filas.length, lista: filas.slice(desde, desde + limite).map((e) => fila(e)) };
  }

  function filtros() {
    const filas = db.prepare("SELECT primarios, material, categoria FROM ejercicios").all();
    const contar = (vals) => [...vals.reduce((m, v) => m.set(v, (m.get(v) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1]).map(([v]) => v);
    return {
      musculos: contar(filas.flatMap((f) => JSON.parse(f.primarios))),
      materiales: contar(filas.map((f) => f.material).filter(Boolean)),
      categorias: contar(filas.map((f) => f.categoria).filter(Boolean)),
    };
  }

  function historialEjercicio(id, limite = 12) {
    const sesiones = db.prepare(`SELECT s.id, s.inicio, s.nombre FROM sesiones s WHERE s.fin IS NOT NULL
      AND EXISTS (SELECT 1 FROM series x WHERE x.sesion_id = s.id AND x.ejercicio_id = ? AND x.hecha = 1) ORDER BY s.inicio DESC LIMIT ?`).all(id, limite);
    const st = db.prepare("SELECT peso, reps, rpe FROM series WHERE sesion_id = ? AND ejercicio_id = ? AND hecha = 1 ORDER BY bloque, n");
    return sesiones.map((s) => {
      const ss = st.all(s.id, id);
      return { sesion_id: s.id, fecha: diaSesion(s.inicio), nombre: s.nombre, series: ss,
        mejor1rm: Math.max(0, ...ss.map((x) => unoRM(x.peso, x.reps))), volumen: ss.reduce((a, x) => a + (x.peso || 0) * (x.reps || 0), 0) };
    });
  }

  function records(id, excluirSesion = null) {
    const r = db.prepare(`SELECT x.peso, x.reps FROM series x JOIN sesiones s ON s.id = x.sesion_id
      WHERE x.ejercicio_id = ? AND x.hecha = 1 AND s.fin IS NOT NULL AND s.id IS NOT ?`).all(id, excluirSesion);
    return {
      peso: Math.max(0, ...r.map((x) => x.peso || 0)),
      unoRM: Math.max(0, ...r.map((x) => unoRM(x.peso, x.reps))),
      reps: Math.max(0, ...r.map((x) => x.reps || 0)),
    };
  }

  function detalle(id) {
    const e = db.prepare("SELECT * FROM ejercicios WHERE id = ?").get(id);
    if (!e) throw new ErrorUso("Ese ejercicio no existe", 404);
    return { ...fila(e, true), historial: historialEjercicio(id), records: records(id) };
  }

  function crearPropio(b) {
    const nombre = texto(b.nombre, "el nombre");
    const id = `propio-${Date.now().toString(36)}`;
    const lista = (v) => JSON.stringify((Array.isArray(v) ? v : []).map((x) => texto(x, "el músculo", 40)).slice(0, 6));
    const material = texto(b.material, "el material", 40, true) || "peso corporal";
    db.prepare(`INSERT INTO ejercicios (id, nombre, primarios, secundarios, material, categoria, casa, instrucciones, propio)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`).run(id, nombre, lista(b.primarios), lista(b.secundarios), material,
      texto(b.categoria, "la categoría", 40, true) || "fuerza", b.casa ? 1 : 0,
      JSON.stringify(String(b.instrucciones || "").split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 20)));
    return { id };
  }

  async function imagen(req, res, m) {
    const ruta = decodeURIComponent(m[1]);
    if (!IMG_RUTA.test(ruta)) { res.writeHead(400).end(); return; }
    const local = path.join(dirImg, ruta);
    const enviar = (buf) => { res.writeHead(200, { "content-type": "image/jpeg", "cache-control": "public, max-age=31536000, immutable" }); res.end(buf); };
    if (fs.existsSync(local)) return enviar(fs.readFileSync(local));
    // Solo se descargan imágenes que existen en la biblioteca.
    const existe = db.prepare("SELECT 1 FROM ejercicios WHERE imagenes LIKE ?").get(`%"${ruta}"%`);
    if (!existe) { res.writeHead(404).end(); return; }
    try {
      const r = await fetch(IMG_ORIGEN + ruta.split("/").map(encodeURIComponent).join("/"), { signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error(String(r.status));
      const buf = Buffer.from(await r.arrayBuffer());
      fs.mkdirSync(path.dirname(local), { recursive: true });
      fs.writeFileSync(local, buf);
      enviar(buf);
    } catch { res.writeHead(502).end(); }
  }

  // ── Rutinas de entreno ──
  const lugar = (v) => { const l = v || "gimnasio"; if (!LUGARES.includes(l)) throw new ErrorUso("Lugar no válido"); return l; };

  function listarEntrenos() {
    const entrenos = db.prepare("SELECT * FROM entrenos WHERE activo = 1 ORDER BY plan_id, dia, orden, id").all();
    const st = db.prepare(`SELECT ee.*, e.nombre, e.imagenes, e.primarios FROM entreno_ejercicios ee JOIN ejercicios e ON e.id = ee.ejercicio_id
      WHERE ee.entreno_id = ? ORDER BY ee.orden, ee.id`);
    const ultima = db.prepare("SELECT inicio FROM sesiones WHERE entreno_id = ? AND fin IS NOT NULL ORDER BY inicio DESC LIMIT 1");
    return entrenos.map((t) => ({ ...t, ultima: ultima.get(t.id)?.inicio?.slice(0, 10) || null,
      ejercicios: st.all(t.id).map((x) => ({ ...x, imagen: JSON.parse(x.imagenes)[0] || null, primarios: JSON.parse(x.primarios), imagenes: undefined })) }));
  }

  function guardarEntreno(id, b) {
    const nombre = texto(b.nombre, "el nombre"), l = lugar(b.lugar), nota = texto(b.nota, "la nota", 300, true);
    if (!Array.isArray(b.ejercicios) || b.ejercicios.length > 40) throw new ErrorUso("Lista de ejercicios no válida");
    const ejercicios = b.ejercicios.map((x) => {
      if (!db.prepare("SELECT 1 FROM ejercicios WHERE id = ?").get(String(x.ejercicio_id))) throw new ErrorUso("Hay un ejercicio que no existe");
      const reps = texto(x.reps, "las repeticiones", 12, true) || "8-12";
      if (!/^\d{1,3}(-\d{1,3})?$/.test(reps)) throw new ErrorUso("Repeticiones: un número o un rango (8-12)");
      return { ejercicio_id: String(x.ejercicio_id), series: numero(x.series, "Series", 1, 20) || 3, reps,
        peso: numero(x.peso, "Peso", 0, 1000), descanso: numero(x.descanso, "Descanso", 0, 900) ?? 90, nota: texto(x.nota, "la nota", 120, true),
        grupo: texto(x.grupo, "el grupo", 40, true) };
    });
    const planId = b.plan_id ? Number(b.plan_id) : null;
    if (planId && !db.prepare("SELECT 1 FROM planes WHERE id = ? AND activo = 1").get(planId)) throw new ErrorUso("Ese plan no existe", 404);
    db.exec("BEGIN");
    try {
      if (id) {
        if (!db.prepare("SELECT 1 FROM entrenos WHERE id = ? AND activo = 1").get(id)) throw new ErrorUso("Esa rutina no existe", 404);
        db.prepare("UPDATE entrenos SET nombre = ?, lugar = ?, nota = ?, plan_id = COALESCE(?, plan_id) WHERE id = ?").run(nombre, l, nota, planId, id);
        db.prepare("DELETE FROM entreno_ejercicios WHERE entreno_id = ?").run(id);
      } else {
        const orden = db.prepare("SELECT COALESCE(MAX(orden), -1) + 1 o FROM entrenos").get().o;
        const dia = planId ? db.prepare("SELECT COALESCE(MAX(dia), -1) + 1 d FROM entrenos WHERE plan_id = ? AND activo = 1").get(planId).d : 0;
        id = Number(db.prepare("INSERT INTO entrenos (nombre, lugar, nota, orden, plan_id, dia) VALUES (?, ?, ?, ?, ?, ?)").run(nombre, l, nota, orden, planId, dia).lastInsertRowid);
      }
      const st = db.prepare("INSERT INTO entreno_ejercicios (entreno_id, ejercicio_id, orden, series, reps, peso, descanso, nota, grupo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
      ejercicios.forEach((x, i) => st.run(id, x.ejercicio_id, i, x.series, x.reps, x.peso, x.descanso, x.nota, x.grupo));
      db.exec("COMMIT");
    } catch (e) { db.exec("ROLLBACK"); throw e; }
    return { id };
  }

  // ── Sesiones ──
  const ultimaSerie = db.prepare(`SELECT x.peso, x.reps FROM series x JOIN sesiones s ON s.id = x.sesion_id
    WHERE x.ejercicio_id = ? AND x.hecha = 1 AND s.fin IS NOT NULL ORDER BY s.inicio DESC, x.n DESC LIMIT 1`);
  const anteriores = db.prepare(`SELECT x.n, x.peso, x.reps FROM series x WHERE x.hecha = 1 AND x.ejercicio_id = ? AND x.sesion_id = (
    SELECT s.id FROM sesiones s JOIN series y ON y.sesion_id = s.id WHERE y.ejercicio_id = ? AND y.hecha = 1 AND s.fin IS NOT NULL AND s.id != ?
    ORDER BY s.inicio DESC LIMIT 1) ORDER BY x.bloque, x.n`);

  function sesion(id) {
    const s = db.prepare("SELECT * FROM sesiones WHERE id = ?").get(id);
    if (!s) throw new ErrorUso("Esa sesión no existe", 404);
    const series = db.prepare(`SELECT x.*, e.nombre, e.imagenes FROM series x JOIN ejercicios e ON e.id = x.ejercicio_id
      WHERE x.sesion_id = ? ORDER BY x.bloque, x.n`).all(id);
    const bloques = [];
    for (const x of series) {
      let b = bloques.find((y) => y.bloque === x.bloque);
      if (!b) {
        b = { bloque: x.bloque, ejercicio_id: x.ejercicio_id, nombre: x.nombre, imagen: JSON.parse(x.imagenes)[0] || null,
          grupo: x.grupo || null, anterior: anteriores.all(x.ejercicio_id, x.ejercicio_id, id),
          sugerencia: s.fin ? null : sugerencia(x.ejercicio_id, x.reps_objetivo, id), series: [] };
        bloques.push(b);
      }
      b.series.push({ id: x.id, n: x.n, peso: x.peso, reps: x.reps, rpe: x.rpe, hecha: !!x.hecha, descanso: x.descanso, reps_objetivo: x.reps_objetivo });
    }
    return { ...s, bloques, descarga: esDescarga(diaSesion(s.inicio)) };
  }

  function activa() {
    const s = db.prepare("SELECT id FROM sesiones WHERE fin IS NULL ORDER BY inicio DESC LIMIT 1").get();
    return s ? sesion(s.id) : null;
  }

  const insertarSerie = db.prepare("INSERT INTO series (sesion_id, ejercicio_id, bloque, n, peso, reps, descanso, reps_objetivo, grupo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");

  // ── Progresión: qué hiciste la última vez y qué toca ahora ──
  const progresion = () => ({ ...PROGRESION_DEFECTO, ...leerAjuste(db, "progresion", {}) });
  const kg = (n) => `${String(n).replace(".", ",")} kg`;
  // Semana de descarga: cada N semanas desde la primera sesión, menos peso y una serie menos para recuperar.
  function esDescarga(fecha = fechaLocal()) {
    const cada = progresion().descarga;
    if (!cada) return false;
    const primera = db.prepare("SELECT date(MIN(inicio), '-4 hours') f FROM sesiones WHERE fin IS NOT NULL").get()?.f;
    if (!primera) return false;
    const semana = Math.round((Date.parse(lunes(fecha)) - Date.parse(lunes(primera))) / (7 * 86400000)) + 1;
    return semana % cada === 0;
  }
  function sugerencia(ejercicioId, repsObj, excluirSesion = null) {
    const ses = db.prepare(`SELECT s.id, date(s.inicio, '-4 hours') fecha FROM sesiones s WHERE s.fin IS NOT NULL AND s.id IS NOT ?
      AND EXISTS (SELECT 1 FROM series x WHERE x.sesion_id = s.id AND x.ejercicio_id = ? AND x.hecha = 1) ORDER BY s.inicio DESC LIMIT 20`).all(excluirSesion, ejercicioId);
    if (!ses.length) return null;
    const st = db.prepare("SELECT peso, reps FROM series WHERE sesion_id = ? AND ejercicio_id = ? AND hecha = 1 ORDER BY bloque, n");
    const ult = st.all(ses[0].id, ejercicioId);
    const peso = Math.max(0, ...ult.map((x) => x.peso || 0));
    const reps = ult.map((x) => x.reps || 0);
    const cuando = Math.round((new Date(fechaLocal()) - new Date(ses[0].fecha)) / 86400000);
    const hace = cuando === 0 ? "hoy" : cuando === 1 ? "ayer" : cuando < 7 ? `hace ${cuando} días` : cuando < 14 ? "la semana pasada" : `hace ${Math.round(cuando / 7)} semanas`;
    const ultima = `${hace[0].toUpperCase()}${hace.slice(1)}: ${reps.length} × ${[...new Set(reps)].join("/")}${peso ? ` con ${kg(peso)}` : ""}`;
    const p = progresion();
    if (!p.activa || !peso) return { tipo: "ultima", texto: ultima, peso: peso || null, reps: reps[0] || null };
    const tope = Number(String(repsObj || "").split("-").at(-1)) || Math.max(...reps);
    const minimo = Number(String(repsObj || "").split("-")[0]) || reps[0];
    if (reps.every((r) => r >= tope)) {
      const nuevo = Math.round((peso + p.incremento) * 4) / 4;
      return { tipo: "subir", texto: ultima, consejo: `Completaste todo: prueba con ${kg(nuevo)}`, peso: nuevo, reps: minimo };
    }
    // ¿Cuántas semanas lleva con este mismo peso?
    let desde = ses[0].fecha;
    for (const s of ses.slice(1)) {
      if (Math.max(0, ...st.all(s.id, ejercicioId).map((x) => x.peso || 0)) !== peso) break;
      desde = s.fecha;
    }
    const semanas = Math.floor((new Date(fechaLocal()) - new Date(desde)) / (7 * 86400000));
    if (semanas >= p.semanas) return { tipo: "estancado", texto: ultima, consejo: `Llevas ${semanas} semanas con ${kg(peso)}: te va tocando subir`, peso, reps: reps[0] };
    return { tipo: "igualar", texto: ultima, consejo: "Iguálalo y, si puedes, saca una repetición más", peso, reps: reps[0] };
  }

  function anadirBloque(sesionId, ejercicioId, nSeries = 3, repsObj = null, pesoPlantilla = null, descanso = 90, grupo = null) {
    if (!db.prepare("SELECT 1 FROM ejercicios WHERE id = ?").get(ejercicioId)) throw new ErrorUso("Ese ejercicio no existe", 404);
    const bloque = db.prepare("SELECT COALESCE(MAX(bloque), -1) + 1 b FROM series WHERE sesion_id = ?").get(sesionId).b;
    const sug = sugerencia(ejercicioId, repsObj, sesionId);
    let peso = sug?.peso ?? pesoPlantilla ?? null;
    if (esDescarga()) { peso = peso ? Math.round((peso * 0.6) / 1.25) * 1.25 : peso; nSeries = Math.max(2, nSeries - 1); }
    const reps = sug?.tipo === "subir" ? sug.reps : repsObj ? Number(String(repsObj).split("-")[0]) : sug?.reps ?? null;
    for (let n = 1; n <= nSeries; n++) insertarSerie.run(sesionId, ejercicioId, bloque, n, peso, reps, descanso, repsObj, grupo);
  }

  function iniciar(b) {
    if (activa()) throw new ErrorUso("Ya hay una sesión en curso. Termínala o descártala antes.", 409);
    let nombre = "Sesión libre", l = lugar(b.lugar), entrenoId = null, ejercicios = [];
    if (b.entreno_id) {
      const t = listarEntrenos().find((x) => x.id === Number(b.entreno_id));
      if (!t) throw new ErrorUso("Esa rutina no existe", 404);
      nombre = t.nombre; l = b.lugar ? l : t.lugar; entrenoId = t.id; ejercicios = t.ejercicios;
    }
    db.exec("BEGIN");
    try {
      const id = Number(db.prepare("INSERT INTO sesiones (entreno_id, nombre, lugar) VALUES (?, ?, ?)").run(entrenoId, nombre, l).lastInsertRowid);
      for (const x of ejercicios) anadirBloque(id, x.ejercicio_id, x.series, x.reps, x.peso, x.descanso, x.grupo);
      db.exec("COMMIT");
      return sesion(id);
    } catch (e) { db.exec("ROLLBACK"); throw e; }
  }

  function sesionAbierta(id) {
    const s = db.prepare("SELECT * FROM sesiones WHERE id = ?").get(id);
    if (!s) throw new ErrorUso("Esa sesión no existe", 404);
    if (s.fin) throw new ErrorUso("Esa sesión ya está terminada", 409);
    return s;
  }

  function editarSerie(id, b) {
    const x = db.prepare("SELECT * FROM series WHERE id = ?").get(id);
    if (!x) throw new ErrorUso("Esa serie no existe", 404);
    sesionAbierta(x.sesion_id);
    const cambios = {};
    if ("peso" in b) cambios.peso = numero(b.peso, "Peso", 0, 1000);
    if ("reps" in b) cambios.reps = numero(b.reps, "Repeticiones", 0, 500);
    if ("rpe" in b) cambios.rpe = numero(b.rpe, "RPE", 1, 10);
    if ("hecha" in b) cambios.hecha = b.hecha ? 1 : 0;
    const k = Object.keys(cambios);
    if (k.length) db.prepare(`UPDATE series SET ${k.map((c) => `${c} = ?`).join(", ")} WHERE id = ?`).run(...Object.values(cambios), id);
    return sesion(x.sesion_id);
  }

  function anadirSerie(sesionId, bloque) {
    sesionAbierta(sesionId);
    const ult = db.prepare("SELECT * FROM series WHERE sesion_id = ? AND bloque = ? ORDER BY n DESC LIMIT 1").get(sesionId, bloque);
    if (!ult) throw new ErrorUso("Ese ejercicio no está en la sesión", 404);
    insertarSerie.run(sesionId, ult.ejercicio_id, bloque, ult.n + 1, ult.peso, ult.reps, ult.descanso, ult.reps_objetivo, ult.grupo);
    return sesion(sesionId);
  }

  function terminar(id) {
    const s = sesionAbierta(id);
    const hechas = db.prepare("SELECT x.*, e.nombre FROM series x JOIN ejercicios e ON e.id = x.ejercicio_id WHERE sesion_id = ? AND hecha = 1").all(id);
    if (!hechas.length) throw new ErrorUso("No has marcado ninguna serie. Márcalas o descarta la sesión.");
    const nuevos = [];
    for (const ejId of [...new Set(hechas.map((x) => x.ejercicio_id))]) {
      const antes = records(ejId, id);
      const delEj = hechas.filter((x) => x.ejercicio_id === ejId);
      const mejor1 = Math.max(...delEj.map((x) => unoRM(x.peso, x.reps)));
      const mejorPeso = Math.max(...delEj.map((x) => x.peso || 0));
      const nombre = delEj[0].nombre;
      if (antes.unoRM > 0 && mejor1 > antes.unoRM) nuevos.push({ ejercicio: nombre, tipo: "1RM estimado", valor: mejor1, antes: antes.unoRM });
      else if (antes.peso > 0 && mejorPeso > antes.peso) nuevos.push({ ejercicio: nombre, tipo: "peso", valor: mejorPeso, antes: antes.peso });
    }
    db.exec("BEGIN");
    db.prepare("DELETE FROM series WHERE sesion_id = ? AND hecha = 0").run(id);
    db.prepare("UPDATE sesiones SET fin = datetime('now','localtime') WHERE id = ?").run(id);
    db.exec("COMMIT");
    const fin = db.prepare("SELECT inicio, fin FROM sesiones WHERE id = ?").get(id);
    return {
      id, nombre: s.nombre, lugar: s.lugar,
      minutos: Math.max(1, Math.round((new Date(fin.fin.replace(" ", "T")) - new Date(fin.inicio.replace(" ", "T"))) / 60000)),
      series: hechas.length, ejercicios: new Set(hechas.map((x) => x.ejercicio_id)).size,
      volumen: Math.round(hechas.reduce((a, x) => a + (x.peso || 0) * (x.reps || 0), 0)),
      records: nuevos,
    };
  }

  function historial(limite = 30) {
    const ss = db.prepare("SELECT * FROM sesiones WHERE fin IS NOT NULL ORDER BY inicio DESC LIMIT ?").all(limite);
    const st = db.prepare("SELECT COUNT(*) series, COUNT(DISTINCT ejercicio_id) ejercicios, COALESCE(SUM(peso * reps), 0) volumen FROM series WHERE sesion_id = ? AND hecha = 1");
    return ss.map((s) => ({ ...s, ...st.get(s.id),
      minutos: Math.max(1, Math.round((new Date(s.fin.replace(" ", "T")) - new Date(s.inicio.replace(" ", "T"))) / 60000)) }));
  }

  function semana(fecha = fechaLocal()) {
    const ini = lunes(fecha);
    const r = db.prepare(`SELECT lugar, COUNT(DISTINCT date(inicio, '-4 hours')) n FROM sesiones WHERE fin IS NOT NULL AND date(inicio, '-4 hours') >= ? AND date(inicio, '-4 hours') <= ? GROUP BY lugar`).all(ini, fecha);
    const de = (l) => r.find((x) => x.lugar === l)?.n || 0;
    return { desde: ini, gimnasio: de("gimnasio"), casa: de("casa"), objetivo: { min: 2, max: 3 } };
  }

  // ── Planes: cada plan es una semana de entreno; rotan en orden, cada uno las semanas que diga ──
  function sembrarPlanes() {
    if (db.prepare("SELECT COUNT(*) n FROM planes").get().n) return;
    const existe = db.prepare("SELECT 1 FROM ejercicios WHERE id = ?");
    PLANES_EJEMPLO.forEach((p, i) => {
      const planId = Number(db.prepare("INSERT INTO planes (nombre, estilo, descripcion, semanas, orden, en_rotacion) VALUES (?, ?, ?, ?, ?, ?)")
        .run(p.nombre, p.estilo, p.descripcion, p.semanas, i, p.rotacion === false ? 0 : 1).lastInsertRowid);
      for (const d of p.dias) {
        const ejercicios = d.ejercicios.filter((x) => existe.get(x[0])).map(([ejercicio_id, series, reps, descanso, grupo, peso]) => ({ ejercicio_id, series, reps, descanso, grupo, peso: peso ?? null }));
        guardarEntreno(null, { nombre: d.nombre, lugar: d.lugar || "gimnasio", nota: d.nota, plan_id: planId, ejercicios });
      }
    });
    guardarAjuste(db, "rotacion_inicio", lunes(fechaLocal()));
  }
  sembrarPlanes();

  // «activo» = no borrado; «en_rotacion» = entra en el turno de semanas (se puede apagar sin perder el plan).
  const planesActivos = () => db.prepare("SELECT * FROM planes WHERE activo = 1 ORDER BY en_rotacion DESC, orden, id").all();
  const planesRotacion = () => db.prepare("SELECT * FROM planes WHERE activo = 1 AND en_rotacion = 1 ORDER BY orden, id").all();
  function planDeSemana(fecha = fechaLocal()) {
    const planes = planesRotacion();
    if (!planes.length) return null;
    const inicio = leerAjuste(db, "rotacion_inicio", lunes(fecha));
    const total = planes.reduce((a, p) => a + p.semanas, 0);
    let n = Math.floor((new Date(lunes(fecha)) - new Date(inicio)) / (7 * 86400000));
    n = ((n % total) + total) % total;
    for (let i = 0; i < planes.length; i++) {
      if (n < planes[i].semanas) return { plan: planes[i], semana: n + 1, siguiente: planes[(i + 1) % planes.length], quedan: planes[i].semanas - n };
      n -= planes[i].semanas;
    }
    return null;
  }

  function queToca(fecha = fechaLocal()) {
    const r = planDeSemana(fecha);
    if (!r) return null;
    const desde = lunes(fecha);
    const hechas = db.prepare("SELECT entreno_id, date(inicio, '-4 hours') fecha FROM sesiones WHERE fin IS NOT NULL AND date(inicio, '-4 hours') >= ? AND date(inicio, '-4 hours') <= ? AND entreno_id IS NOT NULL").all(desde, fecha);
    const dias = listarEntrenos().filter((t) => t.plan_id === r.plan.id).map((t) => {
      const h = hechas.find((x) => x.entreno_id === t.id);
      return { id: t.id, nombre: t.nombre, lugar: t.lugar, hecho: h?.fecha || null, ejercicios: t.ejercicios.length,
        musculos: [...new Set(t.ejercicios.filter((x) => !/calentamiento|final|estiramiento/i.test(x.grupo || "")).flatMap((x) => x.primarios))].slice(0, 4), minutos: duracion(t.ejercicios) };
    });
    const hoyHecho = dias.find((d) => d.hecho === fecha) || null;
    const toca = dias.find((d) => !d.hecho) || null;
    return { plan: { id: r.plan.id, nombre: r.plan.nombre, estilo: r.plan.estilo }, semana: r.semana, semanas: r.plan.semanas,
      siguiente: r.siguiente.id !== r.plan.id ? { id: r.siguiente.id, nombre: r.siguiente.nombre, en: r.quedan } : null,
      dias, toca, hoy_hecho: hoyHecho, completada: dias.length > 0 && !toca };
  }
  // Duración aproximada: cada serie ~45 s más su descanso.
  const duracion = (ej) => Math.round(ej.reduce((a, x) => a + x.series * (45 + (x.descanso || 0)), 0) / 60 / 5) * 5;

  function listarPlanes() {
    const entrenos = listarEntrenos();
    const actual = planDeSemana();
    return {
      planes: planesActivos().map((p) => ({ ...p, actual: actual?.plan.id === p.id, dias: entrenos.filter((t) => t.plan_id === p.id).map((t) => ({ ...t, minutos: duracion(t.ejercicios) })) })),
      sueltas: entrenos.filter((t) => !t.plan_id),
      toca: queToca(), estilos: ESTILOS, progresion: progresion(),
    };
  }

  function guardarPlan(id, b) {
    const nombre = texto(b.nombre, "el nombre", 60), estilo = ESTILOS[b.estilo] ? b.estilo : "musculos";
    const semanas = numero(b.semanas, "Semanas", 1, 12) || 1, descripcion = texto(b.descripcion, "la descripción", 300, true);
    if (id) {
      if (!db.prepare("SELECT 1 FROM planes WHERE id = ? AND activo = 1").get(id)) throw new ErrorUso("Ese plan no existe", 404);
      db.prepare("UPDATE planes SET nombre = ?, estilo = ?, semanas = ?, descripcion = ? WHERE id = ?").run(nombre, estilo, semanas, descripcion, id);
    } else {
      const orden = db.prepare("SELECT COALESCE(MAX(orden), -1) + 1 o FROM planes").get().o;
      id = Number(db.prepare("INSERT INTO planes (nombre, estilo, semanas, descripcion, orden) VALUES (?, ?, ?, ?, ?)").run(nombre, estilo, semanas, descripcion, orden).lastInsertRowid);
      if (!leerAjuste(db, "rotacion_inicio")) guardarAjuste(db, "rotacion_inicio", lunes(fechaLocal()));
    }
    return { id };
  }

  // «Empezar este plan esta semana»: pasa a ser el primero de la rueda desde este lunes.
  function empezarPlan(id) {
    db.prepare("UPDATE planes SET en_rotacion = 1 WHERE id = ? AND activo = 1").run(id);
    const planes = planesRotacion();
    const i = planes.findIndex((p) => p.id === id);
    if (i < 0) throw new ErrorUso("Ese plan no existe", 404);
    const orden = [...planes.slice(i), ...planes.slice(0, i)];
    orden.forEach((p, n) => db.prepare("UPDATE planes SET orden = ? WHERE id = ?").run(n, p.id));
    guardarAjuste(db, "rotacion_inicio", lunes(fechaLocal()));
    return listarPlanes();
  }

  function ordenarDias(planId, ids) {
    if (!Array.isArray(ids)) throw new ErrorUso("Orden no válido");
    ids.forEach((d, n) => db.prepare("UPDATE entrenos SET dia = ? WHERE id = ? AND plan_id = ?").run(n, Number(d), planId));
    return listarPlanes();
  }

  function historialCompleto() {
    const sesiones = historial(60);
    const desde = sumarDias(fechaLocal(), -7 * 11);
    const porSemana = db.prepare(`SELECT date(inicio, '-4 hours') fecha FROM sesiones WHERE fin IS NOT NULL AND date(inicio, '-4 hours') >= ?`).all(lunes(desde));
    const semanas = Array.from({ length: 12 }, (_, i) => {
      const ini = lunes(sumarDias(fechaLocal(), -7 * (11 - i)));
      return { desde: ini, dias: new Set(porSemana.filter((s) => s.fecha >= ini && s.fecha <= sumarDias(ini, 6)).map((s) => s.fecha)).size };
    });
    const musculos = db.prepare(`SELECT e.primarios, COUNT(*) n FROM series x JOIN sesiones s ON s.id = x.sesion_id JOIN ejercicios e ON e.id = x.ejercicio_id
      WHERE x.hecha = 1 AND s.fin IS NOT NULL AND date(s.inicio, '-4 hours') >= ? GROUP BY x.ejercicio_id`).all(sumarDias(fechaLocal(), -30));
    const porMusculo = new Map();
    for (const m of musculos) for (const p of JSON.parse(m.primarios)) porMusculo.set(p, (porMusculo.get(p) || 0) + m.n);
    const recordsRecientes = db.prepare(`SELECT e.nombre, MAX(x.peso) peso, date(MAX(s.inicio)) fecha FROM series x JOIN sesiones s ON s.id = x.sesion_id
      JOIN ejercicios e ON e.id = x.ejercicio_id WHERE x.hecha = 1 AND s.fin IS NOT NULL AND x.peso > 0 GROUP BY x.ejercicio_id ORDER BY fecha DESC LIMIT 8`).all();
    return { sesiones, semanas, musculos: [...porMusculo].sort((a, b) => b[1] - a[1]).map(([musculo, series]) => ({ musculo, series })),
      mejores: recordsRecientes, semana: semana(), total: db.prepare("SELECT COUNT(*) n FROM sesiones WHERE fin IS NOT NULL").get().n };
  }

  const idNum = (m) => Number(m[1]);
  const rutas = [
    ["GET", /^\/api\/planes$/, () => listarPlanes()],
    ["POST", /^\/api\/planes$/, (req, url, b) => guardarPlan(null, b)],
    ["PUT", /^\/api\/planes\/(\d+)$/, (req, url, b, m) => guardarPlan(idNum(m), b)],
    ["DELETE", /^\/api\/planes\/(\d+)$/, (req, url, b, m) => {
      db.prepare("UPDATE planes SET activo = 0 WHERE id = ?").run(idNum(m));
      db.prepare("UPDATE entrenos SET activo = 0 WHERE plan_id = ?").run(idNum(m));
      return { ok: true };
    }],
    ["POST", /^\/api\/planes\/(\d+)\/empezar$/, (req, url, b, m) => empezarPlan(idNum(m))],
    ["POST", /^\/api\/planes\/(\d+)\/rotacion$/, (req, url, b, m) => {
      if (!db.prepare("SELECT 1 FROM planes WHERE id = ? AND activo = 1").get(idNum(m))) throw new ErrorUso("Ese plan no existe", 404);
      db.prepare("UPDATE planes SET en_rotacion = ? WHERE id = ?").run(b.activo ? 1 : 0, idNum(m));
      return listarPlanes();
    }],
    ["POST", /^\/api\/planes\/(\d+)\/orden$/, (req, url, b, m) => ordenarDias(idNum(m), b.ids)],
    ["GET", /^\/api\/entreno\/toca$/, () => ({ toca: queToca() })],
    ["GET", /^\/api\/entreno\/historial$/, () => historialCompleto()],
    ["GET", /^\/api\/progresion$/, () => progresion()],
    ["PUT", /^\/api\/progresion$/, (req, url, b) => {
      const p = { activa: !!b.activa, incremento: numero(b.incremento, "Incremento", 0.5, 20) ?? 2.5, semanas: numero(b.semanas, "Semanas", 1, 12) ?? 4,
        descarga: numero(b.descarga, "Descarga", 0, 12) ?? 0 };
      guardarAjuste(db, "progresion", p); return p;
    }],
    ["GET", /^\/api\/ejercicios$/, (req, url) => buscar(url.searchParams)],
    ["GET", /^\/api\/ejercicios\/filtros$/, () => filtros()],
    ["POST", /^\/api\/ejercicios$/, (req, url, b) => crearPropio(b)],
    ["GET", /^\/api\/ejercicios\/([^/]+)$/, (req, url, b, m) => detalle(decodeURIComponent(m[1]))],
    ["POST", /^\/api\/ejercicios\/([^/]+)\/favorito$/, (req, url, b, m) => {
      db.prepare("UPDATE ejercicios SET favorito = ? WHERE id = ?").run(b.favorito ? 1 : 0, decodeURIComponent(m[1])); return { ok: true };
    }],
    ["GET", /^\/api\/img\/(.+)$/, imagen, true],
    ["GET", /^\/api\/entrenos$/, () => listarEntrenos()],
    ["POST", /^\/api\/entrenos$/, (req, url, b) => guardarEntreno(null, b)],
    ["PUT", /^\/api\/entrenos\/(\d+)$/, (req, url, b, m) => guardarEntreno(idNum(m), b)],
    ["DELETE", /^\/api\/entrenos\/(\d+)$/, (req, url, b, m) => { db.prepare("UPDATE entrenos SET activo = 0 WHERE id = ?").run(idNum(m)); return { ok: true }; }],
    ["GET", /^\/api\/sesiones\/activa$/, () => ({ sesion: activa() })],
    ["GET", /^\/api\/sesiones$/, () => ({ sesiones: historial(), semana: semana() })],
    ["POST", /^\/api\/sesiones$/, (req, url, b) => iniciar(b)],
    ["POST", /^\/api\/sesiones\/(\d+)\/ejercicios$/, (req, url, b, m) => {
      sesionAbierta(idNum(m)); anadirBloque(idNum(m), String(b.ejercicio_id)); return sesion(idNum(m));
    }],
    ["DELETE", /^\/api\/sesiones\/(\d+)\/bloques\/(\d+)$/, (req, url, b, m) => {
      sesionAbierta(idNum(m)); db.prepare("DELETE FROM series WHERE sesion_id = ? AND bloque = ?").run(idNum(m), Number(m[2])); return sesion(idNum(m));
    }],
    ["POST", /^\/api\/sesiones\/(\d+)\/bloques\/(\d+)\/series$/, (req, url, b, m) => anadirSerie(idNum(m), Number(m[2]))],
    ["PUT", /^\/api\/series\/(\d+)$/, (req, url, b, m) => editarSerie(idNum(m), b)],
    ["DELETE", /^\/api\/series\/(\d+)$/, (req, url, b, m) => {
      const x = db.prepare("SELECT sesion_id FROM series WHERE id = ?").get(idNum(m));
      if (!x) throw new ErrorUso("Esa serie no existe", 404);
      sesionAbierta(x.sesion_id); db.prepare("DELETE FROM series WHERE id = ?").run(idNum(m)); return sesion(x.sesion_id);
    }],
    ["POST", /^\/api\/sesiones\/(\d+)\/terminar$/, (req, url, b, m) => terminar(idNum(m))],
    ["DELETE", /^\/api\/sesiones\/(\d+)$/, (req, url, b, m) => { sesionAbierta(idNum(m)); db.prepare("DELETE FROM sesiones WHERE id = ?").run(idNum(m)); return { ok: true }; }],
  ];
  return Object.assign(rutas, { queToca, guardarPlan, guardarEntreno, empezarPlan });
}
