// Progreso: peso y medidas, objetivos personales, análisis y gamificación romana (rangos, virtudes y coronas).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { ErrorUso, texto, numero } from "./api.mjs";
import { leerAjuste, guardarAjuste, ajustePeso, seccionesActivas } from "./db.mjs";
import { medias as mediasSueno } from "./sueno.mjs";
import { ajusteDominadas } from "./dominadas.mjs";
import { agruparRegistros, cumplido, fechaLocal, lunes, resumenDia, sumarDias, tocaEl } from "./hoy.mjs";
import { unoRM } from "./entreno.mjs";
import { ACTIVIDAD, edadDe } from "./nutricion.mjs";

const ESQUEMA = `
CREATE TABLE IF NOT EXISTS medidas (fecha TEXT NOT NULL, parte TEXT NOT NULL, cm REAL NOT NULL, PRIMARY KEY (fecha, parte));
CREATE TABLE IF NOT EXISTS fotos_progreso (id INTEGER PRIMARY KEY, fecha TEXT NOT NULL, pose TEXT NOT NULL, archivo TEXT NOT NULL, kg REAL);
CREATE TABLE IF NOT EXISTS metas (
  id INTEGER PRIMARY KEY, titulo TEXT NOT NULL, tipo TEXT NOT NULL, valor REAL, fecha_limite TEXT,
  creada TEXT NOT NULL DEFAULT (date('now','localtime')), cerrada TEXT
);
`;

// Zonas que se miden, de arriba abajo. «brazo» y «muslo» de antes pasan a bíceps y cuádriceps.
export const PARTES = ["cuello", "pecho", "biceps", "cintura", "cadera", "gluteo", "cuadriceps", "gemelo"];
export const RANGOS = [
  { nombre: "Tirón", xp: 0 }, { nombre: "Legionario", xp: 300 }, { nombre: "Decurión", xp: 1000 }, { nombre: "Centurión", xp: 2500 },
  { nombre: "Tribuno", xp: 5000 }, { nombre: "Legado", xp: 9000 }, { nombre: "Cónsul", xp: 15000 }, { nombre: "César", xp: 24000 },
  { nombre: "Emperador", xp: 36000 },
];
export const XP = { dominadas: 15, habito: 10, diaCompleto: 25, diaComida: 15, diaTemplado: 15, sesion: 50, record: 30, peso: 10, meta: 100, hito: 40 };

export function rangoDe(xp) {
  let i = 0;
  while (i + 1 < RANGOS.length && xp >= RANGOS[i + 1].xp) i++;
  const sig = RANGOS[i + 1] || null;
  return { ...RANGOS[i], indice: i, siguiente: sig, progreso: sig ? (xp - RANGOS[i].xp) / (sig.xp - RANGOS[i].xp) : 1 };
}
export const nivelVirtud = (xp) => Math.floor(Math.sqrt(xp / 40));

// Media móvil de 7 días sobre las pesadas (para la línea de tendencia).
export function tendencia(pesos) {
  return pesos.map((p, i) => {
    const desde = sumarDias(p.fecha, -6);
    const v = pesos.slice(0, i + 1).filter((x) => x.fecha >= desde);
    return { ...p, tendencia: Math.round((v.reduce((a, x) => a + x.kg, 0) / v.length) * 10) / 10 };
  });
}

export const POSES = ["frente", "perfil", "espalda"];

// ── Composición corporal ──
// Con lo que hay: IMC (OMS), grasa por el método de la Marina de EE. UU. si hay cintura y cuello (y cadera en mujeres);
// si no, una estimación por IMC y edad (Deurenberg). Más masa magra, FFMI, índices de cintura y gasto diario.
const r1c = (n) => (n == null || !Number.isFinite(n) ? null : Math.round(n * 10) / 10);
const tramo = (v, cortes) => cortes.find(([hasta]) => v < hasta)?.[1] ?? cortes.at(-1)[1];
export function composicion(perfil, peso, medidas = {}, hoy = fechaLocal()) {
  const h = Number(perfil.altura) || null, mujer = perfil.sexo === "mujer", edad = edadDe(perfil.nacimiento, hoy);
  const faltan = [!peso && "peso", !h && "altura", !edad && "fecha de nacimiento"].filter(Boolean);
  if (!peso || !h) return { faltan };
  const m = h / 100, imc = peso / m ** 2;
  const { cintura, cuello, cadera } = medidas;
  let grasa = null, metodo = null;
  if (cintura && cuello && (!mujer || cadera)) {
    const base = mujer ? cintura + cadera - cuello : cintura - cuello;
    if (base > 0) {
      grasa = mujer ? 495 / (1.29579 - 0.35004 * Math.log10(base) + 0.221 * Math.log10(h)) - 450
        : 495 / (1.0324 - 0.19077 * Math.log10(base) + 0.15456 * Math.log10(h)) - 450;
      metodo = "medidas";
    }
  }
  if (grasa == null && edad) { grasa = 1.2 * imc + 0.23 * edad - 10.8 * (mujer ? 0 : 1) - 5.4; metodo = "imc"; }
  if (grasa != null) grasa = Math.max(3, Math.min(60, grasa));
  const magra = grasa == null ? null : peso * (1 - grasa / 100);
  const basal = edad ? 10 * peso + 6.25 * h - 5 * edad + (mujer ? -161 : 5) : null;
  return {
    faltan,
    imc: r1c(imc),
    imc_categoria: tramo(imc, [[18.5, "bajo peso"], [25, "normal"], [30, "sobrepeso"], [35, "obesidad I"], [40, "obesidad II"], [Infinity, "obesidad III"]]),
    peso_sano: [r1c(18.5 * m ** 2), r1c(24.9 * m ** 2)],
    grasa: r1c(grasa), grasa_metodo: metodo,
    grasa_categoria: grasa == null ? null : tramo(grasa, mujer
      ? [[14, "esencial"], [21, "atlética"], [25, "en forma"], [32, "media"], [Infinity, "alta"]]
      : [[6, "esencial"], [14, "atlética"], [18, "en forma"], [25, "media"], [Infinity, "alta"]]),
    masa_grasa: r1c(magra == null ? null : peso - magra), masa_magra: r1c(magra),
    ffmi: r1c(magra == null ? null : magra / m ** 2 + 6.1 * (1.8 - m)),
    ffmi_categoria: magra == null ? null : tramo(magra / m ** 2 + 6.1 * (1.8 - m), mujer
      ? [[14, "baja"], [17, "normal"], [19, "trabajada"], [Infinity, "muy trabajada"]]
      : [[17, "baja"], [20, "normal"], [22, "trabajada"], [Infinity, "muy trabajada"]]),
    cintura_altura: cintura ? Math.round((cintura / h) * 100) / 100 : null,
    cintura_altura_categoria: cintura ? tramo(cintura / h, [[0.4, "baja"], [0.5, "saludable"], [0.6, "riesgo aumentado"], [Infinity, "riesgo alto"]]) : null,
    cintura_cadera: cintura && cadera ? Math.round((cintura / cadera) * 100) / 100 : null,
    cintura_cadera_riesgo: cintura && cadera ? cintura / cadera > (mujer ? 0.85 : 0.9) : null,
    basal: basal && Math.round(basal), gasto: basal && Math.round(basal * (ACTIVIDAD[perfil.actividad] || 1.55)),
    agua: Math.round(peso * 35 / 100) / 10,
  };
}

// ── Miliarios: metas intermedias en el camino al peso ideal ──
// Un hito cada «paso» kg entre el peso de partida y el ideal (el último, el ideal). Se da por alcanzado el primer día
// en que la tendencia lo cruza (no una pesada suelta) y se prevé con el ritmo de la previsión. Cada uno puede llevar
// una fecha propia para ir a tiempo o tarde.
export const PASOS_HITO = [1, 2, 3, 5];
export function pasoAuto(distancia) {
  return PASOS_HITO.find((p) => distancia / p <= 8) ?? 5;
}
export function hitosPeso({ pesos = [], inicial, ideal, actual, porDia = null, paso = null, fechas = {}, hoy }) {
  if (!inicial || !ideal || Math.abs(inicial - ideal) < 1) return null;
  const baja = ideal < inicial, dist = Math.abs(inicial - ideal);
  const p = PASOS_HITO.includes(paso) && dist / paso <= 12 ? paso : pasoAuto(dist); // más de 12 piedras no caben
  const marcas = [];
  for (let k = p; k < dist - 0.25; k += p) marcas.push(Math.round((baja ? inicial - k : inicial + k) * 10) / 10);
  marcas.push(ideal);
  const cruza = (v, kg) => (baja ? v <= kg : v >= kg);
  const lista = marcas.map((kg, i) => {
    const alcanzado = pesos.find((x) => cruza(x.tendencia ?? x.kg, kg))?.fecha ?? null;
    let prevista = null;
    if (!alcanzado && actual && porDia && Math.sign(porDia) === Math.sign(kg - actual)) prevista = sumarDias(hoy, Math.ceil((kg - actual) / porDia));
    const meta = /^\d{4}-\d{2}-\d{2}$/.test(fechas[String(kg)] || "") ? fechas[String(kg)] : null;
    const estado = alcanzado ? (meta && alcanzado > meta ? "tarde" : "hecho") : meta ? (meta < hoy ? "vencido" : prevista && prevista <= meta ? "a-tiempo" : prevista ? "justo" : "sin-ritmo") : "pendiente";
    return { n: i + 1, kg, alcanzado, prevista, meta, estado, final: i === marcas.length - 1 };
  });
  const siguiente = lista.find((h) => !h.alcanzado) ?? null;
  return { paso: p, auto: p !== paso, baja, lista, hechos: lista.filter((h) => h.alcanzado).length, siguiente: siguiente?.n ?? null };
}

export function crearProgreso(db, { nutricion, dirDatos = null }) {
  db.exec(ESQUEMA);
  db.exec("UPDATE OR IGNORE medidas SET parte = 'biceps' WHERE parte = 'brazo'; UPDATE OR IGNORE medidas SET parte = 'cuadriceps' WHERE parte = 'muslo'");

  // ── Fotos de progreso: se guardan en datos/progreso/AAAA-MM/, nunca salen de tu servidor ──
  const dirProgreso = dirDatos ? path.join(dirDatos, "progreso") : null;
  const listarFotos = () => ({ poses: POSES, fotos: db.prepare("SELECT * FROM fotos_progreso ORDER BY fecha DESC, id DESC").all() });
  function subirFoto(b) {
    if (!dirProgreso) throw new ErrorUso("No hay carpeta de datos para las fotos", 500);
    const pose = POSES.includes(b.pose) ? b.pose : null;
    if (!pose) throw new ErrorUso("Elige frente, perfil o espalda");
    const fecha = b.fecha || fechaLocal();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha > fechaLocal()) throw new ErrorUso("Fecha no válida");
    const img = String(b.imagen || "").replace(/^data:image\/\w+;base64,/, "");
    if (!img || img.length > 8_000_000) throw new ErrorUso("La foto no llega o es demasiado grande");
    const buf = Buffer.from(img, "base64");
    if (buf[0] !== 0xff || buf[1] !== 0xd8) throw new ErrorUso("La foto tiene que ser JPEG");
    const nombre = `${fecha.slice(0, 7)}/${crypto.randomUUID()}.jpg`;
    fs.mkdirSync(path.join(dirProgreso, fecha.slice(0, 7)), { recursive: true });
    fs.writeFileSync(path.join(dirProgreso, nombre), buf);
    const kg = db.prepare("SELECT kg FROM pesos WHERE fecha <= ? ORDER BY fecha DESC LIMIT 1").get(fecha)?.kg ?? null;
    db.prepare("INSERT INTO fotos_progreso (fecha, pose, archivo, kg) VALUES (?, ?, ?, ?)").run(fecha, pose, nombre, kg);
    return listarFotos();
  }
  function servirFoto(req, res, m) {
    const ruta = decodeURIComponent(m[1]);
    if (!dirProgreso || !/^[\w-]+\/[\w-]+\.jpg$/.test(ruta)) { res.writeHead(400).end(); return; }
    const archivo = path.join(dirProgreso, ruta);
    if (!fs.existsSync(archivo)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { "content-type": "image/jpeg", "cache-control": "private, max-age=31536000, immutable" });
    fs.createReadStream(archivo).pipe(res);
  }
  function borrarFoto(id) {
    const f = db.prepare("SELECT * FROM fotos_progreso WHERE id = ?").get(id);
    if (!f) throw new ErrorUso("Esa foto no existe", 404);
    db.prepare("DELETE FROM fotos_progreso WHERE id = ?").run(id);
    if (dirProgreso) fs.rmSync(path.join(dirProgreso, f.archivo), { force: true });
    return listarFotos();
  }

  // ── Informe semanal: los últimos 7 días en cifras y en una frase ──
  function informeSemanal(hasta = fechaLocal()) {
    const desde = sumarDias(hasta, -6);
    const dias = Array.from({ length: 7 }, (_, i) => sumarDias(desde, i));
    // Hábitos
    const habitos = db.prepare("SELECT * FROM habitos WHERE activo = 1").all();
    const regs = agruparRegistros(db.prepare("SELECT * FROM registros WHERE fecha >= ?").all(sumarDias(desde, -7)));
    let total = 0, hechos = 0, completos = 0;
    const porHabito = new Map();
    for (const f of dias) {
      const r = resumenDia(habitos, regs, f);
      total += r.total; hechos += r.hechos; if (r.completo) completos++;
      for (const h of habitos.filter((h) => !h.rutina_id && tocaEl(h, f, regs))) {
        const x = porHabito.get(h.id) || { nombre: h.nombre, toca: 0, hecho: 0 };
        x.toca++; if (cumplido(h, regs.get(h.id)?.get(f))) x.hecho++;
        porHabito.set(h.id, x);
      }
    }
    const flojos = [...porHabito.values()].filter((x) => x.toca >= 3 && x.hecho / x.toca < 0.6).sort((a, b) => a.hecho / a.toca - b.hecho / b.toca).slice(0, 2);
    // Peso (tendencia de 7 días, que no baila con el agua)
    const pesos = tendencia(db.prepare("SELECT * FROM pesos WHERE fecha <= ? ORDER BY fecha").all(hasta));
    const fin = pesos.at(-1), ini = [...pesos].reverse().find((p) => p.fecha < desde);
    const peso = fin && fin.fecha >= desde ? { actual: fin.tendencia, cambio: ini ? Math.round((fin.tendencia - ini.tendencia) * 10) / 10 : null } : null;
    // Entreno
    const ses = db.prepare(`SELECT id, inicio, fin FROM sesiones WHERE fin IS NOT NULL AND date(inicio, '-4 hours') BETWEEN ? AND ?`).all(desde, hasta);
    const vol = ses.length ? db.prepare(`SELECT COALESCE(SUM(peso * reps), 0) v FROM series WHERE hecha = 1 AND sesion_id IN (${ses.map(() => "?").join(",")})`).get(...ses.map((x) => x.id)).v : 0;
    const minutos = ses.reduce((a, x) => a + Math.max(0, (Date.parse(x.fin.replace(" ", "T")) - Date.parse(x.inicio.replace(" ", "T"))) / 60000), 0);
    const records = db.prepare(`SELECT e.nombre, MAX(x.peso) peso FROM series x JOIN sesiones s ON s.id = x.sesion_id JOIN ejercicios e ON e.id = x.ejercicio_id
      WHERE x.hecha = 1 AND s.fin IS NOT NULL AND date(s.inicio, '-4 hours') BETWEEN ? AND ? AND x.peso > 0 GROUP BY x.ejercicio_id
      HAVING MAX(x.peso) > COALESCE((SELECT MAX(y.peso) FROM series y JOIN sesiones t ON t.id = y.sesion_id WHERE y.ejercicio_id = x.ejercicio_id AND y.hecha = 1 AND date(t.inicio, '-4 hours') < ?), 0)
        AND EXISTS (SELECT 1 FROM series y JOIN sesiones t ON t.id = y.sesion_id WHERE y.ejercicio_id = x.ejercicio_id AND y.hecha = 1 AND date(t.inicio, '-4 hours') < ?)`).all(desde, hasta, desde, desde);
    // Comida
    const obj = nutricion.objetivos();
    const comida = nutricion.resumenDias(desde, hasta);
    const media = (k) => (comida.length ? Math.round(comida.reduce((a, d) => a + (d[k] || 0), 0) / comida.length) : null);
    const conProteina = comida.filter((d) => d.proteinas >= obj.proteinas * 0.9).length;

    const r = {
      desde, hasta,
      habitos: { porcentaje: total ? Math.round((hechos / total) * 100) : null, dias_completos: completos, flojos },
      peso,
      entreno: { sesiones: ses.length, minutos: Math.round(minutos), volumen: Math.round(vol), records },
      comida: { dias: comida.length, kcal: media("kcal"), proteinas: media("proteinas"), objetivo_kcal: obj.kcal, objetivo_proteinas: obj.proteinas, dias_proteina: conProteina },
    };
    // Sueño de la semana, si la sección existe y está encendida.
    const on = seccionesActivas(db);
    let noches = [];
    try { if (on.sueno) noches = db.prepare("SELECT * FROM sueno WHERE fecha BETWEEN ? AND ? ORDER BY fecha").all(desde, hasta); } catch { /* sin módulo de sueño */ }
    r.sueno = on.sueno ? mediasSueno(noches) : null;
    const fmt = (n, d = 0) => Number(n).toLocaleString("es-ES", { maximumFractionDigits: d });
    const horas = (m) => `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;
    const lineas = [];
    if (r.habitos.porcentaje != null && on.rutinas) lineas.push(`Hábitos: ${r.habitos.porcentaje} %, ${completos} ${completos === 1 ? "día completo" : "días completos"}.`);
    if (peso) lineas.push(`Peso: ${fmt(peso.actual, 1)} kg${peso.cambio != null ? ` (${peso.cambio > 0 ? "+" : ""}${fmt(peso.cambio, 1)} en la semana)` : ""}.`);
    if (r.sueno) lineas.push(`Sueño: ${horas(r.sueno.minutos)} de media en ${r.sueno.noches} ${r.sueno.noches === 1 ? "noche" : "noches"}${r.sueno.calidad ? `, calidad ${fmt(r.sueno.calidad, 1)} de 5` : ""}.`);
    if (on.entreno) lineas.push(ses.length ? `Entreno: ${ses.length} ${ses.length === 1 ? "sesión" : "sesiones"}, ${fmt(minutos)} min${records.length ? `, ${records.length} ${records.length === 1 ? "récord" : "récords"}` : ""}.` : "Entreno: ninguna sesión.");
    if (on.comida) lineas.push(comida.length ? `Comida: ${comida.length} de 7 días apuntados, ${fmt(r.comida.kcal)} kcal y ${fmt(r.comida.proteinas)} g de proteína de media.` : "Comida: sin apuntar.");
    if (flojos.length && on.rutinas) lineas.push(`A reforzar: ${flojos.map((x) => x.nombre).join(" y ")}.`);
    r.texto = lineas.join("\n");
    return r;
  }

  // ── Peso y medidas ──
  function datosPeso() {
    const pesos = tendencia(db.prepare("SELECT * FROM pesos ORDER BY fecha").all());
    const perfil = nutricion.perfil();
    const actual = pesos.at(-1)?.kg ?? perfil.peso_inicial ?? null;
    const inicial = perfil.peso_inicial ?? pesos[0]?.kg ?? null;
    const ideal = perfil.peso_ideal;
    // Cambio semanal: contra la pesada de hace 7-10 días; si no la hay, no se inventa.
    const hace7 = pesos.filter((p) => p.fecha <= sumarDias(fechaLocal(), -7) && p.fecha >= sumarDias(fechaLocal(), -10)).at(-1);
    const medidas = db.prepare("SELECT * FROM medidas ORDER BY fecha").all();
    const ultima = pesos.at(-1)?.fecha ?? null;
    const prev = prevision(pesos, actual, ideal, perfil.ritmo);
    return {
      pesos, actual, inicial, ideal, ultima,
      // Pesarse cada N días (30 por defecto): desde que toca, sigue tocando cada día hasta que te pesas.
      toca_pesarse: !ultima || ultima <= sumarDias(fechaLocal(), -ajustePeso(db).cada),
      tendencia: pesos.at(-1)?.tendencia ?? actual,
      imc: actual && perfil.altura ? Math.round((actual / (perfil.altura / 100) ** 2) * 10) / 10 : null,
      cambio_semana: hace7 && actual ? Math.round((actual - hace7.kg) * 10) / 10 : null,
      avance: inicial && ideal && actual && inicial !== ideal ? Math.max(0, Math.min(1, (inicial - actual) / (inicial - ideal))) : null,
      medidas, partes: PARTES, cuerpo: { altura: perfil.altura, sexo: perfil.sexo },
      composicion: composicion(perfil, actual, Object.fromEntries(medidas.map((x) => [x.parte, x.cm]))),
      prevision: prev,
      hitos: hitosPeso({ pesos, inicial, ideal, actual, porDia: prev?.por_dia, ...leerAjuste(db, "hitos", {}), hoy: fechaLocal() }),
    };
  }
  function guardarHitos(b) {
    const actual = leerAjuste(db, "hitos", {});
    const paso = PASOS_HITO.includes(Number(b.paso)) ? Number(b.paso) : null;
    const fechas = { ...(actual.fechas || {}) };
    if (b.kg != null) {
      const k = String(numero(b.kg, "Peso", 30, 300));
      if (b.fecha && /^\d{4}-\d{2}-\d{2}$/.test(b.fecha)) fechas[k] = b.fecha; else delete fechas[k];
    }
    guardarAjuste(db, "hitos", { paso: "paso" in b ? paso : actual.paso ?? null, fechas });
    return datosPeso();
  }

  // ¿Cuándo llegas a tu objetivo? Con 10+ días de pesadas, por tu ritmo real (recta sobre la tendencia de las
  // últimas 4 semanas); sin ellas, por el ritmo del plan. Si el ritmo real no acerca al objetivo, no hay fecha.
  function prevision(pesos, actual, ideal, ritmoPlan) {
    if (!ideal || !actual || Math.abs(actual - ideal) < 0.2) return null;
    const desde = sumarDias(fechaLocal(), -28);
    const tramo = pesos.filter((p) => p.fecha >= desde);
    const dia = (f) => Date.parse(`${f}T12:00:00Z`) / 86400000;
    let porDia = null, basado = "plan";
    if (tramo.length >= 4 && dia(tramo.at(-1).fecha) - dia(tramo[0].fecha) >= 10) {
      const xs = tramo.map((p) => dia(p.fecha)), ys = tramo.map((p) => p.tendencia ?? p.kg);
      const mx = xs.reduce((a, x) => a + x, 0) / xs.length, my = ys.reduce((a, y) => a + y, 0) / ys.length;
      const num = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0), den = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
      porDia = den ? num / den : 0;
      basado = "datos";
    } else if (ritmoPlan) porDia = (ideal < actual ? -ritmoPlan : ritmoPlan) / 7;
    const ritmo_semana = porDia == null ? null : Math.round(porDia * 7 * 100) / 100;
    const faltan = Math.round((ideal - actual) * 10) / 10;
    if (!porDia || Math.sign(porDia) !== Math.sign(faltan)) return { basado, ritmo_semana, faltan, fecha: null, semanas: null, por_dia: porDia };
    const dias = Math.ceil(faltan / porDia);
    return { basado, ritmo_semana, faltan, fecha: sumarDias(fechaLocal(), dias), semanas: Math.round(dias / 7), por_dia: porDia };
  }

  function guardarPeso(b) {
    const fecha = b.fecha || fechaLocal();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha > fechaLocal()) throw new ErrorUso("Fecha no válida");
    const kg = numero(b.kg, "Peso", 30, 300);
    if (!kg) throw new ErrorUso("Pon tu peso en kg");
    db.prepare("INSERT INTO pesos (fecha, kg, grasa, nota) VALUES (?, ?, ?, ?) ON CONFLICT(fecha) DO UPDATE SET kg = excluded.kg, grasa = excluded.grasa, nota = excluded.nota")
      .run(fecha, kg, numero(b.grasa, "Grasa corporal", 2, 70), texto(b.nota, "la nota", 120, true));
    return datosPeso();
  }

  function guardarMedidas(b) {
    const fecha = b.fecha || fechaLocal();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw new ErrorUso("Fecha no válida");
    const st = db.prepare("INSERT INTO medidas (fecha, parte, cm) VALUES (?, ?, ?) ON CONFLICT(fecha, parte) DO UPDATE SET cm = excluded.cm");
    let n = 0;
    for (const p of PARTES) { const cm = numero(b[p], p, 10, 250); if (cm) { st.run(fecha, p, cm); n++; } }
    if (!n) throw new ErrorUso("Pon al menos una medida");
    return datosPeso();
  }

  // ── Datos de base para análisis y juego ──
  function base(hasta = fechaLocal()) {
    const habitos = db.prepare("SELECT * FROM habitos").all();
    const registros = db.prepare("SELECT habito_id, fecha, cantidad FROM registros").all();
    const regs = agruparRegistros(registros);
    const inicio = [habitos.map((h) => h.creado).sort()[0], db.prepare("SELECT MIN(fecha) f FROM registro_comida").get()?.f,
      db.prepare("SELECT MIN(date(inicio, '-4 hours')) f FROM sesiones").get()?.f, db.prepare("SELECT MIN(fecha) f FROM pesos").get()?.f]
      .filter(Boolean).sort()[0] || hasta;
    const dias = [];
    for (let f = inicio; f <= hasta; f = sumarDias(f, 1)) dias.push({ fecha: f, ...resumenDia(habitos, regs, f) });
    const comida = nutricion.resumenDias(inicio, hasta);
    const sesiones = db.prepare("SELECT id, date(inicio, '-4 hours') fecha, lugar, nombre FROM sesiones WHERE fin IS NOT NULL ORDER BY inicio").all();
    const pesos = db.prepare("SELECT fecha, kg FROM pesos ORDER BY fecha").all();
    return { habitos, regs, registros, dias, comida, sesiones, pesos, inicio };
  }

  function recordsPorSesion() {
    const series = db.prepare(`SELECT x.sesion_id, x.ejercicio_id, x.peso, x.reps FROM series x JOIN sesiones s ON s.id = x.sesion_id
      WHERE x.hecha = 1 AND s.fin IS NOT NULL ORDER BY s.inicio`).all();
    const mejor = new Map(); const porSesion = new Map();
    for (const x of series) {
      const v = unoRM(x.peso, x.reps);
      const antes = mejor.get(x.ejercicio_id);
      if (antes != null && v > antes) porSesion.set(x.sesion_id, (porSesion.get(x.sesion_id) || new Set()).add(x.ejercicio_id));
      if (antes == null || v > antes) mejor.set(x.ejercicio_id, v);
    }
    return [...porSesion.values()].reduce((a, s) => a + s.size, 0);
  }

  function juego() {
    const b = base();
    const obj = nutricion.objetivos();
    const hechos = b.registros.filter((r) => { const h = b.habitos.find((x) => x.id === r.habito_id); return h && cumplido(h, r.cantidad); }).length;
    const completos = b.dias.filter((d) => d.completo).length;
    const diasComida = b.comida.filter((d) => d.n >= 3).length;
    const templados = b.comida.filter((d) => d.n >= 3 && obj.kcal && Math.abs(d.kcal - obj.kcal) <= obj.kcal * 0.1).length;
    const records = recordsPorSesion();
    const metas = db.prepare("SELECT COUNT(*) n FROM metas WHERE cerrada IS NOT NULL").get().n;
    const hitosHechos = datosPeso().hitos?.hechos ?? 0;
    const diasDominadas = db.prepare("SELECT COUNT(*) n FROM (SELECT SUM(reps) t FROM dominadas GROUP BY fecha HAVING t >= ?)").get(ajusteDominadas(db).meta).n;

    // Rachas: la mejor de días completos.
    let mejorRacha = 0, r = 0;
    for (const d of b.dias) { if (d.total === 0) continue; if (d.completo) { r++; mejorRacha = Math.max(mejorRacha, r); } else r = 0; }

    const virtudes = [
      { id: "disciplina", nombre: "Disciplina", que: "Tus hábitos y rutinas", xp: hechos * XP.habito + completos * XP.diaCompleto },
      { id: "fortaleza", nombre: "Fortaleza", que: "Tus entrenos, récords y dominadas", xp: b.sesiones.length * XP.sesion + records * XP.record + diasDominadas * XP.dominadas },
      { id: "templanza", nombre: "Templanza", que: "Lo que comes", xp: diasComida * XP.diaComida + templados * XP.diaTemplado },
      { id: "sabiduria", nombre: "Sabiduría", que: "Constancia, peso, miliarios y metas", xp: b.pesos.length * XP.peso + metas * XP.meta + hitosHechos * XP.hito + mejorRacha * 5 },
    ].map((v) => ({ ...v, nivel: nivelVirtud(v.xp) }));
    const xp = virtudes.reduce((a, v) => a + v.xp, 0);

    // Semanas de gimnasio cumplidas (2+ días).
    const semanasGym = new Map();
    for (const s of b.sesiones.filter((s) => s.lugar === "gimnasio")) {
      const l = lunes(s.fecha);
      semanasGym.set(l, (semanasGym.get(l) || new Set()).add(s.fecha));
    }
    const semanasCumplidas = [...semanasGym.values()].filter((d) => d.size >= 2).length;
    const perfil = nutricion.perfil();
    const pesoActual = b.pesos.at(-1)?.kg;
    const perdido = perfil.peso_inicial && pesoActual ? perfil.peso_inicial - pesoActual : 0;
    const mesesConFoto = db.prepare("SELECT COUNT(DISTINCT substr(fecha, 1, 7)) n FROM fotos_progreso").get().n;
    // Días seguidos (hasta la última pesada) sin pasar de 1,5 kg por encima del peso ideal, desde que se alcanzó.
    let diasEnIdeal = 0;
    if (perfil.peso_ideal && b.pesos.length) {
      let desde = null;
      for (const p of b.pesos) {
        if (p.kg > perfil.peso_ideal + 1.5) desde = null;
        else if (!desde && p.kg <= perfil.peso_ideal) desde = p.fecha;
      }
      if (desde) diasEnIdeal = Math.round((Date.parse(b.pesos.at(-1).fecha) - Date.parse(desde)) / 86_400_000);
    }
    // Sueño: noches apuntadas y la mejor racha de noches seguidas durmiendo tu objetivo (si existe el módulo).
    let noches = [];
    try { noches = db.prepare("SELECT fecha, minutos FROM sueno ORDER BY fecha").all(); } catch { /* sin módulo de sueño */ }
    const objetivoSueno = { objetivo: 480, ...leerAjuste(db, "sueno", {}) }.objetivo;
    let rachaSueno = 0, rs = 0, previa = null;
    for (const n of noches) {
      const seguida = previa && sumarDias(previa, 1) === n.fecha;
      rs = n.minutos >= objetivoSueno ? (seguida ? rs + 1 : 1) : 0;
      rachaSueno = Math.max(rachaSueno, rs); previa = n.fecha;
    }
    // Medidas: zonas medidas alguna vez, fechas distintas y centímetros de cintura perdidos desde la primera.
    const zonasMedidas = db.prepare("SELECT COUNT(DISTINCT parte) n FROM medidas").get().n;
    const mesesMedidas = db.prepare("SELECT COUNT(DISTINCT substr(fecha, 1, 7)) n FROM medidas").get().n;
    const cinturas = db.prepare("SELECT cm FROM medidas WHERE parte = 'cintura' ORDER BY fecha").all();
    const cinturaMenos = cinturas.length >= 2 ? cinturas[0].cm - cinturas.at(-1).cm : 0;
    const vitruvio = perfil.sexo === "mujer" ? "Mujer de Vitruvio" : "Hombre de Vitruvio";

    // Varias coronas de la misma cuenta con metas crecientes.
    const escalera = (base, valor, peldanos) => peldanos.map(([n, nombre, que]) => ({
      id: `${base}-${n}`, nombre, que, hecho: valor >= n, progreso: Math.max(0, Math.min(1, valor / n)),
    }));

    const coronas = [
      { id: "primer-paso", nombre: "Primer paso", que: "Marca tu primer hábito", hecho: hechos >= 1 },
      { id: "dia-perfecto", nombre: "Día perfecto", que: "Completa todo lo de un día", hecho: completos >= 1 },
      { id: "racha-7", nombre: "Corona de siete días", que: "7 días seguidos completos", hecho: mejorRacha >= 7, progreso: Math.min(1, mejorRacha / 7) },
      { id: "racha-30", nombre: "Mes estoico", que: "30 días seguidos completos", hecho: mejorRacha >= 30, progreso: Math.min(1, mejorRacha / 30) },
      { id: "racha-100", nombre: "Centuria", que: "100 días seguidos completos", hecho: mejorRacha >= 100, progreso: Math.min(1, mejorRacha / 100) },
      { id: "primera-sesion", nombre: "Bautismo de hierro", que: "Termina tu primera sesión", hecho: b.sesiones.length >= 1 },
      { id: "sesiones-50", nombre: "Veterano", que: "50 sesiones de entreno", hecho: b.sesiones.length >= 50, progreso: Math.min(1, b.sesiones.length / 50) },
      { id: "record", nombre: "Laurel de bronce", que: "Bate un récord personal", hecho: records >= 1 },
      { id: "records-25", nombre: "Laurel de oro", que: "25 récords personales", hecho: records >= 25, progreso: Math.min(1, records / 25) },
      { id: "semana-gym", nombre: "Semana de legión", que: "2 días de gimnasio en una semana", hecho: semanasCumplidas >= 1 },
      { id: "semanas-gym-12", nombre: "Campaña de invierno", que: "12 semanas cumpliendo el gimnasio", hecho: semanasCumplidas >= 12, progreso: Math.min(1, semanasCumplidas / 12) },
      { id: "comida-7", nombre: "Diario del cónsul", que: "Registra la comida 7 días", hecho: diasComida >= 7, progreso: Math.min(1, diasComida / 7) },
      { id: "templanza-14", nombre: "Templanza", que: "14 días cerca de tus calorías", hecho: templados >= 14, progreso: Math.min(1, templados / 14) },
      { id: "kilo-1", nombre: "Primer kilo", que: "Baja 1 kg desde tu peso inicial", hecho: perdido >= 1, progreso: Math.max(0, Math.min(1, perdido)) },
      { id: "kilo-5", nombre: "Cinco kilos", que: "Baja 5 kg desde tu peso inicial", hecho: perdido >= 5, progreso: Math.max(0, Math.min(1, perdido / 5)) },
      { id: "miliario", nombre: "Miliario", que: "Alcanza tu primer hito de peso", hecho: hitosHechos >= 1 },
      { id: "peso-ideal", nombre: "Triunfo", que: "Llega a tu peso ideal", hecho: !!(perfil.peso_ideal && pesoActual && pesoActual <= perfil.peso_ideal) },
      // Largo plazo: meses y años de constancia.
      ...escalera("racha", mejorRacha, [[365, "Año de Marco Aurelio", "365 días seguidos completos"]]),
      ...escalera("completos", completos, [[100, "Cien jornadas", "100 días completos (no hace falta seguidos)"], [365, "Un año de virtud", "365 días completos"], [1000, "Mil jornadas", "1.000 días completos"]]),
      ...escalera("habitos", hechos, [[1000, "Mil victorias", "1.000 hábitos cumplidos"], [5000, "Cinco mil victorias", "5.000 hábitos cumplidos"]]),
      ...escalera("sesiones", b.sesiones.length, [[100, "Pretoriano", "100 sesiones de entreno"], [250, "Gladiador", "250 sesiones de entreno"], [500, "Leyenda de la arena", "500 sesiones de entreno"]]),
      ...escalera("records", records, [[100, "Corona cívica", "100 récords personales"]]),
      ...escalera("semanas-gym", semanasCumplidas, [[26, "Medio año en campaña", "26 semanas cumpliendo el gimnasio"], [52, "Un año de legión", "52 semanas cumpliendo el gimnasio"], [104, "Veterano de dos campañas", "104 semanas cumpliendo el gimnasio"]]),
      ...escalera("comida", diasComida, [[30, "Escriba", "Registra la comida 30 días"], [100, "Anales", "Registra la comida 100 días"], [365, "Crónica de un año", "Registra la comida 365 días"]]),
      ...escalera("templanza", templados, [[60, "Templanza de hierro", "60 días cerca de tus calorías"], [180, "Señor de la mesa", "180 días cerca de tus calorías"]]),
      ...escalera("kilos", perdido, [[10, "Diez kilos", "Baja 10 kg desde tu peso inicial"]]),
      ...escalera("pesadas", b.pesos.length, [[100, "Balanza fiel", "100 pesadas"]]),
      { id: "primer-retrato", nombre: "Primer retrato", que: "Haz tu primera foto de progreso", hecho: mesesConFoto >= 1 },
      ...escalera("fotos-meses", mesesConFoto, [[12, "Retrato de un año", "Fotos de progreso en 12 meses distintos"]]),
      { id: "pax-romana", nombre: "Pax romana", que: "Mantén tu peso ideal 90 días", hecho: diasEnIdeal >= 90, progreso: Math.min(1, diasEnIdeal / 90) },
      // Dominadas: la corona mural era para el primero en escalar la muralla.
      ...escalera("dominadas", diasDominadas, [[7, "Escala", "7 días cumpliendo tus dominadas"], [100, "Corona mural", "100 días cumpliendo tus dominadas"]]).map((c) => ({ ...c, sec: "entreno" })),
      // Medidas y metas.
      { id: "vitruvio", nombre: vitruvio, que: "Mide las 8 zonas de tu cuerpo", hecho: zonasMedidas >= PARTES.length, progreso: Math.min(1, zonasMedidas / PARTES.length) },
      { id: "cingulo", nombre: "Cíngulo", que: "Baja 5 cm de cintura desde tu primera medida", hecho: cinturaMenos >= 5, progreso: Math.max(0, Math.min(1, cinturaMenos / 5)) },
      ...escalera("medidas-meses", mesesMedidas, [[12, "Escultor", "Mide tu cuerpo en 12 meses distintos"]]),
      { id: "votum", nombre: "Votum", que: "Cumple tu primera meta", hecho: metas >= 1 },
      ...escalera("metas", metas, [[10, "Diez votos", "Cumple 10 metas"]]),
      // Sueño.
      { id: "primera-vigilia", nombre: "Primera vigilia", que: "Apunta tu primera noche", hecho: noches.length >= 1, sec: "sueno" },
      ...escalera("noches", noches.length, [[30, "Guardia nocturna", "Apunta 30 noches"], [365, "Año de Somnus", "Apunta 365 noches"]]).map((c) => ({ ...c, sec: "sueno" })),
      ...escalera("racha-sueno", rachaSueno, [[7, "Sueño de Morfeo", "7 noches seguidas durmiendo tu objetivo"], [30, "Paz de Hipnos", "30 noches seguidas durmiendo tu objetivo"]]).map((c) => ({ ...c, sec: "sueno" })),
    ];
    // Cada corona pertenece a una sección; las de una sección apagada no se muestran ni cuentan.
    const SEC = [["rutinas", /^(primer-paso|dia-perfecto|racha-|completos-|habitos-)/], ["entreno", /^(primera-sesion|sesiones|record|semana-gym|semanas-gym)/], ["comida", /^(comida|templanza)/]];
    const on = seccionesActivas(db);
    for (const c of coronas) c.sec ??= SEC.find(([, re]) => re.test(c.id))?.[0] ?? null;
    const visibles = coronas.filter((c) => !c.sec || on[c.sec] !== false);
    // La doble corona: todas las demás (las de las secciones encendidas).
    const demas = visibles.filter((c) => c.hecho || leerAjuste(db, "coronas_vistas", {})[c.id]).length;
    visibles.push({ id: "doble-corona", nombre: "Doble corona", que: "Consigue todas las demás coronas", doble: true, hecho: demas === visibles.length, progreso: demas / visibles.length });
    // Fecha en que se vio cada corona por primera vez (para avisar de las nuevas).
    const vistas = leerAjuste(db, "coronas_vistas", {});
    const hoy = fechaLocal();
    let cambio = false;
    for (const c of visibles) if (c.hecho && !vistas[c.id]) { vistas[c.id] = hoy; cambio = true; }
    if (cambio) guardarAjuste(db, "coronas_vistas", vistas);
    return {
      xp, rango: rangoDe(xp), rangos: RANGOS, virtudes,
      // Una corona ganada no se pierde (p. ej. si el peso vuelve a subir).
      coronas: visibles.map(({ sec, ...c }) => ({ ...c, hecho: c.hecho || !!vistas[c.id], desde: vistas[c.id] || null, nueva: vistas[c.id] === hoy })),
      mejor_racha: mejorRacha,
    };
  }

  function analisis() {
    const hoy = fechaLocal();
    const b = base(hoy);
    // Mapa de calor: el año natural en curso, del 1 de enero al 31 de diciembre (lo que falta va como futuro).
    const anio = hoy.slice(0, 4);
    const mapa = [];
    for (let f = `${anio}-01-01`; f <= `${anio}-12-31`; f = sumarDias(f, 1)) {
      const d = b.dias.find((x) => x.fecha === f);
      mapa.push({ fecha: f, futuro: f > hoy, pct: d && d.total ? d.hechos / d.total : null });
    }
    // Comida: medias de los días registrados.
    const obj = nutricion.objetivos();
    const media = (dias) => {
      const r = dias.filter((d) => d.n > 0);
      if (!r.length) return null;
      const m = (k) => Math.round(r.reduce((a, d) => a + d[k], 0) / r.length);
      return { dias: r.length, kcal: m("kcal"), proteinas: m("proteinas"), hidratos: m("hidratos"), grasas: m("grasas"), fibra: m("fibra") };
    };
    const comida14 = b.comida.filter((d) => d.fecha > sumarDias(hoy, -14));
    // Entreno: sesiones por semana (8 semanas) y series por músculo (30 días).
    const semanas = [];
    for (let i = 7; i >= 0; i--) {
      const l = sumarDias(lunes(hoy), -7 * i), fin = sumarDias(l, 6);
      const ss = b.sesiones.filter((s) => s.fecha >= l && s.fecha <= fin);
      semanas.push({ lunes: l, gimnasio: new Set(ss.filter((s) => s.lugar === "gimnasio").map((s) => s.fecha)).size, casa: new Set(ss.filter((s) => s.lugar === "casa").map((s) => s.fecha)).size });
    }
    const musculos = db.prepare(`SELECT e.primarios, COUNT(*) n FROM series x JOIN sesiones s ON s.id = x.sesion_id JOIN ejercicios e ON e.id = x.ejercicio_id
      WHERE x.hecha = 1 AND s.fin IS NOT NULL AND date(s.inicio, '-4 hours') > ? GROUP BY x.ejercicio_id`).all(sumarDias(hoy, -30));
    const porMusculo = new Map();
    for (const m of musculos) for (const p of JSON.parse(m.primarios)) porMusculo.set(p, (porMusculo.get(p) || 0) + m.n);
    // Cumplimiento por hábito (30 días).
    const regs = b.regs;
    const habitos = b.habitos.filter((h) => h.activo).map((h) => {
      let toca = 0, hecho = 0;
      for (let i = 0; i < 30; i++) { const f = sumarDias(hoy, -i); if (tocaEl(h, f, regs)) { toca++; if (cumplido(h, regs.get(h.id)?.get(f))) hecho++; } }
      return { id: h.id, nombre: h.nombre, tipo: h.tipo, toca, hecho, pct: toca ? hecho / toca : null };
    }).filter((h) => h.toca > 0).sort((x, y) => x.pct - y.pct);
    return {
      mapa, habitos,
      comida: { objetivos: obj, semana: media(b.comida.filter((d) => d.fecha > sumarDias(hoy, -7))), mes: media(b.comida.filter((d) => d.fecha > sumarDias(hoy, -30))), dias: comida14 },
      entreno: { semanas, musculos: [...porMusculo].map(([musculo, series]) => ({ musculo, series })).sort((a, b2) => b2.series - a.series) },
    };
  }

  // ── Metas ──
  const TIPOS = ["peso", "gym_semana", "proteina", "habitos", "libre"];
  function progresoMeta(m) {
    const hoy = fechaLocal();
    if (m.tipo === "peso") {
      const p = datosPeso();
      if (!p.actual || !m.valor) return null;
      const ini = p.inicial ?? db.prepare("SELECT kg FROM pesos WHERE fecha <= ? ORDER BY fecha DESC LIMIT 1").get(m.creada)?.kg ?? p.actual;
      return ini === m.valor ? 1 : Math.max(0, Math.min(1, (ini - p.actual) / (ini - m.valor)));
    }
    if (m.tipo === "gym_semana") {
      const n = db.prepare("SELECT COUNT(DISTINCT date(inicio, '-4 hours')) n FROM sesiones WHERE fin IS NOT NULL AND lugar = 'gimnasio' AND date(inicio, '-4 hours') >= ?").get(lunes(hoy)).n;
      return Math.min(1, n / (m.valor || 3));
    }
    if (m.tipo === "proteina") {
      const d = nutricion.resumenDias(sumarDias(hoy, -6), hoy).filter((x) => x.n > 0);
      if (!d.length) return 0;
      return Math.min(1, d.reduce((a, x) => a + x.proteinas, 0) / d.length / (m.valor || 1));
    }
    if (m.tipo === "habitos") {
      const b = base(hoy);
      const ult = b.dias.slice(-7).filter((d) => d.total);
      if (!ult.length) return 0;
      return Math.min(1, ult.reduce((a, d) => a + d.hechos / d.total, 0) / ult.length / ((m.valor || 80) / 100));
    }
    return null;
  }
  const metas = () => db.prepare("SELECT * FROM metas ORDER BY cerrada IS NOT NULL, fecha_limite IS NULL, fecha_limite, id").all().map((m) => ({ ...m, progreso: progresoMeta(m) }));
  function guardarMeta(id, b) {
    const tipo = TIPOS.includes(b.tipo) ? b.tipo : "libre";
    const titulo = texto(b.titulo, "el título", 80);
    const valor = tipo === "libre" ? null : numero(b.valor, "Valor", 0, 10000);
    const limite = b.fecha_limite && /^\d{4}-\d{2}-\d{2}$/.test(b.fecha_limite) ? b.fecha_limite : null;
    if (id) db.prepare("UPDATE metas SET titulo = ?, tipo = ?, valor = ?, fecha_limite = ? WHERE id = ?").run(titulo, tipo, valor, limite, id);
    else id = Number(db.prepare("INSERT INTO metas (titulo, tipo, valor, fecha_limite) VALUES (?, ?, ?, ?)").run(titulo, tipo, valor, limite).lastInsertRowid);
    return { id };
  }

  const n = (m) => Number(m[1]);
  const rutas = [
    ["GET", /^\/api\/peso$/, () => datosPeso()],
    ["POST", /^\/api\/peso$/, (req, url, b) => guardarPeso(b)],
    ["DELETE", /^\/api\/peso\/(\d{4}-\d{2}-\d{2})$/, (req, url, b, m) => { db.prepare("DELETE FROM pesos WHERE fecha = ?").run(m[1]); return datosPeso(); }],
    ["PUT", /^\/api\/peso\/hitos$/, (req, url, b) => guardarHitos(b)],
    ["POST", /^\/api\/medidas$/, (req, url, b) => guardarMedidas(b)],
    ["GET", /^\/api\/informe-semanal$/, (req, url) => informeSemanal(/^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get("hasta") || "") ? url.searchParams.get("hasta") : fechaLocal())],
    ["GET", /^\/api\/progreso\/fotos$/, () => listarFotos()],
    ["POST", /^\/api\/progreso\/fotos$/, (req, url, b) => subirFoto(b)],
    ["GET", /^\/api\/progreso\/fotos\/archivo\/(.+)$/, servirFoto, true],
    ["DELETE", /^\/api\/progreso\/fotos\/(\d+)$/, (req, url, b, m) => borrarFoto(Number(m[1]))],
    ["GET", /^\/api\/progreso$/, () => ({ juego: juego(), analisis: analisis(), metas: metas() })],
    ["GET", /^\/api\/juego$/, () => juego()],
    ["POST", /^\/api\/metas$/, (req, url, b) => guardarMeta(null, b)],
    ["PUT", /^\/api\/metas\/(\d+)$/, (req, url, b, m) => guardarMeta(n(m), b)],
    ["POST", /^\/api\/metas\/(\d+)\/cerrar$/, (req, url, b, m) => { db.prepare("UPDATE metas SET cerrada = ? WHERE id = ?").run(b.reabrir ? null : fechaLocal(), n(m)); return { ok: true }; }],
    ["DELETE", /^\/api\/metas\/(\d+)$/, (req, url, b, m) => { db.prepare("DELETE FROM metas WHERE id = ?").run(n(m)); return { ok: true }; }],
  ];
  return { rutas, juego, datosPeso, analisis, informeSemanal };
}
