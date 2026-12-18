// Conexiones: resumen para otras apps, volcado diario opcional a una ficha Markdown y exportar/importar datos.
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { ErrorUso } from "./api.mjs";
import { leerAjuste, guardarAjuste, seccionesActivas } from "./db.mjs";
import { fechaLocal, lunes, sumarDias } from "./hoy.mjs";

const ejecutar = promisify(execFile);
const LINEA_SESION = /^- (\d{4}-\d{2}-\d{2}) — (gym|casa)\b.*$/;

function seccion(texto, titulo) {
  const ini = texto.indexOf(`\n## ${titulo}\n`);
  if (ini < 0) return null;
  const desde = ini + titulo.length + 5;
  const sig = texto.indexOf("\n## ", desde);
  const hasta = sig < 0 ? texto.length : sig + 1;
  return { desde, hasta, cuerpo: texto.slice(desde, hasta) };
}
function reemplazar(texto, sec, cuerpo) { return texto.slice(0, sec.desde) + cuerpo + texto.slice(sec.hasta); }

// Aplica las sesiones y el peso de Aurelia a vida/entreno.md siguiendo las reglas de Brian (incluida la compactación mensual).
// sesiones: [{fecha, lugar}] ; pesosMes: {"2026-12": 84.2} ; devuelve { texto, compactado: [{mes, gym, casa}], cambios }
export function actualizarFichaEntreno(texto, sesiones, pesosMes, hoy = fechaLocal()) {
  let t = texto;
  const mes = hoy.slice(0, 7), semana = lunes(hoy);
  const sec = seccion(t, "Sesiones del mes");
  if (!sec) throw new Error("La ficha de Entreno no tiene «## Sesiones del mes»");
  const lineas = sec.cuerpo.split("\n");
  const existentes = new Map();
  const otras = []; // lo que no es una sesión (comentarios, notas) se conserva tal cual
  for (const l of lineas) {
    const m = l.match(LINEA_SESION);
    if (m) existentes.set(`${m[1]} ${m[2]}`, { fecha: m[1], tipo: m[2], linea: l.trimEnd() });
    else if (l.trim()) otras.push(l);
  }
  let cambios = 0;
  for (const s of sesiones) {
    if (s.fecha < semana && s.fecha.slice(0, 7) !== mes) continue; // lo antiguo ya se resumió o se resume abajo
    const k = `${s.fecha} ${s.lugar === "casa" ? "casa" : "gym"}`;
    if (!existentes.has(k)) { existentes.set(k, { fecha: s.fecha, tipo: s.lugar === "casa" ? "casa" : "gym" }); cambios++; }
  }
  // Compactación: lo que no es de este mes ni de la semana en curso pasa a «Resumen de meses».
  let quedan = [], viejas = [];
  for (const s of [...existentes.values()].sort((a, b) => a.fecha.localeCompare(b.fecha))) {
    (s.fecha.slice(0, 7) === mes || s.fecha >= semana ? quedan : viejas).push(s);
  }
  // Sin «Resumen de meses» no se compacta: nada se borra sin dejar su resumen.
  if (viejas.length && !seccion(t, "Resumen de meses")) { quedan = [...viejas, ...quedan]; viejas = []; }
  const compactado = [];
  if (viejas.length) {
    const porMes = new Map();
    for (const s of viejas) { const m = s.fecha.slice(0, 7); const x = porMes.get(m) || { mes: m, gym: 0, casa: 0 }; x[s.tipo]++; porMes.set(m, x); }
    const rs = seccion(t, "Resumen de meses");
    if (rs) {
      let cuerpo = rs.cuerpo;
      for (const x of porMes.values()) {
        const re = new RegExp(`^- ${x.mes}: (\\d+) gym, (\\d+) casa$`, "m");
        const m = cuerpo.match(re);
        if (m) cuerpo = cuerpo.replace(re, `- ${x.mes}: ${Number(m[1]) + x.gym} gym, ${Number(m[2]) + x.casa} casa`);
        else cuerpo = cuerpo.replace(/\n*$/, "") + `\n- ${x.mes}: ${x.gym} gym, ${x.casa} casa\n\n`;
        compactado.push(x);
      }
      // Hay que recalcular las secciones: se ha cambiado el texto antes de «Sesiones del mes» o después.
      t = reemplazar(t, rs, cuerpo);
    }
    cambios++;
  }
  const sec2 = seccion(t, "Sesiones del mes");
  t = reemplazar(t, sec2, [...otras, ...quedan.map((s) => s.linea || `- ${s.fecha} — ${s.tipo}`)].join("\n") + "\n\n");

  // Peso: una fila por mes con la última pesada de ese mes.
  const ps = seccion(t, "Peso");
  if (ps && Object.keys(pesosMes).length) {
    let cuerpo = ps.cuerpo;
    for (const [m, kg] of Object.entries(pesosMes).sort()) {
      const re = new RegExp(`^\\| ${m} \\| [^|]*\\|$`, "m");
      const fila = `| ${m} | ${String(kg).replace(".", ",")} |`;
      if (re.test(cuerpo)) { if (!cuerpo.match(re)[0].includes(fila)) { cuerpo = cuerpo.replace(re, fila); cambios++; } }
      else {
        const filas = cuerpo.split("\n");
        let ult = -1; filas.forEach((l, i) => { if (l.startsWith("|")) ult = i; });
        filas.splice(ult + 1, 0, fila);
        cuerpo = filas.join("\n"); cambios++;
      }
    }
    t = reemplazar(t, ps, cuerpo);
  }
  if (cambios) t = t.replace(/^actualizado: .*$/m, `actualizado: ${hoy}`);
  return { texto: t, compactado, cambios };
}

export function crearConexiones(db, { nutricion, progreso, sueno, dirBrian, dirDatos }) {
  const git = (...a) => ejecutar("git", ["-C", dirBrian, ...a], { timeout: 60000 });

  let sincronizando = null;
  function sincronizarBrian() {
    // Una sola a la vez: si ya hay una en marcha, se espera a esa.
    if (!sincronizando) sincronizando = sincronizarBrian_().finally(() => { sincronizando = null; });
    return sincronizando;
  }

  async function sincronizarBrian_() {
    if (!dirBrian || !fs.existsSync(path.join(dirBrian, "vida", "entreno.md"))) throw new ErrorUso("No encuentro Brian en esta máquina (AURELIA_BRIAN).", 503);
    // Nunca se esconden ni se mezclan cambios ajenos: si alguien está tocando la ficha o el estado, se deja para otro momento.
    const sucio = (await git("status", "--porcelain")).stdout.split("\n").filter(Boolean);
    if (sucio.some((l) => /(vida\/entreno\.md|estado\.md)$/.test(l))) throw new ErrorUso("Brian tiene cambios sin guardar en la ficha de Entreno o en estado.md. Lo intento más tarde.", 409);
    try { await git("pull", sucio.length ? "--ff-only" : "--rebase"); }
    catch { throw new ErrorUso("No he podido traer los últimos cambios de Brian. Lo intento más tarde.", 409); }
    const archivo = path.join(dirBrian, "vida", "entreno.md");
    const hoy = fechaLocal();
    const sesiones = db.prepare("SELECT DISTINCT date(inicio, '-4 hours') fecha, lugar FROM sesiones WHERE fin IS NOT NULL AND date(inicio, '-4 hours') >= ?").all(sumarDias(lunes(hoy), -40));
    const pesosMes = {};
    for (const p of db.prepare("SELECT fecha, kg FROM pesos WHERE fecha >= ? ORDER BY fecha").all(`${sumarDias(hoy, -62).slice(0, 7)}-01`)) pesosMes[p.fecha.slice(0, 7)] = p.kg;
    const antes = fs.readFileSync(archivo, "utf8");
    const r = actualizarFichaEntreno(antes, sesiones, pesosMes, hoy);
    if (r.texto === antes) { guardarAjuste(db, "brian_ultima", { fecha: new Date().toISOString(), cambios: 0 }); return { cambios: 0 }; }
    fs.writeFileSync(archivo, r.texto);
    const archivos = ["vida/entreno.md"];
    // Regla 6 de Brian: si cambia la ficha (no solo compactar), su fila de estado.md lleva la fecha de hoy.
    const estado = path.join(dirBrian, "estado.md");
    if (fs.existsSync(estado)) {
      const e = fs.readFileSync(estado, "utf8");
      const e2 = e.replace(/^(\| \[\[Entreno\]\] \|.*\| )\d{4}-\d{2}-\d{2}( \|)$/m, `$1${hoy}$2`);
      if (e2 !== e) { fs.writeFileSync(estado, e2); archivos.push("estado.md"); }
    }
    const msg = `entreno: sesiones y peso desde Aurelia${r.compactado.length ? ` (compactado ${r.compactado.map((x) => x.mes).join(", ")})` : ""}`;
    await git("-c", "user.name=Aurelia", "commit", "-q", "-m", msg, "--", ...archivos);
    try { await git("push", "-q"); } catch (e) { console.error("Brian: sin push ahora:", e.message.slice(0, 200)); }
    const res = { fecha: new Date().toISOString(), cambios: r.cambios, compactado: r.compactado };
    guardarAjuste(db, "brian_ultima", res);
    return res;
  }

  // Copia de seguridad de la base (VACUUM INTO): una por día, se guardan las 14 últimas.
  function copiaDiaria(hoy = fechaLocal()) {
    const dir = path.join(dirDatos, "copias");
    fs.mkdirSync(dir, { recursive: true });
    const archivo = path.join(dir, `aurelia-${hoy}.db`);
    if (!fs.existsSync(archivo)) db.exec(`VACUUM INTO '${archivo.replace(/'/g, "''")}'`);
    const viejas = fs.readdirSync(dir).filter((f) => /^aurelia-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort().slice(0, -14);
    for (const f of viejas) fs.rmSync(path.join(dir, f));
    return archivo;
  }

  // Una vez al día, a las 23:45.
  let reloj = null;
  function arrancar() {
    if (reloj) return;
    reloj = setInterval(() => {
      const d = new Date();
      if (d.getHours() !== 23 || d.getMinutes() !== 45) return;
      try { copiaDiaria(); } catch (e) { console.error("Copia:", e.message); }
      if (!dirBrian) return;
      const ult = leerAjuste(db, "brian_ultima", null);
      if (ult && ult.fecha.slice(0, 10) === new Date().toISOString().slice(0, 10) && Date.now() - Date.parse(ult.fecha) < 3600_000) return;
      sincronizarBrian().catch((e) => console.error("Brian:", e.message));
    }, 30_000);
    reloj.unref();
  }

  function resumen() {
    const hoy = fechaLocal();
    const juego = progreso.juego();
    const comida = nutricion.dia(hoy);
    const peso = progreso.datosPeso();
    const hab = progreso.analisis().mapa.find((d) => d.fecha === hoy);
    const semana = db.prepare("SELECT lugar, COUNT(DISTINCT date(inicio, '-4 hours')) n FROM sesiones WHERE fin IS NOT NULL AND date(inicio, '-4 hours') >= ? GROUP BY lugar").all(lunes(hoy));
    // Una sección apagada en Ajustes va como null: quien lee el resumen ya trata cada parte con «?.» y un valor por defecto.
    const on = seccionesActivas(db);
    return {
      fecha: hoy,
      secciones: on,
      habitos: on.rutinas ? { cumplimiento: hab?.pct ?? null } : null,
      sueno: on.sueno && sueno ? sueno.resumen(hoy) : null,
      comida: !on.comida ? null : { kcal: Math.round(comida.totales.kcal), objetivo_kcal: comida.objetivos.kcal, proteinas: Math.round(comida.totales.proteinas), objetivo_proteinas: comida.objetivos.proteinas, registros: comida.items.length },
      entreno: !on.entreno ? null : { gimnasio_semana: semana.find((x) => x.lugar === "gimnasio")?.n || 0, casa_semana: semana.find((x) => x.lugar === "casa")?.n || 0, objetivo: "2-3" },
      peso: { actual: peso.actual, tendencia: peso.tendencia, ideal: peso.ideal, cambio_semana: peso.cambio_semana, ultima: peso.ultima, toca_pesarse: peso.toca_pesarse },
      juego: { rango: juego.rango.nombre, nivel: juego.rango.indice + 1, siguiente: juego.rango.siguiente?.nombre ?? null,
        faltan_xp: juego.rango.siguiente ? juego.rango.siguiente.xp - juego.xp : null, xp: juego.xp, coronas: juego.coronas.filter((c) => c.hecho).length, coronas_nuevas: juego.coronas.filter((c) => c.nueva).map((c) => c.nombre) },
      brian: leerAjuste(db, "brian_ultima", null),
    };
  }

  // Exportar: todo menos la biblioteca pública de ejercicios.
  const TABLAS = ["rutinas", "habitos", "registros", "ajustes", "planes", "entrenos", "entreno_ejercicios", "sesiones", "series", "alimentos",
    "registro_comida", "comidas_guardadas", "platos", "pesos", "medidas", "metas", "sueno"];
  const existe = (t) => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(t);
  function exportar() {
    const datos = { app: "aurelia", version: 1, exportado: new Date().toISOString(), tablas: {} };
    for (const t of TABLAS.filter(existe)) datos.tablas[t] = db.prepare(`SELECT * FROM ${t}`).all();
    datos.tablas.ejercicios_propios = db.prepare("SELECT * FROM ejercicios WHERE propio = 1 OR favorito = 1").all();
    return datos;
  }
  function importar(b) {
    if (b?.app !== "aurelia" || !b.tablas) throw new ErrorUso("Ese archivo no es una copia de Aurelia");
    // Copia de seguridad automática antes de reemplazar.
    fs.mkdirSync(path.join(dirDatos, "copias"), { recursive: true });
    fs.writeFileSync(path.join(dirDatos, "copias", `antes-de-importar-${Date.now()}.json`), JSON.stringify(exportar()));
    const presentes = TABLAS.filter((t) => Array.isArray(b.tablas[t]) && existe(t));
    if (!["habitos", "registros"].every((t) => presentes.includes(t))) throw new ErrorUso("Ese archivo no es una copia completa de Aurelia");
    db.exec("PRAGMA foreign_keys = OFF; BEGIN");
    try {
      // Solo se reemplazan las tablas que trae el archivo; las demás se quedan como están.
      for (const t of [...presentes].reverse()) db.exec(`DELETE FROM ${t}`);
      for (const t of presentes) {
        const filas = b.tablas[t];
        const cols = new Set(db.prepare(`PRAGMA table_info(${t})`).all().map((c) => c.name));
        for (const f of filas) {
          const k = Object.keys(f).filter((c) => cols.has(c));
          if (k.length) db.prepare(`INSERT INTO ${t} (${k.join(", ")}) VALUES (${k.map(() => "?").join(", ")})`).run(...k.map((c) => f[c]));
        }
      }
      const cols = new Set(db.prepare("PRAGMA table_info(ejercicios)").all().map((c) => c.name));
      for (const f of b.tablas.ejercicios_propios || []) {
        const k = Object.keys(f).filter((c) => cols.has(c));
        db.prepare(`INSERT INTO ejercicios (${k.join(", ")}) VALUES (${k.map(() => "?").join(", ")}) ON CONFLICT(id) DO UPDATE SET favorito = excluded.favorito`).run(...k.map((c) => f[c]));
      }
      db.exec("COMMIT; PRAGMA foreign_keys = ON");
    } catch (e) { db.exec("ROLLBACK; PRAGMA foreign_keys = ON"); throw new ErrorUso(`No se pudo importar: ${e.message}`); }
    return { ok: true };
  }

  const rutas = [
    ["GET", /^\/api\/resumen$/, () => resumen()],
    ["POST", /^\/api\/brian\/sincronizar$/, () => sincronizarBrian()],
    ["GET", /^\/api\/brian$/, () => ({ disponible: !!dirBrian && fs.existsSync(path.join(dirBrian, "vida", "entreno.md")), ultima: leerAjuste(db, "brian_ultima", null) })],
    ["GET", /^\/api\/exportar$/, (req, res) => {
      res.writeHead(200, { "content-type": "application/json; charset=utf-8", "content-disposition": `attachment; filename="aurelia-${fechaLocal()}.json"` });
      res.end(JSON.stringify(exportar()));
    }, true],
    ["POST", /^\/api\/importar$/, (req, url, b) => importar(b)],
  ];
  return { rutas, arrancar, sincronizarBrian, resumen, copiaDiaria };
}
