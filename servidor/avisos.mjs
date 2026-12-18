// Avisos push: claves VAPID propias en datos/, y un reloj que cada minuto mira qué hábitos o rutinas tocan.
import * as webpush from "web-push";
import fs from "node:fs";
import path from "node:path";
import { agruparRegistros, cumplido, fechaLocal, diaDe, tocaEl, sumarDias } from "./hoy.mjs";
import { leerAjuste, guardarAjuste, ajustePeso, PESO_DEFECTO, seccionActiva } from "./db.mjs";

export const RESUMEN_NOCHE_DEFECTO = { activo: true, hora: "22:30" };
export const INFORME_DEFECTO = { activo: true, dia: 0, hora: "20:00" }; // domingo por la tarde
export const AVISO_ENTRENO_DEFECTO = { activo: true, hora: "18:00", dias: [1, 3, 5] }; // 0 = domingo

export function crearAvisos(db, dirDatos) {
  const archivo = path.join(dirDatos, "vapid.json");
  let claves;
  if (fs.existsSync(archivo)) claves = JSON.parse(fs.readFileSync(archivo, "utf8"));
  else {
    claves = webpush.generateVAPIDKeys();
    fs.mkdirSync(dirDatos, { recursive: true });
    fs.writeFileSync(archivo, JSON.stringify(claves), { mode: 0o600 });
  }
  webpush.setVapidDetails("mailto:aurelia@localhost", claves.publicKey, claves.privateKey);

  function suscribir(sub) {
    if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) throw new Error("Suscripción incompleta");
    db.prepare("INSERT INTO suscripciones (endpoint, datos) VALUES (?, ?) ON CONFLICT(endpoint) DO UPDATE SET datos = excluded.datos")
      .run(sub.endpoint, JSON.stringify(sub));
  }

  function quitar(endpoint) {
    db.prepare("DELETE FROM suscripciones WHERE endpoint = ?").run(endpoint);
  }

  async function enviar(aviso) {
    const subs = db.prepare("SELECT endpoint, datos FROM suscripciones").all();
    let ok = 0;
    for (const s of subs) {
      try {
        await webpush.sendNotification(JSON.parse(s.datos), JSON.stringify(aviso), { TTL: 3600 });
        ok++;
      } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) quitar(s.endpoint);
        else console.error("Aviso no enviado:", e.statusCode || e.message);
      }
    }
    return ok;
  }

  // Envía un aviso una sola vez por clave (p. ej. «habito:3:2026-12-16»).
  async function unaVez(clave, aviso) {
    const r = db.prepare("INSERT OR IGNORE INTO avisos_enviados (clave) VALUES (?)").run(clave);
    if (r.changes) await enviar(aviso);
  }

  function pendientesALaHora(ahora = new Date()) {
    const fecha = diaDe(ahora);
    const hhmm = `${String(ahora.getHours()).padStart(2, "0")}:${String(ahora.getMinutes()).padStart(2, "0")}`;
    if (!seccionActiva(db, "rutinas")) return []; // Rutinas apagada en Ajustes: sin avisos de hábitos
    const habitos = db.prepare("SELECT * FROM habitos WHERE activo = 1").all();
    const regs = agruparRegistros(db.prepare("SELECT * FROM registros WHERE fecha >= ?").all(sumarDias(fecha, -7)));
    const falta = (h) => tocaEl(h, fecha, regs) && !cumplido(h, regs.get(h.id)?.get(fecha));
    const avisos = [];
    for (const r of db.prepare("SELECT * FROM rutinas WHERE activa = 1 AND hora_aviso = ?").all(hhmm)) {
      const pasos = habitos.filter((h) => h.rutina_id === r.id && falta(h));
      if (pasos.length) avisos.push({ clave: `rutina:${r.id}:${fecha}`, aviso: {
        titulo: r.nombre, cuerpo: `${pasos.length} ${pasos.length === 1 ? "paso" : "pasos"}: ${pasos.map((p) => p.nombre).join(", ")}`, etiqueta: `rutina-${r.id}`,
        marcar: pasos.map((p) => ({ habito_id: p.id, cantidad: p.meta || 1 })), fecha } });
    }
    for (const h of habitos.filter((h) => h.hora_aviso === hhmm && falta(h))) {
      avisos.push({ clave: `habito:${h.id}:${fecha}`, aviso: {
        titulo: h.tipo === "suplemento" ? `Toca ${h.nombre}` : h.nombre,
        cuerpo: h.dosis ? `Dosis: ${h.dosis}` : h.meta ? `Objetivo: ${h.meta} ${h.unidad || ""}`.trim() : "Márcalo cuando lo hagas.",
        etiqueta: `habito-${h.id}`,
        // Con meta (8 vasos, 10.000 pasos) no hay «Hecho» de un toque: se apunta en la app.
        marcar: h.meta ? undefined : [{ habito_id: h.id, cantidad: 1 }], fecha } });
    }
    return avisos;
  }

  // ── Resumen nocturno: lo que queda del día, a la hora elegida ──
  let datosComida = null; // (fecha) => { totales, objetivos, items }; lo pone index.mjs cuando existe nutrición
  const ponComida = (fn) => { datosComida = fn; };
  const resumenNoche = () => ({ ...RESUMEN_NOCHE_DEFECTO, ...leerAjuste(db, "resumen_noche", {}) });
  function guardarResumenNoche(b) {
    const hora = /^\d{2}:\d{2}$/.test(b.hora || "") ? b.hora : RESUMEN_NOCHE_DEFECTO.hora;
    const r = { activo: !!b.activo, hora };
    guardarAjuste(db, "resumen_noche", r);
    return r;
  }
  const fmt = (n) => Math.round(n).toLocaleString("es-ES");

  // ── Informe semanal ──
  let datosInforme = null;
  const ponInforme = (fn) => { datosInforme = fn; };
  const informe = () => ({ ...INFORME_DEFECTO, ...leerAjuste(db, "informe_semanal", {}) });
  function guardarInforme(b) {
    const d = Number(b.dia);
    const r = { activo: !!b.activo, dia: d >= 0 && d <= 6 ? d : INFORME_DEFECTO.dia, hora: /^\d{2}:\d{2}$/.test(b.hora || "") ? b.hora : INFORME_DEFECTO.hora };
    guardarAjuste(db, "informe_semanal", r);
    return r;
  }
  const textoInforme = () => { const i = datosInforme?.(); return i && { titulo: "Tu semana", cuerpo: i.texto, etiqueta: "informe", url: "/#progreso/analisis" }; };

  // ── Aviso de entreno: los días elegidos, si toca un día del plan y aún no has entrenado ──
  let datosEntreno = null; // () => queToca()
  const ponEntreno = (fn) => { datosEntreno = fn; };
  const avisoEntreno = () => ({ ...AVISO_ENTRENO_DEFECTO, ...leerAjuste(db, "aviso_entreno", {}) });
  function guardarAvisoEntreno(b) {
    const dias = Array.isArray(b.dias) ? [...new Set(b.dias.map(Number).filter((d) => d >= 0 && d <= 6))].sort() : AVISO_ENTRENO_DEFECTO.dias;
    const r = { activo: !!b.activo, hora: /^\d{2}:\d{2}$/.test(b.hora || "") ? b.hora : AVISO_ENTRENO_DEFECTO.hora, dias };
    guardarAjuste(db, "aviso_entreno", r);
    return r;
  }
  function textoEntreno() {
    const t = datosEntreno?.();
    if (!t || !t.toca || t.hoy_hecho) return null;
    const hechos = t.dias.filter((d) => d.hecho).length;
    return { titulo: `Hoy toca ${t.toca.nombre}`, cuerpo: `${t.plan.nombre} · día ${hechos + 1} de ${t.dias.length} · unos ${t.toca.minutos} min.`,
      etiqueta: "entreno", url: "/#entreno", empezar: t.toca.id };
  }

  function textoResumen(fecha = fechaLocal()) {
    // Las secciones apagadas en Ajustes no salen en el resumen.
    const on = (s) => seccionActiva(db, s);
    const habitos = on("rutinas") ? db.prepare("SELECT * FROM habitos WHERE activo = 1 ORDER BY momento, orden, id").all() : [];
    const rutinas = db.prepare("SELECT * FROM rutinas WHERE activa = 1").all();
    const regs = agruparRegistros(db.prepare("SELECT * FROM registros WHERE fecha >= ?").all(sumarDias(fecha, -7)));
    const tocan = habitos.filter((h) => tocaEl(h, fecha, regs));
    const faltan = tocan.filter((h) => !cumplido(h, regs.get(h.id)?.get(fecha)));
    // Los pasos de una rutina cuentan como la rutina: «Skincare de noche (3 pasos)».
    const nombres = [];
    for (const r of rutinas) {
      const n = faltan.filter((h) => h.rutina_id === r.id).length;
      if (n) nombres.push(`${r.nombre} (${n} ${n === 1 ? "paso" : "pasos"})`);
    }
    for (const h of faltan.filter((h) => !h.rutina_id)) nombres.push(h.nombre);
    const lineas = [];
    if (!on("rutinas")) { /* sin hábitos */ }
    else if (!tocan.length) lineas.push("Hoy no tenías hábitos.");
    else if (!nombres.length) lineas.push(`Todo hecho: ${tocan.length} de ${tocan.length}.`);
    else lineas.push(`Te falta: ${nombres.slice(0, 5).join(", ")}${nombres.length > 5 ? ` y ${nombres.length - 5} más` : ""}.`);
    const c = on("comida") ? datosComida?.(fecha) : null;
    if (c) {
      if (!c.items.length) lineas.push("No has apuntado nada de comida hoy.");
      else {
        const prot = c.objetivos.proteinas - c.totales.proteinas, kcal = c.objetivos.kcal - c.totales.kcal;
        lineas.push([prot > 5 ? `Proteína: te faltan ${fmt(prot)} g` : "Proteína cumplida",
          kcal >= 0 ? `quedan ${fmt(kcal)} kcal` : `${fmt(-kcal)} kcal de más`].join(" · ") + ".");
      }
    }
    try { if (on("entreno") && db.prepare("SELECT 1 FROM sesiones WHERE fin IS NOT NULL AND date(inicio, '-4 hours') = ?").get(fecha)) lineas.push("Hoy has entrenado."); } catch { /* sin módulo de entreno */ }
    if (!lineas.length) lineas.push("Buenas noches.");
    return { titulo: nombres.length ? "Antes de dormir" : "Día completo", cuerpo: lineas.join("\n"), etiqueta: "resumen-noche", url: "/#hoy" };
  }

  // ── Pesarse: una vez al mes; desde que toca, se avisa cada mañana hasta que te pesas ──
  function textoPeso(fecha) {
    let ultima;
    try { ultima = db.prepare("SELECT MAX(fecha) f FROM pesos").get().f; } catch { return null; } // sin módulo de progreso
    if (ultima && ultima > sumarDias(fecha, -ajustePeso(db).cada)) return null;
    const dias = ultima ? Math.round((Date.parse(fecha) - Date.parse(ultima)) / 86_400_000) : null;
    return { titulo: "Hoy te toca pesarte", cuerpo: dias ? `Tu última pesada fue hace ${dias} días. En ayunas, antes de desayunar.` : "Apunta tu primer peso: en ayunas, antes de desayunar.",
      etiqueta: "peso", url: "/#hoy" };
  }

  function guardarAvisoPeso(b) {
    const cada = [7, 14, 30, 60].includes(Number(b.cada)) ? Number(b.cada) : PESO_DEFECTO.cada;
    const r = { cada, aviso: !!b.aviso, hora: /^\d{2}:\d{2}$/.test(b.hora || "") ? b.hora : PESO_DEFECTO.hora };
    guardarAjuste(db, "peso", r);
    return r;
  }

  async function revisar(ahora = new Date()) {
    for (const a of pendientesALaHora(ahora)) await unaVez(a.clave, a.aviso);
    const r = resumenNoche();
    const hhmm = `${String(ahora.getHours()).padStart(2, "0")}:${String(ahora.getMinutes()).padStart(2, "0")}`;
    if (r.activo && r.hora === hhmm) await unaVez(`resumen-noche:${diaDe(ahora)}`, textoResumen(diaDe(ahora)));
    const inf = informe();
    if (inf.activo && inf.hora === hhmm && inf.dia === ahora.getDay()) { const a = textoInforme(); if (a) await unaVez(`informe:${diaDe(ahora)}`, a); }
    const p = ajustePeso(db);
    if (p.aviso && hhmm === p.hora) { const a = textoPeso(diaDe(ahora)); if (a) await unaVez(`peso:${diaDe(ahora)}`, a); }
    const e = avisoEntreno();
    if (e.activo && e.hora === hhmm && e.dias.includes(ahora.getDay()) && seccionActiva(db, "entreno")) {
      const a = textoEntreno();
      if (a) await unaVez(`entreno:${diaDe(ahora)}`, a);
    }
  }

  // Aviso de existencias bajas al marcar una toma.
  async function revisarExistencias(habito) {
    if (habito.tipo !== "suplemento" || habito.existencias == null) return;
    if (habito.existencias <= (habito.aviso_existencias ?? 7)) {
      await unaVez(`existencias:${habito.id}:${habito.existencias <= 0 ? 0 : "bajo"}:${fechaLocal()}`, {
        titulo: `${habito.nombre}: quedan ${Math.max(habito.existencias, 0)} tomas`,
        cuerpo: habito.existencias <= 0 ? "Se ha terminado. Repón el bote." : "Conviene comprar más pronto.",
        etiqueta: `existencias-${habito.id}` });
    }
  }

  // Fin del descanso entre series: lo avisa el servidor, porque con el móvil bloqueado la página se congela.
  let descanso = null;
  function programarDescanso(segundos) {
    clearTimeout(descanso);
    const s = Math.max(5, Math.min(900, Number(segundos) || 0));
    descanso = setTimeout(() => {
      descanso = null;
      enviar({ titulo: "Descanso terminado", cuerpo: "A por la siguiente serie.", etiqueta: "descanso", vibrar: true, url: "/#entreno" }).catch(() => {});
    }, s * 1000);
    descanso.unref?.();
    return { fin: Date.now() + s * 1000 };
  }
  function cancelarDescanso() { clearTimeout(descanso); descanso = null; return { ok: true }; }

  let reloj = null;
  function arrancar() {
    if (reloj) return;
    let ultimo = "";
    reloj = setInterval(() => {
      const ahora = new Date();
      const minuto = ahora.toISOString().slice(0, 16);
      if (minuto === ultimo) return;
      ultimo = minuto;
      revisar(ahora).catch((e) => console.error("Reloj de avisos:", e.message));
    }, 20_000);
    reloj.unref();
  }

  return { clavePublica: claves.publicKey, suscribir, quitar, enviar, revisar, pendientesALaHora, revisarExistencias, arrancar,
    ponComida, resumenNoche, guardarResumenNoche, textoResumen, ponEntreno, avisoEntreno, guardarAvisoEntreno, textoEntreno, programarDescanso, cancelarDescanso, ponInforme, informe, guardarInforme, textoInforme, textoPeso, avisoPeso: () => ajustePeso(db), guardarAvisoPeso };
}
