// Mis platos: tu recetario. Cada plato guarda foto, ingredientes con sus gramos y su desglose.
// Al comerlo se apunta en el registro por raciones, por peso total o pesando cada ingrediente.
import { ErrorUso, texto, numero } from "./api.mjs";
import { NUTRIENTES } from "./nutricion.mjs";
import { leerAjuste, guardarAjuste } from "./db.mjs";
import { fechaLocal, sumarDias } from "./hoy.mjs";
import { PLATOS_EJEMPLO } from "./platos-ejemplo.mjs";

const ESQUEMA = `
CREATE TABLE IF NOT EXISTS platos (
  id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, descripcion TEXT, foto TEXT, comida TEXT,
  raciones REAL NOT NULL DEFAULT 1, ingredientes TEXT NOT NULL DEFAULT '[]',
  veces INTEGER NOT NULL DEFAULT 0, ultimo TEXT, ejemplo INTEGER NOT NULL DEFAULT 0, activo INTEGER NOT NULL DEFAULT 1,
  creado TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
`;
const r1 = (n) => Math.round((Number(n) || 0) * 10) / 10;
const sumar = (lista) => Object.fromEntries(NUTRIENTES.map((k) => [k, r1(lista.reduce((a, x) => a + (Number(x[k]) || 0), 0))]));

export function crearPlatos(db, { nutricion }) {
  db.exec(ESQUEMA);
  if (!db.prepare("PRAGMA table_info(registro_comida)").all().some((c) => c.name === "plato_id")) db.exec("ALTER TABLE registro_comida ADD COLUMN plato_id INTEGER");

  if (!db.prepare("SELECT COUNT(*) n FROM platos").get().n) {
    const st = db.prepare("INSERT INTO platos (nombre, descripcion, comida, raciones, ingredientes, ejemplo) VALUES (?, ?, ?, ?, ?, 1)");
    for (const p of PLATOS_EJEMPLO) st.run(p.nombre, p.descripcion, p.comida, p.raciones, JSON.stringify(p.ingredientes));
  }

  function fila(p) {
    const ingredientes = JSON.parse(p.ingredientes);
    const total = sumar(ingredientes);
    const gramos = r1(ingredientes.reduce((a, x) => a + x.gramos, 0));
    const racion = Object.fromEntries(NUTRIENTES.map((k) => [k, r1(total[k] / p.raciones)]));
    return { ...p, ejemplo: !!p.ejemplo, ingredientes, total, gramos, racion, gramos_racion: r1(gramos / p.raciones) };
  }

  function listar(comida) {
    const lista = db.prepare("SELECT * FROM platos WHERE activo = 1").all().map(fila);
    // Primero los habituales de esa comida; luego los más comidos.
    return lista.sort((a, b) => (comida ? (b.comida === comida) - (a.comida === comida) : 0) || b.veces - a.veces || a.nombre.localeCompare(b.nombre, "es"));
  }

  function uno(id) {
    const p = db.prepare("SELECT * FROM platos WHERE id = ? AND activo = 1").get(id);
    if (!p) throw new ErrorUso("Ese plato no existe", 404);
    return fila(p);
  }

  function ingredienteValido(x) {
    const g = numero(x.gramos, "Gramos", 0.1, 5000);
    if (!g) throw new ErrorUso("Cada ingrediente necesita sus gramos");
    const i = { nombre: texto(x.nombre, "el ingrediente", 80), gramos: g };
    for (const k of NUTRIENTES) i[k] = r1(numero(x[k], k, 0, 20000) ?? 0);
    return i;
  }

  function guardar(id, b) {
    const nombre = texto(b.nombre, "el nombre", 80), descripcion = texto(b.descripcion, "la descripción", 600, true);
    const comida = texto(b.comida, "la comida", 30, true), raciones = numero(b.raciones, "Raciones", 0.5, 20) || 1;
    const foto = b.foto && /^[\w-]+\/[\w-]+\.jpg$/.test(b.foto) ? b.foto : null;
    if (!Array.isArray(b.ingredientes) || !b.ingredientes.length || b.ingredientes.length > 40) throw new ErrorUso("Añade al menos un ingrediente");
    const ingredientes = JSON.stringify(b.ingredientes.map(ingredienteValido));
    if (id) {
      uno(id);
      db.prepare("UPDATE platos SET nombre = ?, descripcion = ?, comida = ?, raciones = ?, ingredientes = ?, foto = COALESCE(?, foto), ejemplo = 0 WHERE id = ?")
        .run(nombre, descripcion, comida, raciones, ingredientes, foto, id);
    } else {
      id = Number(db.prepare("INSERT INTO platos (nombre, descripcion, comida, raciones, ingredientes, foto) VALUES (?, ?, ?, ?, ?, ?)")
        .run(nombre, descripcion, comida, raciones, ingredientes, foto).lastInsertRowid);
    }
    return uno(id);
  }

  // Guardar en Mis platos algo ya apuntado (la cerveza de la foto), para tenerlo a mano en cualquier comida.
  function desdeRegistro(id, b) {
    const x = db.prepare("SELECT * FROM registro_comida WHERE id = ?").get(id);
    if (!x) throw new ErrorUso("Ese registro no existe", 404);
    const ya = db.prepare("SELECT id FROM platos WHERE nombre = ? AND activo = 1").get(x.nombre);
    if (ya) return uno(ya.id);
    // Una ración (la que se apuntó), aunque esa vez llevaras dos.
    const f = (x.unidad_g ?? x.gramos) / x.gramos;
    const ingrediente = { nombre: x.nombre, gramos: x.gramos * f, ...Object.fromEntries(NUTRIENTES.map((k) => [k, x[k] * f])) };
    return guardar(null, { nombre: texto(b.nombre, "el nombre", 80, true) || x.nombre, comida: b.comida === "" ? null : (b.comida || x.comida), raciones: 1, foto: x.foto, ingredientes: [ingrediente] });
  }

  // Comer un plato: por raciones (factor sobre una ración), o con los gramos de cada ingrediente.
  function comer(id, b) {
    const p = uno(id);
    const fecha = /^\d{4}-\d{2}-\d{2}$/.test(b.fecha || "") ? b.fecha : fechaLocal();
    const comida = texto(b.comida, "la comida", 30);
    let partes;
    if (Array.isArray(b.ingredientes)) {
      if (b.ingredientes.length !== p.ingredientes.length) throw new ErrorUso("Los ingredientes no coinciden con el plato");
      partes = p.ingredientes.map((x, i) => {
        const g = numero(b.ingredientes[i], "Gramos", 0, 5000) ?? 0;
        return Object.fromEntries([["gramos", g], ...NUTRIENTES.map((k) => [k, x.gramos ? x[k] * g / x.gramos : 0])]);
      });
    } else {
      const raciones = numero(b.raciones, "Raciones", 0.1, 20) || 1;
      const f = raciones / p.raciones;
      partes = p.ingredientes.map((x) => Object.fromEntries([["gramos", x.gramos * f], ...NUTRIENTES.map((k) => [k, x[k] * f])]));
    }
    const t = sumar(partes), gramos = r1(partes.reduce((a, x) => a + x.gramos, 0));
    if (!gramos) throw new ErrorUso("Pon alguna cantidad");
    // Si ese plato ya está en esa comida con la misma ración, suma una ración en su fila.
    nutricion.sumarOInsertar(fecha, comida, p.nombre, gramos, Object.fromEntries(NUTRIENTES.map((k) => [k, t[k]])), null, "plato", p.foto, p.id);
    db.prepare("UPDATE platos SET veces = veces + 1, ultimo = ? WHERE id = ?").run(fecha, p.id);
    return nutricion.dia(fecha);
  }

  // Trayectoria de comida: 30 días frente al objetivo, medias y platos más comidos.
  function trayectoria() {
    const hoy = fechaLocal(), desde = sumarDias(hoy, -29);
    const obj = nutricion.objetivos();
    const filas = nutricion.resumenDias(desde, hoy);
    const dias = Array.from({ length: 30 }, (_, i) => {
      const f = sumarDias(desde, i), d = filas.find((x) => x.fecha === f);
      return { fecha: f, kcal: d ? Math.round(d.kcal) : null, proteinas: d ? Math.round(d.proteinas) : null };
    });
    const conDatos = (n) => dias.slice(-n).filter((d) => d.kcal !== null);
    const media = (n, k) => { const r = conDatos(n); return r.length ? Math.round(r.reduce((a, d) => a + d[k], 0) / r.length) : null; };
    const dentro = conDatos(30).filter((d) => Math.abs(d.kcal - obj.kcal) <= obj.kcal * 0.1).length;
    const proteinaOk = conDatos(30).filter((d) => d.proteinas >= obj.proteinas * 0.9).length;
    const masComidos = db.prepare(`SELECT nombre, plato_id, COUNT(*) veces, ROUND(AVG(kcal)) kcal FROM registro_comida WHERE fecha >= ?
      GROUP BY COALESCE(plato_id, nombre) ORDER BY veces DESC LIMIT 6`).all(desde);
    return {
      objetivos: { kcal: obj.kcal, proteinas: obj.proteinas }, dias,
      medias: { semana: { kcal: media(7, "kcal"), proteinas: media(7, "proteinas"), dias: conDatos(7).length },
        mes: { kcal: media(30, "kcal"), proteinas: media(30, "proteinas"), dias: conDatos(30).length } },
      dentro, proteina_ok: proteinaOk, registrados: conDatos(30).length, mas_comidos: masComidos,
    };
  }

  const n = (m) => Number(m[1]);
  return [
    ["GET", /^\/api\/platos$/, (req, url) => ({ lista: listar(url.searchParams.get("comida")) })],
    ["GET", /^\/api\/platos\/(\d+)$/, (req, url, b, m) => uno(n(m))],
    ["POST", /^\/api\/platos$/, (req, url, b) => guardar(null, b)],
    ["PUT", /^\/api\/platos\/(\d+)$/, (req, url, b, m) => guardar(n(m), b)],
    ["DELETE", /^\/api\/platos\/(\d+)$/, (req, url, b, m) => { db.prepare("UPDATE platos SET activo = 0 WHERE id = ?").run(n(m)); return { ok: true }; }],
    ["POST", /^\/api\/platos\/desde-registro\/(\d+)$/, (req, url, b, m) => desdeRegistro(n(m), b)],
    ["POST", /^\/api\/platos\/(\d+)\/comer$/, (req, url, b, m) => comer(n(m), b)],
    ["GET", /^\/api\/comida\/trayectoria$/, () => trayectoria()],
    // Cómo se apuntan las comidas en Hoy: platos habituales a un toque o botón «Añadir».
    ["GET", /^\/api\/preferencias$/, () => leerAjuste(db, "preferencias", { hoy_comidas: "sugerencias" })],
    ["PUT", /^\/api\/preferencias$/, (req, url, b) => {
      const p = { ...leerAjuste(db, "preferencias", {}), hoy_comidas: b.hoy_comidas === "boton" ? "boton" : "sugerencias" };
      guardarAjuste(db, "preferencias", p); return p;
    }],
  ];
}
