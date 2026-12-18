// Rutas de la API. Todo JSON. Las validaciones son estrictas: la base solo recibe campos conocidos.
import { agruparRegistros, calcularRacha, mejorRacha, cumplido, fechaLocal, lunes, MOMENTOS, resumenDia, sumarDias, tocaEl } from "./hoy.mjs";
import { citaDelDia } from "./citas.mjs";
import { SECCIONES, seccionesActivas, guardarSecciones } from "./db.mjs";

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

export class ErrorUso extends Error { constructor(m, codigo = 400) { super(m); this.codigo = codigo; } }

export function leerCuerpo(req) {
  return new Promise((ok, mal) => {
    let datos = "";
    req.on("data", (c) => { datos += c; if (datos.length > 12e6) { mal(new ErrorUso("Petición demasiado grande", 413)); req.destroy(); } });
    req.on("end", () => { try { ok(datos ? JSON.parse(datos) : {}); } catch { mal(new ErrorUso("JSON no válido")); } });
    req.on("error", mal);
  });
}

export function texto(v, campo, max = 80, opcional = false) {
  if (v == null || v === "") { if (opcional) return null; throw new ErrorUso(`Falta ${campo}`); }
  const t = String(v).trim();
  if (!t && !opcional) throw new ErrorUso(`Falta ${campo}`);
  if (t.length > max) throw new ErrorUso(`${campo}: máximo ${max} caracteres`);
  return t || null;
}
export const numero = (v, campo, min = 0, max = 1e7) => {
  if (v == null || v === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new ErrorUso(`${campo} no es válido`);
  return n;
};
const hora = (v) => { if (!v) return null; if (!HORA.test(v)) throw new ErrorUso("Hora no válida (HH:MM)"); return v; };
const momento = (v) => { const m = v || "cualquiera"; if (!MOMENTOS.includes(m)) throw new ErrorUso("Momento no válido"); return m; };

function limpiarHabito(b) {
  const dias = Array.isArray(b.dias) && b.dias.length && b.dias.length < 7
    ? JSON.stringify([...new Set(b.dias.map(Number))].filter((d) => d >= 0 && d <= 6).sort()) : null;
  const tipo = b.tipo === "suplemento" ? "suplemento" : "habito";
  return {
    nombre: texto(b.nombre, "el nombre"),
    tipo,
    momento: momento(b.momento),
    rutina_id: b.rutina_id ? numero(b.rutina_id, "Rutina", 1) : null,
    dias,
    veces_semana: numero(b.veces_semana, "Veces por semana", 1, 7) || null,
    meta: numero(b.meta, "Objetivo", 0.01) || null,
    unidad: texto(b.unidad, "la unidad", 20, true),
    hora_aviso: hora(b.hora_aviso),
    dosis: tipo === "suplemento" ? texto(b.dosis, "la dosis", 40, true) : null,
    existencias: tipo === "suplemento" ? numero(b.existencias, "Existencias", 0, 10000) : null,
    aviso_existencias: tipo === "suplemento" ? (numero(b.aviso_existencias, "Aviso de existencias", 0, 1000) ?? 7) : 7,
    nota: texto(b.nota, "la nota", 200, true),
  };
}

function limpiarRutina(b) {
  return { nombre: texto(b.nombre, "el nombre"), momento: momento(b.momento), hora_aviso: hora(b.hora_aviso) };
}

export function crearApi(db, avisos, extras = []) {
  const q = {
    habitos: db.prepare("SELECT * FROM habitos WHERE activo = 1 ORDER BY momento, orden, id"),
    rutinas: db.prepare("SELECT * FROM rutinas WHERE activa = 1 ORDER BY orden, id"),
    habito: db.prepare("SELECT * FROM habitos WHERE id = ? AND activo = 1"),
    registrosDesde: db.prepare("SELECT habito_id, fecha, cantidad FROM registros WHERE fecha >= ?"),
    registro: db.prepare("SELECT cantidad FROM registros WHERE habito_id = ? AND fecha = ?"),
  };

  function dia(fecha) {
    const habitos = q.habitos.all();
    const regs = agruparRegistros(q.registrosDesde.all(sumarDias(fecha, -760)));
    const lista = habitos.filter((h) => tocaEl(h, fecha, regs)).map((h) => {
      const cantidad = regs.get(h.id)?.get(fecha) ?? null;
      return { ...h, dias: h.dias ? JSON.parse(h.dias) : null, cantidad, hecho: cumplido(h, cantidad) };
    });
    // Semana natural (lunes a domingo) de la fecha que se mira; los días futuros van vacíos.
    const semana = [];
    const hoy = fechaLocal();
    for (let i = 0, f = lunes(fecha); i < 7; i++, f = sumarDias(f, 1)) {
      semana.push(f > hoy ? { fecha: f, total: 0, hechos: 0, completo: false, futuro: true } : { fecha: f, ...resumenDia(habitos, regs, f) });
    }
    return {
      fecha,
      rutinas: q.rutinas.all(),
      habitos: lista,
      total: lista.length,
      hechos: lista.filter((h) => h.hecho).length,
      racha: calcularRacha(habitos, regs, fecha),
      mejorRacha: mejorRacha(habitos, regs, fecha),
      semana,
      cita: citaDelDia(fecha),
    };
  }

  async function marcar(b) {
    const fecha = b.fecha || fechaLocal();
    if (!FECHA.test(fecha)) throw new ErrorUso("Fecha no válida");
    if (fecha > fechaLocal()) throw new ErrorUso("No se pueden marcar días futuros");
    const h = q.habito.get(numero(b.habito_id, "Hábito", 1));
    if (!h) throw new ErrorUso("Ese hábito no existe", 404);
    const antes = q.registro.get(h.id, fecha)?.cantidad ?? null;
    const cantidad = numero(b.cantidad, "Cantidad", 0, 1e7);
    db.exec("BEGIN");
    try {
      if (!cantidad) db.prepare("DELETE FROM registros WHERE habito_id = ? AND fecha = ?").run(h.id, fecha);
      else db.prepare(`INSERT INTO registros (habito_id, fecha, cantidad) VALUES (?, ?, ?)
        ON CONFLICT(habito_id, fecha) DO UPDATE SET cantidad = excluded.cantidad, hecho_en = datetime('now','localtime')`).run(h.id, fecha, cantidad);
      // Suplementos: una toma menos al marcar, una más al desmarcar.
      if (h.tipo === "suplemento" && h.existencias != null) {
        const delta = (cumplido(h, cantidad || null) ? 1 : 0) - (cumplido(h, antes) ? 1 : 0);
        if (delta) db.prepare("UPDATE habitos SET existencias = MAX(existencias - ?, 0) WHERE id = ?").run(delta, h.id);
      }
      db.exec("COMMIT");
    } catch (e) { db.exec("ROLLBACK"); throw e; }
    const ahora = q.habito.get(h.id);
    avisos?.revisarExistencias(ahora).catch(() => {});
    return dia(fecha);
  }

  function guardarHabito(id, b) {
    const c = limpiarHabito(b);
    if (c.rutina_id && !db.prepare("SELECT 1 FROM rutinas WHERE id = ? AND activa = 1").get(c.rutina_id)) throw new ErrorUso("Esa rutina no existe");
    if (c.rutina_id) c.momento = db.prepare("SELECT momento FROM rutinas WHERE id = ?").get(c.rutina_id).momento;
    const campos = Object.keys(c);
    if (id) {
      if (!q.habito.get(id)) throw new ErrorUso("Ese hábito no existe", 404);
      db.prepare(`UPDATE habitos SET ${campos.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`).run(...Object.values(c), id);
      return id;
    }
    const orden = db.prepare("SELECT COALESCE(MAX(orden), -1) + 1 o FROM habitos WHERE momento = ?").get(c.momento).o;
    return Number(db.prepare(`INSERT INTO habitos (${campos.join(", ")}, orden, creado) VALUES (${campos.map(() => "?").join(", ")}, ?, ?)`)
      .run(...Object.values(c), orden, fechaLocal()).lastInsertRowid);
  }

  function guardarRutina(id, b) {
    const c = limpiarRutina(b);
    if (id) {
      if (!db.prepare("SELECT 1 FROM rutinas WHERE id = ? AND activa = 1").get(id)) throw new ErrorUso("Esa rutina no existe", 404);
      db.prepare("UPDATE rutinas SET nombre = ?, momento = ?, hora_aviso = ? WHERE id = ?").run(c.nombre, c.momento, c.hora_aviso, id);
      db.prepare("UPDATE habitos SET momento = ? WHERE rutina_id = ?").run(c.momento, id);
      return id;
    }
    const orden = db.prepare("SELECT COALESCE(MAX(orden), -1) + 1 o FROM rutinas").get().o;
    return Number(db.prepare("INSERT INTO rutinas (nombre, momento, hora_aviso, orden) VALUES (?, ?, ?, ?)").run(c.nombre, c.momento, c.hora_aviso, orden).lastInsertRowid);
  }

  function ordenar(b) {
    const tabla = b.tipo === "rutinas" ? "rutinas" : "habitos";
    if (!Array.isArray(b.ids) || b.ids.length > 500) throw new ErrorUso("Orden no válido");
    const st = db.prepare(`UPDATE ${tabla} SET orden = ? WHERE id = ?`);
    db.exec("BEGIN");
    b.ids.forEach((id, i) => st.run(i, Number(id)));
    db.exec("COMMIT");
  }

  const rutas = [
    ["GET", /^\/api\/hoy$/, (req, url) => {
      const f = url.searchParams.get("fecha") || fechaLocal();
      if (!FECHA.test(f)) throw new ErrorUso("Fecha no válida");
      return dia(f);
    }],
    ["POST", /^\/api\/marcar$/, (req, url, b) => marcar(b)],
    ["GET", /^\/api\/habitos$/, () => ({
      rutinas: q.rutinas.all(),
      habitos: q.habitos.all().map((h) => ({ ...h, dias: h.dias ? JSON.parse(h.dias) : null })),
    })],
    ["POST", /^\/api\/habitos$/, (req, url, b) => ({ id: guardarHabito(null, b) })],
    ["PUT", /^\/api\/habitos\/(\d+)$/, (req, url, b, m) => ({ id: guardarHabito(Number(m[1]), b) })],
    ["DELETE", /^\/api\/habitos\/(\d+)$/, (req, url, b, m) => {
      // Se archiva (activo = 0) para no perder el historial.
      db.prepare("UPDATE habitos SET activo = 0 WHERE id = ?").run(Number(m[1])); return { ok: true };
    }],
    ["POST", /^\/api\/rutinas$/, (req, url, b) => ({ id: guardarRutina(null, b) })],
    ["PUT", /^\/api\/rutinas\/(\d+)$/, (req, url, b, m) => ({ id: guardarRutina(Number(m[1]), b) })],
    ["DELETE", /^\/api\/rutinas\/(\d+)$/, (req, url, b, m) => {
      const id = Number(m[1]);
      db.exec("BEGIN");
      db.prepare("UPDATE rutinas SET activa = 0 WHERE id = ?").run(id);
      if (b?.conPasos) db.prepare("UPDATE habitos SET activo = 0 WHERE rutina_id = ?").run(id);
      else db.prepare("UPDATE habitos SET rutina_id = NULL WHERE rutina_id = ?").run(id);
      db.exec("COMMIT");
      return { ok: true };
    }],
    ["POST", /^\/api\/orden$/, (req, url, b) => { ordenar(b); return { ok: true }; }],
    ["GET", /^\/api\/push\/clave$/, () => ({ clave: avisos.clavePublica })],
    ["POST", /^\/api\/push\/suscribir$/, (req, url, b) => { avisos.suscribir(b); return { ok: true }; }],
    ["POST", /^\/api\/push\/quitar$/, (req, url, b) => { avisos.quitar(String(b.endpoint || "")); return { ok: true }; }],
    ["POST", /^\/api\/push\/prueba$/, async () => ({
      enviados: await avisos.enviar({ titulo: "Aurelia", cuerpo: "Los avisos funcionan en este dispositivo.", etiqueta: "prueba" }),
    })],
    ["POST", /^\/api\/avisos\/descanso$/, (req, url, b) => avisos.programarDescanso(b.segundos)],
    ["DELETE", /^\/api\/avisos\/descanso$/, () => avisos.cancelarDescanso()],
    ["GET", /^\/api\/avisos\/informe$/, () => avisos.informe()],
    ["PUT", /^\/api\/avisos\/informe$/, (req, url, b) => avisos.guardarInforme(b)],
    ["POST", /^\/api\/avisos\/informe\/probar$/, async () => { const a = avisos.textoInforme(); return { enviados: a ? await avisos.enviar(a) : 0 }; }],
    ["GET", /^\/api\/avisos\/peso$/, () => avisos.avisoPeso()],
    ["PUT", /^\/api\/avisos\/peso$/, (req, url, b) => avisos.guardarAvisoPeso(b)],
    ["GET", /^\/api\/avisos\/entreno$/, () => avisos.avisoEntreno()],
    ["PUT", /^\/api\/avisos\/entreno$/, (req, url, b) => avisos.guardarAvisoEntreno(b)],
    ["GET", /^\/api\/avisos\/resumen-noche$/, () => ({ ...avisos.resumenNoche(), ejemplo: avisos.textoResumen() })],
    ["PUT", /^\/api\/avisos\/resumen-noche$/, (req, url, b) => avisos.guardarResumenNoche(b)],
    ["POST", /^\/api\/avisos\/resumen-noche\/probar$/, async () => ({ enviados: await avisos.enviar(avisos.textoResumen()) })],
    ["GET", /^\/api\/secciones$/, () => ({ lista: SECCIONES, activas: seccionesActivas(db) })],
    ["PUT", /^\/api\/secciones$/, (req, url, b) => ({ lista: SECCIONES, activas: guardarSecciones(db, b) })],
    ["GET", /^\/api\/version$/, () => ({ nombre: "aurelia", version: 1 })],
  ];

  return async function (req, res) {
    const url = new URL(req.url, "http://x");
    const responder = (codigo, datos) => {
      res.writeHead(codigo, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
      res.end(JSON.stringify(datos));
    };
    try {
      for (const [metodo, patron, fn, crudo] of [...rutas, ...extras]) {
        const m = url.pathname.match(patron);
        if (m && req.method === metodo) {
          if (crudo) return await fn(req, res, m);
          const cuerpo = metodo === "GET" ? null : await leerCuerpo(req);
          return responder(200, await fn(req, url, cuerpo, m));
        }
      }
      responder(404, { error: "No existe esa ruta" });
    } catch (e) {
      if (e instanceof ErrorUso) return responder(e.codigo, { error: e.message });
      console.error(e);
      responder(500, { error: "Error interno. Mira el log del servicio." });
    }
  };
}
